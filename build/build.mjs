import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(resolve(root, "build/modules.json"), "utf8"));
const source = manifest.modules.map((path) => readFileSync(resolve(root, path), "utf8")).join("");

if (process.argv.includes("--verify-baseline")) {
  const baseline = readFileSync(resolve(root, manifest.baseline));
  const candidate = Buffer.from(source, "utf8");
  if (!baseline.equals(candidate)) {
    let offset = 0;
    while (offset < baseline.length && offset < candidate.length && baseline[offset] === candidate[offset]) offset++;
    console.error(`FAIL: modular source differs from baseline at byte ${offset} (baseline ${baseline.length} bytes, candidate ${candidate.length} bytes)`);
    process.exitCode = 1;
  } else {
    console.log(`PASS: ${manifest.modules.length} fragments reproduce ${baseline.length} baseline bytes exactly.`);
  }
} else {
  try {
    new Script(source, { filename: "kepler-reach.bundle.js" });
    console.log(`PASS: syntax check for ${manifest.modules.length} ordered source fragments.`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}

if (!process.argv.includes("--verify-baseline") && !process.argv.includes("--verify")) {
  const output = resolve(root, process.argv[2] || "dist/KEPLER-REACH_modular.js");
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, source);
  console.log(`Built ${output} from ${manifest.modules.length} ordered source fragments.`);
}
