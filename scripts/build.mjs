import { build } from "esbuild";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
await mkdir("docs", { recursive: true });
await build({
  entryPoints: { app: "web/main.tsx" },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  outdir: "docs",
  charset: "utf8",
  minify: true,
  legalComments: "none",
  jsx: "automatic",
  jsxImportSource: "preact",
  banner: { js: "/* RecallMint · See assets.txt for third-party notices. */" },
  logLevel: "info",
});
await copyFile("web/index.html", "docs/index.html");
const notices = await Promise.all(
  ["preact", "lucide-preact"].map(
    async (name) =>
      name +
      "\n\n" +
      (await readFile("node_modules/" + name + "/LICENSE", "utf8")).replaceAll("\r\n", "\n").trim(),
  ),
);
await writeFile("docs/assets.txt", notices.join("\n\n----------\n\n") + "\n");
