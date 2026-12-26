import { beforeEach, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  connectQiubit: vi.fn(),
  restoreQiubit: vi.fn(),
  disconnectQiubit: vi.fn(async () => {}),
  watchQiubit: vi.fn(),
  getInjectedOctraProvider: vi.fn(),
}));
vi.mock("@qiubit/wallet-sdk", () => sdk);
import { octraAdapter } from "../octra.js";

const at = (address: string) => ({ chain: "octra", address, chainId: null });
let emit: (connection: unknown) => void;
const stop = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  sdk.connectQiubit.mockResolvedValue(at("oct1"));
  sdk.watchQiubit.mockImplementation((_chain, onChange) => ((emit = onChange), stop));
});

it("reports connect, account switch and a disconnect made in the wallet", async () => {
  const adapter = octraAdapter({ appName: "Test" });
  const seen: string[] = [];
  adapter.on("connect", (a) => seen.push(`connect ${a}`));
  adapter.on("accountChanged", (a) => seen.push(`switch ${a}`));
  adapter.on("disconnect", () => seen.push("disconnect"));

  await adapter.connect();
  emit(at("oct1"));
  emit(at("oct2"));
  expect(adapter.address).toBe("oct2");
  emit(null);

  expect(seen).toEqual(["connect oct1", "switch oct2", "disconnect"]);
  expect(adapter.connected).toBe(false);
  expect(sdk.watchQiubit).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});

it("reconnect stays quiet when the site has no approval", async () => {
  sdk.restoreQiubit.mockResolvedValue(null);
  expect(await octraAdapter().reconnect()).toBeNull();
  expect(sdk.connectQiubit).not.toHaveBeenCalled();
});

it("disconnect removes the permission in the wallet", async () => {
  const adapter = octraAdapter();
  await adapter.connect();
  await adapter.disconnect();
  expect(sdk.disconnectQiubit).toHaveBeenCalledWith("octra");
  expect(adapter.connected).toBe(false);
});
