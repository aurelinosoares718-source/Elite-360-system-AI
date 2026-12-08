// PR78 render: regressão do travamento real da aba Conexões
// (2026-12-08 13:40, prova clicando na conta do dono).
// Causa: Dados renderizava <ConexoesLigado assinInfo={assinInfo}>
// sem receber assinInfo nas props nem o App passar a prop:
// ReferenceError derrubava a tela inteira no limite global.
// A suíte pr76 renderizava ConexoesLigado direto e não via isso.
// Aqui renderizamos Dados (o caminho real) na aba conexoes, com
// os dados da conta e as formas reais das respostas de produção,
// com e sem assinatura.
import assert from "node:assert";
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("ReactDOM.createRoot");
const corpo = code.slice(0, corte > 0 ? corte : code.length);

const EMAIL = "dono@exemplo.com";
const H = new Date().toISOString().slice(0, 10);
const DADOS_CONTA = {
  perfil: { email: EMAIL, empresa: "Elite Estratégia", nicho: "Serviços", nichoTipo: "servicos" },
  vendas: Array.from({ length: 40 }, (_, i) => ({ id: "v" + i, data: H, nome: "Cliente " + i, valor: 500 + i, lucro: 200, custo: 300, status: "Fechada", servico: "Assessoria", origem: "Instagram", pagamento: "Pix" })),
  leads: Array.from({ length: 20 }, (_, i) => ({ id: "l" + i, data: H, nome: "Lead " + i, tel: "55199999999" + (10 + i), etapa: "novo", msg: "quero saber mais" })),
  inbox: [{ id: "i1", canal: "bolten", nome: "Teste Integracao Elite", telefone: "5519999999999" }],
  integracoesConta: [
    { id: "cakto", estado: "ligado", expiraEm: "", ultimoTesteEm: "2026-12-08T16:27:00.000Z", ultimoTesteOk: true, detalhe: "conexão central ativa" },
    { id: "google", estado: "aguardando-autorizacao", expiraEm: "", ultimoTesteEm: "", ultimoTesteOk: false, detalhe: "state:google:abc123" },
  ],
  skillsAtivas: [{ id: "vendas-funil", nivel: "leitura", ativadaEm: "2026-12-07T10:00:00.000Z", recibo: "Pacote ativado." }],
  agentes: { tarefas: [{ id: "t1", criadoEm: H, titulo: "Tarefa", estado: "concluida", agente: "copy" }], aprovacoes: [{ id: "a1", criadoEm: H, titulo: "Rascunho", estado: "pendente", texto: "texto", agente: "copy" }] },
  automacoes: [{ id: "au1", ativa: true, nome: "Follow-up" }],
  iaUso: { mes: H.slice(0, 7), acoes: 137, custoUSD: 0.4321 },
  permissoesConectores: { cakto: "escrita" },
  agendamentoPublico: { publicado: true, slug: "elite" },
  midiaPro: { vozPreset: "natural" },
};

function compilar() {
  const ls = new Map([["crm_dados_" + EMAIL, JSON.stringify(DADOS_CONTA)], ["elite_users_v1", JSON.stringify({ [EMAIL]: { salt: "s", hash: "h" } })]]);
  const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: (k) => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/", hostname: "elite-ai-comercial.vercel.app", protocol: "https:" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
  g.window = g;
  const React = {
    Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
    useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
    useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
    __slots: [], __i: 0,
  };
  new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
    window.__t = { Dados, ConexoesLigado, hojeISO };
  `)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
  return { g, React, t: g.__t };
}
function expandir(no, prof = 0) {
  if (!no || typeof no !== "object" || prof > 80) return no;
  if (Array.isArray(no)) return no.map(n => expandir(n, prof + 1));
  if (typeof no.tipo === "function") { try {
    if (no.tipo.prototype && typeof no.tipo.prototype.render === "function") { const inst = new no.tipo({ ...(no.props || {}), children: no.filhos }); inst.props = { ...(no.props || {}), children: no.filhos }; if (!inst.state) inst.state = {}; inst.setState = () => {}; return expandir(inst.render(), prof + 1); }
    return expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), prof + 1);
  } catch (e) { return { tipo: "erro", props: {}, filhos: [String(e && e.stack || e)] }; } }
  const filhos = (no.filhos || []).map(f => {
    if (f && typeof f === "object" && !Array.isArray(f) && !("tipo" in f)) return { tipo: "erro", props: {}, filhos: ["filho objeto inválido: " + JSON.stringify(f).slice(0, 200)] };
    return expandir(f, prof + 1);
  });
  return { ...no, filhos };
}
function renderizar(Comp, props, React, slots = []) { React.__slots = slots; React.__i = 0; return expandir(Comp(props)); }
function coletarErros(no, acc = []) { if (no && typeof no === "object") { if (no.tipo === "erro") acc.push((no.filhos || []).join(" ")); (Array.isArray(no) ? no : (no.filhos || [])).forEach(f => coletarErros(f, acc)); } return acc; }
function texto(no) { if (typeof no === "string" || typeof no === "number") return String(no); if (Array.isArray(no)) return no.map(texto).join(" "); if (no && typeof no === "object") return (no.filhos || []).map(texto).join(" "); return ""; }

const { React, t } = compilar();
const noop = () => {};
const nav = React.createElement("div", null, "nav");

// Formas reais de produção (handlers): health via diagnosticoServidor,
// /api/llm uso, /api/integracoes watchdog (resumoPublico sem
// expiraEm/ultimoTesteEm), /api/subscription.
const DIAG = { supabase: true, metaToken: true, youtube: true, metaAds: false, googleOAuth: false, llm: true, gemini: true, claude: false, transcricao: true, fal: false, runway: false, stock: true, canva: false, voz: true, vozIA: true };
const USO = { ok: true, mes: "2026-12", plano: "interno", limite: 600, usado: 137, restante: 463, chavePropria: false, provedorProprio: "", resumo: { mes: "2026-12", acoes: 137, acoesCota: 137, tokensEntrada: 123456, tokensSaida: 65432, custoUSD: 0.4321, porProvedor: [{ provedor: "gemini", acoes: 137, custoUSD: 0.4321 }], porTarefa: [{ tarefa: "conteudo", acoes: 80, custoUSD: 0.2 }], ultimas: [] } };
const SEM_REGISTRO = { bloqueado: false, sem_registro: true, estado: "sem_registro", dias_restantes: null };
const MENSAL = { bloqueado: false, plano: "mensal", status: "ativa", estado: "ativa", expira_em: "2027-01-08T00:00:00.000Z", dias_restantes: 31, valor_contratado_centavos: 1990, preco_travado: true };
const VITALICIA = { bloqueado: false, plano: "vitalicio", status: "ativa", estado: "vitalicia", expira_em: null, dias_restantes: null, valor_contratado_centavos: null };

function propsDados(assinInfo) {
  return { email: EMAIL, tab: "conexoes", setTab: noop, tabs: nav, children: null, perfilOpen: false, setPerfilOpen: noop, rec: false, abasBloq: [], onGov: noop, noviEmail: false, alternarNoviEmail: noop, modalLivre: true, demo: false, assinInfo };
}

// 1) Caminho real: Dados na aba conexoes, conta sem registro (dono hoje)
{
  const arvore = renderizar(t.Dados, propsDados(SEM_REGISTRO), React);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "Dados>conexoes (sem registro) quebrou: " + erros.join(" | ").slice(0, 600));
  assert.ok(texto(arvore).includes("Central de Integrações"), "aba deve mostrar a Central");
  assert.ok(texto(arvore).includes("Sua assinatura"), "aba deve mostrar o cartão Sua assinatura");
  console.log("1) Dados>conexoes sem registro: ok");
}
// 2) Caminho real com assinatura mensal e valor contratado
{
  const arvore = renderizar(t.Dados, propsDados(MENSAL), React);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "Dados>conexoes (mensal) quebrou: " + erros.join(" | ").slice(0, 600));
  assert.ok(/19,90/.test(texto(arvore)), "cartão deve mostrar o valor contratado");
  console.log("2) Dados>conexoes mensal: ok");
}
// 3) Caminho real com assinatura vitalícia
{
  const arvore = renderizar(t.Dados, propsDados(VITALICIA), React);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "Dados>conexoes (vitalícia) quebrou: " + erros.join(" | ").slice(0, 600));
  assert.ok(texto(arvore).includes("vitalícia"), "cartão deve mostrar vitalícia");
  console.log("3) Dados>conexoes vitalícia: ok");
}
// 4) ConexoesLigado pós-busca com payloads reais (diag + uso)
{
  const d = JSON.parse(JSON.stringify(DADOS_CONTA));
  const arvore = renderizar(t.ConexoesLigado, { d: { ...d, agentes: { tarefas: [], aprovacoes: [] }, automacoes: [] }, setD: noop, noviEmail: false, alternarNoviEmail: noop, email: EMAIL, irPara: noop, assinInfo: MENSAL }, React, [[DIAG, noop], [USO, noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "ConexoesLigado (payload real) quebrou: " + erros.join(" | ").slice(0, 600));
  assert.ok(texto(arvore).includes("Leads do CRM"), "central deve mostrar o cartão do CRM");
  console.log("4) ConexoesLigado com payload real: ok");
}
// 5) Guarda estática da regressão: a prop atravessa App -> Dados -> ConexoesLigado
{
  assert.ok(fonte.includes("demo, assinInfo }) {"), "Dados recebe assinInfo nas props");
  assert.ok(fonte.includes("demo={demo} assinInfo={assinInfo}"), "App passa assinInfo para Dados");
  assert.ok(fonte.includes("<LimiteSecao titulo=\"O que está ligado\">"), "aba protegida por limite de seção");
  console.log("5) guarda estática da prop assinInfo: ok");
}
// 6) Versão 7100 e Novidade 85 em linguagem simples
{
  const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.ok(index.includes('content="2026.12.08.7800"'), "versão 7100 no shell");
  assert.ok(sw.includes('const CACHE_ATUAL = "elite360-app-7800"'), "cache do SW na versão 7100");
  assert.ok(index.includes("/elite-app-7800.js") && index.includes("/elite-estilos-7800.css"), "shell aponta para o pacote 7100");
  const bundle = fs.readFileSync(new URL("../elite-app-7800.js", import.meta.url), "utf8");
  assert.ok(bundle.includes("assinInfo") && bundle.includes("A tela de Conexões abre sem travar"), "pacote 7100 com a correção e a novidade 85");
  const ini = fonte.indexOf("const NOVIDADES = [");
  const fim = fonte.indexOf("];", ini);
  const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
  const nov85 = NOVIDADES.find((n) => n.id === 85);
  assert.ok(nov85 && nov85.v === "2026.12.08.7100", "novidade 85 na versão 7100");
  assert.ok(nov85 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend|prop|referência/i.test(nov85.x), "novidade 85 sem jargão");
  const ids = NOVIDADES.map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length, "ids de novidade sem duplicidade");
  console.log("6) versão 7100 e novidade 85: ok");
}
console.log("PR78 render: 6/6 ok");
