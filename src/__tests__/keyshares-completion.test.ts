import { spawn } from "child_process";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { SSVKeysException } from "@ssv-labs/ssv-sdk/keys";

import {
  INPUT_ENDED,
  NO_FILE_WRITTEN,
  UNEXPECTED_ERROR,
  publicErrorMessage,
} from "../cli-shared";
import {
  OUTPUT_FILE_EXISTS,
  OUTPUT_WRITE_FAILED,
  writeFile,
} from "../file.helper";

// Test data from examples
const keystorePath = path.join(__dirname, "./keystores/keystore.json");
const keystorePublicKey = `0x${
  JSON.parse(fs.readFileSync(keystorePath, "utf8")).pubkey
}`;
const operatorKeys = [
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBdHhHZEx6QVBnR0hhYWVoYUN6a0YKTmdiSmZ6WndCQnlsVFhMdWxPc3ErMzA2NCtBUFNQZHh3YmVXalpPRWpvWC9rRy9EaHNUVmw5eGw0SktUdWxpQwpYdlpMZXRpd3ZuM3RYQTFTKzNGTnJLZ1FjNFBnSHppd1RKL01yMEdyRzFyYWpvYm9VMGVETU5Hbi8zL3BRdk1WCks5bFNuY1QyaFhLbW1PdDdtQUUyK3ltT0JOZDhKU3g5NnA3ajFWdDNwc2d4ZzJMTUU0Nnd2dEpPVyswUWdNVDMKSDNEVjVSTWZWUlU4Z29nUFptbjNYRUR4RUJLZUtmaFZHVjlYNmFhcXkvU2Y4aEo3aG16eVcrQ3F1bkFYYWUySwo5ZDdSL0g0dStZcGovaU5NYkNQNi9GOGlIOCtQbWRyTmtUUFRPakwrb05HZVlNSVB3L1hYVStZbkhzcGp4SjRMCnBRSURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBeFArYkhwYS85WlhJUkJUR0JFWmcKN2hxa1Rra0VRUnZnTFJTV0E3K2cwbHkvVlpUczlFVTBjcXZFNURvUmxseVhrTHNVcnplOTZaOFJPNllmNC9LZQpta3hudk1YeHFUanlITGNkWlhIN1pFMmhWUnZRRVA3TE9hL3RCRHFYYVlHVklZbEYwWWIrVlFhSUczbGg4QmpCClN2ZE9rVERwblJLU1g2Z0ZnTTZVMy9FcFQyVlZRR1Y3VjIrNTF0YlM4WGJpUVQ3OTdwZmpBVEU4VmZseXBPUFIKYU5PREpjWnBlWjFjR0JCMWVJTUlGMlFGMFBCdGQzZ1ZVbDU5RFBHRFRZSUh2VnRrdkhSVHR3a1hOS2EveXV3SApnb1JhZjE4SDZTRy9vazFUM0l4WFYwdk1GdGlvUDJGWVh6UlNzaDBTcnlBR255azB0MElKb0JPMzBtZjFUeXZxCmN3SURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBem9hb09qQWIvVTQ3QitTWit6WUYKcm5TNHBMbUZnL2RYc3pCYWpaSm5zTWJoSzZISHFCdnZwRXZHWHpsU1Q3R3lWTDVQbzVaNEVSQzdPdXBHK2JQWQptQTgwNXZPb3FqYmNkVVlwclgyb1c4K1V1aFZJdUwyd2QvQXJqRDFScUc5eUV6WkRuUVdDdmplaElTQ1NXWFNPCmppbWxTbkpPZTd1Z0hwOXJWRkh3bVlwNGQyOWRBWFc2YTJZdndDRm1oVE9mdUMrSVNESzJTck9JWC9hVnZ5ekgKMU1OY0VmUTNaSGxjYmZQMDdTMVNqN25WYWhqM1hVUEIyMDMxOTRpQU9zcVRaOVFuU3NUamtydGF1MW1SV21aMQpFNm9nYTNJQ2t0YWs5M2FqcElYV3JKUzMwVERtSDhPckpKanVoQm4zaXRrK1o1Szg5SEdXa3FLME1wN2tYOGxPCi93SURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBcWMwUjlWRm9pM1NIeDl2alppb1gKRllwNFhkRjB2emRRRjRLRnozVklYaU5US3Vzck5mSW0zSm1FbWlSQmw4RmRvTmliRC9SZFc1YkFRUzN1UE5MRApGdHZVZ2p3bXBFNEdvcUpmSXZSWENWK2ROamcyNDU5aW44UnlkK0FUbm5qZXRYYWFSN3JNUlIreDRrcVlONkR4CkZoc2llZGgrZG0xTXNtMTRzc2FhMmZ3TExXamlzMDhTZlJZcXhjVHVCd24zUzFFajUwZzVrRG1RRmVyWUxBY2EKSXFOaFNsc0ZJZE50dHFkMUdSR3o0SFFPQmcyQk9iWWdwNEhEZTFLb0xmREdyMHNzRWFZMnRoeVZZOE9FaHh3YgpwUE1NTEk3NmFpUHdJQUsyM1MzWHZLS3ZtRXc1T1FFM0ptWXJrRDFDMTdoRGNWdUxkODV4YnZFSUFENms3b0NJCnB3SURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
];
const operatorIds = [123, 456, 789, 777];
const ownerAddress = "0x81592c3de184a3e2c0dcb5a261bc107bfa91f494";
// EIP-55 form of ownerAddress.
const checksummedOwner = "0x81592c3DE184A3E2c0DCB5a261BC107Bfa91f494";
// Same address with one letter's case changed: a wrong checksum.
const badChecksumOwner = "0x81592c3De184A3E2c0DCB5a261BC107Bfa91f494";
const password = "123123123";
const wrongPassword = "not-the-keystore-password";

const SUCCESS = "Key distribution successful";
const KEYSHARES_NAME = /^keyshares-(\d+)\.json$/;
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g; // eslint-disable-line no-control-regex
const plain = (text: string) => text.replace(ANSI, "").replace(/\s+/g, " ");

// A stack frame or console.trace output in any captured stream.
const TRACE = /(^|\n)\s*at\s+\S|Trace:|node:internal|\.js:\d+:\d+/;

const tempDirs: string[] = [];
const makeTempDir = (prefix: string) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};

const sha256 = (file: string) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

// Every file below a folder, relative to it.
const listTree = (root: string): string[] => {
  if (!fs.existsSync(root)) return [];
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(path.relative(root, full));
    }
  };
  walk(root);
  return out.sort();
};

const keysharesIn = (dir: string) =>
  (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((name) =>
    name.startsWith("keyshares")
  );

let buildDir = "";

type Entry = "cli.js" | "cli-interactive.js";

type Result = {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  // Files in the output folder when the success message was first seen.
  atSuccess?: Array<{ name: string; content: string }>;
};

const runCli = (
  entry: Entry,
  args: string[],
  options: {
    home: string;
    stdin?: string[];
    stdinDelayMs?: number;
    watchFolder?: string;
    timeoutMs?: number;
  }
): Promise<Result> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(buildDir, entry), ...args], {
      stdio: ["pipe", "pipe", "pipe"],
      cwd: options.home,
      env: {
        ...process.env,
        HOME: options.home,
        USERPROFILE: options.home,
      },
    });
    let stdout = "";
    let stderr = "";
    let atSuccess: Result["atSuccess"];
    // Input sent after the process has ended is simply not read.
    child.stdin.on("error", () => undefined);
    child.stdout.on("data", (data) => {
      stdout += data.toString();
      // Read the output folder at the moment the success message arrives.
      if (!atSuccess && options.watchFolder && plain(stdout).includes(SUCCESS)) {
        atSuccess = keysharesIn(options.watchFolder).map((name) => ({
          name,
          content: fs.readFileSync(path.join(options.watchFolder!, name), "utf8"),
        }));
      }
    });
    child.stderr.on("data", (data) => (stderr += data.toString()));
    const timer = setTimeout(() => child.kill("SIGKILL"), options.timeoutMs ?? 60_000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, atSuccess });
    });
    const feed = async () => {
      for (const chunk of options.stdin || []) {
        await new Promise((r) => setTimeout(r, options.stdinDelayMs ?? 1_500));
        if (child.exitCode !== null) return;
        child.stdin.write(chunk);
      }
      // Closed input: no more answers will come.
      child.stdin.end();
    };
    void feed();
  });

const flags = (
  outputFolder: string | undefined,
  overrides: Partial<Record<string, string>> = {}
) => {
  const values: Record<string, string | undefined> = {
    "--keystore": keystorePath,
    "--password": password,
    "--operator-ids": operatorIds.join(","),
    "--operator-keys": operatorKeys.join(","),
    "--owner-address": ownerAddress,
    "--owner-nonce": "5",
    "--output-folder": outputFolder,
    ...overrides,
  };
  return Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}=${value}`);
};

const argsFor = (entry: Entry, network: string | undefined, rest: string[]) => [
  ...(entry === "cli.js" ? ["shares"] : []),
  ...(network === undefined ? [] : [`--network=${network}`]),
  ...rest,
];

const expectCompleteFile = (content: string, ownerNonce: number) => {
  const json = JSON.parse(content);
  expect(Object.keys(json).sort()).toEqual(["createdAt", "shares", "version"]);
  expect(json.version).toBe("v2.0.0");
  expect(json.shares).toHaveLength(1);
  const [item] = json.shares;
  expect(item.data.ownerAddress).toBe(checksummedOwner);
  expect(item.data.ownerNonce).toBe(ownerNonce);
  expect(item.data.publicKey).toBe(keystorePublicKey);
  expect(item.data.chainId).toBe(560048);
  expect(item.payload.operatorIds).toEqual([...operatorIds].sort((a, b) => a - b));
  expect((item.payload.sharesData.length - 2) / 2).toBe(96 + 400 * operatorIds.length);
};

// A refused or failed run: nonzero, no file, no success message, a fixed
// message and nothing that would repeat a path, a password or a trace.
const expectNoFileFailure = (
  result: Result,
  scratch: string,
  options: { secrets?: string[]; message?: string } = {}
) => {
  const all = plain(`${result.stdout} ${result.stderr}`);
  expect(result.signal, all).toBeNull();
  expect(result.code, all).not.toBe(0);
  expect(result.code, all).not.toBeNull();
  expect(all).not.toContain(SUCCESS);
  expect(listTree(scratch).filter((f) => /keyshares/.test(f)), all).toEqual([]);
  expect(`${result.stdout}\n${result.stderr}`).not.toMatch(TRACE);
  expect(all).not.toContain(scratch);
  for (const secret of options.secrets || []) expect(all).not.toContain(secret);
  if (options.message) expect(all).toContain(plain(options.message));
};

describe("public error messages", () => {
  it("passes on a fixed message of the tool", () => {
    const message =
      "Invalid owner nonce: the owner nonce must be a whole number from 0 to 9007199254740991";
    expect(publicErrorMessage(new SSVKeysException(message))).toBe(message);
  });

  it("replaces anything that could carry a path, input or trace", () => {
    const home = os.homedir();
    const cases: unknown[] = [
      new Error(`ENOENT: no such file or directory, open '${path.join(home, "x.json")}'`),
      new SSVKeysException(`Could not open ${path.join(home, "keystore.json")}`),
      new SSVKeysException("first line\n    at somewhere (file.js:1:1)"),
      new SSVKeysException(`Invalid key ${"QUJD".repeat(40)}`),
      new TypeError("Cannot read properties of undefined"),
      "a thrown string",
      undefined,
      null,
      { message: "an object that is not an error" },
    ];
    for (const error of cases) {
      expect(publicErrorMessage(error)).toBe(UNEXPECTED_ERROR);
    }
  });
});

describe("keyshares file writing", () => {
  it("returns only after the complete file is in place", async () => {
    const dir = makeTempDir("ssv-keys-complete-write-");
    const target = path.join(dir, "keyshares-1.json");
    const data = JSON.stringify({ filler: "x".repeat(8 * 1024 * 1024) });
    await writeFile(target, data);
    expect(fs.readFileSync(target, "utf8")).toBe(data);
    // Nothing else is left beside it.
    expect(fs.readdirSync(dir)).toEqual(["keyshares-1.json"]);
  });

  it("never replaces an existing file", async () => {
    const dir = makeTempDir("ssv-keys-complete-exists-");
    const target = path.join(dir, "keyshares-2.json");
    fs.writeFileSync(target, "prior complete file");
    const before = sha256(target);
    await expect(writeFile(target, "new content")).rejects.toThrow(OUTPUT_FILE_EXISTS);
    expect(sha256(target)).toBe(before);
    expect(fs.readdirSync(dir)).toEqual(["keyshares-2.json"]);
  });

  it("fails with a fixed message when the folder cannot hold a file", async () => {
    const dir = makeTempDir("ssv-keys-complete-blocked-");
    const regular = path.join(dir, "regular-file");
    fs.writeFileSync(regular, "not a folder");
    const target = path.join(regular, "keyshares-3.json");
    let message = "";
    try {
      await writeFile(target, "content");
    } catch (error: any) {
      message = error.message;
    }
    expect(message).toBe(OUTPUT_WRITE_FAILED);
    expect(publicErrorMessage(new SSVKeysException(message))).toBe(OUTPUT_WRITE_FAILED);
    expect(listTree(dir)).toEqual(["regular-file"]);
    expect(fs.readFileSync(regular, "utf8")).toBe("not a folder");
  });
});

describe("built command line completion", () => {
  beforeAll(async () => {
    buildDir = makeTempDir("ssv-keys-completion-build-");
    await new Promise<void>((resolve, reject) => {
      const build = spawn(
        "pnpm",
        ["exec", "vite", "build", "--outDir", JSON.stringify(buildDir), "--emptyOutDir"],
        { cwd: path.join(__dirname, "../.."), shell: true, stdio: ["ignore", "pipe", "pipe"] }
      );
      let log = "";
      build.stdout.on("data", (data) => (log += data.toString()));
      build.stderr.on("data", (data) => (log += data.toString()));
      build.on("close", (code) =>
        code === 0 && fs.existsSync(path.join(buildDir, "cli.js"))
          ? resolve()
          : reject(new Error(`build failed (${code}): ${log}`))
      );
      build.on("error", reject);
    });
  }, 180_000);

  afterAll(() => {
    for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
  });

  for (const entry of ["cli.js", "cli-interactive.js"] as Entry[]) {
    it(`${entry}: success is reported only after the complete file is written`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const out = path.join(home, "out");
      const startedAt = Math.floor(Date.now() / 1000);
      const result = await runCli(entry, argsFor(entry, "hoodi", flags(out)), {
        home,
        watchFolder: out,
      });
      const endedAt = Math.ceil(Date.now() / 1000);
      expect(result.code, result.stderr).toBe(0);
      expect(plain(result.stdout)).toContain(SUCCESS);
      expect(result.stderr).toBe("");
      const files = keysharesIn(out);
      expect(files).toHaveLength(1);
      const match = KEYSHARES_NAME.exec(files[0]);
      expect(match).not.toBeNull();
      const time = Number(match![1]);
      expect(time).toBeGreaterThanOrEqual(startedAt);
      expect(time).toBeLessThanOrEqual(endedAt);
      const content = fs.readFileSync(path.join(out, files[0]), "utf8");
      expectCompleteFile(content, 5);
      // The file was already complete when the success message was printed.
      expect(result.atSuccess).toEqual([{ name: files[0], content }]);
      expect(plain(result.stdout)).toContain(path.join(out, files[0]));
      expect(listTree(out)).toEqual([files[0]]);
    }, 120_000);

    it(`${entry}: a new file is written beside a prior complete file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const out = path.join(home, "out");
      fs.mkdirSync(out);
      const prior = path.join(out, "keyshares-1000000000.json");
      fs.writeFileSync(prior, '{"prior":"complete"}');
      const before = sha256(prior);
      const result = await runCli(entry, argsFor(entry, "hoodi-stage", flags(out)), { home });
      expect(result.code, result.stderr).toBe(0);
      expect(sha256(prior)).toBe(before);
      const files = keysharesIn(out).sort();
      expect(files).toHaveLength(2);
      expect(files[0]).toBe("keyshares-1000000000.json");
      expectCompleteFile(fs.readFileSync(path.join(out, files[1]), "utf8"), 5);
    }, 120_000);

    it(`${entry}: a destination below a regular file fails with no file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const regular = path.join(home, "regular-file");
      fs.writeFileSync(regular, "not a folder");
      for (const out of [regular, path.join(regular, "out")]) {
        const result = await runCli(entry, argsFor(entry, "hoodi", flags(out)), { home });
        expectNoFileFailure(result, home, {
          secrets: [password, regular],
          message: OUTPUT_WRITE_FAILED,
        });
        expect(plain(result.stderr)).toContain(NO_FILE_WRITTEN);
        expect(fs.readFileSync(regular, "utf8")).toBe("not a folder");
      }
    }, 120_000);

    it(`${entry}: a missing keystore fails with no file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const missing = path.join(home, "missing-keystore-folder", "keystore.json");
      const out = path.join(home, "out");
      const result = await runCli(
        entry,
        argsFor(entry, "hoodi", flags(out, { "--keystore": missing })),
        { home, stdin: [] }
      );
      expectNoFileFailure(result, home, { secrets: [password, "missing-keystore-folder"] });
    }, 120_000);

    it(`${entry}: keystores that all fail validation give no file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const folder = path.join(home, "keystores");
      fs.mkdirSync(folder);
      fs.copyFileSync(keystorePath, path.join(folder, "a-keystore.json"));
      fs.writeFileSync(path.join(folder, "b-not-json.json"), "not json");
      const out = path.join(home, "out");
      const result = await runCli(
        entry,
        argsFor(entry, "hoodi", flags(out, { "--keystore": folder, "--password": wrongPassword })),
        { home }
      );
      expectNoFileFailure(result, home, { secrets: [wrongPassword] });
      const text = plain(result.stdout);
      expect(text).toContain("❌ a-keystore.json");
      expect(text).toContain("❌ b-not-json.json");
    }, 120_000);

    it(`${entry}: a folder with some invalid keystores writes the valid ones`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const folder = path.join(home, "keystores");
      fs.mkdirSync(folder);
      fs.copyFileSync(keystorePath, path.join(folder, "a-keystore.json"));
      fs.writeFileSync(path.join(folder, "b-not-json.json"), "not json");
      const out = path.join(home, "out");
      const result = await runCli(
        entry,
        argsFor(entry, "hoodi", flags(out, { "--keystore": folder })),
        { home }
      );
      expect(result.code, result.stderr).toBe(0);
      const text = plain(result.stdout);
      expect(text).toContain("✅ a-keystore.json");
      expect(text).toContain("❌ b-not-json.json");
      expect(text).toContain(SUCCESS);
      const files = keysharesIn(out);
      expect(files).toHaveLength(1);
      expectCompleteFile(fs.readFileSync(path.join(out, files[0]), "utf8"), 5);
    }, 120_000);

    it(`${entry}: refusals of the input exit nonzero with no file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const out = path.join(home, "out");
      const cases: Array<[string | undefined, string[]]> = [
        ["mainnet", flags(out)],
        ["Hoodi", flags(out)],
        ["hoodi", flags(out, { "--owner-address": badChecksumOwner })],
        ["hoodi", flags(out, { "--owner-nonce": "-1" })],
        ["hoodi", flags(out, { "--operator-ids": "123,456,789,0777x" })],
        ["hoodi", [...flags(out), "--unknown-flag=zq-raw-token-zq"]],
      ];
      for (const [network, rest] of cases) {
        const result = await runCli(entry, argsFor(entry, network, rest), { home });
        expectNoFileFailure(result, home, { secrets: [password, "zq-raw-token-zq"] });
      }
    }, 180_000);
  }

  it("cli.js: without an output folder the file goes to ssv-keys in the home folder", async () => {
    const home = makeTempDir("ssv-keys-completion-home-");
    const result = await runCli("cli.js", argsFor("cli.js", "hoodi", flags(undefined)), {
      home,
    });
    expect(result.code, result.stderr).toBe(0);
    const folder = path.join(home, "ssv-keys");
    const files = keysharesIn(folder);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(KEYSHARES_NAME);
    expectCompleteFile(fs.readFileSync(path.join(folder, files[0]), "utf8"), 5);
    expect(listTree(home)).toEqual([path.join("ssv-keys", files[0])]);
  }, 120_000);

  const promptCases: Array<[string, string[], RegExp]> = [
    ["network", [], /Select the network/],
    ["keystore", ["--network=hoodi"], /keystore file or directory/],
    ["password", ["--network=hoodi", `--keystore=${keystorePath}`], /keystore file password/],
  ];

  for (const [name, args, prompt] of promptCases) {
    it(`cli-interactive.js: input that ends at the ${name} prompt gives no file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const result = await runCli("cli-interactive.js", args, { home, stdin: [] });
      expect(plain(result.stdout)).toMatch(prompt);
      expectNoFileFailure(result, home, { message: INPUT_ENDED });
      expect(plain(result.stderr)).toContain(NO_FILE_WRITTEN);
    }, 60_000);
  }

  it("cli-interactive.js: Ctrl+C at the keystore prompt ends the run with no file", async () => {
    const home = makeTempDir("ssv-keys-completion-home-");
    const result = await runCli("cli-interactive.js", ["--network=hoodi"], {
      home,
      stdin: ["\x03", "more input that must not be read\r"],
    });
    expect(plain(result.stdout)).toMatch(/keystore file or directory/);
    expect(plain(result.stdout)).not.toMatch(/keystore file password/);
    expectNoFileFailure(result, home);
  }, 60_000);
});
