//! 網站聯絡表單的收件匣：每個網站一個收表單的網址，
//! 新訊息寄信或送 webhook 通知，大家在同一個收件匣裡追蹤處理進度。

pub mod access;
pub mod access_registry;
pub mod ai;
pub mod auth;
pub mod config;
pub mod db;
pub mod demo;
pub mod error;
pub mod forms;
pub mod intake;
pub mod jobs;
pub mod logging;
pub mod notify;
pub mod ratelimit;
pub mod routes;
pub mod state;
pub mod workflow_audit;

use std::sync::Arc;

use anyhow::Result;
use axum::Router;

pub use config::Config;
pub use state::{AppState, Inner};

/// 開資料庫（必要時建立並套用 migration）。
pub async fn build_state(config: Config) -> Result<AppState> {
    let db = db::connect(&config.database_path).await?;
    let state = Arc::new(Inner::new(db, config)?);
    access::initialize(&state).await?;
    Ok(state)
}

pub fn app(state: AppState) -> Router {
    let Some(kit) = state.access.get() else {
        tracing::error!("access kit is not initialized");
        return Router::new().fallback(|| async { axum::http::StatusCode::SERVICE_UNAVAILABLE });
    };
    let core = kit.router();
    routes::router(state).merge(core)
}
