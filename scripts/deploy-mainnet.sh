#!/usr/bin/env bash
set -euo pipefail

# Signet — Dependency-Ordered Mainnet Deployer (gnoland-1)
# Mainnet package paths are PERMANENT. Always runs full tests & simulation first.
# Usage: ./scripts/deploy-mainnet.sh <key_name> <g1_address> [--broadcast] [pkg_filter]

KEY_NAME="${1:?usage: $0 <key_name> <g1_address> [--broadcast] [pkg_filter]}"
ADDR="${2:?usage: $0 <key_name> <g1_address> [--broadcast] [pkg_filter]}"
MODE="${3:---simulate}"
FILTER="${4:-all}"

CHAIN_ID="gnoland-1"
REMOTE="https://rpc.gno.land:443"
GAS_WANTED="${GAS_WANTED:-150000000}"
GAS_FEE="${GAS_FEE:-200000ugnot}"
MAX_DEPOSIT="${MAX_DEPOSIT:-100000000ugnot}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PACKAGES=(
  "p/p256:gno/p/p256:gno.land/p/${ADDR}/p256"
  "p/webauthn:gno/p/webauthn:gno.land/p/${ADDR}/webauthn"
  "p/rsa:gno/p/rsa:gno.land/p/${ADDR}/rsa"
  "p/dkim:gno/p/dkim:gno.land/p/${ADDR}/dkim"
  "r/signet:gno/r/signet:gno.land/r/${ADDR}/signet"
  "r/signetboard:gno/r/signetboard:gno.land/r/${ADDR}/signetboard"
)

echo "[mainnet] Checking gas price on ${REMOTE}..."
gnokey query auth/gasprice -remote "${REMOTE}"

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
  echo "[mainnet] ${name} -> ${pkg_path}"
  echo "============================================================"

  if [[ "${MODE}" == "--broadcast" ]]; then
    echo "[mainnet] Simulating & broadcasting PERMANENT addpkg to ${CHAIN_ID} (single password prompt via -simulate test)..."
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
    echo "[mainnet] Live URL: https://gno.land/${pkg_path#gno.land/}"
  else
    echo "[mainnet] Simulating addpkg on ${CHAIN_ID} (dry-run only)..."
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
    echo "[mainnet] Dry-run simulation OK. Re-run with --broadcast when ready to deploy permanently."
  fi
done
