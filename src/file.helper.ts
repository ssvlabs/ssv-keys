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
export const KEYSTORE_FOLDER_EMPTY =
  'No keystore files detected. Please provide a folder with correct keystore files and try again.';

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

// A file this process created and must remove: a temporary copy, or a final
// name whose content is not complete.
type OwnFile = 'temporary' | 'incomplete';

/**
 * The fixed warnings for a file this process created and could not remove.
 * They name the file by its name only, never its folder.
 */
export const temporaryFileWarning = (name: string): string =>
  `The temporary file ${name} could not be removed from the output folder. It can be deleted.`;
export const incompleteFileWarning = (name: string): string =>
  `The incomplete file ${name} could not be removed from the output folder. Delete it; do not use it.`;

// Files still to be removed, also when the process ends first.
const pendingFiles = new Map<string, OwnFile>();
// Files that could not be removed, not yet reported; and every file ever
// recorded, so that each is reported once.
let leftovers: Array<{ file: string; kind: OwnFile }> = [];
const recorded = new Set<string>();

const recordLeftover = (file: string, kind: OwnFile): void => {
  if (recorded.has(file)) return;
  recorded.add(file);
  leftovers.push({ file, kind });
};

/**
 * The names of the files this process could not remove since the last call,
 * so that none is left without a warning.
 */
export const takeLeftovers = (): { temporary: string[]; incomplete: string[] } => {
  const taken = leftovers;
  leftovers = [];
  const names = (kind: OwnFile) =>
    taken.filter((item) => item.kind === kind).map((item) => path.basename(item.file));
  return { temporary: names('temporary'), incomplete: names('incomplete') };
};

/**
 * Remove every file still to be removed. Synchronous, so it can run while the
 * process exits. A file that cannot be removed is recorded for its warning.
 */
export const removePendingFiles = (): void => {
  for (const [file, kind] of pendingFiles) {
    try {
      fs.unlinkSync(file);
    } catch (error: any) {
      if (error?.code !== 'ENOENT') recordLeftover(file, kind);
    }
    pendingFiles.delete(file);
  }
};

// Remove a file this process created. One that cannot be removed is recorded
// for its warning and tried again when the process exits.
const removeOwn = async (file: string): Promise<void> => {
  try {
    await fsp.unlink(file);
  } catch (error: any) {
    if (error?.code !== 'ENOENT') {
      recordLeftover(file, pendingFiles.get(file) ?? 'temporary');
      return;
    }
  }
  pendingFiles.delete(file);
};

/**
 * The fixed line for a run that ends after its complete file has its final
 * name: the file is named by its name only.
 */
export const fileWrittenNotice = (name: string): string =>
  `The keyshares file ${name} was written to the output folder.`;

// The final name that holds the complete file, recorded the moment it does, so
// that every later end of the run reports the file as written.
let published: string | undefined;
// The publication in progress: the final name and the identity of the complete
// temporary file that is to appear under it.
let publishing: { filePath: string; dev: number; ino: number } | undefined;

export const publishedFile = (): string | undefined => published;

/**
 * Settle a publication that the operating system completed but whose result
 * this process has not yet seen (the run is ending in between): the final
 * name holds the complete file when it is the temporary file itself, linked
 * or renamed there. Synchronous, for signal and error handlers.
 */
export const settlePublication = (): void => {
  if (published || !publishing) return;
  try {
    const stat = fs.statSync(publishing.filePath);
    if (stat.ino === publishing.ino && stat.dev === publishing.dev) {
      published = publishing.filePath;
      pendingFiles.delete(publishing.filePath);
    }
  } catch {
    // The final name does not hold the complete file.
  }
};

// Errors that mean the filesystem has no hard links; the final name is then
// reserved and the complete file renamed over the reservation instead.
const NO_HARD_LINKS = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV', 'EMLINK']);

/**
 * Where the filesystem has no hard links: reserve the final name with an empty
 * file, created exclusively (the create fails if any file has that name,
 * including one created at the same moment), then rename the complete,
 * flushed temporary file over that reservation. This tool never gives the
 * reserved name to another file, so the rename replaces this call's own empty
 * reservation, and the final name never holds part of the content. The name
 * is not locked: another program that can write in the folder could remove
 * the reservation and create a file under that name, and the rename would
 * then replace that file. If the rename fails, the reservation is removed.
 */
const reserveAndRename = async (temporary: string, filePath: string): Promise<void> => {
  let handle: fs.promises.FileHandle;
  try {
    handle = await fsp.open(filePath, 'wx');
  } catch (error: any) {
    // Nothing was created under the final name.
    if (error?.code === 'EEXIST') {
      throw new SSVKeysException(OUTPUT_FILE_EXISTS);
    }
    throw error;
  }
  // The reservation is this process's own from here on, so only from here on
  // may it be removed (also when the process ends first).
  pendingFiles.set(filePath, 'incomplete');
  try {
    await handle.close();
    await fsp.rename(temporary, filePath);
  } catch (error) {
    await handle.close().catch(() => undefined);
    await removeOwn(filePath);
    throw error;
  }
  // The complete file has the final name; the temporary name is gone with it.
  published = filePath;
  pendingFiles.delete(filePath);
  pendingFiles.delete(temporary);
};

/**
 * Give the complete content its final name, never replacing a file that
 * already has that name: a hard link to the complete temporary file, or, where
 * the filesystem has no hard links, a reservation of the final name and a
 * rename over it.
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
    await reserveAndRename(temporary, filePath);
    return;
  }
  published = filePath;
};

/**
 * Write file contents. The content goes to a temporary file in the same folder,
 * is flushed to disk, and only then gets its final name, so an existing file is
 * never replaced. Resolves only once the complete file is in place. A file this
 * call created and could not remove is recorded for its warning (see
 * takeLeftovers).
 * @param filePath
 * @param data
 */
export const writeFile = async (filePath: string, data: string): Promise<void> => {
  const temporary = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${randomBytes(6).toString('hex')}.tmp`
  );
  pendingFiles.set(temporary, 'temporary');
  let handle: fs.promises.FileHandle | undefined;
  let created = false;
  try {
    handle = await fsp.open(temporary, 'wx');
    created = true;
    await handle.writeFile(data, { encoding: 'utf-8' });
    await handle.sync();
    const { dev, ino } = await handle.stat();
    await handle.close();
    handle = undefined;
    publishing = { filePath, dev, ino };
    await publish(temporary, filePath);
    publishing = undefined;
  } catch (error) {
    publishing = undefined;
    await handle?.close().catch(() => undefined);
    if (created) {
      await removeOwn(temporary);
    } else {
      pendingFiles.delete(temporary);
    }
    if (error instanceof SSVKeysException) {
      throw error;
    }
    throw new SSVKeysException(OUTPUT_WRITE_FAILED);
  }
  // The final name holds the complete file; the temporary copy goes.
  await removeOwn(temporary);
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
      throw new SSVKeysException(KEYSTORE_FOLDER_EMPTY);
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
