"use client";

/**
 * Connect Qiubit — a drop-in button.
 *
 * It takes its colours from the text around it, so it fits light and dark
 * sites as it is. Import "@qiubit/react/styles.css" for the look, override
 * any class or variable, or pass children to draw everything yourself.
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  QIUBIT_INSTALL_URL,
  type QiubitChain,
  type QiubitConnection,
  type QiubitError,
} from "@qiubit/wallet-sdk";
import { QiubitMark } from "./QiubitMark.js";
import {
  useQiubit,
  type UseQiubitOptions,
  type UseQiubitResult,
} from "./useQiubit.js";

const CHAIN_NAMES: Record<QiubitChain, string> = {
  evm: "Ethereum",
  octra: "Octra",
  solana: "Solana",
  sui: "Sui",
};
const COPIED_MS = 1600;

export interface ConnectQiubitProps extends UseQiubitOptions {
  /** Text of the button before connecting. Default "Connect Qiubit". */
  label?: string;
  /** "soft" blends in, "solid" is the main action. Default "soft". */
  variant?: "soft" | "solid";
  className?: string;
  style?: CSSProperties;
  /** Replaces the whole button while keeping the behaviour. */
  children?: (state: UseQiubitResult) => ReactNode;
  onConnected?: (connection: QiubitConnection) => void;
  /** Real failures only. A rejection is a choice, and is not reported. */
  onError?: (error: QiubitError) => void;
}

function shorten(address: string): string {
  return address.length > 13
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : address;
}

/** Light text around the button means a dark site, whatever the OS says. */
function isOnDarkSite(element: Element): boolean {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return false;
  context.fillStyle = getComputedStyle(element).color;
  context.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

export function ConnectQiubit({
  label = "Connect Qiubit",
  variant = "soft",
  className,
  style,
  children,
  onConnected,
  onError,
  ...options
}: ConnectQiubitProps) {
  const state = useQiubit(options);
  const { status, chain, address, chainId, error, connect, disconnect } = state;
  const chains = [options.chain ?? "evm"].flat();

  const [menu, setMenu] = useState<"light" | "dark" | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // The newest callbacks, without making them effect dependencies.
  const callbacks = useRef({ onConnected, onError });
  useEffect(() => {
    callbacks.current = { onConnected, onError };
  });
  useEffect(() => {
    if (chain && address) {
      callbacks.current.onConnected?.({ chain, address, chainId });
    }
  }, [chain, address, chainId]);
  useEffect(() => {
    if (error && !error.isUserRejection) callbacks.current.onError?.(error);
  }, [error]);

  useEffect(() => {
    if (!menu) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [isCopied]);

  if (children) return <>{children(state)}</>;

  const isConnected = status === "connected" && address !== null;
  const hasFailed = error !== null && !error.isUserRejection;
  const hasMenu = isConnected || (status === "disconnected" && chains.length > 1);
  const text = isConnected
    ? shorten(address)
    : status === "connecting"
      ? "Confirm in wallet"
      : status === "not-installed"
        ? "Get Qiubit"
        : hasFailed
          ? "Try again"
          : label;

  const content = (
    <>
      <QiubitMark className="qiubit-mark" />
      {/* A new key replays the entrance each time the words change. */}
      <span key={text} className="qiubit-text">
        {text}
      </span>
      {hasMenu && (
        <svg className="qiubit-chevron" viewBox="0 0 12 12" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" />
        </svg>
      )}
    </>
  );

  const openMenu = () => {
    if (menu) return setMenu(null);
    const box = root.current!;
    // Open towards the middle of the page.
    const { left, right } = box.getBoundingClientRect();
    const isOnRight = left + right > document.documentElement.clientWidth;
    box.dataset.align = isOnRight ? "end" : "start";
    setMenu(isOnDarkSite(box) ? "dark" : "light");
  };
  const pick = (action: () => unknown) => () => {
    setMenu(null);
    trigger.current?.focus();
    void action();
  };
  const copy = () =>
    navigator.clipboard.writeText(address!).then(
      () => setIsCopied(true),
      () => {},
    );

  return (
    <div
      ref={root}
      className={["qiubit", className].filter(Boolean).join(" ")}
      style={style}
      data-status={status}
      data-variant={variant}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) setMenu(null);
      }}
    >
      {status === "not-installed" ? (
        <a
          className="qiubit-button"
          href={QIUBIT_INSTALL_URL}
          target="_blank"
          rel="noreferrer noopener"
        >
          {content}
        </a>
      ) : (
        <button
          ref={trigger}
          type="button"
          className="qiubit-button"
          disabled={status === "checking" || status === "connecting"}
          aria-expanded={hasMenu ? menu !== null : undefined}
          aria-controls={hasMenu && menu ? menuId : undefined}
          title={hasFailed ? error.message : undefined}
          onClick={hasMenu ? openMenu : () => void connect()}
        >
          {content}
        </button>
      )}

      {hasMenu && menu && (
        <div id={menuId} className="qiubit-menu" data-theme={menu}>
          {isConnected ? (
            <>
              <p className="qiubit-account">
                <span>{CHAIN_NAMES[chain!]}</span>
                <code>{address}</code>
              </p>
              <button type="button" className="qiubit-item" onClick={copy}>
                <span aria-live="polite">
                  {isCopied ? "Copied" : "Copy address"}
                </span>
                <svg className="qiubit-icon" viewBox="0 0 16 16" aria-hidden="true">
                  {isCopied ? (
                    <path className="qiubit-check" pathLength="1" d="m3.5 8.5 3 3 6-7" />
                  ) : (
                    <path d="M5.5 5.5v-2a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2m-7-5h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z" />
                  )}
                </svg>
              </button>
              <button
                type="button"
                className="qiubit-item"
                onClick={pick(disconnect)}
              >
                Disconnect
              </button>
            </>
          ) : (
            chains.map((c) => (
              <button
                key={c}
                type="button"
                className="qiubit-item"
                onClick={pick(() => connect(c))}
              >
                {CHAIN_NAMES[c]}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
