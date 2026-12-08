// Testes do PR 71 — trava de assinatura ligada com a Cakto.
// Jornada com conta de teste descartável (banco local de desenvolvimento,
// nenhum dado real): compra aprovada libera; aviso repetido não duplica;
// cancelamento mantém o acesso até o fim do mês pago e trava depois;
// reembolso encerra; nova compra destrava; senha errada não muda nada;
// conta antiga sem assinatura continua entrando; vitalícia nunca é tocada.
// Roda com: node test/pr71.test.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fonte = readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8");
let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

// ---- compila os endpoints TS ----
function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("lib/server/handlers/cakto-webhook.ts", "/tmp/pr71-cakto.mjs");
compilar("lib/server/handlers/subscription.ts", "/tmp/pr71-subscription.mjs");
const cakto = await import("/tmp/pr71-cakto.mjs");
const { avaliarAssinatura } = await import("/tmp/pr71-subscription.mjs");

// ---- classificação de eventos reais da Cakto ----
eq(cakto.classificarEventoCakto("purchase_approved"), "ativa", "compra aprovada ativa");
eq(cakto.classificarEventoCakto("subscription_renewed"), "ativa", "renovação ativa");
eq(cakto.classificarEventoCakto("subscription_canceled"), "cancelada", "cancelamento encerra");
eq(cakto.classificarEventoCakto("refund"), "expirada", "reembolso encerra");
eq(cakto.classificarEventoCakto("chargeback"), "expirada", "chargeback encerra");
eq(cakto.classificarEventoCakto("refund_requested"), "ignorar", "reembolso apenas solicitado não encerra");
eq(cakto.classificarEventoCakto("purchase_refused"), "inadimplente", "compra recusada marca pendente");
eq(cakto.classificarEventoCakto("pix_gerado"), "ignorar", "pix gerado não muda a assinatura");
eq(cakto.classificarEventoCakto("checkout_abandonment"), "ignorar", "abandono não muda a assinatura");

// ---- leitura do aviso no formato da Cakto { secret, event, data } ----
const avisoCompra = { secret: "segredo-de-teste", event: "purchase_approved", data: { customer: { email: "Teste.Trava@Exemplo.com", name: "Teste" }, paid_at: "2026-12-08T12:00:00.000Z", subscription: { id: "sub-1" } } };
eq(cakto.extrairEmailCakto(avisoCompra), "teste.trava@exemplo.com", "e-mail do comprador lido de dentro de data.customer");
eq(cakto.extrairEventoCakto(avisoCompra), "purchase_approved", "evento lido do aviso");
eq(cakto.calcularExpiracaoCakto(avisoCompra, Date.parse("2026-12-20T00:00:00Z")), "2027-01-07T12:00:00.000Z", "vencimento nasce da data do pagamento (aviso repetido gera o mesmo)");
eq(cakto.calcularExpiracaoCakto({ data: { subscription: { current_period_end: "2027-02-01T00:00:00.000Z" } } }, Date.now()), "2027-02-01T00:00:00.000Z", "vencimento informado no aviso é respeitado");

// ---- regra de acesso ----
const agora = Date.parse("2026-12-08T12:00:00Z"), DIA = 86400000;
eq(avaliarAssinatura(null, agora).bloqueado, false, "conta antiga sem assinatura: continua entrando");
eq(avaliarAssinatura({ plano: "vitalicio", status: "ativa" }, agora).bloqueado, false, "vitalícia: entra sempre");
eq(avaliarAssinatura({ plano: "mensal", status: "ativa", expira_em: new Date(agora + 10 * DIA).toISOString() }, agora).bloqueado, false, "mensal em dia: entra");
eq(avaliarAssinatura({ plano: "mensal", status: "ativa", expira_em: new Date(agora - 1 * DIA).toISOString() }, agora).bloqueado, true, "mensal com mês pago encerrado: trava mesmo sem aviso de cancelamento");
eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: new Date(agora + 5 * DIA).toISOString() }, agora).bloqueado, false, "cancelada dentro do mês pago: entra até o fim do mês");
eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: new Date(agora + 5 * DIA).toISOString() }, agora).estado, "encerrada_com_acesso", "cancelada dentro do mês pago: estado encerrada com acesso");
eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: new Date(agora - 1 * DIA).toISOString() }, agora).bloqueado, true, "cancelada com mês pago encerrado: trava");
eq(avaliarAssinatura({ plano: "trial", status: "ativa", expira_em: new Date(agora + 3 * DIA).toISOString() }, agora).bloqueado, false, "teste de 30 dias ativo: entra");
eq(avaliarAssinatura({ plano: "trial", status: "ativa", expira_em: new Date(agora - 1 * DIA).toISOString() }, agora).bloqueado, true, "teste vencido: trava como antes");

// ---- jornada completa pelo receptor (conta de teste descartável) ----
process.env.CAKTO_WEBHOOK_SECRET = "segredo-de-teste";
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_KEY;
const handler = cakto.default;
function chamar(corpo, segredo) {
  return new Promise((resolve) => {
    const req = { method: "POST", headers: segredo ? { "x-cakto-secret": segredo } : {}, query: {}, body: corpo };
    const res = { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; resolve(this); return this; }, setHeader() {}, end() { resolve(this); } };
    handler(req, res);
  });
}
const emailTeste = "teste-trava-" + Date.now() + "@exemplo.com";
const compra = { secret: "segredo-de-teste", event: "purchase_approved", data: { customer: { email: emailTeste }, subscription: { id: "sub-teste", price: 19.9 }, paid_at: "2026-12-08T12:00:00.000Z" } };

let r = await chamar(compra, null);
eq(r.statusCode, 200, "compra aprovada com a senha no corpo: aceita");
eq(r.corpo.evento, "ativa", "compra aprovada: assinatura ativa");
const expira1 = r.corpo.expira_em;
r = await chamar(compra, null);
eq(r.corpo.expira_em, expira1, "aviso repetido: mesmo vencimento, sem duplicar nem estender");

r = await chamar({ secret: "senha-errada", event: "subscription_canceled", data: { customer: { email: emailTeste } } }, null);
eq(r.statusCode, 401, "senha errada: recusado");
r = await chamar({ event: "subscription_canceled", data: { customer: { email: emailTeste } } }, "segredo-de-teste");
eq(r.corpo.evento, "cancelada", "cancelamento com a senha certa: encerrada");
eq(r.corpo.expira_em, expira1, "cancelamento mantém o fim do mês já pago");
eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: expira1 }, agora).bloqueado, false, "depois do cancelamento, dentro do mês pago: entra");
eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: expira1 }, Date.parse(expira1) + DIA).bloqueado, true, "depois do fim do mês pago: trava");

r = await chamar({ secret: "segredo-de-teste", event: "purchase_approved", data: { customer: { email: emailTeste }, subscription: { id: "sub-teste-2", price: 19.9 }, paid_at: "2027-01-10T12:00:00.000Z" } }, null);
eq(r.corpo.evento, "ativa", "nova compra: assinatura ativa de novo");
eq(avaliarAssinatura({ plano: "mensal", status: "ativa", expira_em: r.corpo.expira_em }, Date.parse("2027-01-15T00:00:00Z")).bloqueado, false, "nova compra: acesso volta sozinho");

r = await chamar({ secret: "segredo-de-teste", event: "refund", data: { customer: { email: emailTeste } } }, null);
eq(r.corpo.evento, "expirada", "reembolso: assinatura encerrada");
eq(avaliarAssinatura({ plano: "mensal", status: "expirada", expira_em: r.corpo.expira_em }, Date.parse(r.corpo.expira_em) + DIA).bloqueado, true, "reembolso: trava depois do mês pago");

// recusa sem assinatura registrada não cria trava para conta antiga
const emailAntigo = "antiga-" + Date.now() + "@exemplo.com";
r = await chamar({ secret: "segredo-de-teste", event: "purchase_refused", data: { customer: { email: emailAntigo } } }, null);
eq(r.corpo.ignorado, "sem assinatura registrada", "recusa sem assinatura: nada gravado, conta antiga intacta");

// ---- texto do cartão Sua assinatura (palavra comum, sem jargão) ----
function extrairFonte(nome) {
  const m = new RegExp("function " + nome + "\\s*\\(").exec(fonte);
  if (!m) throw new Error("função não encontrada: " + nome);
  const abre = fonte.indexOf("{", m.index);
  let prof = 0, i = abre;
  for (; i < fonte.length; i++) { const c = fonte[i]; if (c === "{") prof++; else if (c === "}") { prof--; if (prof === 0) break; } }
  return fonte.slice(m.index, i + 1);
}
writeFileSync("/tmp/pr71-front.mjs", extrairFonte("diasRestantesTrial") + "\n" + extrairFonte("textoAssinatura") + "\nexport { textoAssinatura };\n");
const { textoAssinatura } = await import("/tmp/pr71-front.mjs");
ok(textoAssinatura(null, agora).titulo.includes("pendente"), "cartão: conta sem assinatura aparece pendente");
ok(textoAssinatura({ plano: "vitalicio", estado: "vitalicia" }, agora).texto.includes("para sempre"), "cartão: vitalícia explicada");
ok(textoAssinatura({ plano: "mensal", estado: "ativa", expira_em: "2027-01-07T12:00:00.000Z" }, agora).texto.includes("07/01/2027"), "cartão: ativa mostra a data");
ok(textoAssinatura({ plano: "mensal", estado: "encerrada_com_acesso", expira_em: "2027-01-07T12:00:00.000Z" }, agora).renovar === true, "cartão: encerrada com acesso oferece renovar");
ok(textoAssinatura({ plano: "trial", estado: "teste", expira_em: new Date(agora + 3 * DIA).toISOString() }, agora).texto.includes("3 dias"), "cartão: teste mostra os dias restantes");

// ---- superfícies no front ----
ok(fonte.includes("Sua assinatura: "), "front: cartão Sua assinatura em Conexões");
ok(fonte.includes("Já assinei, verificar de novo"), "front: tela de renovação permite verificar de novo");
ok(fonte.includes("Seus dados continuam guardados"), "front: tela de renovação tranquiliza sobre os dados");
ok(fonte.includes('id: 79, v: "2026.12.08.6400"'), "front: Novidade 79 da versão 6400");
const nov79 = fonte.slice(fonte.indexOf("id: 79"), fonte.indexOf("id: 79") + 700);
ok(!/webhook|token|endpoint|payload|secret/i.test(nov79), "front: Novidade 79 sem jargão técnico");

console.log("\n" + (total - falhas) + "/" + total + " testes verdes");
if (falhas) process.exit(1);
