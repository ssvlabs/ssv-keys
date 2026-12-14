import {
  operatorPublicKeyValidator,
  canReadOperatorKey,
  OperatorKeyRegistry,
} from '../validators';

// Keys are compared after decoding, so one key in two encodings is one key.
const usedOperatorKeys = new OperatorKeyRegistry();

export default {
  arg1: '-oks',
  arg2: '--operator-keys',
  options: {
    type: String,
    required: true,
    help: 'Comma-separated list of operator keys (same sequence as operator ids). The amount must be 3f+1 compatible'
  },
  interactive: {
    options: {
      type: 'text',
      message: 'Enter operator public key for {{index}} operator',
      validate: (value: string) => {
        if (usedOperatorKeys.has(String(value))) {
          return 'This operator already used';
        }
        try {
          operatorPublicKeyValidator(value);
          // A key that cannot be compared with the others is not taken.
          if (!canReadOperatorKey(String(value))) {
            return 'Invalid operator key format, make sure the operator exists in the network.';
          }
          usedOperatorKeys.add(value);
          return true;
        } catch (e: any) {
          return e.message;
        }
      }
    }
  }
};
