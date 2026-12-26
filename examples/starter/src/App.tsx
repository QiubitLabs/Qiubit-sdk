/**
 * The whole integration. Delete the comments and you have a few lines.
 *
 * useQiubit handles the three states people actually hit — the extension
 * still injecting, the extension absent, and an approval being rejected —
 * so you do not have to write them yourself.
 */

import { ConnectQiubit, useQiubit } from "@qiubit/react";

export function App() {
  const { status, address, error } = useQiubit();

  return (
    <main style={{ fontFamily: "system-ui", padding: 40, maxWidth: 520 }}>
      <h1>Qiubit starter</h1>

      <ConnectQiubit chain="evm" appName="My dApp" />

      <p style={{ color: "#666", fontSize: 14 }}>
        Status: {status}
        {address ? ` · ${address}` : ""}
      </p>

      {/* A rejection is a choice, not a fault: say so, quietly. */}
      {error?.isUserRejection && (
        <p style={{ color: "#7a5200", fontSize: 14 }}>
          You rejected the request. Press the button to try again.
        </p>
      )}
    </main>
  );
}
