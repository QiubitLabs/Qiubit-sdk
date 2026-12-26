/**
 * Octra adapter.
 *
 * Octra is the one chain here with no wallet standard behind it, so a dApp
 * has nothing to auto-discover. This gives it the shape the standards would:
 * connect, reconnect, address, events, disconnect.
 */

import {
  connectQiubit,
  disconnectQiubit,
  getInjectedOctraProvider,
  restoreQiubit,
  watchQiubit,
} from "@qiubit/wallet-sdk";

export interface OctraEvents {
  connect: (address: string) => void;
  disconnect: () => void;
  /** The person switched to another account in the wallet. */
  accountChanged: (address: string) => void;
}

export interface OctraAdapterOptions {
  /** Name shown on the wallet's approval screen. */
  appName?: string;
}

export class OctraAdapter {
  readonly name = "Qiubit";
  readonly chain = "octra" as const;

  private current: string | null = null;
  private stopWatching: (() => void) | null = null;
  private listeners: { [E in keyof OctraEvents]: Set<OctraEvents[E]> } = {
    connect: new Set(),
    disconnect: new Set(),
    accountChanged: new Set(),
  };

  constructor(private options: OctraAdapterOptions = {}) {}

  /** Whether the wallet is on the page. Synchronous: no waiting. */
  get installed(): boolean {
    return getInjectedOctraProvider() !== null;
  }

  get connected(): boolean {
    return this.current !== null;
  }

  /** Octra address, or null when not connected. */
  get address(): string | null {
    return this.current;
  }

  /** Ask the person to connect. */
  async connect(): Promise<string> {
    const { address } = await connectQiubit("octra", this.options);
    this.update(address);
    return address;
  }

  /** Pick up an earlier approval without opening the wallet. */
  async reconnect(): Promise<string | null> {
    const connection = await restoreQiubit("octra");
    this.update(connection?.address ?? null);
    return this.current;
  }

  /** Remove this site's permission in the wallet. */
  async disconnect(): Promise<void> {
    await disconnectQiubit("octra");
    this.update(null);
  }

  on<E extends keyof OctraEvents>(
    event: E,
    listener: OctraEvents[E],
  ): () => void {
    this.listeners[event].add(listener);
    return () => this.listeners[event].delete(listener);
  }

  private update(next: string | null): void {
    const previous = this.current;
    this.current = next;
    if (next) {
      this.stopWatching ??= watchQiubit("octra", (connection) =>
        this.update(connection?.address ?? null),
      );
    } else {
      this.stopWatching?.();
      this.stopWatching = null;
    }
    if (next === previous) return;
    if (!next) this.listeners.disconnect.forEach((fn) => fn());
    else if (!previous) this.listeners.connect.forEach((fn) => fn(next));
    else this.listeners.accountChanged.forEach((fn) => fn(next));
  }
}

/** Convenience factory matching the adapter conventions of other stacks. */
export function octraAdapter(options?: OctraAdapterOptions): OctraAdapter {
  return new OctraAdapter(options);
}
