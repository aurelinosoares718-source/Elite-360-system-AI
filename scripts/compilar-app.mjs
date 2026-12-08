// Compila o front do Elite 360 (6300): app-fonte.jsx e a fonte da
// verdade. Este script gera elite-app-6300.js (JSX pre-compilado e
// minificado) e elite-estilos-6300.css (Tailwind estatico), para o
// celular nunca transpilar nem gerar CSS em tempo de abertura.
// Uso: npm i -D @babel/core @babel/preset-react terser tailwindcss@3
//      node scripts/compilar-app.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import babel from "@babel/core";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const { code } = babel.transformSync(fonte, {
  presets: [["@babel/preset-react", { runtime: "classic" }]],
  comments: false, configFile: false, babelrc: false,
});
writeFileSync("/tmp/elite-app-compilado.js", code);
execSync("npx terser /tmp/elite-app-compilado.js --compress --mangle keep_fnames=true -o elite-app-6300.js", { stdio: "inherit" });
writeFileSync("/tmp/elite-tw.css", "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n");
writeFileSync("/tmp/elite-tw.config.js", "module.exports={content:['./app-fonte.jsx','./index.html'],theme:{extend:{}},plugins:[]};");
execSync("npx tailwindcss -c /tmp/elite-tw.config.js -i /tmp/elite-tw.css -o elite-estilos-6300.css --minify", { stdio: "inherit" });
console.log("elite-app-6300.js e elite-estilos-6300.css gerados.");
