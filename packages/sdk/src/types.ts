/**
 * The shapes the Qiubit wallet actually exposes on the page.
 *
 * Mirrors src/inject/inpage in the wallet: window.ethereum (EIP-1193),
 * window.octra (EVM provider plus an Octra connect), and one Wallet Standard
 * wallet each for Solana and Sui. Kept narrow on purpose — anything typed here
 * is a promise to dApp authors, so only verified members appear.
 */

/** rdns the wallet announces under EIP-6963. */
export const QIUBIT_RDNS = "io.qiubit.wallet";

export type QiubitChain = "evm" | "octra" | "solana" | "sui";

export interface RequestArgs {
  method: string;
  params?: unknown[] | Record<string, unknown>;
}

/** EIP-1193, plus the flags the wallet sets on itself. */
export interface QiubitEvmProvider {
  request<T = unknown>(args: RequestArgs): Promise<T>;
  on(event: string, listener: (...args: any[]) => void): void;
  removeListener(event: string, listener: (...args: any[]) => void): void;
  isQiubitWallet?: boolean;
  isOctraWallet?: boolean;
  isConnected?: boolean;
  selectedAddress?: string | null;
  chainId?: number | null;
}

/** window.octra: everything the EVM provider has, plus an Octra connect. */
export interface QiubitOctraProvider extends QiubitEvmProvider {
  connect(options?: { appInfo?: { name: string; url: string } }): Promise<{
    accounts: string[];
    selectedAddress?: string;
    octraAddress?: string | null;
    evmAddress?: string | null;
  }>;
  octraAddress?: string | null;
  evmAddress?: string | null;
}

export interface WalletStandardAccount {
  address: string;
  publicKey: Uint8Array;
  chains: readonly string[];
  features: readonly string[];
}

/** A wallet registered through the Wallet Standard (Solana and Sui). */
export interface WalletStandardWallet {
  name: string;
  icon: string;
  chains: readonly string[];
  accounts: readonly WalletStandardAccount[];
  features: Readonly<Record<string, unknown>>;
}

/** EIP-6963 announcement payload. */
export interface Eip6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

export interface Eip6963ProviderDetail {
  info: Eip6963ProviderInfo;
  provider: QiubitEvmProvider;
}

declare global {
  interface Window {
    ethereum?: QiubitEvmProvider & { providers?: QiubitEvmProvider[] };
    octra?: QiubitOctraProvider;
  }
  interface WindowEventMap {
    "eip6963:announceProvider": CustomEvent<Eip6963ProviderDetail>;
  }
}

export {};
