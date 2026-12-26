import { afterEach, beforeEach, expect, it } from "vitest";
import { connect, createConfig, disconnect, getAccount, http } from "@wagmi/core";
import { mainnet } from "viem/chains";
import { qiubitConnector } from "../wagmi.js";

const ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
let isRevoked = false;

beforeEach(() => {
  isRevoked = false;
  (window as any).ethereum = {
    isQiubitWallet: true,
    on: () => {},
    removeListener: () => {},
    request: async ({ method }: { method: string }) => {
      if (method === "eth_chainId") return "0x1";
      if (method === "wallet_revokePermissions") return void (isRevoked = true);
      if (method === "wallet_requestPermissions") {
        return [{ caveats: [{ type: "restrictReturnedAccounts", value: [ADDRESS] }] }];
      }
      return [ADDRESS];
    },
  };
});
afterEach(() => delete (window as any).ethereum);

it("connects and disconnects through a real wagmi config", async () => {
  const config = createConfig({
    chains: [mainnet],
    connectors: [qiubitConnector()],
    transports: { [mainnet.id]: http("http://localhost") },
  });
  const connector = config.connectors[0]!;
  expect(connector).toMatchObject({ name: "Qiubit", rdns: "io.qiubit.wallet" });

  const { accounts } = await connect(config, { connector });
  expect(accounts).toEqual([ADDRESS]);
  await disconnect(config);
  expect(getAccount(config).status).toBe("disconnected");
  expect(isRevoked).toBe(true);
});
