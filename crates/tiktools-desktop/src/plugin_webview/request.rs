//! One admission decision per native IPC envelope. Dropping a Tokio
//! blocking-task handle does not stop the worker waiting for AppCore.
use std::sync::atomic::{AtomicU8, Ordering};
use tokio::time::{timeout_at, Instant};

const WAITING: u8 = 0;
const ADMITTED: u8 = 1;
const CANCELLED: u8 = 2;

pub(super) struct Request {
    deadline: Instant,
    state: AtomicU8,
}

impl Request {
    pub fn new(deadline: Instant) -> Self {
        Self {
            deadline,
            state: AtomicU8::new(WAITING),
        }
    }

    /// Called under the invocation gate, after package and page checks.
    #[cfg(any(feature = "plugin-install", test))]
    pub fn admit(&self) -> bool {
        Instant::now() < self.deadline
            && self
                .state
                .compare_exchange(WAITING, ADMITTED, Ordering::AcqRel, Ordering::Acquire)
                .is_ok()
    }

    fn cancel_waiting(&self) -> bool {
        self.state
            .compare_exchange(WAITING, CANCELLED, Ordering::AcqRel, Ordering::Acquire)
            != Err(ADMITTED)
    }

    pub async fn run<T>(&self, work: impl std::future::Future<Output = T>) -> Option<T> {
        struct CancelOnDrop<'a>(&'a Request);
        impl Drop for CancelOnDrop<'_> {
            fn drop(&mut self) {
                self.0.cancel_waiting();
            }
        }
        let _guard = CancelOnDrop(self);
        tokio::pin!(work);
        match timeout_at(self.deadline, &mut work).await {
            Ok(result) => Some(result),
            Err(_) if self.cancel_waiting() => None,
            // An admitted operation owns its outcome. Keep its original
            // response channel alive so the page can recover the saved ID.
            Err(_) => Some(work.await),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use std::time::Duration;
    use tokio::sync::oneshot;

    #[tokio::test]
    async fn dropping_a_request_fences_its_queued_blocking_worker() {
        let request = Arc::new(Request::new(Instant::now() + Duration::from_secs(30)));
        let worker = request.clone();
        let (waiting, ready) = oneshot::channel();
        let (release, gate) = std::sync::mpsc::channel();
        let (finished, outcome) = oneshot::channel();
        let task = tokio::spawn(async move {
            request
                .run(tokio::task::spawn_blocking(move || {
                    waiting.send(()).unwrap();
                    gate.recv_timeout(Duration::from_secs(3)).unwrap();
                    finished.send(worker.admit()).unwrap();
                }))
                .await
        });
        tokio::time::timeout(Duration::from_secs(3), ready)
            .await
            .unwrap()
            .unwrap();
        task.abort();
        assert!(task.await.unwrap_err().is_cancelled());
        release.send(()).unwrap();
        assert!(!tokio::time::timeout(Duration::from_secs(3), outcome)
            .await
            .unwrap()
            .unwrap());
    }

    #[tokio::test]
    async fn expiration_prevents_admission_but_preserves_an_admitted_result() {
        let expired = Arc::new(Request::new(Instant::now()));
        assert!(!expired.admit());
        assert!(expired.run(std::future::pending::<()>()).await.is_none());
        assert!(!expired.admit());

        let mut started = Arc::new(Request::new(Instant::now() + Duration::from_secs(30)));
        assert!(started.admit());
        Arc::get_mut(&mut started).unwrap().deadline = Instant::now();
        let result = started
            .run(async {
                tokio::time::sleep(Duration::from_millis(10)).await;
                "saved-id"
            })
            .await;
        assert_eq!(result, Some("saved-id"));
    }
}
