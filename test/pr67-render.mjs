// Prova clicando 6000 (render): conta nova abre com estado vazio
// guiado, aprovar acontece em 1 toque com confirmacao visual, o
// indice de rotina leva a ferramenta pelo nome do trabalho (com
// rolagem suave e salto direto em movimento reduzido), o cartao do
// lead mostra o sinal de etapa e a trilha, e a Governanca continua
// acessivel no topo.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const fonte = readFileSync("app-fonte.jsx", "utf8");
writeFileSync("/tmp/pr67-front.jsx", fonte);
execSync("npx esbuild /tmp/pr67-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr67-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr67-front.js", "utf8");
const reactStub = `
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: { ...(props || {}), children: filhos.flat(9) }, filhos: filhos.flat(9) }),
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
writeFileSync("/tmp/pr67-render.mjs", reactStub + corpo + `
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
function coletar(no, acc) {
  if (no === null || no === undefined || typeof no !== "object") return acc;
  if (Array.isArray(no)) { no.forEach(x => coletar(x, acc)); return acc; }
  if (no.tipo && typeof no.tipo === "string" && no.tipo !== "Fragment" && /^[A-Z]/.test(no.tipo)) {
    try { const fn = eval(no.tipo); if (typeof fn === "function") return coletar(fn(no.props || {}), acc); } catch (e) {}
  }
  if (no.tipo === "button" && no.props && typeof no.props.onClick === "function") acc.push({ onClick: no.props.onClick, texto: renderizar(no.filhos) });
  (no.filhos || []).forEach(x => coletar(x, acc));
  return acc;
}
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

(async () => {
  RotCtx._valor = ROT.outros; PerfilCtx._valor = {}; IcpCtx._valor = "";

  // 1) Conta nova: dados nascem vazios e a tela de Leads guia o comeco
  const dadosNovos = lerDados("conta-nova@exemplo.test");
  ok(Array.isArray(dadosNovos.leads) && dadosNovos.leads.length === 0, "conta nova nasce sem leads, sem erro");
  const telaVazia = chamar("Leads", { leads: [], setLeads: () => {}, rows: [], setRows: () => {}, onVenda: () => {}, inbox: [] });
  ok(telaVazia.includes("Nenhum lead ainda"), "conta nova ve estado vazio guiado em Leads");
  ok(telaVazia.includes("Seu funil por etapa"), "funil por etapa visivel desde a conta nova");

  // 2) Aprovar em 1 toque, com a acao disparada apos a confirmacao
  let aprovou = 0;
  const pendente = { id: "a1", agente: "copy", tipo: "mensagem", titulo: "Enviar resposta ao cliente", texto: "Oi, Maria! Posso te ajudar a dar o proximo passo ainda hoje?", criadoEm: "2026-12-08", estado: "pendente" };
  const cartao = CartaoAprovacao({ p: pendente, perfil: {}, textoAtual: pendente.texto, onTexto: () => {}, onFazer: () => { aprovou++; }, onAjustar: () => {}, onRejeitar: () => {}, onAdiar: () => {}, onMelhorar: null, iaBusy: null, extras: null });
  const textoCartao = renderizar(cartao);
  ok(textoCartao.includes("O que vai acontecer") && textoCartao.includes("Prévia exata do resultado"), "cartao mostra o que vai acontecer e a previa exata");
  const botoes = coletar(cartao, []);
  const fazer = botoes.find(b => b.texto.trim() === "Fazer");
  ok(!!fazer, "botao Fazer presente no cartao");
  let toques = 0;
  fazer.onClick(); toques++;
  await new Promise(r => setTimeout(r, 800));
  ok(aprovou === 1 && toques < 3, "aprovacao feita em " + toques + " toque(s), menos de 3");
  const vazioAprov = chamar("AprovacoesClaras", { pendentes: [], perfil: {}, edits: {}, setEdits: () => {}, onFazer: () => {}, onRejeitar: () => {}, onAdiar: () => {}, onMelhorar: null, iaBusy: null, extrasDe: null, compacto: true });
  ok(vazioAprov.includes("Tudo decidido"), "sem pendencias, estado vazio confirma que esta tudo decidido");

  // 3) Indice de rotina: achar a funcao pelo nome do trabalho
  const rolagens = [];
  const classes = new Set();
  const elFalso = { scrollIntoView: (opts) => rolagens.push(opts), classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
  document.getElementById = (id) => (id === "sec-proposta" ? elFalso : null);
  const indice = IndiceRotina({ titulo: "O que você quer fazer?", subtitulo: "Ache pelo trabalho", grupos: ROTINA_CONTEUDO });
  const textoIndice = renderizar(indice);
  ok(textoIndice.includes("Montar a proposta") && textoIndice.includes("Responder objeção") && textoIndice.includes("Encontrar empresas para abordar"), "indice lista trabalhos pelo nome da rotina");
  const botoesIndice = coletar(indice, []);
  const proposta = botoesIndice.find(b => b.texto.includes("Montar a proposta"));
  ok(!!proposta, "item Montar a proposta tocavel no indice");
  proposta.onClick();
  ok(rolagens.length === 1 && rolagens[0].behavior === "smooth" && classes.has("secao-destacada"), "toque leva a ferramenta com rolagem suave e destaque");
  window.matchMedia = () => ({ matches: true });
  proposta.onClick();
  ok(rolagens[1] && rolagens[1].behavior === "auto", "movimento reduzido: salto direto, sem rolagem animada");
  window.matchMedia = () => ({ matches: false });
  const indiceCrescer = renderizar(IndiceRotina({ titulo: "O que você quer fazer?", subtitulo: "", grupos: ROTINA_CRESCIMENTO }));
  ok(indiceCrescer.includes("Criar ou melhorar o site") && indiceCrescer.includes("Montar a captação"), "indice de Crescimento lista site e captacao pelo trabalho");

  // 4) Leads: sinal de etapa no cartao e trilha com o que falta
  const agora = Date.now();
  const leads = [
    { id: 1, nome: "Maria Respondeu", data: hojeISO(), msg: "quero saber mais", convertido: false, historico: [] },
    { id: 2, nome: "Joao Esfriou", data: somaDiasISO(hojeISO(), -6), msg: "", convertido: false, historico: [] },
  ];
  const inbox = [{ id: 9, leadId: 1, canal: "whatsapp", texto: "quero saber mais", quando: new Date(agora - 2 * 3600000).toISOString(), lido: false }];
  const telaLeads = chamar("Leads", { leads, setLeads: () => {}, rows: [], setRows: () => {}, onVenda: () => {}, inbox });
  ok(telaLeads.includes("respondeu há 2h"), "cartao mostra o sinal respondeu ha 2h");
  ok(telaLeads.includes("esfriando"), "cartao mostra o sinal esfriando");
  ok(telaLeads.includes("Para avançar:"), "trilha diz o que falta para avancar");
  ok(telaLeads.includes("Em conversa") && telaLeads.includes("Proposta"), "trilha mostra as etapas do caminho");
  ok(telaLeads.includes("Seu funil por etapa"), "topo do funil separa por etapa");

  // 5) Governanca continua no topo e funcional
  const telaGov = chamar("GovModal", { email: "dono@exemplo.test", temGov: false, gerente: false, abas: [], onAbas: () => {}, onUnlock: () => {}, onLock: () => {}, onDefined: () => {}, onClose: () => {} });
  ok(telaGov.includes("Senha de Governança") && telaGov.includes("senha de acesso da equipe"), "tela de governanca abre e explica a senha da equipe");

  console.log(falhas ? "Render PR67: " + falhas + " falha(s)" : "Render PR67: tudo ok");
  process.exit(falhas ? 1 : 0);
})();
`);
execSync("node /tmp/pr67-render.mjs", { stdio: "inherit" });
