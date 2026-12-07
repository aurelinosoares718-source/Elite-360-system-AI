// Smoke test de renderização do PR 30: compila o JSX e renderiza a
// conversa, a sala do time e os cartões de aprovação com um React mínimo.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr30-front.jsx", fonte);
execSync("npx esbuild /tmp/pr30-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr30-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr30-front.js", "utf8");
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
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "", search: "", origin: "https://exemplo.test", pathname: "/" }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] } };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} } };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "teste" };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr30-render.mjs", reactStub + corpo + `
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
function chamar(nome, props) { const fn = eval(nome); return renderizar(fn(props)); }
const hoje = hojeISO();
const dBase = normDados({ perfil: { nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "saude", negocio: { oferta: "Avaliação completa", servicosPreco: [{ nome: "Avaliação", preco: 0 }] } } });
const rCadeia = rodarCadeiaAgentes(dBase, hoje);
const d = rCadeia.dados;
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
const chat = chamar("ChatElite", { d, setD: () => {}, email: "ana@exemplo.test", irPara: () => {}, irParaSec: () => {}, diag: { voz: true } });
ok(chat.includes("Conversa com o sistema"), "ChatElite renderiza");
ok(chat.includes("O que está bombando no meu nicho?"), "ChatElite mostra sugestões");
ok(chat.includes("Enviar"), "ChatElite tem botão de enviar");
const sala = chamar("SalaDoTime", { d, setD: () => {}, irPara: () => {} });
ok(sala.includes("Sala do time"), "SalaDoTime renderiza");
ok(sala.includes("Marina") && sala.includes("Rafael"), "SalaDoTime mostra agentes com nome");
ok(sala.includes("Verificou:"), "SalaDoTime mostra prova de trabalho");
ok(sala.includes("Rodar varredura agora"), "SalaDoTime tem varredura manual");
const pend = normAgentes(d.agentes).aprovacoes.filter(p => p.estado === "pendente");
ok(pend.length > 0, "fixture tem pendências");
const aprov = chamar("AprovacoesClaras", { pendentes: pend.slice(0, 4), perfil: d.perfil, onFazer: () => {} });
ok(aprov.includes("O que vai acontecer:"), "cartão explica o que vai acontecer");
ok(aprov.includes("Prévia exata do resultado"), "cartão mostra a prévia exata");
ok(aprov.includes("Fazer"), "cartão tem botão Fazer");
const hojeTxt = chamar("PainelHoje", { d, rec: false, irPara: () => {}, setD: () => {} });
ok(hojeTxt.includes("Precisa da sua decisão") || hojeTxt.includes("Hoje"), "PainelHoje renderiza com decisões claras");
console.log(falhas ? "Render PR30: " + falhas + " falha(s)" : "Render PR30: tudo ok");
process.exit(falhas ? 1 : 0);
`);
execSync("node /tmp/pr30-render.mjs", { stdio: "inherit" });
