const keywords = new Set([
  "pragma", "hyperion", "contract", "function", "constructor", "event", "mapping", "returns", "return",
  "require", "emit", "if", "else", "for", "while", "type", "public", "private", "external", "internal",
  "constant", "immutable", "indexed", "view", "pure", "payable", "memory", "storage", "calldata",
]);
const literals = new Set(["true", "false", "msg", "block", "tx", "this"]);
const typeName = /^(?:address|string|bool|bytes\d*|u?int\d*)$/;
const pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*")|(\d[\w.]*)|([A-Za-z_$][\w$]*)/g;

// Splits Hyperion source into [kind, text] pairs. Joining every text gives back the source.
export function tokenize(source) {
  const tokens = [];
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    const [text, comment, string, number, word] = match;
    if (match.index > last) tokens.push(["", source.slice(last, match.index)]);
    last = match.index + text.length;
    let kind = "";
    if (comment) kind = "comment";
    else if (string) kind = "string";
    else if (number) kind = "number";
    else if (keywords.has(word)) kind = "keyword";
    else if (typeName.test(word)) kind = "type";
    else if (literals.has(word)) kind = "number";
    else if (/^\s*\(/.test(source.slice(last))) kind = "function";
    tokens.push([kind, text]);
  }
  if (last < source.length) tokens.push(["", source.slice(last)]);
  return tokens;
}

export function highlight(source) {
  return tokenize(source).map(([kind, text]) => {
    if (!kind) return text;
    const span = document.createElement("span");
    span.className = `tok-${kind}`;
    span.textContent = text;
    return span;
  });
}
