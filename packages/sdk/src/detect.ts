/**
 * Find the Qiubit wallet on the page.
 *
 * Two things make this harder than reading window.ethereum:
 *
 *   1. Timing. The extension injects on document_start, but a dApp bundle can
 *      still run first. Reading the window once and giving up is the single
 *      most common reason a wallet "is not installed" on a page where it is.
 *   2. Neighbours. Another extension may own window.ethereum — MetaMask has
 *      shipped it non-writable — in which case Qiubit is reachable only via
 *      EIP-6963 or its own window.octra key.
 *
 * So: listen for EIP-6963 announcements, ask for one, and read the window as
 * a fallback, resolving on whichever answers first.
 */

import { QIUBIT_RDNS } from "./types.js";
import type {
  Eip6963ProviderDetail,
  QiubitEvmProvider,
  QiubitOctraProvider,
} from "./types.js";
import { QiubitError } from "./errors.js";

/** How long to wait for the extension to inject before calling it absent. */
export const DEFAULT_DETECT_TIMEOUT_MS = 3000;

export interface DetectOptions {
  /** Milliseconds to wait. Default 3000. */
  timeoutMs?: number;
}

function isQiubit(provider: unknown): provider is QiubitEvmProvider {
  if (typeof provider !== "object" || provider === null) return false;
  const p = provider as QiubitEvmProvider;
  return p.isQiubitWallet === true;
}

/**
 * The Qiubit EVM provider on the window right now, or null.
 *
 * Checks the multi-provider array too: when several wallets coexist, the one
 * that lost the race for window.ethereum is still listed there.
 */
export function getInjectedEvmProvider(): QiubitEvmProvider | null {
  if (typeof window === "undefined") return null;

  // Read both before narrowing: a type guard on `eth` leaves the negative
  // branch as `never`, which hides the multi-provider list from the compiler.
  const eth: unknown = window.ethereum;
  const nested: unknown = (eth as { providers?: unknown })?.providers;

  if (isQiubit(eth)) return eth;

  if (Array.isArray(nested)) {
    const found = nested.find(isQiubit);
    if (found) return found;
  }

  // window.octra is ours alone, so it survives an incumbent owning ethereum.
  if (isQiubit(window.octra)) return window.octra as QiubitEvmProvider;

  return null;
}

/** The Octra provider, which carries the Octra-specific connect(). */
export function getInjectedOctraProvider(): QiubitOctraProvider | null {
  if (typeof window === "undefined") return null;
  const octra = window.octra;
  return isQiubit(octra) && typeof octra.connect === "function" ? octra : null;
}

/** Ask for EIP-6963 announcements. The wallet answers before this returns. */
function findAnnouncedProvider(): QiubitEvmProvider | null {
  let found: QiubitEvmProvider | null = null;
  const onAnnounce = ({ detail }: CustomEvent<Eip6963ProviderDetail>) => {
    if (detail?.info?.rdns === QIUBIT_RDNS && detail.provider) {
      found = detail.provider;
    }
  };
  window.addEventListener("eip6963:announceProvider", onAnnounce);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  window.removeEventListener("eip6963:announceProvider", onAnnounce);
  return found;
}

/**
 * Wait for the Qiubit EVM provider, resolving null if it never appears.
 *
 * Resolves null rather than throwing: "no wallet" is an ordinary state that
 * every dApp must render (an install prompt), not an exception.
 */
export function detectQiubit(
  options: DetectOptions = {},
): Promise<QiubitEvmProvider | null> {
  if (typeof window === "undefined") return Promise.resolve(null);

  const immediate = findAnnouncedProvider() ?? getInjectedEvmProvider();
  if (immediate) return Promise.resolve(immediate);

  const timeoutMs = options.timeoutMs ?? DEFAULT_DETECT_TIMEOUT_MS;

  return new Promise((resolve) => {
    let settled = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (provider: QiubitEvmProvider | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      if (poll !== undefined) clearInterval(poll);
      if (timer !== undefined) clearTimeout(timer);
      resolve(provider);
    };

    const onAnnounce = (event: CustomEvent<Eip6963ProviderDetail>) => {
      const detail = event.detail;
      if (detail?.info?.rdns === QIUBIT_RDNS && detail.provider) {
        finish(detail.provider);
      }
    };

    window.addEventListener("eip6963:announceProvider", onAnnounce);

    // Belt and braces: a build without EIP-6963 still lands on the window.
    poll = setInterval(() => {
      const found = getInjectedEvmProvider();
      if (found) finish(found);
    }, 100);

    timer = setTimeout(() => finish(null), timeoutMs);
  });
}

/** True when the wallet is present. Sugar over detectQiubit. */
export async function isQiubitInstalled(options?: DetectOptions): Promise<boolean> {
  return (await detectQiubit(options)) !== null;
}

/**
 * Like detectQiubit, but throws NOT_INSTALLED instead of resolving null.
 * For call sites that have already decided the wallet is required.
 */
export async function requireQiubit(
  options?: DetectOptions,
): Promise<QiubitEvmProvider> {
  const provider = await detectQiubit(options);
  if (!provider) {
    throw new QiubitError(
      "NOT_INSTALLED",
      "Qiubit wallet was not found on this page",
    );
  }
  return provider;
}
