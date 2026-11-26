import { canonicalAddress, rpc } from "./qrl.js";

const addressArg = { name: "account", type: "address" };
const amountArg = { name: "amount", type: "uint256" };

async function encode(name, inputs = [], args = []) {
  const { encodeFunctionCall } = await import("@theqrl/web3-qrl-abi");
  return encodeFunctionCall({ type: "function", name, inputs }, args);
}

async function read(endpoint, to, name, type, inputs, args) {
  const result = await rpc(endpoint, "qrl_call", [{ to, data: await encode(name, inputs, args) }, "latest"]);
  if (typeof result !== "string" || !/^0x(?:[0-9a-f]{2})+$/i.test(result)) {
    throw new Error(`The contract did not return a value for ${name}.`);
  }
  const { decodeParameter } = await import("@theqrl/web3-qrl-abi");
  return decodeParameter(type, result);
}

export async function loadToken(endpoint, address) {
  const [name, symbol, decimals] = await Promise.all([
    read(endpoint, address, "name", "string"),
    read(endpoint, address, "symbol", "string"),
    read(endpoint, address, "decimals", "uint8"),
  ]);
  return { address, name, symbol, decimals: Number(decimals) };
}

export function tokenBalance(endpoint, address, holder) {
  return read(endpoint, address, "balanceOf", "uint256", [addressArg], [canonicalAddress(holder)]);
}

export async function tokenCalldata(method, recipient, amount) {
  if (method !== "transfer" && method !== "mint") throw new Error("Unsupported token action.");
  return encode(method, [addressArg, amountArg], [canonicalAddress(recipient), amount]);
}

export async function simulateTokenAction(endpoint, transaction) {
  const output = await rpc(endpoint, "qrl_call", [transaction, "latest"]);
  const { decodeParameter } = await import("@theqrl/web3-qrl-abi");
  if (output !== "0x" && decodeParameter("bool", output) !== true) {
    throw new Error("The token contract declined the call.");
  }
}

export function parseTokenAmount(input, decimals) {
  const value = input.trim();
  if (value.length > 350 || !/^\d+(?:\.\d+)?$/.test(value)) {
    throw new Error("Enter a positive decimal token amount.");
  }
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > decimals) {
    throw new Error(`This token supports at most ${decimals} fractional digits.`);
  }
  const units = BigInt(whole + fraction.padEnd(decimals, "0"));
  if (units <= 0n || units >= 2n ** 256n) throw new Error("Token amount is outside the uint256 range.");
  return units;
}

export function formatTokenAmount(amount, decimals) {
  const unit = 10n ** BigInt(decimals);
  if (!decimals) return amount.toString();
  const fraction = (amount % unit).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${amount / unit}${fraction ? `.${fraction}` : ""}`;
}
