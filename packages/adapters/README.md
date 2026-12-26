# @qiubit/adapters

Most stacks need nothing from this package.

Qiubit announces itself under **EIP-6963** (`io.qiubit.wallet`) and registers
as a **Wallet Standard** wallet on both Solana and Sui. Every current library
built on those standards discovers it on its own:

| Stack | What you write |
|---|---|
| wagmi v2 / RainbowKit | nothing — EIP-6963 discovery is on by default |
| viem | nothing — `window.ethereum` is EIP-1193 |
| `@solana/wallet-adapter` | nothing — the Standard Wallet adapter picks it up |
| Sui dApp Kit | nothing — Standard wallets are auto-registered |

Writing a bespoke adapter for those would duplicate a better path and go stale
the moment the standard moves. So this package covers only the two cases the
standards do not:

**A named wagmi connector**, for a fixed "Connect Qiubit" entry instead of a
discovered list. wagmi lists the wallet once either way.

```ts
import { createConfig, http } from "@wagmi/core"; // or "wagmi"
import { mainnet } from "viem/chains";
import { qiubitConnector } from "@qiubit/adapters/wagmi";

const config = createConfig({
  chains: [mainnet],
  connectors: [qiubitConnector()],
  transports: { [mainnet.id]: http() },
});
```

**An Octra adapter**, because Octra has no wallet standard.

```ts
import { octraAdapter } from "@qiubit/adapters";

const octra = octraAdapter({ appName: "My dApp" });

octra.on("accountChanged", (address) => {});
octra.on("disconnect", () => {});

await octra.reconnect(); // on load: null, or the address. Never prompts.
await octra.connect();
await octra.disconnect(); // removes the permission in the wallet
```

## From 0.1.0

`qiubitConnector` moved to `@qiubit/adapters/wagmi`, so apps without wagmi do
not have to install it. `reconnect()` now asks the wallet whether the site is
approved, and `disconnect()` removes that approval.
