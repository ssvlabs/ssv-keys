# SSV Keys CLI

![GitHub](https://img.shields.io/github/license/ssvlabs/ssv-keys)
![GitHub Workflow Status](https://img.shields.io/github/workflow/status/ssvlabs/ssv-keys/Lint%20and%20test)
![GitHub package.json version](https://img.shields.io/github/package-json/v/ssvlabs/ssv-keys)

![GitHub commit activity](https://img.shields.io/github/commit-activity/y/ssvlabs/ssv-keys)
![GitHub contributors](https://img.shields.io/github/contributors/ssvlabs/ssv-keys)
![GitHub last commit](https://img.shields.io/github/last-commit/ssvlabs/ssv-keys)

![GitHub package.json dynamic](https://img.shields.io/github/package-json/keywords/ssvlabs/ssv-keys)
![GitHub package.json dynamic](https://img.shields.io/github/package-json/author/ssvlabs/ssv-keys)

![Discord](https://img.shields.io/discord/723834989506068561?style=for-the-badge&label=Ask%20for%20support&logo=discord&logoColor=white)

---

> **This version, 3.0.0-hoodi.0, is a pre-release for Hoodi.**
>
> - It writes keyshares files in the share proof of possession layout. SSV nodes reject this layout before a network's SSV Glamsterdam fork, and from the fork on they reject the previous layout.
> - Use ssv-keys v2.0.0 for mainnet and for any network that has not reached its SSV Glamsterdam fork.
> - Only the `hoodi` and `hoodi-stage` networks are supported. The network is a required input, and a keyshares file is valid only for the selected network, owner address and owner nonce.
> - A keyshares file in the previous layout, such as one made with v2.0.0 before the fork, is rejected from the fork on: split the validator key again from its keystore with this version.

CLI to work with the ETH keystore file and extract the latest validator cluster snapshot to build the payload:
1. Parse the private key using the keystore password
2. Use the private key to get shares for operators
3. Build the payload for the transaction

## Option 1: Running an Executable (Recommended route)

If you want to run a compiled version (easier option than the CLI)

1. Go to the releases section: https://github.com/ssvlabs/ssv-keys/releases
2. Select the release for your network:
   * `v2.0.0` - for mainnet and for any network that has not reached its SSV Glamsterdam fork
   * `v3.0.0-hoodi.0` - for `hoodi` and `hoodi-stage` from their SSV Glamsterdam fork on

   A release whose version has a suffix, such as `-hoodi.0`, is marked as a pre-release.
3. Download the native executable for your operating system:
   * `ssv-keys-lin` - for Ubuntu Linux
   * `ssv-keys-mac` - for macOS
   * `ssv-keys.exe` - for Windows
4. Open the terminal and change the directory to where you downloaded the executable. For instance, on macOS you can:
   ```bash
   cd ~/Downloads
   ```
5. (Mac and Linux) Make sure that the executable has permissions to run by running:
   ```bash
   chmod 777 ./ssv-keys-mac
   ```
6. Now you can run it:
   ```bash
   ./ssv-keys-mac
   ```
   It asks for the network, `hoodi` or `hoodi-stage`, with the other inputs. To give the network on the command line instead, write it with `=` between the flag and the value:
   ```bash
   ./ssv-keys-mac --network=hoodi
   ```
7. If your operating system prevents you from running the executable, you can open it from the file manager (Finder in case of macOS), right-click on it, and click the `Open` menu. Once open click the `Open` or `allow` button when you are asked to do so. After this, go back to the console and try to run it again.

## Option 2: Running from the CLI

### Installation

This installation requires Node.js on your machine.
You can download it [here](https://nodejs.org/en/download/).

Once you have installed Node.js, follow instructions:

```bash
git clone https://github.com/ssvlabs/ssv-keys.git
cd ssv-keys
npm install -g pnpm@12
pnpm install
pnpm run cli --help
```

`pnpm install` also builds the tool into `dist/`. That folder is not kept in the repository. After you change or update the source, run `pnpm run build` again.

This version supports only `hoodi` and `hoodi-stage`. For mainnet, use v2.0.0: after `cd ssv-keys`, run `git checkout v2.0.0`, then run the remaining commands.

### Help

Help on available actions:

```bash
pnpm run cli --help
```

Help on a specific action:

```bash
pnpm run cli <action> --help
```


### Example

To run, you will use the "shares" command

**Input parameters:**
- network (nw) = Required. The network to create the keyshares file for: `hoodi` or `hoodi-stage`. The keyshares file is valid only for the selected network, owner address and owner nonce. Write the value with `=`, as in `--network=hoodi`. This version does not support mainnet; use ssv-keys v2.0.0 for mainnet
- keystore (ks) = The path to either a validator keystore file or a folder that contains multiple validator keystore files. If a folder is provided, it will split in bulk all the keystore files within it according to the additional arguments provided
- password (ps) = The keystore file encryption password, if a folder was provided the password will be used for all keystore files in the folder
- operator-ids (oids) = Comma-separated list of operator IDs. The amount must be 3f+1 compatible
- operator-keys (oks) = Comma-separated list of operator keys (same sequence as operator ids). The amount must be 3f+1 compatible. Each key can be given for one operator only. A key given twice is not accepted: the command line stops with an error, and the interactive mode asks for the key again
- output-folder (of) = Target folder path to output the key shares file
- owner-address (oa) = The cluster owner address (in the SSV contract)
- owner-nonce (on) = The validator registration nonce of the account (owner address) within the SSV contract (increments after each validator registration), obtained using the ssv-scanner tool

```bash
# single file
pnpm run cli shares --network=hoodi --keystore=keystore.json --password=test --operator-ids=1,2,3,4 --operator-keys=LS..,LS..,LS..,LS.. --output-folder=./ --owner-address=... --owner-nonce=..

# folder with multiple keystore files
pnpm run cli shares --network=hoodi --keystore=./keystore-files --password=test --operator-ids=1,2,3,4 --operator-keys=LS..,LS..,LS..,LS.. --output-folder=./ --owner-address=... --owner-nonce=..
```

**Output:** Name will start with keyshares-timestamp.json

## Option 3: Integration in your projects

### Node Project

To run an example of a Node.js project containing all the code snippets to build the share and transaction payload, simply follow these instructions!

The examples in `examples/` use the calls of earlier versions of ssv-keys.

```bash
cd examples/console
pnpm install
```

To run a JavaScript example:

```bash
# example 1
pnpm run start:basic:js
# example 2
pnpm run start:complex:js
```

To run a TypeScript example:

```bash
pnpm run start:ts
```

Open the developer console to see how it works in a browser environment.

## Development

### Run the CLI as a TypeScript executable:

```bash
pnpm run dev:cli ...
```

### Run the CLI as a JavaScript compiled executable:

```bash
pnpm run cli ...
```

### Lint

```bash
pnpm run lint
```

### Building

```bash
pnpm run build
```

## License

The ssv-api is licensed under the
[GNU General Public License v3.0](https://www.gnu.org/licenses/gpl-3.0.en.html),
also included in our repository in the `LICENSE` file.
