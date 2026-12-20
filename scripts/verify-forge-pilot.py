"""Validate the Forge pilot against an independently checked Linux inventory."""

import hashlib
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

# Baseline: successful GitHub Forge workspace job 155911175034
# (workflow run 50529028737), whose 2,371 passed IDs differ from the
# historical Nextest-paired run only by the two moved Unix socket tests.
# Subtract the exact CappedLine cases moved by RemakeLive/host-runtime#2:
#   tiktools-control-api  transport::tests::capped_frame_reader_retains_progress_across_pending_reads
#   tiktools-control-api  transport::tests::capped_response_reader_handles_saturation_and_keeps_the_next_frame
# Sort passing "classname\tname\n" rows before hashing, as below.
BASELINE_NAMES_SHA256 = "64a562d7790ba0fe390fdb8ed7eb0753c93bc9e4e96afb72f594b474ac0fa0a9"
BASELINE_EXECUTED = 2369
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
    selected = os.environ.get("TIKTOOLS_CI_RUST_CRATES", "").split(",")
    needs_sentinel = selected == [""] or "tiktools-core" in selected
    print(f"Forge CI: {executed} executed, {skipped} ignored; application sentinel: {passed_sentinel}")
    if not executed or failed or len(ids) != len(cases) or (needs_sentinel and not passed_sentinel):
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
