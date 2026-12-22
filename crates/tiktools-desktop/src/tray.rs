use crate::event::CoalescedSignals;
use tray_icon::{
    menu::{Menu, MenuItem},
    Icon, TrayIcon, TrayIconBuilder,
};
use tray_icon::{MouseButton, MouseButtonState, TrayIconEvent};
use winit::event_loop::EventLoopProxy;

use crate::event::DesktopCommand;
use crate::{
    event::{DesktopEvent, TRAY_MENU_DEVTOOLS_ID, TRAY_MENU_QUIT_ID, TRAY_MENU_SHOW_ID},
    icon,
};

pub struct TrayController {
    _icon: TrayIcon,
}

// tray-icon stores the event handler in a process-wide OnceCell. Register it
// before the first icon exists and reuse the same ID when the tray is rebuilt.
const TRAY_ID: &str = "tiktools-tray";

pub fn install_click_handler(proxy: EventLoopProxy<DesktopEvent>) {
    TrayIconEvent::set_event_handler(Some(move |event| {
        if let TrayIconEvent::Click {
            id,
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
        } = event
        {
            if id.as_ref() == TRAY_ID {
                send_command(&proxy, DesktopCommand::ShowWindow, "tray click");
            }
        }
    }));
}

impl TrayController {
    pub fn create() -> Result<Self, Box<dyn std::error::Error>> {
        let menu = Menu::new();
        let show = MenuItem::with_id(TRAY_MENU_SHOW_ID, "Show TikTools", true, None);
        let quit = MenuItem::with_id(TRAY_MENU_QUIT_ID, "Quit", true, None);
        menu.append(&show)?;
        // The inspector is only offered when it can actually open (debug
        // builds or the `devtools` cargo feature); release menus stay clean.
        if cfg!(debug_assertions) || cfg!(feature = "devtools") {
            let devtools =
                MenuItem::with_id(TRAY_MENU_DEVTOOLS_ID, "Open Developer Tools", true, None);
            menu.append(&devtools)?;
        }
        menu.append(&quit)?;

        let icon = TrayIconBuilder::new()
            .with_id(TRAY_ID)
            .with_icon(Icon::from_rgba(icon::rgba(), icon::SIZE, icon::SIZE)?)
            .with_tooltip("TikTools")
            .with_menu(Box::new(menu))
            .build()?;

        // Menu activation is process-global in muda and handled by the
        // dispatcher installed in `event::install_menu_event_handler`.
        Ok(Self { _icon: icon })
    }
}

fn send_command(
    proxy: &EventLoopProxy<DesktopEvent>,
    command: DesktopCommand,
    source: &'static str,
) {
    if let Err(error) = proxy.send_coalesced(DesktopEvent::Command(command)) {
        tracing::debug!(%error, source, "could not forward system tray command");
    }
}
