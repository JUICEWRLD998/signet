import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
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
  const [board, setBoard] = useState<BoardState | null>(null);

  const [savedAccountIds, setSavedAccountIds] = useState<string[]>(() =>
    listSavedAccountIds(DEFAULT_NETWORK)
  );
  const [activeAccountId, setActiveAccountId] = useState<string>(
    () => listSavedAccountIds(DEFAULT_NETWORK)[0] || ""
  );
  const [account, setAccount] = useState<OnChainAccount | null>(null);
  const [localKeys, setLocalKeys] = useState<LocalPasskeyRecord[]>(() =>
    activeAccountId ? getLocalPasskeys(DEFAULT_NETWORK, activeAccountId) : []
  );
  const [adenaAddr, setAdenaAddr] = useState<string | null>(null);
  const [adenaNotice, setAdenaNotice] = useState<string | null>(null);

  const refreshChain = useCallback(async () => {
    const net = NETWORKS[networkKey];
    const [h, st, brd, rel] = await Promise.all([
      queryChainHeight(net).catch(() => 0),
      queryProtocolStats(net).catch(() => null),
      queryBoardNotes(net).catch(() => null),
      fetchRelayerStatus(networkKey),
    ]);
    if (h > 0) setChainHeight(h);
    setStats(st);
    setBoard(brd);
    setRelayer(rel);

    if (activeAccountId) {
      const acct = await queryAccount(net, activeAccountId).catch(() => null);
      setAccount(acct);
    } else {
      setAccount(null);
    }
  }, [networkKey, activeAccountId]);

  useEffect(() => {
    const saved = listSavedAccountIds(networkKey);
    setSavedAccountIds(saved);
    if (activeAccountId) {
      setLocalKeys(getLocalPasskeys(networkKey, activeAccountId));
    } else if (saved[0]) {
      setActiveAccountId(saved[0]);
      setLocalKeys(getLocalPasskeys(networkKey, saved[0]));
    } else {
      setLocalKeys([]);
    }
  }, [networkKey, activeAccountId]);

  useEffect(() => {
    void refreshChain();
  }, [refreshChain]);

  const handleSelectAccount = (id: string) => {
    setActiveAccountId(id);
    setLocalKeys(getLocalPasskeys(networkKey, id));
  };

  const handlePasskeyCreated = (rec: LocalPasskeyRecord) => {
    saveLocalPasskey(networkKey, rec);
    setSavedAccountIds(listSavedAccountIds(networkKey));
    setLocalKeys(getLocalPasskeys(networkKey, rec.accountId));
  };

  const handleConnectAdena = async () => {
    setAdenaNotice(null);
    try {
      const addr = await connectAdena();
      setAdenaAddr(addr);
    } catch (err) {
      setAdenaNotice(err instanceof Error ? err.message : String(err));
      setTimeout(() => setAdenaNotice(null), 4500);
    }
  };

  return (
    <Shell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      network={network}
      onSwitchNetwork={(nk) => {
        setNetworkKey(nk);
        setStats(null);
        setAccount(null);
      }}
      chainHeight={chainHeight}
      activeAccountId={activeAccountId}
      adenaAddr={adenaAddr}
      onConnectAdena={handleConnectAdena}
    >
      {adenaNotice && (
        <div className="mb-4 rounded-[6px] border border-[#dfe4ea] bg-white px-3.5 py-2.5 text-[13px] text-[#5c6470]">
          {adenaNotice}
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${activeTab}-${networkKey}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ type: "spring", duration: 0.24, bounce: 0 }}
        >
          {activeTab === "sandbox" && (
            <SandboxView
              network={network}
              stats={stats}
              relayer={relayer}
              activeAccountId={activeAccountId}
              account={account}
              localKeys={localKeys}
              savedAccountIds={savedAccountIds}
              adenaAddr={adenaAddr}
              onSelectAccount={handleSelectAccount}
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
  );
};

export default App;
