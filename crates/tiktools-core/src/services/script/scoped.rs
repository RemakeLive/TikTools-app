//! Keep authority and event projection inside the host. The VM receives
//! only the public event and can ask whether the lease is still valid.
use super::{Arc, JsClient, Notification, Request, ScriptService, Value};
const SCOPED_CANCELLED: &str = "scoped script authorization expired or evaluation was cancelled";
const SCOPED_FAILED: &str = "scoped script evaluation failed";

impl ScriptService {
    pub(crate) fn evaluate_scoped(
        &self,
        source: &str,
        event: &Value,
        cancelled: impl Fn() -> bool + Send + Sync + 'static,
    ) -> Result<Value, String> {
        if cancelled() {
            return Err(SCOPED_CANCELLED.into());
        }
        let event = crate::services::automation_approval_policy::project_event(event);
        let cancelled = Arc::new(cancelled);
        let probe = Arc::clone(&cancelled);
        let mut client = JsClient::new(Arc::new(move |notification| match notification {
            Notification::Cancelled => Ok(Value::Bool(probe())),
            _ => Err(SCOPED_FAILED.into()),
        }))
        .map_err(|_| SCOPED_FAILED.to_owned())?;
        let result = client.request(Request::Scoped {
            source: source.into(),
            event,
        });
        if cancelled() {
            return Err(SCOPED_CANCELLED.into());
        }
        result
    }
}

#[cfg(test)]
mod tests;
