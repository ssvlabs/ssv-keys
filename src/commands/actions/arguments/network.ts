import { SSVKeysException, createShares } from "@ssv-labs/ssv-sdk/keys";

/**
 * Network names the SDK creates keyshares for. The SDK maps each name to its
 * chain ID and SSV contract; this tool holds only the names, and the type
 * check below keeps them in step with what the SDK accepts.
 */
export type KeySharesNetwork = Parameters<typeof createShares>[0]["network"];

export const SUPPORTED_NETWORKS: readonly KeySharesNetwork[] = Object.freeze([
  "hoodi",
  "hoodi-stage",
] as const);

const NAMES = "hoodi or hoodi-stage";

export const NETWORK_BINDING =
  "The keyshares file is valid only for the selected network, owner address and owner nonce.";

// Fixed messages: a refusal never repeats the value that was given.
export const NETWORK_REFUSAL = `Unsupported network. Use --network=hoodi or --network=hoodi-stage (the value is case-sensitive). ${NETWORK_BINDING}`;
export const NETWORK_MAINNET_REFUSAL = `This version of ssv-keys does not support mainnet. Use ssv-keys v2.0.0 for mainnet. Supported networks: ${NAMES}.`;
export const NETWORK_MISSING_VALUE = `The network has no value. Use --network=hoodi or --network=hoodi-stage, with "=" between the flag and the value.`;
export const NETWORK_REPEATED = `The network was given more than once. Give exactly one --network=hoodi or --network=hoodi-stage.`;
export const NETWORK_ABBREVIATED = `The network flag must be written in full. Use --network=hoodi or --network=hoodi-stage (or -nw=hoodi or -nw=hoodi-stage).`;

export class NetworkSelectionError extends SSVKeysException {}

/**
 * The one rule for a network value at the command line boundary: the value as
 * given must be exactly one of the supported names. Nothing is trimmed,
 * lower-cased or defaulted before this check.
 */
export const parseNetwork = (raw: unknown): KeySharesNetwork => {
  if (
    typeof raw === "string" &&
    (SUPPORTED_NETWORKS as readonly string[]).includes(raw)
  ) {
    return raw as KeySharesNetwork;
  }
  if (raw === undefined || raw === "") {
    throw new NetworkSelectionError(NETWORK_MISSING_VALUE);
  }
  // Only the choice of message looks past the exact value.
  if (typeof raw === "string" && raw.trim().toLowerCase() === "mainnet") {
    throw new NetworkSelectionError(NETWORK_MAINNET_REFUSAL);
  }
  throw new NetworkSelectionError(NETWORK_REFUSAL);
};

/**
 * The parsed command line keeps every occurrence of the flag; exactly one is
 * accepted.
 */
export const parseNetworkSelection = (values: unknown): KeySharesNetwork => {
  if (values === undefined || (Array.isArray(values) && values.length === 0)) {
    throw new NetworkSelectionError(NETWORK_MISSING_VALUE);
  }
  if (!Array.isArray(values)) {
    throw new NetworkSelectionError(NETWORK_REFUSAL);
  }
  if (values.length > 1) {
    throw new NetworkSelectionError(NETWORK_REPEATED);
  }
  return parseNetwork(values[0]);
};

const validate = (value: unknown): true | string => {
  try {
    parseNetwork(value);
    return true;
  } catch (error: any) {
    return error.message;
  }
};

/**
 * Network argument: required in every mode, no default. In the interactive
 * prompt the opening entry cannot be submitted, so a network is chosen only
 * by moving to it.
 */
export default {
  arg1: "-nw",
  arg2: "--network",
  // Only the exact spellings select a network; a shortened flag that the
  // command line parser would complete to --network is refused with this.
  abbreviationRefusal: NETWORK_ABBREVIATED,
  options: {
    type: String,
    required: true,
    action: "append",
    help: `The network to create the keyshares file for: ${NAMES}. ${NETWORK_BINDING} This version does not support mainnet; use ssv-keys v2.0.0 for mainnet`,
  },
  interactive: {
    required: true,
    /**
     * Checks the values of a pre-filled run exactly as they were written
     * (undefined when the flag has no "=value"), before any prompt.
     */
    validatePrefill: (rawValues: Array<string | undefined>): void => {
      if (rawValues.length > 1) {
        throw new NetworkSelectionError(NETWORK_REPEATED);
      }
      parseNetwork(rawValues[0]);
    },
    options: {
      type: "select",
      message: `Select the network: ${NAMES}. ${NETWORK_BINDING}`,
      hint: "- Use the arrow keys to choose, then Return",
      warn: `- Choose ${NAMES} with the arrow keys`,
      choices: [
        { title: "(choose a network)", value: "", disabled: true },
        { title: "hoodi", value: "hoodi" },
        { title: "hoodi-stage", value: "hoodi-stage" },
      ],
      validate,
    },
  },
};
