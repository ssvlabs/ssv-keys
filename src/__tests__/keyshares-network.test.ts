import { spawn, ChildProcessWithoutNullStreams } from "child_process";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import forge from "node-forge";
import prompts from "prompts";
import { createShares } from "@ssv-labs/ssv-sdk/keys";

import networkArgument, {
  NETWORK_BINDING,
  NETWORK_MAINNET_REFUSAL,
  NETWORK_MISSING_VALUE,
  NETWORK_REFUSAL,
  NETWORK_REPEATED,
  NETWORK_ABBREVIATED,
  NetworkSelectionError,
  SUPPORTED_NETWORKS,
  parseNetwork,
  parseNetworkSelection,
} from "../commands/actions/arguments/network";
import { KeySharesAction } from "../commands/actions/KeySharesAction";
import { SSVKeysCommand } from "../commands/SSVKeysCommand";
import {
  ARGUMENTS_REFUSAL,
  abbreviates,
  pairedCountsRefusal,
  publicParserError,
} from "../commands/BaseCommand";
import {
  operatorIdsArgument,
  operatorPublicKeysArgument,
  ownerNonceArgument,
} from "../commands/actions/arguments";
import {
  operatorPublicKeyValidator,
  refuseRepeatedOperatorKeys,
} from "../commands/actions/validators";
import {
  OWNER_NONCE_REFUSAL,
  parseOperatorId,
  parseOperatorIdList,
  parseOwnerNonce,
} from "../commands/actions/validators/whole-number";

const FIXED_MESSAGES = [
  NETWORK_REFUSAL,
  NETWORK_MAINNET_REFUSAL,
  NETWORK_MISSING_VALUE,
  NETWORK_REPEATED,
];

const BINDING_RE =
  /valid only for the selected network, owner address and owner nonce/;

const HOODI_CONTRACT = "0x80b1D93D1b27d0C2f6Bf11F8A29337537De575d2";
const HOODI_STAGE_CONTRACT = "0xA1563c18f5d95E82c5BA0512416722EA8243Ae27";

// Deterministic generator so every run sweeps the same inputs.
const SEED = 20261210;
const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const FIXED_REFUSED = [
  "",
  " ",
  "mainnet",
  "Mainnet",
  "MAINNET",
  " mainnet",
  "sepolia",
  "holesky",
  "hoodi ",
  " hoodi",
  "hoodi\t",
  "hoodi\n",
  "Hoodi",
  "HOODI",
  "hoodi-Stage",
  "Hoodi-Stage",
  "hoodi_stage",
  "hoodistage",
  "hoodi stage",
  "hoodi-stage ",
  "hoodi,hoodi-stage",
  "hoodi=hoodi",
  "hoodi-stage=1",
  "undefined",
  "null",
  "0",
  "1",
  "560048",
  "hοodi", // Greek omicron
  "hoodi​", // zero-width space
  " hoodi", // no-break space
  "ｈoodi", // fullwidth h
];

const generateRefused = (count: number): string[] => {
  const random = mulberry32(SEED);
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(random() * items.length)];
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789-_. \tHOODISTAGE";
  const bases = ["hoodi", "hoodi-stage", "mainnet"];
  const out: string[] = [];
  while (out.length < count) {
    let value = pick(bases);
    const steps = 1 + Math.floor(random() * 3);
    for (let i = 0; i < steps; i++) {
      const at = Math.floor(random() * (value.length + 1));
      switch (Math.floor(random() * 5)) {
        case 0: // flip the case of one letter
          if (value.length > 0) {
            const k = Math.min(at, value.length - 1);
            const c = value[k];
            const flipped =
              c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase();
            value = value.slice(0, k) + flipped + value.slice(k + 1);
          }
          break;
        case 1: // insert a character
          value = value.slice(0, at) + pick(alphabet.split("")) + value.slice(at);
          break;
        case 2: // delete a character
          value = value.slice(0, at) + value.slice(at + 1);
          break;
        case 3: // surrounding whitespace
          value = random() < 0.5 ? ` ${value}` : `${value} `;
          break;
        default: // repeat a part
          value = value + value.slice(0, at);
      }
    }
    if (!(SUPPORTED_NETWORKS as readonly string[]).includes(value)) {
      out.push(value);
    }
  }
  return out;
};

const GENERATED_REFUSED = generateRefused(200);

describe("network selection rule", () => {
  it("supports exactly hoodi and hoodi-stage", () => {
    expect([...SUPPORTED_NETWORKS]).toEqual(["hoodi", "hoodi-stage"]);
    expect(parseNetwork("hoodi")).toBe("hoodi");
    expect(parseNetwork("hoodi-stage")).toBe("hoodi-stage");
  });

  it("every fixed refusal names both supported networks", () => {
    for (const message of FIXED_MESSAGES) {
      expect(message).toContain("hoodi");
      expect(message).toContain("hoodi-stage");
    }
    expect(NETWORK_MAINNET_REFUSAL).toContain("ssv-keys v2.0.0");
    expect(NETWORK_MAINNET_REFUSAL).toMatch(/does not support mainnet/);
    expect(NETWORK_BINDING).toMatch(BINDING_RE);
  });

  it("refuses fixed and seeded values with a fixed message", () => {
    expect(GENERATED_REFUSED.length).toBe(200);
    expect(new Set(GENERATED_REFUSED).size).toBeGreaterThan(150);
    for (const value of [...FIXED_REFUSED, ...GENERATED_REFUSED]) {
      let caught: unknown;
      try {
        parseNetwork(value);
      } catch (error) {
        caught = error;
      }
      expect(caught, JSON.stringify(value)).toBeInstanceOf(
        NetworkSelectionError
      );
      const message = (caught as Error).message;
      expect(FIXED_MESSAGES, JSON.stringify(value)).toContain(message);
      if (value.trim().toLowerCase() === "mainnet") {
        expect(message).toBe(NETWORK_MAINNET_REFUSAL);
      }
    }
  });

  it("refuses values that are not strings", () => {
    for (const value of [undefined, null, 0, 560048, true, {}, ["hoodi"], () => "hoodi"]) {
      expect(() => parseNetwork(value)).toThrow(NetworkSelectionError);
    }
    expect(() => parseNetwork(undefined)).toThrow(NETWORK_MISSING_VALUE);
  });

  it("accepts exactly one selection", () => {
    expect(parseNetworkSelection(["hoodi"])).toBe("hoodi");
    expect(parseNetworkSelection(["hoodi-stage"])).toBe("hoodi-stage");
    expect(() => parseNetworkSelection(undefined)).toThrow(NETWORK_MISSING_VALUE);
    expect(() => parseNetworkSelection([])).toThrow(NETWORK_MISSING_VALUE);
    expect(() => parseNetworkSelection(["hoodi", "hoodi"])).toThrow(NETWORK_REPEATED);
    expect(() => parseNetworkSelection(["hoodi", "hoodi-stage"])).toThrow(NETWORK_REPEATED);
    expect(() => parseNetworkSelection(["Hoodi"])).toThrow(NETWORK_REFUSAL);
    expect(() => parseNetworkSelection(["mainnet"])).toThrow(NETWORK_MAINNET_REFUSAL);
    expect(() => parseNetworkSelection("hoodi")).toThrow(NetworkSelectionError);
  });
});

describe("network argument", () => {
  it("is --network / -nw, required, without a default", () => {
    expect(networkArgument.arg1).toBe("-nw");
    expect(networkArgument.arg2).toBe("--network");
    expect(networkArgument.options.required).toBe(true);
    expect("default" in networkArgument.options).toBe(false);
    expect("initial" in networkArgument.interactive.options).toBe(false);
    const help = networkArgument.options.help.replace(/\s+/g, " ");
    expect(help).toContain("hoodi");
    expect(help).toContain("hoodi-stage");
    expect(help).toMatch(BINDING_RE);
  });

  it("prompt offers only the exact names and requires a choice", () => {
    const interactive = networkArgument.interactive;
    expect(interactive.required).toBe(true);
    expect(interactive.options.type).toBe("select");
    const message = interactive.options.message.replace(/\s+/g, " ");
    expect(message).toContain("hoodi");
    expect(message).toContain("hoodi-stage");
    expect(message).toMatch(BINDING_RE);
    const choices = interactive.options.choices as Array<{
      title: string;
      value: string;
      disabled?: boolean;
    }>;
    const selectable = choices.filter((choice) => !choice.disabled);
    expect(selectable.map((choice) => choice.value)).toEqual([
      "hoodi",
      "hoodi-stage",
    ]);
    expect(selectable.map((choice) => choice.title)).toEqual([
      "hoodi",
      "hoodi-stage",
    ]);
    // The highlighted entry when the prompt opens cannot be submitted.
    expect(choices[0].disabled).toBe(true);
    expect(interactive.options.validate("hoodi")).toBe(true);
    expect(interactive.options.validate("hoodi-stage")).toBe(true);
    for (const value of [...FIXED_REFUSED, ...GENERATED_REFUSED.slice(0, 20)]) {
      expect(FIXED_MESSAGES).toContain(interactive.options.validate(value));
    }
  });

  it("checks a pre-filled value as given", () => {
    const check = networkArgument.interactive.validatePrefill;
    expect(() => check(["hoodi"])).not.toThrow();
    expect(() => check(["hoodi-stage"])).not.toThrow();
    expect(() => check([undefined])).toThrow(NETWORK_MISSING_VALUE);
    expect(() => check([""])).toThrow(NETWORK_MISSING_VALUE);
    expect(() => check(["hoodi "])).toThrow(NETWORK_REFUSAL);
    expect(() => check(["undefined"])).toThrow(NETWORK_REFUSAL);
    expect(() => check(["hoodi", "hoodi"])).toThrow(NETWORK_REPEATED);
  });

  it("is asked before the keystore password and keeps the other arguments", () => {
    const names = KeySharesAction.options.arguments.map(
      (argument: any) => `${argument.arg1} ${argument.arg2}`
    );
    expect(names).toContain("-nw --network");
    for (const existing of [
      "-ks --keystore",
      "-ps --password",
      "-oids --operator-ids",
      "-oks --operator-keys",
      "-of --output-folder",
      "-oa --owner-address",
      "-on --owner-nonce",
    ]) {
      expect(names).toContain(existing);
    }
    expect(names.indexOf("-nw --network")).toBeLessThan(
      names.indexOf("-ps --password")
    );
  });
});

// ---------------------------------------------------------------------------
// Owner nonce and operator ID values, in every mode
// ---------------------------------------------------------------------------

const MAX_SAFE = Number.MAX_SAFE_INTEGER;

describe("owner nonce value", () => {
  it("accepts every form Number reads as a nonnegative safe integer", () => {
    const accepted: Array<[string, number]> = [
      ["0", 0],
      ["29", 29],
      ["0029", 29],
      ["+29", 29],
      ["1e3", 1000],
      ["0x10", 16],
      [" 29 ", 29],
      ["65536", 65536],
      [String(MAX_SAFE), MAX_SAFE],
    ];
    for (const [raw, nonce] of accepted) {
      expect(parseOwnerNonce(raw), raw).toBe(nonce);
    }
  });

  it("refuses empty, blank, fractional, negative, non-finite and unsafe values", () => {
    for (const raw of [
      "",
      " ",
      "\t",
      "-1",
      "-29",
      "0.25",
      "1.5",
      "NaN",
      "Infinity",
      "-Infinity",
      String(MAX_SAFE + 1),
      "1e16",
      "abc",
      "29x",
      "1_000",
      undefined,
      null,
      29,
    ]) {
      expect(() => parseOwnerNonce(raw), String(raw)).toThrow(
        OWNER_NONCE_REFUSAL
      );
    }
  });
});

describe("operator ID value", () => {
  it("accepts positive whole numbers written in decimal digits", () => {
    expect(parseOperatorId("2847", 0)).toBe(2847);
    expect(parseOperatorId(" 2847 ", 0)).toBe(2847);
    expect(parseOperatorId(String(MAX_SAFE), 0)).toBe(MAX_SAFE);
    // Leading zeros name the same ID, as in earlier versions.
    expect(parseOperatorId("02847", 0)).toBe(2847);
    expect(parseOperatorId("0001", 0)).toBe(1);
    expect(parseOperatorIdList("1007,1002,1013,1001")).toEqual([
      1007, 1002, 1013, 1001,
    ]);
  });

  it("refuses any other written form before converting it", () => {
    for (const raw of [
      "2847x",
      "2.847e3",
      "2847.00000000000001",
      "2847.5",
      "2847.0",
      "0",
      "00",
      "000",
      "-4",
      "+4",
      "0x10",
      "1e3",
      "",
      " ",
      String(MAX_SAFE + 1),
      String(MAX_SAFE + 2),
    ]) {
      expect(() => parseOperatorId(raw, 2), raw).toThrow(
        "Invalid operator ID at position 2"
      );
    }
    expect(() => parseOperatorIdList("1007,1002,1007,1001")).toThrow(
      "Duplicate operator ID at position 2"
    );
  });
});

// ---------------------------------------------------------------------------
// Pre-filled interactive arguments: read exactly as the command line gives them
// ---------------------------------------------------------------------------

describe("pre-filled arguments", () => {
  const SENTINEL = "zq-sentinel-zq";
  // One valid value per registered argument, each with "=" or spaces inside.
  const SAMPLES: Record<string, string> = {
    "--network": "hoodi-stage",
    "--keystore": "/keystores/a=b.json",
    "--password": " pass=word== ",
    "--operator-ids": "1007,1002,1013,1001",
    "--operator-keys": "QUJD==,REVG=,R0hJ,SktM",
    "--output-folder": "/out=put/",
    "--owner-address": "0x81592c3DE184A3E2c0DCB5a261BC107Bfa91f494",
    "--owner-nonce": "0x10",
  };
  const OTHER: Record<string, string> = {
    "--network": "hoodi",
    "--keystore": "/keystores/other.json",
    "--password": "other",
    "--operator-ids": "1,2,3,4",
    "--operator-keys": "a,b,c,d",
    "--output-folder": "/other/",
    "--owner-address": "0xe04EbF69b87DB5cDA943d0f50d9B2426BE12D1fb",
    "--owner-nonce": "7",
  };
  const args: any[] = KeySharesAction.options.arguments;
  const key = (arg2: string) => arg2.slice(2).replace(/-/g, "_");

  const prefill = (tokens: string[]): Record<string, any> => {
    const saved = process.argv;
    process.argv = [saved[0], "cli-interactive.js", ...tokens];
    try {
      return new SSVKeysCommand(true).prefillFromArguments("shares");
    } finally {
      process.argv = saved;
    }
  };
  const refused = (tokens: string[]): string => {
    try {
      prefill(tokens);
    } catch (error: any) {
      return String(error?.message);
    }
    throw new Error(`accepted: ${JSON.stringify(tokens)}`);
  };

  it("has a sample for every registered argument", () => {
    expect(args.map((argument) => argument.arg2).sort()).toEqual(
      Object.keys(SAMPLES).sort()
    );
  });

  it("keeps every value exactly as written after the first '=', in both forms", () => {
    for (const argument of args) {
      for (const flag of [argument.arg1, argument.arg2]) {
        const value = SAMPLES[argument.arg2];
        expect(prefill([`${flag}=${value}`])[key(argument.arg2)], flag).toBe(
          value
        );
      }
    }
    const all = prefill(args.map((a) => `${a.arg2}=${SAMPLES[a.arg2]}`));
    for (const argument of args) {
      expect(all[key(argument.arg2)]).toBe(SAMPLES[argument.arg2]);
    }
  });

  it("refuses malformed or unrecognized names, alone or next to a valid one, without reading their value", () => {
    for (const argument of args) {
      const { arg1, arg2 } = argument;
      const variants = [
        `${arg2} =${SENTINEL}`,
        `${arg2}\t=${SENTINEL}`,
        ` ${arg2}=${SENTINEL}`,
        `${arg2.toUpperCase()}=${SENTINEL}`,
        `${arg1.toUpperCase()}=${SENTINEL}`,
        `-- ${arg2.slice(2)}=${SENTINEL}`,
        `-${arg2}=${SENTINEL}`,
        `${arg2}-=${SENTINEL}`,
        `${arg2.slice(1)}=${SENTINEL}`,
        `${arg1} =${SENTINEL}`,
      ];
      const underscored = `--${arg2.slice(2).replace(/-/g, "_")}`;
      if (underscored !== arg2) variants.push(`${underscored}=${SENTINEL}`);
      for (const token of variants) {
        const valid = `${arg2}=${SAMPLES[arg2]}`;
        for (const tokens of [[token], [valid, token], [token, valid]]) {
          const message = refused(tokens);
          expect(message, JSON.stringify(tokens)).not.toContain(SENTINEL);
        }
      }
    }
    for (const tokens of [["extra"], [SENTINEL], ["--", SENTINEL], ["shares"]]) {
      expect(refused(tokens)).not.toContain(SENTINEL);
    }
  });

  it("refuses a flag without a value in both forms", () => {
    for (const argument of args) {
      for (const flag of [argument.arg1, argument.arg2]) {
        refused([flag]);
        refused([flag, SAMPLES[argument.arg2]]);
      }
    }
  });

  it("refuses a flag given again with a different value", () => {
    for (const argument of args) {
      const { arg1, arg2 } = argument;
      refused([`${arg2}=${SAMPLES[arg2]}`, `${arg1}=${OTHER[arg2]}`]);
      refused([`${arg1}=${OTHER[arg2]}`, `${arg2}=${SAMPLES[arg2]}`]);
      refused([`${arg2}=${SAMPLES[arg2]}`, `${arg2}=${OTHER[arg2]}`]);
      const same = [`${arg2}=${SAMPLES[arg2]}`, `${arg1}=${SAMPLES[arg2]}`];
      if (arg2 === "--network") {
        expect(refused(same)).toBe(NETWORK_REPEATED);
      } else {
        expect(prefill(same)[key(arg2)]).toBe(SAMPLES[arg2]);
      }
    }
  });

  it("checks owner nonce and operator IDs as written, before any conversion", () => {
    for (const raw of ["29", "0029", "+29", "1e3", "0x10", String(MAX_SAFE)]) {
      expect(prefill([`--owner-nonce=${raw}`]).owner_nonce).toBe(raw);
      expect(prefill([`-on=${raw}`]).owner_nonce).toBe(raw);
    }
    for (const raw of ["", " ", "-1", "0.25", "Infinity", "NaN", String(MAX_SAFE + 1)]) {
      expect(refused([`--owner-nonce=${raw}`])).toBe(OWNER_NONCE_REFUSAL);
    }
    expect(prefill(["--operator-ids=02847,1002,1013,1001"]).operator_ids).toBe(
      "02847,1002,1013,1001"
    );
    for (const raw of ["2847x", "2.847e3", "2847.00000000000001", "0", "00", "-4", "+4", ""]) {
      expect(refused([`--operator-ids=${raw},1002,1013,1001`])).toContain(
        "Invalid operator ID at position 0"
      );
      expect(refused([`-oids=1007,${raw},1013,1001`])).toContain(
        "Invalid operator ID at position 1"
      );
    }
    expect(refused(["--operator-ids=1007,1002,1007,1001"])).toContain(
      "Duplicate operator ID at position 2"
    );
  });

  it("refuses pre-filled operator IDs and keys of different counts", () => {
    const ids4 = "1007,1002,1013,1001";
    const keys4 = "QUJD==,REVG=,R0hJ,SktM";
    const paired = pairedCountsRefusal(["--operator-ids", "--operator-keys"]);
    expect(refused([`--operator-ids=${ids4}`, `--operator-keys=${keys4},TU5P`])).toBe(paired);
    expect(refused([`-oks=${keys4},TU5P`, `-oids=${ids4}`])).toBe(paired);
    expect(refused([`--operator-ids=${ids4},1004`, `--operator-keys=${keys4}`])).toBe(paired);
    const both = prefill([`--operator-ids=${ids4}`, `--operator-keys=${keys4}`]);
    expect([both.operator_ids, both.operator_keys]).toEqual([ids4, keys4]);
  });

  it("passes each pre-filled operator ID to its prompt as the number written", () => {
    const command = new SSVKeysCommand(true);
    const values = prefill(["--operator-ids=1007, 1002,1013,9007199254740991"]);
    const ids = args.find((a) => a.arg2 === "--operator-ids");
    const prompt = command.getPromptOptions(ids);
    const seen: unknown[] = [];
    for (let index = 0; index < 4; index++) {
      command.prefillFromArrayData(index, ids, prompt, values);
      seen.push((prompts as any)._override?.operator_ids);
    }
    expect(seen).toEqual([1007, 1002, 1013, MAX_SAFE]);
  });
});

// ---------------------------------------------------------------------------
// Command line names and parser messages
// ---------------------------------------------------------------------------

describe("names the command line parser would complete", () => {
  it("treats every shortened --network and -nw as an abbreviation", () => {
    for (let length = 3; length < "--network".length; length++) {
      const prefix = "--network".slice(0, length);
      expect(abbreviates(prefix, "--network"), prefix).toBe(true);
      expect(abbreviates(`${prefix}=hoodi`, "--network"), prefix).toBe(true);
    }
    expect(abbreviates("-n", "-nw")).toBe(true);
  });

  it("leaves exact names, other flags and other tokens alone", () => {
    for (const token of [
      "--network",
      "--network=hoodi",
      "-nw",
      "-nw=hoodi",
      "--",
      "--=hoodi",
      "--networks=hoodi",
      "--network =hoodi",
      "--owner-n=5",
      "--o=5",
      "-nwhoodi",
      "-n=hoodi",
      "hoodi",
    ]) {
      expect(
        abbreviates(token, "--network") || abbreviates(token, "-nw"),
        token
      ).toBe(false);
    }
  });

  it("is required in full only for the network", () => {
    const strict = KeySharesAction.options.arguments
      .filter((argument: any) => argument.abbreviationRefusal)
      .map((argument: any) => argument.arg2);
    expect(strict).toEqual(["--network"]);
    expect(networkArgument.abbreviationRefusal).toBe(NETWORK_ABBREVIATED);
    expect(NETWORK_ABBREVIATED).toContain("hoodi-stage");
  });

  it("parser errors never repeat a command line token", () => {
    for (const message of [
      "unrecognized arguments: --network =zq-sentinel-zq",
      "ambiguous option: --o=zq-sentinel-zq could match --operator-ids, --operator-keys",
      "argument -h/--help: ignored explicit argument 'zq-sentinel-zq'",
      "argument action: invalid choice: 'zq-sentinel-zq' (choose from 'shares')",
    ]) {
      expect(publicParserError(message)).toBe(ARGUMENTS_REFUSAL);
    }
    const required = "the following arguments are required: -nw/--network";
    expect(publicParserError(required)).toBe(required);
  });
});

describe("typed owner nonce and operator ID", () => {
  it("are asked as text", () => {
    expect(ownerNonceArgument.interactive.options.type).toBe("text");
    expect(operatorIdsArgument.interactive.options.type).toBe("text");
  });

  it("the typed owner nonce is checked by the command line rule", () => {
    const validate = ownerNonceArgument.interactive.options.validate;
    for (const raw of ["29", "0029", "+29", "1e3", "0x10", String(MAX_SAFE)]) {
      expect(validate(raw), raw).toBe(true);
    }
    for (const raw of ["", " ", "2.9", "-29", "abc", "1e3x", String(MAX_SAFE + 1)]) {
      expect(validate(raw), raw).toBe(OWNER_NONCE_REFUSAL);
    }
  });

  it("the typed operator ID is checked by the command line rule", () => {
    const validate = operatorIdsArgument.interactive.options.validate;
    for (const raw of ["2847x", "2847.5", "2.847e3", "0", "00", "-4", "+4", "0x10", ""]) {
      expect(validate(raw), raw).toBe("Invalid operator ID format");
    }
    expect(validate("0424242")).toBe(true);
    // The leading zeros named 424242, which is now used.
    expect(validate("424242")).toBe("This operator ID is already used");
    expect(validate(" 535353 ")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// One operator key for one operator
// ---------------------------------------------------------------------------

// A new operator key in the usual form (base64 of the PEM text), and the same
// key written in other ways that share creation reads as that key.
const newOperatorKey = () => {
  const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const body = (publicKey.export({ type: "spki", format: "der" }) as Buffer)
    .toString("base64");
  const pemOf = (content: string, width: number) =>
    [
      "-----BEGIN RSA PUBLIC KEY-----",
      ...(content.match(new RegExp(`.{1,${width}}`, "g")) || []),
      "-----END RSA PUBLIC KEY-----",
    ].join("\n");
  const pem = pemOf(body, 64);
  const pkcs1 = (publicKey.export({ type: "pkcs1", format: "pem" }) as string).trim();
  const base64 = (text: string) => Buffer.from(text).toString("base64");
  // The same key with one more element inside its RSA structure, nested
  // `depth` levels deep. Key readers differ in how deep they follow it.
  const nested = (depth: number) => {
    const { asn1, util } = forge;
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
    const content = asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
      (read("spki").value as forge.asn1.Asn1[])[0],
      asn1.create(
        asn1.Class.UNIVERSAL,
        asn1.Type.BITSTRING,
        false,
        String.fromCharCode(0) + asn1.toDer(rsa).getBytes()
      ),
    ]);
    const nestedBody = Buffer.from(asn1.toDer(content).getBytes(), "binary").toString("base64");
    return base64(`${pemOf(nestedBody, 64)}\n`);
  };
  return {
    key: base64(`${pem}\n`),
    nested,
    sameKeyWrittenOtherwise: {
      "surrounding spaces": ` ${base64(`${pem}\n`)} `,
      "no final line break": base64(pem),
      "other line length": base64(`${pemOf(body, 76)}\n`),
      "PEM text": pem,
      "PKCS#1 content": base64(`${pkcs1}\n`),
      "PKCS#1 PEM text": pkcs1,
    } as Record<string, string>,
  };
};

describe("one operator key for one operator", () => {
  const refusal = (position: number) =>
    `Duplicate operator key at position ${position}: each operator key can be used once`;
  const operators = [newOperatorKey(), newOperatorKey(), newOperatorKey(), newOperatorKey()];
  const keys = operators.map((operator) => operator.key);

  it("accepts keys that all differ", () => {
    expect(() => refuseRepeatedOperatorKeys(keys)).not.toThrow();
  });

  it("refuses a key given again as the same text", () => {
    expect(() => refuseRepeatedOperatorKeys([keys[0], keys[0], keys[0], keys[0]])).toThrow(
      refusal(1)
    );
    expect(() => refuseRepeatedOperatorKeys([keys[0], keys[1], keys[2], keys[1]])).toThrow(
      refusal(3)
    );
  });

  it("refuses a key given again in another encoding", () => {
    for (const [name, other] of Object.entries(operators[1].sameKeyWrittenOtherwise)) {
      expect(other, name).not.toBe(keys[1]);
      expect(() => refuseRepeatedOperatorKeys([keys[0], keys[1], other, keys[3]]), name).toThrow(
        refusal(2)
      );
      expect(() => refuseRepeatedOperatorKeys([other, keys[0], keys[3], keys[1]]), name).toThrow(
        refusal(3)
      );
    }
  });

  it("never repeats a key in the refusal", () => {
    let message = "";
    try {
      refuseRepeatedOperatorKeys([keys[0], keys[1], keys[2], keys[2]]);
    } catch (error: any) {
      message = error.message;
    }
    expect(message).toBe(refusal(3));
  });

  const unreadable = (position: number) =>
    `Invalid operator key at position ${position}: the key cannot be read as an RSA public key`;

  it("refuses a value that cannot be read as a key, before any comparison", () => {
    expect(() => refuseRepeatedOperatorKeys(["a", "b", "c", "d"])).toThrow(unreadable(0));
    expect(() => refuseRepeatedOperatorKeys([keys[0], keys[1], "not-a-key", keys[3]])).toThrow(
      unreadable(2)
    );
    expect(() => refuseRepeatedOperatorKeys([keys[0], keys[1], keys[2], ""])).toThrow(
      unreadable(3)
    );
  });

  it("refuses a key again when it is nested as deep as the tool's reader follows", () => {
    expect(() =>
      refuseRepeatedOperatorKeys([keys[0], operators[0].nested(100), keys[2], keys[3]])
    ).toThrow(refusal(1));
  });

  it("refuses a key nested deeper than the tool's reader follows, alone or as a repeat", () => {
    for (const depth of [254, 300]) {
      const deep = operators[0].nested(depth);
      expect(() => refuseRepeatedOperatorKeys([keys[0], deep, keys[2], keys[3]]), `${depth}`).toThrow(
        unreadable(1)
      );
      expect(() => refuseRepeatedOperatorKeys([deep, keys[1], keys[2], keys[3]]), `${depth}`).toThrow(
        unreadable(0)
      );
    }
  });

  it("share creation refuses the same key again, read by its own reader", async () => {
    const create = (operatorKeys: string[]) =>
      createShares({
        validatorSecretKey: `0x${"01".repeat(32)}`,
        operators: operatorKeys.map((operatorKey, index) => ({ id: index + 1, operatorKey })),
        ownerAddress: "0x81592c3de184a3e2c0dcb5a261bc107bfa91f494",
        nonce: 1,
        network: "hoodi",
      });
    const sameKey = (first: number, second: number) =>
      `Share creation failed at the operators step: operators ${first} and ${second} have the same operator key; every operator must have its own key`;
    await expect(create(keys)).resolves.toBeDefined();
    const others: Record<string, string> = {
      ...operators[1].sameKeyWrittenOtherwise,
      // Forms this tool's reader does not follow; share creation's reader does.
      "nested 254 levels": operators[1].nested(254),
      "nested 300 levels": operators[1].nested(300),
    };
    for (const [name, other] of Object.entries(others)) {
      await expect(create([keys[0], keys[1], other, keys[3]]), name).rejects.toThrow(sameKey(2, 3));
    }
  });

  it("a typed key is refused when it was typed before, in any encoding", () => {
    const validate = operatorPublicKeysArgument.interactive.options.validate;
    const [first, second] = [newOperatorKey(), newOperatorKey()];
    expect(validate(first.key)).toBe(true);
    expect(validate(first.key)).toBe("This operator already used");
    for (const [name, other] of Object.entries(first.sameKeyWrittenOtherwise)) {
      expect(validate(other), name).toBe("This operator already used");
    }
    // A value that is not a key is not remembered: it is asked again.
    expect(validate("not-a-key")).not.toBe(true);
    expect(validate("not-a-key")).not.toBe("This operator already used");
    // A key nested deeper than the tool's reader follows is not taken either.
    const third = newOperatorKey();
    for (const depth of [254, 300]) {
      expect(validate(third.nested(depth)), `${depth}`).toBe(
        "Invalid operator key format, make sure the operator exists in the network."
      );
    }
    // Nor is a text that the format check and the key comparison decode
    // differently: one reads past a "-" in the base64 text, the other reads
    // it as a character of the URL-safe alphabet.
    const dashed = `${third.key.slice(0, 40)}-${third.key.slice(40)}`;
    expect(() => operatorPublicKeyValidator(dashed)).not.toThrow();
    expect(validate(dashed)).toBe(
      "Invalid operator key format, make sure the operator exists in the network."
    );
    expect(validate(third.key)).toBe(true);
    // Another key is still accepted, in a form other than the usual one.
    expect(validate(second.sameKeyWrittenOtherwise["PKCS#1 content"])).toBe(true);
    expect(validate(second.key)).toBe("This operator already used");
  });
});

// ---------------------------------------------------------------------------
// Built command line
// ---------------------------------------------------------------------------

const operatorKeys = [
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBdHhHZEx6QVBnR0hhYWVoYUN6a0YKTmdiSmZ6WndCQnlsVFhMdWxPc3ErMzA2NCtBUFNQZHh3YmVXalpPRWpvWC9rRy9EaHNUVmw5eGw0SktUdWxpQwpYdlpMZXRpd3ZuM3RYQTFTKzNGTnJLZ1FjNFBnSHppd1RKL01yMEdyRzFyYWpvYm9VMGVETU5Hbi8zL3BRdk1WCks5bFNuY1QyaFhLbW1PdDdtQUUyK3ltT0JOZDhKU3g5NnA3ajFWdDNwc2d4ZzJMTUU0Nnd2dEpPVyswUWdNVDMKSDNEVjVSTWZWUlU4Z29nUFptbjNYRUR4RUJLZUtmaFZHVjlYNmFhcXkvU2Y4aEo3aG16eVcrQ3F1bkFYYWUySwo5ZDdSL0g0dStZcGovaU5NYkNQNi9GOGlIOCtQbWRyTmtUUFRPakwrb05HZVlNSVB3L1hYVStZbkhzcGp4SjRMCnBRSURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBeFArYkhwYS85WlhJUkJUR0JFWmcKN2hxa1Rra0VRUnZnTFJTV0E3K2cwbHkvVlpUczlFVTBjcXZFNURvUmxseVhrTHNVcnplOTZaOFJPNllmNC9LZQpta3hudk1YeHFUanlITGNkWlhIN1pFMmhWUnZRRVA3TE9hL3RCRHFYYVlHVklZbEYwWWIrVlFhSUczbGg4QmpCClN2ZE9rVERwblJLU1g2Z0ZnTTZVMy9FcFQyVlZRR1Y3VjIrNTF0YlM4WGJpUVQ3OTdwZmpBVEU4VmZseXBPUFIKYU5PREpjWnBlWjFjR0JCMWVJTUlGMlFGMFBCdGQzZ1ZVbDU5RFBHRFRZSUh2VnRrdkhSVHR3a1hOS2EveXV3SApnb1JhZjE4SDZTRy9vazFUM0l4WFYwdk1GdGlvUDJGWVh6UlNzaDBTcnlBR255azB0MElKb0JPMzBtZjFUeXZxCmN3SURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBem9hb09qQWIvVTQ3QitTWit6WUYKcm5TNHBMbUZnL2RYc3pCYWpaSm5zTWJoSzZISHFCdnZwRXZHWHpsU1Q3R3lWTDVQbzVaNEVSQzdPdXBHK2JQWQptQTgwNXZPb3FqYmNkVVlwclgyb1c4K1V1aFZJdUwyd2QvQXJqRDFScUc5eUV6WkRuUVdDdmplaElTQ1NXWFNPCmppbWxTbkpPZTd1Z0hwOXJWRkh3bVlwNGQyOWRBWFc2YTJZdndDRm1oVE9mdUMrSVNESzJTck9JWC9hVnZ5ekgKMU1OY0VmUTNaSGxjYmZQMDdTMVNqN25WYWhqM1hVUEIyMDMxOTRpQU9zcVRaOVFuU3NUamtydGF1MW1SV21aMQpFNm9nYTNJQ2t0YWs5M2FqcElYV3JKUzMwVERtSDhPckpKanVoQm4zaXRrK1o1Szg5SEdXa3FLME1wN2tYOGxPCi93SURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
  "LS0tLS1CRUdJTiBSU0EgUFVCTElDIEtFWS0tLS0tCk1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBcWMwUjlWRm9pM1NIeDl2alppb1gKRllwNFhkRjB2emRRRjRLRnozVklYaU5US3Vzck5mSW0zSm1FbWlSQmw4RmRvTmliRC9SZFc1YkFRUzN1UE5MRApGdHZVZ2p3bXBFNEdvcUpmSXZSWENWK2ROamcyNDU5aW44UnlkK0FUbm5qZXRYYWFSN3JNUlIreDRrcVlONkR4CkZoc2llZGgrZG0xTXNtMTRzc2FhMmZ3TExXamlzMDhTZlJZcXhjVHVCd24zUzFFajUwZzVrRG1RRmVyWUxBY2EKSXFOaFNsc0ZJZE50dHFkMUdSR3o0SFFPQmcyQk9iWWdwNEhEZTFLb0xmREdyMHNzRWFZMnRoeVZZOE9FaHh3YgpwUE1NTEk3NmFpUHdJQUsyM1MzWHZLS3ZtRXc1T1FFM0ptWXJrRDFDMTdoRGNWdUxkODV4YnZFSUFENms3b0NJCnB3SURBUUFCCi0tLS0tRU5EIFJTQSBQVUJMSUMgS0VZLS0tLS0K",
];
const operatorIds = [123, 456, 789, 777];
const ownerAddress = "0x81592c3de184a3e2c0dcb5a261bc107bfa91f494";
const password = "123123123";
const keystorePath = path.join(__dirname, "./keystores/keystore.json");

const ANSI_RE = /\x1b\[[0-9;?]*[A-Za-z]/g; // eslint-disable-line no-control-regex
const plain = (text: string) => text.replace(ANSI_RE, "").replace(/\s+/g, " ");

const tempDirs: string[] = [];
const makeTempDir = (prefix: string) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};

let buildDir = "";
let homeDir = "";

const shareFlags = (outputFolder: string, nonce = 1) => [
  `--keystore=${keystorePath}`,
  `--password=${password}`,
  `--operator-ids=${operatorIds.join(",")}`,
  `--operator-keys=${operatorKeys.join(",")}`,
  `--owner-address=${ownerAddress}`,
  `--owner-nonce=${nonce}`,
  `--output-folder=${outputFolder}`,
];

type Running = {
  child: ChildProcessWithoutNullStreams;
  output: () => string;
  waitFor: (pattern: RegExp, ms: number) => Promise<void>;
  done: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
};

const start = (entry: "cli.js" | "cli-interactive.js", args: string[]): Running => {
  const child = spawn(process.execPath, [path.join(buildDir, entry), ...args], {
    stdio: ["pipe", "pipe", "pipe"],
    cwd: homeDir,
    env: { ...process.env, HOME: homeDir, USERPROFILE: homeDir },
  });
  let text = "";
  child.stdout.on("data", (data) => (text += data.toString()));
  child.stderr.on("data", (data) => (text += data.toString()));
  const done = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
    (resolve) => child.on("close", (code, signal) => resolve({ code, signal }))
  );
  const waitFor = (pattern: RegExp, ms: number) =>
    new Promise<void>((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (pattern.test(plain(text))) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - started > ms || child.exitCode !== null) {
          clearInterval(timer);
          reject(new Error(`did not see ${pattern} in: ${plain(text)}`));
        }
      }, 50);
    });
  return { child, output: () => text, waitFor, done };
};

const run = async (
  entry: "cli.js" | "cli-interactive.js",
  args: string[],
  ms = 20_000
) => {
  const running = start(entry, args);
  const timer = setTimeout(() => running.child.kill("SIGKILL"), ms);
  const { code, signal } = await running.done;
  clearTimeout(timer);
  return { code, signal, output: plain(running.output()) };
};

const filesIn = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const expectFixedRefusal = (output: string, value?: string) => {
  expect(
    FIXED_MESSAGES.some((message) => output.includes(plain(message))),
    output
  ).toBe(true);
  // The raw value is never repeated back.
  if (value && value.trim().length >= 3 && !FIXED_MESSAGES.join(" ").includes(value.trim())) {
    expect(output).not.toContain(value.trim());
  }
};

const PROMPT_RE = /Select the network/;
const DOWN = "\x1b[B";
const UP = "\x1b[A";
const ENTER = "\r";
const CTRL_C = "\x03";

const CLI_REFUSED = [
  "mainnet",
  "",
  "Hoodi",
  "hoodi ",
  "undefined",
  "sepolia",
  "hoodi-stage=1",
  ...GENERATED_REFUSED.slice(0, 5),
];

describe("built command line", () => {
  beforeAll(async () => {
    buildDir = makeTempDir("ssv-keys-network-build-");
    homeDir = makeTempDir("ssv-keys-network-home-");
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

  it("help names both networks and the binding", async () => {
    const out = makeTempDir("ssv-keys-network-out-");
    const { code, output } = await run("cli.js", ["shares", "--help"]);
    expect(code).toBe(0);
    expect(output).toContain("-nw NETWORK, --network NETWORK");
    expect(output).toContain("hoodi");
    expect(output).toContain("hoodi-stage");
    expect(output).toMatch(BINDING_RE);
    for (const flag of [
      "--keystore",
      "--password",
      "--operator-ids",
      "--operator-keys",
      "--output-folder",
      "--owner-address",
      "--owner-nonce",
    ]) {
      expect(output).toContain(flag);
    }
    expect(output).not.toContain("Key distribution successful");
    expect(filesIn(out)).toEqual([]);
  });

  it("non-interactive mode refuses a missing network", async () => {
    const out = makeTempDir("ssv-keys-network-out-");
    const { code, output } = await run("cli.js", ["shares", ...shareFlags(out)]);
    expect(code).not.toBe(0);
    expect(code).not.toBeNull();
    expect(output).toContain("--network");
    expect(filesIn(out)).toEqual([]);
  });

  it("non-interactive mode refuses unsupported values without writing a file", async () => {
    for (const value of CLI_REFUSED) {
      const out = makeTempDir("ssv-keys-network-out-");
      const { output } = await run("cli.js", [
        "shares",
        `--network=${value}`,
        ...shareFlags(out),
      ]);
      expectFixedRefusal(output, value);
      if (value === "mainnet") expect(output).toContain("ssv-keys v2.0.0");
      expect(filesIn(out), JSON.stringify(value)).toEqual([]);
    }
  }, 240_000);

  it("non-interactive mode refuses a repeated network", async () => {
    const out = makeTempDir("ssv-keys-network-out-");
    const { output } = await run("cli.js", [
      "shares",
      "--network=hoodi",
      "-nw",
      "hoodi-stage",
      ...shareFlags(out),
    ]);
    expect(output).toContain(plain(NETWORK_REPEATED));
    expect(filesIn(out)).toEqual([]);
  });

  it("pre-filled mode refuses unsupported values before any prompt", async () => {
    const cases: string[][] = [
      ...CLI_REFUSED.map((value) => [`--network=${value}`]),
      ["--network", "hoodi"],
      ["-nw", "hoodi-stage"],
      ["--network"],
      ["-nw=Hoodi"],
      ["--network=hoodi", "--network=hoodi"],
      ["--network=hoodi", "-nw=hoodi-stage"],
    ];
    for (const networkArgs of cases) {
      const out = makeTempDir("ssv-keys-network-out-");
      const { signal, output } = await run(
        "cli-interactive.js",
        [...networkArgs, ...shareFlags(out)],
        15_000
      );
      expect(signal, JSON.stringify(networkArgs)).toBeNull();
      expect(output).not.toMatch(PROMPT_RE);
      expectFixedRefusal(output);
      expect(filesIn(out), JSON.stringify(networkArgs)).toEqual([]);
    }
  }, 300_000);

  it("pre-filled mode refuses before asking for the keystore or password", async () => {
    const { signal, output } = await run("cli-interactive.js", ["--network=mainnet"], 15_000);
    expect(signal).toBeNull();
    expect(output).toContain(plain(NETWORK_MAINNET_REFUSAL));
    expect(output).not.toMatch(/keystore file|password/i);
  });

  it("asks for the network first and treats abort as failure", async () => {
    const running = start("cli-interactive.js", []);
    try {
      await running.waitFor(PROMPT_RE, 15_000);
      const shown = plain(running.output());
      expect(shown).toContain("hoodi");
      expect(shown).toContain("hoodi-stage");
      expect(shown).toMatch(BINDING_RE);
      expect(shown).not.toMatch(/keystore file|password/i);
      running.child.stdin.write(CTRL_C);
      const timer = setTimeout(() => running.child.kill("SIGKILL"), 10_000);
      const { code, signal } = await running.done;
      clearTimeout(timer);
      expect(signal).toBeNull();
      expect(code).not.toBe(0);
      expect(filesIn(path.join(homeDir, "ssv-keys"))).toEqual([]);
    } finally {
      running.child.kill("SIGKILL");
    }
  }, 60_000);

  const choose = async (keys: string[], expectedContract: string) => {
    const out = makeTempDir("ssv-keys-network-out-");
    const running = start("cli-interactive.js", shareFlags(out));
    try {
      await running.waitFor(PROMPT_RE, 15_000);
      // Return on the opening entry selects nothing.
      running.child.stdin.write(ENTER);
      await sleep(1_500);
      expect(running.child.exitCode).toBeNull();
      expect(filesIn(out)).toEqual([]);
      for (const key of keys) {
        running.child.stdin.write(key);
        await sleep(200);
      }
      running.child.stdin.write(ENTER);
      running.child.stdin.end();
      const timer = setTimeout(() => running.child.kill("SIGKILL"), 60_000);
      const { code, signal } = await running.done;
      clearTimeout(timer);
      expect(signal, plain(running.output())).toBeNull();
      expect(code).toBe(0);
      const files = filesIn(out);
      expect(files).toHaveLength(1);
      expect(files[0]).toMatch(/^keyshares-\d+\.json$/);
      const content = JSON.parse(fs.readFileSync(path.join(out, files[0]), "utf8"));
      expect(content.version).toBe("v2.0.0");
      expect(content.shares).toHaveLength(1);
      expect(content.shares[0].data.chainId).toBe(560048);
      expect(content.shares[0].data.contractAddress).toBe(expectedContract);
    } finally {
      running.child.kill("SIGKILL");
    }
  };

  it("prompt selects hoodi by an explicit choice", async () => {
    await choose([DOWN], HOODI_CONTRACT);
  }, 120_000);

  it("prompt selects hoodi-stage by an explicit choice", async () => {
    await choose([UP], HOODI_STAGE_CONTRACT);
  }, 120_000);
});
