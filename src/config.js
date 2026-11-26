import { chainId, rpcEndpoint } from "./qrl.js";

export function readNetworkDefaults() {
  const endpoint = import.meta.env.VITE_QRL_RPC_URL?.trim();
  const expectedChain = import.meta.env.VITE_QRL_CHAIN_ID?.trim();
  const explorer = import.meta.env.VITE_QRL_EXPLORER_URL?.trim();

  return {
    endpoint: endpoint ? rpcEndpoint(endpoint) : "",
    chainId: expectedChain ? chainId(expectedChain) : "",
    explorer: explorer ? rpcEndpoint(explorer) : "",
  };
}
