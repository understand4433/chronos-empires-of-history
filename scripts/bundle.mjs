import { build } from "esbuild";
import fs from "node:fs";
const dir = process.argv[2];
if (!dir) throw Error("Укажите выходную папку службы");
fs.mkdirSync(dir, { recursive: true });
await build({
  entryPoints: ["server/start.mjs"],
  outfile: dir + "/start.mjs",
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node26",
  legalComments: "eof",
});
