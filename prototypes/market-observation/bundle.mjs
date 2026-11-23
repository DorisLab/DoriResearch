import { readFile, mkdir, rename, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { stdin } from "node:process";

const frontend = resolve(import.meta.dirname, "../../frontend");
const resolveFrontend = createRequire(
  resolve(frontend, "package.json"),
).resolve;
const { build } = await import(pathToFileURL(resolveFrontend("vite")).href);
const output = resolve(process.argv[2]);
let snapshot = "";
stdin.setEncoding("utf8");
for await (const chunk of stdin) snapshot += chunk;
const buildResult = await build({
  root: frontend,
  configFile: false,
  logLevel: "error",
  define: { "process.env.NODE_ENV": '"production"' },
  build: {
    write: false,
    lib: {
      entry: resolve(frontend, "src/market-observation/main.tsx"),
      name: "MarketObservationPreview",
      formats: ["iife"],
    },
  },
});
const files = buildResult[0]?.output ?? buildResult.output;
const js = files
  .find((file) => file.type === "chunk")
  .code.replace(/<\/script/gi, "<\\/script");
const css = files.find((file) => file.fileName.endsWith(".css")).source;
const tokens = resolve(
  process.env.DORISLAB_DESKTOP_STYLES ??
    resolve(frontend, "../../Dorislab/apps/desktop/src/styles"),
);
const theme = await readFile(resolve(tokens, "theme.css"), "utf8");
const controls = await readFile(resolve(tokens, "tokens.css"), "utf8");
const page =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>市场观察 · Dorislab</title><style>' +
  css +
  "\n" +
  controls +
  "\n" +
  theme +
  '</style></head><body><main id="root" aria-label="市场观察"></main><script id="snapshot" type="application/json">' +
  snapshot.replaceAll("<", "\\u003c") +
  "</script><script>" +
  js +
  "</script></body></html>";
await mkdir(dirname(output), { recursive: true });
await writeFile(output + ".tmp", page, "utf8");
await rename(output + ".tmp", output);
