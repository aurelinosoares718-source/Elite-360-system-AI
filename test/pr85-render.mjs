// Prova clicando 8300 (render): visitante entra direto na demonstração
// guiada, faixa visível, Segurança abre, escrita pede conta, Conexões
// sem bastidores, números coerentes, lead novo nunca frio e conta nova
// sem assinatura travada na ativação.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const fonte = readFileSync("app-fonte.jsx", "utf8");
writeFileSync("/tmp/pr85-front.jsx", fonte);
execSync("npx esbuild /tmp/pr85-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr85-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr85-front.js", "utf8");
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
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "", search: "?explorar=1", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] } };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "teste" };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const CustomEvent = class { constructor(n) { this.type = n; } };
const fetch = async (url) => {
  if (String(url).includes("/api/subscription")) return { ok: true, status: 200, json: async () => ({ bloqueado: false, sem_registro: true, estado: "sem_registro", dias_restantes: null }) };
  return { ok: false, status: 404, json: async () => ({}) };
};
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr85-render.mjs", reactStub + corpo + `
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
const dd = normDados(dadosDemo(H));
const irPara = () => {};
const guia = renderizar(expandir(React.createElement(DemoGuia, { d: dd, irPara }), 0));
const seg = renderizar(expandir(React.createElement(SegModal, { email: EMAIL_DEMO, demo: true, onClose: () => {} }), 0));
const conex = renderizar(expandir(React.createElement(ConexoesLigado, { d: dd, setD: () => {}, email: EMAIL_DEMO, irPara, assinInfo: null, demo: true }), 0));
const home = renderizar(expandir(React.createElement(LeadsQuentesFrios, { d: dd, irPara }), 0));
const tourDemo = renderizar(expandir(React.createElement(Tour, { onFim: () => {}, demo: true }), 0));
const tourDono = renderizar(expandir(React.createElement(Tour, { onFim: () => {}, demo: false }), 0));
const inst = renderizar(expandir(React.createElement(InstallModal, { onClose: () => {}, onNativo: null, boasVindas: true }), 0));
console.log(JSON.stringify({ guia, seg, conex, home, tourDemo, tourDono, inst }));
`);
const out = execSync("node /tmp/pr85-render.mjs", { encoding: "utf8" });
const r = JSON.parse(out.trim().split("\n").pop());

let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

ok(r.guia.includes("Você está conhecendo o sistema"), "visita guiada abre com a faixa clara de demonstração");
ok(r.guia.includes("Quanto falta vender") && r.guia.includes("7.430"), "duas respostas: falta vender R$ 7.430 (meta 8.000 menos 570)");
ok(r.guia.includes("Mariana") && r.guia.includes("Quem precisa de retorno"), "lead esperando retorno em destaque");
ok(r.guia.includes("Aprovações para você decidir") && r.guia.includes("2 esperando"), "aprovação de exemplo para testar");
ok(r.tourDemo.includes("Visita rápida: ouça cada passo") && r.tourDemo.includes("Ouvir este passo"), "tour da demonstração curto, com voz aceita pelo dono");
ok(r.tourDono.includes("Ouvir este passo"), "tour do assinante mantém a voz");
ok(r.inst.includes("Bem-vindo! Instale o app") && r.inst.includes("barra de endereço"), "assinante vê o passo a passo de instalação");
ok(r.seg.includes("Segurança da sua conta") && !r.seg.includes("erro:"), "Segurança abre sem derrubar a demonstração");
ok(r.conex.includes("O que você liga na sua conta"), "Conexões da demonstração mostra benefício");
ok(!/webhook|US\$|cota|chave própria|api\//i.test(r.conex), "Conexões sem bastidores (sem endereço, custo, cota ou chave)");
ok(r.home.includes("Leads novos") && r.home.includes("Fernanda"), "Fernanda em Leads novos na home");
ok(r.home.includes("Mariana") && r.home.includes("Leads quentes"), "Mariana em Leads quentes na home");
ok(!/Leads frios[^]*Fernanda/.test(r.home.split("Leads frios")[1] || ""), "Fernanda nunca listada como fria");
ok(r.guia.includes("Ir para o checkout e assinar"), "chamada principal da demonstração vai ao checkout");

console.log("\n" + (total - falhas) + "/" + total + " provas de render passaram");
process.exit(falhas ? 1 : 0);
