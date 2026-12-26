/**
 * A dApp branches on these codes to decide whether to show an error at all.
 * Misclassifying a rejection as a failure puts a red dialog in front of
 * someone who simply pressed Cancel.
 */
import { describe, it, expect } from "vitest";
import { normaliseProviderError, QiubitError, EIP1193 } from "../errors.js";

describe("normaliseProviderError", () => {
  it("reads EIP-1193 4001 as a rejection, not a failure", () => {
    const err = normaliseProviderError({ code: EIP1193.USER_REJECTED });
    expect(err.code).toBe("USER_REJECTED");
    expect(err.isUserRejection).toBe(true);
  });

  it("recognises a rejection that arrives with no numeric code", () => {
    // Not every wallet sets 4001; some throw a bare Error.
    const err = normaliseProviderError(new Error("User rejected the request"));
    expect(err.code).toBe("USER_REJECTED");
  });

  it("does not mistake a failed transaction for a rejection", () => {
    const err = normaliseProviderError(new Error("transaction reverted"));
    expect(err.code).toBe("REQUEST_FAILED");
    expect(err.isUserRejection).toBe(false);
  });

  it("maps 4902 to CHAIN_NOT_ADDED so callers can add the chain", () => {
    expect(normaliseProviderError({ code: 4902 }).code).toBe("CHAIN_NOT_ADDED");
  });

  it("maps 4100 to UNAUTHORIZED", () => {
    expect(normaliseProviderError({ code: 4100 }).code).toBe("UNAUTHORIZED");
  });

  it("passes an existing QiubitError through untouched", () => {
    const original = new QiubitError("NOT_INSTALLED", "nope");
    expect(normaliseProviderError(original)).toBe(original);
  });

  it("keeps the original error reachable for debugging", () => {
    const raw = { code: 4001, data: { detail: "why" } };
    expect(normaliseProviderError(raw).cause).toBe(raw);
  });

  it("survives being handed something that is not an error", () => {
    expect(normaliseProviderError(null).code).toBe("REQUEST_FAILED");
    expect(normaliseProviderError(undefined).message).toBeTruthy();
  });
});
