import { chainId, rpcEndpoint } from "./qrl.js";
import { RC1_CHAIN_ID, RC1_EXPLORER_URL, RC1_RPC_URL } from "./wallet.js";

export function readNetworkDefaults() {
  const endpoint = import.meta.env.VITE_QRL_RPC_URL?.trim();
  const expectedChain = import.meta.env.VITE_QRL_CHAIN_ID?.trim();
  const explorer = import.meta.env.VITE_QRL_EXPLORER_URL?.trim();

  return resolveNetworkDefaults({ endpoint, expectedChain, explorer });
}

export function resolveNetworkDefaults({ endpoint, expectedChain, explorer }) {
  const selectedChain = chainId(expectedChain || RC1_CHAIN_ID);
  return {
    endpoint: rpcEndpoint(endpoint || RC1_RPC_URL),
    chainId: selectedChain,
    // Use the RC1 explorer only for the RC1 chain unless one is supplied.
    explorer: explorer ? rpcEndpoint(explorer)
      : selectedChain === RC1_CHAIN_ID ? rpcEndpoint(RC1_EXPLORER_URL) : "",
  };
}
