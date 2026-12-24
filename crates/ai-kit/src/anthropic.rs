use crate::*;
use serde_json::{json, Value};
pub(crate) fn payload(c: &ProviderConfig, q: &CompletionRequest) -> Value {
    let mut output = json!({"format":{"type":"json_schema","schema":q.output_schema}});
    if let Some(effort) = q.effort {
        output["effort"] = json!(effort);
    }
    json!({"model":c.model,"system":q.system,"messages":[{"role":"user","content":q.input.to_string()}],"max_tokens":q.max_output_tokens,"output_config":output})
}
pub(crate) fn text(v: &Value) -> Result<String, AiError> {
    let stop = v.get("stop_reason").and_then(Value::as_str);
    let (kind, message) = match stop {
        Some("end_turn") => return last_text(v),
        Some("refusal") => (AiErrorKind::Refused, "Provider declined the request"),
        Some(SCHEMA_ENFORCEMENT_FAILED) => (
            AiErrorKind::InvalidOutput,
            "Provider output did not match the required schema",
        ),
        _ => (AiErrorKind::Incomplete, "Provider response is incomplete"),
    };
    let mut error = AiError::new(kind, message);
    error.provider_error_type = stop.and_then(crate::client::token);
    Err(error)
}
/// Thinking and progress notes can precede the answer; the JSON is the last text block.
fn last_text(v: &Value) -> Result<String, AiError> {
    v.get("content")
        .and_then(Value::as_array)
        .and_then(|parts| {
            parts
                .iter()
                .rfind(|part| part.get("type").and_then(Value::as_str) == Some("text"))
        })
        .and_then(|part| part.get("text"))
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
        .map(str::to_owned)
        .ok_or_else(crate::client::invalid_output)
}
