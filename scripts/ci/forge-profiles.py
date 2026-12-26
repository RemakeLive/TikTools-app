"""Manual #232 experiment. Only the sandbox CLI build profile varies."""

import json
import os
import re
import statistics
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from itertools import product
from pathlib import Path

ROOT = Path(".tiktools-forge/v0.2.3")
FORGE = ["node", "scripts/build/cargo-with-linker.mjs", "--forge"]
SAMPLES = set(product("123", ("dev", "test"), ("cold", "warm")))


def artifacts(output):
    units = []
    for line in output.splitlines():
        if not line.startswith("{"):
            continue
        message = json.loads(line)
        if message.get("reason") != "compiler-artifact":
            continue
        target = message["target"]
        # Local package IDs can include absolute checkout paths.
        units.append(dict(package=message["package_id"].rsplit("/", 1)[-1],
                          target=target["name"], kind=target["kind"],
                          features=message["features"], profile=message["profile"],
                          fresh=message["fresh"]))
    if not units:
        raise ValueError("Missing Cargo compiler artifacts")
    return units


def cases(output):
    return sorted(re.findall(r"^test (.+) \.\.\. (ok|ignored)\b", output, re.M))


def measure(folder, mode):
    pair, profile = os.environ["PAIR"], os.environ["CLI_PROFILE"]
    if (pair, profile, mode) not in SAMPLES:
        raise ValueError("Invalid sample")
    warm = mode == "warm"
    os.environ["TIKTOOLS_FORGE_STORE_PROBE"] = "1" if warm else "0"
    prefix = "probe-" if warm else ""
    if any((ROOT / (prefix + name)).exists() for name in ("target", "build")):
        raise ValueError("Cargo output must be clean")
    if (ROOT / "home/store").exists() != warm:
        raise ValueError("Unexpected initial Forge store state")
    seconds = {}

    def run(name, command):
        start = time.monotonic()
        print(f"::group::{name}", flush=True)
        result = subprocess.run(command, stdout=subprocess.PIPE, text=True)
        seconds[name] = round(time.monotonic() - start, 3)
        if result.returncode:
            print(result.stdout)
            result.check_returncode()
        print(f"::endgroup::\n{name} {seconds[name]}s", flush=True)
        return result.stdout

    start = time.monotonic()
    log = run("workspace", ["bash", "scripts/ci/forge-pilot.sh", "ci"])
    if warm and not re.search(r"forge: [1-9]\d* units? from the store", re.sub(r"\x1b\[[0-9;]*m", "", log)):
        raise ValueError("No warm workspace store hits")
    junit = ET.parse(folder.parent / "forge-fast.xml")
    workspace = sorted((c.attrib["classname"], c.attrib["name"], c.find("skipped") is not None)
                       for c in junit.iter("testcase"))
    docs = run("doctests", FORGE + ["test", "--workspace", "--locked", "--doc", "--", "--test-threads=1"])
    run("clippy", FORGE + ["clippy", "--workspace", "--all-targets", "--all-features", "--locked", "--", "-D", "warnings"])
    cli = ["-p", "tiktools-cli", "--locked", "--message-format=json"]
    web = run("local_web", FORGE + ["test", *cli, "--features", "local-web"])
    build = run("build", FORGE + ["build", *cli, "--bin", "tiktools", "--profile", profile,
                                  "--features", "local-web,serde_json/preserve_order"])
    run("sandbox", [ROOT / (prefix + "target/debug/tiktools"), "api", "verify", "--sandbox"])
    seconds["through_sandbox"] = round(time.monotonic() - start, 3)
    report = dict(sha=os.environ["GITHUB_SHA"], pair=pair, profile=profile, mode=mode,
                  seconds=seconds, tests=dict(workspace=workspace, doctests=cases(docs), local_web=cases(web)),
                  build=artifacts(build), local_web=artifacts(web))
    folder.mkdir(exist_ok=True)
    (folder / f"{mode}.json").write_text(json.dumps(report))


def compare(reports, sha):
    samples = {(r["pair"], r["profile"], r["mode"]): r for r in reports}
    if len(reports) != len(SAMPLES) or samples.keys() != SAMPLES:
        raise ValueError("Expected three complete cold and warm pairs")
    tests = reports[0]["tests"]
    if (not any(not ignored for _, _, ignored in tests["workspace"])
            or not all(any(status == "ok" for _, status in tests[key]) for key in ("local_web", "doctests"))):
        raise ValueError("Missing test inventory")
    if any(r["sha"] != sha or r["tests"] != tests for r in reports):
        raise ValueError("Different commit or test inventory")
    print("Matching test inventories including ignored cases")
    for name, items in tests.items():
        print(f"- {name} {len(items)}")
    print("\nMedian wall seconds from workspace start through sandbox, excluding setup and upload.\n")
    print("| Store | Profile | CLI build | Through sandbox | Fresh CLI artifacts |")
    print("|---|---|---:|---:|---:|")
    for mode, profile in product(("cold", "warm"), ("dev", "test")):
        rows = [samples[pair, profile, mode] for pair in "123"]
        build = statistics.median(r["seconds"]["build"] for r in rows)
        total = statistics.median(r["seconds"]["through_sandbox"] for r in rows)
        fresh = statistics.median(sum(a["fresh"] for a in r["build"]) for r in rows)
        print(f"| {mode} | {profile} | {build} | {total} | {fresh} |")


if __name__ == "__main__":
    directory = Path(os.environ["RUNNER_TEMP"]) / "cli-profiles"
    if sys.argv[1] == "compare":
        compare([json.loads(p.read_text()) for p in directory.glob("*/*.json")], os.environ["GITHUB_SHA"])
    else:
        measure(directory, sys.argv[1])
