import assert from "node:assert/strict";
import test from "node:test";
import { resolveNetworkDefaults } from "../src/config.js";
import {
  accountPermission, chainSwitch, RC1_CHAIN_ID, RC1_EXPLORER_URL, RC1_RPC_URL,
  readMethods, readRequest, signMessage,
} from "../src/wallet.js";

test("RC1 defaults match the wallet's testnet", () => {
  assert.equal(RC1_CHAIN_ID, "0x7e7e");
  assert.equal(RC1_RPC_URL, "https://rc1-rpc.qrl.dev:8545");
  assert.equal(RC1_EXPLORER_URL, "https://explorer.qrl.dev");
});

test("default explorer follows only RC1, while an explicit explorer follows any chain", () => {
  assert.equal(resolveNetworkDefaults({}).explorer, "https://explorer.qrl.dev/");
  assert.equal(resolveNetworkDefaults({ expectedChain: "12345" }).explorer, "");
  assert.equal(
    resolveNetworkDefaults({ expectedChain: "12345", explorer: "https://example.org/transactions" }).explorer,
    "https://example.org/transactions",
  );
});

test("wallet reads use the connected account only where required", () => {
  for (const method of readMethods) {
    if (method === "qrl_getBalance" || method === "qrl_getTransactionCount") {
      assert.deepEqual(readRequest(method, "Qabc"), { method, params: ["Qabc", "latest"] });
      assert.throws(() => readRequest(method, null), /Connect an account/);
    } else {
      assert.deepEqual(readRequest(method, null), { method, params: [] });
    }
  }
  assert.throws(() => readRequest("eth_accounts", null), /Unknown/);
});

test("permission, switch, and signing parameters match wallet v1.1.5", () => {
  assert.deepEqual(accountPermission, [{ qrl_accounts: {} }]);
  assert.deepEqual(chainSwitch(RC1_CHAIN_ID), [{ chainId: "0x7e7e" }]);
  assert.deepEqual(signMessage("Qabc"), ["QRL v2.0 dApp example", "Qabc"]);
});
