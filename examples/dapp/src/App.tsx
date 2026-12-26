/**
 * Every connection path Qiubit offers, on one page, with the failure states
 * visible rather than hidden — those are the states an integration gets wrong.
 */

import { useState } from "react";
import {
  ConnectQiubit,
  useQiubit,
  type UseQiubitResult,
} from "@qiubit/react";
import {
  connectSolana,
  connectSui,
  getOctraBalance,
  octraSignMessage,
  QiubitError,
  signMessage,
  solanaSignMessage,
  suiSignPersonalMessage,
  switchChain,
  type QiubitChain,
} from "@qiubit/wallet-sdk";

const APP_NAME = "Qiubit example dApp";
const CHAINS: QiubitChain[] = ["evm", "octra", "solana", "sui"];
const MESSAGE = "Hello from the Qiubit example dApp";

interface Result {
  label: string;
  value: string;
  tone: "ok" | "warn" | "error";
}
type Action = [label: string, run: (address: string) => Promise<string>];

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (data: Uint8Array) =>
  Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("");

const ACTIONS: Record<QiubitChain, Action[]> = {
  evm: [
    ["Sign a message", (address) => signMessage(MESSAGE, address)],
    [
      "Switch to Base",
      async () => {
        await switchChain(8453, {
          chainId: 8453,
          chainName: "Base",
          rpcUrls: ["https://mainnet.base.org"],
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          blockExplorerUrls: ["https://basescan.org"],
        });
        return "Switched to Base";
      },
    ],
  ],
  octra: [
    ["Sign a message", async () => (await octraSignMessage(MESSAGE)).signature],
    [
      "Read balance",
      async () => {
        const { formatted, isStale } = await getOctraBalance();
        return isStale ? "Octra did not answer, try again" : `${formatted} OCT`;
      },
    ],
  ],
  solana: [
    [
      "Sign a message",
      async () =>
        hex(
          (await solanaSignMessage(await connectSolana(), bytes(MESSAGE)))
            .signature,
        ),
    ],
  ],
  sui: [
    [
      "Sign a message",
      async () =>
        (await suiSignPersonalMessage(await connectSui(), bytes(MESSAGE)))
          .signature,
    ],
  ],
};

export function App() {
  const wallet = useQiubit({ chain: CHAINS, appName: APP_NAME });
  const [log, setLog] = useState<Result[]>([]);

  const record = (label: string, value: string, tone: Result["tone"] = "ok") =>
    setLog((previous) => [{ label, value, tone }, ...previous].slice(0, 8));

  /** The interesting part: telling a rejection apart from a real failure. */
  const run = async ([label, action]: Action) => {
    try {
      record(label, await action(wallet.address!));
    } catch (err) {
      if (err instanceof QiubitError && err.isUserRejection) {
        record(label, "Rejected in the wallet. Nothing went wrong.", "warn");
      } else {
        record(label, err instanceof Error ? err.message : String(err), "error");
      }
    }
  };

  return (
    <main className="page">
      <header className="head">
        <h1>Qiubit example dApp</h1>
        <ConnectQiubit chain={CHAINS} appName={APP_NAME} variant="solid" />
      </header>

      <section>
        <h2>Ask the wallet</h2>
        {wallet.chain ? (
          <div className="row">
            {ACTIONS[wallet.chain].map((action) => (
              <button
                key={action[0]}
                className="btn"
                onClick={() => void run(action)}
              >
                {action[0]}
              </button>
            ))}
          </div>
        ) : (
          <p className="hint">Connect first. The button lists four networks.</p>
        )}
        <ul className="log" aria-live="polite">
          {log.map((entry, i) => (
            <li key={log.length - i} className={entry.tone}>
              <strong>{entry.label}</strong>
              <span>{entry.value}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>One button, any site</h2>
        <div className="themes">
          <Theme name="light" />
          <Theme name="dark" />
          <Theme name="brand" />
        </div>
      </section>

      <section>
        <h2>Your own markup</h2>
        <ConnectQiubit chain={CHAINS} appName={APP_NAME}>
          {(state) => <Custom {...state} />}
        </ConnectQiubit>
      </section>
    </main>
  );
}

function Theme({ name }: { name: string }) {
  return (
    <div className={`theme ${name}`}>
      <ConnectQiubit chain="octra" appName={APP_NAME} />
      <ConnectQiubit chain="octra" appName={APP_NAME} variant="solid" />
    </div>
  );
}

function Custom({ status, address, connect, disconnect }: UseQiubitResult) {
  return (
    <button
      className="btn"
      onClick={() => void (address ? disconnect() : connect("octra"))}
    >
      {address ? `Disconnect ${address.slice(0, 8)}` : `Octra: ${status}`}
    </button>
  );
}
