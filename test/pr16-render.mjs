// Smoke test de renderização dos componentes novos do PR 14 (parte 3):
// compila o script inline do index.html com esbuild (valida o JSX) e
// renderiza os painéis novos com um React mínimo, para pegar erro de
// runtime antes do deploy. Mesmo padrão do pr15-render.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const i = html.indexOf("<script type=\"text/babel\">");
const j = html.indexOf("</script>", i);
if (i < 0 || j < 0) { console.log("script inline não encontrado"); process.exit(1); }
const fonte = html.slice(i + "<script type=\"text/babel\">".length, j);
writeFileSync("/tmp/pr16-front.jsx", fonte);
execSync("npx esbuild /tmp/pr16-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr16-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr16-front.js", "utf8");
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
writeFileSync("/tmp/pr16-render.mjs", reactStub + corpo + `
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
let falhas = 0;
function confere(nome, texto, esperado) {
  if (String(texto).includes(esperado)) console.log("  ok  " + nome + " mostra: " + esperado);
  else { falhas++; console.log("FALHOU  " + nome + " não mostra: " + esperado); }
}
const noop = () => {};
const HOJE = hojeISO();
const dTeste = normDados({
  perfil: { nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "beleza", meta: 10000, despesas: 2000, equipe: { tem: true, qtd: 2, folha: 3000 }, servicos: [{ nome: "Avaliação" }], expediente: { dias: [1,2,3,4,5], ini: "09:00", fim: "18:00" }, negocio: { posicionamento: "Harmonização natural para mulheres", publico: "Mulheres 30-50 de Indaiatuba", pilares: "bastidores, resultados", regras: "Avaliação gratuita", faq: "P: Dói?\\nR: Não, usamos anestesia tópica e a sessão dura 40 minutos.\\nP: Quanto tempo dura?\\nR: De 8 a 12 meses, com revisão em 15 dias.\\nP: Precisa de repouso?\\nR: Não, volta à rotina no mesmo dia.", tomVoz: "direto e acolhedor", servicosPreco: [{ nome: "Avaliação", preco: "grátis" }, { nome: "Harmonização", preco: "sob avaliação" }], design: "Fundo #0A0A0A com dourado #C5AD72, fonte serifada clássica.", briefing: { publico: "Mulheres 30-50", promessa: "Pele descansada em 40 minutos, sem parecer outra pessoa", provas: "", objecoes: "", cta: "Chamar no WhatsApp" }, capacidade: { horasSemana: 4 } } },
  leads: [
    { id: 1, nome: "Maria", tel: "11999990001", serv: "Avaliação", data: somaDiasISO(HOJE, -2), etapa: "Novo", msg: "quero contratar a avaliação, pode agendar?", intencao: "quero contratar", origem: "Instagram" },
    { id: 2, nome: "João", tel: "11999990002", serv: "Avaliação", data: somaDiasISO(HOJE, -9), etapa: "Proposta enviada", proxAcao: "Mandar a proposta", proxAcaoData: somaDiasISO(HOJE, -1), msg: "quero fechar", intencao: "interessado", origem: "Tráfego pago" },
  ],
  vendas: [
    { id: 1, data: HOJE, nome: "Maria", valor: 800, custo: 200, status: "Fechada", produto: "Harmonização", origem: "Instagram" },
    { id: 2, data: HOJE, nome: "Maria", valor: 200, custo: 50, status: "Fechada", produto: "Retoque", origem: "Instagram" },
  ],
  agenda: [{ id: 1, nome: "Maria", servico: "Avaliação", data: HOJE, hora: "10:00", status: "Agendado" }],
  reputacao: [{ id: 1, autor: "Lucia", nota: 5, texto: "Atendimento maravilhoso", respondida: false, data: somaDiasISO(HOJE, -3) }],
});
const tPedir = chamar("PecaAoSistema", { d: dTeste, setD: noop, irParaSec: noop });
confere("PecaAoSistema", tPedir, "Peça ao sistema");
confere("PecaAoSistema", tPedir, "Recomendações de configuração");
confere("PecaAoSistema", tPedir, "Atalhos dos especialistas");
const tIA = chamar("PainelIA", { d: dTeste, setD: noop });
confere("PainelIA", tIA, "Cérebro de IA e custo");
confere("PainelIA", tIA, "Batalha de modelos na sua tarefa");
confere("PainelIA", tIA, "Sua própria chave");
confere("PainelIA", tIA, "ações restantes do plano");
const tSite = chamar("ConstrutorSite", { d: dTeste, setD: noop });
confere("ConstrutorSite", tSite, "Construtor de site");
confere("ConstrutorSite", tSite, "Especificação em seis blocos");
confere("ConstrutorSite", tSite, "Teste visual do site gerado");
confere("ConstrutorSite", tSite, "Ler o seu site atual");
confere("ConstrutorSite", tSite, "Verificador de texto com cara de automático");
const tOferta = chamar("OfertaFinancas", { d: dTeste, setD: noop });
confere("OfertaFinancas", tOferta, "Calculadora de piso de preço");
confere("OfertaFinancas", tOferta, "Teste do comprador simulado");
confere("OfertaFinancas", tOferta, "Governança financeira do mês");
const tPesq = chamar("PesquisaBI", { d: dTeste, setD: noop, irParaSec: noop });
confere("PesquisaBI", tPesq, "Pesquisa e inteligência do negócio");
confere("PesquisaBI", tPesq, "Mapa do negócio");
confere("PesquisaBI", tPesq, "Auditoria do negócio inteiro");
confere("PesquisaBI", tPesq, "Documentos e planilhas");
const tCanal = chamar("EstudioCanal", { d: dTeste, setD: noop });
confere("EstudioCanal", tCanal, "Estúdio de canal sem aparecer");
confere("EstudioCanal", tCanal, "Dossiê do canal");
confere("EstudioCanal", tCanal, "Laboratório de thumbnail");
confere("EstudioCanal", tCanal, "Plano de produção");
const tLeadsPro = chamar("LeadsPro", { d: dTeste, setD: noop });
confere("LeadsPro", tLeadsPro, "Leads Pro");
confere("LeadsPro", tLeadsPro, "Página de captura");
confere("LeadsPro", tLeadsPro, "chamar hoje");
const tAuditor = chamar("AuditorAutomacoes", { d: dTeste, setD: noop });
confere("AuditorAutomacoes", tAuditor, "Auditor de automações");
const tRegras = chamar("RegrasAds", { d: dTeste, email: "ana@exemplo.com", irParaSec: noop });
confere("RegrasAds", tRegras, "Regras de decisão de anúncios");
const tPreset = chamar("PresetTimeMarketing", { d: dTeste, setD: noop });
confere("PresetTimeMarketing", tPreset, "Time de Marketing do seu nicho");
confere("PresetTimeMarketing", tPreset, "Aplicar o Time de Marketing");
const tMarca = chamar("MarcaKit", { d: dTeste, setD: noop });
confere("MarcaKit", tMarca, "Marca e logo");
confere("MarcaKit", tMarca, "Salvar a marca");
const tVideo = chamar("VideoEstudio", { d: dTeste, setD: noop });
confere("VideoEstudio", tVideo, "Estúdio de vídeo");
confere("VideoEstudio", tVideo, "Portões de aprovação");
confere("VideoEstudio", tVideo, "Retrospectiva do ano");
confere("VideoEstudio", tVideo, "Animar a foto do produto");
const tConexoes = chamar("ConexoesLigado", { d: dTeste, noviEmail: false, alternarNoviEmail: noop, email: "ana@exemplo.com", irPara: noop });
confere("ConexoesLigado", tConexoes, "O que está ligado");
confere("ConexoesLigado", tConexoes, "Uso de IA neste mês");
confere("ConexoesLigado", tConexoes, "Cérebro de IA (OpenAI, Gemini e Claude)");
confere("ConexoesLigado", tConexoes, "Catálogo governado de ferramentas");
confere("ConstrutorSite", tSite, "Biblioteca de estilos");
confere("ConstrutorSite", tSite, "Modelar uma referência");
confere("ConstrutorSite", tSite, "Portão anti-amador");
confere("ConstrutorSite", tSite, "Domínio do seu site");
confere("ConstrutorSite", tSite, "Publicar o site");
confere("OfertaFinancas", tOferta, "Proposta comercial em slides");
confere("VideoEstudio", tVideo, "Baixar a spec editável");
confere("MarcaKit", tMarca, "Tema único da marca");
const tPonte = chamar("PonteAutomacao", { d: dTeste, setD: noop });
confere("PonteAutomacao", tPonte, "Ponte de automação");
confere("PonteAutomacao", tPonte, "Histórico de disparos");
confere("PonteAutomacao", tPonte, "Lead novo");
const tTour = chamar("Tour", { onFim: noop });
confere("Tour", tTour, "Converse com o sistema");
console.log("\\nRender PR14 parte 3: " + (falhas ? falhas + " falha(s)" : "tudo ok"));
if (falhas) process.exit(1);
`);
execSync("node /tmp/pr16-render.mjs", { stdio: "inherit" });
