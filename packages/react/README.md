# @qiubit/react

The Connect Qiubit button, and the hook behind it. No dependencies besides
React and the SDK.

![Connecting to Octra, copying the address and disconnecting](https://raw.githubusercontent.com/QiubitLabs/Qiubit-sdk/main/docs/connect.gif)

```bash
npm install @qiubit/react @qiubit/wallet-sdk
```

```tsx
import { ConnectQiubit } from "@qiubit/react";
import "@qiubit/react/styles.css";

<ConnectQiubit chain="octra" appName="My dApp" />
```

`chain` is `"evm"` (default), `"octra"`, `"solana"` or `"sui"`. Pass a list and
the button asks which one:

```tsx
<ConnectQiubit chain={["evm", "octra", "solana", "sui"]} />
```

Once connected, the button shows the address and opens a small menu: the full
address, copy, and disconnect.

## Make it yours

The button takes its text colour from your page, so it fits light and dark
sites without a theme setting. `variant="solid"` turns it into the main action.
The rest is CSS variables, set on the button or on anything around it:

```css
.my-header {
  --qiubit-accent: #ffd34d; /* solid button */
  --qiubit-accent-color: #2b1d00; /* its text */
  --qiubit-radius: 999px;
  --qiubit-height: 44px;
}
```

Also available: `--qiubit-color`, `--qiubit-background`,
`--qiubit-background-hover`, `--qiubit-font`, `--qiubit-menu-background`,
`--qiubit-menu-color`, `--qiubit-z-index`.

Every rule in the stylesheet has zero specificity, so a plain class of your own
(`.qiubit-button`, `.qiubit-menu`, `.qiubit-item`) always wins, whatever order
the files load in. `className` and `style` go on the outer element.

## Your own markup

```tsx
<ConnectQiubit chain="octra">
  {({ address, connect, disconnect }) =>
    address ? (
      <MyButton onClick={disconnect}>{address}</MyButton>
    ) : (
      <MyButton onClick={() => connect()}>Connect</MyButton>
    )
  }
</ConnectQiubit>
```

Or call `useQiubit({ chain: "octra" })` and render nothing from this package.
The logo is exported as `QiubitMark`.

## The states it handles

| `status` | The button shows |
|---|---|
| `checking` | the label, disabled. Never an install prompt |
| `not-installed` | "Get Qiubit", a link to the download page |
| `disconnected` | the label, or "Try again" after a failure |
| `connecting` | "Confirm in wallet" |
| `connected` | the shortened address |

`onConnected(connection)` fires on connect, on a silent reconnect and on an
account switch. `onError(error)` fires for real failures, not for a rejection.

## From 0.1.0

- Import `@qiubit/react/styles.css`.
- `onConnected` receives `{ chain, address, chainId }` instead of the address.
- `disconnect()` removes the site's permission in the wallet, and is async.
- An Octra, Solana or Sui button keeps its own address after a reload.
