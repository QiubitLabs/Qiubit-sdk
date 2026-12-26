# Qiubit SDK

Connect your dApp to the [Qiubit wallet](https://qiubitwallet.com) on Octra,
EVM chains, Solana and Sui.

![Connecting to Octra, copying the address and disconnecting](docs/connect.gif)

```bash
npm install @qiubit/react @qiubit/wallet-sdk
```

```tsx
import { ConnectQiubit } from "@qiubit/react";
import "@qiubit/react/styles.css";

<ConnectQiubit chain={["octra", "evm"]} appName="My dApp" />
```

| Package | Use it for |
|---|---|
| [`@qiubit/wallet-sdk`](packages/sdk) | Detecting, connecting and signing, with any framework |
| [`@qiubit/react`](packages/react) | The connect button, and the hook behind it |
| [`@qiubit/adapters`](packages/adapters) | An Octra adapter and a named wagmi connector |

wagmi, viem, RainbowKit, Solana wallet-adapter and Sui dApp Kit already find
Qiubit without any of these.

## Examples

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dapp-dark.png">
  <img src="docs/dapp-light.png" alt="The example dApp: a network menu, and the connect button on light, dark and branded backgrounds" width="760">
</picture>

- [`examples/starter`](examples/starter): the smallest app that connects.
- [`examples/dapp`](examples/dapp): every network, signing, and the button on
  light, dark and branded backgrounds.

## Working on it

```bash
pnpm install
pnpm build
pnpm test
pnpm dapp # the example dApp, on http://localhost:5173
```

The January 2026 packages (`octra-sdk`, `octra-react`, `octra-core`,
`octra-wallet-provider`) are replaced by these. Their code is in
[commit a664c66](https://github.com/QiubitLabs/Qiubit-sdk/tree/a664c66).

Full documentation: https://qiubitwallet.com/developers

MIT licensed.
