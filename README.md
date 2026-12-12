# QRL Testnet Workbench

A local example dApp for QRL 2.0. It discovers injected wallets through EIP-6963, reads chain state from a configurable execution RPC, and submits reviewed transfers through EIP-1193.

Requires Node.js 22.12 or later on the Node 22 line.

```sh
cp .env.example .env.local
# Fill in .env.local before starting Vite.
npm ci
npm run dev
```

Set these values in `.env.local`, `.env`, or the environment that starts Vite.

| Variable | Value |
| --- | --- |
| `VITE_QRL_RPC_URL` | Execution RPC URL. It must accept browser JSON-RPC POST requests from the app’s origin. |
| `VITE_QRL_CHAIN_ID` | Expected chain ID in decimal or hexadecimal. |
| `VITE_QRL_EXPLORER_URL` | Optional explorer base URL for links of the form `tx/<hash>` on the configured chain. |

Open [localhost:5173](http://localhost:5173) in a browser profile with the QRL Web3 Wallet extension configured for the same network. The Network form also lets you enter an RPC URL and chain ID. Saved settings in browser local storage take precedence over the environment defaults. To try a transfer, connect the wallet, enter a QIP-55 recipient and amount, review the gas estimate, and approve in the wallet.

Run `npm run build` to create the static build in `dist/`. Restart Vite after changing env files and rebuild to update the static app. Vite includes `VITE_*` values in browser code. Use a browser-accessible RPC URL and keep private keys, wallet credentials, and provider credentials out of these variables. [Vite environment documentation](https://vite.dev/guide/env-and-mode)

## GitHub Actions

The [build workflow](.github/workflows/build.yml) runs on pushes, pull requests, and manual dispatches. Under **Settings → Secrets and variables → Actions**, add the variables above under **Variables**. The workflow also accepts same-named entries under **Secrets**, which take precedence and mask values in Actions logs. The built app still exposes these values to browsers. Pull requests build without repository configuration and can use the Network form when run locally. [GitHub Actions secrets documentation](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions)

The interface uses Quantum Dawn from the [QRL Tailwind and daisyUI template](https://github.com/jplomas/qrl-vue-vite-tailwind-daisyui). The imported theme tokens live in `src/theme.css`.

## QRC-20 tokens

Enter a QIP-55 token contract address under **QRC-20 tokens**. Once loaded, the token is available in the address suggestions for that endpoint and chain. Check the connected account's balance or paste another holder address.

Connect a wallet, pick **Transfer** or **Mint**, then review the recipient, amount, gas and chain. Both actions run a read-only simulation first. Mint calls an existing contract's `mint(address,uint256)` entry point. Use a contract that exposes that method and an account authorized to mint. The app uses the QRL ABI coder for contract calldata and return values.

### Deploy a mintable test token

1. Connect a funded testnet account and expand **Deploy a test token**.
2. Choose **Review deployment** and approve it in the wallet. The contract starts with zero supply and makes the deploying account the only minter.
3. If the transaction is pending, click **Check receipt** after it has been included. A successful receipt loads and saves the new WBT contract address in the token panel.
4. Choose **Mint** and mint WBT to the connected account. After confirmation, choose **Transfer** to send some WBT to another testnet address. Use **Check token balance** with either address to verify the change.

The contract source is [contracts/WorkbenchToken.hyp](contracts/WorkbenchToken.hyp). Expand **View the contract source** in the token panel to read it in the app with syntax highlighting. Run `npm run compile:token` to regenerate the bundled ABI and creation bytecode with the pinned Hyperion compiler. The source accepts Hyperion 0.4.x only, so update its `pragma` when you change the `@theqrl/hypc` version.

### Known limitations of the test token

This contract is a test fixture, kept small so it is easy to read. Do not use it to hold real value. A security review found no way to take or move another holder's tokens, and left these points as they are:

- **Unlimited minting by one fixed account.** The minter can create any amount of WBT. There is no supply cap, and the minter cannot be changed or removed. Anyone who obtains the minter's key can inflate the supply. If the key is lost, no more WBT can be minted.
- **The deployer is the minter.** The contract makes whichever address deploys it the minter. If another contract deploys it, that contract becomes the permanent minter.
- **Zero-value transfers are allowed.** Anyone can call `transferFrom(holder, recipient, 0)` and the contract emits a `Transfer` event naming that holder as the sender. No tokens move. Wallets and explorers that list transfers should hide or flag zero-value entries, because this is how address-poisoning scams plant lookalike addresses in a history.
- **Changing an allowance can be front-run.** If a holder changes a non-zero allowance to another non-zero value, the spender can spend the old allowance first and then the new one. Set the allowance to zero and wait for confirmation before setting a new value. The app does not call `approve`.

The contract rejects transfers and mints to its own address, so tokens cannot be stranded there.
