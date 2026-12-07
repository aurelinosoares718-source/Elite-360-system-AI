// Smoke test de renderização do PR 31: compila o JSX e renderiza o
// Construtor de UGC com um React mínimo, conferindo persona do nicho,
// ganchos com contador, portão de autenticidade e custo declarado.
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
  useContext: (ctx) => (ctx && ctx._valor) || null,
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
const d = normDados({
  perfil: { empresa: "Clínica Luz", nicho: "Estética / Beleza", nome: "Ana", negocio: { oferta: "Avaliação completa", publico: "mulheres da região", briefing: { provas: "" } } },
  ofertas: [{ nome: "Avaliação com plano de tratamento", promessa: "Plano claro na primeira visita", inclui: ["Avaliação completa"] }],
  conteudoEvidencias: [{ fonte: "youtube", titulo: "Rotina real de skincare", prova: "412 mil visualizações em 20 dias", views: 412000, dias: 20 }],
  ugc: { projetos: [{ id: "ugc-1", titulo: "Cliente no espelho de casa · Indicação de amiga", frase: "Gente, olha essa ideia.", notaPortao: 100, estado: "pronto", videoUrl: "https://exemplo.test/ugc.mp4", prompt: "prompt de teste", roteiro: "roteiro" }] },
});
let texto = "";
try { texto = chamar("ConstrutorUGC", { d, setD: () => {}, email: "dono@exemplo.com", irParaSec: () => {} }); } catch (e) { console.log("ERRO ao renderizar ConstrutorUGC: " + e.message); process.exit(1); }
let pass = 0, fail = 0;
function ok(cond, nome) { if (cond) { pass++; console.log("  ok  " + nome); } else { fail++; console.log("FALHOU  " + nome); } }
ok(texto.includes("Construtor de UGC"), "render: título do construtor");
ok(texto.includes("Cliente no espelho de casa"), "render: persona do nicho de saúde");
ok(texto.includes("Indicação de amiga") && texto.includes("Reação") && texto.includes("Mostrando o produto"), "render: três estilos de fala");
ok(texto.includes("412 mil"), "render: evidência do radar citada");
ok(/de 18 palavras/.test(texto), "render: contador de palavras visível");
ok(texto.includes("Portão de autenticidade"), "render: portão de autenticidade visível");
ok(texto.includes("Vertical 9:16 caseiro"), "render: itens do portão listados");
ok(texto.includes("Como o vídeo é gerado"), "render: rota de geração declarada");
ok(texto.includes("Nada é publicado sem você assistir e aprovar"), "render: aprovação antes de publicar");
ok(texto.includes("Montar pacote pronto para gerar") || texto.includes("Gerar o vídeo UGC"), "render: botão de gerar presente");
ok(texto.includes("Copiar o prompt pronto"), "render: copiar o prompt pronto");
ok(texto.includes("Seus UGCs"), "render: lista de projetos com recibo");
ok(texto.includes("Conferi: aprovar e levar ao Planejador"), "render: aprovação do projeto pronto");
ok(/100\\s*\\/100/.test(texto), "render: nota do portão no recibo");
ok(!/FAL_KEY|RUNWAY_API_KEY|chave de API|token/i.test(texto), "render: nenhuma linguagem de chave na tela");
console.log("\\nPR31 RENDER: " + pass + " passaram, " + fail + " falharam");
if (fail) process.exit(1);
`);
execSync("node /tmp/pr31-render.mjs", { stdio: "inherit" });
