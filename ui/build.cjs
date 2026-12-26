const fs = require("node:fs");
const build = require("esbuild");
build.buildSync({
  entryPoints: ["main.tsx"],
  outfile: "../dist/app.js",
  bundle: true,
  minify: true,
  charset: "utf8",
  loader: { ".svg": "file" },
  assetNames: "[name]",
});
for (const asset of ["index.html", "icon.svg"])
  fs.copyFileSync(asset, "../dist/" + asset);
