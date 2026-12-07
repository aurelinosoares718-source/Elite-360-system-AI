// Smoke test de renderização dos componentes novos do PR 14 (parte 1):
// compila o script inline do index.html com esbuild (valida o JSX) e
// renderiza ChecklistGuiado, IndiceSaude, RelatorioMensal e BlocoProximaAcao
// com um React mínimo, para pegar erro de runtime antes do deploy.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr14-front.jsx", fonte);
execSync("npx esbuild /tmp/pr14-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr14-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr14-front.js", "utf8");
// React mínimo: hooks simples, createElement devolve árvore de objetos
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
const window = { open: () => null, addEventListener: () => {}, location: { hash: "", href: "" }, matchMedia: () => ({ matches: false }) };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} } };
const navigator = { clipboard: { writeText: async () => {} } };
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr14-render.mjs", reactStub + corpo + `
function renderizar(no, prof) {
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x, prof)).join(" ");
  if (typeof no === "object" && no.tipo) return renderizar(no.filhos, prof);
  return "";
}
function chamar(nome, props) {
  const fn = eval(nome);
  const arvore = fn(props);
  return renderizar(arvore, 0);
}
const dTeste = normDados({ perfil: { empresa: "Clínica Luz", nicho: "Estética / Beleza", meta: 10000, servicos: [{ nome: "Avaliação" }], negocio: { posicionamento: "Harmonização natural", publico: "Mulheres 30-50" } }, leads: [{ id: 1, nome: "Maria", data: hojeISO(), msg: "quanto custa?" }, { id: 2, nome: "João", data: "2026-11-28", msg: "oi" }], vendas: [{ id: 1, data: hojeISO(), valor: 500, status: "Fechada" }], agenda: [{ id: 1, data: hojeISO(), status: "Concluído" }] });
let falhas = 0;
function confere(nome, texto, esperado) {
  if (texto.includes(esperado)) console.log("  ok  " + nome + " contém '" + esperado + "'");
  else { falhas++; console.log("FALHOU  " + nome + " sem '" + esperado + "'"); }
}
const tChecklist = chamar("ChecklistGuiado", { d: dTeste, setD: () => {}, irPara: () => {}, onPerfil: () => {} });
confere("ChecklistGuiado", tChecklist, "Checklist de configuração");
confere("ChecklistGuiado", tChecklist, "Perfil permanente do negócio");
confere("ChecklistGuiado", tChecklist, "Primeira vitória alcançada");
confere("ChecklistGuiado", tChecklist, "Em breve");
confere("ChecklistGuiado sem foco", tChecklist, "Qual tarefa mais toma o seu tempo hoje?");
confere("ChecklistGuiado sem foco", tChecklist, "Responder leads");
const dFoco = normDados({ perfil: { empresa: "Clínica Luz", nicho: "Estética / Beleza" }, checklist: { feitos: {}, foco: "anuncios" } });
const tFoco = chamar("ChecklistGuiado", { d: dFoco, setD: () => {}, irPara: () => {}, onPerfil: () => {} });
confere("ChecklistGuiado com foco", tFoco, "Comece por uma só:");
confere("ChecklistGuiado com foco", tFoco, "Conta de anúncios");
confere("ChecklistGuiado com foco", tFoco, "Teste de uma semana");
confere("ChecklistGuiado com foco", tFoco, "Comece por aqui");
confere("ChecklistGuiado com foco", tFoco, "Trocar a resposta");
const tSaude = chamar("IndiceSaude", { d: dTeste, rec: false });
confere("IndiceSaude", tSaude, "Índice de saúde do negócio");
confere("IndiceSaude", tSaude, "Progresso da meta");
confere("IndiceSaude", tSaude, "Rotina da semana");
const tRel = chamar("RelatorioMensal", { d: dTeste, rec: false });
confere("RelatorioMensal", tRel, "Relatório de governança");
confere("RelatorioMensal", tRel, "Semanal");
confere("RelatorioMensal", tRel, "Mensal");
confere("RelatorioMensal", tRel, "Baixar relatório (PDF)");
confere("RelatorioMensal", tRel, "Ouvir o resumo");
const tBib = chamar("ChecklistGuiado", { d: dTeste, setD: () => {}, irPara: () => {}, onPerfil: () => {} });
confere("Biblioteca de contexto", tBib, "Voz da marca");
confere("Biblioteca de contexto", tBib, "Exemplos aprovados");
confere("Biblioteca de contexto", tBib, "Última revisão");
confere("Biblioteca de contexto", tBib, "Fonte:");
const tAcao = chamar("BlocoProximaAcao", { l: dTeste.leads[0], leads: dTeste.leads, setLeads: () => {} });
confere("BlocoProximaAcao", tAcao, "Próxima ação");
confere("BlocoProximaAcao", tAcao, "proposta");
confere("BlocoProximaAcao", tAcao, "Pediu preço");
const tAcao2 = chamar("BlocoProximaAcao", { l: dTeste.leads[1], leads: dTeste.leads, setLeads: () => {} });
confere("BlocoProximaAcao frio", tAcao2, "Reativar");
console.log(falhas ? ("RENDER: " + falhas + " falhas") : "RENDER: tudo renderizou");
process.exit(falhas ? 1 : 0);
`);
execSync("node /tmp/pr14-render.mjs", { stdio: "inherit" });
