import fs from 'fs';
import path from 'path';
import moment from 'moment';
import { randomBytes } from 'crypto';
import { promises as fsp } from 'fs';
import { SSVKeysException } from "@ssv-labs/ssv-sdk/keys";

// Fixed messages: a failure never repeats a path or the text of a system error.
export const OUTPUT_WRITE_FAILED =
  'Could not write the keyshares file to the output folder. Check that the folder exists or can be created and that it can be written to.';
export const OUTPUT_FILE_EXISTS =
  'A keyshares file with the same name is already in the output folder. Run the command again.';
export const KEYSTORE_PATH_UNREADABLE =
  'Could not read the keystore path. Check that the file or folder exists and can be read.';

/**
 * Read file contents and return json data from it.
 * @param filePath
 * @param json
 */
export const readFile = async (filePath: string, json=true): Promise<any> => {
  return fsp.readFile(filePath, { encoding: 'utf-8' }).then((data) => {
    return json ? JSON.parse(data) : data;
  });
}

// Temporary files of writes still in progress, removed if the process ends first.
const pendingFiles = new Set<string>();

/**
 * Remove the temporary file of any write that did not finish. Synchronous, so it
 * can run while the process exits.
 */
export const removePendingFiles = (): void => {
  for (const file of pendingFiles) {
    try {
      fs.unlinkSync(file);
    } catch {
      // Already gone.
    }
    pendingFiles.delete(file);
  }
};

// Errors that mean the filesystem has no hard links; the file is then
// renamed into place instead.
const NO_HARD_LINKS = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV', 'EMLINK']);

/**
 * Give the complete temporary file its final name, never replacing a file that
 * already has that name.
 */
const publish = async (temporary: string, filePath: string): Promise<void> => {
  try {
    await fsp.link(temporary, filePath);
  } catch (error: any) {
    if (error?.code === 'EEXIST') {
      throw new SSVKeysException(OUTPUT_FILE_EXISTS);
    }
    if (!NO_HARD_LINKS.has(error?.code)) {
      throw error;
    }
    if (fs.existsSync(filePath)) {
      throw new SSVKeysException(OUTPUT_FILE_EXISTS);
    }
    await fsp.rename(temporary, filePath);
    pendingFiles.delete(temporary);
    return;
  }
  // The final name now holds the complete file; the temporary name goes. If
  // that fails it is removed when the process exits.
  await fsp.unlink(temporary).then(
    () => pendingFiles.delete(temporary),
    () => undefined
  );
};

/**
 * Write file contents. The content goes to a temporary file in the same folder,
 * is flushed to disk, and only then gets its final name, so the file never
 * exists under that name with partial content and an existing file is never
 * replaced. Resolves only once the complete file is in place; on failure no
 * file is left under either name.
 * @param filePath
 * @param data
 */
export const writeFile = async (filePath: string, data: string): Promise<void> => {
  const temporary = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${randomBytes(6).toString('hex')}.tmp`
  );
  pendingFiles.add(temporary);
  let handle: fs.promises.FileHandle | undefined;
  try {
    handle = await fsp.open(temporary, 'wx');
    await handle.writeFile(data, { encoding: 'utf-8' });
    await handle.sync();
    await handle.close();
    handle = undefined;
    await publish(temporary, filePath);
  } catch (error) {
    await handle?.close().catch(() => undefined);
    await fsp.unlink(temporary).catch(() => undefined);
    pendingFiles.delete(temporary);
    if (error instanceof SSVKeysException) {
      throw error;
    }
    throw new SSVKeysException(OUTPUT_WRITE_FAILED);
  }
}

/**
 * Create SSV keys directory to work in scope of in user home directory
 */
export const createSSVDir = async (outputFolder: string): Promise<any> => {
  return fsp.mkdir(outputFolder, { recursive: true });
}

/**
 * Get SSV keys directory to work in scope of in user home directory.
 * Create it before, if it doesn't exist.
 */
export const getSSVDir = async (outputFolder: string): Promise<string> => {
  if (!fs.existsSync(outputFolder)) {
    try {
      await createSSVDir(outputFolder);
    } catch {
      throw new SSVKeysException(OUTPUT_WRITE_FAILED);
    }
  }
  return outputFolder.endsWith(path.sep) ? outputFolder : `${outputFolder}${path.sep}`;
}

export const getFilePath = async (name: string, outputFolder: string, withTime = true): Promise<string> => {
  return `${await getSSVDir(outputFolder)}${name}${withTime ? `-${moment().unix()}` : ''}.json`;
}

export type KeyStoreFilesResult = {
  files: string[];
  isFolder: boolean;
}

export const getKeyStoreFiles = async (keystorePath: string): Promise<KeyStoreFilesResult> => {
  let isFolder = false;
  let files;

  try {
    // Attempt to open the directory to determine if the path is a folder
    const dir = await fsp.opendir(keystorePath);
    isFolder = true;
    files = [];

    for await (const dirent of dir) {
      files.push(path.join(keystorePath, dirent.name));
    }

    if (files.length === 0) {
      throw new SSVKeysException('No keystore files detected. Please provide a folder with correct keystore files and try again.');
    }
  } catch (error: any) {
    if (error.code === 'ENOTDIR') {
      // It's not a directory, assume it's a file path
      isFolder = false;
      files = [keystorePath];
    } else if (error instanceof SSVKeysException) {
      throw error;
    } else {
      // The system error names the path; it is not repeated.
      throw new SSVKeysException(KEYSTORE_PATH_UNREADABLE);
    }
  }

  files.sort(); // Sort the files array regardless of how it was populated
  return { files, isFolder };
}
