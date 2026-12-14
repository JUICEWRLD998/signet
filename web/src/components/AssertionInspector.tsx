import React, { useState } from "react";
import { Check, Copy, ExternalLink, Terminal } from "lucide-react";
import { SignedAssertionBundle } from "../lib/webauthn";
import { NetworkConfig, gnowebUrl } from "../lib/config";

interface AssertionInspectorProps {
  assertion: SignedAssertionBundle | null;
  txHash?: string;
  gasUsed?: number;
  height?: number;
  gnokeyCommand?: string;
  network: NetworkConfig;
  accountId?: string;
  pkgPath: string;
}

export const AssertionInspector: React.FC<AssertionInspectorProps> = ({
  assertion,
  txHash,
  gasUsed,
  height,
  gnokeyCommand,
  network,
  accountId,
  pkgPath,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showCli, setShowCli] = useState(false);

  const copy = (label: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1600);
  };

  if (!assertion && !txHash && !gnokeyCommand) {
    return (
      <div className="rounded-[8px] border border-[#dfe4ea] bg-white p-5">
        <div className="flex items-center justify-between border-b border-[#edf0f4] pb-3 mb-3">
          <h3 className="text-[14px] font-medium text-[#0a0a0a]">
            Live WebAuthn P-256 assertion inspector
          </h3>
          <span className="font-mono-code text-[12px] text-[#5c6470]">Idle</span>
        </div>
        <p className="text-[13px] text-[#5c6470]">
          Sign any action with TouchID, FaceID, Windows Hello, or WebCrypto P-256 to inspect the
          exact <code className="font-mono-code text-[#0a0a0a]">authenticatorData</code> flags,
          canonical low-S ASN.1 DER signature, domain-separated challenge, and on-chain receipt.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f4] pb-3">
        <div>
          <h3 className="text-[14px] font-medium text-[#0a0a0a]">
            Live WebAuthn P-256 assertion inspector
          </h3>
          <p className="text-[12px] text-[#5c6470]">
            Verified by <span className="font-mono-code">p/webauthn</span> &amp;{" "}
            <span className="font-mono-code">p/p256.VerifyCombLowS</span>
          </p>
        </div>

        {assertion && (
          <div className="flex items-center gap-1.5 font-mono-code text-[11px]">
            <span className="px-2 py-0.5 rounded-[4px] bg-[#e9f1fc] text-[#1d5fbf] font-medium">
              UP={assertion.flags.up ? "1" : "0"}
            </span>
            <span className="px-2 py-0.5 rounded-[4px] bg-[#e9f1fc] text-[#1d5fbf] font-medium">
              UV={assertion.flags.uv ? "1" : "0"}
            </span>
            <span className="px-2 py-0.5 rounded-[4px] bg-[#e8ecf1] text-[#353c46]">
              signCount={assertion.signCount}
            </span>
            <span className="px-2 py-0.5 rounded-[4px] bg-[#dcfae5] text-[#04250e]">
              {assertion.wasHighSNormalized ? "low-S normalized" : "low-S canonical"}
            </span>
          </div>
        )}
      </div>

      {txHash && (
        <div className="rounded-[6px] border border-[#dfe4ea] bg-[#f8f9fb] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[12px] text-[#5c6470]">
              On-chain receipt ({network.chainId}
              {height ? ` · block ${height.toLocaleString()}` : ""}
              {gasUsed ? ` · ${(gasUsed / 1e6).toFixed(1)}M gas` : ""})
            </div>
            <div className="font-mono-code text-[12px] text-[#0a0a0a] truncate">{txHash}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {accountId && (
              <a
                href={gnowebUrl(network, pkgPath, `account/${accountId}`)}
                target="_blank"
                rel="noreferrer"
                className="pressable inline-flex items-center gap-1.5 rounded-[6px] border border-[#cdd4dd] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0a0a0a] hover-surface"
              >
                gnoweb SVG
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <a
              href={`${network.gnoscanBase}/transactions/details?txhash=${encodeURIComponent(txHash)}`}
              target="_blank"
              rel="noreferrer"
              className="pressable inline-flex items-center gap-1.5 rounded-[6px] bg-[#141414] px-2.5 py-1.5 text-[12px] font-medium text-white hover-primary"
            >
              GnoScan
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {assertion && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[#5c6470]">
              <span>SIGNET_V1 challenge (SHA-256)</span>
              <button
                type="button"
                onClick={() => copy("chal", assertion.challengeHex)}
                className="inline-flex items-center gap-1 text-[#0a0a0a] hover:underline"
              >
                {copiedField === "chal" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                Copy
              </button>
            </div>
            <div className="font-mono-code break-all rounded-[6px] border border-[#edf0f4] bg-[#f8f9fb] p-2 text-[11px] text-[#0a0a0a]">
              {assertion.challengeHex}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[#5c6470]">
              <span>authenticatorData (37+ bytes)</span>
              <button
                type="button"
                onClick={() => copy("ad", assertion.authDataHex)}
                className="inline-flex items-center gap-1 text-[#0a0a0a] hover:underline"
              >
                {copiedField === "ad" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                Copy
              </button>
            </div>
            <div className="font-mono-code break-all rounded-[6px] border border-[#edf0f4] bg-[#f8f9fb] p-2 text-[11px] text-[#0a0a0a]">
              {assertion.authDataHex}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[#5c6470]">P-256 signature R / low-S (ASN.1 DER)</div>
            <div className="font-mono-code break-all rounded-[6px] border border-[#edf0f4] bg-[#f8f9fb] p-2 text-[11px] text-[#0a0a0a]">
              r: {assertion.rHex.slice(0, 28)}…
              <br />
              s: {assertion.sHex.slice(0, 28)}…
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[#5c6470]">clientDataJSON (origin &amp; challenge bound)</div>
            <div className="font-mono-code break-all rounded-[6px] border border-[#edf0f4] bg-[#f8f9fb] p-2 text-[11px] text-[#0a0a0a]">
              {assertion.clientDataJSON}
            </div>
          </div>
        </div>
      )}

      {gnokeyCommand && (
        <div className="pt-2 border-t border-[#edf0f4]">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowCli((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1d5fbf] hover:underline"
            >
              <Terminal className="w-3.5 h-3.5" />
              {showCli ? "Hide relayer-free gnokey escape hatch" : "Show relayer-free gnokey CLI escape hatch"}
            </button>
            {showCli && (
              <button
                type="button"
                onClick={() => copy("cli", gnokeyCommand)}
                className="inline-flex items-center gap-1 text-[12px] text-[#0a0a0a]"
              >
                {copiedField === "cli" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy command
              </button>
            )}
          </div>
          {showCli && (
            <pre className="mt-2 overflow-x-auto rounded-[6px] border border-[#dfe4ea] bg-[#0f131a] p-3 font-mono-code text-[11px] leading-relaxed text-[#e6edf5]">
              {gnokeyCommand}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
