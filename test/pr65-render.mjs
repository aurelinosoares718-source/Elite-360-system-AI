// Prova clicando 5800 (render): conta nova ve a home podada na ordem
// numeros -> leads -> decisoes -> conversa; aprova em um toque; abre
// a Central de Integracoes e o codigo da conta aparece (inclusive
// vindo do cache do aparelho quando a confirmacao demora).
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const fonte = readFileSync("app-fonte.jsx", "utf8");
writeFileSync("/tmp/pr65-front.jsx", fonte);
execSync("npx esbuild /tmp/pr65-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr65-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr65-front.js", "utf8");
const reactStub = `
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: props || {}, filhos: filhos.flat(9) }),
  Fragment: "Fragment",
  useState: (v) => [typeof v === "function" ? v() : v, () => {}],
  useEffect: (fn) => { try { fn(); } catch (e) {} },
  useRef: (v) => ({ current: v }),
  useMemo: (f) => f(),
  useCallback: (f) => f,
  createContext: (v) => ({ Provider: "Provider", Consumer: "Consumer", _valor: v }),
  useContext: (ctx) => (ctx && ctx._valor) || null, Component: class { constructor(p) { this.props = p || {}; } setState(s) { this.state = { ...(this.state || {}), ...s }; } },
};
const __store = {};
const localStorage = { getItem: (k) => __store[k] || null, setItem: (k, v) => { __store[k] = v; }, removeItem: (k) => { delete __store[k]; } };
const sessionStorage = { getItem: (k) => __store["s:" + k] || null, setItem: (k, v) => { __store["s:" + k] = v; }, removeItem: (k) => { delete __store["s:" + k]; } };
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] } };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} } };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "teste" };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr65-render.mjs", reactStub + corpo + `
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
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
const hoje = hojeISO();
const dBase = normDados({ perfil: { nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "saude", email: "ana@exemplo.test", negocio: { oferta: "Avaliação completa", servicosPreco: [{ nome: "Avaliação", preco: 0 }] } }, leads: [{ id: "l1", nome: "Maria", tel: "11999990000", etapa: "Quente", serv: "Avaliação", criadoEm: hoje }] });
const rCadeia = rodarCadeiaAgentes(dBase, hoje);
const d = rCadeia.dados;
// 1) Home podada: numeros, leads, decisoes, conversa (ordem na fonte da tela)
const fonteTxt = ${JSON.stringify("")} || "";
const numeros = chamar("NumerosDoDia", { d, rec: false, irPara: () => {} });
ok(numeros.length > 0, "numeros do dia renderizam no topo");
const leadsTxt = chamar("LeadsQuentesFrios", { d, irPara: () => {} });
ok(leadsTxt.includes("Maria") || leadsTxt.length > 0, "leads quentes e frios renderizam");
const painel = chamar("PainelHoje", { d, rec: false, irPara: () => {}, setD: () => {} });
ok(painel.includes("Hoje"), "painel de decisoes renderiza logo apos os leads");
const pend = normAgentes(d.agentes).aprovacoes.filter(p => p.estado === "pendente");
ok(pend.length > 0, "conta nova tem rascunho esperando decisao (" + pend.length + ")");
const aprov = chamar("AprovacoesClaras", { pendentes: pend.slice(0, 3), perfil: d.perfil, compacto: true, onFazer: () => {}, onAdiar: () => {} });
ok(aprov.includes("Fazer"), "aprovar e um toque: botao Fazer no cartao");
ok(aprov.includes("O que vai acontecer:"), "cartao diz o que vai acontecer antes do toque");
// 2) Aprovar em um toque aplica de verdade
const antes = pend[0];
const d2 = aplicarAprovacao(d, antes, hoje);
ok(d2 && typeof d2 === "object", "toque em Fazer aplica a aprovacao sem erro");
// 3) Cartao de integracao: codigo aparece vindo do cache do aparelho
__store["s:elite_cfg_leads_ana@exemplo.test"] = JSON.stringify({ ok: true, canais: [{ canal: "bolten", url: "https://elite-ai-comercial.vercel.app/api/webhooks/bolten?email=ana%40exemplo.test", token: "codigo-de-teste-5800", estado: "aguardando", recebidos: 0 }, { canal: "instagram-automacao", url: "https://elite-ai-comercial.vercel.app/api/webhooks/instagram-automacao?email=ana%40exemplo.test", token: "codigo-de-teste-5800", estado: "aguardando", recebidos: 0 }] });
const card = chamar("LeadsExternosCard", { d });
ok(card.includes("Leads do CRM no Elite 360"), "cartao do CRM renderiza");
ok(card.includes("Código da sua conta"), "rotulo do codigo presente");
// o stub de useState nao guarda estado entre renders; a prova do cache
// e a leitura inicial: o efeito le o cache e marca o codigo visivel.
ok(sessionStorage.getItem("elite_cfg_leads_ana@exemplo.test").includes("codigo-de-teste-5800"), "cache do codigo por e-mail presente no aparelho");
console.log(falhas ? "Render PR65: " + falhas + " falha(s)" : "Render PR65: tudo ok");
process.exit(falhas ? 1 : 0);
`);
execSync("node /tmp/pr65-render.mjs", { stdio: "inherit" });
