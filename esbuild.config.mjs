import esbuild from "esbuild";
const harness = process.argv[2] === "harness";
await esbuild.build({
  entryPoints: [harness ? "harness/harness.ts" : "src/main.ts"],
  bundle: true,
  outfile: harness ? "harness/harness.js" : "main.js",
  format: harness ? "iife" : "cjs",
  platform: "browser",
  target: "es2020",
  external: harness ? [] : ["obsidian", "electron"],
  logLevel: "info",
  sourcemap: false,
});
