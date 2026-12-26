/**
 * Errors the SDK raises, and the EIP-1193 codes a wallet raises back.
 *
 * Every failure a dApp can hit gets a name it can branch on. Returning null
 * for "not installed" and null for "user said no" would make those two
 * indistinguishable, and they need opposite handling: one shows an install
 * link, the other shows nothing at all.
 */

/** Provider-side codes defined by EIP-1193. */
export const EIP1193 = {
  USER_REJECTED: 4001,
  UNAUTHORIZED: 4100,
  UNSUPPORTED_METHOD: 4200,
  DISCONNECTED: 4900,
  CHAIN_DISCONNECTED: 4901,
  /** EIP-3085/3326: the chain is not known to the wallet. */
  CHAIN_NOT_ADDED: 4902,
} as const;

export type QiubitErrorCode =
  | "NOT_INSTALLED"
  | "USER_REJECTED"
  | "UNAUTHORIZED"
  | "UNSUPPORTED_CHAIN"
  | "UNSUPPORTED_METHOD"
  | "CHAIN_NOT_ADDED"
  | "TIMEOUT"
  | "REQUEST_FAILED";

export class QiubitError extends Error {
  readonly code: QiubitErrorCode;
  /** The original provider error, when there was one. */
  readonly cause?: unknown;

  constructor(code: QiubitErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = "QiubitError";
    this.code = code;
    this.cause = cause;
  }

  /** True when the person clicked Reject. Not an error worth reporting. */
  get isUserRejection(): boolean {
    return this.code === "USER_REJECTED";
  }
}

function numericCode(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === "number" ? code : undefined;
}

/**
 * Map whatever a provider threw onto a QiubitError.
 *
 * Wallets are inconsistent here: some throw 4001, some throw a plain Error
 * whose message merely mentions rejection. Both mean the person declined, and
 * a dApp that treats the second as a crash shows an error dialog for a normal
 * choice.
 */
export function normaliseProviderError(err: unknown): QiubitError {
  if (err instanceof QiubitError) return err;

  const code = numericCode(err);
  const message =
    (typeof err === "object" && err !== null && typeof (err as Error).message === "string"
      ? (err as Error).message
      : String(err)) || "Request failed";

  if (code === EIP1193.USER_REJECTED) {
    return new QiubitError("USER_REJECTED", "Request rejected in the wallet", err);
  }
  if (code === EIP1193.UNAUTHORIZED) {
    return new QiubitError("UNAUTHORIZED", "The wallet has not authorised this site", err);
  }
  if (code === EIP1193.UNSUPPORTED_METHOD) {
    return new QiubitError("UNSUPPORTED_METHOD", message, err);
  }
  if (code === EIP1193.CHAIN_NOT_ADDED) {
    return new QiubitError("CHAIN_NOT_ADDED", "That chain is not in the wallet yet", err);
  }
  if (code === EIP1193.DISCONNECTED || code === EIP1193.CHAIN_DISCONNECTED) {
    return new QiubitError("REQUEST_FAILED", "The wallet is disconnected", err);
  }

  // No numeric code: fall back to the wording. Narrow, so a transaction that
  // genuinely failed is not misread as a rejection.
  if (/\buser (rejected|denied|cancelled|canceled)\b/i.test(message)) {
    return new QiubitError("USER_REJECTED", "Request rejected in the wallet", err);
  }

  return new QiubitError("REQUEST_FAILED", message, err);
}
