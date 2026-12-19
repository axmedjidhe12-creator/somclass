// Fails when Somali and English do not have the same keys, or when the code
// asks for a key that does not exist.
import { globSync, readFileSync } from "node:fs";
import en from "../src/i18n/en.js";
import so from "../src/i18n/so.js";

const flatten = (value, prefix = "") =>
  Object.entries(value).flatMap(([key, inner]) =>
    typeof inner === "object" ? flatten(inner, `${prefix}${key}.`) : `${prefix}${key}`
  );

const problems = [];
const english = new Set(flatten(en));
const somali = new Set(flatten(so));
for (const key of english) if (!somali.has(key)) problems.push(`so.js: missing ${key}`);
for (const key of somali) if (!english.has(key)) problems.push(`en.js: missing ${key}`);

const keys = flatten(en.translation);
for (const file of globSync("src/**/*.{js,jsx}")) {
  for (const [, quote, key] of readFileSync(file, "utf8").matchAll(/\bt\(\s*(["'`])(.+?)\1/g)) {
    // A template such as `schools.${status}` must match at least one key.
    const parts = quote === "`" ? key.split(/\$\{[^}]*\}/) : [key];
    const pattern = new RegExp(`^${parts.map((part) => part.replaceAll(".", "\\.")).join("[^.]+")}$`);
    if (!keys.some((known) => pattern.test(known))) problems.push(`${file}: unknown key ${key}`);
  }
  // t(condition ? "a.b" : "c.d")
  for (const [call] of readFileSync(file, "utf8").matchAll(/\bt\([^"'`()]+\?[^()]*/g)) {
    for (const [, key] of call.matchAll(/"([\w.]+)"/g)) {
      if (key.includes(".") && !keys.includes(key)) problems.push(`${file}: unknown key ${key}`);
    }
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Translations: ${english.size} keys in both languages.`);
