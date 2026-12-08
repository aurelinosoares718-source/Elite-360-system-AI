// Testes do PR 11 — consolidação das funções serverless para o limite do
// plano Hobby do Vercel (no máximo 12 funções por deployment).
// Roda com: node test/pr11.test.mjs
// Compila o roteador api/[...rota].ts com esbuild e testa o despacho com
// req/res simulados, sem tocar em rede, conta ou dado real.
import { readFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(raiz, "index.html"), "utf8") + "\n" + readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8"); // 5500: fonte do app fora do index

// ---- roteador compilado com esbuild ----
function compilar(entrada, saida) {
  execSync("npx esbuild \"" + entrada + "\" --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("api/[...rota].ts", "/tmp/pr11-roteador.mjs");
const roteador = await import("/tmp/pr11-roteador.mjs");
const despachar = roteador.default;

// ---- harness ----
let passou = 0, falhou = 0;
const falhas = [];
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; falhas.push(nome); console.error("FALHOU: " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }
const CIFRAO = "R" + "$";

// ---- mocks de req/res (o roteador lê o corpo pelo stream, bodyParser off) ----
function mockReq({ method = "GET", rota = [], corpo = undefined, query = {}, headers = {} }) {
  const texto = corpo === undefined ? "" : JSON.stringify(corpo);
  return {
    method,
    headers,
    query: { rota, ...query },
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
async function chamar({ method = "GET", rota = [], corpo = undefined, query = {}, headers = {} }) {
  const req = mockReq({ method, rota, corpo, query, headers });
  const res = mockRes();
  await despachar(req, res);
  return { codigo: res._codigo, corpo: res._corpo };
}

// ============ 1. Contagem de funções: 12 ou menos, com margem ============
{
  const funcoes = readdirSync(path.join(raiz, "api")).filter((f) => f.endsWith(".ts"));
  // 7700: voz-fala.ts é função dedicada de propósito (o motor de voz
  // pesa e não pode entrar no pacote do roteador).
  eq(funcoes, ["[...rota].ts", "instagram.ts", "voz-fala.ts"], "funções: roteador, webhook do Instagram e voz do sistema em api/");
  ok(funcoes.length <= 10, "funções: " + funcoes.length + " arquivos .ts em api/ (limite 12, meta 10)");
  const handlers = readdirSync(path.join(raiz, "lib", "server", "handlers")).filter((f) => f.endsWith(".ts"));
  eq(handlers.length, 42, "handlers: 37 módulos em lib/server/handlers/ (parte 4 soma push, leads, meta-leads, icone, hub de agendas, leads Meta e analítica; Site Pro soma sitepro; Estúdio soma voz-estudio e midia-projetos)");
}

// ============ 2. Tabela de rotas: todas as URLs do front existem ============
{
  const esperadas = ["health", "llm", "transcribe", "fal", "voz", "tribunal", "stock", "canva-oauth", "outliers", "ad-library", "google-oauth", "google-reviews", "google-calendar", "ads-account", "finder", "subscription", "trial", "notify", "cakto-webhook"];
  for (const rota of esperadas) ok(typeof roteador.ROTAS[rota] === "function", "rotas: /api/" + rota + " existe no roteador");
  eq(Object.keys(roteador.ROTAS).length, 40, "rotas: 35 rotas de um só segmento (parte 4 soma push, leads, meta-leads, icone, hub de agendas, leads Meta e analítica; Site Pro soma sitepro; Estúdio soma voz-estudio e midia-projetos)");
  // Cada /api/<nome> chamado pelo front tem rota (ou é o webhook do Instagram, arquivo próprio).
  const chamadas = [...new Set([...html.matchAll(/\/api\/([a-z-]+)/g)].map((m) => m[1]))].sort();
  for (const nome of chamadas) ok(roteador.ROTAS[nome] || nome === "instagram" || nome === "webhooks" || nome === "voz-fala", "front: /api/" + nome + " tem destino no roteador");
}

// ============ 3. segmentosRota: array e string ============
{
  eq(roteador.segmentosRota({ query: { rota: ["health"] } }), ["health"], "rota: um segmento em array");
  eq(roteador.segmentosRota({ query: { rota: ["whatsapp", "status"] } }), ["whatsapp", "status"], "rota: dois segmentos em array");
  eq(roteador.segmentosRota({ query: { rota: "health" } }), ["health"], "rota: um segmento em string");
  eq(roteador.segmentosRota({ query: {} }), [], "rota: sem segmento, lista vazia");
}

// ============ 4. Despacho: saúde responde, resto exige sessão ============
{
  const s = await chamar({ method: "GET", rota: ["health"] });
  eq(s.codigo, 200, "health: GET responde 200 pelo roteador");
  eq(s.corpo.llm, false, "health: sem OPENAI_API_KEY, llm false (só booleans, sem valores)");
  ok(!JSON.stringify(s.corpo).includes("sk-"), "health: nenhum valor vaza na resposta do roteador");
  const post = await chamar({ method: "POST", rota: ["health"], corpo: {} });
  eq(post.codigo, 405, "health: POST é recusado (método do handler vale)");
  // Sem sessão no servidor (sem SUPABASE_URL no ambiente), cada endpoint
  // autenticado devolve 401 — e não 404: prova que a rota despachou para
  // o handler certo.
  const autenticados = [
    ["llm", "POST", { action: "complete", sistema: "s", usuario: "u" }],
    ["transcribe", "POST", { action: "transcribe", audioBase64: "AAAA" }],
    ["fal", "POST", { action: "generate", prompt: "teste" }],
    ["stock", "POST", { action: "search", q: "teste" }],
    ["canva-oauth", "POST", { action: "status" }],
    ["outliers", "POST", { action: "search", terms: "teste" }],
    ["ad-library", "POST", { action: "search", q: "teste" }],
    ["google-oauth", "POST", { action: "status" }],
    ["google-reviews", "POST", { action: "list" }],
    ["google-calendar", "POST", { action: "list" }],
    ["ads-account", "POST", { action: "status" }],
    ["finder", "POST", { action: "verify", url: "https://exemplo.com" }],
    ["trial", "POST", {}],
    ["notify", "POST", { action: "test" }],
  ];
  for (const [rota, metodo, corpo] of autenticados) {
    const r = await chamar({ method: metodo, rota: [rota], corpo });
    eq(r.codigo, 401, "rota: /api/" + rota + " sem sessão devolve 401 (não 404)");
  }
  const sub = await chamar({ method: "GET", rota: ["subscription"] });
  eq(sub.codigo, 401, "rota: /api/subscription sem sessão devolve 401");
  const cakto = await chamar({ method: "POST", rota: ["cakto-webhook"], corpo: { email: "teste@exemplo.com", event: "paid" } });
  eq(cakto.codigo, 401, "rota: /api/cakto-webhook sem segredo devolve 401");
}

// ============ 5. Corpo JSON passa pelo roteador (bodyParser off) ============
{
  // Com corpo JSON válido, o handler recebe o corpo parseado: o LLM sem
  // sessão devolve 401 (se o corpo não chegasse, seria 400 de ação inválida).
  const r = await chamar({ method: "POST", rota: ["llm"], corpo: { action: "complete", sistema: "s", usuario: "u" } });
  eq(r.codigo, 401, "corpo: JSON válido chega ao handler pelo roteador");
  // Corpo inválido: o roteador recusa antes de despachar.
  const req = mockReq({ method: "POST", rota: ["llm"] });
  req.on = (ev, cb) => { if (ev === "data") cb(Buffer.from("{json quebrado")); if (ev === "end") cb(); };
  const res = mockRes();
  await despachar(req, res);
  eq(res._codigo, 400, "corpo: JSON quebrado devolve 400");
}

// ============ 6. Webhooks e painel do WhatsApp ============
{
  const w = await chamar({ method: "POST", rota: ["whatsapp"], corpo: {}, query: {} });
  eq(w.codigo, 401, "whatsapp: /api/whatsapp sem u/t devolve 401 (receptor)");
  const w2 = await chamar({ method: "POST", rota: ["webhooks", "whatsapp"], corpo: {}, query: {} });
  eq(w2.codigo, 401, "whatsapp: /api/webhooks/whatsapp sem u/t devolve 401 (URL gerada pelo sistema agora funciona)");
  const p = await chamar({ method: "GET", rota: ["whatsapp", "status"] });
  eq(p.codigo, 401, "whatsapp: /api/whatsapp/status sem sessão devolve 401 (painel)");
  const p2 = await chamar({ method: "GET", rota: ["whatsapp", "events"], query: { since: "0" } });
  eq(p2.codigo, 401, "whatsapp: /api/whatsapp/events sem sessão devolve 401 (painel)");
  const ig = await chamar({ method: "POST", rota: ["webhooks", "instagram"], corpo: { entry: [] } });
  eq(ig.codigo, 401, "instagram: /api/webhooks/instagram sem assinatura devolve 401 (corpo bruto intacto)");
  const nada = await chamar({ method: "GET", rota: ["inexistente"] });
  eq(nada.codigo, 404, "rota: caminho desconhecido devolve 404");
  const vazia = await chamar({ method: "GET", rota: [] });
  eq(vazia.codigo, 404, "rota: /api/ sem segmento devolve 404");
}

// ============ 7. Regras absolutas no que é novo ============
{
  const arquivos = ["api/[...rota].ts", "api/instagram.ts",
    ...readdirSync(path.join(raiz, "lib", "server", "handlers")).map((f) => "lib/server/handlers/" + f)];
  for (const arq of arquivos) {
    const txt = readFileSync(path.join(raiz, arq), "utf8");
    ok(!txt.includes("Viver de IA"), "regras: zero Viver de IA em " + arq);
    ok(!txt.includes(CIFRAO), "regras: zero preço em " + arq);
  }
  const readme = readFileSync(path.join(raiz, "api", "README.md"), "utf8");
  ok(readme.includes("[...rota].ts") && readme.includes("lib/server/handlers"), "regras: README documenta o roteador e os handlers");
  ok(readme.includes("12 funções") || readme.includes("12 fun"), "regras: README explica o limite do plano Hobby");
  ok(html.includes("2026.12.06.3500"), "render: versão 2026.12.06.3500");
}

console.log("\nPR 11: " + passou + " passaram, " + falhou + " falharam.");
if (falhou) { console.error("Falhas: " + falhas.join(" | ")); process.exit(1); }
