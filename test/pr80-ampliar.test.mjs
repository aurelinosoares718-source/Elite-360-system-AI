// PR80: o Ampliar abre no primeiro toque, sem exigir foco previo no
// campo. O toque direto (pointerdown) abre o editor grande na hora, o
// clique continua abrindo para quem usa teclado, e o toque que abre
// nunca fecha o editor pelo fundo. Confirmar e cancelar como estavam.
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const bundle = fs.readFileSync(new URL("../elite-app-8000.js", import.meta.url), "utf8");

let falhas = 0;
function ok(cond, nome) {
  if (cond) console.log("  ok  " + nome);
  else { falhas++; console.log("FALHA " + nome); }
}

// 1) Fonte: abertura no encostar do dedo, alvo de 44px, fundo protegido
ok(fonte.includes("function propsBotaoAmpliar"), "props do botao Ampliar existem");
ok(fonte.includes("onPointerDown") && fonte.includes("e.preventDefault()"), "toque direto abre sem gastar o toque focando o campo");
ok((fonte.match(/\{\.\.\.propsBotaoAmpliar/g) || []).length === 2, "CampoLongo e CampoTexto usam a abertura no primeiro toque");
ok((fonte.match(/min-h-\[44px\][^"]*">Ampliar/g) || []).length === 2, "botao Ampliar com alvo de toque de 44px");
ok(fonte.includes("fecharPeloFundo") && fonte.includes(">= 350"), "fundo ignora o clique final do toque que abriu");
ok(fonte.includes("Usar este texto") && fonte.includes("Cancelar"), "confirmar e cancelar continuam como estavam");

// 2) Render: toque direto sem foco previo abre o editor
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);
function compilar() {
  const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 390, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
  g.window = g;
  const React = {
    Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
    useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
    useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
    __slots: [], __i: 0,
  };
  new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
    window.__t = { CampoLongo, CampoTexto, EditorAmpliado, NOVIDADES };
  `)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
  return { React, t: g.__t };
}
function expandir(no, prof = 0) {
  if (!no || typeof no !== "object" || prof > 60) return no;
  if (Array.isArray(no)) return no.map(n => expandir(n, prof + 1));
  if (typeof no.tipo === "function") { try { return expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), prof + 1); } catch (e) { return { tipo: "erro", props: {}, filhos: [String(e && e.stack || e)] }; } }
  return { ...no, filhos: (no.filhos || []).map(f => expandir(f, prof + 1)) };
}
function coletar(no, acc = []) {
  if (!no || typeof no !== "object") return acc;
  if (Array.isArray(no)) { no.forEach(n => coletar(n, acc)); return acc; }
  acc.push(no);
  (no.filhos || []).forEach(f => coletar(f, acc));
  return acc;
}
function textoDe(no) { if (typeof no === "string" || typeof no === "number") return String(no); if (Array.isArray(no)) return no.map(textoDe).join(" "); if (no && typeof no === "object") return (no.filhos || []).map(textoDe).join(" "); return ""; }
function botaoPorTexto(arvore, rotulo) {
  return coletar(arvore).find(n => n.tipo === "button" && textoDe(n).trim() === rotulo);
}
const { React, t } = compilar();
function renderizar(Comp, props, slots) { React.__slots = slots; React.__i = 0; return expandir(Comp(props)); }
function toque(pointerType, button) {
  const ev = { pointerType, button, preveniu: 0, parou: 0, preventDefault() { ev.preveniu++; }, stopPropagation() { ev.parou++; } };
  return ev;
}

for (const [nome, Comp] of [["CampoLongo", t.CampoLongo], ["CampoTexto", t.CampoTexto]]) {
  // Toque direto de dedo, sem nenhum foco previo no campo
  let aberturas = [];
  const arv = renderizar(Comp, { value: "texto", onChange: () => {}, placeholder: "Escreva" }, [[false, (v) => aberturas.push(v)]]);
  const botao = botaoPorTexto(arv, "Ampliar");
  ok(!!botao && typeof botao.props.onPointerDown === "function", nome + ": botao Ampliar responde ao encostar do dedo");
  const ev = toque("touch", 0);
  botao.props.onPointerDown(ev);
  ok(aberturas.length === 1 && aberturas[0] === true, nome + ": primeiro toque abre o editor sem foco previo");
  ok(ev.preveniu === 1 && ev.parou === 1, nome + ": toque nao e gasto focando o campo nem vaza para tras");
  // Botao direito do mouse nao abre
  aberturas = [];
  botao.props.onPointerDown(toque("mouse", 2));
  ok(aberturas.length === 0, nome + ": botao direito do mouse nao abre");
  // Teclado: clique (Enter/Espaco no botao focado) continua abrindo
  aberturas = [];
  botao.props.onClick(toque("mouse", 0));
  ok(aberturas.length === 1 && aberturas[0] === true, nome + ": clique de teclado continua abrindo");
}

// 3) Editor: o toque que abriu nao fecha pelo fundo; depois fecha normal
{
  let cancelamentos = 0;
  const arv = renderizar(t.EditorAmpliado, { titulo: "Mensagem", valorInicial: "abc", onConfirmar: () => {}, onCancelar: () => { cancelamentos++; } }, [["abc", () => {}]]);
  const fundo = coletar(arv).find(n => n.props && n.props.role === "dialog");
  ok(!!fundo, "editor tem fundo clicavel");
  fundo.props.onClick();
  ok(cancelamentos === 0, "clique final do toque que abriu nao fecha o editor");
  const fechar = botaoPorTexto(arv, "Fechar");
  fechar.props.onClick();
  ok(cancelamentos === 1, "botao Fechar fecha na hora");
  await new Promise(r => setTimeout(r, 400));
  fundo.props.onClick();
  ok(cancelamentos === 2, "depois da abertura, tocar fora fecha como antes");
}

// 4) Novidade e pacote
const nov87 = t.NOVIDADES.find(n => n.id === 87);
ok(nov87 && nov87.t === "Ampliar abre no primeiro toque", "novidade 87 registrada");
ok(nov87 && !/token|webhook|api|cache|deploy|cabeçalho/i.test(nov87.x), "novidade 87 em linguagem simples");
ok(bundle.includes("propsBotaoAmpliar") && bundle.includes("primeiro toque"), "pacote publicado com a abertura no primeiro toque");

console.log(falhas === 0 ? "PR80: tudo verde" : "PR80: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
