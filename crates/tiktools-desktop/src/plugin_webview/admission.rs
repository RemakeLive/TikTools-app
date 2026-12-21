//! A full worker pool cannot supply the permit normally retained by a
//! PluginUiRespond event. Coalesce rejections separately, bounded to the
//! bridge's entire pending set, without queuing request bodies or work.
use super::{Arc, Mutex, Ordering, PluginUiWindows, PluginWindowState, WindowId};
use tiktools_plugin_api::sync::recover_mutex;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

pub(super) const CAPACITY: usize = 128;

#[derive(Default, Debug)]
pub(crate) struct BusyReplies {
    generation: u64,
    replies: Vec<Arc<str>>,
    overflow: bool,
}

impl BusyReplies {
    pub(super) fn admit(
        slots: &Arc<Semaphore>,
        busy: &Arc<Mutex<Self>>,
        generation: u64,
        raw: &str,
        wake: impl FnOnce(Arc<Mutex<Self>>),
    ) -> Option<OwnedSemaphorePermit> {
        if let Ok(permit) = slots.clone().try_acquire_owned() {
            return Some(permit);
        }
        let mut batch = recover_mutex(busy, "plugin busy replies");
        let needs_wake = batch.replies.is_empty();
        if batch.generation != generation {
            batch.replies.clear();
            batch.overflow = false;
            batch.generation = generation;
        }
        if batch.replies.len() < CAPACITY {
            batch.replies.push(super::broker::busy_response(raw).into());
        } else {
            batch.overflow = true;
        }
        drop(batch);
        if needs_wake {
            wake(busy.clone());
        }
        None
    }

    fn drain(&mut self, current: u64) -> Result<Vec<Arc<str>>, ()> {
        let batch = std::mem::take(self);
        if batch.generation != current {
            return Ok(Vec::new());
        }
        if batch.overflow {
            return Err(());
        }
        Ok(batch.replies)
    }
}

impl PluginUiWindows {
    pub(crate) fn reject_busy(
        &mut self,
        plugin: &str,
        page: &str,
        window_id: WindowId,
        owner: u64,
        busy: Arc<Mutex<BusyReplies>>,
    ) {
        let Some(window) = self.windows.get(&(plugin.to_owned(), page.to_owned())) else {
            return;
        };
        if window.owner != owner
            || window.handle().id() != window_id
            || window.state != PluginWindowState::Open
        {
            return;
        }
        let generation = window.generation.load(Ordering::Acquire);
        let batch = recover_mutex(&busy, "plugin busy replies").drain(generation);
        let Ok(replies) = batch else {
            // As with reliable outbox overflow, teardown settles every
            // remaining promise. Never enqueue an unbounded failure stream.
            tracing::warn!(plugin, page, "plugin admission reply capacity exceeded");
            self.close(plugin, page);
            return;
        };
        for response in replies {
            self.respond(plugin, page, response, window_id, generation, None);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saturated_native_slots_reject_without_dispatch_and_coalesce_one_wake() {
        let slots = Arc::new(Semaphore::new(1));
        let previous = slots.clone().try_acquire_owned().unwrap();
        let busy = Arc::new(Mutex::new(BusyReplies::default()));
        let mut wakes = 0;
        for n in 0..CAPACITY {
            let raw = format!(
                r#"{{"apiVersion":1,"id":"request-{n}","method":"overlaysV1.documentsCreate","params":{{}}}}"#
            );
            assert!(BusyReplies::admit(&slots, &busy, 7, &raw, |_| wakes += 1).is_none());
        }
        assert_eq!(wakes, 1);
        let replies = busy.lock().unwrap().drain(7).unwrap();
        assert_eq!(replies.len(), CAPACITY);
        for (n, reply) in replies.iter().enumerate() {
            let response: serde_json::Value = serde_json::from_str(reply).unwrap();
            assert_eq!(response["id"], format!("request-{n}"));
            assert_eq!(response["ok"], false);
            assert_eq!(response["error"], "plugin broker busy");
        }
        drop(previous);
        assert!(BusyReplies::admit(&slots, &busy, 7, "{}", |_| panic!()).is_some());
    }

    #[test]
    fn navigation_discards_stale_busy_replies_and_overflow() {
        let slots = Arc::new(Semaphore::new(0));
        let busy = Arc::new(Mutex::new(BusyReplies::default()));
        let reject = |generation| {
            assert!(
                BusyReplies::admit(&slots, &busy, generation, r#"{"id":"doc"}"#, |_| {}).is_none()
            );
        };
        reject(1);
        assert!(busy.lock().unwrap().drain(2).unwrap().is_empty());
        for _ in 0..=CAPACITY {
            reject(2);
        }
        reject(3);
        assert_eq!(busy.lock().unwrap().drain(3).unwrap().len(), 1);
        for _ in 0..=CAPACITY {
            reject(3);
        }
        assert!(busy.lock().unwrap().drain(3).is_err());
    }
}
