"""Smoke the staged Linux desktop and its real IPC host on a private X server."""
import functools
import http.server
import os
from pathlib import Path
import shutil
import signal
from contextlib import suppress
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[2]
STAGE = ROOT / "release/staging/RemakeLive-Studio"
TIMEOUT = 30


def launch():
    with tempfile.TemporaryDirectory() as home:
        env = dict(PATH=os.environ["PATH"], HOME=home, TIKTOOLS_HOME=home + "/profile",
                   XDG_CONFIG_HOME=home + "/config", XDG_CACHE_HOME=home + "/cache",
                   XDG_RUNTIME_DIR=home, XDG_DATA_HOME=home + "/data", TIKTOOLS_CLOUD_ORIGIN="",
                   GDK_BACKEND="x11", WEBKIT_DISABLE_DMABUF_RENDERER="1", LIBGL_ALWAYS_SOFTWARE="1",
                   LANG="C.UTF-8", LANGUAGE="en")
        run_isolated(["xvfb-run", "-a", "-s", "-screen 0 1440x960x24", "dbus-run-session",
                      "--", sys.executable, __file__, "--isolated"], env, 150)


def run_isolated(command, env, timeout):
    with subprocess.Popen(command, env=env, start_new_session=True) as runner:
        try:
            if runner.wait(timeout=timeout):
                raise subprocess.CalledProcessError(runner.returncode, command)
        finally:
            # A wrapper can exit before Xvfb, the session bus or the desktop.
            with suppress(ProcessLookupError):
                os.killpg(runner.pid, signal.SIGTERM)
                time.sleep(0.3)
                os.killpg(runner.pid, signal.SIGKILL)


def exercise():
    import gi
    gi.require_version("Atspi", "2.0")
    from gi.repository import Atspi, GLib

    def walk(node):
        yield node
        for index in range(node.get_child_count()):
            yield from walk(node.get_child_at_index(index))

    def wait(get, label):
        deadline = time.monotonic() + TIMEOUT
        while time.monotonic() < deadline:
            try:
                value = get()
                if value:
                    print("PASS", label, flush=True)
                    return value
            except GLib.Error:
                pass
            time.sleep(0.1)
        raise RuntimeError(label)

    def find(role, name):
        def locate():
            for node in walk(Atspi.get_desktop(0)):
                if node.get_role_name() == role and node.get_name() == name:
                    return node
            return None
        return wait(locate, name)

    def click(node):
        rect = node.get_extents(Atspi.CoordType.SCREEN)
        subprocess.run(["xdotool", "mousemove", str(rect.x + rect.width // 2),
                        str(rect.y + rect.height // 2), "click", "1"], check=True)

    def focus(node):
        wait(lambda: node.get_state_set().contains(Atspi.StateType.FOCUSED), "focus " + node.get_name())

    def label(node):
        # WebKit exposes the label before the input, but steppers
        # may introduce intermediate accessible containers.
        previous = None
        for item in walk(Atspi.get_desktop(0)):
            if item == node:
                break
            if item.get_role_name() == "label":
                previous = item
        if previous is None or item != node:
            raise RuntimeError("Missing label for " + node.get_name())
        click(previous)
        focus(node)

    def key(name):
        subprocess.run(["xdotool", "key", name], check=True)

    click(find("button", "New ranking"))
    label(find("entry", "Ranking ID"))
    key("Tab")
    focus(find("entry", "Creator ID"))
    advanced = find("button", "Advanced options")
    click(advanced)
    focus(advanced)
    key("Return")
    wait(lambda: not advanced.get_state_set().contains(Atspi.StateType.EXPANDED), "collapse")
    key("Return")
    wait(lambda: advanced.get_state_set().contains(Atspi.StateType.EXPANDED), "expand")
    key("Tab")
    top = find("spin button", "Top entries")
    focus(top)
    key("Tab")
    label(top)


def isolated():
    registry = shutil.which("at-spi2-registryd") or shutil.which(
        "at-spi2-registryd", path="/usr/libexec:/usr/lib")
    if registry is None:
        raise RuntimeError("Install the AT-SPI 2 registry daemon")
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=STAGE / "web")
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        # Rankings is intentionally hidden in navigation. The debug host
        # accepts a loopback URL with a fragment for this entry point.
        url = f"http://127.0.0.1:{server.server_port}/#/rankings"
        with subprocess.Popen([registry]) as service:
            try:
                with subprocess.Popen([STAGE / "tiktools-desktop"], cwd=STAGE,
                                      env=dict(os.environ, TIKTOOLS_DEV_URL=url)) as desktop:
                    try:
                        exercise()
                    finally:
                        desktop.terminate()
            finally:
                service.terminate()
                server.shutdown()


if __name__ == "__main__":
    if sys.argv[1:] == ["--isolated"]:
        isolated()
    else:
        launch()
