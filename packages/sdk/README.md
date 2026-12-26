# @qiubit/wallet-sdk

Detect and connect to the Qiubit wallet across EVM, Octra, Solana and Sui.

```bash
pnpm add @qiubit/wallet-sdk
```

```ts
import { connectEvm, QiubitError } from "@qiubit/wallet-sdk";

try {
  const { address, chainId } = await connectEvm();
} catch (err) {
  if (err instanceof QiubitError && err.isUserRejection) return; // a choice
  throw err;
}
```

## Why not just read `window.ethereum`

Two reasons, and both produce the same bug — telling someone to install a
wallet they already have.

**Timing.** The extension injects at `document_start`, but a bundle can still
run first. `detectQiubit()` listens for the EIP-6963 announcement *and* polls
the window until a timeout, so it works in either order.

**Neighbours.** Another extension may own `window.ethereum` — MetaMask has
shipped it non-writable. Qiubit then remains reachable through EIP-6963, the
`window.ethereum.providers` array, and its own `window.octra` key. The SDK
checks all three.

## Errors

Everything throws `QiubitError` with a `code` you can branch on. A rejected
approval and an absent wallet need opposite handling, so they are never
collapsed into one `null`.

| Code | Meaning |
|---|---|
| `NOT_INSTALLED` | no wallet on the page |
| `USER_REJECTED` | rejected in the wallet — not a fault |
| `UNAUTHORIZED` | not authorised, or locked |
| `CHAIN_NOT_ADDED` | chain unknown to the wallet (EIP-4902) |
| `UNSUPPORTED_METHOD` | the wallet does not expose that call |
| `REQUEST_FAILED` | a real failure |

## The same four steps on every chain

```ts
import {
  connectQiubit,
  restoreQiubit,
  watchQiubit,
  disconnectQiubit,
} from "@qiubit/wallet-sdk";

const chain = "octra"; // or "evm", "solana", "sui"

await restoreQiubit(chain); // on load: the connection, or null. Never prompts.
await connectQiubit(chain); // { chain, address, chainId }
const stop = watchQiubit(chain, (connection) => {
  // Account switched, wallet locked (null) or site disconnected (null).
});
await disconnectQiubit(chain); // removes the permission in the wallet
```

EVM and Octra share one permission, so disconnecting one ends both.

## Octra

```ts
import {
  getOctraBalance,
  octraSignMessage,
  octraSendTransaction,
  octraCallContract,
  octraViewContract,
} from "@qiubit/wallet-sdk";

const { formatted, isStale } = await getOctraBalance();
const { signature, publicKey, payload } = await octraSignMessage("gm");
const hash = await octraSendTransaction({ to: "oct…", amount: "1.5" }); // OCT
const value = await octraViewContract("oct…", "get_owner", [1]);
const call = await octraCallContract("oct…", "mint", [1], "1000000"); // 1 OCT
```

Two units, because the wallet has two: a transfer is in OCT, a contract call is
in micro-units. `isStale` is true when the network did not answer, so the
figure may be old, or zero for an account that is not empty.

## Solana and Sui

```ts
import { connectSolana, solanaSignMessage } from "@qiubit/wallet-sdk";

const connection = await connectSolana();
const { signature } = await solanaSignMessage(
  connection,
  new TextEncoder().encode("gm"),
);
```

`solanaSignAndSendTransaction` and `suiSignAndExecuteTransaction` take the
transaction your Solana or Sui library built. For any other Wallet Standard
feature, use `callFeature(connection.wallet, …)`.

## API

- All chains: `connectQiubit` `restoreQiubit` `watchQiubit` `disconnectQiubit`
- Detection: `detectQiubit` `isQiubitInstalled` `requireQiubit`
- EVM: `connectEvm` `getEvmAccounts` `switchChain` `signMessage`
  `signTypedData` `sendTransaction`
- Octra: `connectOctra` `getOctraBalance` `octraSignMessage`
  `octraSendTransaction` `octraCallContract` `octraViewContract`
- Solana and Sui: `connectSolana` `connectSui` `solanaSignMessage`
  `solanaSignAndSendTransaction` `suiSignPersonalMessage`
  `suiSignAndExecuteTransaction` `callFeature`

## From 0.1.0

`connectSolana`, `solanaSignMessage`, `suiSignPersonalMessage` and
`callFeature` did not work in 0.1.0; they do now. A connection carries
`wallet` instead of `provider`, and `getInjectedSolanaProvider` and
`getInjectedSuiProvider` became `getStandardWallet(chain)`.

Full documentation: https://qiubitwallet.com/developers
