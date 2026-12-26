/**
 * Detection is where wallet SDKs usually fail: they read window.ethereum once,
 * find nothing because the extension has not injected yet, and tell the person
 * to install a wallet they already have.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  detectQiubit,
  getInjectedEvmProvider,
  isQiubitInstalled,
  requireQiubit,
} from "../detect.js";
import { QIUBIT_RDNS } from "../types.js";

const qiubit = () => ({
  isQiubitWallet: true,
  request: vi.fn(),
  on: vi.fn(),
  removeListener: vi.fn(),
});
const someoneElse = () => ({
  isMetaMask: true,
  request: vi.fn(),
  on: vi.fn(),
  removeListener: vi.fn(),
});

/**
 * Each test gets a clean window and its own listener scope. Without this a
 * deferred injection from one test lands during the next one and makes a
 * "nothing installed" case pass for the wrong reason.
 */
let scope: AbortController;
const timers: ReturnType<typeof setTimeout>[] = [];
const later = (fn: () => void, ms: number) => {
  timers.push(setTimeout(fn, ms));
};

beforeEach(() => {
  delete (window as any).ethereum;
  delete (window as any).octra;
  scope = new AbortController();
});

afterEach(() => {
  scope.abort();
  timers.splice(0).forEach(clearTimeout);
  delete (window as any).ethereum;
  delete (window as any).octra;
  vi.useRealTimers();
});

describe("getInjectedEvmProvider", () => {
  it("finds the provider on window.ethereum", () => {
    const p = qiubit();
    (window as any).ethereum = p;
    expect(getInjectedEvmProvider()).toBe(p);
  });

  it("ignores a different wallet sitting on window.ethereum", () => {
    (window as any).ethereum = someoneElse();
    expect(getInjectedEvmProvider()).toBeNull();
  });

  it("finds us in the multi-provider list when another wallet won the key", () => {
    const p = qiubit();
    (window as any).ethereum = { ...someoneElse(), providers: [someoneElse(), p] };
    expect(getInjectedEvmProvider()).toBe(p);
  });

  it("falls back to window.octra, which no other extension claims", () => {
    // MetaMask has shipped window.ethereum as non-writable; our own key is
    // the only one guaranteed to be ours.
    const p = qiubit();
    (window as any).ethereum = someoneElse();
    (window as any).octra = p;
    expect(getInjectedEvmProvider()).toBe(p);
  });

  it("returns null when no wallet is present", () => {
    expect(getInjectedEvmProvider()).toBeNull();
  });
});

describe("detectQiubit", () => {
  it("resolves immediately when the provider is already there", async () => {
    const p = qiubit();
    (window as any).ethereum = p;
    await expect(detectQiubit()).resolves.toBe(p);
  });

  it("accepts a provider announced over EIP-6963 after the page asked", async () => {
    const p = qiubit();
    window.addEventListener(
      "eip6963:requestProvider",
      () => {
        window.dispatchEvent(
          new CustomEvent("eip6963:announceProvider", {
            detail: {
              info: { uuid: "u", name: "Qiubit", icon: "", rdns: QIUBIT_RDNS },
              provider: p,
            },
          }),
        );
      },
      { signal: scope.signal },
    );
    await expect(detectQiubit({ timeoutMs: 500 })).resolves.toBe(p);
  });

  it("ignores announcements from other wallets", async () => {
    window.addEventListener(
      "eip6963:requestProvider",
      () => {
        window.dispatchEvent(
          new CustomEvent("eip6963:announceProvider", {
            detail: {
              info: { uuid: "u", name: "MetaMask", icon: "", rdns: "io.metamask" },
              provider: someoneElse(),
            },
          }),
        );
      },
      { signal: scope.signal },
    );
    await expect(detectQiubit({ timeoutMs: 300 })).resolves.toBeNull();
  });

  it("picks up a provider injected after the dApp bundle ran", async () => {
    // The real race: our script runs first, the extension injects later.
    const p = qiubit();
    later(() => {
      (window as any).ethereum = p;
    }, 150);
    await expect(detectQiubit({ timeoutMs: 2000 })).resolves.toBe(p);
  });

  it("gives up after the timeout rather than hanging the page", async () => {
    const started = Date.now();
    await expect(detectQiubit({ timeoutMs: 200 })).resolves.toBeNull();
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it("resolves null, never throws, when nothing is installed", async () => {
    await expect(isQiubitInstalled({ timeoutMs: 100 })).resolves.toBe(false);
  });
});

describe("requireQiubit", () => {
  it("throws NOT_INSTALLED so a caller can show an install link", async () => {
    await expect(requireQiubit({ timeoutMs: 100 })).rejects.toMatchObject({
      code: "NOT_INSTALLED",
    });
  });

  it("returns the provider when it is there", async () => {
    const p = qiubit();
    (window as any).ethereum = p;
    await expect(requireQiubit()).resolves.toBe(p);
  });
});
