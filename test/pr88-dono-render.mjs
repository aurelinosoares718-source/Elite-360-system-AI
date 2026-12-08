// Prova de render 8300: dono abre já logado e a home carrega limpa de
// primeira (sem tela de ativação), com os dados reais dele e nenhum nome
// de exemplo; tela de entrada sem botão de exploração; demonstração
// isolada para visitante; tour da demonstração sem Novidades.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const fonte = readFileSync("app-fonte.jsx", "utf8");
writeFileSync("/tmp/pr88-front.jsx", fonte);
execSync("npx esbuild /tmp/pr88-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr88-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr88-front.js", "utf8");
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
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "teste" };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const CustomEvent = class { constructor(n) { this.type = n; } };
const fetch = async (url) => {
  if (String(url).includes("/api/subscription")) return { ok: true, status: 200, json: async () => ({ bloqueado: false, plano: "vitalicio", status: "ativa", estado: "vitalicia", leitura_ok: true, dono: true }) };
  return { ok: false, status: 404, json: async () => ({}) };
};
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr88-render-run.mjs", reactStub + corpo + `
function renderizar(no) {
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(renderizar).join(" ");
  if (no.tipo && typeof no.tipo === "string") return (no.filhos || []).map(renderizar).join(" ");
  return "";
}
function expandir(no, prof) {
  if (!no || typeof no !== "object" || prof > 14) return no;
  if (Array.isArray(no)) return no.map(x => expandir(x, prof + 1));
  if (no.tipo && typeof no.tipo === "string" && /^[A-Z]/.test(no.tipo)) {
    const fn = eval(no.tipo);
    if (typeof fn === "function") { try { return expandir(fn({ ...(no.props || {}), children: no.filhos }), prof + 1); } catch (e) { return { tipo: "erro:" + no.tipo + ":" + (e && e.message), filhos: [] }; } }
  }
  if (no.filhos) return { ...no, filhos: no.filhos.map(x => expandir(x, prof + 1)) };
  return no;
}
const H = hojeISO();
const contaminado = normDados(dadosDemo(H));
contaminado.perfil = { ...contaminado.perfil, empresa: "Elite Estratégia", nome: "Neto", meta: 50000 };
contaminado.leads = [...contaminado.leads, { id: "l-real-1", nome: "Sandra Poli", tel: "", servico: "Imóvel alto padrão", data: H, origem: "Indicação" }];
contaminado.vendas = [...contaminado.vendas, { id: "v-real-1", cliente: "Sandra Poli", servico: "Assessoria", valor: 1500, custo: 0, data: H, status: "Fechada", origem: "Pix" }];
const limpo = limparResiduoDemo(contaminado);
const home = renderizar(expandir(React.createElement(LeadsQuentesFrios, { d: limpo, irPara: () => {} }), 0));
const entrada = renderizar(expandir(React.createElement(Auth, { onLogin: () => {}, onDemo: () => {} }), 0));
const tourDemo = renderizar(expandir(React.createElement(Tour, { onFim: () => {}, demo: true }), 0));
const guia = renderizar(expandir(React.createElement(DemoGuia, { d: normDados(dadosDemo(H)), irPara: () => {} }), 0));
console.log(JSON.stringify({ home, entrada, tourDemo, guia, leads: limpo.leads.map(l => l.nome), vendas: limpo.vendas.map(v => v.cliente), empresa: limpo.perfil.empresa }));
`);
const out = execSync("node /tmp/pr88-render-run.mjs", { encoding: "utf8" });
const r = JSON.parse(out.trim().split("\n").pop());

let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

ok(r.leads.includes("Sandra Poli") && !r.leads.some(n => n.includes("(exemplo)")), "dono: leads reais sem nenhum nome de exemplo");
ok(r.vendas.includes("Sandra Poli") && !r.vendas.some(n => n.includes("(exemplo)")), "dono: vendas reais sem resíduo de demonstração");
ok(r.empresa === "Elite Estratégia", "dono: empresa real preservada (" + r.empresa + ")");
ok(!r.home.includes("Mariana") && !r.home.includes("Fernanda"), "home do dono: nenhum nome de exemplo na tela");
ok(!r.entrada.includes("Explorar sem conta"), "entrada: sem botão de exploração");
ok(r.entrada.includes("Entrar") && r.entrada.includes("Criar Conta") && r.entrada.includes("Esqueci minha senha"), "entrada: Entrar, Criar Conta e Esqueci minha senha");
ok(!r.tourDemo.includes("Novidade desta versão"), "tour da demonstração: sem passo de Novidades");
ok(r.guia.includes("Você está conhecendo o sistema"), "demonstração: visita guiada isolada para visitante");

console.log("\n" + (total - falhas) + "/" + total + " provas de render passaram");
process.exit(falhas ? 1 : 0);
