import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  detectQiubit: vi.fn(),
  connectQiubit: vi.fn(),
  restoreQiubit: vi.fn(),
  disconnectQiubit: vi.fn(),
  watchQiubit: vi.fn(),
}));
vi.mock("@qiubit/wallet-sdk", async (original) => ({
  ...(await original<object>()),
  ...sdk,
}));
import { QiubitError } from "@qiubit/wallet-sdk";
import { ConnectQiubit } from "../index.js";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const ADDRESS = "octBs9fFh7Hms1mTqqqqqqqq";
const at = (chain: string, address = ADDRESS) => ({ chain, address, chainId: null });

let host: HTMLDivElement;
let root: Root;
let watchers: Map<string, (connection: unknown) => void>;

const show = (node: ReactNode) =>
  act(async () => root.render(<StrictMode>{node}</StrictMode>));
const button = (text?: string) =>
  [...host.querySelectorAll<HTMLElement>("button, a")].find(
    (b) => !text || b.textContent === text,
  )!;
const click = (text?: string) => act(async () => button(text).click());

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  watchers = new Map();
  sdk.detectQiubit.mockResolvedValue({});
  sdk.restoreQiubit.mockResolvedValue(null);
  sdk.disconnectQiubit.mockResolvedValue(undefined);
  sdk.connectQiubit.mockImplementation(async (chain) => at(chain));
  sdk.watchQiubit.mockImplementation((chain, onChange) => {
    watchers.set(chain, onChange);
    return () => watchers.delete(chain);
  });
  // jsdom has no canvas; the button then keeps the light menu.
  HTMLCanvasElement.prototype.getContext = (() => null) as any;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  expect(watchers.size).toBe(0);
});

it("offers the download only when the wallet is missing", async () => {
  sdk.detectQiubit.mockResolvedValue(null);
  await show(<ConnectQiubit />);
  expect(button("Get Qiubit").getAttribute("href")).toContain("qiubitwallet.com");
});

it("restores the chain it was asked for, once, without a prompt", async () => {
  sdk.restoreQiubit.mockImplementation(async (chain) => at(chain));
  const onConnected = vi.fn();
  await show(<ConnectQiubit chain="octra" onConnected={onConnected} />);
  expect(sdk.restoreQiubit.mock.calls.every(([c]) => c === "octra")).toBe(true);
  expect(button().textContent).toBe("octBs9…qqqq");
  expect(onConnected).toHaveBeenLastCalledWith(at("octra"));
  expect(sdk.connectQiubit).not.toHaveBeenCalled();
});

it("connects, opens the account menu, and really disconnects", async () => {
  await show(<ConnectQiubit chain="octra" />);
  await click("Connect Qiubit");
  await click();
  expect(host.querySelector("code")!.textContent).toBe(ADDRESS);
  await click("Disconnect");
  expect(sdk.disconnectQiubit).toHaveBeenCalledWith("octra");
  expect(button().textContent).toBe("Connect Qiubit");
});

it("stays connected when the wallet did not take the disconnect", async () => {
  sdk.disconnectQiubit.mockRejectedValue(new Error("timeout"));
  const onError = vi.fn();
  await show(<ConnectQiubit onError={onError} />);
  await click();
  await click();
  await click("Disconnect");
  expect(button().textContent).toBe("octBs9…qqqq");
  expect(onError).toHaveBeenCalledTimes(1);
});

it("lets the person choose between several chains", async () => {
  await show(<ConnectQiubit chain={["evm", "octra", "solana"]} />);
  await click("Connect Qiubit");
  await click("Solana");
  expect(sdk.connectQiubit.mock.calls[0]![0]).toBe("solana");
  // An event from a chain that is not the connected one changes nothing.
  await act(async () => watchers.get("evm")!(at("evm", "0x1")));
  expect(button().textContent).toBe("octBs9…qqqq");
});

it("treats a rejection as a choice and a failure as an error", async () => {
  const onError = vi.fn();
  await show(<ConnectQiubit onError={onError} />);
  sdk.connectQiubit.mockRejectedValue(new QiubitError("USER_REJECTED", "no", 4001));
  await click();
  expect(button().textContent).toBe("Connect Qiubit");
  expect(onError).not.toHaveBeenCalled();
  sdk.connectQiubit.mockRejectedValue(new QiubitError("REQUEST_FAILED", "boom"));
  await click();
  expect(button().textContent).toBe("Try again");
  expect(onError).toHaveBeenCalledTimes(1);
});

it("follows a lock and an account switch in the wallet", async () => {
  await show(<ConnectQiubit chain="octra" />);
  await click();
  await act(async () => watchers.get("octra")!(at("octra", "octOther")));
  expect(button().textContent).toBe("octOther");
  await act(async () => watchers.get("octra")!(null));
  expect(button().textContent).toBe("Connect Qiubit");
});

it("closes the menu with Escape and gives focus back", async () => {
  await show(<ConnectQiubit />);
  await click();
  await click();
  const trigger = button();
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await act(async () =>
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })),
  );
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
});

it("hands everything to children", async () => {
  await show(<ConnectQiubit>{({ status }) => <b>{status}</b>}</ConnectQiubit>);
  expect(host.innerHTML).toBe("<b>disconnected</b>");
});

it("keeps every button on the chain the person picked, reload included", async () => {
  const chain = ["evm", "octra"] as const;
  const labels = () =>
    [...host.querySelectorAll(".qiubit-text")].map((e) => e.textContent);
  await show(
    <>
      <ConnectQiubit chain={chain} />
      <ConnectQiubit chain={chain} />
    </>,
  );
  await click("Connect Qiubit");
  // The wallet approves both addresses, and announces the EVM one first.
  sdk.connectQiubit.mockImplementation(async (c) => {
    watchers.get("evm")!(at("evm", "0xEvm"));
    return at(c);
  });
  await click("Octra");
  expect(labels()).toEqual(["octBs9…qqqq", "octBs9…qqqq"]);

  sdk.restoreQiubit.mockImplementation(async (c) =>
    c === "evm" ? at("evm", "0xEvm") : at("octra"),
  );
  await show(null);
  await show(<ConnectQiubit chain={chain} />);
  expect(labels()).toEqual(["octBs9…qqqq"]);
});
