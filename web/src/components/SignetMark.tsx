import React from "react";
import { OnChainAccount } from "../lib/gnoRpc";
import { formatUgnot } from "../lib/config";

/**
 * Custom geometric Signet brand mark: concentric signet seal with an offset sapphire P-256 key node.
 */
export const SignetMark: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <circle cx="14" cy="14" r="11.25" stroke="#141414" strokeWidth="1.75" />
    <circle cx="14" cy="14" r="6.25" stroke="#141414" strokeWidth="1.4" strokeDasharray="3 2.5" />
    <circle cx="14" cy="14" r="2.6" fill="#1d5fbf" />
    <circle cx="21.9" cy="6.1" r="2.2" fill="#1d5fbf" />
  </svg>
);

/**
 * Signet's signature product element: Interactive Hardware Key-Ring Enclave Diagram.
 * Flat architectural SVG matching achromatic-ledger tokens (ink structure + #1d5fbf sapphire data).
 */
export const KeyRingDiagram: React.FC<{
  account: OnChainAccount;
  selectedKeyId?: string;
  onSelectKey?: (keyId: string) => void;
}> = ({ account, selectedKeyId, onSelectKey }) => {
  const keys = account.keys || [];
  const activeCount = keys.filter((k) => !k.revoked).length;
  const threshold = account.policy?.threshold ?? 1;
  const balance = account.balanceUgnot ?? 0;
  const hasGuardian = Boolean(account.recovery?.configured);
  const pendingRec = Boolean(account.recovery?.pending);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 760 220"
        className="w-full min-w-[540px] h-auto block"
        role="img"
        aria-label={`Hardware key ring for Signet account ${account.id || ""}`}
      >
        <rect x="0.5" y="0.5" width="759" height="219" rx="7.5" fill="#ffffff" stroke="#dfe4ea" />

        {/* Left: Isolated cur.Sub() Vault Hub */}
        <text x="24" y="30" fill="#5c6470" fontSize="11" fontFamily="Geist, sans-serif">
          Isolated cur.Sub() custody hub
        </text>
        <circle cx="116" cy="122" r="54" fill="#f2f4f7" stroke="#dfe4ea" strokeWidth="1.2" />
        <circle
          cx="116"
          cy="122"
          r="46"
          fill="#ffffff"
          stroke="#1d5fbf"
          strokeWidth="1.8"
          strokeDasharray={activeCount > 0 ? "none" : "4 4"}
        />
        <text
          x="116"
          y="117"
          textAnchor="middle"
          fill="#0a0a0a"
          fontSize="16"
          fontWeight="700"
          fontFamily="Geist Mono, monospace"
        >
          {threshold}-of-{activeCount}
        </text>
        <text
          x="116"
          y="135"
          textAnchor="middle"
          fill="#1d5fbf"
          fontSize="10.5"
          fontWeight="500"
          fontFamily="Geist Mono, monospace"
        >
          P-256 ENCLAVE
        </text>
        <text
          x="116"
          y="196"
          textAnchor="middle"
          fill="#5c6470"
          fontSize="10.5"
          fontFamily="Geist Mono, monospace"
        >
          {formatUgnot(balance)} GNOT
        </text>

        {/* Middle: Hardware Passkey Nodes */}
        <text x="230" y="30" fill="#5c6470" fontSize="11" fontFamily="Geist, sans-serif">
          Hardware Passkeys ({activeCount} active)
        </text>

        {keys.length === 0 ? (
          <g>
            <rect x="230" y="54" width="276" height="44" rx="6" fill="#f8f9fb" stroke="#dfe4ea" strokeDasharray="3 3" />
            <text x="246" y="80" fill="#5c6470" fontSize="12" fontFamily="Geist, sans-serif">
              No Passkeys registered on-chain yet
            </text>
          </g>
        ) : (
          keys.slice(0, 4).map((k, idx) => {
            const y = 44 + idx * 42;
            const isSel = selectedKeyId === k.keyId;
            const stroke = k.revoked ? "#c4242a" : isSel ? "#1d5fbf" : "#dfe4ea";
            const wireColor = k.revoked ? "#e2b4b6" : "#1d5fbf";
            return (
              <g
                key={k.keyId}
                onClick={() => !k.revoked && onSelectKey?.(k.keyId)}
                style={{ cursor: k.revoked ? "default" : "pointer" }}
              >
                <path
                  d={`M 162 122 C 194 122, 198 ${y + 17}, 230 ${y + 17}`}
                  fill="none"
                  stroke={wireColor}
                  strokeWidth={isSel ? "1.8" : "1.2"}
                  strokeDasharray={k.revoked ? "3 3" : "none"}
                />
                <circle cx="230" cy={y + 17} r="3" fill={wireColor} />
                <rect
                  x="234"
                  y={y}
                  width="274"
                  height="34"
                  rx="6"
                  fill={isSel ? "#f4f8fe" : "#ffffff"}
                  stroke={stroke}
                  strokeWidth={isSel ? "1.5" : "1"}
                />
                <text
                  x="246"
                  y={y + 15}
                  fill="#0a0a0a"
                  fontSize="12"
                  fontWeight="500"
                  fontFamily="Geist, sans-serif"
                >
                  {k.label.slice(0, 20)}
                </text>
                <text
                  x="246"
                  y={y + 28}
                  fill="#5c6470"
                  fontSize="10"
                  fontFamily="Geist Mono, monospace"
                >
                  {k.keyId} · 0x{k.pubXHex.slice(0, 10)}… · sc:{k.signCount}
                </text>
                <text
                  x="498"
                  y={y + 21}
                  textAnchor="end"
                  fill={k.revoked ? "#c4242a" : "#1d5fbf"}
                  fontSize="10.5"
                  fontWeight="500"
                  fontFamily="Geist Mono, monospace"
                >
                  {k.revoked ? "REVOKED" : "ACTIVE"}
                </text>
              </g>
            );
          })
        )}

        {/* Right: Policy & DKIM Guardian Shield */}
        <line x1="532" y1="20" x2="532" y2="200" stroke="#edf0f4" strokeWidth="1" />
        <text x="552" y="30" fill="#5c6470" fontSize="11" fontFamily="Geist, sans-serif">
          Spending policy &amp; recovery
        </text>

        <rect x="552" y="44" width="184" height="68" rx="6" fill="#f8f9fb" stroke="#dfe4ea" />
        <text x="564" y="64" fill="#5c6470" fontSize="11" fontFamily="Geist, sans-serif">
          Per-tx single-key cap
        </text>
        <text
          x="564"
          y="85"
          fill="#0a0a0a"
          fontSize="14"
          fontWeight="500"
          fontFamily="Geist Mono, monospace"
        >
          {account.policy?.perTxCapUgnot
            ? `${formatUgnot(account.policy.perTxCapUgnot)} GNOT`
            : "Uncapped (1-of-1)"}
        </text>
        <text x="564" y="102" fill="#5c6470" fontSize="10.5" fontFamily="Geist Mono, monospace">
          Nonce {account.nonce ?? 0} · UV {account.policy?.requireUV ? "required" : "optional"}
        </text>

        <rect
          x="552"
          y="124"
          width="184"
          height="72"
          rx="6"
          fill={pendingRec ? "#fffbeb" : "#f8f9fb"}
          stroke={pendingRec ? "#d97706" : hasGuardian ? "#1d5fbf" : "#dfe4ea"}
        />
        <text x="564" y="144" fill="#5c6470" fontSize="11" fontFamily="Geist, sans-serif">
          DKIM email guardian
        </text>
        <text
          x="564"
          y="165"
          fill={pendingRec ? "#92400e" : hasGuardian ? "#1d5fbf" : "#5c6470"}
          fontSize="13"
          fontWeight="500"
          fontFamily="Geist Mono, monospace"
        >
          {pendingRec ? "Timelock active" : hasGuardian ? "Guardian armed" : "Not configured"}
        </text>
        <text x="564" y="184" fill="#5c6470" fontSize="10.5" fontFamily="Geist Mono, monospace">
          {pendingRec
            ? `Unlock block ${account.recovery?.unlockHeight}`
            : `Timelock ${account.recovery?.timelockBlocks ?? 50} blocks`}
        </text>
      </svg>
    </div>
  );
};

/**
 * Horizontal measured GnoVM v1.8.1 gas comparison bar chart (single data hue #1d5fbf on our winning Comb4 verifier).
 */
export const GasBenchmarkChart: React.FC = () => {
  const rows = [
    { label: "Naive 1-bit Shamir (baseline)", gasM: 1844, pct: 61.5, highlight: false },
    { label: "p/p256 Stateless Joint wNAF", gasM: 778, pct: 25.9, highlight: false },
    { label: "p/p256 4-Slice Joint Comb (Signet)", gasM: 441, pct: 14.7, highlight: true },
    { label: "p/dkim Full RFC 6376 Email Verify", gasM: 35, pct: 1.2, highlight: true },
    { label: "p/rsa RSA-2048 (crypto/modexp)", gasM: 1.02, pct: 0.03, highlight: true },
  ];
  const maxGas = 2000;

  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const w = Math.max(1.2, (r.gasM / maxGas) * 100);
        return (
          <div key={r.label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className={r.highlight ? "font-medium text-[#0a0a0a]" : "text-[#5c6470]"}>
                {r.label}
              </span>
              <span className="font-mono-code tabular-nums text-[12px] text-[#0a0a0a] shrink-0">
                {r.gasM >= 10 ? `${r.gasM.toLocaleString()}M` : `${r.gasM}M`}{" "}
                <span className="text-[#5c6470]">({r.pct}% of 3B block)</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-[3px] bg-[#edf0f4] overflow-hidden">
              <div
                className="h-full rounded-[3px]"
                style={{
                  width: `${w}%`,
                  backgroundColor: r.highlight ? "#1d5fbf" : "#9aa3b2",
                }}
              />
            </div>
          </div>
        );
      })}
      <div className="flex justify-between text-[11px] font-mono-code text-[#5c6470] pt-1 border-t border-[#edf0f4]">
        <span>0 gas</span>
        <span>1,000M gas (1.0 GNOT)</span>
        <span>2,000M gas</span>
      </div>
    </div>
  );
};
