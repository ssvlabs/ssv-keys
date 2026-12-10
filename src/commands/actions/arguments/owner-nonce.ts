import { parseOwnerNonce } from "../validators/whole-number";

export default {
  arg1: '-on',
  arg2: '--owner-nonce',
  options: {
    // Kept as written; the action checks it is a nonnegative safe integer.
    type: String,
    required: true,
    help: 'The validator registration nonce of the account (owner address) within the SSV contract (increments after each validator registration), obtained using the ssv-scanner tool'
  },
  interactive: {
    // A pre-filled value is checked as written, by the same rule as the
    // command line, before any prompt.
    validatePrefill: (rawValues: Array<string | undefined>): void => {
      rawValues.forEach((raw) => parseOwnerNonce(raw));
    },
    options: {
      type: 'number',
      message: 'Please provide a valid owner nonce of the account (owner address) obtained using the ssv-scanner tool',
    }
  }
};
