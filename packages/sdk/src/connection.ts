/**
 * The same four steps on every chain: connect, restore, watch, disconnect.
 * This is all a connect button needs.
 */

import { detectQiubit, requireQiubit, type DetectOptions } from "./detect.js";
import { QiubitError } from "./errors.js";
import { connectEvm, request } from "./evm.js";
import { connectOctra, getOctraBalance } from "./octra.js";
import type { QiubitChain, QiubitEvmProvider } from "./types.js";
import {
  callFeature,
  connectStandard,
  getStandardWallet,
  requireStandardWallet,
} from "./walletStandard.js";

export interface QiubitConnection {
  chain: QiubitChain;
  address: string;
  /** EVM only. */
  chainId: number | null;
}

export interface ConnectOptions extends DetectOptions {
  /** Shown on the Octra approval screen. Default: the page title. */
  appName?: string;
}

/** Ask the person to connect. Opens the wallet unless already approved. */
export async function connectQiubit(
  chain: QiubitChain,
  options: ConnectOptions = {},
): Promise<QiubitConnection> {
  if (chain === "evm") {
    const { address, chainId } = await connectEvm(options);
    return { chain, address, chainId };
  }
  const { address } =
    chain === "octra"
      ? await connectOctra(options.appName, options)
      : (await connectStandard(chain, false, options))!;
  return { chain, address, chainId: null };
}

/** The connection this site already has, or null. Never opens the wallet. */
export async function restoreQiubit(
  chain: QiubitChain,
  options?: DetectOptions,
): Promise<QiubitConnection | null> {
  if (chain === "solana" || chain === "sui") {
    const connection = await connectStandard(chain, true, options);
    return connection && { chain, address: connection.address, chainId: null };
  }
  const provider = await requireQiubit(options);
  if (chain === "evm") {
    const [address] = await request<string[]>(provider, "eth_accounts");
    if (!address) return null;
    const hex = await request<string>(provider, "eth_chainId");
    return { chain, address, chainId: Number.parseInt(hex, 16) };
  }
  try {
    const { address } = await getOctraBalance(options);
    return { chain, address, chainId: null };
  } catch (err) {
    if (err instanceof QiubitError && err.code === "UNAUTHORIZED") return null;
    throw err;
  }
}

/**
 * Remove this site's permission in the wallet.
 * EVM and Octra share one permission, so either one ends both.
 */
export async function disconnectQiubit(
  chain: QiubitChain,
  options?: DetectOptions,
): Promise<void> {
  if (chain === "solana" || chain === "sui") {
    const wallet = await requireStandardWallet(chain, options);
    await callFeature(wallet, "standard:disconnect", "disconnect");
    return;
  }
  await request(await requireQiubit(options), "octra_disconnect");
}

/**
 * Hear about account switches, chain switches, locks and disconnects.
 * Calls back with the current connection, or null. Returns the stop function.
 */
export function watchQiubit(
  chain: QiubitChain,
  onChange: (connection: QiubitConnection | null) => void,
  options?: DetectOptions,
): () => void {
  let stopped = false;
  let stop = () => {};
  void detectQiubit(options).then((provider) => {
    if (!provider || stopped) return;
    stop =
      chain === "solana" || chain === "sui"
        ? watchStandard(chain, onChange)
        : watchProvider(chain, provider, onChange);
  });
  return () => {
    stopped = true;
    stop();
  };
}

type OnChange = Parameters<typeof watchQiubit>[1];

function watchStandard(chain: "solana" | "sui", onChange: OnChange) {
  const events = getStandardWallet(chain)?.features["standard:events"] as
    | {
        on(
          event: "change",
          listener: (change: {
            accounts?: readonly { address: string }[];
          }) => void,
        ): () => void;
      }
    | undefined;
  return (
    events?.on("change", ({ accounts }) => {
      if (!accounts) return;
      const address = accounts[0]?.address;
      onChange(address ? { chain, address, chainId: null } : null);
    }) ?? (() => {})
  );
}

function watchProvider(
  chain: "evm" | "octra",
  provider: QiubitEvmProvider,
  onChange: OnChange,
) {
  // Reads can finish out of order; only the newest may answer.
  let latest = 0;
  const reread = () => {
    const id = ++latest;
    restoreQiubit(chain).then(
      (connection) => id === latest && onChange(connection),
      () => {},
    );
  };
  const onAccounts = (accounts: string[]) => {
    if (accounts?.length) return reread();
    // Locked or disconnected. The event says so before a read would.
    latest += 1;
    onChange(null);
  };
  provider.on("accountsChanged", onAccounts);
  if (chain === "evm") provider.on("chainChanged", reread);
  return () => {
    latest += 1;
    provider.removeListener("accountsChanged", onAccounts);
    provider.removeListener("chainChanged", reread);
  };
}
