-- Per-site totals and status-filtered inbox pages read (site, test flag, status) in arrival order.
CREATE INDEX feedback_site_status ON feedback(site_id, is_test, status, created_at);
-- Lease recovery looks runs and replies up by their job on every worker poll.
CREATE INDEX ai_runs_job ON ai_runs(job_id);
CREATE INDEX outbound_replies_job ON outbound_replies(job_id);
