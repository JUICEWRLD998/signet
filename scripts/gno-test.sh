#!/usr/bin/env bash
set -euo pipefail
export GNOROOT="${GNOROOT:-$HOME/.local/share/gno}"
cd "$(dirname "${BASH_SOURCE[0]}")/.."
gno test "$@"
