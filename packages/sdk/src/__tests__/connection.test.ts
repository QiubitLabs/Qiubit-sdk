/**
 * A stand-in for the wallet's page side, with the same shapes the extension
 * injects: window.solana.connect() answers with a publicKey and carries no
 * accounts or features, which is what the 0.1.0 SDK got wrong.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  connectOctra,
  connectQiubit,
  connectSolana,
  disconnectQiubit,
  getOctraBalance,
  octraCallContract,
  octraSendTransaction,
  octraSignMessage,
  QIUBIT_RDNS,
  restoreQiubit,
  solanaSignMessage,
  suiSignPersonalMessage,
  connectSui,
  switchChain,
  watchQiubit,
} from "../index.js";

const EVM = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const OCT = "octBs9fFh7Hms1mT";
const tick = () => new Promise((r) => setTimeout(r, 0));

let isApproved = false;
let calls: { method: string; params?: unknown }[] = [];
let listeners: Record<string, Set<(...a: any[]) => void>> = {};
let cleanups: (() => void)[] = [];
let replies: Record<string, (params: any) => unknown> = {};

const emit = (event: string, data: unknown) =>
  [...(listeners[event] ?? [])].forEach((fn) => fn(data));
const unauthorised = () => Object.assign(new Error("Not connected"), { code: 4100 });

const evm = {
  isQiubitWallet: true,
  on: (e: string, fn: any) => void (listeners[e] ??= new Set()).add(fn),
  removeListener: (e: string, fn: any) => void listeners[e]?.delete(fn),
  request: async ({ method, params }: { method: string; params?: any }) => {
    calls.push({ method, params });
    if (replies[method]) return replies[method]!(params);
    if (method === "eth_requestAccounts") return (isApproved = true), [EVM];
    if (method === "eth_accounts") return isApproved ? [EVM] : [];
    if (method === "eth_chainId") return "0x2105";
    if (method === "octra_disconnect") return void (isApproved = false);
    if (method === "octra_getBalance") {
      if (!isApproved) throw unauthorised();
      return { address: OCT, balance: "1500000", formatted: "1.500000", nonce: 3, _source: "network" };
    }
    throw Object.assign(new Error(`no ${method}`), { code: 4200 });
  },
};
const octra = Object.assign(Object.create(evm), {
  connect: async () => {
    isApproved = true;
    return { accounts: [OCT], selectedAddress: OCT, octraAddress: OCT, evmAddress: EVM };
  },
});

function standardWallet(chain: string, address: string, features: object) {
  const change = new Set<(e: any) => void>();
  let accounts: any[] = [];
  const wallet = {
    name: "Qiubit",
    icon: "",
    chains: [`${chain}:mainnet`],
    get accounts() {
      return accounts;
    },
    features: {
      "standard:connect": {
        connect: async ({ silent }: any = {}) => {
          if (!silent) accounts = [{ address }];
          return { accounts };
        },
      },
      "standard:disconnect": {
        disconnect: async () => {
          accounts = [];
          change.forEach((fn) => fn({ accounts }));
        },
      },
      "standard:events": {
        on: (_: string, fn: any) => (change.add(fn), () => change.delete(fn)),
      },
      ...features,
    },
  };
  return wallet;
}

beforeEach(() => {
  isApproved = false;
  calls = [];
  listeners = {};
  replies = {};
  const announce = () =>
    window.dispatchEvent(
      new CustomEvent("eip6963:announceProvider", {
        detail: { info: { rdns: QIUBIT_RDNS }, provider: evm },
      }) as any,
    );
  const wallets = [
    standardWallet("solana", "So1anaAddress", {
      "solana:signMessage": {
        signMessage: async (...inputs: any[]) =>
          inputs.map(({ message }) => ({ signedMessage: message, signature: new Uint8Array([7]) })),
      },
    }),
    standardWallet("sui", "0xsui", {
      "sui:signPersonalMessage": {
        signPersonalMessage: async () => ({ bytes: "Z20=", signature: "sig" }),
      },
    }),
  ];
  // Phantom, on the names it shares with everyone.
  const phantom = { name: "Phantom", chains: ["solana:mainnet"], features: {}, accounts: [] };
  const onReady = (e: any) => [phantom, ...wallets].forEach((w) => e.detail.register(w));
  window.addEventListener("eip6963:requestProvider", announce);
  window.addEventListener("wallet-standard:app-ready", onReady);
  cleanups = [
    () => window.removeEventListener("eip6963:requestProvider", announce),
    () => window.removeEventListener("wallet-standard:app-ready", onReady),
  ];
  (window as any).octra = octra;
  (window as any).solana = { isPhantom: true, connect: vi.fn() };
});

afterEach(() => {
  cleanups.forEach((fn) => fn());
  delete (window as any).octra;
  delete (window as any).solana;
});

describe("connectQiubit and restoreQiubit", () => {
  it.each([
    ["evm", EVM, 8453],
    ["octra", OCT, null],
    ["solana", "So1anaAddress", null],
    ["sui", "0xsui", null],
  ] as const)("%s: null before approval, the chain's own address after", async (chain, address, chainId) => {
    expect(await restoreQiubit(chain)).toBeNull();
    const connection = { chain, address, chainId };
    expect(await connectQiubit(chain)).toEqual(connection);
    expect(await restoreQiubit(chain)).toEqual(connection);
  });

  it("never touches another wallet on window.solana", async () => {
    await connectSolana();
    expect((window as any).solana.connect).not.toHaveBeenCalled();
  });

  it("refuses an Octra provider that is not ours", async () => {
    (window as any).octra = { connect: vi.fn() };
    await expect(connectOctra()).rejects.toMatchObject({ code: "NOT_INSTALLED" });
  });
});

describe("disconnectQiubit", () => {
  it.each(["evm", "octra", "solana", "sui"] as const)("%s: nothing left to restore", async (chain) => {
    await connectQiubit(chain);
    await disconnectQiubit(chain);
    expect(await restoreQiubit(chain)).toBeNull();
  });
});

describe("watchQiubit", () => {
  it("gives Octra its own address when the EVM account event fires", async () => {
    await connectQiubit("octra");
    const onChange = vi.fn();
    watchQiubit("octra", onChange);
    await tick();
    emit("accountsChanged", [EVM]);
    await tick();
    expect(onChange).toHaveBeenLastCalledWith({ chain: "octra", address: OCT, chainId: null });
  });

  it("reports a lock at once, and stops when told to", async () => {
    await connectQiubit("evm");
    const onChange = vi.fn();
    const stop = watchQiubit("evm", onChange);
    await tick();
    emit("accountsChanged", []);
    expect(onChange).toHaveBeenLastCalledWith(null);
    stop();
    emit("accountsChanged", [EVM]);
    await tick();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect([...listeners.accountsChanged!, ...listeners.chainChanged!]).toEqual([]);
  });

  it("follows a Solana disconnect", async () => {
    await connectQiubit("solana");
    const onChange = vi.fn();
    watchQiubit("solana", onChange);
    await tick();
    await disconnectQiubit("solana");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe("Octra calls", () => {
  beforeEach(() => connectQiubit("octra"));

  it("marks a balance the wallet could not refresh", async () => {
    expect((await getOctraBalance()).isStale).toBe(false);
    replies.octra_getBalance = () => ({ address: OCT, balance: "0", formatted: "0.000000", nonce: 0, _source: "cache" });
    expect((await getOctraBalance()).isStale).toBe(true);
  });

  it("signs and sends with the Octra address, never the 0x one", async () => {
    replies.octra_signMessage = (p) => ({ signature: "s", publicKey: "k", address: p.address, payload: p });
    replies.octra_sendTransaction = () => "hash";
    expect((await octraSignMessage("gm")).address).toBe(OCT);
    expect(await octraSendTransaction({ to: "octTo", amount: "1.5" })).toBe("hash");
    expect(calls[calls.length - 1]!.params).toEqual({ to: "octTo", amount: "1.5", from: OCT });
  });

  it("returns the hash of a contract call, or fails", async () => {
    replies.octra_callContract = () => ({ success: true, txHash: "h1" });
    expect(await octraCallContract("octC", "mint", [1])).toBe("h1");
    replies.octra_callContract = () => ({ success: false });
    await expect(octraCallContract("octC", "mint")).rejects.toMatchObject({ code: "REQUEST_FAILED" });
  });
});

describe("signing", () => {
  it("unwraps Solana's list and passes Sui's object through", async () => {
    const message = new TextEncoder().encode("gm");
    expect((await solanaSignMessage(await connectSolana(), message)).signature).toEqual(new Uint8Array([7]));
    expect((await suiSignPersonalMessage(await connectSui(), message)).signature).toBe("sig");
  });

  it("names a rejection while adding a chain", async () => {
    replies.wallet_switchEthereumChain = () => {
      throw Object.assign(new Error("unknown"), { code: 4902 });
    };
    replies.wallet_addEthereumChain = () => {
      throw Object.assign(new Error("no"), { code: 4001 });
    };
    const base = { chainId: 8453, chainName: "Base", rpcUrls: [], nativeCurrency: { name: "E", symbol: "E", decimals: 18 } };
    await expect(switchChain(8453, base)).rejects.toMatchObject({ code: "USER_REJECTED" });
  });
});
