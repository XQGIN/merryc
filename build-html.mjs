import { build } from "esbuild";
import { writeFile } from "node:fs/promises";

const result = await build({
  stdin: {
    contents: `
      import { createAuroraChristmasTree } from "./src/AuroraChristmasTreeEngine.js";
      const host = document.getElementById("winter");
      const instance = createAuroraChristmasTree(host);
      window.addEventListener("pagehide", event => {
        if (!event.persisted) instance.destroy();
      });
    `,
    resolveDir: process.cwd(),
    sourcefile: "standalone-entry.js"
  },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  legalComments: "inline",
  write: false
});

const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
await writeFile("冬夜来信.html", `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#02040b">
<title>冬夜来信 · 极光圣诞树</title>
<style>html,body,main{margin:0;width:100%;min-width:0;background:#02040b}</style>
</head>
<body><main id="winter"></main><script>${js}</script></body>
</html>`, "utf8");
console.log("已生成：冬夜来信.html");
