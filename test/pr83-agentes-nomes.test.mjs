// PR83 — Time com nome: cada assistente com nome, o que ele cuida,
// estado em palavra simples e assinatura nos rascunhos.
// Roda com: node test/pr83-agentes-nomes.test.mjs
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);

let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
g.window = g;
const React = {
  Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
  useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
  useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
  __slots: [], __i: 0,
};
new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
  window.__t = { AGENTES, DIRETOR_TIME, pessoaDoAgente, estadoAgente, feedTrabalhoTime, classificarAprovacao, SalaDoTime, CartaoAprovacao, NOVIDADES, TOUR, hojeISO, normAgentes };
`)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
const t = g.__t;
const H = t.hojeISO();

// ---- nomes e cargos simples ----
eq(t.AGENTES.length, 16, "16 assistentes no time");
ok(t.AGENTES.every(a => a.pessoa && a.cuida && a.monograma && a.vigia), "todo assistente tem nome, o que ele cuida, o que vigia e monograma");
ok(t.AGENTES.every(a => a.pessoa.length <= 7), "nomes curtos e fáceis de falar");
eq(new Set(t.AGENTES.map(a => a.pessoa)).size, 16, "nomes únicos");
eq(new Set(t.AGENTES.map(a => a.monograma)).size, 16, "monogramas únicos");
eq(t.pessoaDoAgente("respostas").pessoa, "Lia", "Lia cuida das respostas");
eq(t.pessoaDoAgente("respostas").cuida, "cuida das respostas aos seus leads", "cargo da Lia em palavra simples");
eq(t.pessoaDoAgente("funil").pessoa, "Kai", "Kai vigia o funil");
eq(t.pessoaDoAgente("suporte").cuida, "responde suas avaliações", "cargo da Aline em palavra simples");
eq(t.pessoaDoAgente("diretor").pessoa, "Rafael", "Rafael coordena o time");
eq(t.pessoaDoAgente("diretor").cuida, "coordena o time todo", "cargo do Rafael em palavra simples");

// ---- estados ----
const dBase = { perfil: { email: "dono@exemplo.com" }, agentes: { tarefas: [], aprovacoes: [], orcamento: {} } };
eq(t.estadoAgente(dBase, "respostas", H).rotulo, "trabalhando", "sem tarefa anterior: varredura devida, trabalhando");
const dPend = { ...dBase, agentes: { tarefas: [{ id: "t1", agente: "respostas", criadoEm: H }], aprovacoes: [{ id: "a1", agente: "respostas", tarefaId: "t1", estado: "pendente" }], orcamento: {} } };
eq(t.estadoAgente(dPend, "respostas", H).rotulo, "aguardando sua aprovação", "rascunho pendente: aguardando sua aprovação");
const dPausado = { ...dBase, agentes: { tarefas: [{ id: "t2", agente: "ads", criadoEm: H }], aprovacoes: [], orcamento: { ads: { teto: 1, usado: 5, mes: H.slice(0, 7) } } } };
eq(t.estadoAgente(dPausado, "ads", H).rotulo, "pausado", "teto do mês atingido: pausado");
const dEmDia = { ...dBase, agentes: { tarefas: [{ id: "t3", agente: "social", criadoEm: H }], aprovacoes: [], orcamento: {} } };
eq(t.estadoAgente(dEmDia, "social", H).rotulo, "trabalhando", "rodou hoje: trabalhando");

// ---- feed assinado ----
const feed = t.feedTrabalhoTime(dPend, H, 5);
ok(feed.length > 0 && feed[0].pessoa === "Lia" && feed[0].cuida.includes("respostas"), "feed assina nome e frente");
eq(feed[0].estadoAssistente.rotulo, "aguardando sua aprovação", "feed mostra o estado do assistente");

// ---- aprovação assinada ----
const c = t.classificarAprovacao({ agente: "suporte", tipo: "avaliacao", titulo: "Responder avaliação", texto: "Obrigado pela avaliação!" }, {});
eq(c.pessoa, "Aline", "aprovação sabe quem preparou");
eq(c.cuida, "responde suas avaliações", "aprovação mostra o que ela cuida");

// ---- render: Sala do time e cartão ----
function expandir(no, prof = 0) {
  if (!no || typeof no !== "object" || prof > 60) return no;
  if (Array.isArray(no)) return no.map(n => expandir(n, prof + 1));
  if (typeof no.tipo === "function") { try { return expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), prof + 1); } catch (e) { return { tipo: "erro", props: {}, filhos: [String(e && e.stack || e)] }; } }
  const filhos = (no.filhos || []).map(f => (f && typeof f === "object" && !Array.isArray(f) && !("tipo" in f)) ? { tipo: "erro", props: {}, filhos: ["filho objeto inválido"] } : expandir(f, prof + 1));
  return { ...no, filhos };
}
function texto(no) { if (typeof no === "string" || typeof no === "number") return String(no); if (Array.isArray(no)) return no.map(texto).join(" "); if (no && typeof no === "object") return (no.filhos || []).map(texto).join(" "); return ""; }
function erros(no, acc = []) { if (no && typeof no === "object") { if (no.tipo === "erro") acc.push((no.filhos || []).join(" ")); (Array.isArray(no) ? no : (no.filhos || [])).forEach(f => erros(f, acc)); } return acc; }
React.__slots = []; React.__i = 0;
const sala = expandir(t.SalaDoTime({ d: dPend, setD: () => {}, irPara: () => {}, compacto: true }));
eq(erros(sala).length, 0, "Sala do time renderiza sem erro");
const txtSala = texto(sala);
ok(txtSala.includes("Lia") && txtSala.includes("cuida das respostas"), "Sala do time mostra nome e frente");
ok(txtSala.includes("aguardando sua aprovação"), "Sala do time mostra o estado");
ok(txtSala.includes("Rafael") && txtSala.includes("coordena o time todo"), "Sala do time apresenta o Rafael");
ok(txtSala.includes("Seu time contratado"), "Sala do time vende a equipe contratada");
React.__slots = []; React.__i = 0;
const salaCheia = expandir(t.SalaDoTime({ d: dPend, setD: () => {}, irPara: () => {}, compacto: false }));
eq(erros(salaCheia).length, 0, "Sala do time completa renderiza sem erro");
const txtCheia = texto(salaCheia);
ok(txtCheia.includes("Vigia e entrega") && txtCheia.includes("Atlas") && txtCheia.includes("Kai"), "cartões do time mostram o que cada um vigia e entrega");

React.__slots = []; React.__i = 0;
const cartao = expandir(t.CartaoAprovacao({ p: { id: "a1", agente: "suporte", tipo: "avaliacao", titulo: "Responder avaliação", texto: "Obrigado pela avaliação!", criadoEm: H }, perfil: {}, textoAtual: "Obrigado pela avaliação!", onTexto: () => {}, onFazer: () => {} }));
eq(erros(cartao).length, 0, "cartão de aprovação renderiza sem erro");
const txtCartao = texto(cartao);
ok(txtCartao.includes("Preparado por") && txtCartao.includes("Aline"), "cartão assina quem preparou");

// ---- tour e novidade ----
ok(t.TOUR.some(p => p.t.includes("Conheça seu time pelo nome") && p.x.includes("Lia")), "tour apresenta o time pelo nome");
const n90 = t.NOVIDADES.find(n => n.id === 91);
ok(!!n90 && n90.t.includes("Conheça seu time pelo nome"), "Novidade 91 apresenta o time");

console.log("\n" + (total - falhas) + "/" + total + " verdes");
if (falhas) process.exit(1);
