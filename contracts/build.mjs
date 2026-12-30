// Writes src/xmodel-code.json: the compiled contract and the fingerprint of the art, for deploy.html.
// Run after `forge build`:  node contracts/build.mjs        Only check, change nothing:  node contracts/build.mjs --check
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { SUPPLY, flat, traits } from "../src/card.js";

const at = (p) => new URL(p, import.meta.url), all = createHash("sha256");
// one hash per card over its 160 × 224 RGBA pixels and its features as JSON, then one hash over the thousand
for (let id = 1; id <= SUPPLY; id++) all.update(createHash("sha256").update(flat(id)).update(JSON.stringify(traits(id))).digest());
const out = JSON.stringify({ art: `0x${all.digest("hex")}`, code: JSON.parse(readFileSync(at("./out/XModel.sol/XModel.json"))).bytecode.object });
if (process.argv.includes("--check")) {
  const same = readFileSync(at("../src/xmodel-code.json"), "utf8") === out;
  console.log(same ? "src/xmodel-code.json is up to date" : "src/xmodel-code.json is NOT what the source gives");
  process.exit(same ? 0 : 1);
}
writeFileSync(at("../src/xmodel-code.json"), out);
console.log(`art ${JSON.parse(out).art}, contract ${(out.length / 2048).toFixed(1)} KB`);
