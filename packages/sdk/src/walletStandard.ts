/**
 * Solana and Sui, which the wallet exposes through the Wallet Standard.
 *
 * window.solana and window.sui are shared names that other extensions take as
 * well, so nothing here reads them: Qiubit is looked up by name in the Wallet
 * Standard instead.
 */

import { requireQiubit, type DetectOptions } from "./detect.js";
import { QiubitError, normaliseProviderError } from "./errors.js";
import type { WalletStandardAccount, WalletStandardWallet } from "./types.js";

const WALLET_NAME = "Qiubit";

export type StandardChain = "solana" | "sui";

export interface StandardConnection {
  wallet: WalletStandardWallet;
  address: string;
  accounts: readonly WalletStandardAccount[];
}

/** The Qiubit wallet for a chain, or null. The wallet answers at once. */
export function getStandardWallet(
  chain: StandardChain,
): WalletStandardWallet | null {
  if (typeof window === "undefined") return null;
  let found: WalletStandardWallet | null = null;
  const register = (...wallets: WalletStandardWallet[]) => {
    found ??=
      wallets.find(
        (w) =>
          w.name === WALLET_NAME &&
          w.chains.some((c) => c.startsWith(`${chain}:`)),
      ) ?? null;
    return () => {};
  };
  window.dispatchEvent(
    new CustomEvent("wallet-standard:app-ready", { detail: { register } }),
  );
  return found;
}

export async function requireStandardWallet(
  chain: StandardChain,
  options?: DetectOptions,
): Promise<WalletStandardWallet> {
  // The wallet registers every chain in one go, so its EVM side marks arrival.
  await requireQiubit(options);
  const wallet = getStandardWallet(chain);
  if (!wallet) {
    throw new QiubitError(
      "NOT_INSTALLED",
      `Qiubit has no ${chain} support on this page`,
    );
  }
  return wallet;
}

/** Connect without a prompt when `silent`; then an unknown site gets null. */
export async function connectStandard(
  chain: StandardChain,
  silent: boolean,
  options?: DetectOptions,
): Promise<StandardConnection | null> {
  const wallet = await requireStandardWallet(chain, options);
  const { accounts } = await callFeature<{
    accounts: readonly WalletStandardAccount[];
  }>(wallet, "standard:connect", "connect", { silent });
  const first = accounts[0];
  if (first) return { wallet, address: first.address, accounts };
  if (silent) return null;
  throw new QiubitError("UNAUTHORIZED", "The wallet returned no accounts");
}

export async function connectSolana(
  options?: DetectOptions,
): Promise<StandardConnection> {
  return (await connectStandard("solana", false, options))!;
}

export async function connectSui(
  options?: DetectOptions,
): Promise<StandardConnection> {
  return (await connectStandard("sui", false, options))!;
}

/**
 * Call a namespaced Wallet Standard feature, for example
 * callFeature(wallet, "solana:signIn", "signIn", input).
 *
 * Kept generic because the payload shapes belong to the Solana and Sui
 * standards, not to this wallet.
 */
export async function callFeature<T = unknown>(
  wallet: WalletStandardWallet,
  feature: string,
  method: string,
  input?: unknown,
): Promise<T> {
  const impl = wallet.features[feature] as
    | Record<string, (arg: unknown) => Promise<T>>
    | undefined;

  const fn = impl?.[method];
  if (typeof fn !== "function") {
    throw new QiubitError(
      "UNSUPPORTED_METHOD",
      `The wallet does not expose ${feature}.${method}`,
    );
  }

  try {
    return await fn(input);
  } catch (err) {
    throw normaliseProviderError(err);
  }
}

/** Sign a message on Solana. */
export async function solanaSignMessage(
  { wallet, accounts }: StandardConnection,
  message: Uint8Array,
): Promise<{ signedMessage: Uint8Array; signature: Uint8Array }> {
  // Solana features take and return lists: one input, one output.
  const [output] = await callFeature<
    { signedMessage: Uint8Array; signature: Uint8Array }[]
  >(wallet, "solana:signMessage", "signMessage", {
    account: accounts[0],
    message,
  });
  return output!;
}

/** Sign a serialized Solana transaction and send it. Returns the signature. */
export async function solanaSignAndSendTransaction(
  { wallet, accounts }: StandardConnection,
  transaction: Uint8Array,
  chain: `solana:${string}` = "solana:mainnet",
): Promise<Uint8Array> {
  const [output] = await callFeature<{ signature: Uint8Array }[]>(
    wallet,
    "solana:signAndSendTransaction",
    "signAndSendTransaction",
    { account: accounts[0], transaction, chain },
  );
  return output!.signature;
}

/** Sign a personal message on Sui. */
export function suiSignPersonalMessage(
  { wallet, accounts }: StandardConnection,
  message: Uint8Array,
): Promise<{ signature: string; bytes: string }> {
  return callFeature(
    wallet,
    "sui:signPersonalMessage",
    "signPersonalMessage",
    { account: accounts[0], message },
  );
}

/** Sign a Sui transaction and send it. Takes a Transaction from @mysten/sui. */
export function suiSignAndExecuteTransaction<T = { digest: string }>(
  { wallet, accounts }: StandardConnection,
  transaction: unknown,
  chain: `sui:${string}` = "sui:mainnet",
): Promise<T> {
  return callFeature(
    wallet,
    "sui:signAndExecuteTransaction",
    "signAndExecuteTransaction",
    { account: accounts[0], transaction, chain },
  );
}
