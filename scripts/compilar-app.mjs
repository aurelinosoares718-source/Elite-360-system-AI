// Compila o front do Elite 360 (7400): app-fonte.jsx e a fonte da
// verdade. Este script gera elite-app-7400.js (JSX pre-compilado,
// sintaxe compativel com Safari antigo e minificado) e
// elite-estilos-7400.css (Tailwind estatico), para o celular nunca
// transpilar nem gerar CSS em tempo de abertura.
// Uso: npm i -D @babel/core @babel/preset-react @babel/preset-env terser tailwindcss@3
//      node scripts/compilar-app.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import babel from "@babel/core";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const { code } = babel.transformSync(fonte, {
  // preset-env com alvo Safari 12: sintaxe moderna (?. , ??, classes,
  // setas) vira codigo que o Safari do iPhone le sem travar a abertura.
  presets: [
    ["@babel/preset-env", { targets: { safari: "12", chrome: "80" }, modules: false }],
    ["@babel/preset-react", { runtime: "classic" }],
  ],
  comments: false, configFile: false, babelrc: false,
});
writeFileSync("/tmp/elite-app-compilado.js", code);
execSync("npx terser /tmp/elite-app-compilado.js --compress --mangle keep_fnames=true --ecma 2019 -o elite-app-7400.js", { stdio: "inherit" });
writeFileSync("/tmp/elite-tw.css", "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n");
writeFileSync("/tmp/elite-tw.config.js", "module.exports={content:['./app-fonte.jsx','./index.html'],theme:{extend:{}},plugins:[]};");
execSync("npx tailwindcss -c /tmp/elite-tw.config.js -i /tmp/elite-tw.css -o elite-estilos-7400.css --minify", { stdio: "inherit" });
console.log("elite-app-7400.js e elite-estilos-7400.css gerados.");
