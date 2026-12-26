/**
 * A named wagmi connector.
 *
 * wagmi already discovers Qiubit through EIP-6963, so this is optional: use it
 * for a fixed "Connect Qiubit" entry. It is wagmi's own injected connector
 * aimed at Qiubit, and its rdns stops wagmi from listing the wallet twice.
 */

import { injected, type CreateConnectorFn } from "@wagmi/core";
import {
  DEFAULT_DETECT_TIMEOUT_MS,
  detectQiubit,
  QIUBIT_RDNS,
} from "@qiubit/wallet-sdk";

export interface QiubitConnectorConfig {
  /** Milliseconds to wait for the extension. Default 3000. */
  detectTimeoutMs?: number;
}

export function qiubitConnector({
  detectTimeoutMs: timeoutMs = DEFAULT_DETECT_TIMEOUT_MS,
}: QiubitConnectorConfig = {}): CreateConnectorFn {
  const create = injected({
    target: { id: QIUBIT_RDNS, name: "Qiubit", provider: () => undefined },
  });
  return (config) => ({
    ...create(config),
    id: QIUBIT_RDNS,
    name: "Qiubit",
    rdns: QIUBIT_RDNS,
    getProvider: () => detectQiubit({ timeoutMs }),
  });
}
