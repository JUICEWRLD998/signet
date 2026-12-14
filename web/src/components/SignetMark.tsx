import React from "react";
import { motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { Check, Copy, Fingerprint, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { OnChainAccount } from "../lib/gnoRpc";

export const SignetMark: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className = "",
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="32" height="32" rx="8" fill="#17171d" stroke="rgba(230,179,75,0.35)" strokeWidth="1" />
    <circle cx="16" cy="16" r="10.2" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
    <path
      d="M16 7.4C20.75 7.4 24.6 11.25 24.6 16C24.6 18.6 23.45 20.93 21.62 22.5"
      stroke="#e6b34b"
      strokeWidth="1.65"
      strokeLinecap="round"
    />
    <path
      d="M16 24.6C11.25 24.6 7.4 20.75 7.4 16C7.4 13.4 8.55 11.07 10.38 9.5"
      stroke="#f4f4f6"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <circle cx="16" cy="16" r="5" stroke="rgba(230,179,75,0.45)" strokeWidth="1.2" />
    <circle cx="16" cy="16" r="2.2" fill="#e6b34b" />
  </svg>
);

export type EnclavePhase = "idle" | "signing" | "verified" | "rejected";

/**
 * Signature Signet Hardware Vault Card
 * Choreographed biometric enclave seal + live cur.Sub() address + NumberFlow GNOT balance.
 */
export const SignetVaultCard: React.FC<{
  accountId: string;
  account: OnChainAccount | null;
  localKeyCount: number;
  chainLabel: string;
  chainHeight: number;
  phase: EnclavePhase;
  onCopyAddress?: () => void;
  copied?: boolean;
}> = ({
  accountId,
  account,
  localKeyCount,
  chainLabel,
  chainHeight,
  phase,
  onCopyAddress,
  copied,
}) => {
  const balanceGnot = account?.exists ? (account.balanceUgnot ?? 0) / 1_000_000 : 0;
  const activeKeyCount = account?.exists
    ? (account.keys ?? []).filter((k) => !k.revoked).length
    : localKeyCount;
  const threshold = account?.exists ? (account.policy?.threshold ?? 1) : 1;
  const hasGuardian = Boolean(account?.recovery?.configured);
  const pendingRec = Boolean(account?.recovery?.pending);

  const ringColor =
    phase === "verified" ? "#34d399" : phase === "rejected" ? "#f87171" : "#e6b34b";

  return (
    <div className="enclave-vault-card relative overflow-hidden rounded-[16px] p-6">
      {/* Subtle geometric hairline lattice */}
      <svg
        className="pointer-events-none absolute right-0 top-0 h-full w-64 opacity-[0.14]"
        viewBox="0 0 260 280"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="210" cy="60" r="110" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <circle
          cx="210"
          cy="60"
          r="76"
          stroke="rgba(230,179,75,0.45)"
          strokeWidth="1"
          strokeDasharray="3 5"
        />
        <circle cx="210" cy="60" r="44" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
      </svg>

      {/* Top row: Vault identity + Choreographed Biometric Enclave Seal */}
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: account?.exists ? "#34d399" : "#e6b34b",
              }}
            />
            <span className="font-mono-code text-[12.5px] font-medium text-foreground truncate">
              {accountId ? `signet/${accountId}` : "signet/new-vault"}
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-muted-foreground shrink-0">
              {account?.exists ? `nonce ${account.nonce ?? 0}` : "preview"}
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-[36px] font-semibold tracking-[-0.03em] leading-none text-foreground tabular-nums">
              <NumberFlow
                value={balanceGnot}
                format={{ minimumFractionDigits: 4, maximumFractionDigits: 4 }}
              />
            </span>
            <span className="text-[14px] font-medium text-muted-foreground">GNOT</span>
          </div>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            Isolated <span className="font-mono-code text-foreground/85">cur.Sub()</span> custody ·{" "}
            {chainLabel}
          </p>
        </div>

        {/* Choreographed Biometric Enclave Seal */}
        <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 80 80"
            className="absolute inset-0 h-full w-full"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="40" cy="40" r="34" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
            <motion.circle
              cx="40"
              cy="40"
              r="34"
              stroke={ringColor}
              strokeWidth="2"
              strokeLinecap="round"
              initial={{ pathLength: 0.28, rotate: -90 }}
              animate={
                phase === "signing"
                  ? { pathLength: 0.82, rotate: 270 }
                  : phase === "verified"
                    ? { pathLength: 1, rotate: 0 }
                    : phase === "rejected"
                      ? { pathLength: 0.5, rotate: -45 }
                      : { pathLength: 0.34, rotate: -90 }
              }
              transition={
                phase === "signing"
                  ? { duration: 0.75, ease: [0.23, 1, 0.32, 1], repeat: Infinity }
                  : { duration: 0.55, ease: [0.23, 1, 0.32, 1] }
              }
              style={{ transformOrigin: "40px 40px" }}
            />
            <circle
              cx="40"
              cy="40"
              r="24"
              fill="#111116"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          </svg>

          <motion.div
            key={phase}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="relative z-10 flex items-center justify-center"
          >
            {phase === "verified" ? (
              <ShieldCheck className="h-6 w-6 text-[#34d399]" />
            ) : phase === "rejected" ? (
              <ShieldAlert className="h-6 w-6 text-[#f87171]" />
            ) : (
              <Fingerprint
                className="h-6 w-6"
                style={{ color: phase === "signing" ? "#f0c260" : "#e6b34b" }}
              />
            )}
          </motion.div>
        </div>
      </div>

      {/* Vault Address Row */}
      <div className="relative mt-5 flex items-center justify-between gap-2 rounded-[10px] border border-[#22222c] bg-[#0a0a0e] px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="text-[11.5px] text-muted-foreground">Derived native Gno address</div>
          <div className="font-mono-code text-[12.5px] text-foreground truncate mt-0.5">
            {account?.exists && account.address
              ? account.address
              : "Derived deterministically on CreateAccount"}
          </div>
        </div>
        {account?.exists && account.address && onCopyAddress && (
          <button
            type="button"
            onClick={onCopyAddress}
            aria-label="Copy vault address"
            className="pressable inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-white/10 bg-white/[0.04] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#34d399]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Bottom 3-column hardware posture strip */}
      <div className="relative mt-4 grid grid-cols-3 gap-2 border-t border-[#22222c] pt-4 text-[12.5px]">
        <div>
          <div className="text-muted-foreground">Enclave quorum</div>
          <div className="mt-0.5 font-mono-code font-medium text-foreground">
            {threshold}-of-{Math.max(activeKeyCount, 1)} P-256
          </div>
        </div>
        <div>
          <div className="text-muted-foreground">DKIM guardian</div>
          <div
            className="mt-0.5 flex items-center gap-1 font-medium"
            style={{
              color: pendingRec ? "#f59e0b" : hasGuardian ? "#34d399" : "#a1a1aa",
            }}
          >
            <Lock className="h-3 w-3" />
            {pendingRec ? "Timelock" : hasGuardian ? "Armed" : "Unset"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-muted-foreground">Block height</div>
          <div className="mt-0.5 font-mono-code font-medium text-foreground tabular-nums">
            {chainHeight > 0 ? `#${chainHeight.toLocaleString()}` : "syncing"}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Architectural SVG Key Ring & Custody Topology Diagram (Obsidian Enclave theme)
 */
export const KeyRingDiagram: React.FC<{ account: OnChainAccount }> = ({ account }) => {
  const activeKeys = (account.keys ?? []).filter((k) => !k.revoked);
  const threshold = account.policy?.threshold ?? 1;
  const perTxCap = account.policy?.perTxCapUgnot ?? 0;
  const balanceUgnot = account.balanceUgnot ?? 0;
  const hasGuardian = Boolean(account.recovery?.configured);
  const pendingRec = Boolean(account.recovery?.pending);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 760 226"
        className="w-full min-w-[540px] h-auto"
        role="img"
        aria-label={`Signet key ring topology for ${account.id || "vault"}`}
      >
        <rect
          x="1"
          y="1"
          width="758"
          height="224"
          rx="12"
          fill="#0c0c10"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />

        {/* Connectors */}
        <line
          x1="212"
          y1="113"
          x2="288"
          y2="113"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />
        <line
          x1="472"
          y1="113"
          x2="548"
          y2="113"
          stroke={pendingRec ? "#f59e0b" : hasGuardian ? "#34d399" : "rgba(255,255,255,0.16)"}
          strokeWidth="1.25"
          strokeDasharray={pendingRec ? "none" : "4 4"}
        />

        {/* Left: Hardware Passkeys */}
        <rect
          x="20"
          y="24"
          width="192"
          height="178"
          rx="10"
          fill="#131318"
          stroke="rgba(255,255,255,0.09)"
        />
        <text x="36" y="49" fill="#a1a1aa" fontSize="11.5" fontFamily="Geist, sans-serif">
          WebAuthn Enclave Keys
        </text>
        <text
          x="36"
          y="70"
          fill="#f4f4f6"
          fontSize="14.5"
          fontWeight="600"
          fontFamily="Geist, sans-serif"
        >
          {activeKeys.length} Active ({threshold}-of-{activeKeys.length || 1})
        </text>
        {activeKeys.slice(0, 3).map((k, idx) => (
          <g key={k.keyId || idx} transform={`translate(36, ${88 + idx * 34})`}>
            <rect
              width="160"
              height="26"
              rx="6"
              fill="rgba(52,211,153,0.10)"
              stroke="rgba(52,211,153,0.28)"
            />
            <circle cx="12" cy="13" r="3" fill="#34d399" />
            <text
              x="22"
              y="17"
              fill="#ecfdf5"
              fontSize="11"
              fontFamily="Geist Mono, monospace"
            >
              {(k.label || k.keyId || `Passkey #${idx + 1}`).slice(0, 18)}
            </text>
          </g>
        ))}

        {/* Center: Isolated cur.Sub() Vault */}
        <rect
          x="288"
          y="24"
          width="184"
          height="178"
          rx="10"
          fill="#18171c"
          stroke="rgba(230,179,75,0.38)"
        />
        <text x="304" y="49" fill="#e6b34b" fontSize="11.5" fontFamily="Geist Mono, monospace">
          cur.Sub("{account.id || "vault"}")
        </text>
        <text
          x="304"
          y="78"
          fill="#f4f4f6"
          fontSize="19"
          fontWeight="700"
          fontFamily="Geist, sans-serif"
        >
          {(balanceUgnot / 1_000_000).toFixed(4)} GNOT
        </text>
        <text x="304" y="102" fill="#a1a1aa" fontSize="11" fontFamily="Geist Mono, monospace">
          {account.address ? `${account.address.slice(0, 18)}…` : "unassigned"}
        </text>
        <line x1="304" y1="120" x2="456" y2="120" stroke="rgba(255,255,255,0.08)" />
        <text x="304" y="142" fill="#a1a1aa" fontSize="11.5" fontFamily="Geist, sans-serif">
          Nonce
        </text>
        <text
          x="456"
          y="142"
          textAnchor="end"
          fill="#f4f4f6"
          fontSize="12"
          fontFamily="Geist Mono, monospace"
        >
          {account.nonce ?? 0}
        </text>
        <text x="304" y="166" fill="#a1a1aa" fontSize="11.5" fontFamily="Geist, sans-serif">
          Single-key cap
        </text>
        <text
          x="456"
          y="166"
          textAnchor="end"
          fill="#f4f4f6"
          fontSize="12"
          fontFamily="Geist Mono, monospace"
        >
          {perTxCap > 0 ? `${(perTxCap / 1_000_000).toFixed(2)} GNOT` : "Unlimited"}
        </text>
        <text x="304" y="188" fill="#a1a1aa" fontSize="11.5" fontFamily="Geist, sans-serif">
          Verifier
        </text>
        <text
          x="456"
          y="188"
          textAnchor="end"
          fill="#e6b34b"
          fontSize="11"
          fontFamily="Geist Mono, monospace"
        >
          Comb4 · 441M gas
        </text>

        {/* Right: DKIM Email Recovery Guardian */}
        <rect
          x="548"
          y="24"
          width="192"
          height="178"
          rx="10"
          fill="#131318"
          stroke={pendingRec ? "rgba(245,158,11,0.45)" : "rgba(255,255,255,0.09)"}
        />
        <text x="564" y="49" fill="#a1a1aa" fontSize="11.5" fontFamily="Geist, sans-serif">
          DKIM Email Recovery
        </text>
        <text
          x="564"
          y="72"
          fill={pendingRec ? "#fcd34d" : hasGuardian ? "#34d399" : "#a1a1aa"}
          fontSize="14.5"
          fontWeight="600"
          fontFamily="Geist, sans-serif"
        >
          {pendingRec ? "Timelock Active" : hasGuardian ? "Guardian Armed" : "Not Configured"}
        </text>
        <text x="564" y="102" fill="#a1a1aa" fontSize="11.5" fontFamily="Geist, sans-serif">
          RSA-2048 via modexp
        </text>
        <text x="564" y="122" fill="#e4e4e7" fontSize="11" fontFamily="Geist Mono, monospace">
          1.02M gas · Passkey Veto
        </text>
        <line x1="564" y1="142" x2="724" y2="142" stroke="rgba(255,255,255,0.08)" />
        <text x="564" y="166" fill="#a1a1aa" fontSize="11.5" fontFamily="Geist, sans-serif">
          {pendingRec ? "Unlocks at block" : "Timelock window"}
        </text>
        <text x="564" y="186" fill="#f4f4f6" fontSize="12" fontFamily="Geist Mono, monospace">
          {pendingRec
            ? `#${account.recovery?.unlockHeight}`
            : `${account.recovery?.timelockBlocks ?? 50} blocks`}
        </text>
      </svg>
    </div>
  );
};

/**
 * Measured GnoVM v1.8.1 Gas Comparison Chart (GPU scaleX entrance)
 */
export const GasBenchmarkChart: React.FC = () => {
  const rows = [
    { label: "Baseline P-256 (1-bit Shamir)", gasM: 1844, highlight: false, note: "61.5% block" },
    { label: "Stateless P-256 (wNAF5 + modexp)", gasM: 778, highlight: false, note: "25.9% block" },
    { label: "Signet Comb4 P-256 (precomputed)", gasM: 441, highlight: true, note: "14.7% · 4.17× faster" },
    { label: "Full RFC 6376 DKIM .eml verify", gasM: 35, highlight: false, note: "1.2% block" },
    { label: "RSA-2048 PKCS#1v1.5 (modexp)", gasM: 1.02, highlight: false, note: "0.03% block" },
  ];
  const maxGas = 1900;

  return (
    <div className="space-y-4">
      {rows.map((r, idx) => {
        const pct = Math.max(1.8, (r.gasM / maxGas) * 100);
        return (
          <div key={r.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className={r.highlight ? "font-medium text-foreground" : "text-muted-foreground"}>
                {r.label}
              </span>
              <span
                className={`font-mono-code text-[12.5px] tabular-nums shrink-0 ${
                  r.highlight ? "text-primary font-semibold" : "text-foreground/85"
                }`}
              >
                {r.gasM >= 10 ? `${r.gasM.toFixed(0)}M` : `${r.gasM.toFixed(2)}M`} gas{" "}
                <span className="text-muted-foreground font-normal">({r.note})</span>
              </span>
            </div>
            <div className="h-[8px] w-full rounded-full bg-white/[0.06] overflow-hidden">
              <motion.div
                initial={{ transform: "scaleX(0)" }}
                animate={{ transform: "scaleX(1)" }}
                transition={{
                  duration: 0.45,
                  delay: idx * 0.045,
                  ease: [0.23, 1, 0.32, 1],
                }}
                style={{
                  width: `${pct}%`,
                  transformOrigin: "left center",
                  backgroundColor: r.highlight ? "#e6b34b" : "rgba(255,255,255,0.28)",
                }}
                className="h-full rounded-full"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
