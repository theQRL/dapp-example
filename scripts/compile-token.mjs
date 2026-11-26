import { readFile, writeFile } from "node:fs/promises";
import hypc from "@theqrl/hypc";

const file = "WorkbenchToken.hyp";
const content = await readFile(new URL(`../contracts/${file}`, import.meta.url), "utf8");
const output = JSON.parse(hypc.compile(JSON.stringify({
  language: "Hyperion",
  sources: { [file]: { content } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { "*": { "*": ["abi", "qrvm.bytecode.object"] } },
  },
})));

const errors = output.errors?.filter(({ severity }) => severity === "error") ?? [];
if (errors.length) throw new Error(errors.map((error) => error.formattedMessage).join("\n"));
const contract = output.contracts?.[file]?.WorkbenchToken;
const bytecode = contract?.qrvm?.bytecode?.object;
if (!/^(?:[0-9a-f]{2})+$/i.test(bytecode ?? "") || !Array.isArray(contract.abi)) {
  throw new Error("Hyperion did not emit the QRC-20 deployment artifact.");
}
await writeFile(
  new URL("../src/workbench-token.json", import.meta.url),
  `${JSON.stringify({ compiler: hypc.version(), abi: contract.abi, bytecode: `0x${bytecode}` }, null, 2)}\n`,
);
