// PR87 — Ajustes finais da demonstração (Neto, iPhone 2026-12-08
// 16:18/16:26): Novidades fora da visita, botão "Instalar app" em
// todas as telas, tour curto com troca limpa e voz que nunca trava.
// Roda com: node test/pr87-demo-final.test.mjs
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);

let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const gravacoes = [];
const store = new Map();
const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 390, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); gravacoes.push(k); }, removeItem: (k) => store.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "?explorar=1", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
g.window = g;
g.SpeechSynthesisUtterance = class { constructor(texto) { this.text = texto; } };
globalThis.SpeechSynthesisUtterance = g.SpeechSynthesisUtterance;
let vozFala = true;
g.speechSynthesis = { speak(u) { if (vozFala) { if (u.onend) u.onend(); } else if (u.onerror) u.onerror({ error: "synthesis-failed" }); }, cancel() {}, pause() {}, resume() {}, getVoices: () => [{ lang: "pt-BR", name: "Voz de teste", voiceURI: "teste" }], addEventListener() {} };
g.AudioContext = class { constructor() { this.state = "running"; this.currentTime = 0; this.destination = {}; } resume() { return Promise.resolve(); } createBufferSource() { return { connect() {}, start() {}, stop() {} }; } decodeAudioData() { return Promise.reject(new Error("sem audio")); } };
g.webkitAudioContext = g.AudioContext;
const React = {
  Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
  useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
  useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
  __slots: [], __i: 0,
};
new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
  window.__t = { TOUR, TOUR_DEMO, passoNovidadeTour, notifsDemo, registrarNotificacao, lerNotificacoes, falarUnificado, NOVIDADES };
`)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
const t = g.__t;

// ---- tour da demonstração: curto, uma ideia por passo, sem Novidade ----
eq(t.TOUR_DEMO.length, 6, "tour da demonstração tem 6 passos curtos");
ok(t.TOUR_DEMO.every(p => p.x.length <= 170), "cada passo da visita cabe em poucos segundos de leitura");
ok(t.TOUR_DEMO.every(p => !/novidade/i.test(p.t + " " + p.x)), "nenhum passo da visita fala de Novidade");
ok(t.TOUR_DEMO[t.TOUR_DEMO.length - 1].x.includes("Instalar app"), "último passo aponta o botão Instalar app");
ok(fonte.includes("demo ? TOUR_DEMO : [...TOUR, ...passoNovidadeTour()]"), "visita usa o roteiro curto; assinante mantém o tour completo com a novidade da versão");
eq(t.passoNovidadeTour()[0].t, "Novidade desta versão", "passo de novidade continua existindo para o assinante");

// ---- troca limpa entre passos ----
ok(!fonte.includes('key={"t" + i}') && !fonte.includes('key={"x" + i}'), "título e texto do passo não remontam a cada troca (sem dois textos na tela)");
ok(fonte.includes('className="min-h-[132px]" aria-live="polite"'), "caixa do passo tem altura estável na troca");

// ---- voz na demonstração, sem travar ----
ok(fonte.includes('audioEstatico: demo ? "" : (AUDIOS_TOUR[i] || "")'), "na visita a voz fala o texto do passo da visita (sem arquivo do assinante)");
ok(fonte.includes("ouça cada passo ou leia no seu ritmo"), "texto do tour da visita reflete a voz funcionando");
ok(!fonte.includes("Visita rápida, só leitura"), "texto antigo de visita sem voz saiu");

async function provaVoz() {
  for (const [idx, passo] of t.TOUR_DEMO.entries()) {
    let fim = false;
    const r = await t.falarUnificado(passo.t + ". " + passo.x, { preset: "natural", audioEstatico: "", onFim: () => { fim = true; } });
    ok(fim && r.ok, "voz do passo " + (idx + 1) + " da visita fala e termina limpa (via " + r.via + ")");
  }
  vozFala = false;
  let fimFalha = false;
  const r2 = await t.falarUnificado(t.TOUR_DEMO[0].t + ". " + t.TOUR_DEMO[0].x, { preset: "natural", audioEstatico: "", onFim: () => { fimFalha = true; } });
  ok(fimFalha && !r2.ok, "se a voz do aparelho falhar, o passo termina limpo e o texto fica (sem travar)");
  vozFala = true;
}

// ---- Novidades fora da demonstração ----
ok(fonte.includes('if (demo) { localStorage.setItem("elite_app_versao", APP_VERSAO); return; }'), "versão nova não vira aviso na visita (registro silencioso)");
ok(fonte.includes("sem vigia de versão nova"), "vigia de versão desligado na visita");
ok(fonte.includes("!demo && r.waiting"), "versão pronta do instalador não avisa o visitante");
ok(fonte.includes("{!demo && (novaVersao || avisoUp) &&"), "faixa de atualização nunca aparece na visita");
ok(fonte.includes('modalTopo === "novi" && !demo'), "popup de Novidades nunca abre na visita");
ok(fonte.includes("demo ? abrirNotif : abrirNovi"), "sino do visitante abre só os Avisos");
ok(fonte.includes('aria-label={demo ? "Avisos" : "Novidades e avisos"}'), "sino da visita se chama Avisos, sem novidades");
ok(fonte.includes('!(demo && acao === "novi")'), "Funcionalidades da visita sem item Novidades");
ok(fonte.includes("roteiroGuia(its, demo)"), "guia da visita usa o roteiro sem atualizações");
ok(fonte.includes("demo ? [] : NOVIDADES.slice(0, 3)"), "guia da visita sem segmento de últimas atualizações");
ok(fonte.includes("if (demo) { abrirNotif(); return; }"), "qualquer caminho para Novidades na visita cai nos Avisos");
ok(!fonte.includes("NOVIDADES.slice(0, 5)"), "vitrine de Novidades na visita foi removida");

// ---- avisos da visita isolados dos avisos reais ----
const nd = t.notifsDemo();
eq(nd.length, 3, "visita mostra 3 avisos de exemplo");
ok(nd.every(n => n.lida === true), "avisos de exemplo não acendem o sino do visitante");
ok(nd.some(n => n.texto.includes("Mariana Costa")) && nd.some(n => n.texto.includes("R$ 570,00")), "avisos de exemplo contam a mesma história dos dados da visita");
ok(fonte.includes("demo ? notifsDemo() : lerNotificacoes()"), "avisos da visita nascem do exemplo, não do aparelho");
ok(fonte.includes("demo ? notifs.filter(n => !n.lida).length"), "contador do sino da visita conta só o exemplo");
g.__eliteDemo = true;
const antes = gravacoes.length;
t.registrarNotificacao("Lembrete", "teste da visita");
eq(gravacoes.length, antes, "aviso gerado na visita não grava nada no aparelho");
eq(t.lerNotificacoes().length, 0, "avisos reais do aparelho intocados pela visita");
g.__eliteDemo = false;
ok(fonte.includes("// Demonstração (8200): lembrete de exemplo não toca som"), "lembrete automático desligado na visita");
ok(fonte.includes("// Demonstração (8200): preferências da conta não entram na visita."), "preferências da conta fora da visita");

// ---- botão Instalar app em todas as telas ----
ok(fonte.includes('rel="noreferrer" className="rounded-full px-3 py-1 text-xs font-extrabold text-black" style={{ background: "linear-gradient(90deg,#DAC16D,#C9A959)" }}>Instalar app</a>'), "cabeçalho da visita: botão Instalar app levando ao checkout");
ok(fonte.includes('onClick={instalar} className="rounded-full px-3 py-1 text-xs font-extrabold text-black" style={{ background: "linear-gradient(90deg,#DAC16D,#C9A959)" }}>Instalar app</button>'), "cabeçalho do assinante: botão Instalar app com passo a passo");
ok(!fonte.includes("Instalar o app: ir para o checkout"), "nenhum botão menciona checkout");
ok(!fonte.includes("📱 Instalar App"), "rótulo antigo do assinante saiu");
ok(!fonte.includes(">Instalar agora</button>"), "botão nativo do modal virou Instalar app");
ok(!fonte.includes(">Instalar o app</button>"), "botão do cartão de Avisos virou Instalar app");
ok(fonte.includes('{demo ? "Instalar app" : "Ver o passo a passo completo"}'), "Guia: visita instala direto; assinante vê o passo a passo");
ok(fonte.includes('onInstalar={demo ? () => window.open(LINK_RENOVACAO, "_blank") : () => setInstOpen(true)}'), "Guia da visita leva ao checkout; assinante abre o passo a passo");
ok(fonte.includes('modalTopo === "inst" && !demo'), "passo a passo de instalação não abre na visita");
ok(fonte.includes('const LINK_RENOVACAO = "https://pay.cakto.com.br/33wmmrr_1417136"'), "checkout da assinatura é o destino da visita");

// ---- assinante mantém Novidades ----
ok(t.NOVIDADES[0].id >= 97 && t.NOVIDADES[0].v.endsWith("8200"), "Novidade da 8200 registrada para o assinante");
ok(fonte.includes("O que há de novo nesta versão"), "popup de novidade da versão continua para o assinante");

await provaVoz();
console.log("\nPR87 demo final: " + (total - falhas) + "/" + total + (falhas ? " — " + falhas + " FALHAS" : " — tudo verde"));
process.exit(falhas ? 1 : 0);
