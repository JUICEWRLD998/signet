#!/usr/bin/env bash
set -euo pipefail

# Signet — Post-Deploy Wiring Script (Onyx or Mainnet)
# 1. Registers r/<addr>/signetboard as a composable ActionTarget on r/<addr>/signet
# 2. Funds the r/<addr>/signet onboarding Sponsor Pool
#
# Usage:
#   ./scripts/wire-deployment.sh onyx    <key_name> <g1_address> [sponsor_ugnot]
#   ./scripts/wire-deployment.sh mainnet <key_name> <g1_address> [sponsor_ugnot]

NETWORK="${1:?usage: $0 <onyx|mainnet> <key_name> <g1_address> [sponsor_ugnot]}"
KEY_NAME="${2:?usage: $0 <onyx|mainnet> <key_name> <g1_address> [sponsor_ugnot]}"
ADDR="${3:?usage: $0 <onyx|mainnet> <key_name> <g1_address> [sponsor_ugnot]}"

if [[ "${NETWORK}" == "onyx" ]]; then
  CHAIN_ID="onyx-1"
  REMOTE="https://rpc.onyx.testnets.gno.land:443"
  SPONSOR_UGNOT="${4:-10000000}"
  WEB_BASE="https://onyx.testnets.gno.land"
elif [[ "${NETWORK}" == "mainnet" ]]; then
  CHAIN_ID="gnoland-1"
  REMOTE="https://rpc.gno.land:443"
  SPONSOR_UGNOT="${4:-2000000}"
  WEB_BASE="https://gno.land"
else
  echo "error: network must be 'onyx' or 'mainnet'" >&2
  exit 1
fi

GAS_WANTED="${GAS_WANTED:-20000000}"
GAS_FEE="${GAS_FEE:-50000ugnot}"
MAX_DEPOSIT="${MAX_DEPOSIT:-5000000ugnot}"

echo "============================================================"
echo "[${NETWORK}] Step 1/2: Register r/${ADDR}/signetboard on r/${ADDR}/signet"
echo "============================================================"
gnokey maketx call \
  -pkgpath "gno.land/r/${ADDR}/signetboard" \
  -func "RegisterWithSignet" \
  -gas-wanted "${GAS_WANTED}" \
  -gas-fee "${GAS_FEE}" \
  -max-deposit "${MAX_DEPOSIT}" \
  -chainid "${CHAIN_ID}" \
  -remote "${REMOTE}" \
  -broadcast=true \
  -simulate test \
  "${KEY_NAME}" || echo "[${NETWORK}] Note: RegisterWithSignet skipped (likely already registered in init)."

echo "============================================================"
echo "[${NETWORK}] Step 2/2: Fund Sponsor Pool with ${SPONSOR_UGNOT}ugnot"
echo "============================================================"
if [[ "${NETWORK}" == "onyx" ]]; then
  # Onyx r/signet was deployed before the OriginSend observation patch; fund its derived realm address directly.
  gnokey maketx send \
    -to "g1nzr3p54ff6nua976z6pdmhe3j7r28gqjnpeakc" \
    -send "${SPONSOR_UGNOT}ugnot" \
    -gas-wanted 1000000 \
    -gas-fee 10000ugnot \
    -chainid "${CHAIN_ID}" \
    -remote "${REMOTE}" \
    -broadcast=true \
    "${KEY_NAME}"
else
  gnokey maketx call \
    -pkgpath "gno.land/r/${ADDR}/signet" \
    -func "FundSponsorPool" \
    -send "${SPONSOR_UGNOT}ugnot" \
    -gas-wanted "${GAS_WANTED}" \
    -gas-fee "${GAS_FEE}" \
    -max-deposit "${MAX_DEPOSIT}" \
    -chainid "${CHAIN_ID}" \
    -remote "${REMOTE}" \
    -broadcast=true \
    -simulate test \
    "${KEY_NAME}"
fi

echo "============================================================"
echo "[${NETWORK}] Wiring complete! Verify live:"
echo "  ${WEB_BASE}/r/${ADDR}/signet"
echo "  ${WEB_BASE}/r/${ADDR}/signetboard"
echo "============================================================"
