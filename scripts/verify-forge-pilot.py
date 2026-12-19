"""Validate the pilot's Linux test inventory against the Linux Nextest inventory."""

import hashlib
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

# Passed inventory from the exact post-merge Nextest job 155864646363
# (workflow run 50514079885). Nextest logged skipped counts but not their IDs.
BASELINE_NAMES_SHA256 = "1615eed1314317399ab3a78a371afb6d0acd44fddc4b6c01724d82213b9444dd"
BASELINE_EXECUTED = 2373
BASELINE_SKIPPED = 19

report = Path(sys.argv[1])
if not report.is_file():
    sys.exit("Forge did not produce its test report; the pilot is incomplete.")

cases = ET.parse(report).getroot().findall(".//testcase")
ids = {(case.get("classname"), case.get("name")) for case in cases}
skipped = sum(case.find("skipped") is not None for case in cases)
failed = sum(
    any(case.find(tag) is not None for tag in ("failure", "error", "flakyFailure"))
    for case in cases
)
executed = len(cases) - skipped

if len(sys.argv) > 2 and sys.argv[2] == "ci":
    # Do not freeze the required lane to the historical inventory: tests can be
    # added or moved upstream. Keep the critical application integration gate.
    sentinel = "::e2e_batched_likes_trigger_saved_150_goals_without_breaking_old_templates"
    passed_sentinel = any(
        "tiktools-core" in case.get("classname", "").replace("_", "-")
        and case.get("name", "").endswith(sentinel)
        and not any(case.find(tag) is not None for tag in ("skipped", "failure", "error", "flakyFailure"))
        for case in cases
    )
    print(f"Forge CI: {executed} executed, {skipped} ignored; application sentinel: {passed_sentinel}")
    if not executed or failed or len(ids) != len(cases) or not passed_sentinel:
        sys.exit("Forge workspace tests were incomplete or did not pass.")
    sys.exit(0)



def inventory_hash(ignored):
    names = sorted(
        f"{case.attrib['classname']}\t{case.attrib['name']}\n"
        for case in cases
        if (case.find("skipped") is not None) == ignored
    )
    return hashlib.sha256("".join(names).encode()).hexdigest()


same_inventory = (
    inventory_hash(ignored=False) == BASELINE_NAMES_SHA256
)
summary = (
    f"Forge pilot: {executed} executed, {skipped} ignored, "
    f"{failed} failed or flaky, {len(cases) - len(ids)} duplicate test IDs; "
    f"same test inventory as baseline: {same_inventory}."
)
print(summary)
if path := os.environ.get("GITHUB_STEP_SUMMARY"):
    with open(path, "a", encoding="utf-8") as output:
        print(summary, file=output)

if not same_inventory or (executed, skipped, failed, len(cases) - len(ids)) != (BASELINE_EXECUTED, BASELINE_SKIPPED, 0, 0):
    sys.exit("Forge must match the pinned Linux baseline and pass every selected test.")
