import "./style.css";
import { readNetworkDefaults } from "./config.js";
import { accountPermission, chainSwitch, readMethods, readRequest, signMessage } from "./wallet.js";
import {
  canonicalAddress, chainId, formatQrl, parseQrl, parseQuantity, quantity, rpc, rpcEndpoint,
} from "./qrl.js";

import {
  formatTokenAmount, loadToken, parseTokenAmount, simulateTokenAction, tokenBalance, tokenCalldata,
} from "./token.js";

const byId = (id) => document.getElementById(id);
const storageKey = "qrl-workbench-network-v1";
let defaults = { endpoint: "", chainId: "", explorer: "" };
let defaultsError;
try {
  defaults = readNetworkDefaults();
} catch (error) {
  defaultsError = `Invalid network environment configuration. ${error.message}`;
}
function readSettings() {
  try {
    const settings = JSON.parse(localStorage.getItem(storageKey));
    return { endpoint: rpcEndpoint(settings.endpoint), chainId: chainId(settings.chainId) };
  } catch {
    return { endpoint: defaults.endpoint, chainId: defaults.chainId };
  }
}

let settings = readSettings();
let active;
let account;
let unsubscribe;
let network;
let token;
let reviewed;
let submitted;
let busy = false;
const providers = new Map();

function status(id, text = "", error = false) {
  const node = byId(id);
  node.textContent = text;
  node.dataset.error = String(error);
}

function updateControls() {
  byId("connect").disabled = busy || !active;
  byId("refresh").disabled = busy || !active;
  byId("review").disabled = busy || !account;
  byId("use-my-address").disabled = busy || !account;
  byId("submit-transfer").disabled = busy;
  byId("deploy-token").disabled = busy || !account;
  byId("check-receipt").disabled = busy || !submitted;
  byId("token-review").disabled = busy || !account || !token;
  for (const id of ["token-load", "token-balance-form", "token-action"]) {
    for (const field of byId(id).elements) {
      if (field.id !== "token-review") field.disabled = busy;
    }
  }
  byId("wallet").disabled = busy;
  for (const button of byId("wallet-methods").querySelectorAll("button")) {
    button.disabled = busy || !active || (button.dataset.needsAccount === "true" && !account);
  }
  byId("switch-chain").disabled = busy || !active;
  byId("request-permission").disabled = busy || !active;
  byId("sign-message").disabled = busy || !account;
  byId("disconnect").disabled = busy || !account;
  for (const field of byId("settings").elements) field.disabled = busy;
}

async function perform(statusId, task) {
  busy = true;
  updateControls();
  status(statusId);
  try {
    await task();
  } catch (error) {
    status(statusId, error?.message || String(error), true);
  } finally {
    busy = false;
    updateControls();
  }
}

function populateSettings() {
  byId("endpoint").value = settings.endpoint;
  byId("chain").value = settings.chainId;
}

function clearNetwork() {
  network = undefined;
  for (const id of ["rpc-chain", "latest-block", "balance"]) byId(id).textContent = "—";
  byId("network-pill").textContent = "RPC unchecked";
}

async function checkNetwork() {
  clearNetwork();
  const current = settings;
  if (!current.endpoint || !current.chainId) {
    throw new Error(defaultsError ?? "Set VITE_QRL_RPC_URL and VITE_QRL_CHAIN_ID or save settings in the Network form.");
  }
  const [id, head] = await Promise.all([
    rpc(current.endpoint, "qrl_chainId"),
    rpc(current.endpoint, "qrl_blockNumber"),
  ]);
  const observed = chainId(id);
  const block = parseQuantity(head);
  if (settings !== current) return;
  byId("rpc-chain").textContent = observed;
  byId("latest-block").textContent = block.toString();
  if (observed !== current.chainId) {
    byId("network-pill").textContent = "Chain mismatch";
    throw new Error(`The endpoint reports ${observed}. Expected ${current.chainId}.`);
  }
  network = current;
  byId("network-pill").textContent = "RPC verified";
}

function setAccount(results) {
  account = undefined;
  byId("token-balance").textContent = "—";
  byId("account").textContent = "—";
  byId("balance").textContent = "—";
  if (Array.isArray(results) && results[0] !== undefined) {
    account = canonicalAddress(results[0]);
    byId("account").textContent = account;
  }
  updateControls();
}

async function refreshBalance() {
  const address = account;
  const current = settings;
  if (!address || network !== current) return;
  const result = await rpc(current.endpoint, "qrl_getBalance", [address, "latest"]);
  if (account === address && settings === current) {
    byId("balance").textContent = formatQrl(parseQuantity(result));
  }
}

function providerRequest(method, params = []) {
  return active.request({ method, params });
}

function formatResult(result) {
  return JSON.stringify(result ?? null, null, 2);
}

for (const method of readMethods) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-outline";
  button.textContent = method;
  button.dataset.needsAccount = String(method === "qrl_getBalance" || method === "qrl_getTransactionCount");
  button.addEventListener("click", () => perform("method-status", async () => {
    const request = readRequest(method, account);
    const result = await providerRequest(request.method, request.params);
    byId("method-result").textContent = `${method}: ${formatResult(result)}`;
  }));
  byId("wallet-methods").append(button);
}

async function walletChain() {
  if (!settings.chainId) throw new Error("Configure the network before connecting a wallet.");
  const observed = chainId(await providerRequest("qrl_chainId"));
  if (observed !== settings.chainId) {
    throw new Error(`Wallet is on ${observed}. Switch it to ${settings.chainId} and try again.`);
  }
}

async function refreshAccount(method) {
  await walletChain();
  setAccount(await providerRequest(method));
  if (account) {
    try {
      if (network !== settings) await checkNetwork();
      await refreshBalance();
    } catch (error) {
      status("network-status", error.message, true);
    }
  }
  status("wallet-status", account ? "Account available." : "No account authorized for this site.");
}

function chooseWallet(uuid) {
  unsubscribe?.();
  active = providers.get(uuid)?.provider;
  const selected = active;
  setAccount([]);
  byId("method-result").textContent = "";
  status("wallet-status", selected ? "Connect to request an account." : "Choose an injected wallet.");
  if (!selected) return;
  const onAccounts = (results) => {
    try {
      setAccount(results);
      refreshBalance().catch((error) => status("wallet-status", error.message, true));
    } catch (error) {
      status("wallet-status", error.message, true);
    }
  };
  const onChain = () => {
    setAccount([]);
    status("wallet-status", "Wallet chain changed. Refresh the account.");
  };
  const listeners = [["accountsChanged", onAccounts], ["chainChanged", onChain], ["disconnect", onChain]];
  for (const [event, callback] of listeners) selected.on?.(event, callback);
  unsubscribe = () => {
    for (const [event, callback] of listeners) selected.removeListener?.(event, callback);
  };
}

window.addEventListener("eip6963:announceProvider", ({ detail }) => {
  if (
    typeof detail?.info?.uuid !== "string" || typeof detail.info.name !== "string" ||
    typeof detail?.provider?.request !== "function" || providers.has(detail.info.uuid)
  ) return;
  providers.set(detail.info.uuid, detail);
  const option = new Option(detail.info.name, detail.info.uuid);
  const dropdown = byId("wallet");
  dropdown.add(option);
  dropdown.options[0].textContent = "Choose an injected wallet";
  if (!dropdown.value && detail.provider.isQrlWallet === true) {
    dropdown.value = option.value;
    chooseWallet(option.value);
  }
});
window.dispatchEvent(new Event("eip6963:requestProvider"));

byId("wallet").addEventListener("change", ({ target }) => chooseWallet(target.value));
byId("settings").addEventListener("submit", (event) => {
  event.preventDefault();
  perform("network-status", async () => {
    settings = { endpoint: rpcEndpoint(byId("endpoint").value), chainId: chainId(byId("chain").value) };
    localStorage.setItem(storageKey, JSON.stringify(settings));
    setAccount([]);
    clearToken();
    showSavedTokens();
    populateSettings();
    await checkNetwork();
  });
});
byId("probe").addEventListener("click", () => perform("network-status", async () => {
  await checkNetwork();
  await refreshBalance();
}));
byId("connect").addEventListener("click", () => perform("wallet-status", () => refreshAccount("qrl_requestAccounts")));
byId("refresh").addEventListener("click", () => perform("wallet-status", () => refreshAccount("qrl_accounts")));
byId("switch-chain").addEventListener("click", () => perform("method-status", async () => {
  await providerRequest("wallet_switchQRLChain", chainSwitch(settings.chainId));
  await refreshAccount("qrl_accounts");
  status("method-status", `Wallet switched to ${settings.chainId}.`);
}));
byId("request-permission").addEventListener("click", () => perform("method-status", async () => {
  const result = await providerRequest("wallet_requestPermissions", accountPermission);
  byId("method-result").textContent = `wallet_requestPermissions: ${formatResult(result)}`;
  await refreshAccount("qrl_accounts");
}));
byId("sign-message").addEventListener("click", () => perform("method-status", async () => {
  await walletChain();
  const signer = account;
  const result = await providerRequest("personal_sign", signMessage(signer));
  byId("method-result").textContent = `personal_sign: ${formatResult(result)}`;
}));
byId("disconnect").addEventListener("click", () => perform("wallet-status", async () => {
  await providerRequest("wallet_revokePermissions", accountPermission);
  setAccount([]);
  byId("method-result").textContent = "";
  status("wallet-status", "Account permission revoked for this site.");
}));
byId("use-my-address").addEventListener("click", () => {
  if (account) byId("recipient").value = account;
});

function renderReview(items) {
  const rows = Object.entries(items).map(([key, value]) => {
    const box = document.createElement("div");
    const label = document.createElement("dt");
    const text = document.createElement("dd");
    label.textContent = key;
    text.textContent = value;
    box.append(label, text);
    return box;
  });
  byId("review-data").replaceChildren(...rows);
}

function savedTokenKey() {
  return `qrl-workbench-tokens-v1:${settings.chainId}:${settings.endpoint}`;
}

function savedTokens() {
  try {
    const entries = JSON.parse(localStorage.getItem(savedTokenKey()));
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
}

function showSavedTokens() {
  const options = savedTokens().map(({ address, symbol }) => new Option(symbol, address));
  byId("saved-tokens").replaceChildren(...options);
}

function clearToken() {
  token = undefined;
  byId("token-details").hidden = true;
  byId("token-balance").textContent = "—";
  status("token-status");
  updateControls();
}

async function readTokenBalance() {
  if (!token) throw new Error("Load a token first.");
  const holderInput = byId("token-holder").value.trim();
  const holder = canonicalAddress(holderInput || account);
  const loaded = token;
  const balance = await tokenBalance(settings.endpoint, loaded.address, holder);
  if (token === loaded && (holderInput || account === holder)) {
    byId("token-balance").textContent = `${formatTokenAmount(balance, loaded.decimals)} ${loaded.symbol}`;
  }
}

byId("token-holder").addEventListener("input", () => {
  byId("token-balance").textContent = "—";
});
byId("token-address").addEventListener("input", clearToken);
async function displayToken(address) {
  clearToken();
  token = await loadToken(settings.endpoint, address);
  byId("token-address").value = address;
  byId("token-name").textContent = `${token.name} (${token.symbol})`;
  byId("token-decimals").textContent = String(token.decimals);
  byId("token-details").hidden = false;
  const previous = savedTokens().filter((entry) => entry.address !== address);
  try {
    localStorage.setItem(savedTokenKey(), JSON.stringify([{ address, symbol: token.symbol }, ...previous].slice(0, 30)));
    showSavedTokens();
  } catch {
    status("token-status", "Token loaded. Browser storage is unavailable.");
  }
  if (account || byId("token-holder").value.trim()) await readTokenBalance();
}

byId("token-load").addEventListener("submit", (event) => {
  event.preventDefault();
  perform("token-status", async () => {
    await checkNetwork();
    await displayToken(canonicalAddress(byId("token-address").value));
  });
});

byId("token-balance-form").addEventListener("submit", (event) => {
  event.preventDefault();
  perform("token-status", async () => {
    byId("token-balance").textContent = "—";
    await checkNetwork();
    await readTokenBalance();
  });
});

byId("token-method").addEventListener("change", ({ target }) => {
  byId("mint-help").hidden = target.value !== "mint";
});

async function reviewTransaction(transaction, details, deployment = false) {
  status("submission-status");
  const gas = parseQuantity(await providerRequest("qrl_estimateGas", [transaction]));
  reviewed = {
    connection: active,
    settings,
    deployment,
    transfer: { ...transaction, gas: quantity(gas) },
  };
  renderReview({ ...details, "Gas limit": gas.toString(), "Chain ID": settings.chainId });
  byId("review-dialog").showModal();
}

byId("deploy-token").addEventListener("click", () => perform("token-status", async () => {
  await checkNetwork();
  await walletChain();
  const from = account;
  if (!from) throw new Error("Connect an account before reviewing a deployment.");
  const { default: artifact } = await import("./workbench-token.json");
  await reviewTransaction(
    { from, data: artifact.bytecode, value: "0x0" },
    { Action: "Deploy QRC-20", Token: "Workbench Test Token (WBT)", Minter: from, "Initial supply": "0 WBT" },
    true,
  );
}));

byId("token-source-panel").addEventListener("toggle", async ({ target }) => {
  const code = byId("token-source");
  if (!target.open || code.hasChildNodes()) return;
  const [{ default: source }, { highlight }] = await Promise.all([
    import("../contracts/WorkbenchToken.hyp?raw"),
    import("./highlight.js"),
  ]);
  code.replaceChildren(...highlight(source.trimEnd()));
});

byId("token-action").addEventListener("submit", (event) => {
  event.preventDefault();
  perform("token-status", async () => {
    await checkNetwork();
    await walletChain();
    const from = account;
    if (!from || !token) throw new Error("Connect an account and load a token first.");
    const recipient = canonicalAddress(byId("token-recipient").value);
    const amount = parseTokenAmount(byId("token-amount").value, token.decimals);
    const method = byId("token-method").value;
    const transaction = { from, to: token.address, value: "0x0", data: await tokenCalldata(method, recipient, amount) };
    await simulateTokenAction(settings.endpoint, transaction);
    await reviewTransaction(transaction, {
      Action: method === "mint" ? "Mint tokens" : "Transfer tokens",
      Token: `${token.name} (${token.symbol})`,
      Contract: token.address,
      From: from,
      Recipient: recipient,
      Amount: `${formatTokenAmount(amount, token.decimals)} ${token.symbol}`,
    });
  });
});

byId("transfer").addEventListener("submit", (event) => {
  event.preventDefault();
  perform("transfer-status", async () => {
    await checkNetwork();
    await walletChain();
    const from = account;
    if (!from) throw new Error("Connect an account before reviewing a transfer.");
    const to = canonicalAddress(byId("recipient").value);
    const amount = parseQrl(byId("amount").value);
    const transfer = { from, to, value: quantity(amount) };
    await reviewTransaction(transfer, { From: from, To: to, Amount: formatQrl(amount) });
  });
});
async function checkReceipt() {
  const { hash, settings: origin, deployment } = submitted;
  const receipt = await rpc(origin.endpoint, "qrl_getTransactionReceipt", [hash]);
  if (!receipt) {
    status("submission-status", "Transaction pending. Check the receipt again shortly.");
    return;
  }

  if (receipt.transactionHash?.toLowerCase() !== hash.toLowerCase()) {
    throw new Error("The RPC returned a receipt for a different transaction.");
  }
  const result = parseQuantity(receipt.status);
  if (result !== 1n) throw new Error("The transaction reverted.");
  const block = parseQuantity(receipt.blockNumber);
  status("submission-status", `Confirmed in block ${block}.`);

  if (deployment) {
    const address = canonicalAddress(receipt.contractAddress);
    if (origin.chainId === settings.chainId && origin.endpoint === settings.endpoint) {
      await checkNetwork();
      await displayToken(address);
    }
    status("submission-status", `Token deployed in block ${block} at ${address}.`);
  } else if (token && origin.chainId === settings.chainId && origin.endpoint === settings.endpoint && account) {
    await readTokenBalance();
  }
}

byId("check-receipt").addEventListener("click", () => perform("submission-status", checkReceipt));

byId("submit-transfer").addEventListener("click", () => {
  byId("review-dialog").close();
  perform("submission-status", async () => {
    const draft = reviewed;
    reviewed = undefined;
    if (!draft || draft.connection !== active || draft.settings !== settings || draft.transfer.from !== account) {
      throw new Error("The wallet, account, or network changed. Review the transaction again.");
    }
    await checkNetwork();
    await walletChain();
    const current = await providerRequest("qrl_accounts");
    if (!Array.isArray(current) || canonicalAddress(current[0]) !== draft.transfer.from) {
      throw new Error("The first authorized account changed. Review the transaction again.");
    }
    status("submission-status", "Waiting for wallet approval.");
    const hash = await providerRequest("qrl_sendTransaction", [draft.transfer]);
    if (typeof hash !== "string" || !/^0x[0-9a-f]{128}$/i.test(hash)) {
      throw new Error("The wallet did not return a transaction hash. Check its activity before retrying.");
    }
    submitted = { hash, settings: draft.settings, deployment: draft.deployment };
    byId("transaction-hash").textContent = hash;
    const link = byId("transaction-link");
    link.hidden = !defaults.explorer || draft.settings.chainId !== defaults.chainId;
    if (link.hidden) {
      link.removeAttribute("href");
    } else {
      const base = new URL(defaults.explorer);
      base.pathname = base.pathname.replace(/\/?$/, "/");
      link.href = new URL(`tx/${hash}`, base).href;
    }
    byId("transaction-result").hidden = false;
    await checkReceipt();
  });
});

populateSettings();
showSavedTokens();
updateControls();
perform("network-status", checkNetwork);
