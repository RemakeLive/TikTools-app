//! Automation adapter. Only JSON and scoped control messages cross the runtime boundary.
use serde_json::Value;
use std::sync::Arc;
use tiktools_js_client::{JsClient, Notification, Request};

#[cfg(feature = "persistence")]
mod scoped;
#[cfg(feature = "persistence")]
pub(crate) use tiktools_js_client::SCOPED_SCRIPT_LIMITS;

#[derive(Default)]
pub struct ScriptService;

impl ScriptService {
    fn owner() -> Result<JsClient, String> {
        JsClient::new(Arc::new(|notification| match notification {
            Notification::Log(message) => {
                tracing::debug!(target: "automation_script", "{}", message);
                Ok(Value::Null)
            }
            _ => Err("unexpected automation runtime notification".into()),
        }))
    }

    pub fn validate(&self, source: &str) -> Result<(), String> {
        Self::owner()?
            .request(Request::Validate {
                source: source.into(),
            })
            .map(|_| ())
    }

    pub fn evaluate(&self, source: &str, event: &Value, inputs: &Value) -> Result<Value, String> {
        Self::owner()?.request(Request::Evaluate {
            source: source.into(),
            event: event.clone(),
            inputs: inputs.clone(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn evaluates_json_with_event_and_inputs() {
        let result = ScriptService
            .evaluate(
                "return { user: event.user.uniqueId, value: inputs.amount + 1, comment: data.comment };",
                &json!({"user": {"uniqueId": "viewer"}, "data": {"comment": "hello"}}),
                &json!({"amount": 4}),
            )
            .unwrap();
        assert_eq!(
            result,
            json!({"user": "viewer", "value": 5, "comment": "hello"})
        );
    }

    #[test]
    fn rejects_infinite_loops() {
        let error = ScriptService
            .evaluate("while (true) {}", &Value::Null, &Value::Null)
            .unwrap_err();
        assert!(error.contains("Maximum loop iterations"), "{error}");
    }

    #[test]
    fn reports_syntax_errors_without_running_partial_code() {
        let error = ScriptService.validate("return {").unwrap_err();
        assert!(error.contains("SyntaxError"), "{error}");
    }

    #[test]
    fn validation_bounds_code_that_escapes_the_wrapper() {
        let error = ScriptService
            .validate("}); while (true) {} (function () {")
            .unwrap_err();
        assert_eq!(error, "Maximum loop iterations exceeded");
    }

    #[test]
    fn undefined_results_become_null() {
        let result = ScriptService
            .evaluate("var x = 1;", &Value::Null, &Value::Null)
            .unwrap();
        assert_eq!(result, Value::Null);
    }

    #[test]
    fn guests_have_no_host_apis() {
        let result = ScriptService
            .evaluate(
                "return [typeof require, typeof process, typeof fetch, typeof setTimeout, typeof std, typeof os];",
                &Value::Null,
                &Value::Null,
            )
            .unwrap();
        assert_eq!(
            result,
            json!([
                "undefined",
                "undefined",
                "undefined",
                "undefined",
                "undefined",
                "undefined"
            ])
        );
    }

    #[test]
    fn missing_event_data_is_null_and_log_is_available() {
        let result = ScriptService
            .evaluate("log('hi'); return data;", &json!({"user": 1}), &Value::Null)
            .unwrap();
        assert_eq!(result, Value::Null);
    }

    #[test]
    fn runaway_memory_is_rejected() {
        let error = ScriptService
            .evaluate(
                "var s = 'x'; while (true) { s = s + s; }",
                &Value::Null,
                &Value::Null,
            )
            .unwrap_err();
        assert!(!error.is_empty());
    }

    #[test]
    fn oversized_source_and_runtime_errors_are_reported() {
        assert!(ScriptService
            .validate(&"a".repeat(tiktools_js_client::SCOPED_SCRIPT_LIMITS.source_bytes + 1))
            .is_err());
        let error = ScriptService
            .evaluate("throw new TypeError('boom');", &Value::Null, &Value::Null)
            .unwrap_err();
        assert!(error.contains("TypeError: boom"), "{error}");
    }
}
