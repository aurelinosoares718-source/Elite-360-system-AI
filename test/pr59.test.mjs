// PR59 (5300): tela branca no celular ao abrir o sistema.
// Causa raiz: os 4 scripts de CDN (Tailwind, React, ReactDOM,
// Babel) ficavam no <head> bloqueando a primeira pintura; o #root
// nascia vazio, sem tela de abertura e sem recuperacao fora do
// React. No iPhone, CDN lenta ou erro antes da montagem virava
// tela branca eterna. Correcao: tela de abertura estatica dentro
// do #root, CDN depois dela, vigia de abertura que recarrega
// furando o cache uma vez e depois mostra recuperacao visivel
// (limpa service worker e caches), cache do SW versionado pela
// versao do app, registro sem cache HTTP e HTML/SW sempre
// revalidados no servidor.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const sw = readFileSync("sw.js", "utf8");
const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.8400"') && html.includes('{ id: 68, v: "2026.12.06.5300"'), "versao atual e novidade 68 preservada");
const iRoot = html.indexOf('<div id="root">');
const iBoot = html.indexOf('id="elite-boot"');
// 5500: sem CDN nem transpilacao no aparelho; pacote local versionado.
const iApp = html.indexOf('<script src="/elite-app-8400.js"');
ok(iRoot > 0 && iBoot > iRoot && iBoot < iApp, "tela de abertura estatica dentro do #root, antes dos scripts");
ok(!html.includes("cdn.tailwindcss.com") && !html.includes("babel-standalone") && !html.includes('<script type="text/babel">'), "5500: sem CDN de Tailwind/Babel nem script text/babel no aparelho");
ok(html.includes("Carregando seu painel...") && html.includes("background:#050505"), "tela de abertura escura com mensagem, nunca branca");
ok(html.includes("window.__eliteMontou") && html.includes("elite-recuperacao-") && html.includes("Recarregar limpando os arquivos guardados") && html.includes("Abrir mesmo assim"), "vigia de abertura com recuperacao visivel e saida manual");
ok(html.includes("r.unregister()") && html.includes("caches.delete(k)"), "recuperacao limpa service worker e caches");
ok(html.includes('register("/sw.js", { updateViaCache: "none" })') && html.includes("r.update().catch"), "SW registrado sem cache HTTP e com update imediato");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8400"') && sw.includes("c !== CACHE_ATUAL"), "cache do SW versionado pela versao, antigos apagados na ativacao");
const fontes = (vercel.headers || []).map((h) => h.source);
ok(fontes.includes("/") && fontes.includes("/index.html") && fontes.includes("/sw.js"), "HTML e SW sempre revalidados (sem versao velha no celular)");
ok(html.includes("if (window.__eliteMontou) window.__eliteMontou();"), "Root avisa o vigia ao montar");
const authTs = readFileSync("lib/server/auth.ts", "utf8");
const handlerTs = readFileSync("lib/server/handlers/leads-externo.ts", "utf8");
ok(authTs.includes("export function usuarioDaSessaoLocal") && authTs.includes('"x-elite-sessao-local"'), "servidor aceita a sessao local assinada no cabecalho dedicado");
ok(handlerTs.includes("usuarioDaSessaoLocal(req)") && handlerTs.includes('startsWith("anon:")'), "config dos leads externos cai para a sessao local sem e-mail na nuvem");
ok(html.includes('cabecalhos["x-elite-sessao-local"]') && html.includes("Sessão local assinada antes da anônima (5300)"), "cliente leva a sessao local e a prefere a anonima");

// ---------- Vigia de abertura (comportamento) ----------
const ini = html.indexOf("// Vigia de abertura");
const fim = html.indexOf("</script>", ini);
const vigia = html.slice(html.lastIndexOf("<script>", ini) + "<script>".length, fim);
const __realNowGlobal = Date.now;
function rodarVigia(etapaGuarda) {
  const timers = [];
  const estado = { replace: null, botao: null, botoes: [], msg: "" };
  const elementos = {
    "elite-boot-msg": { set textContent(v) { estado.msg = v; }, get textContent() { return estado.msg; } },
    "elite-boot-acao": { firstChild: null, appendChild(b) { if (!this.firstChild) this.firstChild = b; estado.botao = b; estado.botoes.push(b); } },
  };
  const window = { addEventListener: () => {}, caches: { keys: async () => [], delete: async () => true } };
  const document = { getElementById: (id) => elementos[id] || null, createElement: () => ({ style: {}, onclick: null }) };
  const navigator = {};
  const location = { pathname: "/", search: "", replace: (u) => { estado.replace = u; } };
  const sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const localStore = new Map();
  if (etapaGuarda) localStore.set("elite-recuperacao-8400", JSON.stringify({ etapa: etapaGuarda, em: Date.now() }));
  const localStorage = { getItem: (k) => localStore.has(k) ? localStore.get(k) : null, setItem: (k, v) => localStore.set(k, String(v)), removeItem: (k) => localStore.delete(k) };
  const setTimeoutFalso = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  const clearTimeoutFalso = () => {};
  const realNow = __realNowGlobal;
  let relogio = realNow();
  Date.now = () => relogio;
  new Function("window", "document", "navigator", "location", "sessionStorage", "localStorage", "setTimeout", "clearTimeout", vigia)(
    window, document, navigator, location, sessionStorage, localStorage, setTimeoutFalso, clearTimeoutFalso);
  const avancar = (ms) => { relogio += ms; timers[timers.length - 1].fn(); };
  return { timers, estado, window, avancar, restaurar: () => { Date.now = realNow; } };
}
try {
  const a = rodarVigia(0);
  ok(a.timers.length >= 1 && a.timers[0].ms === 3000, "vigia verifica o progresso de 3 em 3 segundos");
  a.avancar(10000);
  ok(!a.estado.replace && a.estado.msg.includes("Baixando a versão nova"), "rede lenta baixando: avisa e espera, sem recuperar a toa");
  a.window.__eliteScriptsOk();
  a.avancar(20000);
  ok(!a.estado.replace, "aparelho lento: 20s apos os arquivos ainda espera, sem recarregar");
  a.window.__elitePasso();
  a.avancar(20000);
  ok(!a.estado.replace, "passo de montagem renova a espera do vigia");
  a.avancar(10000);
  ok(a.estado.replace && a.estado.replace.startsWith("/?recuperar=1"), "sem nenhum passo por 25s: passo 1 recarrega uma vez");
  const b = rodarVigia(2);
  b.window.__eliteScriptsOk();
  b.avancar(30000);
  ok(!b.estado.replace && b.estado.botoes.length === 2 && b.estado.botoes[0].textContent === "Recarregar limpando os arquivos guardados" && b.estado.botoes[1].textContent === "Abrir mesmo assim", "persistindo: mostra recuperacao com saida manual, sem loop");
  const c = rodarVigia(0);
  c.window.__eliteMontou();
  c.avancar(60000);
  ok(!c.estado.replace && !c.estado.botao, "montou a tempo: vigia nao interfere");
  c.restaurar();
} catch (e) { Date.now = __realNowGlobal; ok(false, "vigia de abertura (" + (e && e.message) + ")"); }

// ---------- Render ----------
writeFileSync("/tmp/pr59-front.jsx", readFileSync("app-fonte.jsx", "utf8")); // 5500: fonte JSX fora do index
execSync("npx esbuild /tmp/pr59-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr59-front.js --log-level=error", { stdio: "pipe" });
const compilado = readFileSync("/tmp/pr59-front.js", "utf8");
const pr32 = readFileSync("test/pr32.test.mjs", "utf8");
const stub = pr32.slice(pr32.indexOf("const stub = `") + "const stub = `".length, pr32.indexOf("`;", pr32.indexOf("const stub = `")));
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
const teste = `
function renderizar(no, prof) {
  prof = prof || 0; if (prof > 80) return "";
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x, prof + 1)).join(" ");
  if (typeof no === "object" && no.tipo) {
    if (typeof no.tipo === "string" && /^[A-Z]/.test(no.tipo) && no.tipo !== "Fragment" && no.tipo !== "Provider" && no.tipo !== "Consumer") {
      const fn = eval(no.tipo);
      if (typeof fn === "function") {
        if (fn.prototype && typeof fn.prototype.render === "function") { const inst = new fn(no.props || {}); inst.props = { ...(no.props || {}), children: no.filhos }; return renderizar(inst.render(), prof + 1); }
        return renderizar(fn(no.props || {}), prof + 1);
      }
    }
    return renderizar(no.filhos, prof + 1);
  }
  return "";
}
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
try {
  const raiz = renderizar(Root({}));
  ok(raiz.length > 50, "Root monta e desenha a entrada (sem tela vazia): " + raiz.length + " chars: " + raiz.slice(0, 120));
  const nov = NOVIDADES.find((n) => n.id === 73);
  ok(nov.id === 73 && nov.v === "2026.12.08.5800", "novidade 73 preservada na versao 5800");
} catch (e) { ok(false, "Root monta (" + (e && e.message) + ")"); }
console.log(falhas === 0 ? "PR59 RENDER: tudo verde" : "PR59 RENDER: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
`;
writeFileSync("/tmp/pr59-run.mjs", stub + corpo + teste);
try { execSync("node /tmp/pr59-run.mjs", { stdio: "inherit" }); } catch (e) { falhas++; }
// ---------- Servidor: token do cartao com sessao local ----------
mkdirSync("/tmp/pr59build", { recursive: true });
execSync("npx tsc lib/server/leads-externos.ts lib/server/handlers/leads-externo.ts lib/server/auth.ts --module commonjs --target es2022 --outDir /tmp/pr59build --skipLibCheck --esModuleInterop", { stdio: "pipe" });
process.env.WEBHOOK_SECRET = "segredo-de-teste-pr59-0123456789";
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY; delete process.env.SUPABASE_KEY;
delete process.env.DEV_AUTH_OWNER; delete process.env.DEV_AUTH_EMAIL;
process.env.ELITE_DEV_STORE = "/tmp/pr59-store.json";
writeFileSync("/tmp/pr59-store.json", JSON.stringify({ seq: 0, events: [], inst: {}, set: {}, ig: {}, alerts: {}, subs: {}, gtokens: {}, matokens: {}, cmtokens: {} }));
const auth = await import("/tmp/pr59build/auth.js");
const hmod = await import("/tmp/pr59build/handlers/leads-externo.js");
const handler = (hmod.default && hmod.default.default) || hmod.default;
function mockRes() { return { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; } }; }
function mockReq(body, headers = {}, query = {}) { return { method: "POST", body, headers, query }; }
const emailConta = "dono.teste@example.com";
const emitida = auth.emitirTokenLocalServidor(emailConta, "disp-teste");
ok(!!emitida && emitida.token.startsWith("elite-local."), "sessao local emitida para a conta");
// Bearer com a sessao local: token entregue para a propria conta.
let res = mockRes();
await handler(mockReq({ action: "config" }, { authorization: "Bearer " + emitida.token, host: "elite-ai-comercial.vercel.app" }), res);
ok(res.statusCode === 200 && res.corpo.email === emailConta && res.corpo.canais.every((c) => c.token && c.token.length === 40), "sessao local recebe o token dos dois canais");
// Cabecalho dedicado (Bearer invalido): token entregue.
res = mockRes();
await handler(mockReq({ action: "config" }, { authorization: "Bearer jwt-invalido", "x-elite-sessao-local": emitida.token, host: "elite-ai-comercial.vercel.app" }), res);
ok(res.statusCode === 200 && res.corpo.canais[0].token.length === 40, "cabecalho dedicado entrega o token mesmo com Bearer invalido");
// Sem sessao nenhuma: nada e entregue.
res = mockRes();
await handler(mockReq({ action: "config" }, { host: "elite-ai-comercial.vercel.app" }), res);
ok(res.statusCode === 401 && !res.corpo.canais, "sem sessao: nenhum token entregue");
// Sessao local de outra conta: token e daquela conta, nunca da pedida no corpo.
const outra = auth.emitirTokenLocalServidor("outra@example.com", "disp-teste");
res = mockRes();
await handler(mockReq({ action: "config", email: emailConta }, { authorization: "Bearer " + outra.token, host: "elite-ai-comercial.vercel.app" }), res);
ok(res.statusCode === 200 && res.corpo.email === "outra@example.com", "token so para a conta do token, nunca para e-mail do corpo");
// Webhook continua exigindo o token no cabecalho.
res = mockRes();
await handler(mockReq({ canal: "bolten", email: emailConta, lead: { nome: "X", telefone: "1", mensagem: "oi" } }, {}), res);
ok(res.statusCode === 401, "webhook sem token continua recusado");

console.log(falhas === 0 ? "PR59: tudo verde" : "PR59: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
