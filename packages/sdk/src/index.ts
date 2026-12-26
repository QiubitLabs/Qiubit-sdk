/**
 * @qiubit/wallet-sdk — talk to the Qiubit wallet from a web page.
 *
 * Qiubit is one extension exposing four chains: EVM (window.ethereum,
 * EIP-1193 + EIP-6963), Octra (window.octra), Solana and Sui (both Wallet
 * Standard). This package wraps all four behind one detection path and one
 * error type.
 *
 * The smallest useful call:
 *
 *   import { connectQiubit } from "@qiubit/wallet-sdk";
 *   const { address } = await connectQiubit("evm");
 */

export { QIUBIT_RDNS } from "./types.js";
export type {
  QiubitChain,
  QiubitEvmProvider,
  QiubitOctraProvider,
  WalletStandardWallet,
  WalletStandardAccount,
  Eip6963ProviderDetail,
  Eip6963ProviderInfo,
  RequestArgs,
} from "./types.js";

export { QiubitError, EIP1193, normaliseProviderError } from "./errors.js";
export type { QiubitErrorCode } from "./errors.js";

export {
  connectQiubit,
  restoreQiubit,
  disconnectQiubit,
  watchQiubit,
} from "./connection.js";
export type { QiubitConnection, ConnectOptions } from "./connection.js";

export {
  detectQiubit,
  isQiubitInstalled,
  requireQiubit,
  getInjectedEvmProvider,
  getInjectedOctraProvider,
  DEFAULT_DETECT_TIMEOUT_MS,
} from "./detect.js";
export type { DetectOptions } from "./detect.js";

export {
  connectEvm,
  getEvmAccounts,
  switchChain,
  signMessage,
  signTypedData,
  sendTransaction,
} from "./evm.js";
export type {
  EvmConnection,
  AddChainParams,
  SendTransactionParams,
} from "./evm.js";

export {
  connectOctra,
  getOctraBalance,
  octraSignMessage,
  octraSendTransaction,
  octraCallContract,
  octraViewContract,
} from "./octra.js";
export type {
  OctraConnection,
  OctraBalance,
  OctraSignature,
  OctraSendParams,
} from "./octra.js";

export {
  connectSolana,
  connectSui,
  getStandardWallet,
  callFeature,
  solanaSignMessage,
  solanaSignAndSendTransaction,
  suiSignPersonalMessage,
  suiSignAndExecuteTransaction,
} from "./walletStandard.js";
export type { StandardChain, StandardConnection } from "./walletStandard.js";

/** Where to send someone who does not have the wallet. */
export const QIUBIT_INSTALL_URL = "https://qiubitwallet.com/downloads";
