// PR87 — Prova de renderização do tour: passagem por todos os passos
// da visita mostrando um texto só por vez (troca limpa), voz presente,
// nenhum passo de Novidade; assinante mantém o passo da versão.
// Roda com: node test/pr87-render.mjs
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);

let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 390, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "?explorar=1", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
g.window = g;
const React = {
  Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
  useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
  useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
  __slots: [], __i: 0,
};
new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
  window.__t = { Tour, TOUR, TOUR_DEMO, passoNovidadeTour };
`)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
const t = g.__t;

function expandir(no, textos, prof) {
  if (no == null || prof > 30) return;
  if (typeof no === "string" || typeof no === "number") { textos.push(String(no)); return; }
  if (Array.isArray(no)) { no.forEach(n => expandir(n, textos, prof + 1)); return; }
  if (typeof no === "object" && "tipo" in no) {
    if (typeof no.tipo === "function") { React.__i = 0; expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), textos, prof + 1); return; }
    (no.filhos || []).forEach(f => expandir(f, textos, prof + 1));
  }
}
function renderTour(demo, passo) {
  React.__slots = [[passo, () => {}], [false, () => {}], [false, () => {}], [null, () => {}]];
  React.__i = 0;
  const arvore = t.Tour({ onFim: () => {}, demo });
  const textos = [];
  expandir(arvore, textos, 0);
  return textos.join(" ").replace(/\s+/g, " ");
}

// ---- visita: passagem completa, um texto só por passo ----
const titulosDemo = t.TOUR_DEMO.map(p => p.t);
for (let k = 0; k < t.TOUR_DEMO.length; k++) {
  const tela = renderTour(true, k);
  ok(tela.includes(titulosDemo[k]), "visita passo " + (k + 1) + ": mostra \"" + titulosDemo[k] + "\"");
  const outros = titulosDemo.filter((_, j) => j !== k && tela.includes(titulosDemo[j]));
  ok(outros.length === 0, "visita passo " + (k + 1) + ": nenhum outro passo na tela (troca limpa)");
  ok(tela.includes("Ouvir este passo"), "visita passo " + (k + 1) + ": voz disponível");
  ok(tela.includes("Pular"), "visita passo " + (k + 1) + ": dá para pular");
  ok(tela.includes(k === t.TOUR_DEMO.length - 1 ? "Concluir" : "Próximo"), "visita passo " + (k + 1) + ": botão de avanço certo");
  ok(!tela.includes("Novidade desta versão"), "visita passo " + (k + 1) + ": sem passo de Novidade");
  ok(tela.includes("Passo " + (k + 1) + " de " + t.TOUR_DEMO.length), "visita passo " + (k + 1) + ": contador de passos certo");
}

// ---- assinante: tour completo com o passo da versão no fim ----
const totalAssinante = t.TOUR.length + t.passoNovidadeTour().length;
const ultimo = renderTour(false, totalAssinante - 1);
ok(ultimo.includes("Novidade desta versão"), "assinante: último passo traz a novidade da versão");
ok(ultimo.includes("Concluir"), "assinante: último passo conclui o tour");
const primeiro = renderTour(false, 0);
ok(primeiro.includes(t.TOUR[0].t) && !primeiro.includes("Novidade desta versão"), "assinante: primeiro passo é o roteiro fixo, sem novidade adiantada");
ok(primeiro.includes("Ouvir este passo"), "assinante: voz disponível no tour");

console.log("\nPR87 render: " + (total - falhas) + "/" + total + (falhas ? " — " + falhas + " FALHAS" : " — tudo verde"));
process.exit(falhas ? 1 : 0);
