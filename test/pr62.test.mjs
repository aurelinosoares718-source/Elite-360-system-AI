// PR62 (5600): webhook aceita o mesmo token nos formatos que as
// ferramentas oferecem. A Bolten (CRM) so envia webhook com Auth
// type Unauthenticated, Basic, Api key (cabecalho fixo X-API-Key)
// ou Token (Bearer Token): nao ha cabecalho personalizado
// x-elite-token, entao o webhook criado la nao autenticava.
// Correcao: os dois endpoints (/api/webhooks/bolten e
// /api/webhooks/instagram-automacao) aceitam o MESMO token da conta
// em x-elite-token, x-api-key ou Authorization: Bearer, com nomes
// de cabecalho sem diferenciar maiusculas. Validacao identica:
// token errado ou ausente retorna 401 e nao grava nada; dedupe e
// origem do lead inalterados. Cartoes de Integracoes ensinam, em
// linguagem simples, a colar o mesmo token onde a ferramenta pede
// API Key ou Bearer Token. Nada sai do Em breve nesta versao.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8");
const handlerTs = readFileSync("lib/server/handlers/leads-externo.ts", "utf8");
const externosTs = readFileSync("lib/server/leads-externos.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.06.5600"') && html.includes('{ id: 71, v: "2026.12.06.5600"'), "versao 5600 e novidade 71");
ok(html.includes("Ligar o CRM ficou mais fácil: o mesmo token, do jeito que a ferramenta pede"), "novidade 71 em linguagem simples, sem promessa alem da ligacao");
ok(html.includes("Se a ferramenta pedir") && html.includes("API Key") && html.includes("Bearer Token") && html.includes("cole este mesmo token"), "cartao ensina: API Key ou Bearer Token, mesmo token");
ok(!html.includes("Token da sua conta (cabeçalho x-elite-token)"), "rotulo antigo de um formato so saiu do cartao");
ok(html.includes("cole o endereço abaixo no webhook de novo lead e o token onde a ferramenta pedir API Key ou Bearer Token"), "passo a passo do CRM atualizado");
ok(externosTs.includes("export function tokensDoPedido") && externosTs.includes("export function tokenPedidoConfere"), "leitura de token em varios formatos no modulo puro");
ok(externosTs.includes('porNome["x-api-key"]') && externosTs.includes("/^bearer\\s+(.+)$/i") && externosTs.includes("toLowerCase()"), "x-api-key, Bearer e cabecalhos sem diferenciar maiusculas");
ok(handlerTs.includes("tokenPedidoConfere(email, canal, req.headers, req.body, req.query, segredo)"), "handler usa a validacao multi-formato nos dois canais");
ok(!handlerTs.includes('req.headers as any)?.["x-elite-token"]'), "handler nao le mais so o x-elite-token");

// ---------- Comportamento: os tres formatos ----------
mkdirSync("/tmp/pr62build", { recursive: true });
execSync("npx tsc lib/server/leads-externos.ts lib/server/leads.ts lib/server/handlers/leads-externo.ts lib/server/handlers/leads.ts --module commonjs --target es2022 --outDir /tmp/pr62build --skipLibCheck --esModuleInterop", { stdio: "pipe" });
process.env.WEBHOOK_SECRET = "segredo-de-teste-pr62-com-mais-de-16";
process.env.ELITE_DEV_STORE = "/tmp/pr62-store.json";
writeFileSync("/tmp/pr62-store.json", JSON.stringify({ seq: 0, events: [], inst: {}, set: {}, ig: {}, alerts: {}, subs: {}, gtokens: {}, matokens: {}, cmtokens: {} }));
const ext = await import("/tmp/pr62build/leads-externos.js");
const hmod = await import("/tmp/pr62build/handlers/leads-externo.js");
const handler = (hmod.default && hmod.default.default) || hmod.default;
const store = await import("/tmp/pr62build/store.js");

const email = "cliente.teste@example.com";
const segredo = ext.segredoServidor();
const tokenBolten = ext.tokenConta(email, "bolten", segredo);
const tokenInsta = ext.tokenConta(email, "instagram-automacao", segredo);

// Leitura pura dos candidatos.
ok(ext.tokensDoPedido({ "X-API-Key": tokenBolten }, {}, {}).includes(tokenBolten), "X-API-Key maiusculo lido");
ok(ext.tokensDoPedido({ Authorization: "Bearer " + tokenBolten }, {}, {}).includes(tokenBolten), "Authorization Bearer lido");
ok(ext.tokensDoPedido({ authorization: "bearer " + tokenBolten }, {}, {}).includes(tokenBolten), "bearer minusculo lido");
ok(ext.tokenPedidoConfere(email, "bolten", { "x-api-key": tokenBolten }, {}, {}, segredo), "confere via x-api-key");
ok(!ext.tokenPedidoConfere(email, "bolten", { "x-api-key": "x".repeat(40) }, {}, {}, segredo), "x-api-key errado recusado");
ok(!ext.tokenPedidoConfere(email, "bolten", {}, {}, {}, segredo), "sem token recusado");

function mockRes() { return { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; } }; }
function mockReq(body, headers = {}, query = {}) { return { method: "POST", body, headers, query }; }
const contar = async () => (await store.getStore().listarEventos(email, 0, 50)).length;
const payload = (id) => ({ email, canal: "bolten", lead: { nome: "Maria Silva", telefone: "+55 19 98888-7777", mensagem: "Quero agendar uma visita", interesse: "comprar", id } });

// Formato 1: x-elite-token (atual, mantido).
let res = mockRes();
await handler(mockReq(payload("crm-a"), { "x-elite-token": tokenBolten }), res);
ok(res.statusCode === 200 && res.corpo.recebido === true, "x-elite-token valido grava o lead");
ok((await contar()) === 1, "um lead gravado (x-elite-token)");

// Formato 2: x-api-key (Api key da Bolten), cabecalho em maiusculas.
res = mockRes();
await handler(mockReq(payload("crm-b"), { "X-API-Key": tokenBolten }), res);
ok(res.statusCode === 200 && res.corpo.recebido === true, "x-api-key valido grava o lead");
ok((await contar()) === 2, "dois leads gravados (x-api-key)");

// Formato 3: Authorization Bearer (Token da Bolten).
res = mockRes();
await handler(mockReq(payload("crm-c"), { Authorization: "Bearer " + tokenBolten }), res);
ok(res.statusCode === 200 && res.corpo.recebido === true, "Bearer valido grava o lead");
ok((await contar()) === 3, "tres leads gravados (Bearer)");

// Dedupe inalterado: reenvio com outro formato nao duplica.
res = mockRes();
await handler(mockReq(payload("crm-a"), { "x-api-key": tokenBolten }), res);
ok(res.statusCode === 200 && (await contar()) === 3, "reenvio do mesmo lead nao duplica (dedupe intacto)");

// Invalido nos tres formatos: 401 e nada gravado.
for (const [nome, headers] of [["x-elite-token", { "x-elite-token": "x".repeat(40) }], ["x-api-key", { "x-api-key": "x".repeat(40) }], ["Bearer", { Authorization: "Bearer " + "x".repeat(40) }]]) {
  res = mockRes();
  await handler(mockReq(payload("crm-invalido-" + nome), headers), res);
  ok(res.statusCode === 401, "token invalido em " + nome + " retorna 401");
}
ok((await contar()) === 3, "nada gravado com token invalido");

// Ausente: 401 e nada gravado.
res = mockRes();
await handler(mockReq(payload("crm-sem-token"), {}), res);
ok(res.statusCode === 401, "sem token retorna 401");
ok((await contar()) === 3, "nada gravado sem token");

// Token de outro canal nao vale, mesmo em formato novo.
res = mockRes();
await handler(mockReq(payload("crm-canal-errado"), { "x-api-key": tokenInsta }), res);
ok(res.statusCode === 401 && (await contar()) === 3, "token do outro canal recusado em x-api-key");

// Segundo endpoint (instagram-automacao) nos formatos novos.
const payloadInsta = { email, canal: "instagram-automacao", contact: { name: "joao.pedro", phone: "5519977776666" }, message: "Vi o story e quero os detalhes", tag: "interesse-comprar", conversation_id: "conv-62" };
res = mockRes();
await handler(mockReq(payloadInsta, { Authorization: "Bearer " + tokenInsta }), res);
ok(res.statusCode === 200, "instagram-automacao aceita Bearer");
const eventos = await store.getStore().listarEventos(email, 0, 50);
const doInsta = eventos.find(e => e.canal === "instagram");
ok(!!doInsta && doInsta.tipo === "externo-instagram-automacao", "lead do Instagram gravado com origem identificada");

// Origem do CRM inalterada.
const doBolten = eventos.find(e => e.canal === "bolten");
ok(!!doBolten && doBolten.tipo === "externo-bolten", "origem do CRM inalterada (externo-bolten)");

console.log(falhas ? "\nPR62: " + falhas + " falha(s)" : "\nPR62: tudo verde");
process.exit(falhas ? 1 : 0);
