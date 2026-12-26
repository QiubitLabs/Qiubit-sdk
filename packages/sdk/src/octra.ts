/**
 * Octra: connect, read, sign, send and call contracts.
 *
 * Every call that signs opens an approval in the wallet. Addresses are passed
 * explicitly because window.octra forgets the Octra address on a page reload
 * and would fall back to the 0x one.
 */

import {
  getInjectedOctraProvider,
  requireQiubit,
  type DetectOptions,
} from "./detect.js";
import { QiubitError, normaliseProviderError } from "./errors.js";
import { request } from "./evm.js";
import type { QiubitOctraProvider } from "./types.js";

export interface OctraConnection {
  address: string;
  octraAddress: string | null;
  evmAddress: string | null;
  accounts: string[];
}

export interface OctraBalance {
  address: string;
  /** Micro-units, as a string. 1 OCT = 1,000,000. */
  balance: string;
  /** In OCT, six decimals. */
  formatted: string;
  nonce: number;
  /**
   * True when the network could not be reached. The figure is then the last
   * one the wallet saw, or zero if it never saw any.
   */
  isStale: boolean;
}

export interface OctraSignature {
  /** Base64 Ed25519 signature. */
  signature: string;
  publicKey: string;
  address: string;
  /** What was signed: the message plus domain, nonce and timestamp (OSM-1). */
  payload: Record<string, unknown>;
}

export interface OctraSendParams {
  to: string;
  /** In OCT, for example "1.5". */
  amount: string;
  /** Public note stored with the transaction. */
  message?: string;
}

async function requireOctra(
  options?: DetectOptions,
): Promise<QiubitOctraProvider> {
  await requireQiubit(options);
  const provider = getInjectedOctraProvider();
  if (!provider) {
    throw new QiubitError(
      "NOT_INSTALLED",
      "Another extension owns window.octra on this page",
    );
  }
  return provider;
}

async function requireOctraAddress(options?: DetectOptions): Promise<string> {
  return (await getOctraBalance(options)).address;
}

/**
 * Connect on Octra.
 *
 * Octra has its own connect() rather than eth_requestAccounts because the
 * approval is scoped to the Octra network and returns both addresses this
 * wallet derives for one seed.
 */
export async function connectOctra(
  appName?: string,
  options?: DetectOptions,
): Promise<OctraConnection> {
  const provider = await requireOctra(options);
  try {
    const result = await provider.connect(
      appName
        ? { appInfo: { name: appName, url: window.location.origin } }
        : undefined,
    );
    const address =
      result.octraAddress ?? result.selectedAddress ?? result.accounts?.[0];
    if (!address) {
      throw new QiubitError("UNAUTHORIZED", "The wallet returned no accounts");
    }
    return {
      address,
      octraAddress: result.octraAddress ?? null,
      evmAddress: result.evmAddress ?? null,
      accounts: result.accounts ?? [address],
    };
  } catch (err) {
    throw normaliseProviderError(err);
  }
}

/** Balance of the connected account. Never prompts. */
export async function getOctraBalance(
  options?: DetectOptions,
): Promise<OctraBalance> {
  // The EVM provider has no Octra address of its own, so the wallet answers
  // for the account this site is connected to right now.
  const provider = await requireQiubit(options);
  const raw = await request<{
    address: string;
    balance: string;
    formatted: string;
    nonce: number;
    _source?: string;
  }>(provider, "octra_getBalance");
  return {
    address: raw.address,
    balance: raw.balance,
    formatted: raw.formatted,
    nonce: raw.nonce,
    isStale: raw._source === "cache",
  };
}

/** Sign a message (OSM-1). The page's origin is part of what is signed. */
export async function octraSignMessage(
  message: string,
  options?: DetectOptions,
): Promise<OctraSignature> {
  const provider = await requireOctra(options);
  const address = await requireOctraAddress(options);
  return request(provider, "octra_signMessage", { message, address });
}

/** Send OCT. Returns the transaction hash. */
export async function octraSendTransaction(
  tx: OctraSendParams,
  options?: DetectOptions,
): Promise<string> {
  const provider = await requireOctra(options);
  const from = await requireOctraAddress(options);
  return request(provider, "octra_sendTransaction", { ...tx, from });
}

/** Call a contract method that changes state. Returns the transaction hash. */
export async function octraCallContract(
  contract: string,
  method: string,
  params: unknown[] = [],
  /** Micro-units to send along, as an integer string. */
  amount = "0",
  options?: DetectOptions,
): Promise<string> {
  const provider = await requireOctra(options);
  const result = await request<{ txHash?: string }>(
    provider,
    "octra_callContract",
    { address: contract, method, params, amount },
  );
  if (!result?.txHash) {
    throw new QiubitError("REQUEST_FAILED", "The contract call was not sent");
  }
  return result.txHash;
}

/** Read from a contract. Free, and never prompts. */
export async function octraViewContract<T = unknown>(
  contract: string,
  method: string,
  params: unknown[] = [],
  options?: DetectOptions,
): Promise<T> {
  const provider = await requireOctra(options);
  return request<T>(provider, "octra_callContractView", {
    address: contract,
    method,
    params,
  });
}
