// PR74 (6700): lead recebido vira lead no CRM da conta.
// Diagnostico ao vivo (2026-12-08 13:13): o aviso da Bolten
// entregava, o evento gravava com nome e telefone e o cartao do
// CRM contava os recebidos, mas Vendas > Leads seguia vazio:
// ninguem transformava o evento em lead do CRM. Correcao: o
// receptor cria o lead na conta dona na hora (nome, telefone,
// origem do canal, etapa inicial), aviso repetido atualiza sem
// duplicar, e a sincronizacao da tela traz o mesmo lead sem
// duplicar. Eventos de teste anteriores a correcao nao viram
// lead sozinhos.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Versao e Novidade 82 ----------
ok(index.includes('content="2026.12.08.8100"'), "versao 7000 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8100"'), "cache do SW na versao 7000");
ok(index.includes("/elite-app-8100.js") && index.includes("/elite-estilos-8100.css") && index.includes("/elite-react-8100.js"), "shell aponta para o pacote 7000");
const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
const nov82 = NOVIDADES.find((n) => n.id === 82);
ok(nov82 && nov82.v === "2026.12.08.6700", "novidade 82 na versao 6700");
ok(nov82 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov82.x), "novidade 82 em linguagem simples, sem jargao");
ok(nov82 && nov82.x.includes("entra direto na sua lista de Leads"), "novidade 82 anuncia lead entrando sozinho na lista");

// ---------- Servidor: montar, mesclar, virar lead ----------
mkdirSync("/tmp/pr74build", { recursive: true });
execSync("npx tsc lib/server/leads-externos.ts lib/server/leads.ts lib/server/handlers/leads-externo.ts lib/server/handlers/leads.ts --module commonjs --target es2022 --outDir /tmp/pr74build --skipLibCheck --esModuleInterop", { stdio: "pipe" });
process.env.WEBHOOK_SECRET = "segredo-de-teste-pr74-com-mais-de-16-chars";
process.env.ELITE_DEV_STORE = "/tmp/pr74-store.json";
writeFileSync("/tmp/pr74-store.json", JSON.stringify({ seq: 0, events: [], inst: {}, set: {}, ig: {}, alerts: {}, subs: {}, gtokens: {}, matokens: {}, cmtokens: {} }));
const ext = await import("/tmp/pr74build/server/leads-externos.js");
const caixa = await import("/tmp/pr74build/server/leads.js");
const hmod = await import("/tmp/pr74build/server/handlers/leads-externo.js");
const handler = (hmod.default && hmod.default.default) || hmod.default;
const store = await import("/tmp/pr74build/server/store.js");

const ts = "2026-12-08T17:00:00.000Z";
const leadOpp = ext.parsearLeadExterno({ event: "opportunity.created", opportunity: { id: "opp-9001", Titulo: "Apartamento no centro", Contato: { Nome: "Teste Integracao Elite", Telefone: "+55 19 99999-9999", Email: "teste@example.com" } } });
const novo = ext.montarLeadRecebido(leadOpp, "bolten", ts);
ok(novo.nome === "Teste Integracao Elite" && novo.tel === "+5519999999999" && novo.email === "teste@example.com", "lead recebido com nome, telefone e e-mail");
ok(novo.origem === "CRM" && novo.etapaGuiada === "novo" && novo.convertido === false, "lead nasce com origem CRM e etapa inicial");
ok(novo.data === "2026-12-08" && novo.chegouEm === ts && novo.extRef === "bolten:opp-9001", "lead com data de chegada e referencia estavel");
ok(ext.origemLeadRecebido("bolten", "conversa no WhatsApp") === "WhatsApp", "aviso de WhatsApp classifica origem WhatsApp");
ok(ext.origemLeadRecebido("instagram-automacao", "") === "Instagram", "automacao de Direct classifica origem Instagram");

// Mesclar: cria uma vez, repetido atualiza sem duplicar.
let m = ext.mesclarLeadRecebido([], novo);
ok(m.criado === true && m.leads.length === 1, "mesclar cria o lead recebido");
const repetido = ext.mesclarLeadRecebido(m.leads, { ...novo, msg: "Interesse: Apartamento no centro · quero visita", ultimaInteracao: "2026-12-08T18:00:00.000Z" });
ok(repetido.criado === false && repetido.leads.length === 1, "aviso repetido nao duplica o lead");
ok(repetido.leads[0].ultimaInteracao === "2026-12-08T18:00:00.000Z" && repetido.leads[0].historico.length === 2, "repetido atualiza contato e historico");
// Mesmo telefone, outra oportunidade: atualiza o mesmo lead.
const outraOpp = ext.montarLeadRecebido(ext.parsearLeadExterno({ opportunity: { id: "opp-9002", Contato: { Nome: "Teste Integracao Elite", Telefone: "5519999999999" } } }), "bolten", ts);
const m2 = ext.mesclarLeadRecebido(m.leads, outraOpp);
ok(m2.criado === false && m2.leads.length === 1, "mesmo telefone em outra oportunidade nao duplica");
// Lead manual existente nao e alterado alem do contato novo.
const manual = { id: 123, nome: "Teste Integracao Elite", tel: "5519999999999", email: "", serv: "manual", msg: "oi", data: "2026-12-01", convertido: false, origem: "Indicação", etapaGuiada: "proposta" };
const m3 = ext.mesclarLeadRecebido([manual], novo);
ok(m3.leads.length === 1 && m3.leads[0].id === 123 && m3.leads[0].origem === "Indicação" && m3.leads[0].etapaGuiada === "proposta" && m3.leads[0].serv === "manual", "lead manual intacto: etapa, origem e servico preservados");

// Evento antigo de teste nao vira lead; evento novo vira.
ok(ext.eventoViraLead({ tipo: "externo-bolten", direcao: "in", ts: "2026-12-08T15:39:00.000Z", nome: "Teste", contato: "5519999999999" }) === false, "evento de teste antigo nao vira lead sozinho");
ok(ext.eventoViraLead({ tipo: "externo-bolten", direcao: "in", ts, nome: "Teste", contato: "5519999999999" }) === true, "evento externo novo vira lead");
ok(ext.eventoViraLead({ tipo: "externo-bolten", direcao: "in", ts, nome: "", contato: "" }) === false, "evento sem nome e sem contato nao vira lead");
ok(ext.eventoViraLead({ tipo: "mensagem", direcao: "in", ts, nome: "Teste", contato: "5519999999999" }) === false, "evento de outro tipo nao entra na regra");
const item = caixa.montarItemCaixa({ seq: 7, dono: "a@example.com", canal: "bolten", tipo: "externo-bolten", nome: "Teste", contato: "5519999999999", texto: "oi", ts, extId: "bolten:opp-9001" }, false);
ok(item.virarLead === true && item.extId === "bolten:opp-9001", "item da caixa marca virarLead com a referencia");

// ---------- Webhook de ponta a ponta: cria o lead no CRM ----------
const email = "cliente.teste@example.com";
const segredo = ext.segredoServidor();
const tokenBolten = ext.tokenConta(email, "bolten", segredo);
function mockRes() { return { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; } }; }
function mockReq(body, headers = {}, query = {}) { return { method: "POST", body, headers, query }; }
const payload = { event: "opportunity.created", opportunity: { id: "opp-9001", Titulo: "Apartamento no centro", Contato: { Nome: "Teste Integracao Elite", Telefone: "+55 19 99999-9999", Email: "teste@example.com" } }, canal: "bolten" };

let res = mockRes();
await handler(mockReq(payload, { "x-api-key": tokenBolten }, { email }), res);
ok(res.statusCode === 200 && res.corpo.recebido === true && res.corpo.leadCriado === true, "webhook cria o lead no CRM da conta");
let recebidos = await store.getStore().listarLeadsRecebidos(email);
ok(recebidos.length === 1 && recebidos[0].nome === "Teste Integracao Elite" && recebidos[0].origem === "CRM", "lead visivel no CRM com nome e origem");

// Aviso repetido: continua um lead so.
res = mockRes();
await handler(mockReq(payload, { "x-api-key": tokenBolten }, { email }), res);
recebidos = await store.getStore().listarLeadsRecebidos(email);
ok(res.statusCode === 200 && recebidos.length === 1, "aviso repetido nao duplica no CRM");

// Codigo errado: 401, nenhum lead criado.
res = mockRes();
await handler(mockReq({ ...payload, opportunity: { id: "opp-errada", Contato: { Nome: "Invasor", Telefone: "5511900000000" } } }, { "x-api-key": "token-errado-com-40-caracteres-000000" }, { email }), res);
recebidos = await store.getStore().listarLeadsRecebidos(email);
ok(res.statusCode === 401 && recebidos.length === 1, "codigo errado: 401 e nenhum lead criado");

// Conta errada: token de outra conta nao cria lead nela.
res = mockRes();
await handler(mockReq(payload, { "x-api-key": tokenBolten }, { email: "outra@example.com" }), res);
const recebidosOutra = await store.getStore().listarLeadsRecebidos("outra@example.com");
ok(res.statusCode === 401 && recebidosOutra.length === 0, "conta errada nao recebe o lead");

// Payload sem contato: aceito, nenhum lead vazio criado.
res = mockRes();
await handler(mockReq({ canal: "bolten", event: "opportunity.created", opportunity: { id: "opp-vazia" } }, { "x-api-key": tokenBolten }, { email }), res);
recebidos = await store.getStore().listarLeadsRecebidos(email);
ok(res.statusCode === 200 && res.corpo.leadCriado === false && recebidos.length === 1, "payload sem contato nao cria lead vazio");

// ---------- Tela: sincronizacao traz o lead sem duplicar ----------
const iniOrig = fonte.indexOf("const ORIGENS = [");
const fimOrig = fonte.indexOf("function EscolhaOrigem");
const iniLead = fonte.indexOf("const chaveContato =");
const fimLead = fonte.indexOf("function aplicarMensagens");
const iniSinal = fonte.indexOf("function sinalLead");
const fimSinal = fonte.indexOf("function indiceSaude");
const iniEtapa = fonte.indexOf("const ETAPAS_GUIADAS_LEAD = [");
const fimEtapa = fonte.indexOf("function sinalLead");
const H = eval(
  "const hojeISO = () => '2026-12-08'; const diasDesde = (d, h) => Math.floor((new Date(h || '2026-12-08') - new Date(d)) / 86400000); const somaDiasISO = (d, n) => d;\n"
  + fonte.slice(iniOrig, fimOrig) + "\n"
  + fonte.slice(fonte.indexOf("const semAcentoLead"), fonte.indexOf("function classificarIntencao")) + "\n"
  + fonte.slice(fonte.indexOf("function classificarIntencao"), fonte.indexOf("function alertasLeads")) + "\n"
  + fonte.slice(iniEtapa, fimEtapa) + "\n"
  + fonte.slice(iniSinal, fimSinal) + "\n"
  + fonte.slice(iniLead, fimLead)
  + "; ({ leadDoItemExterno, sinalLead, etapaGuiadaLead, origensDoMes })"
);
const itemTela = { seq: 7, dono: email, origem: "bolten", tipo: "externo-bolten", nome: "Teste Integracao Elite", contato: "+5519999999999", texto: "Interesse: Apartamento no centro", ts, extId: "bolten:opp-9001", virarLead: true, processado: false };
let tela = H.leadDoItemExterno([], itemTela);
ok(tela.criado === true && tela.leads.length === 1 && tela.leads[0].origem === "CRM" && tela.leads[0].tel === "+5519999999999", "tela: lead recebido entra na lista com origem CRM");
ok(H.etapaGuiadaLead(tela.leads[0]).id === "novo", "tela: lead recebido nasce na etapa Novo");
const sinal = H.sinalLead(tela.leads[0], [], new Date("2026-12-08T17:30:00.000Z").getTime());
ok(sinal.txt.startsWith("chegou"), "tela: sinal mostra que o lead chegou agora");
const tela2 = H.leadDoItemExterno(tela.leads, itemTela);
ok(tela2.criado === false && tela2.leads.length === 1, "tela: sincronizacao repetida nao duplica");
// Lead do servidor (mesma referencia) e o da tela sao o mesmo lead.
const tela3 = H.leadDoItemExterno([novo], itemTela);
ok(tela3.criado === false && tela3.leads.length === 1 && tela3.leads[0].id === novo.id, "tela: lead do servidor e da sincronizacao sao o mesmo");
// Numeros do mes e painel de origens enxergam o lead.
const mes = H.origensDoMes({ leads: tela.leads, vendas: [] }, "2026-12-08");
ok(mes.grupos.some((l) => l.origem === "CRM" && l.leads === 1), "painel de origens conta o lead recebido");
// Lead manual e venda existentes intactos apos a sincronizacao.
const comManual = H.leadDoItemExterno([manual], itemTela);
ok(comManual.leads.length === 1 && comManual.leads[0].origem === "Indicação" && comManual.leads[0].etapaGuiada === "proposta", "tela: lead manual existente preservado");

ok(fonte.includes("useLeadsRecebidosSync(email, setD)"), "sincronizacao automatica ligada no painel");
ok(fonte.includes("entraram no CRM automaticamente"), "caixa de leads converte sozinha e avisa");

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTudo verde");
process.exit(falhas ? 1 : 0);
