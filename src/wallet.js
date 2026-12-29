export const RC1_RPC_URL = "https://rc1-rpc.qrl.dev:8545";
export const RC1_CHAIN_ID = "0x7e7e";
export const RC1_EXPLORER_URL = "https://explorer.qrl.dev";

export const readMethods = [
  "qrl_accounts",
  "qrl_chainId",
  "qrl_blockNumber",
  "qrl_gasPrice",
  "qrl_getBalance",
  "qrl_getTransactionCount",
  "wallet_getPermissions",
  "web3_clientVersion",
];

export function readRequest(method, account) {
  if (!readMethods.includes(method)) throw new Error("Unknown wallet read method.");
  if (method === "qrl_getBalance" || method === "qrl_getTransactionCount") {
    if (!account) throw new Error("Connect an account first.");
    return { method, params: [account, "latest"] };
  }
  return { method, params: [] };
}

export const accountPermission = [{ qrl_accounts: {} }];
export const chainSwitch = (id) => [{ chainId: id }];
export const signMessage = (account) => ["QRL v2.0 dApp example", account];
