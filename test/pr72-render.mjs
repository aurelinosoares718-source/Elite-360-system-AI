// PR72 render (6500): prova clicando do motor de conteúdo por
// nicho. Com evidências da pesquisa salvas, o radar mostra o
// padrão da pesquisa; sem evidências, mostra o padrão do nicho
// com honestidade. Usar esta pauta leva ao Criador de posts com
// o gancho do padrão e a legenda falando com o cliente ideal.
import assert from "node:assert";
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);

function compilar() {
  const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
  g.window = g;
  const React = {
    Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
    useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
    useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
    __slots: [], __i: 0,
  };
  new Function("window", "document", "localStorage", "navigator", "location", "React", "ReactDOM", corpo + `
    window.__t = { RadarModelos, radarPautas, gerarPautasComEvidencia, legendaDaPauta, portaoQualidade, legendaDoNicho, clienteIdealNicho, hojeISO };
  `)(g.window, g.document, g.localStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
  return { g, React, t: g.__t };
}
function expandir(no, prof = 0) {
  if (!no || typeof no !== "object" || prof > 40) return no;
  if (Array.isArray(no)) return no.map(n => expandir(n, prof + 1));
  if (typeof no.tipo === "function") { try { return expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), prof + 1); } catch (e) { return { tipo: "erro", props: {}, filhos: [String(e && e.message || e)] }; } }
  return { ...no, filhos: (no.filhos || []).map(f => expandir(f, prof + 1)) };
}
function renderizar(Comp, props, React) { React.__i = 0; return expandir(Comp(props)); }
function chamar(fn, ...args) { const r = fn(...args); return r && typeof r.then === "function" ? r : Promise.resolve(r); }
function coletar(no, fn, acc = []) { if (no && typeof no === "object") { if (fn(no)) acc.push(no); (Array.isArray(no) ? no : (no.filhos || [])).forEach(f => coletar(f, fn, acc)); } return acc; }
function texto(no) { if (typeof no === "string" || typeof no === "number") return String(no); if (Array.isArray(no)) return no.map(texto).join(" "); if (no && typeof no === "object") return (no.filhos || []).map(texto).join(" "); return ""; }
const clicar = (no, rotulo) => { const b = coletar(no, n => n.props && typeof n.props.onClick === "function").find(n => texto(n).includes(rotulo)); assert.ok(b, "botão não encontrado: " + rotulo); return chamar(b.props.onClick, { preventDefault() {} }); };

const { React, t } = compilar();
const PF = { nicho: "dentista", empresa: "Clínica Sorriso Prime", cliente: "quem perdeu dente e quer voltar a mastigar", negocio: { publico: "adultos acima dos 40 anos", servico: "implantes dentários", oferta: "avaliação gratuita" } };
const EVS = [
  { titulo: "5 erros que destroem o seu implante", canal: "Canal X", views: 900000, dias: 3, url: "https://youtube.com/watch?v=1", fonte: "youtube", prova: "900.000 visualizações em 3 dias no YouTube" },
  { titulo: "Antes e depois: protocolo completo", canal: "Canal Y", views: 500000, dias: 5, url: "https://youtube.com/watch?v=2", fonte: "youtube", prova: "500 mil visualizações em 5 dias no YouTube" },
];
const H = t.hojeISO();

// 1) Radar com pesquisa salva: padrão da pesquisa, gancho do padrão
const dPesq = { perfil: PF, conteudoEvidencias: EVS };
let arq = renderizar(t.RadarModelos, { perfil: PF, d: dPesq, setD: () => {}, onUsarPauta: () => {}, onUsarTexto: () => {} }, React);
let txt = texto(arq);
assert.match(txt, /Padrão da pesquisa do seu nicho:\s+Erro comum/, "radar mostra o padrão da pesquisa");
assert.match(txt, /900.000 visualizações/, "radar mostra a evidência");
assert.match(txt, /erro/i, "gancho do padrão erro na tela");
assert.match(txt, /mastigar|dente|sorriso|implante|medo|vergonha/i, "gancho fala com o cliente ideal");

// 2) Radar sem pesquisa: padrão do nicho, sem prometer pesquisa
const dBanco = { perfil: PF };
arq = renderizar(t.RadarModelos, { perfil: PF, d: dBanco, setD: () => {}, onUsarPauta: () => {}, onUsarTexto: () => {} }, React);
txt = texto(arq);
assert.match(txt, /Padrão do seu nicho:/, "radar mostra o padrão do nicho");
assert.ok(!/Padrão da pesquisa/.test(txt), "sem pesquisa, a tela não promete pesquisa");
assert.match(txt, /Pesquisar o que está provando no nicho/, "convite honesto para pesquisar");

// 3) Usar esta pauta -> Criador de posts com o gancho do padrão
let pautaUsada = null;
arq = renderizar(t.RadarModelos, { perfil: PF, d: dPesq, setD: () => {}, onUsarPauta: (p) => { pautaUsada = p; }, onUsarTexto: () => {} }, React);
await clicar(arq, "Usar esta pauta");
assert.ok(pautaUsada && pautaUsada.padrao === "Erro comum", "pauta do padrão erro entregue ao planejador");
// usarPauta alimenta o Planejador com legendaDaPauta(pauta, perfil):
const legendaPlanejador = t.legendaDaPauta(pautaUsada, PF);
assert.match(legendaPlanejador, /erro/i, "legenda abre com o gancho do padrão");
assert.match(legendaPlanejador, /mastigar|dente|sorriso|implante|medo|vergonha|família|foto/i, "legenda fala com o cliente ideal do nicho");
assert.equal(t.portaoQualidade(legendaPlanejador, "post", PF, { antigenerico: true, conteudo: true, objetivo: pautaUsada.objetivo }).ok, true, "legenda da pauta passa na conferência antogenérico");

// 4) Três nichos na tela do radar: ganchos diferentes por nicho
const ganchos = {};
for (const [chave, pf] of [["implantes", PF], ["imob", { nicho: "imóveis de alto padrão", empresa: "Maison Imóveis", negocio: { servico: "imóveis de alto padrão", oferta: "visita exclusiva" } }], ["estetica", { nicho: "harmonizacao facial", empresa: "Studio Aura", negocio: { servico: "harmonização facial", oferta: "avaliação" } }]]) {
  const ps = t.radarPautas(pf, H, [], []);
  const d = { perfil: pf };
  const a = renderizar(t.RadarModelos, { perfil: pf, d, setD: () => {}, onUsarPauta: () => {}, onUsarTexto: () => {} }, React);
  ganchos[chave] = ps[0].gancho;
  assert.ok(texto(a).includes(ps[0].padrao), "radar " + chave + " mostra o padrão");
}
assert.match(ganchos.implantes, /mastigar|dente|sorriso|implante|medo|vergonha|dentadura|comer|clareamento/i);
assert.match(ganchos.imob, /imóvel|patrimônio|privacidade|visita|bairro|documentação|compra|financiamento/i);
assert.match(ganchos.estetica, /espelho|foto|pele|harmonização|natural|reunião|aniversário|artificial|procedimento|rosto/i);
assert.notEqual(ganchos.implantes, ganchos.imob);
assert.notEqual(ganchos.implantes, ganchos.estetica);

console.log("PR72 RENDER OK: radar com padrão da pesquisa e do banco, pauta leva ao criador, três nichos diferentes na tela.");
