//! Exact spellings copied from V1 records. Keep these test inputs independent
//! of the catalog so a changed import mapping cannot update its own oracle.

pub(crate) const CHAT: &str = "tiktok.chat";
pub(crate) const CHAT_EXTRA: &str = "tiktok.chat.extra";
pub(crate) const GIFT: &str = "tiktok.gift";
pub(crate) const LIKE: &str = "tiktok.like";
pub(crate) const FOLLOW: &str = "tiktok.follow";
pub(crate) const SHARE: &str = "tiktok.share";
pub(crate) const SUBSCRIBE: &str = "tiktok.subscribe";
pub(crate) const QUESTION: &str = "tiktok.question";

#[test]
fn exact_v1_names_are_recognized_but_lookalikes_are_not() {
    use tiktools_contracts::event_catalog::canonical_live_trigger;

    for name in [CHAT, GIFT, LIKE, FOLLOW, SHARE, SUBSCRIBE, QUESTION] {
        assert!(canonical_live_trigger(name).is_some(), "{name}");
    }
    assert_eq!(canonical_live_trigger(CHAT_EXTRA), None);
}
