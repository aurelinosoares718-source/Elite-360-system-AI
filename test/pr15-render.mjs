// Smoke test de renderização dos componentes novos do PR 14 (parte 2):
// compila o script inline do index.html com esbuild (valida o JSX) e
// renderiza os painéis novos com um React mínimo, para pegar erro de
// runtime antes do deploy. Mesmo padrão do pr14-render.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr15-front.jsx", fonte);
execSync("npx esbuild /tmp/pr15-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr15-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr15-front.js", "utf8");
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
const window = { open: () => null, addEventListener: () => {}, location: { hash: "", href: "", search: "", origin: "https://exemplo.test", pathname: "/" }, matchMedia: () => ({ matches: false }) };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} } };
const navigator = { clipboard: { writeText: async () => {} } };
const location = window.location;
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr15-render.mjs", reactStub + corpo + `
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
const HOJE = hojeISO();
const dTeste = normDados({
  perfil: { nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "beleza", meta: 10000, servicos: [{ nome: "Avaliação" }], expediente: { dias: [1,2,3,4,5], ini: "09:00", fim: "18:00" }, negocio: { posicionamento: "Harmonização natural", publico: "Mulheres 30-50", regras: "Cancelamento com 24h", design: "Fundo claro com dourado", briefing: { publico: "Mulheres 30-50", promessa: "Pele descansada", provas: "", objecoes: "", cta: "Chama no direct" } } },
  leads: [{ id: 1, nome: "Maria", tel: "11999990001", data: somaDiasISO(HOJE, -2), etapa: "Novo", msg: "quero agendar", intencao: "interessado", origem: "Instagram" }],
  vendas: [{ id: 1, data: HOJE, nome: "Maria", valor: 800, status: "Fechada", origem: "Instagram" }],
  agenda: [{ id: 1, nome: "Maria", servico: "Avaliação", data: HOJE, hora: "10:00", status: "Agendado" }],
  reputacao: [{ id: 1, autor: "Lucia", nota: 5, texto: "Amei o atendimento", respondida: false, data: HOJE }],
});
let falhas = 0;
function confere(nome, texto, esperado) {
  if (texto.includes(esperado)) console.log("  ok  " + nome + " contém '" + esperado + "'");
  else { falhas++; console.log("FALHOU  " + nome + " sem '" + esperado + "'"); }
}
const noop = () => {};
const tHoje = chamar("PainelHoje", { d: dTeste, rec: false, irPara: noop, setD: noop });
confere("PainelHoje", tHoje, "Hoje");
confere("PainelHoje", tHoje, "seu mordomo");
const tOuvir = chamar("BotaoOuvir", { texto: "Bom dia.", rotulo: "Ouvir o resumo da manhã" });
confere("BotaoOuvir", tOuvir, "Ouvir o resumo da manhã");
const tBI = chamar("PainelBI", { d: dTeste, rec: false, email: "ana@exemplo.test" });
confere("PainelBI", tBI, "BI");
const tAgentes = chamar("EquipeAgentes", { d: dTeste, setD: noop, email: "ana@exemplo.test", irPara: noop });
confere("EquipeAgentes", tAgentes, "Diretor de Marketing");
confere("EquipeAgentes", tAgentes, "Travas de segurança dos agentes");
confere("EquipeAgentes", tAgentes, "Briefing único da campanha");
confere("EquipeAgentes", tAgentes, "Revisão semanal de canais");
confere("EquipeAgentes", tAgentes, "Chamar um especialista agora");
const tRadar = chamar("RadarModelos", { perfil: dTeste.perfil, d: dTeste, setD: noop, onUsarPauta: noop, onUsarTexto: noop });
confere("RadarModelos", tRadar, "Batalha de títulos");
confere("RadarModelos", tRadar, "Biblioteca de estilos");
const tConexoes = chamar("ConexoesLigado", { d: dTeste, noviEmail: false, alternarNoviEmail: noop, email: "ana@exemplo.test", irPara: noop });
confere("ConexoesLigado", tConexoes, "Receber novidades por e-mail");
confere("ConexoesLigado", tConexoes, "Desligado");
const tAgPub = chamar("AgendamentoPublicoCard", { d: dTeste, setD: noop });
confere("AgendamentoPublicoCard", tAgPub, "Publicar página");
confere("AgendamentoPublicoCard", tAgPub, "agenda sozinho");
const tPagina = chamar("PaginaAgendamentoPublica", { slug: "clinica-luz" });
confere("PaginaAgendamentoPublica", tPagina, "Carregando horários");
const tNotas = chamar("NotasReuniao", { d: dTeste, setD: noop });
confere("NotasReuniao", tNotas, "reunião");
const tMesa = chamar("MesaChecagem", { texto: "Nossas clientes voltam em 30 dias com 87% de satisfação.", checado: {}, onChecar: noop });
confere("MesaChecagem", tMesa, "Mesa de checagem factual");
const tPorta = chamar("PortaOriginalidade", { texto: "Aqui na Clínica Luz a gente mostra o bastidor real.", perfil: dTeste.perfil });
confere("PortaOriginalidade", tPorta, "Porta de originalidade");
const tConfira = chamar("ConfiraFuncionou", { tipo: "automacao", d: dTeste });
confere("ConfiraFuncionou", tConfira, "Confira se funcionou");
const tBrief = chamar("BriefVideo", { perfil: dTeste.perfil });
confere("BriefVideo", tBrief, "Batalha de prompts");
confere("BriefVideo", tBrief, "área segura");
confere("BriefVideo", tBrief, "Spec do vídeo");
const tEstilos = chamar("BibliotecaEstilos", { perfil: dTeste.perfil, setD: noop, d: dTeste });
confere("BibliotecaEstilos", tEstilos, "Imagem base única");
confere("BibliotecaEstilos", tEstilos, "Argila");
const tTour = chamar("Tour", { onFim: noop });
confere("Tour", tTour, "Converse com o sistema");
const tBatalha = chamar("BatalhaCriativos", { tipo: "gancho", versoes: [{ angulo: "direto", texto: "Pare de errar" }, { angulo: "curiosidade", texto: "Você sabia?" }], gosto: null, onEscolher: noop });
confere("BatalhaCriativos", tBatalha, "Pare de errar");
const tSegunda = chamar("SegundaPassada", { texto: "Texto de teste para refinar.", voz: perfilVozDNA({}, {}), perfil: dTeste.perfil, onAplicar: noop, onGuardarExemplo: noop });
confere("SegundaPassada", tSegunda, "Segunda passada");
console.log("\\nRender PR14 parte 2: " + (falhas ? falhas + " falha(s)" : "tudo ok"));
if (falhas) process.exit(1);
`);
execSync("node /tmp/pr15-render.mjs", { stdio: "inherit" });
