import { spawn } from "child_process";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import forge from "node-forge";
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
// An operator key written in two other ways that share creation reads as the
// same key: as PEM text, and with PKCS#1 content inside the PEM.
const pemTextOf = (operatorKey: string) =>
  Buffer.from(operatorKey, "base64").toString().trim();
const pkcs1FormOf = (operatorKey: string) => {
  const content = pemTextOf(operatorKey)
    .replace(/-----[A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  const pem = crypto
    .createPublicKey({ key: Buffer.from(content, "base64"), format: "der", type: "spki" })
    .export({ type: "pkcs1", format: "pem" });
  return Buffer.from(pem).toString("base64");
};
// The same key with one more element inside its RSA structure, nested `depth`
// levels deep: deeper than the tool's key reader follows from about 254.
const nestedFormOf = (operatorKey: string, depth: number) => {
  const { asn1, util } = forge;
  const content = pemTextOf(operatorKey)
    .replace(/-----[A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  const publicKey = crypto.createPublicKey({
    key: Buffer.from(content, "base64"),
    format: "der",
    type: "spki",
  });
  const read = (type: "spki" | "pkcs1") =>
    asn1.fromDer(
      util.createBuffer((publicKey.export({ type, format: "der" }) as Buffer).toString("binary"))
    );
  const rsa = read("pkcs1");
  let extra = asn1.create(asn1.Class.UNIVERSAL, asn1.Type.NULL, false, "");
  for (let level = 0; level < depth; level += 1) {
    extra = asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [extra]);
  }
  (rsa.value as forge.asn1.Asn1[]).push(extra);
  const nested = asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
    (read("spki").value as forge.asn1.Asn1[])[0],
    asn1.create(
      asn1.Class.UNIVERSAL,
      asn1.Type.BITSTRING,
      false,
      String.fromCharCode(0) + asn1.toDer(rsa).getBytes()
    ),
  ]);
  const body = Buffer.from(asn1.toDer(nested).getBytes(), "binary").toString("base64");
  const pem = [
    "-----BEGIN RSA PUBLIC KEY-----",
    ...(body.match(/.{1,64}/g) || []),
    "-----END RSA PUBLIC KEY-----",
  ].join("\n");
  return Buffer.from(`${pem}\n`).toString("base64");
};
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

    it(`${entry}: one operator key given for two operators gives no file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const out = path.join(home, "out");
      const [first, second, third, fourth] = operatorKeys;
      // The keys, the zero-based position of the repeated one, and the prompt
      // that asks for it again.
      const cases: Array<[string[], number, string]> = [
        [[first, first, first, first], 1, "2nd"],
        [[first, second, third, pkcs1FormOf(first)], 3, "4th"],
        [[first, pemTextOf(first), third, fourth], 1, "2nd"],
      ];
      // In the last two cases no two texts are equal: only reading the keys
      // shows the repeat.
      expect(new Set(cases[1][0]).size).toBe(4);
      expect(new Set(cases[2][0]).size).toBe(4);
      for (const [keys, position, ordinal] of cases) {
        const result = await runCli(
          entry,
          argsFor(entry, "hoodi", flags(out, { "--operator-keys": keys.join(",") })),
          { home }
        );
        if (entry === "cli.js") {
          expectNoFileFailure(result, home, {
            secrets: [password],
            message: `Duplicate operator key at position ${position}: each operator key can be used once`,
          });
        } else {
          // The repeated key is not taken: it is asked for again, and no
          // answer comes.
          expect(plain(result.stdout)).toContain(
            `Enter operator public key for ${ordinal} operator`
          );
          expectNoFileFailure(result, home, { secrets: [password], message: INPUT_ENDED });
        }
      }
    }, 180_000);

    it(`${entry}: an operator key the tool cannot read gives no file`, async () => {
      const home = makeTempDir("ssv-keys-completion-home-");
      const out = path.join(home, "out");
      const [first, second, third, fourth] = operatorKeys;
      // The keys, the zero-based position of the one that cannot be read, and
      // the prompt that asks for it again. In the first two cases it is the
      // first key again, nested deeper than the tool's reader follows.
      const cases: Array<[string[], number, string]> = [
        [[first, nestedFormOf(first, 254), nestedFormOf(first, 300), fourth], 1, "2nd"],
        [[nestedFormOf(first, 300), second, third, fourth], 0, "1st"],
        [[first, second, Buffer.from("not a key ".repeat(12)).toString("base64"), fourth], 2, "3rd"],
      ];
      for (const [keys, position, ordinal] of cases) {
        const result = await runCli(
          entry,
          argsFor(entry, "hoodi", flags(out, { "--operator-keys": keys.join(",") })),
          { home }
        );
        if (entry === "cli.js") {
          expectNoFileFailure(result, home, {
            secrets: [password],
            message: `Invalid operator key at position ${position}: the key cannot be read as an RSA public key`,
          });
          // Refused before any keystore is read.
          expect(plain(result.stdout)).not.toContain("keystore files successfully validated");
        } else {
          // The key is not taken: it is asked for again, and no answer comes.
          expect(plain(result.stdout)).toContain(
            `Enter operator public key for ${ordinal} operator`
          );
          expectNoFileFailure(result, home, { secrets: [password], message: INPUT_ENDED });
        }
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

describe("shown error text is a known fixed message", () => {
  it("passes on the tool's and the SDK's fixed refusals", async () => {
    const network = await import("../commands/actions/arguments/network");
    const numbers = await import("../commands/actions/validators/whole-number");
    const base = await import("../commands/BaseCommand");
    const shown = [
      network.NETWORK_REFUSAL,
      network.NETWORK_MAINNET_REFUSAL,
      network.NETWORK_MISSING_VALUE,
      network.NETWORK_REPEATED,
      numbers.OWNER_NONCE_REFUSAL,
      base.PROMPT_CANCELLED,
      base.pairedCountsRefusal(["--operator-ids", "--operator-keys"]),
      "Invalid operator ID at position 3: operator IDs must be positive whole numbers",
      "Duplicate operator ID at position 2: each operator ID can be used once",
      "Duplicate operator key at position 3: each operator key can be used once",
      "Invalid operator key at position 1: the key cannot be read as an RSA public key",
      "The argument --owner-nonce has no value. Give it as --owner-nonce=value, with \"=\" between the name and the value.",
      "The owner nonce of the last of 2 keystore files would exceed 9007199254740991. Use fewer keystore files or check the owner nonce.",
      "Share creation failed at the operators step: operator 5 key is not a valid RSA public key",
      "Share creation failed at the operators step: operator 17 key holds 2 PEM blocks, want exactly one",
      "Share creation failed at the operators step: operators 5 and 17 have the same operator key; every operator must have its own key",
      OUTPUT_WRITE_FAILED,
      OUTPUT_FILE_EXISTS,
    ];
    for (const message of shown) {
      expect(publicErrorMessage(new SSVKeysException(message))).toBe(message);
    }
  });

  it("replaces a short secret or raw token inside an SDK exception", () => {
    const token = crypto.randomBytes(16).toString("hex");
    const cases = [
      `Invalid password ${password}`,
      `Invalid password ${wrongPassword}`,
      `Invalid share key ${token}`,
      `The argument ${password} has no value. Give it as ${password}=value, with "=" between the name and the value.`,
      `Invalid operator ID at position ${token}: operator IDs must be positive whole numbers`,
      `Share creation failed at the operators step: operator ${wrongPassword} key is not a valid RSA public key`,
      `Invalid operator key at position ${token}: the key cannot be read as an RSA public key`,
      `Share creation failed at the operators step: operator ${token} key holds 2 PEM blocks, want exactly one`,
      `Share creation failed at the operators step: operators 5 and ${token} have the same operator key; every operator must have its own key`,
    ];
    for (const message of cases) {
      const shown = publicErrorMessage(new SSVKeysException(message));
      expect(shown).toBe(UNEXPECTED_ERROR);
      expect(shown).not.toContain(password);
      expect(shown).not.toContain(token);
    }
  });
});

describe("operator key decoder failure", () => {
  it("prints nothing and refuses with the fixed message", async () => {
    const { vi } = await import("vitest");
    const { operatorPublicKeyValidator } = await import("../commands/actions/validators/operator");
    const canary = `decoder-canary-${crypto.randomBytes(6).toString("hex")}`;
    // A key value that the base64 decoder cannot read: the decoder throws an
    // error carrying a canary and a path.
    const key: any = {
      length: 120,
      trim: () => key,
      startsWith: () => false,
      replace: () => {
        throw new Error(`${canary} ${path.join(os.homedir(), "x")}`);
      },
    };
    const printed = ["log", "info", "warn", "error", "debug", "trace"].map((name) =>
      vi.spyOn(console as any, name).mockImplementation(() => undefined)
    );
    const write = vi.spyOn(process.stdout, "write");
    const writeErr = vi.spyOn(process.stderr, "write");
    try {
      expect(() => operatorPublicKeyValidator(key)).toThrow(
        "Failed to decode the operator public key. Ensure it's correctly base64 encoded."
      );
      for (const spy of printed) expect(spy).not.toHaveBeenCalled();
      for (const spy of [write, writeErr]) {
        expect(spy.mock.calls.map((c) => String(c[0])).join("")).not.toContain(canary);
      }
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe("publication without hard links and leftover files", () => {
  const ownDirs: string[] = [];
  const dirFor = (prefix: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    ownDirs.push(dir);
    return dir;
  };
  const isTemp = (p: unknown) => typeof p === "string" && p.endsWith(".tmp");
  const isTarget = (target: string) => (p: unknown) =>
    typeof p === "string" && path.resolve(p) === path.resolve(target);
  const failure = (code: string) =>
    Object.assign(new Error(`injected ${code}`), { code });
  const temporaryWarning = (name: string) =>
    `The temporary file ${name} could not be removed from the output folder. It can be deleted.`;
  const incompleteWarning = (name: string) =>
    `The incomplete file ${name} could not be removed from the output folder. Delete it; do not use it.`;

  afterAll(() => {
    for (const dir of ownDirs) fs.rmSync(dir, { recursive: true, force: true });
  });

  // The volume refuses hard links; optionally another writer creates the final name just before
  // this process first creates or replaces it.
  const refuseLinks = async (target: string, collide?: string) => {
    const { vi } = await import("vitest");
    const P: any = fs.promises;
    const real = { link: P.link, rename: P.rename, copyFile: P.copyFile, open: P.open, writeFile: P.writeFile };
    let refused = false;
    let collided = false;
    const before = (dest: unknown) => {
      if (collide !== undefined && refused && !collided && isTarget(target)(dest)) {
        collided = true;
        fs.writeFileSync(target, collide, { flag: "wx" });
      }
    };
    vi.spyOn(P, "link").mockImplementation(async (...args: any[]) => {
      if (isTarget(target)(args[1])) {
        refused = true;
        throw failure("EPERM");
      }
      return real.link.apply(P, args);
    });
    for (const name of ["rename", "copyFile"] as const) {
      vi.spyOn(P, name).mockImplementation(async (...args: any[]) => {
        before(args[1]);
        return (real as any)[name].apply(P, args);
      });
    }
    for (const name of ["open", "writeFile"] as const) {
      vi.spyOn(P, name).mockImplementation(async (...args: any[]) => {
        before(args[0]);
        return (real as any)[name].apply(P, args);
      });
    }
    return { vi, collided: () => collided, refused: () => refused };
  };

  it("writes one complete file when the volume refuses hard links", async () => {
    const dir = dirFor("ssv-keys-nolink-");
    const target = path.join(dir, "keyshares-11.json");
    const { vi, refused } = await refuseLinks(target);
    try {
      await writeFile(target, "complete content");
      expect(refused()).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
    expect(fs.readFileSync(target, "utf8")).toBe("complete content");
    expect(fs.readdirSync(dir)).toEqual(["keyshares-11.json"]);
  });

  it("never replaces a file another writer creates while the fallback publishes", async () => {
    const dir = dirFor("ssv-keys-nolink-race-");
    const target = path.join(dir, "keyshares-12.json");
    const { vi, collided } = await refuseLinks(target, "prior complete file");
    let error: any;
    try {
      await writeFile(target, "new content").catch((e) => (error = e));
      expect(collided()).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
    expect(fs.readFileSync(target, "utf8")).toBe("prior complete file");
    expect(error?.message).toBe(OUTPUT_FILE_EXISTS);
    expect(fs.readdirSync(dir)).toEqual(["keyshares-12.json"]);
  });

  it("reports a temporary file it could not remove after publishing (exit 0 case)", async () => {
    const helper: any = await import("../file.helper");
    const { vi } = await import("vitest");
    const dir = dirFor("ssv-keys-leftover-");
    const target = path.join(dir, "keyshares-13.json");
    const P: any = fs.promises;
    const realUnlink = P.unlink;
    vi.spyOn(P, "unlink").mockImplementation(async (...args: any[]) => {
      if (isTemp(args[0])) throw failure("EACCES");
      return realUnlink.apply(P, args);
    });
    try {
      await writeFile(target, "complete content");
    } finally {
      vi.restoreAllMocks();
    }
    expect(fs.readFileSync(target, "utf8")).toBe("complete content");
    const temps = fs.readdirSync(dir).filter((f) => f.endsWith(".tmp"));
    expect(temps).toHaveLength(1);
    expect(helper.takeLeftovers()).toEqual({ temporary: [temps[0]], incomplete: [] });
    expect(helper.temporaryFileWarning(temps[0])).toBe(temporaryWarning(temps[0]));
    expect(helper.temporaryFileWarning(temps[0])).not.toContain(dir);
    helper.removePendingFiles();
  });

  it("reports a temporary file it could not remove after a failed write", async () => {
    const helper: any = await import("../file.helper");
    const { vi } = await import("vitest");
    const dir = dirFor("ssv-keys-leftover-failed-");
    const target = path.join(dir, "keyshares-14.json");
    const P: any = fs.promises;
    const real = { unlink: P.unlink, link: P.link };
    vi.spyOn(P, "unlink").mockImplementation(async (...args: any[]) => {
      if (isTemp(args[0])) throw failure("EACCES");
      return real.unlink.apply(P, args);
    });
    vi.spyOn(P, "link").mockImplementation(async () => {
      throw failure("EIO");
    });
    let error: any;
    try {
      await writeFile(target, "content").catch((e) => (error = e));
    } finally {
      vi.restoreAllMocks();
    }
    expect(error?.message).toBe(OUTPUT_WRITE_FAILED);
    expect(fs.existsSync(target)).toBe(false);
    const temps = fs.readdirSync(dir).filter((f) => f.endsWith(".tmp"));
    expect(temps).toHaveLength(1);
    expect(helper.takeLeftovers()).toEqual({ temporary: [temps[0]], incomplete: [] });
    helper.removePendingFiles();
  });

  it("reports an incomplete file it could not remove after the fallback write failed", async () => {
    const helper: any = await import("../file.helper");
    const dir = dirFor("ssv-keys-leftover-incomplete-");
    const target = path.join(dir, "keyshares-15.json");
    const P: any = fs.promises;
    const real = { open: P.open, unlink: P.unlink, rename: P.rename };
    const { vi } = await refuseLinks(target);
    // The final name's own write stops half way, and a rename onto the final name fails;
    // removing the final name is refused.
    (P.rename as any).mockImplementation(async (...args: any[]) => {
      if (isTarget(target)(args[1])) throw failure("EIO");
      return real.rename.apply(P, args);
    });
    (P.open as any).mockImplementation(async (...args: any[]) => {
      const handle = await real.open.apply(P, args);
      if (isTarget(target)(args[0])) {
        handle.writeFile = async (data: any) => {
          await fs.promises.appendFile(target, String(data).slice(0, 4));
          throw failure("EIO");
        };
        handle.write = handle.writeFile;
      }
      return handle;
    });
    vi.spyOn(P, "unlink").mockImplementation(async (...args: any[]) => {
      if (isTarget(target)(args[0])) throw failure("EACCES");
      return real.unlink.apply(P, args);
    });
    let error: any;
    try {
      await writeFile(target, "complete content").catch((e) => (error = e));
    } finally {
      vi.restoreAllMocks();
    }
    expect(error?.message).toBe(OUTPUT_WRITE_FAILED);
    expect(fs.readdirSync(dir)).toEqual(["keyshares-15.json"]);
    expect(helper.takeLeftovers()).toEqual({ temporary: [], incomplete: ["keyshares-15.json"] });
    expect(helper.incompleteFileWarning("keyshares-15.json")).toBe(incompleteWarning("keyshares-15.json"));
    // The exit-time retry is best effort; nothing remains registered for removal once retried.
    helper.removePendingFiles();
  });
});

describe("the final name without hard links holds no partial content", () => {
  const ownDirs: string[] = [];
  afterAll(() => {
    for (const dir of ownDirs) fs.rmSync(dir, { recursive: true, force: true });
  });
  const dirFor = (prefix: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    ownDirs.push(dir);
    return dir;
  };
  const same = (target: string) => (p: unknown) =>
    typeof p === "string" && path.resolve(p) === path.resolve(target);
  const failure = (code: string) => Object.assign(new Error(`injected ${code}`), { code });
  const read = (file: string): string | null => {
    try {
      return fs.readFileSync(file, "utf8");
    } catch {
      return null;
    }
  };

  it("never shows part of the file under the final name while it is written", async () => {
    const { vi } = await import("vitest");
    const dir = dirFor("ssv-keys-nolink-partial-");
    const target = path.join(dir, "keyshares-21.json");
    const data = JSON.stringify({ filler: "x".repeat(64 * 1024) });
    const P: any = fs.promises;
    const real = { link: P.link, open: P.open, rename: P.rename, copyFile: P.copyFile };
    const seen: Array<string | null> = [];
    const look = () => seen.push(read(target));
    vi.spyOn(P, "link").mockImplementation(async (...args: any[]) => {
      if (same(target)(args[1])) throw failure("EPERM");
      return real.link.apply(P, args);
    });
    // Every write into a file is split in two, and the final name is looked at in between and
    // around every operation.
    vi.spyOn(P, "open").mockImplementation(async (...args: any[]) => {
      look();
      const handle = await real.open.apply(P, args);
      look();
      const whole = handle.writeFile.bind(handle);
      handle.writeFile = async (content: any, ...rest: any[]) => {
        const text = String(content);
        await whole(text.slice(0, text.length / 2), ...rest);
        look();
        await whole(text.slice(text.length / 2), ...rest);
        look();
      };
      return handle;
    });
    for (const name of ["rename", "copyFile"] as const) {
      vi.spyOn(P, name).mockImplementation(async (...args: any[]) => {
        look();
        const result = await (real as any)[name].apply(P, args);
        look();
        return result;
      });
    }
    try {
      await writeFile(target, data);
    } finally {
      vi.restoreAllMocks();
    }
    expect(read(target)).toBe(data);
    expect(fs.readdirSync(dir)).toEqual(["keyshares-21.json"]);
    const partial = seen.filter((content) => content !== null && content !== "" && content !== data);
    expect(partial.map((content) => content!.length)).toEqual([]);
  });

  it("removes its reservation of the final name when the rename onto it fails", async () => {
    const { vi } = await import("vitest");
    const helper: any = await import("../file.helper");
    const dir = dirFor("ssv-keys-nolink-rename-");
    const target = path.join(dir, "keyshares-22.json");
    const P: any = fs.promises;
    const real = { link: P.link, rename: P.rename };
    let renamed = 0;
    vi.spyOn(P, "link").mockImplementation(async (...args: any[]) => {
      if (same(target)(args[1])) throw failure("EPERM");
      return real.link.apply(P, args);
    });
    vi.spyOn(P, "rename").mockImplementation(async (...args: any[]) => {
      if (same(target)(args[1])) {
        renamed++;
        throw failure("EIO");
      }
      return real.rename.apply(P, args);
    });
    let error: any;
    try {
      await writeFile(target, "complete content").catch((e) => (error = e));
    } finally {
      vi.restoreAllMocks();
    }
    expect(renamed).toBe(1);
    expect(error?.message).toBe(OUTPUT_WRITE_FAILED);
    expect(fs.readdirSync(dir)).toEqual([]);
    expect(helper.takeLeftovers()).toEqual({ temporary: [], incomplete: [] });
  });

  it("never replaces a file another writer creates just before the hard link", async () => {
    const { vi } = await import("vitest");
    const dir = dirFor("ssv-keys-link-race-");
    const target = path.join(dir, "keyshares-23.json");
    const P: any = fs.promises;
    const realLink = P.link;
    vi.spyOn(P, "link").mockImplementation(async (...args: any[]) => {
      if (same(target)(args[1])) fs.writeFileSync(target, "prior complete file", { flag: "wx" });
      return realLink.apply(P, args);
    });
    let error: any;
    try {
      await writeFile(target, "new content").catch((e) => (error = e));
    } finally {
      vi.restoreAllMocks();
    }
    expect(error?.message).toBe(OUTPUT_FILE_EXISTS);
    expect(fs.readFileSync(target, "utf8")).toBe("prior complete file");
    expect(fs.readdirSync(dir)).toEqual(["keyshares-23.json"]);
  });

  it("records the file as written the moment the final name holds it, on either path", async () => {
    const { vi } = await import("vitest");
    const helper: any = await import("../file.helper");
    for (const linkFree of [false, true]) {
      const dir = dirFor("ssv-keys-published-");
      const target = path.join(dir, `keyshares-${linkFree ? 25 : 24}.json`);
      const P: any = fs.promises;
      const real = { link: P.link, rename: P.rename, unlink: P.unlink };
      // Whether the final name holds the complete file, and what was recorded, at the first
      // operation after publication.
      let atNext: { complete: boolean; recorded: unknown } | undefined;
      const next = () => {
        if (atNext === undefined && read(target) === "complete content") {
          atNext = { complete: true, recorded: helper.publishedFile() };
        }
      };
      vi.spyOn(P, "link").mockImplementation(async (...args: any[]) => {
        if (linkFree && same(target)(args[1])) throw failure("EPERM");
        return real.link.apply(P, args);
      });
      vi.spyOn(P, "rename").mockImplementation(async (...args: any[]) => real.rename.apply(P, args));
      vi.spyOn(P, "unlink").mockImplementation(async (...args: any[]) => {
        next();
        return real.unlink.apply(P, args);
      });
      try {
        await writeFile(target, "complete content");
      } finally {
        vi.restoreAllMocks();
      }
      next();
      expect(read(target)).toBe("complete content");
      expect(helper.publishedFile()).toBe(target);
      expect(atNext?.recorded).toBe(target);
    }
  });
});
