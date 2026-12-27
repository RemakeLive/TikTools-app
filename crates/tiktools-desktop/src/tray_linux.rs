//! Linux StatusNotifierItem. Keep GTK and the Winit proxy on their usual paths.
use crate::{
    event::{
        tray_command, CoalescedSignals, DesktopEvent, TRAY_MENU_DEVTOOLS_ID, TRAY_MENU_QUIT_ID,
        TRAY_MENU_SHOW_ID,
    },
    icon,
};
use ksni::{blocking::TrayMethods, menu::StandardItem, MenuItem, Tray};
use winit::event_loop::EventLoopProxy;

pub struct TrayController(ksni::blocking::Handle<LinuxTray>);

impl TrayController {
    pub fn create(proxy: EventLoopProxy<DesktopEvent>) -> Result<Self, ksni::Error> {
        let tray = LinuxTray {
            dispatch: Box::new(move |id| {
                if let Some(command) = tray_command(id) {
                    if let Err(error) = proxy.send_coalesced(DesktopEvent::Command(command)) {
                        tracing::debug!(%error, %id, "could not forward system tray command");
                    }
                }
            }),
        };
        let sandboxed =
            std::path::Path::new("/.flatpak-info").exists() || std::env::var_os("SNAP").is_some();
        tray.assume_sni_available(true)
            .disable_dbus_name(sandboxed)
            .spawn()
            .map(Self)
    }
}

impl Drop for TrayController {
    fn drop(&mut self) {
        self.0.shutdown().wait();
    }
}

struct LinuxTray {
    dispatch: Box<dyn Fn(&'static str) + Send + Sync>,
}

impl LinuxTray {
    fn item(label: &str, id: &'static str) -> MenuItem<Self> {
        StandardItem {
            label: label.into(),
            activate: Box::new(move |tray: &mut Self, _| (tray.dispatch)(id)),
            ..Default::default()
        }
        .into()
    }
}

impl Tray for LinuxTray {
    fn id(&self) -> String {
        "tiktools-tray".into()
    }

    fn title(&self) -> String {
        "TikTools".into()
    }

    fn tool_tip(&self) -> ksni::ToolTip {
        ksni::ToolTip {
            title: self.title(),
            ..Default::default()
        }
    }

    fn icon_pixmap(&self) -> Vec<ksni::Icon> {
        let mut data = icon::rgba();
        // StatusNotifierItem transmits ARGB in network byte order.
        for pixel in data.as_chunks_mut::<4>().0 {
            pixel.rotate_right(1);
        }
        vec![ksni::Icon {
            width: icon::SIZE as i32,
            height: icon::SIZE as i32,
            data,
        }]
    }

    fn activate(&mut self, _: i32, _: i32, _: Option<String>) {
        (self.dispatch)(TRAY_MENU_SHOW_ID);
    }

    fn menu(&self) -> Vec<MenuItem<Self>> {
        let mut items = vec![Self::item("Show TikTools", TRAY_MENU_SHOW_ID)];
        if cfg!(debug_assertions) || cfg!(feature = "devtools") {
            items.push(Self::item("Open Developer Tools", TRAY_MENU_DEVTOOLS_ID));
        }
        items.push(Self::item("Quit", TRAY_MENU_QUIT_ID));
        items
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    #[test]
    fn tray_actions_forward_primary_and_menu_activation_after_recreation() {
        let (sender, receiver) = mpsc::channel();
        for _ in 0..2 {
            let tx = sender.clone();
            let mut tray = LinuxTray {
                dispatch: Box::new(move |id| tx.send(id).unwrap()),
            };
            tray.activate(0, 0, None);
            assert_eq!(receiver.try_recv().unwrap(), TRAY_MENU_SHOW_ID);
            let mut expected = vec![TRAY_MENU_SHOW_ID];
            if cfg!(debug_assertions) || cfg!(feature = "devtools") {
                expected.push(TRAY_MENU_DEVTOOLS_ID);
            }
            expected.push(TRAY_MENU_QUIT_ID);
            let menu = tray.menu();
            assert_eq!(menu.len(), expected.len());
            for (item, id) in menu.into_iter().zip(expected) {
                let MenuItem::Standard(action) = item else {
                    panic!("expected a standard menu item");
                };
                (action.activate)(&mut tray, None);
                assert_eq!(receiver.try_recv().unwrap(), id);
            }
            assert!(receiver.try_recv().is_err());
        }
    }

    #[test]
    fn tray_icon_matches_the_window_in_argb_order() {
        let tray = LinuxTray {
            dispatch: Box::new(|_| {}),
        };
        let images = tray.icon_pixmap();
        let image = &images[0];
        let rgba = icon::rgba();
        assert_eq!(image.data.len(), rgba.len());
        for (src, dst) in rgba
            .as_chunks::<4>()
            .0
            .iter()
            .zip(image.data.as_chunks::<4>().0)
        {
            assert_eq!(*dst, [src[3], src[0], src[1], src[2]]);
        }
    }
}
