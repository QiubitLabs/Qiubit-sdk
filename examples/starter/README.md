# Qiubit starter

The smallest app that connects to Qiubit. Copy the folder, rename it, build.

```bash
pnpm install
pnpm dev
```

`src/App.tsx` is the entire integration. Everything else is Vite boilerplate.

## What you get for free

`useQiubit()` distinguishes four states that a hand-rolled
`window.ethereum` check cannot:

| Status | What it means | What to render |
|---|---|---|
| `checking` | the extension may still be injecting | a placeholder, never an install prompt |
| `not-installed` | it really is not there | a link to qiubitwallet.com/downloads |
| `disconnected` | present, not authorised | the connect button |
| `connected` | authorised | the address |

The `checking` state matters more than it looks. Reading `window.ethereum`
once on mount is the most common reason a dApp tells someone to install a
wallet they already have.
