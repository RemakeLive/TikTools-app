//! One system tray controller on Linux, Windows and macOS.
use crate::{
    event::{
        tray_command, CoalescedSignals, DesktopEvent, TRAY_MENU_DEVTOOLS_ID, TRAY_MENU_QUIT_ID,
        TRAY_MENU_SHOW_ID,
    },
    icon,
};
use remakelive_native::tray::{MenuItem, Tray, TrayConfig, TrayEvent};
use remakelive_webview::windowing::event_loop::EventLoopProxy;

const SHOW: i32 = 1;
const DEVTOOLS: i32 = 2;
const QUIT: i32 = 3;

pub struct TrayController(Tray);
impl TrayController {
    pub fn create(proxy: EventLoopProxy<DesktopEvent>) -> Result<Self, Box<dyn std::error::Error>> {
        Tray::new(config(), move |event| {
            if let Some(command) = action_id(event).and_then(tray_command) {
                if let Err(error) = proxy.send_coalesced(DesktopEvent::Command(command)) {
                    tracing::debug!(%error, "could not forward native tray command");
                }
            }
        })
        .map(Self)
    }
    pub fn is_available(&self) -> bool {
        self.0.is_available()
    }
}
fn action_id(event: TrayEvent) -> Option<&'static str> {
    match event {
        TrayEvent::Activate | TrayEvent::Menu(SHOW) => Some(TRAY_MENU_SHOW_ID),
        TrayEvent::Menu(DEVTOOLS) if cfg!(debug_assertions) || cfg!(feature = "devtools") => {
            Some(TRAY_MENU_DEVTOOLS_ID)
        }
        TrayEvent::Menu(QUIT) => Some(TRAY_MENU_QUIT_ID),
        _ => None,
    }
}
fn config() -> TrayConfig {
    let item = |id, label: &str| MenuItem {
        id,
        label: label.into(),
        enabled: true,
    };
    let mut menu = vec![item(SHOW, "Show RemakeLive Studio")];
    if cfg!(debug_assertions) || cfg!(feature = "devtools") {
        menu.push(item(DEVTOOLS, "Open Developer Tools"));
    }
    menu.push(item(QUIT, "Quit"));
    TrayConfig {
        id: "tiktools-tray".into(),
        title: "RemakeLive Studio".into(),
        width: icon::SIZE,
        height: icon::SIZE,
        rgba: icon::rgba(),
        menu,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tray_actions_are_stable_and_unknown_actions_are_ignored() {
        assert_eq!(action_id(TrayEvent::Activate), Some(TRAY_MENU_SHOW_ID));
        for item in config().menu {
            assert!(action_id(TrayEvent::Menu(item.id))
                .and_then(tray_command)
                .is_some());
        }
        assert_eq!(action_id(TrayEvent::Menu(-1)), None);
        assert_eq!(
            action_id(TrayEvent::Menu(DEVTOOLS)).is_some(),
            cfg!(debug_assertions) || cfg!(feature = "devtools")
        );
        assert_eq!(config().rgba, icon::rgba());
    }
}
