"""Manually replay full and dependency-only Rust cache scopes on Linux."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import signal
import subprocess
import sys
from time import monotonic

MAX_SECONDS = 600
DEPENDENCIES = ("cargo/registry", "cargo/git")
SCOPES = {
    "full": (*DEPENDENCIES, "target"),
    "dependencies": DEPENDENCIES,
}
CARGO_WRAPPERS = ("scripts/build/cargo-with-linker.mjs", "scripts/cargo-with-linker.mjs")
SMOKE = ["build", "-p", "tiktools-cli", "--locked", "--offline"]
TOOLCHAIN = "1.100.1"


def git(repo, *args):
    return subprocess.check_output(["git", "-C", repo, *args], stderr=subprocess.PIPE)


def cargo_command(repo, revision):
    # The seed and measured revision can straddle a repository layout change.
    paths = git(repo, "ls-tree", "--name-only", revision, "--", *CARGO_WRAPPERS).decode().splitlines()
    for wrapper in CARGO_WRAPPERS:
        if wrapper in paths:
            return ["node", wrapper, *SMOKE]
    raise ValueError(f"No Cargo wrapper found in {revision}")


def run(args, *, output, deadline, **kwargs):
    remaining = deadline - monotonic()
    if remaining <= 0:
        raise TimeoutError("Arm exceeded its time budget")
    start = monotonic()
    with subprocess.Popen(args, stderr=output, start_new_session=True, **kwargs) as process:
        try:
            rc = process.wait(timeout=remaining)
        except subprocess.TimeoutExpired as error:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            process.wait()
            raise TimeoutError("Arm exceeded its time budget") from error
        if rc:
            raise subprocess.CalledProcessError(rc, args)
    return round(monotonic() - start, 3)


def source_tree(repo, revision, source, root, deadline, log, seed=None):
    # Use only committed files. Reuse the same absolute path for all builds.
    if seed is not None:
        source.rename(root / "seed-source")
    source.mkdir()
    archive = root / "source.tar"
    with archive.open("wb") as stream:
        run(["git", "-C", repo, "archive", revision],
            stdout=stream, output=log, deadline=deadline)
    run(["tar", "-xf", archive, "-C", source], stdout=log, output=log, deadline=deadline)
    if seed is not None:
        # git archive uses the commit timestamp, which could make changed
        # sources appear older than restored Cargo fingerprints. Preserve the
        # seed timestamps for unchanged files and freshly touch changed ones.
        changed = set(git(repo, "diff", "--no-renames", "--name-only", "-z", seed, revision).split(b"\0"))
        for entry in git(repo, "ls-tree", "-rz", "--name-only", revision).split(b"\0"):
            if not entry:
                continue
            path = Path(os.fsdecode(entry))
            current, previous = source / path, root / "seed-source" / path
            if current.is_symlink() or not current.is_file():
                continue
            if entry in changed:
                os.utime(current)
            elif previous.is_file():
                stamp = previous.stat()
                os.utime(current, ns=(stamp.st_atime_ns, stamp.st_mtime_ns))


def seed_scenarios(repo, seed, source, state, root, deadline, report, rust_bin, command):
    report["seed"] = {"command": command}
    with (root / "seed.log").open("wb") as log:
        source_tree(repo, seed, source, root, deadline, log)
        # Cargo may not need any Git dependency on a future revision. Keep
        # both paths in both archives even if one is empty.
        for name in DEPENDENCIES:
            (state / name).mkdir(parents=True)
        env = cargo_environment(state, rust_bin)
        report["seed"]["fetchSeconds"] = run(
            ["cargo", "fetch", "--locked"],
            cwd=source, env=env, stdout=log, output=log, deadline=deadline,
        )
        report["seed"]["coldCargoSeconds"] = run(
            command, cwd=source, env=env,
            stdout=log, output=log, deadline=deadline,
        )
        for arm, paths in SCOPES.items():
            archive = root / (arm + ".tar.zst")
            report["seed"][arm + "ArchiveSeconds"] = run(
                ["tar", "--zstd", "-cf", archive, "-C", state, *paths],
                stdout=log, output=log, deadline=deadline,
            )
        # Do not remove the potentially large target in the timed window.
        state.rename(root / "seed-state")


def cargo_environment(state, rust_bin):
    # Keep developer Cargo/rustc overrides out of the paired samples. Cargo
    # home is created here; no credentials or local cache files are copied.
    home = state / "home"
    home.mkdir(exist_ok=True)
    env = {key: os.environ[key] for key in ("LANG", "LC_ALL") if key in os.environ}
    return env | {
        # Some shells put a Cargo caching shim first. The pinned toolchain
        # must precede it even when the project wrapper's kache is disabled.
        "PATH": str(rust_bin) + os.pathsep + os.environ["PATH"],
        "HOME": str(home),
        "RUSTUP_HOME": os.environ.get("RUSTUP_HOME") or str(Path.home() / ".rustup"),
        "CARGO_HOME": str(state / "cargo"),
        "CARGO_TARGET_DIR": str(state / "target"),
        "CARGO_BUILD_JOBS": "1",
        "CARGO_INCREMENTAL": "0",
        "CARGO_PROFILE_DEV_DEBUG": "1",
        "CARGO_PROFILE_TEST_DEBUG": "1",
        "TIKTOOLS_KACHE": "0",
        "ZSTD_NBTHREADS": "1",
    }


def timed_arm(arm, source, state, root, budget, row, rust_bin, command):
    archive = root / (arm + ".tar.zst")
    state.mkdir()
    row["archiveBytes"] = archive.stat().st_size
    row["target"] = "restored" if arm == "full" else "cold"
    start = monotonic()
    deadline = start + budget
    try:
        with (root / (arm + ".log")).open("wb") as log:
            row["restoreSeconds"] = run(
                ["tar", "--zstd", "-xf", archive, "-C", state],
                stdout=log, output=log, deadline=deadline,
            )
            if (state / "target").is_dir() != (arm == "full"):
                raise ValueError(f"Unexpected target contents before building {arm}")
            row["cargoSeconds"] = run(
                command, cwd=source, env=cargo_environment(state, rust_bin),
                stdout=log, output=log, deadline=deadline,
            )
            row["status"] = "passed"
    finally:
        row["totalSeconds"] = round(monotonic() - start, 3)
        # The next build sees the same filesystem paths but no prior build state.
        state.rename(root / (arm + "-state"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New disposable output directory")
    parser.add_argument("--repo", type=Path, default=Path.cwd())
    parser.add_argument("--seed", default="HEAD", help="Revision used to seed both caches")
    parser.add_argument("--revision", default="HEAD", help="Same revision built in both arms")
    parser.add_argument("--order", choices=("full-first", "dependencies-first"), default="full-first")
    parser.add_argument("--budget", type=int, default=MAX_SECONDS, help="Seconds per seed or arm")
    args = parser.parse_args()
    if sys.platform != "linux":
        parser.error("Run this Linux Rust lane experiment on Linux")
    if not 1 <= args.budget <= MAX_SECONDS:
        parser.error(f"Budget must be 1 to {MAX_SECONDS} seconds")
    for tool in ("git", "rustup", "node", "tar", "zstd"):
        if shutil.which(tool) is None:
            parser.error(f"Required executable not found: {tool}")
    located = subprocess.run(
        ["rustup", "which", "--toolchain", TOOLCHAIN, "cargo"],
        capture_output=True, text=True, timeout=15,
    )
    cargo_path = Path(located.stdout.strip())
    if located.returncode or not cargo_path.is_absolute() or not cargo_path.is_file():
        parser.error(f"Install the pinned Rust {TOOLCHAIN} toolchain before running")
    rust_bin = cargo_path.parent
    repo = args.repo.resolve()
    seed = git(repo, "rev-parse", "--verify", "--end-of-options", args.seed + "^{commit}").decode().strip()
    revision = git(repo, "rev-parse", "--verify", "--end-of-options", args.revision + "^{commit}").decode().strip()
    try:
        lockfile = git(repo, "show", revision + ":Cargo.lock")
        if lockfile != git(repo, "show", seed + ":Cargo.lock"):
            parser.error("Seed and measured revisions must have the same Cargo.lock")
    except subprocess.CalledProcessError:
        parser.error("Both revisions must have a committed Cargo.lock")
    try:
        seed_command = cargo_command(repo, seed)
        command = cargo_command(repo, revision)
    except ValueError as error:
        parser.error(str(error))
    root = args.output.resolve()
    root.mkdir(mode=0o700)
    source, state = root / "app", root / "state"
    order = list(SCOPES) if args.order == "full-first" else list(reversed(SCOPES))
    report = {
        "scope": "local single-package build; no cache service, upload or retention",
        "seedRevision": seed,
        "revision": revision,
        "lockSha256": hashlib.sha256(lockfile).hexdigest(),
        "toolchain": TOOLCHAIN,
        "architecture": platform.machine(),
        "command": command,
        "budgetSeconds": args.budget,
        "order": order,
        "arms": {},
    }
    status = 0
    try:
        deadline = monotonic() + args.budget
        seed_scenarios(repo, seed, source, state, root, deadline, report, rust_bin, seed_command)
        if seed != revision:
            with (root / "revision.log").open("wb") as log:
                source_tree(repo, revision, source, root, deadline, log, seed=seed)
        for arm in order:
            row = report["arms"][arm] = {}
            try:
                timed_arm(arm, source, state, root, args.budget, row, rust_bin, command)
            except (OSError, ValueError, subprocess.CalledProcessError) as error:
                row["status"] = "timeout" if isinstance(error, TimeoutError) else "failed"
                row["error"] = str(error)
                status = 1
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        report["preparationStatus"] = "timeout" if isinstance(error, TimeoutError) else "failed"
        report["preparationError"] = str(error)
        status = 1
    payload = json.dumps(report, indent=2) + "\n"
    (root / "comparison.json").write_text(payload, encoding="utf-8")
    print(payload, end="")
    print(f"Scratch path: {root}", file=sys.stderr)
    return status


if __name__ == "__main__":
    sys.exit(main())
