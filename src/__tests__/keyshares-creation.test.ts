import { spawn } from "child_process";
import { describe, it, expect, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";

// Values a node uses for each network; the CLI itself holds none of them.
const NETWORKS = {
  hoodi: {
    chainId: 560048,
    contractAddress: "0x58410Bef803ECd7E63B23664C586A6DB72DAf59c",
  },
  "hoodi-stage": {
    chainId: 560048,
    contractAddress: "0xc07B3E9671f884FDa67E1e7D43d952E0e1369fd8",
  },
} as const;
type Network = keyof typeof NETWORKS;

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
const password = "123123123";

// 96 bytes of signature plus 400 bytes per operator.
const sharesDataLength = (operators: number) => 96 + 400 * operators;

const runCli = (args: string[]) =>
  new Promise<{ stdout: string; stderr: string; exitCode: number | null }>(
    (resolve, reject) => {
      const child = spawn("node", args, {
        stdio: ["pipe", "pipe", "pipe"],
        cwd: path.join(__dirname, "../.."),
      });

      let stdout = "";
      let stderr = "";

      child.stdout?.on("data", (data) => {
        stdout += data.toString();
      });

      child.stderr?.on("data", (data) => {
        stderr += data.toString();
      });

      // Set a timeout to avoid hanging tests
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`CLI process timed out\n${stdout}\n${stderr}`));
      }, 60_000);

      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ stdout, stderr, exitCode: code });
      });

      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
    }
  );

const readSingleKeysharesFile = (outputDir: string) => {
  const files = fs.readdirSync(outputDir);
  expect(files).toHaveLength(1);
  expect(files[0]).toMatch(/^keyshares-\d+\.json$/);
  return JSON.parse(fs.readFileSync(path.join(outputDir, files[0]), "utf8"));
};

const expectKeysharesFor = (
  content: any,
  network: Network,
  ownerNonce: number
) => {
  expect(Object.keys(content).sort()).toEqual(["createdAt", "shares", "version"]);
  expect(content.version).toBe("v2.0.0");
  expect(typeof content.createdAt).toBe("string");
  expect(content.shares).toHaveLength(1);

  const [item] = content.shares;
  expect(Object.keys(item).sort()).toEqual(["data", "payload"]);
  expect(Object.keys(item.data).sort()).toEqual([
    "chainId",
    "contractAddress",
    "operators",
    "ownerAddress",
    "ownerNonce",
    "publicKey",
  ]);
  expect(Object.keys(item.payload).sort()).toEqual([
    "operatorIds",
    "publicKey",
    "sharesData",
  ]);

  expect(item.data.chainId).toBe(NETWORKS[network].chainId);
  expect(item.data.contractAddress).toBe(NETWORKS[network].contractAddress);
  expect(item.data.ownerAddress).toBe(checksummedOwner);
  expect(item.data.ownerNonce).toBe(ownerNonce);
  expect(item.data.publicKey).toBe(keystorePublicKey);
  expect(item.payload.publicKey).toBe(keystorePublicKey);

  // Ascending IDs, each paired with its key exactly as it was given.
  const expectedOperators = operatorIds
    .map((id, index) => ({ id, operatorKey: operatorKeys[index] }))
    .sort((a, b) => a.id - b.id);
  expect(item.data.operators).toEqual(expectedOperators);
  expect(item.payload.operatorIds).toEqual(expectedOperators.map((o) => o.id));

  expect(item.payload.sharesData).toMatch(/^0x(?:[0-9a-fA-F]{2})+$/);
  expect((item.payload.sharesData.length - 2) / 2).toBe(
    sharesDataLength(operatorIds.length)
  );
};

describe("Keyshares Creation", async () => {
  const outputDir = path.join(__dirname, "output");

  await new Promise<void>((resolve, reject) => {
    const buildProcess = spawn("pnpm", ["build"], {
      stdio: ["pipe", "pipe", "pipe"],
      cwd: path.join(__dirname, "../.."),
      shell: true,
    });

    let buildStdout = "";
    let buildStderr = "";

    buildProcess.stdout?.on("data", (data) => {
      buildStdout += data.toString();
      console.log(`Build: ${data.toString().trim()}`);
    });

    buildProcess.stderr?.on("data", (data) => {
      buildStderr += data.toString();
      console.error(`Build Error: ${data.toString().trim()}`);
    });

    buildProcess.on("close", (code) => {
      if (code === 0) {
        console.log("Build completed successfully");
        resolve();
      } else {
        reject(
          new Error(
            `Build failed with exit code ${code}\nStdout: ${buildStdout}\nStderr: ${buildStderr}`
          )
        );
      }
    });

    buildProcess.on("error", (error) => {
      reject(new Error(`Build process error: ${error.message}`));
    });
  });

  afterEach(async () => {
    // Clean up - remove output directory after each test
    if (fs.existsSync(outputDir)) {
      fs.rmSync(outputDir, { recursive: true, force: true });
    }
  });

  const cliPath = path.join(__dirname, "../../dist/cli.js");
  const interactiveCliPath = path.join(__dirname, "../../dist/cli-interactive.js");

  const longFlags = (ownerNonce: number) => [
    `--keystore=${keystorePath}`,
    `--password=${password}`,
    `--operator-ids=${operatorIds.join(",")}`,
    `--operator-keys=${operatorKeys.join(",")}`,
    `--owner-address=${ownerAddress}`,
    `--owner-nonce=${ownerNonce}`,
    `--output-folder=${outputDir}`,
  ];

  const cases: Array<{
    name: string;
    network: Network;
    ownerNonce: number;
    args: (nonce: number) => string[];
  }> = [
    {
      name: "command line, hoodi",
      network: "hoodi",
      ownerNonce: 1,
      args: (nonce) => [cliPath, "shares", "--network=hoodi", ...longFlags(nonce)],
    },
    {
      name: "command line, hoodi-stage, nonce above 65535",
      network: "hoodi-stage",
      ownerNonce: 65536,
      args: (nonce) => [cliPath, "shares", "--network=hoodi-stage", ...longFlags(nonce)],
    },
    {
      name: "command line, short flags",
      network: "hoodi",
      ownerNonce: 7,
      args: (nonce) => [
        cliPath,
        "shares",
        "-nw",
        "hoodi",
        "-ks",
        keystorePath,
        "-ps",
        password,
        "-oids",
        operatorIds.join(","),
        "-oks",
        operatorKeys.join(","),
        "-oa",
        ownerAddress,
        "-on",
        String(nonce),
        "-of",
        outputDir,
      ],
    },
    {
      name: "interactive with pre-filled flags, hoodi-stage",
      network: "hoodi-stage",
      ownerNonce: 1,
      args: (nonce) => [interactiveCliPath, "--network=hoodi-stage", ...longFlags(nonce)],
    },
    {
      name: "interactive with pre-filled short network flag, hoodi",
      network: "hoodi",
      ownerNonce: 65535,
      args: (nonce) => [interactiveCliPath, ...longFlags(nonce), "-nw=hoodi"],
    },
  ];

  for (const testCase of cases) {
    it(`should create a keyshares file for the selected network (${testCase.name})`, async () => {
      // Ensure output directory exists
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      const result = await runCli(testCase.args(testCase.ownerNonce));

      // Check that the command executed successfully
      expect(result.exitCode, result.stderr).toBe(0);
      expect(result.stdout).toContain("Key distribution successful");

      const content = readSingleKeysharesFile(outputDir);
      expectKeysharesFor(content, testCase.network, testCase.ownerNonce);
    }, 180_000); // 3 minutes timeout for the test
  }
});
