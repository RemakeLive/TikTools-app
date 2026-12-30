//! Choose the poison policy based on the state protected by the lock.
use std::sync::{Mutex, MutexGuard};

/// For serialization gates whose protected state is recovered independently.
pub fn lock_unpoisoned<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// For state that cannot safely be used after the previous holder panicked.
pub fn lock_or_err<T, E>(
    mutex: &Mutex<T>,
    error: impl FnOnce() -> E,
) -> Result<MutexGuard<'_, T>, E> {
    mutex.lock().map_err(|_| error())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn poisoned_gate_can_fail_closed_or_resume_serialization() {
        let gate = Mutex::new(());
        let _ = std::panic::catch_unwind(|| {
            let _guard = gate.lock().unwrap();
            panic!("interrupted operation");
        });
        assert_eq!(
            lock_or_err(&gate, || "unavailable").unwrap_err(),
            "unavailable"
        );
        drop(lock_unpoisoned(&gate));
        assert!(gate.is_poisoned());
    }
}
