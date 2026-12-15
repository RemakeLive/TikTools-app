"""Validate the pilot's Linux test inventory against the Linux Nextest inventory."""

import hashlib
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

# Derived independently with cargo nextest list --workspace --locked --message-format json
# on Linux. Compared with job 152758653133, 41 TikTok cases now run in the
# standalone provider job, one mapping test was renamed and 33 tests added.
BASELINE_NAMES_SHA256 = "321602f263ed8bdb9d6913f89ad26572df0e029d2323766bdaf9b7c44544a282"

# The 17 ignored tests from the original 81 binaries plus the native broker
# smoke from #241. The two desktop jobs run that smoke separately.
BASELINE_IGNORED_SHA256 = "c0266f694794a691edacbe9821bfe27c93e189188840b1abc1f39e887483e55a"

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

if not same_inventory or (executed, skipped, failed, len(cases) - len(ids)) != (2586, 18, 0, 0):
    sys.exit("The pilot must match the pinned Linux baseline and pass every selected test.")
