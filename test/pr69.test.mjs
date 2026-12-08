// PR69 (6200): receptor de leads da Bolten le o contato real.
// Diagnostico ao vivo (2026-12-08): o aviso da Bolten entregava
// (200, evento gravado), mas nome e contato chegavam vazios porque
// o contato vem como opportunity.Contato.Nome/Telefone (e
// equivalentes no evento Contato criado), com maiusculas e em
// portugues. Sem nome/telefone o evento nao virava lead na caixa.
// Correcao: busca profunda e sem diferenciar maiusculas em todos
// os formatos plausiveis; token errado continua 401 sem gravar.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
const sql = readFileSync("api/elite_webhooks.sql", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Versao e Novidade 77 ----------
ok(index.includes('content="2026.12.08.7900"'), "versao 6300 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-7900"'), "cache do SW na versao 6300");
ok(index.includes("/elite-app-7900.js") && index.includes("/elite-estilos-7900.css") && index.includes("/elite-react-7900.js"), "shell aponta para o pacote 6300");
const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
const nov77 = NOVIDADES.find((n) => n.id === 77);
ok(nov77 && nov77.v === "2026.12.08.6200", "novidade 77 na versao 6200");
ok(nov77 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov77.x), "novidade 77 em linguagem simples, sem jargao");
ok(nov77 && nov77.x.includes("nome e o telefone"), "novidade 77 anuncia lead com nome e telefone");

// ---------- SQL alinhado ao banco (owner text) ----------
ok(!/owner uuid (not null|primary key)/.test(sql), "sql sem coluna owner uuid");
ok((sql.match(/owner text/g) || []).length >= 5, "sql com owner text nas 5 tabelas");
ok(sql.includes("alter column owner type text"), "sql com migracao para bancos antigos");

// ---------- Comportamento: parser e webhook simulado ----------
mkdirSync("/tmp/pr69build", { recursive: true });
execSync("npx tsc lib/server/leads-externos.ts lib/server/leads.ts lib/server/handlers/leads-externo.ts lib/server/handlers/leads.ts --module commonjs --target es2022 --outDir /tmp/pr69build --skipLibCheck --esModuleInterop", { stdio: "pipe" });
process.env.WEBHOOK_SECRET = "segredo-de-teste-pr69-com-mais-de-16";
process.env.ELITE_DEV_STORE = "/tmp/pr69-store.json";
writeFileSync("/tmp/pr69-store.json", JSON.stringify({ seq: 0, events: [], inst: {}, set: {}, ig: {}, alerts: {}, subs: {}, gtokens: {}, matokens: {}, cmtokens: {} }));
const ext = await import("/tmp/pr69build/server/leads-externos.js");
const hmod = await import("/tmp/pr69build/server/handlers/leads-externo.js");
const handler = (hmod.default && hmod.default.default) || hmod.default;
const store = await import("/tmp/pr69build/server/store.js");

// Formato real da Bolten: oportunidade com Contato aninhado.
const payloadOportunidade = {
  event: "opportunity.created",
  opportunity: {
    id: "opp-9001",
    Titulo: "Apartamento no centro",
    Contato: { Nome: "Teste Integracao Elite", Telefone: "+55 19 99999-9999", Email: "teste@example.com" },
  },
};
const leadOpp = ext.parsearLeadExterno(payloadOportunidade);
ok(leadOpp.nome === "Teste Integracao Elite", "parser: nome de opportunity.Contato.Nome");
ok(leadOpp.contato === "+5519999999999", "parser: telefone de opportunity.Contato.Telefone");
ok(leadOpp.emailLead === "teste@example.com", "parser: e-mail do contato aninhado");
ok(leadOpp.interesse === "Apartamento no centro", "parser: titulo da oportunidade vira interesse");
ok(leadOpp.extId === "opp-9001", "parser: id da oportunidade para dedupe");

// Evento Contato criado: contato direto, maiusculas variadas.
const payloadContato = { event: "contact.created", Contato: { NOME: "Maria Bolten", TELEFONE: "19 98888-1111" } };
const leadContato = ext.parsearLeadExterno(payloadContato);
ok(leadContato.nome === "Maria Bolten" && leadContato.contato === "19988881111", "parser: contato criado com maiusculas");

// Formatos antigos continuam valendo.
const leadAntigo = ext.parsearLeadExterno({ lead: { nome: "Joao Antigo", telefone: "+55 11 97777-2222", mensagem: "oi" } });
ok(leadAntigo.nome === "Joao Antigo" && leadAntigo.contato === "+5511977772222", "parser: formato antigo segue valendo");
const leadIngles = ext.parsearLeadExterno({ contact: { name: "Ana English", phone: "+5511966663333" } });
ok(leadIngles.nome === "Ana English" && leadIngles.contato === "+5511966663333", "parser: formato em ingles segue valendo");

// Payload sem contato nao quebra.
const leadVazio = ext.parsearLeadExterno({ event: "opportunity.created", opportunity: { id: "opp-sem-contato" } });
ok(leadVazio.nome === "" && leadVazio.contato === "" && leadVazio.texto.length > 0, "parser: sem contato nao quebra");
ok(ext.parsearLeadExterno(null).texto.length > 0 && ext.parsearLeadExterno("texto").nome === "", "parser: payload estranho nao quebra");

// E-mail da conta na raiz nao vira e-mail do lead.
const leadRaiz = ext.parsearLeadExterno({ email: "dono@example.com", opportunity: { Contato: { Nome: "Sem Email", Telefone: "5511955554444" } } });
ok(leadRaiz.emailLead === "" && leadRaiz.contato === "5511955554444", "parser: e-mail da conta nao vaza para o lead");

// Webhook de ponta a ponta.
const email = "cliente.teste@example.com";
const segredo = ext.segredoServidor();
const tokenBolten = ext.tokenConta(email, "bolten", segredo);
function mockRes() { return { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; } }; }
function mockReq(body, headers = {}, query = {}) { return { method: "POST", body, headers, query }; }

let res = mockRes();
await handler(mockReq({ ...payloadOportunidade, canal: "bolten" }, { "x-api-key": tokenBolten }, { email }), res);
ok(res.statusCode === 200 && res.corpo.recebido === true, "webhook aceita oportunidade da Bolten");
let eventos = await store.getStore().listarEventos(email, 0, 10);
ok(eventos.length === 1 && eventos[0].nome === "Teste Integracao Elite" && eventos[0].contato === "+5519999999999", "lead da Bolten gravado com nome e telefone na caixa da conta");
ok(eventos[0].canal === "bolten" && eventos[0].tipo === "externo-bolten", "lead gravado no canal bolten");

// Contato criado da mesma pessoa: dedupe pelo id do contato nao
// duplica a oportunidade; contato novo entra como lead novo.
res = mockRes();
await handler(mockReq({ ...payloadContato, canal: "bolten" }, { "x-api-key": tokenBolten }, { email }), res);
eventos = await store.getStore().listarEventos(email, 0, 10);
ok(res.statusCode === 200 && eventos.length === 2 && eventos[1].nome === "Maria Bolten", "contato criado vira lead com nome");

// Token errado: 401 e nada grava.
res = mockRes();
await handler(mockReq({ ...payloadOportunidade, canal: "bolten", opportunity: { id: "opp-errada", Contato: { Nome: "Invasor", Telefone: "5511900000000" } } }, { "x-api-key": "token-errado-com-40-caracteres-000000" }, { email }), res);
eventos = await store.getStore().listarEventos(email, 0, 10);
ok(res.statusCode === 401 && eventos.length === 2, "token errado: 401 e nada gravado");

// Isolamento: token da conta nao grava na caixa de outra conta.
res = mockRes();
await handler(mockReq({ ...payloadContato, canal: "bolten" }, { "x-api-key": tokenBolten }, { email: "outra@example.com" }), res);
const eventosOutra = await store.getStore().listarEventos("outra@example.com", 0, 10);
ok(res.statusCode === 401 && eventosOutra.length === 0, "isolamento: token de outra conta nao grava");

// Payload sem contato pelo webhook: aceito, sem quebrar.
res = mockRes();
await handler(mockReq({ canal: "bolten", event: "opportunity.created", opportunity: { id: "opp-vazia" } }, { "x-api-key": tokenBolten }, { email }), res);
ok(res.statusCode === 200, "webhook sem contato nao quebra");

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTudo verde");
process.exit(falhas ? 1 : 0);
