"""Exercise built controls with WebKitGTK and the shared fictional host."""
import functools
import http.server
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "dist/web"
TIMEOUT = 15


def launch():
    with tempfile.TemporaryDirectory() as home:
        env = dict(os.environ, HOME=home, XDG_CONFIG_HOME=home, XDG_CACHE_HOME=home,
                   XDG_DATA_HOME=home, GDK_BACKEND="x11", LIBGL_ALWAYS_SOFTWARE="1",
                   LANGUAGE="en", LANG="C.UTF-8", LC_ALL="C.UTF-8")
        env.pop("WAYLAND_DISPLAY", None)
        subprocess.run(["xvfb-run", "-a", sys.executable, __file__, "--isolated"],
                       cwd=ROOT, env=env, check=True, timeout=90)


def smoke():
    import gi
    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import GLib, Gtk, WebKit2

    print("WebKitGTK", WebKit2.get_major_version(), WebKit2.get_minor_version(),
          WebKit2.get_micro_version(), subprocess.check_output(
              ["git", "rev-parse", "HEAD"], text=True).strip())
    fixture = subprocess.check_output(["bun", "-e", """
        import { emptyState } from './tests/e2e/fixtures/states.ts';
        import { RANKINGS_HOST } from './tests/e2e/fixtures/rankings-host.ts';
        import { STORAGE_KEY } from './tests/shared/index.ts';
        console.log(JSON.stringify([emptyState(), RANKINGS_HOST, STORAGE_KEY.locale]));
    """], text=True)
    state, rankings, locale_key = json.loads(fixture)
    host = Path("tests/e2e/fixtures/host-init.js").read_text()
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    window = Gtk.Window()
    window.set_default_size(1366, 930)

    def open_page(route):
        manager = WebKit2.UserContentManager()
        script = f"localStorage.setItem({json.dumps(locale_key)}, 'en');\n"
        script += "window.__TIKTOOLS_E2E_STATE__=" + json.dumps(state) + ";\n" + host + "\n" + rankings
        manager.add_script(WebKit2.UserScript.new(script, WebKit2.UserContentInjectedFrames.TOP_FRAME,
                                                   WebKit2.UserScriptInjectionTime.START, None, None))
        view = WebKit2.WebView.new_with_user_content_manager(manager)
        window.add(view)
        window.show_all()
        view.grab_focus()
        view.load_uri(f"http://127.0.0.1:{server.server_port}/#/{route}")
        return view

    def check(label, expression):
        deadline = time.monotonic() + TIMEOUT
        results = []

        def complete(browser, result):
            try:
                results.append(browser.evaluate_javascript_finish(result).to_boolean())
            except GLib.Error:
                results.append(False)

        while time.monotonic() < deadline:
            results.clear()
            view.evaluate_javascript(f"Boolean((()=>{{{expression}}})())", -1, None, None, None, complete)
            while not results and time.monotonic() < deadline:
                GLib.MainContext.default().iteration(False)
                time.sleep(0.005)
            if results and results[0]:
                print("PASS", label, flush=True)
                return
            time.sleep(0.05)
        raise RuntimeError(label)

    def key(name):
        subprocess.run(["xdotool", "key", name], check=True)

    try:
        state["liveStatus"].update(connected=True, uniqueId="creator", roomId="room", connectionId="c")
        view = open_page("rankings")
        check("open ranking", """
            const button = [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='New ranking');
            if (!button) return false;
            button.click();
            return true;
        """)
        check("label focuses ranking ID", """
            const label = [...document.querySelectorAll('label')].find(l=>l.innerText.includes('Ranking ID'));
            if (!label?.control) return false;
            label.click();
            return label.control === document.activeElement;
        """)
        key("Tab")
        check("Tab reaches creator", """
            return [...document.querySelectorAll('label')].some(l=>
                l.innerText.includes('Creator ID') && l.control === document.activeElement);
        """)
        check("focus collapsed controls", """
            const b = [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Advanced options'));
            b.focus();
            return b.getAttribute('aria-expanded') === 'false';
        """)
        key("Return")
        check("Enter expands advanced options", "return document.activeElement.getAttribute('aria-expanded')==='true' && document.querySelector('.ranking-form__advanced label')?.control?.getBoundingClientRect().height > 0 && !document.getAnimations().some(a=>a.playState==='running' && a.effect?.getTiming().iterations===1);")
        key("Tab")
        check("Tab enters advanced controls", "return !!document.activeElement.closest('.ranking-form__advanced');")
        check("advanced label focuses its control", """
            const label = [...document.querySelectorAll('.ranking-form__advanced label')].find(l=>l.control);
            label.click();
            return label.control === document.activeElement;
        """)
        view.destroy()
        state["liveStatus"].update(connected=False, uniqueId=None, roomId=None, connectionId=None)
        view = open_page("connections")
        check("enable dummy session field", """
            const label = [...document.querySelectorAll('label')].find(l=>l.innerText.includes('Use a session cookie'));
            if (!label) return false;
            label.click();
            return true;
        """)
        check("secret initially masked", """
            const field = document.querySelector('#live-cookie');
            if (field?.type !== 'password') return false;
            field.value = 'fictional-test-value';
            field.dispatchEvent(new Event('input', {bubbles:true}));
            return true;
        """)
        for action, kind in [("Show", "text"), ("Hide", "password")]:
            check(action, f"""
                const button = document.querySelector('button[aria-label="{action} value"]');
                if (!button) return false;
                button.click();
                return true;
            """)
            check("preserve value in " + kind, f"""
                const field = document.querySelector('#live-cookie');
                return field.type === '{kind}' && field.value === 'fictional-test-value';
            """)
    finally:
        window.destroy()
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    if sys.argv[1:] == ["--isolated"]:
        smoke()
    else:
        launch()
