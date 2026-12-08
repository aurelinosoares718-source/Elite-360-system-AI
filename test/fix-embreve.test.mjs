// Conferência Em breve (2026-12-06): verificação do webhook Meta sem banco,
// URL de webhook de um segmento e falha fechada no roteador.
import { readFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const metaLeads = readFileSync("lib/server/handlers/meta-leads.ts", "utf8");
const auth = readFileSync("lib/server/auth.ts", "utf8");
const rota = readFileSync("api/[...rota].ts", "utf8");
let n = 0, falhas = 0;
const ok = (c, m) => { n++; if (!c) { falhas++; console.log("FALHA:", m); } };
ok(html.includes('content="2026.12.08.8000"'), "versão 2026.12.06.4100");
ok(html.includes("{ id: 37,"), "Novidades id 37");
const getIdx = metaLeads.indexOf('hub.mode');
const storeIdx = metaLeads.indexOf("const st = getStore();");
ok(getIdx > 0 && storeIdx > getIdx, "meta-leads: verificação GET antes de getStore()");
ok(auth.includes("`${base}/api/${canal}?u="), "urlWebhook de um segmento");
ok(!auth.includes("/api/webhooks/${canal}"), "urlWebhook sem /webhooks/");
ok(rota.includes("status(503)"), "roteador falha fechada com 503");
console.log(`fix-embreve: ${n - falhas}/${n} asserções`);
process.exit(falhas ? 1 : 0);
