"""Fixture verification for the manual Rust cache replay."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

SCRIPT = Path(__file__).with_name("compare-rust-cache.py").resolve()
REAL_GIT = shutil.which("git")
FAKE_TOOLS = """#!/bin/sh
set -eu
case "$(basename "$0")" in
    cargo)
        test "$*" = 'fetch --locked'
        test "$CARGO_HOME" != "$HOME/.cargo"
        mkdir -p "$CARGO_HOME/registry" "$CARGO_HOME/git"
        printf registry > "$CARGO_HOME/registry/dependency"
        printf git > "$CARGO_HOME/git/dependency"
        ;;
    node)
        case "$1" in
            scripts/cargo-with-linker.mjs|scripts/build/cargo-with-linker.mjs) ;;
            *) exit 1 ;;
        esac
        test -f "$1"
        shift
        test "$*" = 'build -p tiktools-cli --locked --offline'
        test "$TIKTOOLS_KACHE" = 0
        test "$CARGO_INCREMENTAL" = 0
        test "$CARGO_PROFILE_DEV_DEBUG" = 1
        test -f "$CARGO_HOME/registry/dependency"
        test -f "$CARGO_HOME/git/dependency"
        if test -e "$CARGO_TARGET_DIR/marker"; then
            printf 'warm:%s\\n' "$(cat source.txt)"
        else
            printf 'cold:%s\\n' "$(cat source.txt)"
        fi
        mkdir -p "$CARGO_TARGET_DIR"
        printf build > "$CARGO_TARGET_DIR/marker"
        ;;
    *) exit 1 ;;
esac
"""


@unittest.skipUnless(sys.platform == "linux" and shutil.which("zstd"), "Linux zstd required")
class ManualReplay(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.git("init", "-q")
        (self.repo / "Cargo.lock").write_text("fixture-lock\n", encoding="utf-8")
        (self.repo / "source.txt").write_text("before\n", encoding="utf-8")
        (self.repo / "scripts").mkdir()
        (self.repo / "scripts/cargo-with-linker.mjs").touch()
        self.commit("seed")
        self.bin = self.root / "bin"
        self.bin.mkdir()
        self.rust_bin = self.root / "toolchain" / "bin"
        self.rust_bin.mkdir(parents=True)
        for stub in (self.rust_bin / "cargo", self.bin / "node"):
            stub.write_text(FAKE_TOOLS, encoding="utf-8")
            stub.chmod(0o700)
        shim = self.bin / "cargo"
        shim.write_text("#!/bin/sh\nexit 37\n", encoding="utf-8")
        shim.chmod(0o700)
        rustup = self.bin / "rustup"
        rustup.write_text(f"#!/bin/sh\nset -eu\ntest \"$*\" = 'which --toolchain 1.100.1 cargo'\nprintf '%s\\n' '{self.rust_bin}/cargo'\n", encoding="utf-8")
        rustup.chmod(0o700)
        self.env = os.environ | {
            "PATH": f"{self.bin}:{os.environ['PATH']}",
            "CARGO_HOME": str(self.root / "unrelated-cargo-home"),
            "CARGO_TARGET_DIR": str(self.root / "unrelated-target"),
        }

    def git(self, *args, **kwargs):
        return subprocess.run([REAL_GIT, "-C", self.repo, *args], check=True, **kwargs)

    def commit(self, message):
        self.git("add", ".")
        self.git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                 "commit", "-qm", message)

    def replay(self, *args, expect_success=True):
        command = [sys.executable, SCRIPT, self.root / "out", "--repo", self.repo, *args]
        return subprocess.run(command, env=self.env, check=expect_success, capture_output=True, text=True)

    def test_replays_both_scopes_on_one_updated_checkout(self):
        (self.repo / "source.txt").write_text("after\n", encoding="utf-8")
        (self.repo / "scripts/build").mkdir()
        (self.repo / "scripts/cargo-with-linker.mjs").rename(self.repo / "scripts/build/cargo-with-linker.mjs")
        self.commit("update")
        result = self.replay("--seed", "HEAD^", "--order", "dependencies-first", "--budget", "15")
        report = json.loads(result.stdout)
        self.assertEqual(report["order"], ["dependencies", "full"])
        self.assertNotEqual(report["seedRevision"], report["revision"])
        self.assertEqual(report["seed"]["command"][1], "scripts/cargo-with-linker.mjs")
        self.assertEqual(report["command"][1], "scripts/build/cargo-with-linker.mjs")
        self.assertGreater(report["arms"]["full"]["archiveBytes"], report["arms"]["dependencies"]["archiveBytes"])
        for arm, temperature in (("full", "warm"), ("dependencies", "cold")):
            self.assertEqual(report["arms"][arm]["status"], "passed")
            self.assertIn(f"{temperature}:after", (self.root / "out" / f"{arm}.log").read_text())
        self.assertFalse(Path(self.env["CARGO_HOME"]).exists())
        self.assertFalse(Path(self.env["CARGO_TARGET_DIR"]).exists())

    def test_rejects_unmatched_lockfiles_before_creating_output(self):
        (self.repo / "Cargo.lock").write_text("new-lock\n", encoding="utf-8")
        self.commit("change lock")
        result = self.replay("--seed", "HEAD^", expect_success=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("same Cargo.lock", result.stderr)
        self.assertFalse((self.root / "out").exists())

    def test_reports_timeout_and_does_not_run_measurement_arms(self):
        tool = self.rust_bin / "cargo"
        tool.write_text("#!/bin/sh\nsleep 2\n", encoding="utf-8")
        result = self.replay("--budget", "1", expect_success=False)
        report = json.loads(result.stdout)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(report["preparationStatus"], "timeout")
        self.assertEqual(report["arms"], {})

    def test_does_not_use_existing_output_directory_or_unbounded_budget(self):
        result = self.replay("--budget", "601", expect_success=False)
        self.assertEqual(result.returncode, 2)
        self.assertIn("1 to 600 seconds", result.stderr)
        (self.root / "out").mkdir()
        sentinel = self.root / "out" / "sentinel"
        sentinel.write_text("keep", encoding="utf-8")
        result = self.replay(expect_success=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(sentinel.read_text(), "keep")


if __name__ == "__main__":
    unittest.main()
