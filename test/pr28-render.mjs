// Smoke test de renderização do PR 27: compila o script inline do
// index.html com esbuild (valida o JSX) e renderiza EstudioVozVideo com um
// React mínimo, para pegar erro de runtime antes do deploy. Mesmo padrão
// do pr24-render.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr27-front.jsx", fonte);
execSync("npx esbuild /tmp/pr27-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr27-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr27-front.js", "utf8");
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
const PushManager = function () {};
navigator.serviceWorker = { ready: Promise.resolve({ pushManager: { getSubscription: async () => null, subscribe: async () => ({}) } }), register: async () => ({}), addEventListener: () => {}, removeEventListener: () => {} };
window.PushManager = PushManager;
window.Notification = Notification;
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr27-render.mjs", reactStub + corpo + `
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
const dadosBase = normDados({ perfil: { empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "saude", negocio: {} }, vozEstudio: { estiloVoz: "locutor", projetos: [{ id: "p1", titulo: "Vídeo da clínica", duracaoSeg: 42, formato: "9:16", estiloLegenda: "grande", cortes: [], palavras: [{ palavra: "oi", inicio: 0, fim: 0.3 }], musica: { titulo: "Calma", autor: "Alguém", url: "https://exemplo.test/m.mp3", volume: 0.25 }, transcricao: "oi", capaSeg: 0 }] } });
confere("EstudioVozVideo", { d: dadosBase, setD: () => {}, email: "a@b.com", irParaSec: () => {} }, "Estúdio de Voz e Vídeo com IA");
confere("EstudioVozVideo", { d: dadosBase, setD: () => {}, email: "a@b.com", irParaSec: () => {} }, "Falar com o sistema");
confere("EstudioVozVideo", { d: dadosBase, setD: () => {}, email: "a@b.com", irParaSec: () => {} }, "Editor de vídeo por pedido");
confere("EstudioVozVideo", { d: dadosBase, setD: () => {}, email: "a@b.com", irParaSec: () => {} }, "Vídeo da clínica");
confere("EstudioVozVideo", { d: normDados({ perfil: {} }), setD: () => {}, email: "a@b.com", irParaSec: () => {} }, "Enviar vídeo (até 5 min)");
console.log(falhas ? "Render PR27: " + falhas + " falha(s)" : "Render PR27: tudo ok");
process.exit(falhas ? 1 : 0);
`);
execSync("node /tmp/pr27-render.mjs", { stdio: "inherit" });
