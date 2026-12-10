import path from "path";
import {
  KeyShares,
  KeySharesItem,
  OperatorsCountsMismatchError,
  SSVKeys,
  SSVKeysException,
  createShares,
} from "@ssv-labs/ssv-sdk/keys";

import { BaseAction } from "./BaseAction";
import {
  sanitizePath,
  keystorePasswordValidator,
  isOperatorsLengthValid,
} from "./validators";
import {
  networkArgument,
  keystoreArgument,
  ownerNonceArgument,
  operatorIdsArgument,
  ownerAddressArgument,
  keystorePasswordArgument,
  outputFolderArgument,
  operatorPublicKeysArgument,
} from "./arguments";
import { KeySharesNetwork, parseNetworkSelection } from "./arguments/network";
import { getFilePath, getKeyStoreFiles, readFile, writeFile } from "../../file.helper";

type Operator = {
  id: number;
  operatorKey: string;
};

// A whole number written in plain decimal digits, so that a value such as
// "12abc", "1.5" or "1e3" is refused instead of being read as another number.
const DECIMAL_INTEGER = /^(0|[1-9][0-9]*)$/;

/**
 * Command to build keyshares from user input.
 */
export class KeySharesAction extends BaseAction {
  static override get options(): any {
    return {
      action: "shares",
      description:
        "Generate shares for a list of operators from a validator keystore file",
      arguments: [
        networkArgument,
        keystoreArgument,
        keystorePasswordArgument,
        operatorIdsArgument,
        operatorPublicKeysArgument,
        outputFolderArgument,
        ownerAddressArgument,
        ownerNonceArgument,
      ],
    };
  }

  override async execute(): Promise<string> {
    // The network is checked first, before any keystore is read.
    const network = parseNetworkSelection(this.args.network);
    this.validateKeystoreArguments(); // Validate keystore arguments
    const operators = this.getOperators();
    const ownerNonce = this.getOwnerNonce();

    const keySharesList = await this.processKeystorePath(
      network,
      operators,
      ownerNonce
    );
    const keySharesFilePath = await this.saveKeyShares(
      keySharesList,
      this.args.output_folder
    );
    return keySharesFilePath;
  }

  private validateKeystoreArguments(): void {
    const hasKeystore = !!this.args.keystore;
    if (!hasKeystore) {
      throw new SSVKeysException(
        "Please provide a path to the validator keystore file or to the folder containing multiple validator keystore files."
      );
    }
  }

  private async processKeystorePath(
    network: KeySharesNetwork,
    operators: Operator[],
    ownerNonce: number
  ): Promise<KeySharesItem[]> {
    const keystorePath = sanitizePath(String(this.args.keystore).trim());
    const { files } = await getKeyStoreFiles(keystorePath);
    const validatedFiles = await this.validateKeystoreFiles(files);

    // Valid file i is signed for owner nonce + i. Refuse the whole batch
    // before any share is created if its last nonce is not exact. Compared
    // by subtraction, since the sum itself can round to a safe value.
    if (
      validatedFiles.length > 0 &&
      validatedFiles.length - 1 > Number.MAX_SAFE_INTEGER - ownerNonce
    ) {
      throw new SSVKeysException(
        `The owner nonce of the last of ${validatedFiles.length} keystore files would exceed ${Number.MAX_SAFE_INTEGER}. Use fewer keystore files or check the owner nonce.`
      );
    }

    const singleKeySharesList: KeySharesItem[] = [];
    for (const [index, file] of validatedFiles.entries()) {
      // One extraction and one creation per valid keystore, in path order.
      singleKeySharesList.push(
        await this.processFile(
          file,
          this.args.password,
          operators,
          this.args.owner_address,
          ownerNonce + index,
          network
        )
      );
    }

    return singleKeySharesList;
  }

  private async validateKeystoreFiles(files: string[]): Promise<string[]> {
    const validatedFiles = [];
    let failedValidation = 0;
    for (const [index, file] of files.entries()) {
      const isKeyStoreValid =
        await keystoreArgument.interactive.options.validate(file);
      const isValidPassword = await keystorePasswordValidator.validatePassword(
        this.args.password,
        file
      );
      let status = "✅";
      if (isKeyStoreValid === true && isValidPassword === true) {
        validatedFiles.push(file);
      } else {
        failedValidation++;
        status = "❌";
      }
      const fileName = path.basename(file); // Extract the file name
      process.stdout.write(
        `\r\n${index + 1}/${files.length} ${status} ${fileName}`
      );
    }
    process.stdout.write(
      `\n\n${files.length - failedValidation} of ${
        files.length
      } keystore files successfully validated. ${failedValidation} failed validation`
    );

    process.stdout.write("\n");
    return validatedFiles;
  }

  private getOperators(): Operator[] {
    const operatorIds = String(this.args.operator_ids).split(",");
    const operatorKeys = String(this.args.operator_keys).split(",");

    if (operatorIds.length !== operatorKeys.length) {
      throw new OperatorsCountsMismatchError(
        operatorIds,
        operatorKeys,
        "Mismatch amount of operator ids and operator keys."
      );
    }

    if (operatorIds.includes("") || operatorKeys.includes("")) {
      throw new SSVKeysException(
        "Operator IDs or keys cannot contain empty strings."
      );
    }

    if (!isOperatorsLengthValid(operatorIds.length)) {
      throw new SSVKeysException(
        "Invalid operators amount. Enter an 3f+1 compatible amount of operator ids"
      );
    }

    const seen = new Set<number>();
    return operatorIds.map((idString: string, index: number) => {
      // Check the written ID before converting it, so it is never truncated.
      const token = idString.trim();
      const id = Number(token);
      if (!DECIMAL_INTEGER.test(token) || id < 1 || !Number.isSafeInteger(id)) {
        throw new SSVKeysException(
          `Invalid operator ID at position ${index}: operator IDs must be positive whole numbers`
        );
      }
      if (seen.has(id)) {
        throw new SSVKeysException(
          `Duplicate operator ID at position ${index}: each operator ID can be used once`
        );
      }
      seen.add(id);

      // The key is passed on exactly as given.
      const operatorKey = operatorKeys[index];
      return { id, operatorKey };
    });
  }

  private getOwnerNonce(): number {
    const token = String(this.args.owner_nonce ?? "").trim();
    const nonce = Number(token);
    if (!DECIMAL_INTEGER.test(token) || !Number.isSafeInteger(nonce)) {
      throw new SSVKeysException(
        `Invalid owner nonce: the owner nonce must be a whole number from 0 to ${Number.MAX_SAFE_INTEGER}`
      );
    }
    return nonce;
  }

  private async processFile(
    keystoreFilePath: string,
    password: string,
    operators: Operator[],
    ownerAddress: string,
    ownerNonce: number,
    network: KeySharesNetwork
  ): Promise<KeySharesItem> {
    const keystoreData = await readFile(keystoreFilePath, false);

    const ssvKeys = new SSVKeys();
    const { privateKey } = await ssvKeys.extractKeys(keystoreData, password);
    // The SDK splits the key, encrypts and signs the shares, and verifies the
    // result for the selected network. Its item is written as returned.
    return createShares({
      validatorSecretKey: privateKey,
      operators,
      ownerAddress,
      nonce: ownerNonce,
      network,
    });
  }

  private async saveKeyShares(
    keySharesItems: KeySharesItem[],
    outputFolder: string
  ): Promise<string> {
    if (keySharesItems.length === 0) {
      throw new SSVKeysException(
        "Unable to locate valid keystore files. Please verify that the keystore files are valid and the password is correct."
      );
    }
    process.stdout.write(
      `\n\nGenerating Keyshares file, this might take a few minutes do not close terminal.`
    );

    const keyShares = new KeyShares();
    keySharesItems.forEach((keySharesItem) => keyShares.add(keySharesItem));

    const keySharesFilePath = await getFilePath(
      "keyshares",
      outputFolder.trim()
    );
    await writeFile(keySharesFilePath, keyShares.toJson());

    return keySharesFilePath;
  }
}
