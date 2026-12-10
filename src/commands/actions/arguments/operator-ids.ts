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
      type: "number",
      message: "Enter operator ID for {{index}} operator",
      validate: (operatorId: number): boolean | string => {
        if (uniqueOperatorIds[operatorId]) {
          return "This operator ID is already used";
        }
        const returnValue = !(Number.isInteger(operatorId) && operatorId > 0)
          ? "Invalid operator ID format"
          : true;
        if (returnValue === true) {
          uniqueOperatorIds[operatorId] = true;
        }
        return returnValue;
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
