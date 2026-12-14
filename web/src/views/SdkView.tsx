import React, { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { NetworkConfig, PACKAGES, gnowebUrl } from "../lib/config";
import { GasBenchmarkChart } from "../components/SignetMark";

interface SdkViewProps {
  network: NetworkConfig;
}

const SNIPPETS = [
  {
    id: "webauthn",
    title: "1. Verify W3C WebAuthn Passkeys in any Gno realm",
    pkg: PACKAGES.webauthn,
    code: `import "${PACKAGES.webauthn}"

res, err := webauthn.VerifyAssertion(
    pubX, pubY, expectedRPIDHash, "https://your-app.xyz",
    challenge[:], true, authData, clientDataJSON, derSig,
)`,
  },
  {
    id: "dkim",
    title: "2. Verify RSA-2048 / Ed25519 DKIM emails via crypto/modexp",
    pkg: PACKAGES.dkim,
    code: `import (
    "${PACKAGES.dkim}"
    "${PACKAGES.rsa}"
)

pk, _ := rsa.ParseSPKIPublicKeyBase64(dnsTxtPublicKeyB64)
email, err := dkim.VerifyEmail(rawEML, "proton.me", "protonmail", dkim.PublicKey{
    Algorithm: "rsa-sha256", Modulus: pk.N, Exponent: pk.E,
})`,
  },
  {
    id: "action-target",
    title: "3. Accept 1-tap TouchID cur.Sub() calls in your realm",
    pkg: PACKAGES.signet,
    code: `import "${PACKAGES.signet}"

func (b *MyRealm) OnSignetAction(cur realm, action, payload string) string {
    passkeyUser := cur.Previous().Address() // isolated g1... cur.Sub() address
    accountID := cur.Previous().Subpath()   // e.g. "alice"
    return "verified:" + accountID + ":" + passkeyUser.String()
}`,
  },
];

const PACKAGE_ROWS = [
  { name: "p/p256", path: PACKAGES.p256, role: "NIST P-256 (secp256r1) Solinas + ModExp + 4-Slice Comb", deployGas: "60.1M" },
  { name: "p/webauthn", path: PACKAGES.webauthn, role: "W3C WebAuthn authData, strict JSON, DER & low-S verifier", deployGas: "30.7M" },
  { name: "p/rsa", path: PACKAGES.rsa, role: "RFC 8017 RSASSA-PKCS1-v1_5 SHA-256 + DNS SPKI parser", deployGas: "23.2M" },
  { name: "p/dkim", path: PACKAGES.dkim, role: "RFC 6376 simple/relaxed canonicalizer & email verifier", deployGas: "32.5M" },
  { name: "r/signet", path: PACKAGES.signet, role: "Smart Account protocol, cur.Sub custody, DKIM & SVG Render", deployGas: "108.1M" },
  { name: "r/signetboard", path: PACKAGES.signetboard, role: "Composable showcase realm (Hardware-Attested Guild Wall)", deployGas: "17.3M" },
];

export const SdkView: React.FC<SdkViewProps> = ({ network }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[24px] font-medium tracking-[-0.02em] text-[#0a0a0a]">
          Builder SDK &amp; Measured Gas Benchmarks
        </h1>
        <p className="text-[14px] text-[#5c6470] mt-0.5">
          Four standalone, reusable pure-Gno <span className="font-mono-code">/p/</span>{" "}
          cryptography libraries plus <span className="font-mono-code">r/signet</span>, verified
          against RFC 6979, Wycheproof, RFC 8017, and RFC 6376 on Gno{" "}
          <span className="font-mono-code">v1.8.1</span>.
        </p>
      </div>

      {/* Measured Gas Chart + Live On-Chain Packages Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4">
          <div className="border-b border-[#edf0f4] pb-3">
            <h2 className="text-[16px] font-medium text-[#0a0a0a]">
              GnoVM v1.8.1 verification gas
            </h2>
            <p className="text-[12px] text-[#5c6470]">
              4.17× P-256 reduction from baseline Shamir via 4-Slice Joint Comb + native{" "}
              <span className="font-mono-code">crypto/modexp</span>.
            </p>
          </div>
          <GasBenchmarkChart />
        </div>

        <div className="lg:col-span-7 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-3 overflow-x-auto">
          <div className="border-b border-[#edf0f4] pb-3 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-medium text-[#0a0a0a]">
                Deployed packages &amp; realms ({network.chainId})
              </h2>
              <p className="text-[12px] text-[#5c6470]">
                Identical import paths across Onyx staging and Mainnet.
              </p>
            </div>
            <span className="font-mono-code text-[11px] text-[#1d5fbf]">6 / 6 GPAS passed</span>
          </div>

          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#dfe4ea] text-[12px] text-[#5c6470] font-normal">
                <th className="py-2 pr-3 font-normal">Package</th>
                <th className="py-2 pr-3 font-normal">Purpose</th>
                <th className="py-2 pr-3 font-normal text-right">Deploy gas</th>
                <th className="py-2 font-normal text-right">gnoweb</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f4]">
              {PACKAGE_ROWS.map((row) => (
                <tr key={row.name} className="hover-row">
                  <td className="py-2.5 pr-3 font-mono-code font-medium text-[#0a0a0a] whitespace-nowrap">
                    {row.name}
                  </td>
                  <td className="py-2.5 pr-3 text-[#5c6470]">{row.role}</td>
                  <td className="py-2.5 pr-3 font-mono-code tabular-nums text-right text-[#0a0a0a] whitespace-nowrap">
                    {row.deployGas}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <a
                      href={gnowebUrl(network, row.path)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] text-[#1d5fbf] hover:underline"
                    >
                      View
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Copy-Paste 3-Line Gno Integration Snippets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {SNIPPETS.map((s) => (
          <div key={s.id} className="rounded-[8px] border border-[#dfe4ea] bg-white p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-medium text-[#0a0a0a]">{s.title}</h3>
                <button
                  type="button"
                  onClick={() => copy(s.id, s.code)}
                  className="pressable inline-flex items-center gap-1 rounded-[4px] bg-[#f2f4f7] px-2 py-1 text-[11px] font-medium text-[#0a0a0a] hover-surface shrink-0"
                >
                  {copiedId === s.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedId === s.id ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-[6px] border border-[#edf0f4] bg-[#f8f9fb] p-3 font-mono-code text-[11px] leading-relaxed text-[#0a0a0a]">
                {s.code}
              </pre>
            </div>
            <div className="font-mono-code text-[11px] text-[#5c6470] truncate">{s.pkg}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
