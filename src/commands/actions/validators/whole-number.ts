import { SSVKeysException } from "@ssv-labs/ssv-sdk/keys";

// An operator ID written in decimal digits only (leading zeros allowed, as in
// earlier versions: "02847" names 2847), so that a value such as "12abc",
// "1.5", "1e3", "+12" or "0x10" is refused instead of being read as another
// number.
const OPERATOR_ID_TEXT = /^[0-9]+$/;

export const OWNER_NONCE_REFUSAL = `Invalid owner nonce: the owner nonce must be a whole number from 0 to ${Number.MAX_SAFE_INTEGER}`;

/**
 * The owner nonce as written on the command line or in a pre-filled run.
 * Every form JavaScript's Number reads as a whole number from 0 to the
 * largest safe integer is accepted (for example "29", "0029", "+29", "1e3"
 * or "0x10"), as earlier versions accepted. An empty or blank value, and any
 * value that is fractional, negative, not finite or beyond the safe range,
 * is refused.
 */
export const parseOwnerNonce = (raw: unknown): number => {
  const text = typeof raw === "string" ? raw : "";
  const nonce = text.trim() === "" ? NaN : Number(text);
  if (!Number.isSafeInteger(nonce) || nonce < 0) {
    throw new SSVKeysException(OWNER_NONCE_REFUSAL);
  }
  // "-0" reads as zero; it is recorded as 0.
  return nonce === 0 ? 0 : nonce;
};

/**
 * One operator ID as written, at its zero-based position in the list. The
 * written text is checked before it is converted, so it is never truncated
 * or rounded into another ID.
 */
export const parseOperatorId = (raw: unknown, position: number): number => {
  const token = typeof raw === "string" ? raw.trim() : "";
  const id = Number(token);
  if (!OPERATOR_ID_TEXT.test(token) || id < 1 || !Number.isSafeInteger(id)) {
    throw new SSVKeysException(
      `Invalid operator ID at position ${position}: operator IDs must be positive whole numbers`
    );
  }
  return id;
};

/**
 * A comma-separated list of operator IDs as written: every ID is checked as
 * above, and each ID can be used once.
 */
export const parseOperatorIdList = (raw: string): number[] => {
  const seen = new Set<number>();
  return raw.split(",").map((token, position) => {
    const id = parseOperatorId(token, position);
    if (seen.has(id)) {
      throw new SSVKeysException(
        `Duplicate operator ID at position ${position}: each operator ID can be used once`
      );
    }
    seen.add(id);
    return id;
  });
};
