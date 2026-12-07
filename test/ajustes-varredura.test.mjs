// Suíte Ajustes da Varredura (2026-12-07): flag de nuvem do servidor separada
// da nuvem do login, linguagem de bastidor fora dos textos, agendador de
// avisos com segredo (401 sem ele), selo dinâmico da caixa de leads e
// tsconfig com tipos verdes. Mesmo padrão das suítes anteriores.
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

let passou = 0, falhou = 0;
function ok(cond, nome) {
  if (cond) { passou++; console.log("  ok  " + nome); }
  else { falhou++; console.log("FALHOU  " + nome); }
}
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const proibida = "Viver de " + "IA";

// --- versão e novidade ---
ok(html.includes('content="2026.12.06.5500"'), "versão 2026.12.06.4100");
ok(html.includes("{ id: 46,"), "novidade 46 registrada");
const bloco46 = html.slice(html.indexOf("{ id: 46,"), html.indexOf("{ id: 43,"));
ok(!/R\$\s?\d/.test(bloco46), "novidade 46 sem preço do plano");
ok(bloco46.includes("agendador próprio"), "novidade 46 fala do agendador");
ok(!html.includes(proibida), "zero marca proibida");

// --- linguagem: nada de bastidor nos textos para o cliente ---
for (const frase of ["modo demonstração", "precisa de implantação", "ligação real com as plataformas", "chega com os provedores de vídeo", "painéis de conexão estão", "não configurada", "falta conectar", "cheque a chave", "verifique a chave", "checar o token"]) {
  ok(!html.toLowerCase().includes(frase), "copy sem bastidor: " + frase);
}
ok(html.includes("Conecte cada canal no seu ritmo"), "novidade 14 reescrita como benefício");
ok(html.includes("Capture contatos do jeito que preferir"), "dica do guia reescrita como benefício");
ok(html.includes("A geração direto aqui dentro vem como benefício em breve"), "texto de vídeo reescrito como benefício");

// --- cartões honestos em O que está ligado ---
ok(html.includes('card("Registros automáticos na nuvem"'), "cartão de registros automáticos presente");
ok(html.includes("!!dg.nuvemServidor"), "cartão de registros usa a flag do servidor");
ok(html.includes('card("Avisos automáticos"'), "cartão de avisos automáticos presente");
ok(html.includes("!!dg.avisosAutomaticos"), "cartão de avisos usa a flag do agendador");
ok(html.includes("!!(dg.metaLeads || dg.whatsapp || dg.evolution)"), "selo da caixa de leads dinâmico pelos canais");
ok(!html.includes('"Anúncio da Meta, Instagram, WhatsApp, avaliação do Google e página de agendamento num lugar só, com próxima ação pronta.", true'), "caixa de leads sem selo fixo antigo");

// --- agendador no vercel.json ---
ok(existsSync("vercel.json"), "vercel.json existe");
const vc = JSON.parse(readFileSync("vercel.json", "utf8"));
ok(Array.isArray(vc.crons) && vc.crons.length >= 1, "vercel.json com crons");
eq(vc.crons[0].path, "/api/notify?action=scan_all", "cron aponta para a varredura de avisos");
eq(vc.crons[0].schedule, "0 12 * * *", "cron diário às 09:00 de Brasília (limite do plano atual; a rota aceita cadência maior)");

// --- tsconfig presente ---
ok(existsSync("tsconfig.json"), "tsconfig.json existe");

// --- servidor compilado: health + cron fechado sem segredo ---
execFileSync("npx", ["--yes", "esbuild", "lib/server/handlers/health.ts", "lib/server/handlers/notify.ts", "--bundle", "--platform=node", "--format=esm", "--outdir=/tmp/ajustesbuild"], { stdio: "pipe" });
const health = await import("/tmp/ajustesbuild/health.js");
const anon = health.diagnosticoServidor({ SUPABASE_URL: "u", SUPABASE_ANON_KEY: "a" });
eq(anon.supabase, true, "health: nuvem do login ligada com chave pública");
eq(anon.nuvemServidor, false, "health: servidor não persiste só com chave pública");
eq(anon.melhoria, true, "health: melhoria local ligada com nuvem do login");
eq(anon.melhoriaNuvem, false, "health: auditorias não persistem sem chave de serviço");
const srv = health.diagnosticoServidor({ SUPABASE_URL: "u", SUPABASE_ANON_KEY: "a", SUPABASE_KEY: "s", CRON_SECRET: "c" });
eq(srv.nuvemServidor, true, "health: nuvem do servidor ligada com chave de serviço");
eq(srv.melhoriaNuvem, true, "health: auditorias persistem com chave de serviço");
eq(srv.avisosAutomaticos, true, "health: avisos automáticos ligados com segredo do agendador");
eq(health.diagnosticoServidor({}).avisosAutomaticos, false, "health: sem segredo, avisos automáticos desligados");

process.env.ELITE_DEV_STORE = "/tmp/ajustes-store.json";
try { const { rmSync } = await import("node:fs"); rmSync("/tmp/ajustes-store.json", { force: true }); } catch {}
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_KEY; delete process.env.CRON_SECRET;
const notify = (await import("/tmp/ajustesbuild/notify.js")).default;
function chamar(headers) {
  return new Promise((resolve) => {
    const res = { status(n) { this.n = n; return this; }, json(o) { resolve({ n: this.n, o }); }, setHeader() {}, send() {}, end() { resolve({ n: this.n || 200, o: null }); } };
    notify({ method: "GET", headers, query: { action: "scan_all" }, body: undefined }, res);
  });
}
eq((await chamar({})).n, 401, "cron: sem segredo configurado, 401 (fechado)");
process.env.CRON_SECRET = "segredo-de-teste";
eq((await chamar({ authorization: "Bearer errado" })).n, 401, "cron: segredo errado, 401");
eq((await chamar({ authorization: "Bearer segredo-de-teste" })).n, 200, "cron: segredo certo, varredura roda");
eq((await chamar({ "x-cron-secret": "segredo-de-teste" })).n, 200, "cron: cabeçalho x-cron-secret também vale");
delete process.env.CRON_SECRET;

// --- store do servidor com o método de analytics (tipos) ---
const storeTs = readFileSync("lib/server/store.ts", "utf8");
ok(storeTs.includes("listarEventosAnalytics: (email, limite) => sb("), "store da nuvem lista eventos de analytics");

console.log("\n" + passou + " passaram, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
