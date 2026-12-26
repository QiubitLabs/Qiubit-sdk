"use client";

/**
 * Is the wallet there, who is connected, and how do I connect.
 *
 * "checking" is distinct from "not-installed", so the UI does not flash an
 * install prompt at someone who has the wallet.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  connectQiubit,
  detectQiubit,
  disconnectQiubit,
  normaliseProviderError,
  restoreQiubit,
  watchQiubit,
  type QiubitChain,
  type QiubitConnection,
  type QiubitError,
} from "@qiubit/wallet-sdk";

export type QiubitStatus =
  | "checking"
  | "not-installed"
  | "disconnected"
  | "connecting"
  | "connected";

export interface UseQiubitResult {
  status: QiubitStatus;
  /** The connected chain, or null. */
  chain: QiubitChain | null;
  address: string | null;
  /** EVM only. */
  chainId: number | null;
  /** The last failure. Cleared when a new connect starts. */
  error: QiubitError | null;
  /** Without an argument, connects the first chain in `chain`. */
  connect: (chain?: QiubitChain) => Promise<void>;
  /** Removes this site's permission in the wallet. */
  disconnect: () => Promise<void>;
}

export interface UseQiubitOptions {
  /** One chain, or several to choose from. Default "evm". */
  chain?: QiubitChain | readonly QiubitChain[];
  /** Milliseconds to wait for the extension to inject. Default 3000. */
  detectTimeoutMs?: number;
  /** Reconnect silently when the site is already authorised. Default true. */
  autoConnect?: boolean;
  /** Shown to the wallet on the Octra approval screen. */
  appName?: string;
}

interface State {
  status: QiubitStatus;
  connection: QiubitConnection | null;
  error: QiubitError | null;
}

const idle = (error: QiubitError | null = null): State => ({
  status: error?.code === "NOT_INSTALLED" ? "not-installed" : "disconnected",
  connection: null,
  error,
});
const connected = (connection: QiubitConnection): State => ({
  status: "connected",
  connection,
  error: null,
});

/**
 * The chain the person picked last. One approval can cover EVM and Octra, so
 * without this a reload, or a second button, could settle on the other one.
 */
const CHOICE_KEY = "qiubit:chain";
function readChoice(): string | null {
  try {
    return localStorage.getItem(CHOICE_KEY);
  } catch {
    return null; // Storage is blocked: fall back to the order of `chain`.
  }
}
function saveChoice(chain: QiubitChain): void {
  try {
    localStorage.setItem(CHOICE_KEY, chain);
  } catch {
    /* Storage is blocked. */
  }
}

/** Every hook on the page, so they all follow a connect made in one. */
const followers = new Set<(connection: QiubitConnection) => void>();

export function useQiubit(options: UseQiubitOptions = {}): UseQiubitResult {
  const {
    chain = "evm",
    detectTimeoutMs: timeoutMs,
    autoConnect = true,
    appName,
  } = options;
  // A string, so an inline array does not restart the effect on every render.
  const chainList = [chain].flat().join();

  const [state, setState] = useState<State>({
    status: "checking",
    connection: null,
    error: null,
  });
  const isAlive = useRef(true);
  // Wallet events that arrive during an approval belong to that approval.
  const isConnecting = useRef(false);

  useEffect(() => {
    isAlive.current = true;
    let isCurrent = true;
    const chains = chainList.split(",") as QiubitChain[];
    const update = (next: (previous: State) => State) => {
      if (isCurrent && !isConnecting.current) setState(next);
    };

    const stops = chains.map((c) =>
      watchQiubit(
        c,
        (connection) =>
          update((previous) => {
            const held = previous.connection?.chain;
            if (held && held !== c) return previous;
            const choice = readChoice();
            if (!held && choice !== c && chains.some((x) => x === choice)) {
              return previous;
            }
            if (connection) return connected(connection);
            return held ? idle() : previous;
          }),
        { timeoutMs },
      ),
    );

    const follow = (connection: QiubitConnection) => {
      if (chains.includes(connection.chain)) update(() => connected(connection));
    };
    followers.add(follow);

    void (async () => {
      if (!(await detectQiubit({ timeoutMs }))) {
        return update((previous) => ({ ...previous, status: "not-installed" }));
      }
      const choice = readChoice();
      const order = [
        ...chains.filter((c) => c === choice),
        ...chains.filter((c) => c !== choice),
      ];
      for (const c of autoConnect ? order : []) {
        // A failed read is not a failed connection: the button still works.
        const connection = await restoreQiubit(c).catch(() => null);
        if (connection) return update(() => connected(connection));
      }
      update((previous) =>
        previous.status === "connected" ? previous : idle(),
      );
    })();

    return () => {
      isCurrent = false;
      isAlive.current = false;
      followers.delete(follow);
      stops.forEach((stop) => stop());
    };
  }, [chainList, timeoutMs, autoConnect]);

  const connect = useCallback(
    async (requested?: QiubitChain) => {
      const target = requested ?? (chainList.split(",")[0] as QiubitChain);
      isConnecting.current = true;
      saveChoice(target);
      setState({ status: "connecting", connection: null, error: null });
      try {
        const connection = await connectQiubit(target, { appName, timeoutMs });
        if (isAlive.current) setState(connected(connection));
        followers.forEach((follow) => follow(connection));
      } catch (err) {
        if (isAlive.current) setState(idle(normaliseProviderError(err)));
      } finally {
        isConnecting.current = false;
      }
    },
    [chainList, appName, timeoutMs],
  );

  const connectedChain = state.connection?.chain;
  const disconnect = useCallback(async () => {
    if (!connectedChain) return;
    try {
      await disconnectQiubit(connectedChain);
      if (isAlive.current) setState(idle());
    } catch (err) {
      // Still connected as far as the wallet knows, so keep saying so.
      const error = normaliseProviderError(err);
      if (isAlive.current) setState((previous) => ({ ...previous, error }));
    }
  }, [connectedChain]);

  return {
    status: state.status,
    chain: state.connection?.chain ?? null,
    address: state.connection?.address ?? null,
    chainId: state.connection?.chainId ?? null,
    error: state.error,
    connect,
    disconnect,
  };
}
