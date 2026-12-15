#!/usr/bin/env python3
"""Export TikTok schema data from a clean, local tiktok-signer checkout."""

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


def run(command, **kwargs):
    return subprocess.check_output(command, text=True, **kwargs)


def build_registry(signer):
    output = run(
        [
            "cargo", "build", "--locked", "-p", "ttl-live-proto",
            "--message-format=json-render-diagnostics",
        ],
        cwd=signer,
    )
    for line in output.splitlines():
        event = json.loads(line)
        if event.get("reason") != "build-script-executed":
            continue
        out = Path(event["out_dir"])
        if (out / "schema_registry.rs").is_file():
            return out
    raise SystemExit("The signer build did not produce schema_registry.rs")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("signer", type=Path, help="tiktok-signer checkout at the provider's revision")
    parser.add_argument("--check", action="store_true", help="Compare the export with the app snapshot")
    args = parser.parse_args()
    signer = args.signer.resolve()
    if run(["git", "status", "--porcelain", "--untracked-files=all"], cwd=signer).strip():
        raise SystemExit("The signer checkout has uncommitted changes")
    revision = run(["git", "rev-parse", "HEAD"], cwd=signer).strip()
    out = build_registry(signer)

    tool_dir = Path(__file__).resolve().parent
    registry = signer / "crates/ttl-live-proto/src/registry.rs"
    with tempfile.TemporaryDirectory(prefix="tiktok-contract-export-") as temporary:
        scratch = Path(temporary)
        shutil.copyfile(registry, scratch / "registry.rs")
        shutil.copyfile(tool_dir / "export.rs", scratch / "export.rs")
        executable = scratch / ("export.exe" if os.name == "nt" else "export")
        subprocess.run(
            ["rustc", "--edition=2021", "export.rs", "-o", executable],
            cwd=scratch,
            env={**os.environ, "OUT_DIR": str(out)},
            check=True,
        )
        snapshot = run([executable, revision])

    destination = (
        tool_dir.parents[2] / "crates/tiktools-contracts/src/tiktok/descriptor_snapshot.rs"
    )
    if args.check:
        if destination.read_text(encoding="utf-8") != snapshot:
            print(f"{destination} differs from the signer export at {revision}", file=sys.stderr)
            return 1
    else:
        destination.write_text(snapshot, encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
