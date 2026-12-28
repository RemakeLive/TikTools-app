"""Test the real Linux tray against an isolated StatusNotifierWatcher and Xvfb."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import time

import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib


WATCHER = "org.kde.StatusNotifierWatcher"
ITEM = "org.kde.StatusNotifierItem"
PROPERTIES = "org.freedesktop.DBus.Properties"


class Watcher(dbus.service.Object):
    def __init__(self, bus):
        self.name = dbus.service.BusName(WATCHER, bus=bus, do_not_queue=True)
        super().__init__(self.name, "/StatusNotifierWatcher")
        self.item = None
        self.host_available = True

    @dbus.service.method(WATCHER, in_signature="s", out_signature="", sender_keyword="sender")
    def RegisterStatusNotifierItem(self, name, sender=None):
        self.item = (sender, name) if name.startswith("/") else (name, "/StatusNotifierItem")

    @dbus.service.method(PROPERTIES, in_signature="ss", out_signature="v")
    def Get(self, interface, key):
        if interface == WATCHER and key == "IsStatusNotifierHostRegistered":
            return dbus.Boolean(self.host_available)
        raise dbus.exceptions.DBusException("Unknown property")


def wait_for(check, app, description):
    deadline = time.monotonic() + 20
    context = GLib.MainContext.default()
    while time.monotonic() < deadline:
        if app.poll() is not None:
            raise RuntimeError("Application exited before " + description)
        while context.pending():
            context.iteration(False)
        value = check()
        if value:
            return value
        time.sleep(0.05)
    raise RuntimeError("Timed out waiting for " + description)


def exercise(bus, watcher, app):
    name, path = wait_for(lambda: watcher.item, app, "tray registration")
    item = bus.get_object(name, path)
    props = dbus.Interface(item, PROPERTIES)
    if props.Get(ITEM, "Id") != "tiktools-tray" or not props.Get(ITEM, "IconPixmap"):
        raise RuntimeError("Incorrect tray identity or missing icon")
    menu = dbus.Interface(bus.get_object(name, props.Get(ITEM, "Menu")), "com.canonical.dbusmenu")
    _, layout = menu.GetLayout(0, 1, [])
    labels = {child[1]["label"]: child[0] for child in layout[2]}

    def click(label):
        menu.Event(labels[label], "clicked", dbus.Int32(0), 0)

    def visible():
        search = subprocess.run(["xdotool", "search", "--onlyvisible", "--all", "--pid",
                                 str(app.pid), "--name", "RemakeLive Studio"], capture_output=True, text=True)
        return search.stdout.splitlines()[:1]

    for restore in (lambda: dbus.Interface(item, ITEM).Activate(0, 0), lambda: click("Show RemakeLive Studio")):
        window = wait_for(visible, app, "visible window")[0]
        subprocess.run(["xdotool", "windowactivate", "--sync", window, "key", "alt+F4"],
                       timeout=5, check=True)
        wait_for(lambda: not visible(), app, "hide to tray")
        restore()
        wait_for(visible, app, "tray activation")
    # A watcher can retain its bus name after the actual panel disappears.
    # The hidden window must return without requiring a tray click.
    window = wait_for(visible, app, "visible window before host loss")[0]
    subprocess.run(["xdotool", "windowactivate", "--sync", window, "key", "alt+F4"],
                   timeout=5, check=True)
    wait_for(lambda: not visible(), app, "hide before tray host loss")
    watcher.host_available = False
    wait_for(visible, app, "restore after tray host disappears")
    watcher.host_available = True
    click("Quit")
    if app.wait(timeout=15) != 0:
        raise RuntimeError("Tray quit failed")


def session(binary):
    DBusGMainLoop(set_as_default=True)
    bus = dbus.SessionBus()
    watcher = Watcher(bus)
    with subprocess.Popen(["openbox", "--sm-disable"]) as manager:
        try:
            for _ in range(2):
                watcher.item = None
                with subprocess.Popen([binary]) as app:
                    try:
                        exercise(bus, watcher, app)
                    finally:
                        if app.poll() is None:
                            app.kill()
        finally:
            manager.terminate()
    print("Tray registration, icon, hide, activation, Show and Quit passed on both starts")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as home:
        runtime = Path(home, "runtime")
        runtime.mkdir(mode=0o700)
        env = dict(PATH=os.environ["PATH"], HOME=home, XDG_RUNTIME_DIR=str(runtime),
                   LANG="C.UTF-8", GDK_BACKEND="x11", XDG_SESSION_TYPE="x11", GIO_USE_VFS="local",
                   LIBGL_ALWAYS_SOFTWARE="1", WEBKIT_DISABLE_DMABUF_RENDERER="1",
                   TIKTOOLS_HOME=home, TIKTOOLS_DATA_DIR=str(Path(home, "data")),
                   TIKTOOLS_CLOUD_ORIGIN="", TIKTOOLS_IPC_NAME="test-tray-" + str(os.getpid()))
        # Only the nested process can drive a window. It never inherits a user display or bus.
        runner = 'import runpy,sys; runpy.run_path(sys.argv[1])["session"](sys.argv[2])'
        subprocess.run(["dbus-run-session", "--", "xvfb-run", "-a", sys.executable, "-c",
                        runner, __file__, str(Path(sys.argv[1]).resolve())], env=env,
                       check=True, timeout=120)
