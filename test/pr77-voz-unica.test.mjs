// PR77 (8100): voz única do sistema. Prova que: a voz travada é uma
// só (pm_alex) e os estilos mudam só o ritmo; os áudios prontos do
// tour existem, têm duração e batem com o texto falado atual; o front
// fala pela voz do sistema (/api/voz-fala) e pelo arquivo pronto,
// com a voz do aparelho só como emergência; e a reprodução no iPhone
// usa o contexto de áudio liberado no toque (o caminho que toca mesmo
// quando a resposta chega depois, como no "Responde falando").
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { transformSync } from "@babel/core";
import ts from "typescript";

const raiz = new URL("..", import.meta.url).pathname;
let ok = 0, total = 0;
function t(nome, fn) { total++; try { fn(); ok++; console.log("ok -", nome); } catch (e) { console.log("FALHOU -", nome, "::", String(e && e.message || e).slice(0, 200)); } }
async function ta(nome, fn) { total++; try { await fn(); ok++; console.log("ok -", nome); } catch (e) { console.log("FALHOU -", nome, "::", String(e && e.message || e).slice(0, 200)); } }

// ---------- Servidor: funções puras do motor ----------
function transpilar(rel) {
  const src = fs.readFileSync(path.join(raiz, rel), "utf8");
  return ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
}
const dirTmp = path.join(raiz, ".tmp-pr77");
fs.mkdirSync(dirTmp, { recursive: true });
fs.writeFileSync(path.join(dirTmp, "voz-natural.mjs"), transpilar("lib/server/voz-natural.ts"));
fs.writeFileSync(path.join(dirTmp, "voz-kokoro.mjs"), transpilar("lib/server/voz-kokoro.ts").replace('from "./voz-natural"', 'from "./voz-natural.mjs"'));
const motor = await import(path.join(dirTmp, "voz-kokoro.mjs"));

t("voz travada é uma só: pm_alex em pt-br", () => {
  assert.equal(motor.VOZ_SISTEMA.id, "pm_alex");
  assert.equal(motor.VOZ_SISTEMA.idioma, "pt-br");
});
t("estilos mudam só o ritmo, dentro de faixa humana", () => {
  for (const id of ["natural", "locutor", "animado", "calmo", "comercial", "narrador"]) {
    const v = motor.velocidadeEstilo(id);
    assert.ok(v >= 0.85 && v <= 1.15, id + " fora da faixa: " + v);
  }
  assert.equal(motor.velocidadeEstilo("desconhecido"), 1.0);
});
t("limparFonemas tira sublinhados e espaços duplicados", () => {
  assert.equal(motor.limparFonemas("o_l_ˈa  eʊ   s_ˈow"), "olˈa eʊ sˈow");
  assert.equal(motor.limparFonemas(""), "");
});
t("partirFrasesVoz respeita o teto e não perde texto", () => {
  const texto = "Primeira frase curta. " + "Uma frase bem longa com várias partes, ".repeat(20) + "fim. Última frase.";
  const trechos = motor.partirFrasesVoz(texto);
  assert.ok(trechos.length >= 2);
  for (const tr of trechos) assert.ok(tr.length <= 340, "trecho grande: " + tr.length);
  assert.ok(trechos.join(" ").includes("Última frase."));
  assert.deepEqual(motor.partirFrasesVoz(""), []);
});
t("codificarWavBase64 gera WAV válido", () => {
  const amostras = new Float32Array(2400).fill(0.1);
  const buf = Buffer.from(motor.codificarWavBase64(amostras), "base64");
  assert.equal(buf.toString("ascii", 0, 4), "RIFF");
  assert.equal(buf.toString("ascii", 8, 12), "WAVE");
  assert.equal(buf.length, 44 + 2400 * 2);
});

// ---------- Front: caminhos de fala ----------
const fonte = fs.readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8");
t("front busca a fala na voz do sistema (/api/voz-fala)", () => {
  assert.ok(fonte.includes('chamarApiElite("/api/voz-fala"'));
  assert.ok(!fonte.includes('"/api/voz-estudio", { action: "falar"'));
});
t("tour toca do arquivo pronto com a voz travada", () => {
  assert.ok(fonte.includes("AUDIOS_TOUR"));
  assert.ok(fonte.includes("audioEstatico: AUDIOS_TOUR[i]"));
  assert.ok(fonte.includes("/audio/tour-7800/passo-1.txt"));
});
t("reprodução usa o contexto liberado no toque antes do elemento", () => {
  const ini = fonte.indexOf("async function tocarTrechoPremium");
  const fim = fonte.indexOf("async function tocarEstatico");
  assert.ok(ini > 0 && fim > ini, "tocarTrechoPremium não encontrado");
  const corpoFn = fonte.slice(ini, fim);
  const iCtx = corpoFn.indexOf("decodeAudioData");
  const iEl = corpoFn.indexOf("el.src = src");
  assert.ok(iCtx > 0 && iEl > iCtx, "contexto de áudio deve vir antes do elemento");
  assert.ok(fonte.includes("audioCtxCompartilhado.resume()"));
  assert.ok(fonte.includes("createBufferSource"));
});
t("voz do aparelho só aparece nas funções de emergência e no desbloqueio", () => {
  const ocorrencias = [...fonte.matchAll(/speechSynthesis\.speak/g)].map(m => m.index);
  assert.ok(ocorrencias.length >= 2);
  for (const pos of ocorrencias) {
    const antes = fonte.slice(Math.max(0, pos - 4000), pos);
    assert.ok(/function (desbloquearAudio|falarTrechoNavegador|falarTrechosNavegador)/.test(antes.slice(antes.lastIndexOf("function "))), "speechSynthesis fora da emergência em " + pos);
  }
});

// ---------- Áudios prontos do tour ----------
const manifesto = JSON.parse(fs.readFileSync(path.join(raiz, "audio/tour-7800/manifesto.json"), "utf8"));
t("manifesto do tour: voz travada e 11 passos com áudio real", () => {
  assert.equal(manifesto.voz, "pm_alex");
  assert.equal(manifesto.passos.length, 11);
  for (const p of manifesto.passos) {
    const arq = path.join(raiz, "audio/tour-7800", p.arquivo);
    assert.ok(fs.existsSync(arq), "falta " + p.arquivo);
    assert.ok(fs.statSync(arq).size > 10000, p.arquivo + " pequeno demais");
    const txtArq = arq.replace(/\.mp3$/, ".txt");
    const bytes = Buffer.from(fs.readFileSync(txtArq, "utf8").replace(/\s/g, ""), "base64");
    assert.ok(bytes.length > 10000 && (bytes.slice(0, 3).toString() === "ID3" || bytes[0] === 0xff), p.arquivo + " nao decodifica para audio mp3");
    assert.ok(p.duracaoSeg > 3, p.arquivo + " curto demais");
  }
});

// Front compilado para conferir o texto falado e o caminho do iPhone.
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);
function montarFront() {
  const usos = { ctxTocou: 0, elementoTocou: 0, synthFalou: 0 };
  class CtxFalso {
    constructor() { this.state = "suspended"; this.currentTime = 0; this.destination = {}; }
    resume() { this.state = "running"; return Promise.resolve(); }
    suspend() { this.state = "suspended"; return Promise.resolve(); }
    createBuffer() { return {}; }
    decodeAudioData() { return Promise.resolve({ duration: 0.05 }); }
    createBufferSource() {
      const fonteAudio = { buffer: null, connect() {}, start() { usos.ctxTocou++; setTimeout(() => { if (fonteAudio.onended) fonteAudio.onended(); }, 5); }, stop() {} };
      return fonteAudio;
    }
  }
  class AudioFalso {
    constructor() { this.currentTime = 0; this.paused = true; this.ended = false; }
    setAttribute() {}
    play() { usos.elementoTocou++; this.paused = false; setTimeout(() => { if (this.onended) this.onended(); }, 5); return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  const g = {
    addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 390,
    document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" },
    setTimeout, clearTimeout, setInterval, clearInterval, console,
    fetch: () => Promise.reject(new Error("sem rede")),
    AudioContext: CtxFalso, Audio: AudioFalso,
    speechSynthesis: { speak() { usos.synthFalou++; }, cancel() {}, pause() {}, resume() {}, getVoices: () => [] },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    atob: (s) => Buffer.from(s, "base64").toString("binary"),
  };
  g.window = g;
  const React = { Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }), useState: (v) => [typeof v === "function" ? v() : v, () => {}], useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "p", Consumer: "c" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "s", StrictMode: "st", startTransition: (f) => f() };
  new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `\nwindow.__t = { TOUR, planoFala, desbloquearAudio, tocarTrechoPremium, falarUnificado, pararFalaUnificada };\n`)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
  return { g, t: g.__t, usos };
}
const front = montarFront();

t("áudios do tour batem com o texto falado atual", () => {
  const { TOUR, planoFala } = front.t;
  assert.equal(TOUR.length, manifesto.passos.length);
  TOUR.forEach((passo, i) => {
    const falado = planoFala(passo.t + ". " + passo.x, "natural").trechos.join(" ");
    const hash = crypto.createHash("sha256").update(falado).digest("hex");
    assert.equal(hash, manifesto.passos[i].hashTextoFalado, "passo " + (i + 1) + " divergiu: regere os áudios");
  });
});

await ta("iPhone: depois do toque, a fala toca pelo contexto liberado (sem gesto novo)", async () => {
  const { desbloquearAudio, tocarTrechoPremium } = front.t;
  desbloquearAudio(); // o toque da pessoa
  const wav = "data:audio/wav;base64," + Buffer.from(motor.codificarWavBase64(new Float32Array(2400).fill(0.05)), "base64").toString("base64");
  const estado = { cancelado: false, pausado: false, audio: null, fonteCtx: null };
  // A resposta chega depois (sem gesto): mesmo assim tem que tocar.
  await new Promise(r => setTimeout(r, 30));
  const tocou = await tocarTrechoPremium(wav, estado);
  assert.equal(tocou, true);
  assert.ok(front.usos.ctxTocou >= 1, "devia tocar pelo contexto de áudio");
});

fs.rmSync(dirTmp, { recursive: true, force: true });
console.log("\nPR77 voz única:", ok + "/" + total, "verdes");
if (ok !== total) process.exit(1);
