// Prova clicando 6300 (render): o painel "De onde vieram" mostra
// só origens com movimento no mês, com leads, vendas, conversão e
// valor conferidos; o toque abre os leads da origem; o olho e a
// Governança escondem os valores; conta nova vê o cartão guiado;
// lead manual nasce com a origem tocada; venda registrada soma na
// origem certa; lead de integração nasce classificado; converter
// lead carrega a origem para a venda.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const fonte = readFileSync("app-fonte.jsx", "utf8");
writeFileSync("/tmp/pr70-front.jsx", fonte);
execSync("npx esbuild /tmp/pr70-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr70-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr70-front.js", "utf8");
const reactStub = `
const __slots = {};
let __comp = "", __idx = 0;
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: { ...(props || {}), children: filhos.flat(9) }, filhos: filhos.flat(9) }),
  Fragment: "Fragment",
  useState: (v) => { const k = __comp + ":" + (__idx++); if (!(k in __slots)) __slots[k] = typeof v === "function" ? v() : v; return [__slots[k], (nv) => { __slots[k] = typeof nv === "function" ? nv(__slots[k]) : nv; }]; },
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
writeFileSync("/tmp/pr70-render.mjs", reactStub + corpo + `
function expandir(no) {
  if (!no || typeof no !== "object" || Array.isArray(no)) return no;
  if (typeof no.tipo === "string" && no.tipo !== "Fragment" && /^[A-Z]/.test(no.tipo)) {
    try { const fn = eval(no.tipo); if (typeof fn === "function") { const pc = __comp, pi = __idx; __comp = no.tipo; __idx = 0; const r = fn(no.props || {}); __comp = pc; __idx = pi; return r; } } catch (e) {}
  }
  return no;
}
function renderizar(no) {
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x)).join(" ").replace(/\\s+/g, " ");
  if (typeof no === "object" && no.tipo) return renderizar(expandir(no).filhos || expandir(no));
  return "";
}
function chamar(nome, props) { const fn = eval(nome); const pc = __comp, pi = __idx; __comp = nome; __idx = 0; const arvore = fn(props); __comp = pc; __idx = pi; return renderizar(arvore); }
function arvoreDe(nome, props) { const fn = eval(nome); const pc = __comp, pi = __idx; __comp = nome; __idx = 0; const arvore = fn(props); __comp = pc; __idx = pi; return arvore; }
function coletar(no, acc) {
  if (no === null || no === undefined || typeof no !== "object") return acc;
  if (Array.isArray(no)) { no.forEach(x => coletar(x, acc)); return acc; }
  const ex = expandir(no);
  if (ex !== no) return coletar(ex, acc);
  if (no.tipo === "button" && no.props && typeof no.props.onClick === "function") acc.botoes.push({ onClick: no.props.onClick, texto: renderizar(no.filhos) });
  if ((no.tipo === "input" || no.tipo === "select" || no.tipo === "textarea") && no.props && typeof no.props.onChange === "function") acc.campos.push({ onChange: no.props.onChange, placeholder: String(no.props.placeholder || ""), tipo: no.tipo });
  (no.filhos || []).forEach(x => coletar(x, acc));
  return acc;
}
function coletarDe(nome, props) { return coletar(arvoreDe(nome, props), { botoes: [], campos: [] }); }
function clicar(nome, props, texto) { const c = coletarDe(nome, props); const b = c.botoes.find(x => x.texto.includes(texto)); if (!b) throw new Error("botao nao encontrado: " + texto); b.onClick(); }
function digitar(nome, props, trechoPlaceholder, valor) { const c = coletarDe(nome, props); const campo = c.campos.find(x => x.placeholder.includes(trechoPlaceholder)); if (!campo) throw new Error("campo nao encontrado: " + trechoPlaceholder); campo.onChange({ target: { value: valor } }); }
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

(async () => {
  RotCtx._valor = ROT.outros; PerfilCtx._valor = {}; IcpCtx._valor = "";

  // 1) Painel De onde vieram: números por origem conferidos
  const hoje = hojeISO(); const mes = hoje.slice(0, 7);
  const dados = {
    leads: [
      { id: 1, nome: "Lead Indicacao Um", data: mes + "-02", origem: "Indicação", convertido: false },
      { id: 2, nome: "Lead Indicacao Dois", data: mes + "-03", origem: "Indicação", convertido: false },
      { id: 3, nome: "Lead Indicacao Tres", data: mes + "-04", origem: "Indicação", convertido: false },
      { id: 4, nome: "Lead Google Um", data: mes + "-02", origem: "Anúncio no Google", convertido: false },
      { id: 5, nome: "Lead Google Dois", data: mes + "-05", origem: "Anúncio no Google", convertido: false },
      { id: 6, nome: "Lead Sem Origem", data: mes + "-06", origem: "", convertido: false },
      { id: 7, nome: "Lead Antigo", data: "2026-11-20", origem: "Instagram", convertido: false },
    ],
    vendas: [
      { id: 1, nome: "Venda Indicacao", data: mes + "-03", valor: 1000, status: "Fechada", origem: "Indicação" },
      { id: 2, nome: "Venda Google Um", data: mes + "-04", valor: 500, status: "Fechada", origem: "Anúncio no Google" },
      { id: 3, nome: "Venda Google Dois", data: mes + "-05", valor: 700, status: "Fechada", origem: "Anúncio no Google" },
      { id: 4, nome: "Venda Sem Origem", data: mes + "-06", valor: 300, status: "Fechada", origem: "" },
    ],
    reputacao: [], agenda: [], agentes: { aprovacoes: [] }, inbox: [],
  };
  let abriu = "";
  const propsOrigens = { d: dados, irPara: () => {}, valoresProtegidos: false, aoAbrirOrigem: (o) => { abriu = o; } };
  const telaOrigens = chamar("OrigensDoMes", propsOrigens);
  ok(telaOrigens.includes("De onde vieram"), "seção De onde vieram aparece na tela inicial");
  ok(telaOrigens.includes("Indicação") && telaOrigens.includes("3 leads") && telaOrigens.includes("1 vendas") && telaOrigens.includes("conversão de 33%") && telaOrigens.includes("1.000,00"), "Indicação: 3 leads, 1 venda, conversão 33%, valor conferido");
  ok(telaOrigens.includes("Anúncio no Google") && telaOrigens.includes("2 leads") && telaOrigens.includes("2 vendas") && telaOrigens.includes("conversão de 100%") && telaOrigens.includes("1.200,00"), "Anúncio no Google: 2 leads, 2 vendas, conversão 100%, valor conferido");
  ok(telaOrigens.includes("Sem origem registrada") && telaOrigens.includes("Toque para classificar"), "sem origem registrada aparece para classificar");
  ok(!telaOrigens.includes("TikTok") && !telaOrigens.includes("WhatsApp") && !telaOrigens.includes("Passante"), "origem sem movimento no mês não aparece");
  ok(!telaOrigens.includes("Descubra de onde vêm"), "com classificação, o cartão guiado some");
  clicar("OrigensDoMes", propsOrigens, "Indicação");
  ok(abriu === "Indicação", "toque no quadradinho abre os leads daquela origem");
  clicar("OrigensDoMes", propsOrigens, "Sem origem registrada");
  ok(abriu === "Sem origem registrada", "toque em sem origem abre a classificação");

  // 2) Valores por origem respeitam olho e Governança
  const telaOculta = chamar("OrigensDoMes", { d: { ...dados, ocultarValores: true }, irPara: () => {}, valoresProtegidos: false, aoAbrirOrigem: () => {} });
  ok(!telaOculta.includes("1.000,00") && telaOculta.includes("valores ocultos") && telaOculta.includes("3 leads"), "olho oculta o valor por origem e mantém as quantidades");
  const telaFunc = chamar("OrigensDoMes", { d: dados, irPara: () => {}, valoresProtegidos: true, aoAbrirOrigem: () => {} });
  ok(!telaFunc.includes("1.200,00") && telaFunc.includes("conversão de 100%"), "modo funcionário esconde valores por origem");

  // 3) Conta nova e só sem origem: cartão guiado, sem campo vazio
  const dadosNovos = lerDados("conta-nova-6300@exemplo.test");
  let abriuNova = "";
  const telaNova = chamar("OrigensDoMes", { d: dadosNovos, irPara: () => {}, valoresProtegidos: false, aoAbrirOrigem: (o) => { abriuNova = o; } });
  ok(telaNova.includes("Descubra de onde vêm os seus clientes") && telaNova.includes("Cadastrar o primeiro lead"), "conta nova vê o cartão guiado de origens");
  ok(!telaNova.includes("conversão de"), "conta nova não vê quadradinho vazio");
  clicar("OrigensDoMes", { d: dadosNovos, irPara: () => {}, valoresProtegidos: false, aoAbrirOrigem: (o) => { abriuNova = o; } }, "Cadastrar o primeiro lead");
  ok(abriuNova === "Sem origem registrada", "cartão guiado leva a classificar");
  const telaSoSem = chamar("OrigensDoMes", { d: { leads: [{ id: 1, nome: "Sem", data: mes + "-02", origem: "" }], vendas: [] }, irPara: () => {}, valoresProtegidos: false, aoAbrirOrigem: () => {} });
  ok(telaSoSem.includes("Falta dizer de onde vieram") && telaSoSem.includes("Classificar os leads"), "só sem origem: painel pede a classificação");

  // 4) Lead manual nasce com a origem tocada
  let leadsSalvos = [];
  const propsLeads = { leads: leadsSalvos, setLeads: (v) => { leadsSalvos = v; }, rows: [], setRows: () => {}, onVenda: () => {}, inbox: [], origemFiltro: "", aoLimparOrigem: () => {} };
  const telaLeads = chamar("Leads", propsLeads);
  ok(telaLeads.includes("De onde veio?") && telaLeads.includes("Indicação") && telaLeads.includes("Passante"), "cadastro de lead mostra os botões de origem");
  digitar("Leads", propsLeads, "Nome do", "Maria Indicada");
  clicar("Leads", propsLeads, "Indicação");
  clicar("Leads", propsLeads, "Cadastrar Lead");
  ok(leadsSalvos.length === 1 && leadsSalvos[0].nome === "Maria Indicada" && leadsSalvos[0].origem === "Indicação", "lead manual nasce com a origem Indicação");
  const rDepois = origensDoMes({ leads: leadsSalvos, vendas: [] }, hoje);
  ok(rDepois.grupos.length === 1 && rDepois.grupos[0].origem === "Indicação" && rDepois.grupos[0].leads === 1, "lead com Indicação aparece no quadradinho Indicação");

  // 5) Filtro por origem e classificação no cartão
  const leadsFiltro = [
    { id: 11, nome: "Ana Indicada", tel: "", serv: "", msg: "", data: mes + "-02", convertido: false, origem: "Indicação" },
    { id: 12, nome: "Beto Whats", tel: "", serv: "", msg: "", data: mes + "-02", convertido: false, origem: "WhatsApp" },
    { id: 13, nome: "Cida Sem Origem", tel: "", serv: "", msg: "", data: mes + "-03", convertido: false, origem: "" },
  ];
  let leadsAtuais = leadsFiltro;
  const propsFiltro = { leads: leadsAtuais, setLeads: (v) => { leadsAtuais = v; }, rows: [], setRows: () => {}, onVenda: () => {}, inbox: [], origemFiltro: "Indicação", aoLimparOrigem: () => {} };
  const telaFiltro = chamar("Leads", propsFiltro);
  ok(telaFiltro.includes("Mostrando só os leads de: Indicação") && telaFiltro.includes("1 lead(s) nesta origem") && telaFiltro.includes("Ana Indicada"), "filtro por origem mostra só os leads daquela origem");
  const propsSem = { leads: leadsAtuais, setLeads: (v) => { leadsAtuais = v; }, rows: [], setRows: () => {}, onVenda: () => {}, inbox: [], origemFiltro: "Sem origem registrada", aoLimparOrigem: () => {} };
  const telaSem = chamar("Leads", propsSem);
  ok(telaSem.includes("Cida Sem Origem") && telaSem.includes("Sem origem registrada"), "cartão sem origem pede a classificação");
  const botoesWhats = coletarDe("Leads", propsSem).botoes.filter(b => b.texto.trim() === "WhatsApp");
  botoesWhats[botoesWhats.length - 1].onClick();
  const cida = leadsAtuais.find(l => l.id === 13);
  ok(cida && cida.origem === "WhatsApp", "um toque no cartão classifica a origem do lead");

  // 6) Venda registrada soma na origem certa
  let vendaSalva = null;
  const propsVenda = { perfil: { servicos: [] }, rec: false, onClose: () => {}, onSave: (v) => { vendaSalva = v; } };
  const telaVenda = chamar("VendaModal", propsVenda);
  ok(telaVenda.includes("De onde veio?") && telaVenda.includes("Anúncio no Google"), "registro de venda mostra os botões de origem");
  digitar("VendaModal", propsVenda, "Nome do", "Cliente Google");
  digitar("VendaModal", propsVenda, "Valor da venda", "800");
  clicar("VendaModal", propsVenda, "Anúncio no Google");
  clicar("VendaModal", propsVenda, "Registrar");
  ok(vendaSalva && vendaSalva.origem === "Anúncio no Google" && vendaSalva.valor === 800, "venda nasce com a origem Anúncio no Google");
  const rVenda = origensDoMes({ leads: dados.leads, vendas: [...dados.vendas, { ...vendaSalva, data: mes + "-07" }] }, hoje);
  const gGoogle = rVenda.grupos.find(g => g.origem === "Anúncio no Google");
  ok(gGoogle && gGoogle.vendas === 3 && gGoogle.valor === 2000, "venda nova soma na origem Anúncio no Google");

  // 7) Converter lead carrega a origem para a venda
  let rowsSalvas = [];
  const propsConv = { leads: leadsFiltro, setLeads: () => {}, rows: rowsSalvas, setRows: (v) => { rowsSalvas = v; }, onVenda: () => {}, inbox: [], origemFiltro: "Indicação", aoLimparOrigem: () => {} };
  clicar("Leads", propsConv, "Converter Venda");
  digitar("Leads", propsConv, "Ex: 450,00", "600");
  clicar("Leads", propsConv, "Confirmar");
  ok(rowsSalvas.length === 1 && rowsSalvas[0].origem === "Indicação" && rowsSalvas[0].valor === 600, "venda convertida carrega a origem do lead");

  // 8) Lead de integração nasce classificado pelo canal
  const rBolten = leadDoItem([], { canal: "bolten", nome: "Lead CRM", contato: "5511999990000", texto: "Quero orçamento" }, 1);
  ok(rBolten.leads[0].origem === "CRM", "lead do CRM nasce com origem CRM");
  const rBoltenWhats = leadDoItem([], { canal: "bolten", nome: "Lead Whats", contato: "5511999990001", texto: "Veio de: whatsapp" }, 2);
  ok(rBoltenWhats.leads[0].origem === "WhatsApp", "aviso com conversa de WhatsApp nasce WhatsApp");
  const rMeta = leadDoItem([], { canal: "meta", nome: "Lead Anuncio", contato: "5511999990002", texto: "" }, 3);
  ok(rMeta.leads[0].origem === "Anúncio no Instagram/Facebook", "lead de anúncio nasce Anúncio no Instagram/Facebook");
  const rAg = leadDoItem([], { canal: "agendamento", nome: "Lead Site", contato: "5511999990003", texto: "" }, 4);
  ok(rAg.leads[0].origem === "Site", "agendamento nasce Site");
  const rDesconhecido = leadDoItem([], { canal: "outro", nome: "Lead Misterio", contato: "5511999990004", texto: "" }, 5);
  ok(rDesconhecido.leads[0].origem === "", "canal desconhecido nasce sem origem, sem inventar");
  const existente = [{ id: 9, nome: "Ja Existe", tel: "5511999990000", email: "", origem: "Indicação", data: mes + "-01" }];
  const rExistente = leadDoItem(existente, { canal: "bolten", nome: "Ja Existe", contato: "5511999990000", texto: "" }, 6);
  ok(rExistente.leads[0].origem === "Indicação", "lead existente mantém a origem que já tinha");

  console.log(falhas ? "Render PR70: " + falhas + " falha(s)" : "Render PR70: tudo ok");
  process.exit(falhas ? 1 : 0);
})();
`);
execSync("node /tmp/pr70-render.mjs", { stdio: "inherit" });
