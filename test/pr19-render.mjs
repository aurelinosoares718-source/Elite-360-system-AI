// Smoke test de renderização dos componentes novos do PR 19 (parte 4):
// compila o script inline do index.html com esbuild (valida o JSX) e
// renderiza AvisosPushCard, CaixaLeads e MetaLeadsCard com um React
// mínimo, para pegar erro de runtime antes do deploy. Mesmo padrão do
// pr16-render.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr19-front.jsx", fonte);
execSync("npx esbuild /tmp/pr19-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr19-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr19-front.js", "utf8");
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
writeFileSync("/tmp/pr19-render.mjs", reactStub + corpo + `
function renderizar(no) {
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x)).join(" ");
  if (typeof no === "object" && no.tipo) return renderizar(no.filhos);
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
confere("AvisosPushCard", { d: { perfil: {}, avisosPush: {} }, setD: () => {}, email: "a@b.com", irPara: () => {} }, "Permitir avisos no celular");
confere("CaixaLeads", { d: { perfil: { nichoTipo: "saude" } }, setD: () => {} }, "Caixa de leads");
confere("MetaLeadsCard", {}, "Leads de anúncios");
console.log(falhas ? "Render PR19: " + falhas + " falha(s)" : "Render PR19: tudo ok");
process.exit(falhas ? 1 : 0);
`);
execSync("node /tmp/pr19-render.mjs", { stdio: "inherit" });
