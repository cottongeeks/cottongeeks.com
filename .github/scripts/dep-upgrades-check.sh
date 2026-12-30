#!/usr/bin/env bash
# Check for and apply npm dependency upgrades in one npm project.
#
# Usage: NCU_TARGET=minor|latest dep-upgrades-check.sh <project-dir> <report-file>
#
# NCU_TARGET=minor keeps each dependency within its major version; latest
# crosses majors. With NCU_TARGET=latest this reports
# nothing unless some dependency has a new major, so the majors PR only exists
# when there are majors to review.
#
# On success:
#   - If upgrades were applied: writes a human-readable report to <report-file>
#   - If no upgrades were available: leaves <report-file> empty

set -euo pipefail

PROJECT_DIR="$1"
REPORT_FILE="$2"

# Start with an empty report so callers can detect "no updates" by file size.
: > "$REPORT_FILE"

cd "$PROJECT_DIR"

# Version policy, with the target appended per call below:
#   --cooldown: versions must be 3 days old, so a compromised release is
#     likely pulled before it can merge automatically.
#   --peer: hold back an upgrade until the installed packages that peer-depend
#     on it support it. Without it, `npm install` fails with ERESOLVE.
COOLDOWN_DAYS=3
NCU_BASE=(npx npm-check-updates --cooldown "$COOLDOWN_DAYS" --peer)
NCU=("${NCU_BASE[@]}" --target "${NCU_TARGET:-latest}")

# Capture a readable before → after summary for the eventual PR body.
REPORT=$("${NCU[@]}" 2>/dev/null | grep -v '^Run ' || true)

# Use jsonUpgraded to reliably detect whether anything can be updated.
UPGRADES=$("${NCU[@]}" --jsonUpgraded 2>/dev/null || echo '{}')
if [ "$UPGRADES" = '{}' ] || [ -z "$UPGRADES" ]; then
  echo "No dependency updates available for $PROJECT_DIR."
  exit 0
fi

# The majors PR is only worth opening when it holds more than the within-major
# PR already does.
if [ "${NCU_TARGET:-latest}" = "latest" ]; then
  WITHIN_MAJOR=$("${NCU_BASE[@]}" --target minor --jsonUpgraded 2>/dev/null || echo '{}')
  if [ "$UPGRADES" = "$WITHIN_MAJOR" ]; then
    echo "No major upgrades available for $PROJECT_DIR."
    exit 0
  fi
fi

# npm can resolve a caret range to a newer release than the one NCU selected.
"${NCU[@]}" -u
npm install --min-release-age="$COOLDOWN_DAYS"

# Persist the readable report for the PR body.
printf '%s\n' "$REPORT" > "$REPORT_FILE"
