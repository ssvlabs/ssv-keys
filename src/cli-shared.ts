import colors from "colors/safe";
import { SSVKeysException } from "@ssv-labs/ssv-sdk/keys";
import pkg from "../package.json";

import { SSVKeysCommand } from "./commands/SSVKeysCommand";
import { PROMPT_CANCELLED } from "./commands/BaseCommand";
import { removePendingFiles } from "./file.helper";

export const NO_FILE_WRITTEN = "No keyshares file was written.";
export const UNEXPECTED_ERROR = "An unexpected error occurred.";
export const INPUT_ENDED = "The input ended before every value was given.";

/**
 * Whether a message can be shown as it is: one line of ordinary length, with no
 * path separator and no long run of key-like characters. The tool's own
 * messages are fixed texts of this form.
 */
const isPresentable = (message: string): boolean =>
  message.length > 0 &&
  message.length <= 400 &&
  !/[\r\n/\\]/.test(message) &&
  !/[A-Za-z0-9+=_-]{40,}/.test(message);

/**
 * The message shown for a failure. Messages of the tool and the SDK are shown
 * when they are presentable; anything else (a system error, which can name a
 * path, or any other value) is replaced by a fixed message.
 */
export const publicErrorMessage = (error: unknown): string =>
  error instanceof SSVKeysException &&
  typeof error.message === "string" &&
  isPresentable(error.message)
    ? error.message
    : UNEXPECTED_ERROR;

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
  const fail = (message: string) => {
    state = "failed";
    process.exitCode = 1;
    console.error(`${colors.red("Error:")} ${colors.bold(message)}`);
    console.error(NO_FILE_WRITTEN);
  };

  // A write that has not finished leaves no temporary file behind.
  process.on("exit", removePendingFiles);
  // Nothing is left to wait for, but the run has not finished: a prompt is
  // still waiting for input that has ended.
  process.on("beforeExit", () => {
    if (state === "running") {
      fail(interactive ? INPUT_ENDED : UNEXPECTED_ERROR);
    }
  });
  // An error outside the run's own error handling: a fixed message, no trace.
  const unexpected = () => {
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
      if (state === "running") {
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
