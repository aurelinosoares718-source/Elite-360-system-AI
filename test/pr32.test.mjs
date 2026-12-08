// PR32: regressao da tela preta pos-cadastro + limite de erro.
// Causa raiz (3400): App lia nuvem.st/reaut, variaveis que vivem em Dados;
// ReferenceError no render derrubava a arvore inteira apos o cadastro.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// Estatico: App nao pode ler nuvem/reaut fora de escopo; Dados recebe modalLivre/demo.
ok(!/modalPrioritario\(\{ reaut: !demo && nuvem/.test(html), "App nao le nuvem fora de escopo na fila de modais");
ok(/modalLivre=\{modalTopo === ""\} demo=\{demo\}/.test(html), "App passa modalLivre e demo para Dados");
ok(/modalLivre && !demo && nuvem\.st\.fase === "deslogado" && reaut/.test(html), "Dados mostra reaut so com fila livre, fora da demo");
ok((html.match(/const \[maisAbas, setMaisAbas\] = useState\(false\);/g) || []).length === 1 && html.indexOf("const [maisAbas") > html.indexOf('const [tab, setTab] = useState("hoje")'), "maisAbas declarado uma vez, no App que o usa");
ok(/class LimiteErro extends React\.Component/.test(html) && /getDerivedStateFromError/.test(html), "limite de erro existe");
ok(/<LimiteErro><RootApp \/><\/LimiteErro>/.test(html), "Root envolve o app no limite de erro");
ok(html.includes("Algo travou nesta tela") && html.includes("Recarregar") && html.includes("Voltar para a entrada"), "tela de recuperacao em portugues com os dois caminhos");
ok(/componentDidCatch[\s\S]{0,200}console\.error/.test(html), "limite registra o erro no console");
ok(html.includes('content="2026.12.08.8400"') && html.includes('{ id: 50, v: "2026.12.06.3500"'), "versao 3600 com historico da 3500");

// Render: cadastro fresco em cada nicho/tratamento abre a tela inicial.
writeFileSync("/tmp/pr32-front.jsx", readFileSync("app-fonte.jsx", "utf8")); // 5500: fonte JSX fora do index
execSync("npx esbuild /tmp/pr32-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr32-front.js --log-level=error", { stdio: "pipe" });
const compilado = readFileSync("/tmp/pr32-front.js", "utf8");
const stub = `
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: props || {}, filhos: filhos.flat(9) }),
  Fragment: "Fragment",
  useState: (v) => [typeof v === "function" ? v() : v, () => {}],
  useEffect: () => {}, useLayoutEffect: (fn) => { try { fn(); } catch (e) {} }, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f,
  createContext: (v) => ({ Provider: "Provider", Consumer: "Consumer", _valor: v }), useContext: (ctx) => (ctx && ctx._valor) || null,
  Component: class { constructor(p) { this.props = p || {}; } setState(s) { this.state = { ...(this.state || {}), ...s }; } },
  Children: { map: (c, f) => (Array.isArray(c) ? c.map(f) : f(c)) },
};
const __store = {};
const localStorage = { getItem: (k) => (k in __store ? __store[k] : null), setItem: (k, v) => { __store[k] = String(v); }, removeItem: (k) => { delete __store[k]; } };
const sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "https://elite-ai-comercial.vercel.app/", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/", hostname: "elite-ai-comercial.vercel.app", protocol: "https:", reload: () => {} }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] }, isSecureContext: true, confirm: () => false, innerWidth: 390 };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {}, setAttribute: () => {}, getContext: () => ({ drawImage: () => {} }), toDataURL: () => "data:image/jpeg;base64,QUJD" }), body: { appendChild: () => {}, removeChild: () => {} }, head: { appendChild: () => {} }, title: "" };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "Mozilla/5.0 (iPhone) Safari", mediaDevices: null, onLine: true };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
class Audio { constructor() { this.src = ""; } play() { return Promise.resolve(); } pause() {} setAttribute() {} }
class Image { constructor() { this.naturalWidth = 800; this.naturalHeight = 600; } set src(v) { if (this.onload) this.onload(); } }
class FileReader { readAsDataURL() { this.result = "data:image/png;base64,QUJD"; if (this.onload) this.onload(); } }
class SpeechSynthesisUtterance { constructor(t) { this.text = t; } }
class Blob { constructor() {} }
const URL = { createObjectURL: () => "blob:x", revokeObjectURL: () => {} };
const performance = { now: () => 0 };
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
const teste = `
function renderizar(no, prof) {
  prof = prof || 0; if (prof > 80) return "";
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x, prof + 1)).join(" ");
  if (typeof no === "object" && no.tipo) {
    if (typeof no.tipo === "string" && /^[A-Z]/.test(no.tipo) && no.tipo !== "Fragment" && no.tipo !== "Provider" && no.tipo !== "Consumer") {
      const fn = eval(no.tipo);
      if (typeof fn === "function") return renderizar(fn(no.props || {}), prof + 1);
    }
    return renderizar(no.filhos, prof + 1);
  }
  return "";
}
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
const nichos = [["saude", "Clínica Médica / Saúde & Estética"], ["imob", "Imobiliária / Construção Civil"], ["info", "Infoprodutos"], ["servicos", "Prestação de Serviços B2B"], ["produto", "Comércio / Produto Físico"], ["outros", "Outros"]];
const trats = ["Dr.", "Dra.", ""];
for (const [tipo, rotulo] of nichos) {
  for (const trat of trats) {
    const em = "teste." + tipo + (trat ? "." + trat.replace(".", "") : ".sem") + "@example.com";
    __store["elite_users_v1"] = JSON.stringify({ [em]: { salt: "s", hash: "h", sq: { q: "cidade", salt: "s2", hash: "h2" } } });
    __store["elite_session_v1"] = em;
    const base = lerDados(em);
    base.perfil = { ...base.perfil, nome: "Teste IA", trat, nicho: rotulo, nichoTipo: tipo, cliente: "Cliente ideal de teste" };
    __store[chaveDados(em)] = JSON.stringify(base);
    try {
      const txt = renderizar(RootApp({}));
      ok(txt.includes("Seu dia em números") && txt.length > 200, "cadastro fresco abre a tela inicial: " + tipo + " / trat=" + (trat || "vazio"));
    } catch (e) { ok(false, "cadastro fresco abre a tela inicial: " + tipo + " / trat=" + (trat || "vazio") + " (" + (e && e.message) + ")"); }
  }
}
// Conta vazia: numeros renderizam zerados, sem excecao.
try {
  const vazio = normDados(null);
  const num = renderizar(NumerosDoDia({ d: vazio, rec: false, irPara: () => {} }));
  ok(num.includes("Seu dia em números") && num.includes("Leads novos hoje"), "conta vazia renderiza os numeros do dia");
} catch (e) { ok(false, "conta vazia renderiza os numeros do dia (" + (e && e.message) + ")"); }
// Limite de erro: falha forcada mostra recuperacao, nao tela preta.
try {
  const limite = new LimiteErro({ children: "conteudo" });
  limite.setState(LimiteErro.getDerivedStateFromError(new Error("boom")));
  const tela = renderizar(limite.render());
  ok(tela.includes("Algo travou nesta tela") && tela.includes("Recarregar") && tela.includes("Voltar para a entrada"), "limite de erro mostra recuperacao na falha forcada");
  const limiteOk = new LimiteErro({ children: "conteudo bom" });
  ok(renderizar(limiteOk.render()).includes("conteudo bom"), "limite de erro nao interfere quando esta tudo bem");
} catch (e) { ok(false, "limite de erro (" + (e && e.message) + ")"); }
console.log(falhas === 0 ? "PR32 RENDER: tudo verde" : "PR32 RENDER: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
`;
writeFileSync("/tmp/pr32-run.mjs", stub + corpo + teste);
try { execSync("node /tmp/pr32-run.mjs", { stdio: "inherit" }); } catch (e) { falhas++; }
console.log(falhas === 0 ? "PR32: tudo verde" : "PR32: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
