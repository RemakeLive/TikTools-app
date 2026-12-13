"""Validate the pilot's Linux test inventory against the baseline on 36be5e5."""

import hashlib
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

# Name inventory of the successful Linux workspace job 151127140023.
BASELINE_NAMES_SHA256 = "bae0eed162cb385b1b6262b6e0d95f1769f84ba4d7f3d5f6a3efe69ea42d96f0"

# The separate ignored list was recorded from the same 81 local Forge binaries.
BASELINE_IGNORED_SHA256 = "7f11c809d33a22bd1b3140fad68532dd946031823071a06efaa3122a84ab0a72"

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


def inventory_hash(ignored):
    names = sorted(
        f"{case.attrib['classname']}\t{case.attrib['name']}\n"
        for case in cases
        if (case.find("skipped") is not None) == ignored
    )
    return hashlib.sha256("".join(names).encode()).hexdigest()


same_inventory = (
    inventory_hash(ignored=False) == BASELINE_NAMES_SHA256
    and inventory_hash(ignored=True) == BASELINE_IGNORED_SHA256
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

if not same_inventory or (executed, skipped, failed, len(cases) - len(ids)) != (2590, 17, 0, 0):
    sys.exit("The pilot must match the pinned Linux baseline and pass every selected test.")
