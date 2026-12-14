#!/usr/bin/env bash
set -euo pipefail

# Signet — Dependency-Ordered Onyx Testnet Deployer (gnolang/gno#6527 auto byte-bump)
# Usage: ./scripts/deploy-onyx.sh <key_name> <g1_address> [pkg_filter]
# Example: ./scripts/deploy-onyx.sh signet-deployer g1abc...

KEY_NAME="${1:?usage: $0 <key_name> <g1_address> [pkg_filter]}"
ADDR="${2:?usage: $0 <key_name> <g1_address> [pkg_filter]}"
FILTER="${3:-all}"

CHAIN_ID="onyx-1"
REMOTE="https://rpc.onyx.testnets.gno.land:443"
GAS_WANTED="${GAS_WANTED:-20000000}"
GAS_FEE="${GAS_FEE:-200000ugnot}"
MAX_DEPOSIT="${MAX_DEPOSIT:-100000000ugnot}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Ordered by dependency graph
PACKAGES=(
  "p/p256:gno/p/p256:gno.land/p/${ADDR}/p256"
  "p/webauthn:gno/p/webauthn:gno.land/p/${ADDR}/webauthn"
  "p/rsa:gno/p/rsa:gno.land/p/${ADDR}/rsa"
  "p/dkim:gno/p/dkim:gno.land/p/${ADDR}/dkim"
  "r/signet:gno/r/signet:gno.land/r/${ADDR}/signet"
  "r/signetboard:gno/r/signetboard:gno.land/r/${ADDR}/signetboard"
)

bump_rev_comment() {
  local pkg_dir="$1"
  local rev_file="${pkg_dir}/rev.gno"
  local pkg_name
  pkg_name="$(grep -m1 '^package ' "${pkg_dir}"/*.gno | awk '{print $2}')"
  cat > "${rev_file}" <<EOF
package ${pkg_name}

// gpao-rev: $(date -u +%Y%m%dT%H%M%SZ)-$$
EOF
}

for entry in "${PACKAGES[@]}"; do
  IFS=':' read -r name rel_dir pkg_path <<< "${entry}"
  if [[ "${FILTER}" != "all" && "${FILTER}" != "${name}" ]]; then
    continue
  fi
  full_dir="${ROOT_DIR}/${rel_dir}"
  if [[ ! -d "${full_dir}" ]]; then
    echo "[skip] ${name} (${full_dir} does not exist yet)"
    continue
  fi

  echo "============================================================"
  echo "[onyx] Deploying ${name} -> ${pkg_path}"
  echo "============================================================"

  # Mitigate gnolang/gno#6527: ensure byte-distinct upload so gpao never silently drops resubmission
  bump_rev_comment "${full_dir}"

  echo "[onyx] Simulating addpkg..."
  gnokey maketx addpkg \
    -pkgdir "${full_dir}" \
    -pkgpath "${pkg_path}" \
    -gas-wanted "${GAS_WANTED}" \
    -gas-fee "${GAS_FEE}" \
    -max-deposit "${MAX_DEPOSIT}" \
    -chainid "${CHAIN_ID}" \
    -remote "${REMOTE}" \
    -broadcast=true \
    -simulate only \
    "${KEY_NAME}"

  echo "[onyx] Broadcasting addpkg..."
  gnokey maketx addpkg \
    -pkgdir "${full_dir}" \
    -pkgpath "${pkg_path}" \
    -gas-wanted "${GAS_WANTED}" \
    -gas-fee "${GAS_FEE}" \
    -max-deposit "${MAX_DEPOSIT}" \
    -chainid "${CHAIN_ID}" \
    -remote "${REMOTE}" \
    -broadcast=true \
    -simulate test \
    "${KEY_NAME}"

  echo "[onyx] Check gpao status at: https://gpas.latest.testnets.gno.land/"
done
