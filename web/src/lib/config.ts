export type NetworkKey = "onyx" | "mainnet";

export interface NetworkConfig {
  key: NetworkKey;
  label: string;
  chainId: string;
  rpcUrl: string;
  gnowebBase: string;
  gnoscanBase: string;
  faucetUrl?: string;
}

export const DEPLOYER_ADDR = "g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y";

export const PACKAGES = {
  p256: `gno.land/p/${DEPLOYER_ADDR}/p256`,
  webauthn: `gno.land/p/${DEPLOYER_ADDR}/webauthn`,
  rsa: `gno.land/p/${DEPLOYER_ADDR}/rsa`,
  dkim: `gno.land/p/${DEPLOYER_ADDR}/dkim`,
  signet: `gno.land/r/${DEPLOYER_ADDR}/signet`,
  signetboard: `gno.land/r/${DEPLOYER_ADDR}/signetboard`,
} as const;

export const NETWORKS: Record<NetworkKey, NetworkConfig> = {
  onyx: {
    key: "onyx",
    label: "Onyx Testnet",
    chainId: "onyx-1",
    rpcUrl: "https://rpc.onyx.testnets.gno.land",
    gnowebBase: "https://onyx.testnets.gno.land",
    gnoscanBase: "https://gnoscan.io",
    faucetUrl: "https://faucet.gno.land",
  },
  mainnet: {
    key: "mainnet",
    label: "Mainnet (gnoland-1)",
    chainId: "gnoland-1",
    rpcUrl: "https://rpc.gno.land",
    gnowebBase: "https://gno.land",
    gnoscanBase: "https://gnoscan.io",
  },
};

export const DEFAULT_NETWORK: NetworkKey =
  (import.meta.env.VITE_DEFAULT_NETWORK as NetworkKey) === "mainnet" ? "mainnet" : "onyx";

export function gnowebUrl(net: NetworkConfig, pkgPath: string, renderPath = ""): string {
  const rel = pkgPath.replace(/^gno\.land/, "");
  return renderPath ? `${net.gnowebBase}${rel}:${renderPath}` : `${net.gnowebBase}${rel}`;
}

export function formatUgnot(ugnot: number): string {
  const neg = ugnot < 0;
  const abs = Math.abs(Math.trunc(ugnot));
  const whole = Math.floor(abs / 1_000_000);
  const frac = String(abs % 1_000_000).padStart(6, "0").slice(0, 4);
  return `${neg ? "-" : ""}${whole.toLocaleString("en-US")}.${frac}`;
}
