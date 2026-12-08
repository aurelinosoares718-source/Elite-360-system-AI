// PR76 render: reproduz o travamento da aba Conexões ("Algo travou
// nesta tela", 2026-12-08 13:32). Renderiza ConexoesLigado e os
// cartões filhos com os estados pós-busca (diagnóstico, uso de IA,
// vigia de integrações, config de leads externos, status Meta)
// nos formatos que o servidor devolve, e falha se qualquer
// componente quebrar na renderização.
import assert from "node:assert";
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);

function compilar() {
  const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
  g.window = g;
  const React = {
    Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
    useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
    useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
    __slots: [], __i: 0,
  };
  new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
    window.__t = { ConexoesLigado, CentralIntegracoes, LeadsExternosCard, SkillsAutoativas, AvisosPushCard, MetaLeadsCard, CATALOGO_INTEGRACOES_FRONT, hojeISO };
  `)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
  return { g, React, t: g.__t };
}
function expandir(no, prof = 0) {
  if (!no || typeof no !== "object" || prof > 60) return no;
  if (Array.isArray(no)) return no.map(n => expandir(n, prof + 1));
  if (typeof no.tipo === "function") { try {
    if (no.tipo.prototype && typeof no.tipo.prototype.render === "function") { const inst = new no.tipo({ ...(no.props || {}), children: no.filhos }); inst.props = { ...(no.props || {}), children: no.filhos }; if (!inst.state) inst.state = {}; inst.setState = () => {}; return expandir(inst.render(), prof + 1); }
    return expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), prof + 1);
  } catch (e) { return { tipo: "erro", props: {}, filhos: [String(e && e.stack || e)] }; } }
  // filho objeto inválido (ex.: objeto puro como filho) quebra o React de verdade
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
const H = t.hojeISO();

// Diagnóstico real do servidor (formato de /api/health em 2026-12-08)
const DIAG = { ok: true, supabase: true, nuvemServidor: true, metaToken: true, youtube: true, metaAds: false, googleOAuth: false, llm: true, gemini: true, claude: false, transcricao: true, fal: false, runway: false, stock: true, canva: false, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: false, melhoria: true, melhoriaNuvem: true, avisosAutomaticos: true, dominios: true, compraDominio: false, publicacao: false, vozIA: true, estudioVoz: true, midiaProjetos: true, integracoes: true, skills: true, photoshop: false, photopea: true, editoresPro: true, vozNatural: true, elevenlabs: true, ugc: true, ugcGeracao: false, transcricaoReserva: true, llmMotivo: "", llmStatus: 0, provedoresIA: { gemini: { ligado: true, status: 0, motivo: "" }, openai: { ligado: false, status: 0, motivo: "" }, claude: { ligado: false, status: 0, motivo: "" } }, llmMotivoQuando: "", modelosGemini: {}, llmUltimoErro: { modelo: "", versao: "", status: 0, codigo: "", mensagem: "", quando: "" }, geminiComboVerificado: null, geminiDiagnostico: null, vozOrcamento: "ok" };
// Uso de IA (formato de /api/llm action uso)
const USO = { ok: true, usado: 42, restante: 558, limite: 600, resumo: { custoUSD: 0.1234, acoes: 42, porProvedor: [{ provedor: "gemini", acoes: 42, custoUSD: 0.1234 }] } };
// Vigia de integrações (formato de /api/integracoes action watchdog)
const ESTADOS = ["ligado", "nao-ligado", "expirado", "erro", "aguardando-autorizacao", "testando"];
const REMOTOS = t.CATALOGO_INTEGRACOES_FRONT.map((def, i) => ({
  id: def.id, nome: def.nome, beneficio: def.beneficio, categoria: "geral", tipo: def.tipo, provedor: def.provedor,
  estado: ESTADOS[i % ESTADOS.length], centralPronta: i % 2 === 0, podeLigar: true, acaoWatchdog: "testar", motivo: "conectado",
  ultimoTesteOk: i % 3 === 0, detalhe: i % 4 === 0 ? "conexão central ativa" : "",
  expiraEm: i % 5 === 0 ? "2026-12-01T00:00:00.000Z" : "", ultimoTesteEm: "2026-12-08T13:00:00.000Z",
}));
// Config de leads externos (formato de /api/leads-externo action config)
const CFG = { ok: true, canais: [
  { canal: "bolten", estado: "recebendo", url: "https://elite-ai-comercial.vercel.app/api/webhooks/bolten?email=dono%40exemplo.com", token: "codigo-de-teste", recebidos: 5, ultimoEm: "2026-12-08T13:31:00.000Z" },
  { canal: "instagram-automacao", estado: "aguardando", url: "https://elite-ai-comercial.vercel.app/api/webhooks/instagram-automacao?email=dono%40exemplo.com", token: "codigo-de-teste", recebidos: 0, ultimoEm: "" },
] };
// Status Meta leads (formato de /api/meta-leads action status)
const META = { ok: true, webhookUrl: "https://elite-ai-comercial.vercel.app/api/meta-leads", verifyToken: "verificacao-teste", paginas: [{ pageId: "123", nome: "Página Teste", comToken: true }] };

const dDono = {
  perfil: { email: "dono@exemplo.com", empresa: "Empresa Teste", nicho: "servicos" },
  inbox: [{ id: "l1", canal: "bolten", nome: "Teste Integracao Elite", telefone: "5519999999999" }],
  integracoesConta: [{ id: "google", estado: "ligado", expiraEm: "2026-12-01", ultimoTesteEm: "2026-12-08T13:00:00.000Z", ultimoTesteOk: true, detalhe: "conta Google respondendo" }],
  skillsAtivas: [{ id: "vendas-funil", nivel: "leitura", recibo: "Pacote ativado." }],
  agentes: { tarefas: [{ criadoEm: H }], aprovacoes: [{ criadoEm: H }] },
  automacoes: [{ ativa: true }],
  iaUso: { acoes: 3, custoUSD: 0.01 },
  permissoesConectores: {},
  midiaPro: { vozPreset: "natural" },
};

// 1) Aba Conexões inteira com diagnóstico e uso já chegados
{
  const arvore = renderizar(t.ConexoesLigado, { d: dDono, setD: noop, noviEmail: false, alternarNoviEmail: noop, email: "dono@exemplo.com", irPara: noop, assinInfo: { sem_registro: true } }, React, [[DIAG, noop], [USO, noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "ConexoesLigado quebrou: " + erros.join(" | "));
  assert.ok(texto(arvore).includes("Central de Integrações"), "aba deve mostrar a Central");
  console.log("1) ConexoesLigado com diag+uso: ok");
}
// 2) Central com o vigia já respondido (todos os estados)
{
  const arvore = renderizar(t.CentralIntegracoes, { d: dDono, setD: noop }, React, [[REMOTOS, noop], ["", noop], [{}, noop], ["", noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "CentralIntegracoes quebrou: " + erros.join(" | "));
  assert.ok(texto(arvore).includes("Leads do CRM no Elite 360"), "central deve mostrar o cartão do CRM");
  console.log("2) CentralIntegracoes com vigia: ok");
}
// 3) Cartão de leads externos com a config já chegada
{
  const arvore = renderizar(t.LeadsExternosCard, { d: dDono }, React, [[CFG, noop], [false, noop], [false, noop], [0, noop], ["", noop], ["", noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "LeadsExternosCard quebrou: " + erros.join(" | "));
  assert.ok(texto(arvore).includes("Recebendo"), "cartão deve mostrar Recebendo");
  console.log("3) LeadsExternosCard com config: ok");
}
// 4) Cartão Meta leads com status já chegado
{
  const arvore = renderizar(t.MetaLeadsCard, {}, React, [[META, noop], [{ pageId: "", nome: "", accessToken: "" }, noop], ["", noop], [false, noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "MetaLeadsCard quebrou: " + erros.join(" | "));
  console.log("4) MetaLeadsCard com status: ok");
}
// 5) Skills com pacote ativo
{
  const arvore = renderizar(t.SkillsAutoativas, { d: dDono, setD: noop }, React, [["", noop], ["", noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "SkillsAutoativas quebrou: " + erros.join(" | "));
  console.log("5) SkillsAutoativas: ok");
}
// 6) Aba inteira com assinatura mensal ativa (cartão novo de 6400/6700)
{
  const arvore = renderizar(t.ConexoesLigado, { d: dDono, setD: noop, noviEmail: true, alternarNoviEmail: noop, email: "dono@exemplo.com", irPara: noop, assinInfo: { plano: "mensal", estado: "ativa", expira_em: "2027-01-08T00:00:00.000Z", valor_contratado_centavos: 1990, bloqueado: false } }, React, [[DIAG, noop], [USO, noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "ConexoesLigado (mensal) quebrou: " + erros.join(" | "));
  assert.ok(/19,90/.test(texto(arvore)), "cartão deve mostrar o valor contratado");
  console.log("6) ConexoesLigado com assinatura mensal: ok");
}
// 7) Dados remotos malformados nunca derrubam a tela (causa do
// travamento intermitente: resposta parcial/fora do formato)
{
  const remotosRuins = [null, { id: "google", estado: "ligado", detalhe: { bruto: true }, expiraEm: 123, ultimoTesteEm: null, podeLigar: "sim", centralPronta: 1 }, { estado: "ligado" }, "texto solto"];
  const arvore = renderizar(t.CentralIntegracoes, { d: dDono, setD: noop }, React, [[remotosRuins, noop], ["", noop], [{}, noop], ["", noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "CentralIntegracoes (remotos malformados) quebrou: " + erros.join(" | "));
  console.log("7) CentralIntegracoes com vigia malformado: ok");
}
{
  const usoRuim = { usado: "42", restante: null, resumo: { custoUSD: "x", porProvedor: "gemini" } };
  const dRuim = { ...dDono, agentes: { tarefas: {}, aprovacoes: null }, automacoes: "nada" };
  const arvore = renderizar(t.ConexoesLigado, { d: dRuim, setD: noop, noviEmail: false, alternarNoviEmail: noop, email: "dono@exemplo.com", irPara: noop, assinInfo: { plano: "mensal", estado: "ativa", expira_em: "data-invalida", valor_contratado_centavos: "1990" } }, React, [[DIAG, noop], [usoRuim, noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "ConexoesLigado (uso/agentes malformados) quebrou: " + erros.join(" | "));
  console.log("8) ConexoesLigado com uso e agentes malformados: ok");
}
{
  const cfgRuim = { canais: [null, { canal: "bolten", estado: "recebendo", token: 123, recebidos: "5", ultimoEm: { quando: 1 } }] };
  const arvore = renderizar(t.LeadsExternosCard, { d: dDono }, React, [[cfgRuim, noop], [false, noop], [false, noop], [0, noop], ["", noop], ["", noop]]);
  const erros = coletarErros(arvore);
  assert.deepEqual(erros, [], "LeadsExternosCard (config malformada) quebrou: " + erros.join(" | "));
  const metaRuim = { webhookUrl: 42, verifyToken: null, paginas: { pageId: "1" } };
  const arvore2 = renderizar(t.MetaLeadsCard, {}, React, [[metaRuim, noop], [{ pageId: "", nome: "", accessToken: "" }, noop], ["", noop], [false, noop]]);
  const erros2 = coletarErros(arvore2);
  assert.deepEqual(erros2, [], "MetaLeadsCard (status malformado) quebrou: " + erros2.join(" | "));
  console.log("9) LeadsExternosCard e MetaLeadsCard malformados: ok");
}
// 10) Versão 6900 e Novidade 83 em linguagem simples
{
  const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.ok(index.includes('content="2026.12.08.7800"'), "versão 7000 no shell");
  assert.ok(sw.includes('const CACHE_ATUAL = "elite360-app-7800"'), "cache do SW na versão 7000");
  assert.ok(index.includes("/elite-app-7800.js") && index.includes("/elite-estilos-7800.css"), "shell aponta para o pacote 7000");
  const ini = fonte.indexOf("const NOVIDADES = [");
  const fim = fonte.indexOf("];", ini);
  const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
  const nov83 = NOVIDADES.find((n) => n.id === 83);
  assert.ok(nov83 && nov83.v === "2026.12.08.6900", "novidade 83 na versão 6900");
  assert.ok(nov83 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov83.x), "novidade 83 sem jargão");
  const ids = NOVIDADES.map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length, "ids de novidade sem duplicidade");
  console.log("10) versão 6900 e novidade 83: ok");
}
console.log("PR76 render: 10/10 ok");
