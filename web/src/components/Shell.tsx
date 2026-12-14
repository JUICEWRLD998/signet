import React from "react";
import {
  Code2,
  ExternalLink,
  Fingerprint,
  MailCheck,
  MessageSquare,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { NetworkConfig, NetworkKey, PACKAGES, gnowebUrl } from "../lib/config";
import { SignetMark } from "./SignetMark";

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

const NAV_ITEMS: Array<{ id: TabId; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "sandbox", label: "TouchID Sandbox", shortLabel: "Sandbox", icon: Fingerprint },
  { id: "vault", label: "Smart Account Vault", shortLabel: "Vault", icon: ShieldCheck },
  { id: "board", label: "SignetBoard Guild Wall", shortLabel: "Board", icon: MessageSquare },
  { id: "recovery", label: "DKIM Email Recovery", shortLabel: "Recovery", icon: MailCheck },
  { id: "sdk", label: "Builder SDK & Gas", shortLabel: "SDK", icon: Code2 },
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
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[#f2f4f7] text-[#0a0a0a]">
      {/* Desktop 56px Icon Rail (tasteskill v2 achromatic-ledger shell) */}
      <aside
        className="hidden md:flex md:flex-col md:w-[56px] md:shrink-0 border-r border-[#dfe4ea] bg-white sticky top-0 h-[100dvh] items-center py-3 justify-between z-20"
        aria-label="Primary navigation"
      >
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={() => onSelectTab("sandbox")}
            className="pressable p-1.5 rounded-[6px] hover-surface"
            title="Signet: Passkey Smart Accounts"
            aria-label="Signet Home"
          >
            <SignetMark size={26} />
          </button>

          <div className="w-5 h-[1px] bg-[#dfe4ea]" />

          <nav className="flex flex-col items-center gap-1 w-full">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`pressable relative w-full h-[42px] flex items-center justify-center transition-colors ${
                    active ? "text-[#0a0a0a] bg-[#f2f4f7]" : "text-[#5c6470] hover-surface"
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-[2px] bg-[#141414]" />
                  )}
                  <Icon className="w-[18px] h-[18px]" />
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2 w-full">
          <div className="w-5 h-[1px] bg-[#dfe4ea]" />
          <a
            href={gnowebUrl(network, PACKAGES.signet)}
            target="_blank"
            rel="noreferrer"
            title="Open live r/signet on gnoweb"
            aria-label="Open live r/signet on gnoweb"
            className="pressable w-9 h-9 rounded-[6px] flex items-center justify-center text-[#5c6470] hover-surface"
          >
            <ExternalLink className="w-[16px] h-[16px]" />
          </a>
        </div>
      </aside>

      {/* Main Content Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Scope Header (flat 1px-ruled white bar) */}
        <header className="sticky top-0 z-10 border-b border-[#dfe4ea] bg-white">
          <div className="max-w-[1160px] mx-auto px-5 md:px-6 h-[52px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="md:hidden">
                <SignetMark size={22} />
              </div>
              <span className="text-[15px] font-medium tracking-[-0.01em] text-[#0a0a0a]">
                Signet
              </span>
              <span className="text-[#cdd4dd]">/</span>
              <span className="sm:hidden text-[13px] text-[#5c6470]">
                {NAV_ITEMS.find((i) => i.id === activeTab)?.shortLabel}
              </span>
              <span className="hidden sm:inline text-[13px] text-[#5c6470] truncate">
                {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
              </span>
              {activeAccountId && (
                <span className="hidden sm:inline-flex items-center rounded-[4px] bg-[#e9f1fc] px-2 py-0.5 font-mono-code text-[11px] font-medium text-[#1d5fbf]">
                  {activeAccountId}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Live Network Switcher (Onyx / Mainnet) */}
              <div
                className="inline-flex rounded-[6px] border border-[#dfe4ea] bg-[#f2f4f7] p-0.5 text-[13px]"
                role="group"
                aria-label="Gno.land network"
              >
                {(["onyx", "mainnet"] as NetworkKey[]).map((nk) => {
                  const active = network.key === nk;
                  return (
                    <button
                      key={nk}
                      type="button"
                      onClick={() => onSwitchNetwork(nk)}
                      className={`pressable px-2.5 py-1 rounded-[4px] font-medium transition-colors ${
                        active
                          ? "bg-white text-[#0a0a0a] border border-[#dfe4ea]"
                          : "text-[#5c6470]"
                      }`}
                    >
                      {nk === "onyx" ? "Onyx" : "Mainnet"}
                    </button>
                  );
                })}
              </div>

              <div className="hidden lg:flex items-center gap-1.5 rounded-[6px] border border-[#dfe4ea] bg-white px-2.5 py-1 font-mono-code text-[11px] text-[#5c6470] tabular-nums">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: chainHeight > 0 ? "#2e7d32" : "#9aa3b2" }}
                />
                {network.chainId} · {chainHeight > 0 ? `#${chainHeight.toLocaleString()}` : "syncing"}
              </div>

              <button
                type="button"
                onClick={onConnectAdena}
                className="pressable inline-flex items-center gap-1.5 rounded-[6px] border border-[#cdd4dd] bg-white px-2.5 py-1.5 text-[13px] font-medium text-[#0a0a0a] hover-surface"
                title="Optional: connect Adena extension for direct self-funding or relayer escape hatch"
              >
                <Wallet className="w-3.5 h-3.5 text-[#5c6470]" />
                <span className={`hidden sm:inline ${adenaAddr ? "font-mono-code" : ""}`}>
                  {adenaAddr ? `${adenaAddr.slice(0, 7)}…${adenaAddr.slice(-4)}` : "Adena (optional)"}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-[1160px] w-full mx-auto px-5 md:px-6 py-5 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Native Bottom Tab Bar (safe-area-inset-bottom) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-20 border-t border-[#dfe4ea] bg-white safe-bottom"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 pt-1.5 px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`pressable flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-[6px] ${
                  active ? "text-[#0a0a0a]" : "text-[#5c6470]"
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10.5px] font-medium">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
