use crate::{
    crypto::{now, random},
    types::{AuthContext, Transport},
    AccessError, AccessKit,
};
use sqlx::{Row, SqlitePool};
use std::time::Instant;

pub(crate) async fn reserve(
    db: &SqlitePool,
    auth: &AuthContext,
    transport: Transport,
    operation: &str,
) -> Result<String, AccessError> {
    let id = auth.request_id.clone();
    let at = now();
    let day = day(at);
    let mut tx = db.begin_with("BEGIN IMMEDIATE").await?;
    sqlx::query("INSERT INTO access_events(request_id,at,kind,transport,operation,user_id,client_id,credential_id,grant_id,status,outcome) VALUES(?,?,'operation',?,?,?,?,?,?,0,'pending')").bind(&id).bind(at).bind(transport.as_str()).bind(operation).bind(auth.principal.user_id).bind(&auth.client_id).bind(&auth.credential_id).bind(&auth.grant_id).execute(&mut *tx).await?;
    sqlx::query("INSERT INTO access_daily(day,user_id,transport,attempts,pending) VALUES(?,?,?,1,1) ON CONFLICT(day,user_id,transport) DO UPDATE SET attempts=attempts+1,pending=pending+1").bind(day).bind(auth.principal.user_id).bind(transport.as_str()).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(id)
}
pub(crate) async fn finish(
    db: &SqlitePool,
    id: &str,
    status: u16,
    duration: i64,
    interrupted: bool,
) -> Result<(), sqlx::Error> {
    let mut tx = db.begin_with("BEGIN IMMEDIATE").await?;
    let row = sqlx::query(
        "SELECT at,user_id,transport FROM access_events WHERE request_id=? AND outcome='pending'",
    )
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(row) = row {
        let success = (200..300).contains(&status) && !interrupted;
        let changed=sqlx::query("UPDATE access_events SET status=?,duration_ms=?,outcome=? WHERE request_id=? AND outcome='pending'").bind(i64::from(status)).bind(duration).bind(if interrupted{"interrupted"}else if success{"success"}else{"failure"}).bind(id).execute(&mut *tx).await?.rows_affected();
        if changed == 1 {
            sqlx::query("UPDATE access_daily SET successes=successes+?,failures=failures+?,pending=pending-1 WHERE day=? AND user_id=? AND transport=?").bind(i64::from(success)).bind(i64::from(!success)).bind(day(row.get("at"))).bind(row.get::<i64,_>("user_id")).bind(row.get::<String,_>("transport")).execute(&mut *tx).await?;
        }
    }
    tx.commit().await?;
    Ok(())
}
/// Unauthenticated refusals. Rows are bounded per client and overall, because anyone can
/// cause them; the refusals themselves continue.
pub(crate) async fn refused(
    kit: &AccessKit,
    client: &str,
    transport: Transport,
    status: u16,
) -> Result<(), AccessError> {
    let buckets = [("refused-client", client, 10), ("refused-total", "", 30)];
    if kit.0.limits.hit(Instant::now(), &buckets) {
        sqlx::query("INSERT INTO access_events(request_id,at,kind,transport,operation,status,outcome) VALUES(?,?,'security',?,'unknown',?,'failure')").bind(random()).bind(now()).bind(transport.as_str()).bind(i64::from(status)).execute(&kit.0.db).await?;
    }
    Ok(())
}
pub(crate) fn day(at: i64) -> String {
    chrono::DateTime::from_timestamp(at, 0)
        .unwrap_or_default()
        .format("%Y-%m-%d")
        .to_string()
}

const RETENTION: i64 = 90 * 86400;
const OLD_EVENTS: &str = "DELETE FROM access_events WHERE id IN(SELECT id FROM access_events WHERE outcome IN('success','failure','interrupted') AND at<? LIMIT 1000)";
const EXPIRED_FLOWS: &str = "DELETE FROM access_provider_flows WHERE rowid IN(SELECT rowid FROM access_provider_flows WHERE expires_at<? LIMIT 1000)";
const EXPIRED_CONSENTS: &str = "DELETE FROM access_consents WHERE rowid IN(SELECT rowid FROM access_consents WHERE expires_at<? LIMIT 1000)";
const EXPIRED_CODES: &str = "DELETE FROM access_codes WHERE rowid IN(SELECT rowid FROM access_codes WHERE expires_at<? LIMIT 1000)";
/// Refresh tokens expire with their grant, so a used one stays as long as its reuse
/// could still revoke anything.
const EXPIRED_TOKENS: &str = "DELETE FROM access_tokens WHERE rowid IN(SELECT rowid FROM access_tokens WHERE expires_at<? LIMIT 1000)";
const OLD_GRANTS: &str = "DELETE FROM access_grants WHERE rowid IN(SELECT rowid FROM access_grants WHERE COALESCE(revoked_at,expires_at)<? AND NOT EXISTS(SELECT 1 FROM access_tokens WHERE grant_id=access_grants.id) LIMIT 1000)";
const OLD_CREDENTIALS: &str = "DELETE FROM access_credentials WHERE rowid IN(SELECT rowid FROM access_credentials WHERE COALESCE(revoked_at,expires_at)<? LIMIT 1000)";

/// Short transactions, so other writers get their turn between batches.
async fn delete_before(db: &SqlitePool, sql: &str, before: i64) -> Result<(), sqlx::Error> {
    for _ in 0..100 {
        if sqlx::query(sql)
            .bind(before)
            .execute(db)
            .await?
            .rows_affected()
            < 1000
        {
            break;
        }
    }
    Ok(())
}
/// Every minute: settle interrupted attempts and drop short-lived rows.
pub(crate) async fn maintain(db: &SqlitePool) -> Result<(), sqlx::Error> {
    let rows=sqlx::query("SELECT request_id FROM access_events WHERE outcome='pending' AND at<=? ORDER BY at LIMIT 100").bind(now()-600).fetch_all(db).await?;
    for row in rows {
        finish(db, &row.get::<String, _>("request_id"), 503, 600_000, true).await?;
    }
    delete_before(db, OLD_EVENTS, now() - RETENTION).await?;
    for sql in [EXPIRED_FLOWS, EXPIRED_CONSENTS, EXPIRED_CODES] {
        delete_before(db, sql, now()).await?;
    }
    Ok(())
}
/// At start and hourly: long-lived rows, whose expiry has no index.
pub(crate) async fn prune(db: &SqlitePool) -> Result<(), sqlx::Error> {
    delete_before(db, EXPIRED_TOKENS, now()).await?;
    for sql in [OLD_GRANTS, OLD_CREDENTIALS] {
        delete_before(db, sql, now() - RETENTION).await?;
    }
    sqlx::query(crate::clients::DELETE_UNUSED)
        .bind(now() - 86400)
        .execute(db)
        .await?;
    sqlx::query("DELETE FROM access_daily WHERE day<?")
        .bind(day(now() - RETENTION))
        .execute(db)
        .await?;
    Ok(())
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) async fn database() -> SqlitePool {
        let db = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::raw_sql(crate::SCHEMA_SQL).execute(&db).await.unwrap();
        db
    }
    pub(crate) async fn plan(db: &SqlitePool, sql: &str) -> String {
        sqlx::query(&format!("EXPLAIN QUERY PLAN {sql}"))
            .fetch_all(db)
            .await
            .unwrap()
            .iter()
            .map(|r| r.get::<String, _>("detail"))
            .collect::<Vec<_>>()
            .join("\n")
    }
    #[tokio::test]
    async fn the_event_purge_searches_its_index() {
        let plan = plan(&database().await, OLD_EVENTS).await;
        assert!(
            plan.contains(
                "SEARCH access_events USING COVERING INDEX access_events_pending (outcome=? AND at<?)"
            ),
            "{plan}"
        );
        assert!(!plan.contains("SCAN"), "{plan}");
    }
}
