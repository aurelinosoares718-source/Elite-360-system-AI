// Testes do PR 73 — regras de preço da assinatura (decisão do Neto, 2026-12-08).
// Vitalício intocável: compra de pagamento único (Lote Pioneiro) vira vitalícia,
// nunca é cobrada de novo e nunca trava, nem com cancelamento simulado.
// Preço travado: mensal guarda o valor contratado; renovação não troca o valor;
// valor novo só entra em assinatura nova. Conta antiga sem registro entra sempre.
// Roda com: node test/pr73.test.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fonte = readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8");
let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("lib/server/handlers/cakto-webhook.ts", "/tmp/pr73-cakto.mjs");
compilar("lib/server/handlers/subscription.ts", "/tmp/pr73-subscription.mjs");
const cakto = await import("/tmp/pr73-cakto.mjs");
const { avaliarAssinatura } = await import("/tmp/pr73-subscription.mjs");

// ---- reconhecimento do pagamento único ----
eq(cakto.ehCompraVitaliciaCakto({ event: "purchase_approved", data: { product: { name: "Elite 360 Lote Pioneiro" } } }, "purchase_approved"), true, "produto Lote Pioneiro: vitalício");
eq(cakto.ehCompraVitaliciaCakto({ event: "purchase_approved", data: { product: { name: "Elite 360 System AI" }, paid_at: "2026-12-08T12:00:00Z" } }, "purchase_approved"), true, "compra aprovada sem assinatura nem renovação: pagamento único, vitalício");
eq(cakto.ehCompraVitaliciaCakto({ event: "purchase_approved", data: { product: { name: "Elite 360 System AI" }, subscription: { id: "sub-9", current_period_end: "2027-01-07T00:00:00Z" } } }, "purchase_approved"), false, "compra com assinatura recorrente: mensal");
eq(cakto.ehCompraVitaliciaCakto({ event: "purchase_approved", data: { product: { name: "Elite 360 assinatura mensal" } } }, "purchase_approved"), false, "produto mensal pelo nome: mensal");
eq(cakto.ehCompraVitaliciaCakto({ event: "subscription_renewed", data: {} }, "subscription_renewed"), false, "renovação nunca é vitalício");

// ---- valor contratado lido do aviso ----
eq(cakto.extrairValorContratadoCakto({ data: { subscription: { price: 19.9 } } }), 1990, "valor em reais vira centavos");
eq(cakto.extrairValorContratadoCakto({ data: { amount: 1990 } }), 1990, "valor em centavos continua centavos");
eq(cakto.extrairValorContratadoCakto({ data: { total: 20.89, subscription: { price: 19.9 } } }), 1990, "preço do plano manda, não o total com taxas");
eq(cakto.extrairValorContratadoCakto({ data: {} }), null, "sem valor no aviso: nada inventado");

// ---- regra de acesso com valor ----
const agora = Date.parse("2026-12-08T12:00:00Z"), DIA = 86500000;
const av = avaliarAssinatura({ plano: "mensal", status: "ativa", expira_em: new Date(agora + 10 * DIA).toISOString(), valor_contratado_centavos: 1990 }, agora);
eq(av.valor_contratado_centavos, 1990, "consulta devolve o valor contratado");
eq(av.preco_travado, true, "consulta marca o preço como travado");
eq(avaliarAssinatura({ plano: "vitalicio", status: "ativa" }, agora + 3650 * DIA).bloqueado, false, "vitalícia: entra sempre, mesmo dez anos depois");

// ---- jornada pelo receptor (contas de teste descartáveis) ----
process.env.CAKTO_WEBHOOK_SECRET = "segredo-de-teste";
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_KEY;
const handler = cakto.default;
function chamar(corpo) {
  return new Promise((resolve) => {
    const req = { method: "POST", headers: {}, query: {}, body: corpo };
    const res = { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; resolve(this); return this; }, setHeader() {}, end() { resolve(this); } };
    handler(req, res);
  });
}
const carimbo = Date.now();

// vitalício: pagamento único, cancelamento simulado não trava
const emailVit = "teste-vitalicio-" + carimbo + "@exemplo.com";
let r = await chamar({ secret: "segredo-de-teste", event: "purchase_approved", data: { customer: { email: emailVit }, product: { name: "Elite 360 Lote Pioneiro", price: 19.9 }, paid_at: "2026-12-08T12:00:00.000Z" } });
eq(r.corpo.evento, "vitalicia", "pagamento único: conta vira vitalícia");
eq(r.corpo.valor_contratado_centavos, 1990, "vitalícia guarda o valor pago");
r = await chamar({ secret: "segredo-de-teste", event: "subscription_canceled", data: { customer: { email: emailVit } } });
eq(r.corpo.ignorado, "conta vitalícia", "cancelamento simulado não toca a vitalícia");
r = await chamar({ secret: "segredo-de-teste", event: "refund", data: { customer: { email: emailVit } } });
eq(r.corpo.ignorado, "conta vitalícia", "reembolso simulado não toca a vitalícia");

// mensal: valor contratado guardado e travado na renovação
const emailMen = "teste-mensal-" + carimbo + "@exemplo.com";
r = await chamar({ secret: "segredo-de-teste", event: "purchase_approved", data: { customer: { email: emailMen }, product: { name: "Elite 360 System AI" }, subscription: { id: "sub-1", price: 19.9, current_period_end: "2027-01-07T12:00:00.000Z" }, paid_at: "2026-12-08T12:00:00.000Z" } });
eq(r.corpo.evento, "ativa", "mensal: assinatura ativa");
eq(r.corpo.valor_contratado_centavos, 1990, "mensal guarda o valor contratado de 19,90");
r = await chamar({ secret: "segredo-de-teste", event: "subscription_renewed", data: { customer: { email: emailMen }, subscription: { id: "sub-1", price: 29.9, current_period_end: "2027-02-07T12:00:00.000Z" }, paid_at: "2027-01-07T12:00:00.000Z" } });
eq(r.corpo.valor_contratado_centavos, 1990, "renovação com preço novo no aviso não troca o valor de quem já assina");
eq(r.corpo.expira_em, "2027-02-07T12:00:00.000Z", "renovação estende o vencimento normalmente");

// assinatura nova depois de encerrada pega o valor novo
r = await chamar({ secret: "segredo-de-teste", event: "subscription_canceled", data: { customer: { email: emailMen } } });
eq(r.corpo.valor_contratado_centavos, 1990, "cancelamento preserva o valor contratado no registro");
r = await chamar({ secret: "segredo-de-teste", event: "purchase_approved", data: { customer: { email: emailMen }, product: { name: "Elite 360 System AI" }, subscription: { id: "sub-2", price: 29.9, current_period_end: "2027-04-01T12:00:00.000Z" }, paid_at: "2027-03-01T12:00:00.000Z" } });
eq(r.corpo.valor_contratado_centavos, 2990, "assinatura nova depois de encerrada guarda o valor novo");

// mensal que compra o vitalício depois sobe para vitalício
r = await chamar({ secret: "segredo-de-teste", event: "purchase_approved", data: { customer: { email: emailMen }, product: { name: "Elite 360 Lote Pioneiro" }, paid_at: "2027-03-05T12:00:00.000Z" } });
eq(r.corpo.evento, "vitalicia", "mensal que compra pagamento único vira vitalícia");

// ---- cartão Sua assinatura em palavra comum ----
function extrairFonte(nome) {
  const m = new RegExp("function " + nome + "\\s*\\(").exec(fonte);
  if (!m) throw new Error("função não encontrada: " + nome);
  const abre = fonte.indexOf("{", m.index);
  let prof = 0, i = abre;
  for (; i < fonte.length; i++) { const c = fonte[i]; if (c === "{") prof++; else if (c === "}") { prof--; if (prof === 0) break; } }
  return fonte.slice(m.index, i + 1);
}
writeFileSync("/tmp/pr73-front.mjs", extrairFonte("diasRestantesTrial") + "\n" + extrairFonte("textoAssinatura") + "\nexport { textoAssinatura };\n");
const { textoAssinatura } = await import("/tmp/pr73-front.mjs");
const ativa = textoAssinatura({ plano: "mensal", estado: "ativa", expira_em: "2027-01-07T12:00:00.000Z", valor_contratado_centavos: 1990 }, agora);
ok(/19,90/.test(ativa.texto), "cartão: ativa mostra o valor da pessoa");
ok(ativa.texto.includes("continua o seu"), "cartão: ativa diz que o valor continua o dela");
ok(ativa.texto.includes("07/01/2027"), "cartão: ativa mostra o próximo vencimento");
ok(textoAssinatura({ plano: "vitalicio", estado: "vitalicia" }, agora).texto.includes("não é cobrado de novo"), "cartão: vitalícia diz que não é cobrada de novo");
ok(textoAssinatura({ plano: "mensal", estado: "ativa", expira_em: "2027-01-07T12:00:00.000Z" }, agora).texto.includes("em dia"), "cartão: ativa sem valor conhecido não inventa preço");

// ---- superfícies e regras registradas ----
ok(fonte.includes("Seu valor fica o seu"), "front: Novidade do preço travado presente");
const nov = fonte.slice(fonte.indexOf("Seu valor fica o seu"), fonte.indexOf("Seu valor fica o seu") + 800);
ok(!/webhook|token|endpoint|payload|secret/i.test(nov), "front: Novidade sem jargão técnico");
const sql = readFileSync(path.join(raiz, "api/subscriptions.sql"), "utf8");
ok(sql.includes("valor_contratado_centavos"), "banco: coluna do valor contratado no SQL aditivo");
ok(sql.includes("add column if not exists"), "banco: coluna entra sem quebrar tabela existente");

console.log("\n" + (total - falhas) + "/" + total + " testes verdes");
if (falhas) process.exit(1);
