import { SSVKeysException } from "@ssv-labs/ssv-sdk/keys";
import { isOperatorsLengthValid } from "../validators";
import { parseOperatorId, parseOperatorIdList } from "../validators/whole-number";

const uniqueOperatorIds: any = {};

export default {
  arg1: "-oids",
  arg2: "--operator-ids",
  options: {
    type: String,
    required: true,
    help: "Comma-separated list of operator IDs. The amount must be 3f+1 compatible",
  },
  interactive: {
    repeat: "Input another operator?",
    repeatWith: ["--operator-keys"],
    // A pre-filled list is checked as written, by the same rule as the
    // command line, before any prompt; each ID is then given to its prompt
    // as the number written.
    validatePrefill: (rawValues: Array<string | undefined>): void => {
      for (const raw of rawValues) {
        if (raw !== undefined) parseOperatorIdList(raw);
      }
    },
    prefillValue: (token: string, position: number): number =>
      parseOperatorId(token, position),
    options: {
      // Typed as text, so the ID reaches the same rule as the command line
      // exactly as typed, never filtered or parsed into another number.
      type: "text",
      message: "Enter operator ID for {{index}} operator",
      validate: (operatorId: unknown): boolean | string => {
        let id: number;
        try {
          id = parseOperatorId(String(operatorId ?? ""), 0);
        } catch {
          return "Invalid operator ID format";
        }
        if (uniqueOperatorIds[id]) {
          return "This operator ID is already used";
        }
        uniqueOperatorIds[id] = true;
        return true;
      },
    },
    validateList: (items: []) => {
      if (!isOperatorsLengthValid(items.length)) {
        throw new SSVKeysException(
          "Invalid operators amount. Enter an 3f+1 compatible amount of operator ids"
        );
      }
    },
  },
};
