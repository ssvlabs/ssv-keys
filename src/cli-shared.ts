import fs from "fs";
import path from "path";
import colors from "colors/safe";
import { SSVKeysException } from "@ssv-labs/ssv-sdk/keys";
import pkg from "../package.json";

import { SSVKeysCommand } from "./commands/SSVKeysCommand";
import { PROMPT_CANCELLED } from "./commands/BaseCommand";
import {
  NETWORK_ABBREVIATED,
  NETWORK_MAINNET_REFUSAL,
  NETWORK_MISSING_VALUE,
  NETWORK_REFUSAL,
  NETWORK_REPEATED,
} from "./commands/actions/arguments/network";
import { OWNER_NONCE_REFUSAL } from "./commands/actions/validators/whole-number";
import {
  KEYSTORE_FOLDER_EMPTY,
  KEYSTORE_PATH_UNREADABLE,
  OUTPUT_FILE_EXISTS,
  OUTPUT_WRITE_FAILED,
  fileWrittenNotice,
  incompleteFileWarning,
  publishedFile,
  removePendingFiles,
  settlePublication,
  takeLeftovers,
  temporaryFileWarning,
} from "./file.helper";

export const NO_FILE_WRITTEN = "No keyshares file was written.";
export const UNEXPECTED_ERROR = "An unexpected error occurred.";
export const INPUT_ENDED = "The input ended before every value was given.";

// Fixed messages of the tool and of the SDK that may be shown as they are.
const FIXED_MESSAGES = new Set<string>([
  NETWORK_REFUSAL,
  NETWORK_MAINNET_REFUSAL,
  NETWORK_MISSING_VALUE,
  NETWORK_REPEATED,
  NETWORK_ABBREVIATED,
  OWNER_NONCE_REFUSAL,
  PROMPT_CANCELLED,
  OUTPUT_WRITE_FAILED,
  OUTPUT_FILE_EXISTS,
  KEYSTORE_PATH_UNREADABLE,
  KEYSTORE_FOLDER_EMPTY,
  "Please provide a path to the validator keystore file or to the folder containing multiple validator keystore files.",
  "Mismatch amount of operator ids and operator keys.",
  "Operator IDs or keys cannot contain empty strings.",
  "Invalid operators amount. Enter an 3f+1 compatible amount of operator ids",
  "Unable to locate valid keystore files. Please verify that the keystore files are valid and the password is correct.",
  "The length of the operator public key must be at least 98 characters.",
  "Failed to decode the operator public key. Ensure it's correctly base64 encoded.",
  "Operator public key does not start with '-----BEGIN RSA PUBLIC KEY-----'",
  "Operator public key does not end with '-----END RSA PUBLIC KEY-----'",
  "Invalid operator key format, make sure the operator exists in the network.",
  // SDK: keystore, owner and key checks.
  "Key store data should be JSON or string",
  "Invalid keystore file",
  "Unsupported keystore version",
  "Invalid password",
  "Unsupported PBKDF2 params",
  "Unsupported kdf type",
  "Not a V4 wallet",
  "Unsupported parameters to PBKDF2",
  "Unsupported key derivation scheme",
  "Owner address is not a valid Ethereum address",
  "Owner nonce is not positive integer",
  "Failed to BLS deserialize validator public key",
  "Invalid operator count",
]);

// Messages with a number ({n}) or an argument name ({arg}) in them; nothing
// else may vary.
const NUMBER = "[0-9]{1,16}";
const ARGUMENT =
  "--(?:network|keystore|password|operator-ids|operator-keys|output-folder|owner-address|owner-nonce)";
const escapeText = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const template = (text: string): RegExp =>
  new RegExp(
    `^${text
      .split(/(\{n\}|\{arg\})/)
      .map((part) =>
        part === "{n}" ? NUMBER : part === "{arg}" ? ARGUMENT : escapeText(part)
      )
      .join("")}$`
  );
const shareCreation = (step: string, detail: string) =>
  `Share creation failed at the ${step} step: ${detail}`;
const MESSAGE_TEMPLATES: RegExp[] = [
  "Unrecognized argument at position {n}. Give each value as --name=value or -short=value, with a name from --help written exactly as shown.",
  'The argument {arg} has no value. Give it as {arg}=value, with "=" between the name and the value.',
  "The argument {arg} was given more than once with different values. Give it once.",
  "The values of {arg} and {arg} must have the same count, one of each for every operator.",
  "The owner nonce of the last of {n} keystore files would exceed {n}. Use fewer keystore files or check the owner nonce.",
  "Invalid operator ID at position {n}: operator IDs must be positive whole numbers",
  "Duplicate operator ID at position {n}: each operator ID can be used once",
  "Duplicate operator key at position {n}: each operator key can be used once",
  "Invalid operator key at position {n}: the key cannot be read as an RSA public key",
  // SDK
  "Invalid operator ID: {n}",
  "Operator key is missing for operator ID: {n}",
  "The operator ID '{n}' is duplicated in the list",
  "The public key for operator ID {n} is duplicated in the list",
  shareCreation("arguments", "expected one argument object"),
  shareCreation("owner", "owner address is not a valid address"),
  shareCreation("nonce", "owner nonce must be a nonnegative safe integer"),
  shareCreation("operators", "every operator ID must be a positive safe integer"),
  shareCreation("operators", "operators must be an array"),
  shareCreation("operators", "operator count {n} is not one of 4, 7, 10, 13"),
  shareCreation("operators", "an operator is not an object"),
  shareCreation("operators", "operator {n} has no operator key"),
  shareCreation("operators", "operator {n} key is not a valid RSA public key"),
  shareCreation("operators", "operator {n} key holds {n} PEM blocks, want exactly one"),
  shareCreation("operators", "operators {n} and {n} have the same operator key; every operator must have its own key"),
  shareCreation("operators", "operator IDs contain a duplicate"),
  shareCreation("secret key", "the validator secret key must be 0x-prefixed 32-byte hex"),
  shareCreation("split", "the validator secret key could not be split (not a valid BLS secret key)"),
  shareCreation("encryption", "the share for operator {n} could not be encrypted with its key"),
  shareCreation("encryption", "operator {n} ciphertext is {n} bytes, want 256 (a 2048-bit RSA key)"),
  shareCreation("signing", "signing failed"),
].map(template);

/**
 * Whether a message is one of the known fixed messages, so that it can carry
 * no input, path, secret or trace.
 */
const isKnownMessage = (message: string): boolean =>
  FIXED_MESSAGES.has(message) ||
  MESSAGE_TEMPLATES.some((pattern) => pattern.test(message));

/**
 * The message shown for a failure. A message of the tool or the SDK is shown
 * only when it is a known fixed message; anything else (a system error, which
 * can name a path, an exception text that could carry input, or any other
 * value) is replaced by a fixed message.
 */
export const publicErrorMessage = (error: unknown): string =>
  error instanceof SSVKeysException &&
  typeof error.message === "string" &&
  isKnownMessage(error.message)
    ? error.message
    : UNEXPECTED_ERROR;

const warning = (text: string): string =>
  `${colors.yellow("Warning:")} ${colors.bold(text)}`;

const BannerMessage = async () => {
  const banner = `
███████╗███████╗██╗   ██╗    ██╗  ██╗███████╗██╗   ██╗███████╗
██╔════╝██╔════╝██║   ██║    ██║ ██╔╝██╔════╝╚██╗ ██╔╝██╔════╝
███████╗███████╗██║   ██║    █████╔╝ █████╗   ╚████╔╝ ███████╗
╚════██║╚════██║╚██╗ ██╔╝    ██╔═██╗ ██╔══╝    ╚██╔╝  ╚════██║
███████║███████║ ╚████╔╝     ██║  ██╗███████╗   ██║   ███████║
╚══════╝╚══════╝  ╚═══╝      ╚═╝  ╚═╝╚══════╝   ╚═╝   ╚══════╝

🗝️ SSV Keys v${pkg.version}
`;
  return banner;
};

export default async function main(interactive: boolean): Promise<void> {
  // Until a complete keyshares file is in place, every way this process can
  // end is a failure.
  process.exitCode = 1;
  let state: "running" | "succeeded" | "failed" = "running";
  // A file the run created and could not remove is never left silently: each
  // is named by its file name, without its folder.
  const leftoverWarnings = () => {
    const left = takeLeftovers();
    return {
      incomplete: left.incomplete.map((name) => warning(incompleteFileWarning(name))),
      temporary: left.temporary.map((name) => warning(temporaryFileWarning(name))),
    };
  };
  // How the run's file ends up: an incomplete file left under the final name
  // is named; once the complete file has its final name it is reported as
  // written; otherwise no file was written. Then any leftover temporary file.
  const reportFile = () => {
    const left = leftoverWarnings();
    const written = publishedFile();
    const lines = left.incomplete.length
      ? left.incomplete
      : written
        ? [fileWrittenNotice(path.basename(written))]
        : [NO_FILE_WRITTEN];
    for (const line of [...lines, ...left.temporary]) {
      console.error(line);
    }
  };
  const fail = (message: string) => {
    state = "failed";
    process.exitCode = 1;
    console.error(`${colors.red("Error:")} ${colors.bold(message)}`);
    reportFile();
  };

  // A write that has not finished leaves no file behind; one that cannot be
  // removed is named. Written synchronously, as the process is ending.
  process.on("exit", () => {
    removePendingFiles();
    const left = leftoverWarnings();
    for (const line of [...left.incomplete, ...left.temporary]) {
      fs.writeSync(2, `${line}\n`);
    }
  });
  // Nothing is left to wait for, but the run has not finished: a prompt is
  // still waiting for input that has ended.
  process.on("beforeExit", () => {
    if (state === "running") {
      fail(interactive ? INPUT_ENDED : UNEXPECTED_ERROR);
    }
  });
  // An error outside the run's own error handling: a fixed message, no trace.
  const unexpected = () => {
    settlePublication();
    removePendingFiles();
    if (state === "running") {
      fail(UNEXPECTED_ERROR);
    } else {
      console.error(`${colors.red("Error:")} ${colors.bold(UNEXPECTED_ERROR)}`);
    }
    process.exit(1);
  };
  process.on("uncaughtException", unexpected);
  process.on("unhandledRejection", unexpected);
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      settlePublication();
      removePendingFiles();
      if (state === "running" && publishedFile()) {
        // Interrupted after the complete file got its final name: the exit
        // status reports the signal, and the file is reported as written.
        state = "failed";
        reportFile();
      } else if (state === "running") {
        fail(PROMPT_CANCELLED);
      }
      process.exit(signal === "SIGINT" ? 130 : 143);
    });
  }

  const message = await BannerMessage();
  console.log(
    " ----------------------------------------------------------------------"
  );
  console.log(message);
  for (const str of String(pkg.description).match(/.{1,67}/g) || []) {
    console.log(` ${str}`);
  }
  console.log(
    " ----------------------------------------------------------------------\n"
  );

  const command = new SSVKeysCommand(interactive);
  try {
    const outputFile = await command.execute();
    if (outputFile === undefined) {
      // Help was shown because no action was given; there is nothing to write.
      state = "succeeded";
      process.exitCode = 0;
      return;
    }
    if (typeof outputFile !== "string" || outputFile.length === 0) {
      fail(UNEXPECTED_ERROR);
      return;
    }
    // Reached only after the complete file has its final name.
    state = "succeeded";
    process.exitCode = 0;
    console.debug(
      "\nKey distribution successful! Find your key shares file at:"
    );
    console.debug(`${colors.bgYellow(colors.black(outputFile))}`);
    // The complete file is in place; a temporary copy that could not be
    // removed is named so it can be deleted.
    for (const line of leftoverWarnings().temporary) {
      console.error(line);
    }
  } catch (error) {
    fail(publicErrorMessage(error));
  } finally {
    // The run is over; input that is still open (a cancelled prompt leaves
    // it read but not closed) must not keep the process waiting.
    if (interactive) {
      process.stdin.destroy();
    }
  }
}
