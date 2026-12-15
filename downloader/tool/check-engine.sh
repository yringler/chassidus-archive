#!/usr/bin/env bash
# Compares the vendored engine (src/Core/Engine/*.cs) with an emunas checkout's tools/downloader/core/Engine/.
# Usage: tool/check-engine.sh /path/to/emunas    Exit 0 when identical, 1 when they differ.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
src="${1:?path to an emunas checkout}/tools/downloader/core/Engine"
diff -r --exclude=VENDORED.md "$src" "$here/src/Core/Engine" && echo "engine: identical to $src"
