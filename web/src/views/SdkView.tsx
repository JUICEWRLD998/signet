import React, { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, ExternalLink } from "lucide-react";
import { NetworkConfig, PACKAGES, gnowebUrl } from "../lib/config";
import { GasBenchmarkChart } from "../components/SignetMark";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/primitives";

interface SdkViewProps {
  network: NetworkConfig;
}

const SNIPPET = `package myrealm

import (
    "chain"
    "gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet"
)

// Implement signet.ActionTarget so ANY Passkey vault can call your realm
// under its isolated cur.Sub(id) address — zero Adena, zero seed phrase.
type MyTarget struct{}

func (*MyTarget) OnSignetAction(cur realm, action, payload string) string {
    prev := cur.Previous() // Isolated cur.Sub(accountID) identity
    host, accountID, isSub := chain.SplitPkgSubPath(prev.PkgPath())
    if !isSub || host != signet.PkgPath {
        panic("only callable via Signet Passkey vault")
    }
    tipUgnot := signet.CurrentActionAmount()
    _ = tipUgnot
    return accountID + ":" + action + ":" + payload
}

func Register(cur realm) {
    signet.RegisterActionTarget(cross(cur), "myrealm", "My Passkey-native realm", &MyTarget{})
}`;

export const SdkView: React.FC<SdkViewProps> = ({ network }) => {
  const [copied, setCopied] = useState(false);

  const packageRows = [
    {
      name: "p/p256",
      path: PACKAGES.p256,
      role: "NIST P-256 ECDSA · 4-Slice Comb (441M gas)",
      gas: "60.1M deploy",
    },
    {
      name: "p/webauthn",
      path: PACKAGES.webauthn,
      role: "W3C WebAuthn L2 · strict JSON + low-S DER",
      gas: "30.7M deploy",
    },
    {
      name: "p/rsa",
      path: PACKAGES.rsa,
      role: "RSA PKCS#1 v1.5 via crypto/modexp (1.02M gas)",
      gas: "23.2M deploy",
    },
    {
      name: "p/dkim",
      path: PACKAGES.dkim,
      role: "RFC 6376 DKIM relaxed/simple + Ed25519",
      gas: "32.5M deploy",
    },
    {
      name: "r/signet",
      path: PACKAGES.signet,
      role: "Smart Account Hub · cur.Sub() + Recovery",
      gas: "108.1M deploy",
    },
    {
      name: "r/signetboard",
      path: PACKAGES.signetboard,
      role: "Cross-Realm ActionTarget Demo Realm",
      gas: "17.3M deploy",
    },
  ];

  const copySnippet = () => {
    navigator.clipboard?.writeText(SNIPPET);
    setCopied(true);
    toast.success("Integration snippet copied");
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-white/[0.07] pb-5">
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-foreground">
          Developer SDK &amp; Measured Gas
        </h1>
        <p className="text-[14px] text-muted-foreground mt-1 max-w-[68ch]">
          Four standalone, reusable pure-Gno <span className="font-mono-code text-foreground/85">/p/</span>{" "}
          cryptography packages plus <span className="font-mono-code text-foreground/85">r/signet</span>,
          verified against RFC 6979, Wycheproof, RFC 8017, and RFC 6376 on Gno{" "}
          <span className="font-mono-code text-foreground/85">v1.8.1</span>.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>GnoVM v1.8.1 Gas Optimization</CardTitle>
              <CardDescription>
                4.17× speedup from 1-bit Shamir to Precomputed 4-Slice Comb.
              </CardDescription>
            </div>
            <Badge variant="gold">3B block cap</Badge>
          </CardHeader>
          <CardContent>
            <GasBenchmarkChart />
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>Deployed Packages ({network.label})</CardTitle>
              <CardDescription>
                Identical deployer address on Onyx testnet and Gno.land mainnet.
              </CardDescription>
            </div>
            <Badge variant="verified">6 / 6 Live on Onyx</Badge>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-white/[0.06] text-[12px] text-muted-foreground">
                  <th className="py-3 px-5 font-medium">Package</th>
                  <th className="py-3 px-3 font-medium">Role</th>
                  <th className="py-3 px-3 font-medium text-right">Deploy Gas</th>
                  <th className="py-3 px-5 font-medium text-right">gnoweb</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {packageRows.map((row) => (
                  <tr key={row.name} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-5 font-mono-code font-medium text-foreground">
                      {row.name}
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">{row.role}</td>
                    <td className="py-3 px-3 font-mono-code text-right text-foreground/85 tabular-nums whitespace-nowrap">
                      {row.gas}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <a
                        href={gnowebUrl(network, row.path)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                      >
                        Inspect <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* 15-line Integration Snippet */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Integrate Signet in Any Gno Realm</CardTitle>
            <CardDescription>
              Implement <span className="font-mono-code text-foreground/85">signet.ActionTarget</span>{" "}
              in 15 lines to unlock zero-wallet TouchID UX for your dApp.
            </CardDescription>
          </div>
          <button
            type="button"
            onClick={copySnippet}
            className="pressable inline-flex items-center gap-1.5 rounded-[8px] border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12.5px] font-medium text-foreground hover-surface cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#34d399]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-primary" />
            )}
            {copied ? "Copied" : "Copy Gno snippet"}
          </button>
        </CardHeader>
        <CardContent>
          <pre className="enclave-inset rounded-[10px] p-4 font-mono-code text-[12.5px] leading-relaxed text-[#e4e4e7] overflow-x-auto">
            {SNIPPET}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
};
