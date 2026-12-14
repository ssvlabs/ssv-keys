import forge from "node-forge";
import {
  OperatorPublicKeyError,
  SSVKeysException,
} from "@ssv-labs/ssv-sdk/keys";

// Taken from the module object, which is the same in the built tool and in
// the tests.
const { util, pki } = forge;

export const operatorPublicKeyValidator = (publicKey: string): boolean => {
  publicKey = publicKey.trim();

  const begin = "-----BEGIN RSA PUBLIC KEY-----";
  const end = "-----END RSA PUBLIC KEY-----";

  let decodedPublicKey = "";
  try {
    if (!publicKey.startsWith(begin)) {
      if (publicKey.length < 98) {
        throw new Error(
          "The length of the operator public key must be at least 98 characters."
        );
      }

      try {
        decodedPublicKey = util.decode64(publicKey).trim();
      } catch {
        throw new Error(
          "Failed to decode the operator public key. Ensure it's correctly base64 encoded."
        );
      }

      if (!decodedPublicKey.startsWith(begin)) {
        throw new Error(`Operator public key does not start with '${begin}'`);
      }
    } else {
      decodedPublicKey = publicKey;
    }

    if (!decodedPublicKey.endsWith(end)) {
      throw new Error(`Operator public key does not end with '${end}'`);
    }

    try {
      pki.publicKeyFromPem(decodedPublicKey);
    } catch {
      throw new Error(
        "Invalid operator key format, make sure the operator exists in the network."
      );
    }
  } catch (error: any) {
    throw new OperatorPublicKeyError(
      {
        rsa: decodedPublicKey,
        base64: publicKey,
      },
      error.message
    );
  }
  return true;
};

/**
 * The RSA modulus of an operator key, or undefined when this tool cannot read
 * the key. The text is decoded as it is when a share is encrypted for it (the
 * PEM text, or its base64 form), so one key written in two ways has one
 * modulus. The reading is done by this tool's own copy of the key reader, not
 * by the one that encrypts; share creation compares the keys again with that
 * one.
 */
const operatorKeyModulus = (operatorKey: string): string | undefined => {
  const text = operatorKey.trim();
  try {
    const pem = text.startsWith("-----BEGIN")
      ? text
      : Buffer.from(text, "base64").toString();
    return pki.publicKeyFromPem(pem).n.toString(16);
  } catch {
    return undefined;
  }
};

/**
 * Whether this tool can read the key. A key it cannot read cannot be compared
 * with the others, so it is never accepted.
 */
export const canReadOperatorKey = (operatorKey: string): boolean =>
  operatorKeyModulus(operatorKey) !== undefined;

const operatorKeyIdentities = (operatorKey: string): string[] => {
  const identities = [`text:${operatorKey.trim()}`];
  const modulus = operatorKeyModulus(operatorKey);
  if (modulus !== undefined) {
    identities.push(`modulus:${modulus}`);
  }
  return identities;
};

/**
 * Remembers the operator keys given so far, so that one key cannot be given
 * for two operators: whoever holds that key could decrypt both shares.
 */
export class OperatorKeyRegistry {
  private readonly seen = new Set<string>();

  has(operatorKey: string): boolean {
    return operatorKeyIdentities(operatorKey).some((identity) =>
      this.seen.has(identity)
    );
  }

  add(operatorKey: string): void {
    for (const identity of operatorKeyIdentities(operatorKey)) {
      this.seen.add(identity);
    }
  }
}

/**
 * Refuses a list in which a key cannot be read, or in which one key is given
 * more than once, in the same or in another encoding. The position is
 * zero-based, as for the IDs.
 */
export const refuseRepeatedOperatorKeys = (operatorKeys: string[]): void => {
  const registry = new OperatorKeyRegistry();
  operatorKeys.forEach((operatorKey, position) => {
    if (!canReadOperatorKey(operatorKey)) {
      throw new SSVKeysException(
        `Invalid operator key at position ${position}: the key cannot be read as an RSA public key`
      );
    }
    if (registry.has(operatorKey)) {
      throw new SSVKeysException(
        `Duplicate operator key at position ${position}: each operator key can be used once`
      );
    }
    registry.add(operatorKey);
  });
};
