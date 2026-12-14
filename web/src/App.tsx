import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { toast } from "sonner";
import { DEFAULT_NETWORK, NETWORKS, NetworkKey } from "./lib/config";
import {
  BoardState,
  OnChainAccount,
  ProtocolStats,
  connectAdena,
  queryAccount,
  queryBoardNotes,
  queryChainHeight,
  queryProtocolStats,
} from "./lib/gnoRpc";
import { RelayerStatus, fetchRelayerStatus } from "./lib/relayerClient";
import { getLocalPasskeys, listSavedAccountIds, saveLocalPasskey } from "./lib/storage";
import { LocalPasskeyRecord } from "./lib/webauthn";
import { Shell, TabId } from "./components/Shell";
import { SandboxView } from "./views/SandboxView";
import { VaultView } from "./views/VaultView";
import { BoardView } from "./views/BoardView";
import { RecoveryView } from "./views/RecoveryView";
import { SdkView } from "./views/SdkView";

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>("sandbox");
  const [networkKey, setNetworkKey] = useState<NetworkKey>(DEFAULT_NETWORK);
  const network = NETWORKS[networkKey];

  const [chainHeight, setChainHeight] = useState<number>(0);
  const [stats, setStats] = useState<ProtocolStats | null>(null);
  const [relayer, setRelayer] = useState<RelayerStatus | null>(null);
  const [activeAccountId, setActiveAccountId] = useState<string>(() => {
    const saved = listSavedAccountIds(DEFAULT_NETWORK);
    return saved[0] || "";
  });
  const [account, setAccount] = useState<OnChainAccount | null>(null);
  const [board, setBoard] = useState<BoardState | null>(null);
  const [adenaAddr, setAdenaAddr] = useState<string | null>(null);
  const [, setStorageTick] = useState(0);

  const localKeys = activeAccountId ? getLocalPasskeys(networkKey, activeAccountId) : [];

  const selectAccount = useCallback((id: string) => {
    setActiveAccountId(id.trim().toLowerCase());
  }, []);

  const handlePasskeyCreated = useCallback(
    (rec: LocalPasskeyRecord) => {
      saveLocalPasskey(networkKey, rec);
      setActiveAccountId(rec.accountId);
      setStorageTick((n) => n + 1);
    },
    [networkKey]
  );

  const refreshChain = useCallback(async () => {
    try {
      const [h, st, rel, bd] = await Promise.all([
        queryChainHeight(network).catch(() => 0),
        queryProtocolStats(network).catch(() => null),
        fetchRelayerStatus(networkKey).catch(() => null),
        queryBoardNotes(network).catch(() => null),
      ]);
      if (h > 0) setChainHeight(h);
      if (st) setStats(st);
      if (rel) setRelayer(rel);
      if (bd) setBoard(bd);

      if (activeAccountId) {
        const acc = await queryAccount(network, activeAccountId).catch(() => null);
        setAccount(acc);
      } else {
        setAccount(null);
      }
    } catch {
      // Retain last known state on transient RPC hiccup
    }
  }, [network, networkKey, activeAccountId]);

  useEffect(() => {
    refreshChain();
    const timer = setInterval(refreshChain, 15_000);
    return () => clearInterval(timer);
  }, [refreshChain]);

  const handleConnectAdena = async () => {
    try {
      const addr = await connectAdena();
      setAdenaAddr(addr);
      toast.success(`Adena connected: ${addr.slice(0, 10)}…${addr.slice(-4)}`);
    } catch (err) {
      toast.info(err instanceof Error ? err.message : "Adena extension not installed");
    }
  };

  const handleSwitchNetwork = (next: NetworkKey) => {
    setNetworkKey(next);
    setChainHeight(0);
    setStats(null);
    setAccount(null);
    setBoard(null);
    const saved = listSavedAccountIds(next);
    setActiveAccountId(saved[0] || "");
    toast.message(`Switched to ${NETWORKS[next].label} (${NETWORKS[next].chainId})`);
  };

  return (
    <MotionConfig reducedMotion="user">
      <Shell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        network={network}
        onSwitchNetwork={handleSwitchNetwork}
        chainHeight={chainHeight}
        activeAccountId={activeAccountId}
        adenaAddr={adenaAddr}
        onConnectAdena={handleConnectAdena}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, transform: "translateY(6px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            exit={{ opacity: 0, transform: "translateY(-4px)" }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          >
            {activeTab === "sandbox" && (
              <SandboxView
                network={network}
                stats={stats}
                relayer={relayer}
                chainHeight={chainHeight}
                activeAccountId={activeAccountId}
                account={account}
                localKeys={localKeys}
                adenaAddr={adenaAddr}
                onSelectAccount={selectAccount}
                onPasskeyCreated={handlePasskeyCreated}
                onRefreshChain={refreshChain}
                onNavigateVault={() => setActiveTab("vault")}
              />
            )}

            {activeTab === "vault" && (
              <VaultView
                network={network}
                chainHeight={chainHeight}
                relayer={relayer}
                activeAccountId={activeAccountId}
                account={account}
                localKeys={localKeys}
                adenaAddr={adenaAddr}
                onPasskeyCreated={handlePasskeyCreated}
                onRefreshChain={refreshChain}
              />
            )}

            {activeTab === "board" && (
              <BoardView
                network={network}
                chainHeight={chainHeight}
                relayer={relayer}
                board={board}
                activeAccountId={activeAccountId}
                account={account}
                localKeys={localKeys}
                adenaAddr={adenaAddr}
                onRefreshChain={refreshChain}
              />
            )}

            {activeTab === "recovery" && (
              <RecoveryView
                network={network}
                chainHeight={chainHeight}
                relayer={relayer}
                activeAccountId={activeAccountId}
                account={account}
                localKeys={localKeys}
                adenaAddr={adenaAddr}
                onPasskeyCreated={handlePasskeyCreated}
                onRefreshChain={refreshChain}
              />
            )}

            {activeTab === "sdk" && <SdkView network={network} />}
          </motion.div>
        </AnimatePresence>
      </Shell>
    </MotionConfig>
  );
};
export default App;
