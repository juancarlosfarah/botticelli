#!/bin/bash
# SPDX-FileCopyrightText: 2026 the authors
# SPDX-License-Identifier: AGPL-3.0-only

# Stands in for hdiutil while the build workflow packages the macOS installers:
# .github/workflows/build.yml puts it first on PATH, under the name hdiutil.
# Every command goes to /usr/bin/hdiutil unchanged, except that a `detach`
# refused with "Resource busy" (exit code 16) is tried again for up to a minute.
# electron-builder repeats a failed detach six more times, so a busy disk image
# has about seven minutes to come free before the build fails.
#
# Why: on GitHub's macOS runners, background services such as Spotlight and
# XProtect can keep a disk image busy for a while after it was written to
# (actions/runner-images#7522). electron-builder 24 retries the detach for
# about ten seconds only, and the macOS Intel job failed now and then while it
# made the DMG. electron-builder 26.0.16 and later wait longer by themselves
# (electron-userland/electron-builder#9115); this file can go then.
#
# Retries are noted in the job's summary, and on stderr, which electron-builder
# shows if the detach fails in the end.

real=/usr/bin/hdiutil

if [ "$1" != detach ]; then
  exec "$real" "$@"
fi

command="hdiutil $*"
note() {
  echo "hdiutil-retry: $command: $1" >&2
  if [ -n "$GITHUB_STEP_SUMMARY" ]; then
    echo "- $(date -u +%H:%M:%S) \`$command\`: $1" >>"$GITHUB_STEP_SUMMARY"
  fi
}

try=1
for wait in 5 10 15 30 none; do
  "$real" "$@"
  status=$?
  if [ "$status" -ne 16 ] || [ "$wait" = none ]; then
    break
  fi
  note "Resource busy, trying again in $wait s"
  sync
  sleep "$wait"
  try=$((try + 1))
done

if [ "$try" -gt 1 ]; then
  if [ "$status" -eq 0 ]; then
    note "detached on try $try"
  else
    note "failed on try $try (exit code $status)"
  fi
fi
exit "$status"
