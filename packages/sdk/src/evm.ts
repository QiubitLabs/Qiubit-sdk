/**
 * Connecting and signing on the EVM chains.
 *
 * Thin on purpose. Everything here maps to a method the wallet already
 * answers, so nothing in this file can promise a capability the wallet does
 * not have.
 */

import { requireQiubit } from "./detect.js";
import type { DetectOptions } from "./detect.js";
import { QiubitError, normaliseProviderError, EIP1193 } from "./errors.js";
import type { QiubitEvmProvider, RequestArgs } from "./types.js";

export interface EvmConnection {
  provider: QiubitEvmProvider;
  address: string;
  accounts: string[];
  chainId: number;
}

/** Every call goes through here, so every failure is a QiubitError. */
export async function request<T>(
  provider: QiubitEvmProvider,
  method: string,
  params?: RequestArgs["params"],
): Promise<T> {
  try {
    return await provider.request<T>(params ? { method, params } : { method });
  } catch (err) {
    throw normaliseProviderError(err);
  }
}

/** Prompt for accounts. Rejecting the prompt raises USER_REJECTED. */
export async function connectEvm(
  options?: DetectOptions,
): Promise<EvmConnection> {
  const provider = await requireQiubit(options);
  const accounts = await request<string[]>(provider, "eth_requestAccounts");

  if (!accounts?.length || !accounts[0]) {
    throw new QiubitError("UNAUTHORIZED", "The wallet returned no accounts");
  }

  const chainIdHex = await request<string>(provider, "eth_chainId");

  return {
    provider,
    address: accounts[0],
    accounts,
    chainId: Number.parseInt(chainIdHex, 16),
  };
}

/** Accounts already authorised, without prompting. Empty when there are none. */
export async function getEvmAccounts(
  options?: DetectOptions,
): Promise<string[]> {
  const provider = await requireQiubit(options);
  return request<string[]>(provider, "eth_accounts");
}

export interface AddChainParams {
  chainId: number;
  chainName: string;
  rpcUrls: string[];
  nativeCurrency: { name: string; symbol: string; decimals: number };
  blockExplorerUrls?: string[];
}

/**
 * Switch chains, adding the chain first if the wallet does not know it.
 *
 * EIP-3326 answers 4902 for an unknown chain. Without `addIfMissing` the dApp
 * has to catch that code itself, which is the step most integrations forget —
 * and the failure looks like the wallet ignoring the request.
 */
export async function switchChain(
  chainId: number,
  addIfMissing?: AddChainParams,
  options?: DetectOptions,
): Promise<void> {
  const provider = await requireQiubit(options);
  const hex = `0x${chainId.toString(16)}`;

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hex }],
    });
    return;
  } catch (err) {
    const normalised = normaliseProviderError(err);
    const raw = (err as { code?: number })?.code;
    const unknownChain =
      normalised.code === "CHAIN_NOT_ADDED" || raw === EIP1193.CHAIN_NOT_ADDED;

    if (!unknownChain || !addIfMissing) throw normalised;
  }

  await request(provider, "wallet_addEthereumChain", [
    {
      chainId: hex,
      chainName: addIfMissing.chainName,
      rpcUrls: addIfMissing.rpcUrls,
      nativeCurrency: addIfMissing.nativeCurrency,
      blockExplorerUrls: addIfMissing.blockExplorerUrls,
    },
  ]);
}

/** EIP-191 personal_sign. Returns the signature hex. */
export async function signMessage(
  message: string,
  address: string,
  options?: DetectOptions,
): Promise<string> {
  const provider = await requireQiubit(options);
  const hex =
    "0x" +
    Array.from(new TextEncoder().encode(message))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  return request<string>(provider, "personal_sign", [hex, address]);
}

export interface SendTransactionParams {
  from: string;
  to: string;
  /** Wei, as a hex string. */
  value?: string;
  data?: string;
  gas?: string;
}

/** Submit a transaction. Returns the hash. */
export async function sendTransaction(
  tx: SendTransactionParams,
  options?: DetectOptions,
): Promise<string> {
  const provider = await requireQiubit(options);
  return request<string>(provider, "eth_sendTransaction", [tx]);
}

/** EIP-712 typed data (eth_signTypedData_v4). Returns the signature hex. */
export async function signTypedData(
  typedData: object | string,
  address: string,
  options?: DetectOptions,
): Promise<string> {
  const provider = await requireQiubit(options);
  const json =
    typeof typedData === "string" ? typedData : JSON.stringify(typedData);
  return request<string>(provider, "eth_signTypedData_v4", [address, json]);
}
