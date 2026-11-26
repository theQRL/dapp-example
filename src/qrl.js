import { shake256 } from "@noble/hashes/sha3";
import { bytesToHex } from "@noble/hashes/utils";

const UNIT = 10n ** 18n;

export function chainId(value) {
  if (typeof value !== "string" || !/^(?:0x[0-9a-f]+|[0-9]+)$/i.test(value.trim())) {
    throw new Error("Enter a positive decimal or hexadecimal chain ID.");
  }
  const id = BigInt(value.trim());
  if (id <= 0n) throw new Error("Chain ID must be positive.");
  return quantity(id);
}

export function quantity(value) {
  return `0x${value.toString(16)}`;
}

export function parseQuantity(value) {
  if (typeof value !== "string" || !/^0x[0-9a-f]+$/i.test(value)) {
    throw new Error("The RPC returned an invalid hexadecimal quantity.");
  }
  return BigInt(value);
}

export function canonicalAddress(input) {
  const address = typeof input === "string" ? input.trim() : "";
  if (!/^q[0-9a-f]{128}$/i.test(address)) {
    throw new Error("Use a Q address with exactly 128 hexadecimal characters.");
  }
  const body = address.slice(1);
  const lower = body.toLowerCase();
  const hash = bytesToHex(shake256(lower, { dkLen: 64 }));
  const checked = Array.from(lower, (letter, index) =>
    Number.parseInt(hash[index], 16) >= 8 ? letter.toUpperCase() : letter,
  ).join("");
  if (body !== lower && body !== body.toUpperCase() && body !== checked) {
    throw new Error("The address checksum does not match.");
  }
  return `Q${checked}`;
}

export function parseQrl(input) {
  const value = input.trim();
  if (!/^\d+(?:\.\d{1,18})?$/.test(value)) {
    throw new Error("Use a decimal QRL amount with at most 18 fractional digits.");
  }
  const [whole, fraction = ""] = value.split(".");
  const planck = BigInt(whole) * UNIT + BigInt(fraction.padEnd(18, "0"));
  if (planck <= 0n || planck >= 2n ** 256n) {
    throw new Error("The amount must be positive and fit in a transaction.");
  }
  return planck;
}

export function formatQrl(planck) {
  const fraction = (planck % UNIT).toString().padStart(18, "0").replace(/0+$/, "");
  return `${planck / UNIT}${fraction ? `.${fraction}` : ""} QRL`;
}

export function rpcEndpoint(value) {
  const url = new URL(value.trim());
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new Error("Use an HTTP(S) endpoint without embedded credentials or a fragment.");
  }
  return url.href;
}

let requestId = 0;
export async function rpc(endpoint, method, params = []) {
  const id = ++requestId;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`RPC returned HTTP ${response.status}.`);
  const body = await response.json();
  if (body?.jsonrpc !== "2.0" || body.id !== id) throw new Error("Unexpected JSON-RPC reply.");
  if (body.error) throw new Error(body.error.message || "RPC request failed.");
  if (!Object.hasOwn(body, "result")) throw new Error("The RPC response has no result.");
  return body.result;
}
