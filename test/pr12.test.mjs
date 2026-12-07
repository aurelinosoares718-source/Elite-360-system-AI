// Testes do PR 12 — conserto do roteador (fallback por req.url).
// Bug encontrado ao vivo em 2026-12-05: TODAS as rotas /api/* devolviam 404
// {"error":"rota desconhecida"} em produção, mas /api/health?rota=health
// funcionava. Causa: segmentosRota() lia a rota SÓ de req.query.rota, que
// o Vercel NÃO popula a partir do caminho em produção. Os testes do PR 11
// passaram porque simulavam req com query.rota — o formato que o Vercel
// nunca entrega. Este teste usa o formato de produção: req SEM query.rota
// e COM req.url. Roda com: node test/pr12.test.mjs
// Sem tocar em rede, conta ou dado real.
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(raiz, "index.html"), "utf8") + "\n" + readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8"); // 5500: fonte do app fora do index
const roteadorFonte = readFileSync(path.join(raiz, "api", "[...rota].ts"), "utf8");

// ---- roteador compilado com esbuild ----
execSync("npx esbuild \"api/[...rota].ts\" --bundle --platform=node --format=esm --outfile=/tmp/pr12-roteador.mjs --log-level=error", { cwd: raiz, stdio: "pipe" });
const roteador = await import("/tmp/pr12-roteador.mjs");
const despachar = roteador.default;

// ---- harness ----
let passou = 0, falhou = 0;
const falhas = [];
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; falhas.push(nome); console.error("FALHOU: " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

// Mock no formato de PRODUÇÃO: sem query.rota, com req.url (como o Vercel entrega).
function mockReq({ method = "GET", url = undefined, corpo = undefined, query = {}, headers = {} }) {
  const texto = corpo === undefined ? "" : JSON.stringify(corpo);
  return {
    method,
    url,
    headers,
    query,
    on(ev, cb) {
      if (ev === "data" && texto) cb(Buffer.from(texto));
      if (ev === "end") cb();
    },
  };
}
function mockRes() {
  const r = {
    _codigo: 0, _corpo: null,
    status(c) { this._codigo = c; return this; },
    json(o) { this._corpo = o; return this; },
    setHeader() {},
    send(b) { this._corpo = b; return this; },
    end() {},
  };
  return r;
}
async function chamar({ method = "GET", url = undefined, corpo = undefined, query = {}, headers = {} }) {
  const req = mockReq({ method, url, corpo, query, headers });
  const res = mockRes();
  await despachar(req, res);
  return { codigo: res._codigo, corpo: res._corpo };
}

// ============ 1. segmentosRota: fallback por req.url (o bug) ============
{
  eq(roteador.segmentosRota({ query: {}, url: "/api/health" }), ["health"], "rota url: /api/health vira [health]");
  eq(roteador.segmentosRota({ query: {}, url: "/api/whatsapp/status" }), ["whatsapp", "status"], "rota url: dois segmentos");
  eq(roteador.segmentosRota({ query: {}, url: "/api/webhooks/whatsapp" }), ["webhooks", "whatsapp"], "rota url: webhook de dois segmentos");
  eq(roteador.segmentosRota({ query: {}, url: "/api/health?x=1&y=2" }), ["health"], "rota url: query string é descartada");
  eq(roteador.segmentosRota({ query: {}, url: "/api/ad-library?rota=health" }), ["ad-library"], "rota url: ?rota= na query NÃO vira segmento");
  eq(roteador.segmentosRota({ query: { rota: ["health"] }, url: "/api/outliers" }), ["health"], "rota: query.rota continua valendo quando existe");
  eq(roteador.segmentosRota({ query: {}, url: "/api/" }), [], "rota url: /api/ sozinho vira lista vazia");
  eq(roteador.segmentosRota({ query: {} }), [], "rota: sem url e sem query.rota vira lista vazia");
  eq(roteador.segmentosRota({ query: { rota: ["whatsapp", "status"] } }), ["whatsapp", "status"], "rota: query.rota em array continua funcionando");
}

// ============ 2. Despacho no formato de produção (sem query.rota) ============
{
  const s = await chamar({ method: "GET", url: "/api/health" });
  eq(s.codigo, 200, "health: GET /api/health (só url) responde 200");
  eq(s.corpo.ok, true, "health: corpo tem ok true");
  for (const chave of ["supabase", "metaToken", "youtube", "metaAds", "googleOAuth", "llm", "transcricao", "fal", "stock", "canva"]) {
    ok(typeof s.corpo[chave] === "boolean", "health: " + chave + " é boolean (nunca valor)");
  }
  ok(!JSON.stringify(s.corpo).includes("sk-"), "health: nenhum valor vaza na resposta");
  const post = await chamar({ method: "POST", url: "/api/health", corpo: {} });
  eq(post.codigo, 405, "health: POST /api/health é recusado (método do handler vale)");

  // O caso exato que o Neto testou ao vivo e falhou com 404: POST
  // /api/ad-library sem sessão tem que devolver 401, nunca 404.
  const ad = await chamar({ method: "POST", url: "/api/ad-library", corpo: { action: "search", q: "agencia", country: "BR" } });
  eq(ad.codigo, 401, "ad-library: POST /api/ad-library sem sessão devolve 401 (não 404)");
  eq(ad.corpo.error, "sessão inválida", "ad-library: erro é de sessão, não de rota");

  // Todas as rotas autenticadas, no formato de produção, despacham para o
  // handler certo (401 de sessão) em vez de 404 de rota desconhecida.
  const autenticados = [
    ["llm", "POST", { action: "complete", sistema: "s", usuario: "u" }],
    ["transcribe", "POST", { action: "transcribe", audioBase64: "AAAA" }],
    ["fal", "POST", { action: "generate", prompt: "teste" }],
    ["stock", "POST", { action: "search", q: "teste" }],
    ["canva-oauth", "POST", { action: "status" }],
    ["outliers", "POST", { action: "search", terms: "teste" }],
    ["google-oauth", "POST", { action: "status" }],
    ["google-reviews", "POST", { action: "list" }],
    ["google-calendar", "POST", { action: "list" }],
    ["ads-account", "POST", { action: "status" }],
    ["finder", "POST", { action: "verify", url: "https://exemplo.com" }],
    ["trial", "POST", {}],
    ["notify", "POST", { action: "test" }],
  ];
  for (const [rota, metodo, corpo] of autenticados) {
    const r = await chamar({ method: metodo, url: "/api/" + rota, corpo });
    eq(r.codigo, 401, "rota: /api/" + rota + " (só url) sem sessão devolve 401 (não 404)");
  }
  const sub = await chamar({ method: "GET", url: "/api/subscription" });
  eq(sub.codigo, 401, "rota: /api/subscription (só url) sem sessão devolve 401");

  // Multi-segmento por url: /api/whatsapp/status despacha para o painel
  // (que exige sessão: 401 prova que chegou ao handler, não ao 404).
  const wa = await chamar({ method: "GET", url: "/api/whatsapp/status" });
  eq(wa.codigo, 401, "rota: /api/whatsapp/status (só url) sem sessão devolve 401");

  // Rota desconhecida continua 404 — o conserto não abriu a porta errada.
  const ruim = await chamar({ method: "GET", url: "/api/rota-que-nao-existe" });
  eq(ruim.codigo, 404, "rota: /api/rota-que-nao-existe continua 404");
  eq(ruim.corpo.error, "rota desconhecida", "rota: erro continua sendo rota desconhecida");
  const vazio = await chamar({ method: "GET", url: "/api/" });
  eq(vazio.codigo, 404, "rota: /api/ vazio continua 404");

  // Compatibilidade: o formato antigo (query.rota populada, sem url)
  // continua funcionando.
  const antigo = await chamar({ method: "GET", query: { rota: ["health"] } });
  eq(antigo.codigo, 200, "rota: formato antigo (query.rota) continua 200");
}

// ============ 3. Guardrails: versão mantida, sem Novidades, sem termos proibidos ============
{
  ok(html.includes("2026.12.06.3500"), "versão: index.html em 2026.12.06.3500");
  const proibido = "Viver de " + "IA";
  const cifrao = "R" + "$";
  ok(!roteadorFonte.includes(proibido), "guardrail: roteador não menciona Viver de IA");
  ok(!roteadorFonte.includes(cifrao), "guardrail: roteador não tem valor em reais");
  ok(roteadorFonte.includes("req.url") || roteadorFonte.includes("(req as any).url"), "correção: segmentosRota lê req.url");
}

// ============ resumo ============
console.log("PR12: " + passou + " passaram, " + falhou + " falharam.");
if (falhou) { console.error("Falhas: " + falhas.join(" | ")); process.exit(1); }
