// Gera os áudios prontos do tour (7400) com a voz travada do sistema.
// Lê os textos do TOUR em app-fonte.jsx, aplica o mesmo preparo de fala
// do front e do servidor, gera com o motor da voz única e grava MP3 em
// audio/tour-7500/. Rode de novo se qualquer texto do tour mudar:
//   node scripts/gerar-audios-tour.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { transformSync } from "@babel/core";
import ts from "typescript";

const raiz = new URL("..", import.meta.url).pathname;

// 1) Front: extrai TOUR e planoFala do app-fonte.jsx compilado.
const fonte = fs.readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);
const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
g.window = g;
const React = { Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }), useState: (v) => [typeof v === "function" ? v() : v, () => {}], useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "p", Consumer: "c" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "s", StrictMode: "st", startTransition: (f) => f() };
new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `\nwindow.__t = { TOUR, planoFala };\n`)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
const { TOUR, planoFala } = g.__t;
if (!Array.isArray(TOUR) || !TOUR.length) throw new Error("TOUR não encontrado");

// 2) Servidor: transpila voz-natural.ts e voz-kokoro.ts para usar o
// mesmo preparo e o mesmo motor da produção.
function transpilar(rel) {
  const src = fs.readFileSync(path.join(raiz, rel), "utf8");
  return ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
}
const dirTmp = path.join(raiz, ".tmp-voz-tour");
fs.mkdirSync(dirTmp, { recursive: true });
fs.writeFileSync(path.join(dirTmp, "voz-natural.mjs"), transpilar("lib/server/voz-natural.ts"));
fs.writeFileSync(path.join(dirTmp, "voz-kokoro.mjs"), transpilar("lib/server/voz-kokoro.ts").replace('from "./voz-natural"', 'from "./voz-natural.mjs"'));
const { gerarFalaSistema, VOZ_SISTEMA } = await import(path.join(dirTmp, "voz-kokoro.mjs"));

// 3) Gera um MP3 por passo fixo do tour.
const dirSaida = path.join(raiz, "audio", "tour-7500");
fs.mkdirSync(dirSaida, { recursive: true });
const manifesto = { voz: VOZ_SISTEMA.id, geradoEm: new Date().toISOString(), passos: [] };
for (let i = 0; i < TOUR.length; i++) {
  const passo = TOUR[i];
  const falado = planoFala(passo.t + ". " + passo.x, "natural").trechos.join(" ");
  const hash = crypto.createHash("sha256").update(falado).digest("hex");
  const mp3 = path.join(dirSaida, "passo-" + (i + 1) + ".mp3");
  const t0 = Date.now();
  if (fs.existsSync(mp3) && fs.statSync(mp3).size > 10000 && !process.argv.includes("--forcar")) {
    const dur = Number(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${mp3}"`).toString().trim());
    manifesto.passos.push({ passo: i + 1, titulo: passo.t, arquivo: "passo-" + (i + 1) + ".mp3", duracaoSeg: Math.round(dur * 10) / 10, hashTextoFalado: hash });
    console.log("passo", i + 1, passo.t, "-", dur.toFixed(1) + "s (já existia, mantido)");
    continue;
  }
  const fala = await gerarFalaSistema(falado, "natural");
  if (!fala) throw new Error("falha ao gerar o passo " + (i + 1));
  const wavTmp = path.join(dirTmp, "passo-" + (i + 1) + ".wav");
  fs.writeFileSync(wavTmp, Buffer.from(fala.audioBase64, "base64"));
  execSync(`ffmpeg -y -loglevel error -i "${wavTmp}" -codec:a libmp3lame -b:a 64k -ac 1 -ar 24000 "${mp3}"`);
  const dur = Number(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${mp3}"`).toString().trim());
  manifesto.passos.push({ passo: i + 1, titulo: passo.t, arquivo: "passo-" + (i + 1) + ".mp3", duracaoSeg: Math.round(dur * 10) / 10, hashTextoFalado: hash });
  console.log("passo", i + 1, passo.t, "-", dur.toFixed(1) + "s", "gerado em", ((Date.now() - t0) / 1000).toFixed(1) + "s");
}
fs.writeFileSync(path.join(dirSaida, "manifesto.json"), JSON.stringify(manifesto, null, 2) + "\n");
fs.rmSync(dirTmp, { recursive: true, force: true });
console.log("Áudios do tour gerados em audio/tour-7500/");
