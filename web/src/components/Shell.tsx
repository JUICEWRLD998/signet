import React from "react";
import { motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { Toaster } from "sonner";
import {
  Code2,
  Fingerprint,
  MailCheck,
  MessageSquare,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { NetworkConfig, NetworkKey, PACKAGES, gnowebUrl } from "../lib/config";
import { SignetMark } from "./SignetMark";
import { SegmentedControl } from "./ui/primitives";

export type TabId = "sandbox" | "vault" | "board" | "recovery" | "sdk";

interface ShellProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  network: NetworkConfig;
  onSwitchNetwork: (key: NetworkKey) => void;
  chainHeight: number;
  activeAccountId: string;
  adenaAddr: string | null;
  onConnectAdena: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "sandbox", label: "Overview", shortLabel: "Overview", icon: Fingerprint },
  { id: "vault", label: "Vault", shortLabel: "Vault", icon: ShieldCheck },
  { id: "board", label: "Board", shortLabel: "Board", icon: MessageSquare },
  { id: "recovery", label: "Recovery", shortLabel: "Recovery", icon: MailCheck },
  { id: "sdk", label: "Developers", shortLabel: "SDK", icon: Code2 },
];

export const Shell: React.FC<ShellProps> = ({
  activeTab,
  onSelectTab,
  network,
  onSwitchNetwork,
  chainHeight,
  activeAccountId,
  adenaAddr,
  onConnectAdena,
  children,
}) => {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground">
      {/* Sonner Toast Host themed to Obsidian Enclave */}
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#16161c",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "#f4f4f6",
            fontFamily: "Geist, sans-serif",
            fontSize: "13.5px",
          },
        }}
      />

      {/* Precision Top Architectural Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1d1d25] bg-[#09090b]">
        <div className="max-w-[1200px] mx-auto px-5 md:px-7 h-[60px] flex items-center justify-between gap-4">
          {/* Left: Brand + Primary Horizontal Nav with Spring Pill */}
          <div className="flex items-center gap-4 lg:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => onSelectTab("sandbox")}
              className="pressable inline-flex items-center gap-2 text-left shrink-0 cursor-pointer"
              aria-label="Signet Home"
            >
              <SignetMark size={28} />
              <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-foreground">
                Signet
              </span>
            </button>

            <nav
              className="hidden md:flex items-center gap-0.5 lg:gap-1"
              aria-label="Primary navigation"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`pressable relative inline-flex items-center gap-1.5 rounded-[8px] px-2.5 lg:px-3 py-1.5 text-[13px] lg:text-[13.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active ? "text-foreground" : "text-muted-foreground hover:text-foreground/85"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="primary-nav-pill"
                        transition={{ type: "spring", duration: 0.32, bounce: 0 }}
                        className="absolute inset-0 -z-10 rounded-[8px] bg-[#1a1a22] border border-[#2a2a36]"
                      />
                    )}
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`}
                    />
                    <span className="lg:hidden">{item.shortLabel}</span>
                    <span className="hidden lg:inline">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right: Network Switcher + Live Block Heartbeat + Optional Adena */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:inline-flex items-center gap-2 rounded-[8px] border border-[#202028] bg-[#111115] px-3 h-[34px] font-mono-code text-[12px] text-muted-foreground tabular-nums">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: chainHeight > 0 ? "#34d399" : "#71717a" }}
              />
              <span>{network.chainId}</span>
              <span className="text-[#3f3f4c]">·</span>
              <span className="text-foreground/90">
                {chainHeight > 0 ? (
                  <>
                    #<NumberFlow value={chainHeight} />
                  </>
                ) : (
                  "syncing"
                )}
              </span>
            </div>

            <SegmentedControl
              layoutGroupId="network-toggle"
              value={network.key}
              onChange={onSwitchNetwork}
              options={[
                { value: "onyx", label: "Onyx" },
                { value: "mainnet", label: "Mainnet" },
              ]}
            />

            <button
              type="button"
              onClick={onConnectAdena}
              title="Optional: connect Adena extension for direct funding or relayer escape hatch"
              className="pressable inline-flex items-center gap-1.5 rounded-[8px] border border-[#262632] bg-[#141419] px-2.5 lg:px-3 h-[34px] text-[13px] font-medium text-foreground/90 hover-surface cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5 text-primary" />
              <span className={`hidden lg:inline ${adenaAddr ? "font-mono-code text-[12px]" : ""}`}>
                {adenaAddr ? `${adenaAddr.slice(0, 7)}…${adenaAddr.slice(-4)}` : "Adena"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 md:px-7 py-7 pb-24 md:pb-12">
        {children}
      </main>

      {/* Minimal Product Footer (links live in footer only, never in app nav) */}
      <footer className="hidden md:block border-t border-[#1d1d25] py-5">
        <div className="max-w-[1200px] mx-auto px-7 flex items-center justify-between text-[12.5px] text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <span className="font-medium text-foreground/85">Signet</span>
            <span className="text-white/20">·</span>
            <span>Seedless WebAuthn P-256 &amp; DKIM Smart Accounts on Gno.land</span>
          </div>
          <div className="flex items-center gap-4 font-mono-code text-[12px]">
            {activeAccountId && (
              <span className="text-foreground/80">vault: {activeAccountId}</span>
            )}
            <a
              href={gnowebUrl(network, PACKAGES.signet)}
              target="_blank"
              rel="noreferrer"
              className="hover:text-primary transition-colors"
            >
              r/signet
            </a>
            <a
              href={gnowebUrl(network, PACKAGES.signetboard)}
              target="_blank"
              rel="noreferrer"
              className="hover:text-primary transition-colors"
            >
              r/signetboard
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Native Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[#22222c] bg-[#0c0c10] safe-bottom"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 pt-1.5 px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`pressable flex flex-col items-center justify-center gap-1 py-1.5 rounded-[8px] cursor-pointer ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="text-[11px] font-medium">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
