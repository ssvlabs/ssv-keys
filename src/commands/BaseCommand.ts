import prompts from "prompts";
import { ArgumentParser, SubParser } from "argparse";
import { SSVKeysException } from "@ssv-labs/ssv-sdk/keys";
import { BaseAction } from "./actions/BaseAction";

const ordinalSuffixOf = (i: number): string => {
  const j = i % 10,
    k = i % 100;
  if (j == 1 && k != 11) {
    return i + "st";
  }
  if (j == 2 && k != 12) {
    return i + "nd";
  }
  if (j == 3 && k != 13) {
    return i + "rd";
  }
  return i + "th";
};

/**
 * Whether the command line parser would complete `token` to `option` without
 * it being written in full: a long option is completed from any shorter
 * prefix before "=", and a single-dash option from a shorter prefix of the
 * whole token.
 */
export const abbreviates = (token: string, option: string): boolean => {
  if (token === option) return false;
  if (option.startsWith("--")) {
    if (!token.startsWith("--")) return false;
    const separator = token.indexOf("=");
    const name = separator === -1 ? token : token.slice(0, separator);
    return name.length > 2 && name !== option && option.startsWith(name);
  }
  return (
    token.length >= 2 &&
    token.startsWith("-") &&
    !token.startsWith("--") &&
    option.startsWith(token)
  );
};

export const ARGUMENTS_REFUSAL =
  "unrecognized or malformed arguments (not repeated here). Give each value as --name=value with a name from --help.";

/**
 * A parser error that would repeat what was typed on the command line, where
 * a network value could be, is replaced by a fixed message.
 */
export const publicParserError = (message: string): string =>
  /^(unrecognized arguments:|ambiguous option:)|: (invalid choice:|ignored explicit argument)/.test(
    message
  )
    ? ARGUMENTS_REFUSAL
    : message;

const isPaired = (argument: any): boolean =>
  !!argument.interactive?.repeat &&
  (argument.interactive?.repeatWith || []).length > 0;

export const pairedCountsRefusal = (names: string[]): string =>
  `The values of ${names.join(" and ")} must have the same count, one of each for every operator.`;

export const PROMPT_CANCELLED = "Cancelled before every value was given.";

/**
 * A prompt was cancelled (Ctrl+C or Escape): the run ends there, with no file.
 */
export class PromptCancelledError extends SSVKeysException {
  constructor() {
    super(PROMPT_CANCELLED);
  }
}

export class BaseCommand extends ArgumentParser {
  /**
   * List of all supported command actions.
   * @protected
   */
  protected actions: any[] = [];

  protected actionParsers: any = {};

  protected subParserOptions = {
    title: "Actions",
    description: "Possible actions",
    help: 'To get more detailed help: "<action> --help". ',
  };

  /**
   * Argparse sub parser to hold all the command actions options.
   * @protected
   */
  protected subParsers: SubParser | undefined;
  protected interactive = false;
  protected useAction: string | undefined;

  /**
   * @param interactive if the command should be interactive instead of classic CLI
   * @param options argparse options
   */
  constructor(interactive = false, options = undefined) {
    super(options);
    this.interactive = interactive;
  }

  /**
   * Add actions sub-parsers.
   */
  addActionsSubParsers(): ArgumentParser {
    this.subParsers = this.add_subparsers(this.subParserOptions);
    for (const action of this.actions) {
      const actionOptions = action.options;
      const actionParser: ArgumentParser = this.subParsers.add_parser(
        actionOptions.action
      );
      for (const argument of actionOptions.arguments) {
        actionParser.add_argument(
          argument.arg1,
          argument.arg2,
          argument.options
        );
      }
      actionParser.set_defaults({
        func: (args: any) => {
          const executable = new action();
          return executable.setArgs(args).execute();
        },
      });
      this.actionParsers[actionOptions.action] = actionParser;
    }
    return this;
  }

  /**
   * Interactively ask user for action
   */
  async askAction(): Promise<string> {
    // Skip asking action
    if (this.useAction) {
      return this.useAction;
    }
    const response = await prompts({
      type: "select",
      name: "action",
      message: `Select action`,
      choices: this.actions.map((action: BaseAction) => {
        return {
          title: action.options.description || "",
          value: action.options.action || "",
        };
      }),
    });
    return response.action;
  }

  /**
   * Pre-fill all values from arguments of executable
   * @param selectedAction
   * @param clearProcessArgs
   */
  prefillFromArguments(
    selectedAction: string,
    clearProcessArgs?: boolean
  ): Record<string, any> {
    const actionArguments = this.getArgumentsForAction(selectedAction);
    // The same parser class, so its errors never repeat a token either.
    const parser = new BaseCommand();
    const [, args] = parser.parse_known_args();
    const parsedArgs: Record<string, any> = {};
    // Every value of each argument, exactly as written after the first "="
    // (undefined when the flag has no "=value").
    const rawPrefills = new Map<any, Array<string | undefined>>();
    let unrecognized = 0;
    for (const [index, arg] of args.entries()) {
      const separator = arg.indexOf("=");
      const flag = separator === -1 ? arg : arg.slice(0, separator);
      // The name must be one of the argument's two spellings exactly.
      const argument = actionArguments.find(
        (candidate: any) => flag === candidate.arg1 || flag === candidate.arg2
      );
      if (!argument) {
        unrecognized = unrecognized || index + 1;
        continue;
      }
      rawPrefills.set(argument, [
        ...(rawPrefills.get(argument) || []),
        separator === -1 ? undefined : arg.slice(separator + 1),
      ]);
    }
    // Refuse a pre-filled value before any prompt, instead of substituting
    // another value or asking for one. Refusals never repeat the value.
    for (const [argument, rawValues] of rawPrefills) {
      argument.interactive?.validatePrefill?.(rawValues);
    }
    if (unrecognized) {
      throw new SSVKeysException(
        `Unrecognized argument at position ${unrecognized}. Give each value as --name=value or -short=value, with a name from --help written exactly as shown.`
      );
    }
    for (const [argument, rawValues] of rawPrefills) {
      if (rawValues.includes(undefined)) {
        throw new SSVKeysException(
          `The argument ${argument.arg2} has no value. Give it as ${argument.arg2}=value, with "=" between the name and the value.`
        );
      }
      if (new Set(rawValues).size > 1) {
        throw new SSVKeysException(
          `The argument ${argument.arg2} was given more than once with different values. Give it once.`
        );
      }
      parsedArgs[this.sanitizeArgument(argument.arg2)] = rawValues[0];
    }
    // Values asked for in pairs (an operator ID with its key) must come in
    // equal numbers when both are pre-filled; none is dropped.
    for (const argument of actionArguments) {
      for (const partnerName of argument.interactive?.repeatWith || []) {
        const own = parsedArgs[this.sanitizeArgument(argument.arg2)];
        const partner = parsedArgs[this.sanitizeArgument(partnerName)];
        if (
          own !== undefined &&
          partner !== undefined &&
          own.split(",").length !== partner.split(",").length
        ) {
          throw new SSVKeysException(
            pairedCountsRefusal([argument.arg2, partnerName])
          );
        }
      }
    }
    parsedArgs["action"] = selectedAction;
    prompts.override(parsedArgs);
    if (clearProcessArgs) {
      process.argv = [process.argv[0], process.argv[1]];
    }
    return parsedArgs;
  }

  isPrefillFromArrayExists(
    dataIndex: number,
    promptOptions: any,
    preFilledValues: Record<string, any>
  ): boolean {
    return !!preFilledValues[promptOptions.name]?.split(",")[dataIndex];
  }
  /**
   * Pre-fill prompts from array data on specific index
   * @param dataIndex
   * @param argument
   * @param promptOptions
   * @param preFilledValues
   */
  prefillFromArrayData(
    dataIndex: number,
    argument: any,
    promptOptions: any,
    preFilledValues: Record<string, any>
  ) {
    let preFilledValue =
      preFilledValues[promptOptions.name].split(",")[dataIndex];
    // A value is converted only by its argument's own rule, which reads the
    // text as written; otherwise it is passed on unchanged.
    if (preFilledValue !== undefined && argument.interactive.prefillValue) {
      preFilledValue = argument.interactive.prefillValue(
        preFilledValue,
        dataIndex
      );
    }
    const override = {
      ...preFilledValues,
      [promptOptions.name]: preFilledValue,
    };
    prompts.override(override);
  }

  async ask(
    promptOptions: any,
    extraOptions: any,
    required?: boolean
  ): Promise<any> {
    let response: Record<string, any> = {};
    response = await prompts(promptOptions, extraOptions);
    for (;;) {
      // A cancelled prompt returns no answer at all; any prompt that is
      // cancelled ends the run.
      if (Object.keys(response).indexOf(promptOptions.name) === -1) {
        throw new PromptCancelledError();
      }
      if (!required || response[promptOptions.name]) {
        return response[promptOptions.name];
      }
      response = await prompts(promptOptions, extraOptions);
    }
  }

  /**
   * Interactively ask user for action to execute, and it's arguments.
   * Populate process.argv with user input.
   */
  async executeInteractive(): Promise<any> {
    // Ask for action
    const selectedAction = await this.askAction();
    if (!selectedAction) {
      throw new PromptCancelledError();
    }
    const preFilledValues = this.prefillFromArguments(selectedAction, true);
    process.argv.push(selectedAction);
    const processedArguments: any = {};
    const actionArguments = this.getArgumentsForAction(selectedAction);
    const multi: any = {};
    for (const argument of actionArguments) {
      if (!argument.interactive) continue;
      const promptOptions = this.getPromptOptions(argument);
      if (processedArguments[promptOptions.name]) {
        continue;
      }
      processedArguments[promptOptions.name] = true;

      const message = promptOptions.message;
      const extraOptions = { onSubmit: promptOptions.onSubmit };
      let isRepeatable = !!argument.interactive?.repeat;
      if (!isRepeatable) {
        multi[promptOptions.name] = multi[promptOptions.name] || [];
        multi[promptOptions.name].push(
          // A required prompt that is aborted ends the run.
          await this.ask(
            promptOptions,
            extraOptions,
            !!argument.interactive?.required
          )
        );
      }
      let repeatCount = 0;
      while (isRepeatable) {
        // Build pre-filled value for parent repeat
        if (preFilledValues[promptOptions.name]) {
          this.prefillFromArrayData(
            repeatCount,
            argument,
            promptOptions,
            preFilledValues
          );
        }
        promptOptions.message = `${message}`.replace(
          "{{index}}",
          `${ordinalSuffixOf(repeatCount + 1)}`
        );
        multi[promptOptions.name] = multi[promptOptions.name] || [];
        multi[promptOptions.name].push(
          await this.ask(promptOptions, extraOptions)
        );
        // Processing "repeatWith".
        // For cases when some parameters are relative to each other and should be
        // asked from user in a relative way.
        let filledAsParent = false;
        for (const extraArgumentName of argument.interactive.repeatWith) {
          const extraArgument = this.findArgumentByName(
            extraArgumentName,
            actionArguments
          );
          if (!extraArgument) {
            continue;
          }
          // Build extra argument options
          const extraArgumentPromptOptions =
            this.getPromptOptions(extraArgument);
          const extraArgumentMessage = extraArgumentPromptOptions.message;
          const extraArgumentOptions = {
            onSubmit: extraArgumentPromptOptions.onSubmit,
          };

          // Build pre-filled value for child repeat
          if (preFilledValues[extraArgumentPromptOptions.name]) {
            this.prefillFromArrayData(
              repeatCount,
              extraArgument,
              extraArgumentPromptOptions,
              preFilledValues
            );
          }
          extraArgumentPromptOptions.message =
            `${extraArgumentMessage}`.replace(
              "{{index}}",
              `${ordinalSuffixOf(repeatCount + 1)}`
            );

          // Prompt extra argumen
          multi[extraArgumentPromptOptions.name] =
            multi[extraArgumentPromptOptions.name] || [];
          multi[extraArgumentPromptOptions.name].push(
            await this.ask(extraArgumentPromptOptions, extraArgumentOptions)
          );
          processedArguments[extraArgumentPromptOptions.name] = true;

          if (
            preFilledValues[promptOptions.name] &&
            preFilledValues[promptOptions.name].split(",").length ===
              multi[extraArgumentPromptOptions.name].length
          ) {
            filledAsParent = true;
          }
        }

        if (filledAsParent) {
          isRepeatable = false;
        } else if (
          !this.isPrefillFromArrayExists(
            repeatCount + 1,
            promptOptions,
            preFilledValues
          )
        ) {
          isRepeatable = await this.ask(
            {
              type: "confirm",
              name: "value",
              message: argument.interactive?.repeat,
              initial: true,
            },
            {}
          );
        }
        repeatCount++;
      }

      // Every pre-filled value of a paired list must have been used: when
      // only one side was pre-filled, the answers must match its count.
      if (isPaired(argument)) {
        const names = [argument.arg2, ...argument.interactive.repeatWith];
        for (const name of names) {
          const key = this.sanitizeArgument(name);
          if (
            preFilledValues[key] !== undefined &&
            preFilledValues[key].split(",").length !==
              (multi[key] || []).length
          ) {
            throw new SSVKeysException(pairedCountsRefusal(names));
          }
        }
      }

      // if end of repeat logic, need to validate the list if validator exists
      if (argument.interactive?.repeat && argument.interactive?.validateList) {
        argument.interactive?.validateList(multi[promptOptions.name]);
      }
    }
    for (const argumentName of Object.keys(multi)) {
      process.argv.push(
        `--${argumentName.replace(/(_)/gi, "-")}=${multi[argumentName].join(
          ","
        )}`
      );
    }
  }

  /**
   * Find argument in list of arguments by its arg2 value.
   * @param extraArgumentName
   * @param actionArguments
   */
  findArgumentByName(extraArgumentName: string, actionArguments: any[]): any {
    for (const argument of actionArguments) {
      if (extraArgumentName === argument.arg2) {
        return argument;
      }
    }
    return null;
  }

  /**
   * Returns list of arguments for selected user action
   * @param userAction
   */
  getArgumentsForAction(userAction: string): any {
    for (const action of this.actions) {
      if (action.options.action === userAction) {
        return action.options.arguments;
      }
    }
    return null;
  }

  /**
   * Make an argument name useful for the flow
   * @param arg
   * @protected
   */
  protected sanitizeArgument(arg: string): string {
    return arg.replace(/^(--)/gi, "").replace(/(-)/gi, "_").trim();
  }

  /**
   * Parser errors keep their usage text and exit status; an error that would
   * repeat a command line token is given a fixed message instead.
   */
  override error(message: string | Error): void {
    super.error(
      publicParserError(message instanceof Error ? message.message : message)
    );
  }

  /**
   * Compile final prompt options
   * @param argument
   */
  getPromptOptions(argument: any): any {
    const message =
      argument.interactive?.options?.message || argument.options.help;
    return {
      ...(argument.interactive?.options || {}),
      type: argument.interactive?.options?.type || "text",
      name: this.sanitizeArgument(argument.arg2),
      message,
      onSubmit: argument.interactive.onSubmit || undefined,
    };
  }

  async execute(): Promise<any> {
    // Interactive execution
    if (this.interactive) {
      await this.executeInteractive();
    }

    // Non-interactive execution
    // Add actions
    this.addActionsSubParsers();
    // An argument that must be written in full is refused in any shortened
    // form the parser would otherwise complete to it.
    const tokens = process.argv.slice(2);
    for (const action of this.actions) {
      for (const argument of action.options.arguments) {
        if (!argument.abbreviationRefusal) continue;
        const shortened = tokens.some((token: string) =>
          [argument.arg1, argument.arg2].some((option: string) =>
            abbreviates(token, option)
          )
        );
        if (shortened) {
          this.error(argument.abbreviationRefusal);
          return;
        }
      }
    }
    // Execute action
    const args = this.parse_args();
    if (!args.func) {
      this.print_help();
      return;
    }
    return args.func(args);
  }
}
