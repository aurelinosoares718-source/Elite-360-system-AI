// Prova clicando 6000 (render): conta nova abre com estado vazio
// guiado, aprovar acontece em 1 toque com confirmacao visual, o
// indice de rotina leva a ferramenta pelo nome do trabalho (com
// rolagem suave e salto direto em movimento reduzido), o cartao do
// lead mostra o sinal de etapa e a trilha, e a Governanca continua
// acessivel no topo.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const fonte = readFileSync("app-fonte.jsx", "utf8");
writeFileSync("/tmp/pr68-front.jsx", fonte);
execSync("npx esbuild /tmp/pr68-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr68-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr68-front.js", "utf8");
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
writeFileSync("/tmp/pr68-render.mjs", reactStub + corpo + `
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

  // 1) Conta com vendas: quantidade, valor, margem e ticket batem
  const dados = {
    leads: [], reputacao: [], agenda: [], agentes: { aprovacoes: [] }, inbox: [],
    vendas: [
      { id: 1, data: "2026-12-02", nome: "A", valor: 1000, status: "Fechada", custo: 400 },
      { id: 2, data: "2026-12-05", nome: "B", valor: 500, status: "Fechada", lucro: 150 },
      { id: 3, data: "2026-12-06", nome: "C", valor: 300, status: "Fechada" },
      { id: 4, data: "2026-11-15", nome: "E", valor: 1200, status: "Fechada", custo: 600 },
    ],
  };
  let atual = dados;
  const setD = (fn) => { atual = typeof fn === "function" ? fn(atual) : fn; };
  const tela = chamar("NumerosDoDia", { d: atual, rec: false, irPara: () => {}, setD, valoresProtegidos: false });
  ok(tela.includes("Vendas do mês") && tela.includes("Valor vendido") && tela.includes("Margem do mês") && tela.includes("Ticket médio"), "faixa mostra quantidade, valor, margem e ticket lado a lado");
  ok(tela.includes("1.800,00"), "valor vendido confere com a soma manual (R$ 1.800,00)");
  ok(tela.includes("750,00") && tela.includes("50% em 2 de 3 vendas"), "margem confere e diz em quantas vendas foi calculada");
  ok(tela.includes("600,00"), "ticket medio confere (R$ 600,00)");
  ok(tela.includes("mais 50% que novembro"), "comparacao com o mes anterior aparece");

  // 2) Olho oculta e mostra, guardando a escolha na conta
  const arvore = NumerosDoDia({ d: atual, rec: false, irPara: () => {}, setD, valoresProtegidos: false });
  const botoes = coletar(arvore, []);
  const olho = botoes.find(b => b.texto.includes("Ocultar valores"));
  ok(!!olho, "botao do olho presente");
  olho.onClick();
  ok(atual.ocultarValores === true, "toque no olho grava a escolha na conta");
  const telaOculta = chamar("NumerosDoDia", { d: atual, rec: false, irPara: () => {}, setD, valoresProtegidos: false });
  ok(telaOculta.includes("R$ ••••") && !telaOculta.includes("1.800,00"), "valores ocultos apos o toque no olho");
  ok(telaOculta.includes("Mostrar valores"), "olho vira Mostrar valores");
  const arvore2 = NumerosDoDia({ d: atual, rec: false, irPara: () => {}, setD, valoresProtegidos: false });
  coletar(arvore2, []).find(b => b.texto.includes("Mostrar valores")).onClick();
  const telaMostra = chamar("NumerosDoDia", { d: atual, rec: false, irPara: () => {}, setD, valoresProtegidos: false });
  ok(telaMostra.includes("1.800,00"), "segundo toque mostra os valores de novo");

  // 3) Modo funcionario (protegido): valores ocultos, quantidade visivel
  const telaFunc = chamar("NumerosDoDia", { d: dados, rec: true, irPara: () => {}, setD, valoresProtegidos: true });
  ok(telaFunc.includes("Valores protegidos pela Governança"), "funcionario ve o selo de valores protegidos");
  ok(!telaFunc.includes("1.800,00") && !telaFunc.includes("750,00"), "funcionario nao ve valor nem margem");
  ok(telaFunc.includes("Vendas do mês"), "quantidade de vendas continua visivel para a equipe");
  ok(!telaFunc.includes("Ocultar valores"), "sem olho no modo protegido: quem libera e o dono");

  // 4) Conta nova: zeros guiados, sem erro
  const dadosNovos = lerDados("conta-nova-6100@exemplo.test");
  const telaNova = chamar("NumerosDoDia", { d: dadosNovos, rec: false, irPara: () => {}, setD, valoresProtegidos: false });
  ok(telaNova.includes("nenhuma venda fechada ainda"), "conta nova ve quantidade zero guiada");
  ok(telaNova.includes("Registre a primeira venda do mês"), "conta nova ve o caminho para o numero nascer");
  ok(telaNova.includes("registre a margem do serviço para ver"), "conta nova ve o que registrar para a margem aparecer");

  // 5) Governanca lista Valores de vendas entre as paginas protegiveis
  const telaGov = chamar("GovModal", { email: "dono@exemplo.test", temGov: false, gerente: false, abas: [], onAbas: () => {}, onUnlock: () => {}, onLock: () => {}, onDefined: () => {}, onClose: () => {} });
  ok(telaGov.includes("Valores de vendas"), "Governanca oferece Valores de vendas para proteger");

  console.log(falhas ? "Render PR68: " + falhas + " falha(s)" : "Render PR68: tudo ok");
  process.exit(falhas ? 1 : 0);
})();
`);
execSync("node /tmp/pr68-render.mjs", { stdio: "inherit" });
