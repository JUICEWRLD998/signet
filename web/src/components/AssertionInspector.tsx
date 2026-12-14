import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Check, Copy, ExternalLink, ShieldCheck, Terminal } from "lucide-react";
import { SignedAssertionBundle } from "../lib/webauthn";
import { NetworkConfig, PACKAGES, gnowebUrl } from "../lib/config";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/primitives";

interface AssertionInspectorProps {
  assertion: SignedAssertionBundle | null;
  txHash?: string | null;
  gasUsed?: number | null;
  height?: number | null;
  gnokeyCommand?: string | null;
  network: NetworkConfig;
  accountId?: string;
}

export const AssertionInspector: React.FC<AssertionInspectorProps> = ({
  assertion,
  txHash,
  gasUsed,
  height,
  gnokeyCommand,
  network,
  accountId,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copy = (label: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedField(label);
    toast.success(`Copied ${label} to clipboard`);
    setTimeout(() => setCopiedField(null), 1500);
  };

  if (!assertion && !txHash && !gnokeyCommand) {
    return (
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Cryptographic Assertion Inspector</CardTitle>
            <CardDescription>
              Sign any vault action with TouchID, FaceID, or WebCrypto P-256 to inspect{" "}
              <span className="font-mono-code text-foreground/85">authenticatorData</span> flags,
              canonical low-S ASN.1 DER bytes, and live on-chain receipts.
            </CardDescription>
          </div>
          <Badge variant="neutral">Standby</Badge>
        </CardHeader>
      </Card>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={txHash || assertion?.sigHex || "receipt"}
        initial={{ opacity: 0, transform: "translateY(8px)" }}
        animate={{ opacity: 1, transform: "translateY(0px)" }}
        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
      >
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Cryptographic Assertion Inspector</CardTitle>
              <CardDescription>
                Verified by <span className="font-mono-code text-foreground/85">p/webauthn</span>{" "}
                &amp; <span className="font-mono-code text-foreground/85">p/p256.VerifyCombLowS</span>
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {assertion && (
                <Badge variant="verified">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {assertion.wasHighSNormalized ? "Low-S Normalized" : "Canonical Low-S"}
                </Badge>
              )}
              {txHash && (
                <a
                  href={gnowebUrl(
                    network,
                    PACKAGES.signet,
                    accountId ? `account/${accountId}` : ""
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[12px] font-medium text-foreground hover:text-primary transition-colors"
                >
                  Open gnoweb <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {txHash && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-[10px] border border-[#34d399]/20 bg-[#34d399]/[0.06] p-3.5 text-[13px]">
                <div className="min-w-0">
                  <div className="text-[12px] text-muted-foreground">Broadcast TX Hash</div>
                  <div className="font-mono-code text-foreground truncate mt-0.5">{txHash}</div>
                </div>
                <div>
                  <div className="text-[12px] text-muted-foreground">Block Height</div>
                  <div className="font-mono-code text-foreground mt-0.5">
                    {height ? `#${height.toLocaleString()}` : "Committed"}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-muted-foreground">GnoVM Gas Used</div>
                  <div className="font-mono-code text-[#34d399] font-medium mt-0.5">
                    {gasUsed ? `${(gasUsed / 1_000_000).toFixed(2)}M gas` : "Verified"}
                  </div>
                </div>
              </div>
            )}

            {assertion && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12.5px]">
                <div className="enclave-inset rounded-[10px] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-medium">authenticatorData Flags</span>
                    <span className="font-mono-code text-foreground">
                      0x{assertion.flags.raw.toString(16).padStart(2, "0")} · signCount{" "}
                      {assertion.signCount}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-[6px] px-2 py-0.5 font-mono-code text-[11.5px] ${
                        assertion.flags.up
                          ? "bg-[#34d399]/14 text-[#6ee7b7]"
                          : "bg-white/[0.05] text-muted-foreground"
                      }`}
                    >
                      UP={assertion.flags.up ? "1" : "0"}
                    </span>
                    <span
                      className={`rounded-[6px] px-2 py-0.5 font-mono-code text-[11.5px] ${
                        assertion.flags.uv
                          ? "bg-[#34d399]/14 text-[#6ee7b7]"
                          : "bg-white/[0.05] text-muted-foreground"
                      }`}
                    >
                      UV={assertion.flags.uv ? "1" : "0"}
                    </span>
                    <span className="rounded-[6px] bg-white/[0.05] px-2 py-0.5 font-mono-code text-[11.5px] text-muted-foreground">
                      BE={assertion.flags.be ? "1" : "0"}
                    </span>
                  </div>
                  <div className="font-mono-code text-[11.5px] text-muted-foreground break-all">
                    rpIdHash: {assertion.authDataHex.slice(0, 64)}
                  </div>
                </div>

                <div className="enclave-inset rounded-[10px] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-medium">
                      Canonical Low-S ASN.1 DER
                    </span>
                    <button
                      type="button"
                      onClick={() => copy("DER signature", assertion.sigHex)}
                      className="pressable inline-flex items-center gap-1 text-[12px] text-primary hover:underline cursor-pointer"
                    >
                      {copiedField === "DER signature" ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy hex
                    </button>
                  </div>
                  <div className="font-mono-code text-[11.5px] text-foreground/90 break-all leading-relaxed">
                    {assertion.sigHex}
                  </div>
                </div>

                <div className="md:col-span-2 enclave-inset rounded-[10px] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-medium">
                      Domain-Separated Challenge &amp; clientDataJSON
                    </span>
                    <button
                      type="button"
                      onClick={() => copy("clientDataJSON", assertion.clientDataJSON)}
                      className="pressable inline-flex items-center gap-1 text-[12px] text-primary hover:underline cursor-pointer"
                    >
                      {copiedField === "clientDataJSON" ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy JSON
                    </button>
                  </div>
                  <div className="font-mono-code text-[11.5px] text-foreground/85 break-all">
                    {assertion.clientDataJSON}
                  </div>
                </div>
              </div>
            )}

            {gnokeyCommand && (
              <div className="rounded-[10px] border border-white/[0.08] bg-[#08080b] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground">
                    <Terminal className="h-3.5 w-3.5 text-primary" />
                    Direct <span className="font-mono-code text-foreground">gnokey</span> escape hatch
                  </span>
                  <button
                    type="button"
                    onClick={() => copy("gnokey command", gnokeyCommand)}
                    className="pressable inline-flex items-center gap-1.5 rounded-[7px] border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[12px] font-medium text-foreground hover-surface cursor-pointer"
                  >
                    {copiedField === "gnokey command" ? (
                      <Check className="h-3 w-3 text-[#34d399]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy command
                  </button>
                </div>
                <pre className="font-mono-code text-[11.5px] text-[#d4d4d8] overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
                  {gnokeyCommand}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </AnimatePresence>
  );
};
