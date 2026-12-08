// Testes do PR 87 — regressão da blindagem (Neto, 2026-12-08 16:50):
// dono vitalício travado na tela de ativação e demonstração contaminando
// a conta real. Regras: dono entra sempre; vitalício em qualquer formato
// entra sempre; conta antiga sem registro entra; conta nova sem pagamento
// trava; mensal em dia entra; mensal vencida renova; erro de leitura
// nunca tranca; resíduo de demonstração nunca vive numa conta real;
// tela de entrada sem botão de exploração.
// Roda com: node test/pr87-assinatura-dono.test.mjs
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fonte = readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8");
let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

execSync("npx esbuild lib/server/handlers/subscription.ts --bundle --platform=node --format=esm --outfile=/tmp/pr87-subscription.mjs --log-level=error", { cwd: raiz, stdio: "pipe" });
const { avaliarAssinatura, ehPlanoVitalicio, EMAIL_DONO } = await import("/tmp/pr87-subscription.mjs");

const agora = Date.parse("2026-12-08T20:00:00Z"), DIA = 86400000;
const DONO = "aurelinosoares718@gmail.com";

// ---- dono: entra sempre, com ou sem registro ----
eq(EMAIL_DONO, DONO, "e-mail do dono registrado");
eq(avaliarAssinatura(null, agora, { email: DONO }).bloqueado, false, "dono sem registro: entra");
eq(avaliarAssinatura(null, agora, { email: DONO }).estado, "vitalicia", "dono sem registro: vitalícia");
eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: new Date(agora - DIA).toISOString() }, agora, { email: DONO }).bloqueado, false, "dono com registro estranho: entra mesmo assim");
eq(avaliarAssinatura(null, agora, { email: "  AURELINOSOARES718@GMAIL.COM " }).bloqueado, false, "dono com caixa alta e espaços: entra");

// ---- vitalício em qualquer formato ----
for (const p of ["vitalicio", "Vitalício", "VITALICIA", "lifetime", "pagamento_unico", "pioneiro", "lote_pioneiro"]) {
  eq(avaliarAssinatura({ plano: p, status: "cancelada", expira_em: new Date(agora - 30 * DIA).toISOString() }, agora).bloqueado, false, "vitalício formato " + p + ": entra sempre");
}
eq(ehPlanoVitalicio("mensal"), false, "mensal não é vitalício");

// ---- conta antiga sem registro: entra (legado) ----
const legado = avaliarAssinatura(null, agora, { email: "cliente@empresa.com", criadoEm: "2026-11-20T12:00:00Z" });
eq(legado.bloqueado, false, "conta antiga sem registro: entra");
eq(legado.estado, "vitalicia", "conta antiga sem registro: tratada como vitalícia");
ok(!legado.sem_registro, "conta antiga: sem marca de pendente");

// ---- conta nova sem registro: sem_registro confirmado (tela trava) ----
const nova = avaliarAssinatura(null, agora, { email: "novo@empresa.com", criadoEm: "2026-12-08T19:00:00Z" });
eq(nova.sem_registro, true, "conta nova sem pagamento: sem_registro");
eq(nova.leitura_ok, true, "conta nova: leitura confirmada");
eq(nova.legado, false, "conta nova: não é legado");

// ---- mensal ----
eq(avaliarAssinatura({ plano: "mensal", status: "ativa", expira_em: new Date(agora + 10 * DIA).toISOString() }, agora).bloqueado, false, "mensal em dia: entra");
eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: new Date(agora - DIA).toISOString() }, agora).bloqueado, true, "mensal vencida: trava na renovação");
eq(avaliarAssinatura({ plano: "trial", status: "ativa", expira_em: new Date(agora + 5 * DIA).toISOString() }, agora).bloqueado, false, "teste vigente: entra");
eq(avaliarAssinatura({ plano: "trial", status: "ativa", expira_em: new Date(agora - DIA).toISOString() }, agora).bloqueado, true, "teste vencido: trava");

// ---- compatibilidade com as suítes antigas (2 argumentos) ----
eq(avaliarAssinatura(null, agora).bloqueado, false, "sem contexto: servidor não bloqueia sozinho");
ok(avaliarAssinatura(null, agora).sem_registro, "sem contexto: marca sem_registro");

// ---- frente: trava só com confirmação; erro de leitura libera ----
ok(fonte.includes("j.erro_leitura || j.leitura_ok === false"), "frente: erro de leitura mantém o acesso");
ok(fonte.includes("j.sem_registro && j.leitura_ok !== false"), "frente: trava só com sem_registro confirmado");
ok(fonte.includes("Servidor não respondeu bem: falha momentânea não tranca assinante."), "frente: resposta ruim do servidor não tranca");

// ---- frente: tela de entrada sem exploração ----
ok(!fonte.includes(">Explorar sem conta</button>"), "entrada: sem botão Explorar sem conta");
ok(fonte.includes('get("explorar") === "1"'), "demonstração: parâmetro da página de vendas continua");
ok(fonte.includes("Esqueci minha senha"), "entrada: Esqueci minha senha continua");
ok(fonte.includes(">Instalar app</a>") && fonte.includes(">Instalar app</button>"), "instalar: rótulo simples nos dois estados");
ok(!fonte.includes("ir para o checkout"), "instalar: nenhum texto menciona checkout");

// ---- frente: demonstração isolada da conta real ----
ok(fonte.includes("demo ? lerDados(email) : limparResiduoDemo(lerDados(email))"), "conta real: nasce limpa de resíduo de demonstração");
ok(fonte.includes("if (demo || ehDemo(email)) return;"), "demonstração: sincronização desligada");
ok(fonte.includes("contemResiduoDemo(loc)"), "login real: local contaminado é substituído pela nuvem");
ok(fonte.includes('u.searchParams.delete("explorar")'), "login real: parâmetro de exploração sai da URL");

// ---- limparResiduoDemo de verdade (extraído da fonte) ----
const trecho = fonte.slice(fonte.indexOf("const ehItemDemo"), fonte.indexOf("const contemResiduoDemo"));
const limpar = new Function(trecho + "; return limparResiduoDemo;")();
const sujo = {
  perfil: { empresa: "Clínica Exemplo", nome: "Visitante", nicho: "estética", meta: 8000, despesas: 2400 },
  leads: [{ id: "demo-l1", nome: "Mariana (exemplo)", origem: "Demonstração" }, { id: "l9", nome: "Cliente Real", origem: "Instagram" }],
  vendas: [{ id: "demo-v1", cliente: "Mariana (exemplo)", valor: 350 }, { id: "v9", cliente: "Cliente Real", valor: 900 }],
  inbox: [{ id: "demo-m1", nome: "Mariana (exemplo)" }, { id: "m9", nome: "Cliente Real" }],
  agenda: [{ id: "demo-a1", cliente: "Mariana (exemplo)" }],
};
const limpo = limpar(JSON.parse(JSON.stringify(sujo)));
eq(limpo.leads.length, 1, "limpeza: lead de exemplo sai, real fica");
eq(limpo.leads[0].nome, "Cliente Real", "limpeza: lead real preservado");
eq(limpo.vendas.length, 1, "limpeza: venda de exemplo sai");
eq(limpo.inbox.length, 1, "limpeza: mensagem de exemplo sai");
eq(limpo.agenda.length, 0, "limpeza: agenda de exemplo sai");
eq(limpo.perfil.empresa, "", "limpeza: perfil de exemplo sai");
eq(limpo.perfil.meta, 0, "limpeza: meta de exemplo sai");
const real = { perfil: { empresa: "Elite Estratégia", nome: "Neto", meta: 50000 }, leads: [{ id: "l1", nome: "Sandra Poli" }], vendas: [] };
const realLimpo = limpar(JSON.parse(JSON.stringify(real)));
eq(realLimpo.perfil.empresa, "Elite Estratégia", "limpeza: perfil real intacto");
eq(realLimpo.leads.length, 1, "limpeza: lead real intacto");

console.log("\n" + (total - falhas) + "/" + total + " verdes");
process.exit(falhas ? 1 : 0);
