// Render PR31: fumaca dos 13 fluxos principais dos primeiros 10 minutos.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr31-front.jsx", fonte);
execSync("npx esbuild /tmp/pr31-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr31-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr31-front.js", "utf8");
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
const sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "", search: "", origin: "https://exemplo.test", pathname: "/" }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] }, isSecureContext: true };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {}, getContext: () => ({ drawImage: () => {} }), toDataURL: () => "data:image/jpeg;base64,QUJD" }), body: { appendChild: () => {}, removeChild: () => {} } };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "Mozilla/5.0 (iPhone) Safari", mediaDevices: null };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
class Audio { constructor() { this.src = ""; } play() { return Promise.resolve(); } pause() {} setAttribute() {} }
class Image { constructor() { this.naturalWidth = 800; this.naturalHeight = 600; } set src(v) { if (this.onload) this.onload(); } }
class FileReader { readAsDataURL() { this.result = "data:image/png;base64,QUJD"; if (this.onload) this.onload(); } }
class SpeechSynthesisUtterance { constructor(t) { this.text = t; } }
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr31-render.mjs", reactStub + corpo + `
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
const d = { ...rCadeia.dados, leads: [{ id: "l1", nome: "Maria", data: hoje, status: "Novo", proxAcaoData: hoje }], vendas: [{ data: hoje, valor: 250 }], reputacao: [{ autor: "João", nota: 5, respondida: false }], agenda: [{ data: hoje, status: "Agendado", titulo: "Avaliação" }] };
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// 1 login
const login = chamar("Auth", { onLogin: () => {}, onDemo: () => {} });
ok(login.includes("Entrar") || login.includes("Criar Conta"), "fluxo 1 login renderiza com entrada clara");
ok(login.includes("Explorar sem conta") && !login.includes("Conta identificada"), "fluxo 1b login sem revelar conta e com exploração sem conta");
// 2 onboarding
const check = chamar("ChecklistGuiado", { d, setD: () => {}, irPara: () => {}, onPerfil: () => {} });
ok(check.length > 10, "fluxo 2 onboarding/checklist renderiza");
// 3 numeros
const num = chamar("NumerosDoDia", { d, rec: false, irPara: () => {} });
ok(num.includes("Seu dia em números") && num.includes("Leads novos hoje") && num.includes("Aprovações esperando"), "fluxo 3 números do dia renderizam com dados reais");
// 4 chat texto
const chat = chamar("ChatElite", { d, setD: () => {}, email: "ana@exemplo.test", irPara: () => {}, irParaSec: () => {}, diag: { voz: true } });
ok(chat.includes("Conversa com o sistema") && chat.includes("Enviar"), "fluxo 4 chat de texto renderiza");
// 5 voz entra
const ditar = chamar("BotaoDitar", { onTexto: () => {}, rotulo: "Falar" });
ok(ditar.includes("Falar"), "fluxo 5 botão de voz renderiza");
// 6 voz sai
const ouvir = chamar("BotaoOuvir", { texto: "Olá", diag: { voz: true }, rotulo: "Ouvir" });
ok(ouvir.includes("Ouvir"), "fluxo 6 botão Ouvir renderiza");
// 7 foto editada
const editores = chamar("EditoresPro", { d, setD: () => {} });
ok(editores.includes("Enviar foto do aparelho") && editores.includes("Abrir o editor profissional"), "fluxo 7 editor de foto aceita foto do aparelho");
// 8 video editado
const estudio = chamar("EstudioVozVideo", { d, setD: () => {}, email: "ana@exemplo.test", irParaSec: () => {} });
ok(estudio.includes("Estúdio de Voz e Vídeo") && estudio.includes("Falar com o sistema"), "fluxo 8 estúdio de vídeo renderiza");
// 9 criar conteudo
ok(chat.includes("O que está bombando no meu nicho?"), "fluxo 9 sugestão de conteúdo com evidência visível");
// 10 aprovacoes
const pend = normAgentes(d.agentes).aprovacoes.filter(p => p.estado === "pendente");
const aprov = chamar("AprovacoesClaras", { pendentes: pend.slice(0, 4), perfil: d.perfil, onFazer: () => {} });
ok(aprov.includes("Fazer") && aprov.includes("Prévia exata do resultado"), "fluxo 10 aprovações claras com Fazer e prévia");
// 11 integracoes
const integ = chamar("CentralIntegracoes", { d, setD: () => {} });
ok(integ.length > 20, "fluxo 11 central de integrações renderiza");
const lig = chamar("ConexoesLigado", { d, setD: () => {}, noviEmail: false, alternarNoviEmail: () => {}, email: "ana@exemplo.test", irPara: () => {} });
ok(lig.includes("Testar o som agora") && lig.includes("Voz do sistema neste aparelho"), "fluxo 11b autoteste de voz visível em O que está ligado");
// 12 site builder
const site = chamar("ConstrutorSite", { d, setD: () => {} });
ok(site.includes("Construtor de site") || site.length > 50, "fluxo 12 construtor de site renderiza");
// 13 publicar/exportar
ok(estudio.includes("Enviar vídeo") || estudio.includes("Gravar com a câmera"), "fluxo 13 exportação de vídeo alcançável no estúdio");
ok(site.includes("Publicar") || site.includes("publicar") || site.includes("domínio"), "fluxo 13b publicação/domínio alcançável no construtor");

console.log(falhas ? "Render PR31: " + falhas + " falha(s)" : "Render PR31: tudo ok");
process.exit(falhas ? 1 : 0);
`);
execSync("node /tmp/pr31-render.mjs", { stdio: "inherit" });
