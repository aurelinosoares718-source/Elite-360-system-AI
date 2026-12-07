// Smoke test de renderização dos componentes novos do PR 21: compila o
// script inline do index.html com esbuild (valida o JSX) e renderiza
// PainelGoogleNumeros, ComandosProTime, MelhoriaResumo e PainelHoje com um
// React mínimo, para pegar erro de runtime antes do deploy. Mesmo padrão
// do pr19-render.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr21-front.jsx", fonte);
execSync("npx esbuild /tmp/pr21-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr21-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr21-front.js", "utf8");
const reactStub = `
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: props || {}, filhos: filhos.flat(9) }),
  Fragment: "Fragment",
  useState: (v) => [typeof v === "function" ? v() : v, () => {}],
  useEffect: () => {},
  useRef: (v) => ({ current: v }),
  useMemo: (f) => f(),
  useCallback: (f) => f,
  createContext: (v) => ({ Provider: "Provider", Consumer: "Consumer", _valor: v }),
  useContext: (ctx) => (ctx && ctx._valor) || null, Component: class { constructor(p) { this.props = p || {}; } setState(s) { this.state = { ...(this.state || {}), ...s }; } },
};
const localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "", search: "", origin: "https://exemplo.test", pathname: "/" }, matchMedia: () => ({ matches: false }) };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} } };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "teste" };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const PushManager = function () {};
navigator.serviceWorker = { ready: Promise.resolve({ pushManager: { getSubscription: async () => null, subscribe: async () => ({}) } }), register: async () => ({}), addEventListener: () => {}, removeEventListener: () => {} };
window.PushManager = PushManager;
window.Notification = Notification;
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr21-render.mjs", reactStub + corpo + `
function renderizar(no) {
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x)).join(" ");
  if (typeof no === "object" && no.tipo) {
    if (typeof no.tipo === "string" && no.tipo !== "Fragment" && /^[A-Z]/.test(no.tipo)) {
      try { const fn = eval(no.tipo); if (typeof fn === "function") return renderizar(fn(no.props || {})); } catch (e) {}
    }
    return renderizar(no.filhos);
  }
  return "";
}
function chamar(nome, props) {
  const fn = eval(nome);
  const arvore = fn(props);
  return renderizar(arvore);
}
let falhas = 0;
function confere(nome, props, esperado) {
  try {
    const txt = chamar(nome, props);
    if (txt.includes(esperado)) console.log("  ok  " + nome + " contém '" + esperado + "'");
    else { falhas++; console.log("FALHOU  " + nome + " sem '" + esperado + "'"); }
  } catch (e) { falhas++; console.log("FALHOU  " + nome + " lançou: " + (e && e.message)); }
}
const dadosBase = normDados({ perfil: { empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "saude", negocio: {} }, googleMetricas: { meses: [{ mes: "2026-12", origem: "manual", metricas: { ligacoes: 40, rotas: 60, buscas: 500, buscasCelular: 900, mapas: 200, mapasCelular: 600, site: 25, fotos: 30, conversas: 5 }, palavras: [{ termo: "clínica perto de mim", buscas: 120 }] }, { mes: "2026-11", origem: "manual", metricas: { ligacoes: 80, rotas: 50, buscas: 400, buscasCelular: 700, mapas: 150, mapasCelular: 500, site: 30, fotos: 90, conversas: 2 }, palavras: [] }] } });
confere("PainelGoogleNumeros", { d: dadosBase, setD: () => {}, email: "a@b.com", irPara: () => {} }, "Seu Google em números");
confere("PainelGoogleNumeros", { d: dadosBase, setD: () => {}, email: "a@b.com", irPara: () => {} }, "O que fazer com isso");
confere("PainelGoogleNumeros", { d: normDados({ perfil: {} }), setD: () => {}, email: "a@b.com", irPara: () => {} }, "Nenhum mês guardado ainda");
confere("ComandosProTime", { d: dadosBase, setD: () => {}, irPara: () => {} }, "Comandos pro time");
confere("ComandosProTime", { d: dadosBase, setD: () => {}, irPara: () => {} }, "Mandar pro time");
confere("MelhoriaResumo", { d: dadosBase, setD: () => {}, irPara: () => {} }, "Melhoria Contínua");
confere("MelhoriaResumo", { d: dadosBase, setD: () => {}, irPara: () => {} }, "Auditar agora");
confere("PainelHoje", { d: dadosBase, rec: false, irPara: () => {}, setD: () => {} }, "Comandos pro time");
console.log(falhas ? "Render PR21: " + falhas + " falha(s)" : "Render PR21: tudo ok");
process.exit(falhas ? 1 : 0);
`);
execSync("node /tmp/pr21-render.mjs", { stdio: "inherit" });
