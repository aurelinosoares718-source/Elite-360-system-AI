// PR79 boot: caminho de atualizacao sem travar a abertura
// (evidencia iPhone 2026-12-08 13:45-13:47: atualizar -> vigia de
// abertura em loop, botao de recuperacao nao recuperava).
// Simula o vigia do index.html e o service worker com relogio e
// rede controlados: download lento nao vira travamento, erro de
// verdade recupera, precache parcial nao apaga o cache antigo e
// navegacao lenta cai para a copia guardada.
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";

const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const swFonte = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");

// ---------- Vigia de abertura ----------
function extrairVigia() {
  const ini = index.indexOf("// Vigia de abertura (7800)");
  assert.ok(ini > 0, "vigia 7800 presente no shell");
  const abre = index.indexOf("<script>", ini - 200);
  const fecha = index.indexOf("</script>", ini);
  return index.slice(index.indexOf(">", abre) + 1, fecha);
}
function simularVigia() {
  let agoraMs = 0;
  const timers = [];
  const acoes = { reloads: [], unregisters: 0, cachesApagados: 0 };
  const sessao = new Map();
  const elementos = {
    "elite-boot-msg": { textContent: "Carregando seu painel..." },
    "elite-boot-acao": { firstChild: null, appendChild(b) { this.firstChild = b; } },
  };
  const listeners = {};
  const ctx = {
    console,
    Date: { now: () => agoraMs },
    setTimeout: (fn, ms) => { const t = { fn, em: agoraMs + ms, vivo: true }; timers.push(t); return t; },
    clearTimeout: (t) => { if (t) t.vivo = false; },
    sessionStorage: { getItem: (k) => sessao.has(k) ? sessao.get(k) : null, setItem: (k, v) => sessao.set(k, String(v)), removeItem: (k) => sessao.delete(k) },
    location: { pathname: "/", replace: (u) => acoes.reloads.push(u), href: "" },
    document: { getElementById: (id) => elementos[id] || null, createElement: () => ({ style: {}, onclick: null, textContent: "", id: "" }) },
    navigator: { serviceWorker: { getRegistrations: async () => { acoes.unregisters++; return [{ unregister: async () => true }]; } } },
    caches: { keys: async () => ["elite360-app-7100"], delete: async () => { acoes.cachesApagados++; return true; } },
    Promise, String, Object, Array,
  };
  ctx.window = ctx;
  ctx.addEventListener = (nome, fn) => { listeners[nome] = fn; };
  vm.createContext(ctx);
  vm.runInContext(extrairVigia(), ctx);
  const avancar = (ms) => {
    const alvo = agoraMs + ms;
    for (;;) {
      const proximos = timers.filter(t => t.vivo && t.em <= alvo).sort((a, b) => a.em - b.em);
      if (!proximos.length) break;
      const t = proximos[0]; t.vivo = false; agoraMs = t.em; t.fn();
    }
    agoraMs = alvo;
  };
  return { ctx, acoes, elementos, avancar, sessao, listeners };
}

// 1) Download lento pos-atualizacao: 20s sem scripts nao recarrega
//    nem mostra recuperacao; so avisa que esta baixando.
{
  const s = simularVigia();
  s.avancar(20000);
  assert.equal(s.acoes.reloads.length, 0, "download lento nao pode recarregar");
  assert.equal(s.elementos["elite-boot-acao"].firstChild, null, "download lento nao mostra recuperacao");
  assert.ok(/Baixando a versão nova/.test(s.elementos["elite-boot-msg"].textContent), "tela avisa que esta baixando");
  s.ctx.__eliteScriptsOk(); s.ctx.__eliteMontou();
  s.avancar(60000);
  assert.equal(s.acoes.reloads.length, 0, "montagem tardia encerra o vigia sem recarregar");
  console.log("1) vigia: download lento espera e monta: ok");
}
// 2) Scripts chegaram mas nao montou em 12s: recarrega mantendo o
//    cache; persistindo, mostra recuperacao e o botao limpa de verdade.
{
  const s = simularVigia();
  s.ctx.__eliteScriptsOk();
  s.avancar(16000);
  assert.equal(s.acoes.reloads.length, 1, "sem montagem apos scripts: recarrega uma vez");
  assert.equal(s.acoes.cachesApagados, 0, "primeira recuperacao mantem o cache");
  // Segunda abertura (mesma sessao): sessao marca elite-recuperou=1.
  const s2 = simularVigia();
  s2.sessao.set("elite-recuperou", "1");
  s2.ctx.__eliteScriptsOk();
  s2.avancar(16000);
  assert.ok(s2.elementos["elite-boot-acao"].firstChild, "persistindo, mostra o botao de recuperacao");
  s2.elementos["elite-boot-acao"].firstChild.onclick();
  await new Promise(r => setTimeout(r, 30));
  assert.ok(s2.acoes.cachesApagados >= 1, "segundo passo limpa os caches");
  assert.ok(s2.acoes.reloads.length >= 1, "segundo passo recarrega");
  console.log("2) vigia: erro de montagem recupera em dois passos: ok");
}
// 3) Erro de script antes de montar: recupera rapido, sem esperar 30s.
{
  const s = simularVigia();
  s.avancar(5000);
  s.listeners.error({ message: "Script error" });
  s.avancar(3000);
  assert.equal(s.acoes.reloads.length, 1, "erro de abertura recarrega sem esperar o prazo longo");
  assert.ok(s.sessao.get("elite-boot-erro"), "erro fica registrado para diagnostico");
  console.log("3) vigia: erro de script recupera rapido: ok");
}

// ---------- Service worker ----------
function simularSW({ falhas = new Set(), redeLenta = false, cacheInicial = {} } = {}) {
  const ouvintes = {};
  const lojas = new Map(Object.entries(cacheInicial).map(([nome, entradas]) => [nome, new Map(Object.entries(entradas))]));
  const abrirLoja = (nome) => { if (!lojas.has(nome)) lojas.set(nome, new Map()); return lojas.get(nome); };
  const caches = {
    open: async (nome) => {
      const loja = abrirLoja(nome);
      return {
        add: async (url) => { if (falhas.has(url)) throw new Error("404"); loja.set(url, { ok: true, url }); },
        match: async (u) => loja.get(typeof u === "string" ? u : u.url.replace("https://elite-ai-comercial.vercel.app", "")) || loja.get(typeof u === "string" ? u : u.url),
        put: async (req, res) => { loja.set(typeof req === "string" ? req : req.url.replace("https://elite-ai-comercial.vercel.app", ""), res); },
      };
    },
    keys: async () => [...lojas.keys()],
    delete: async (nome) => lojas.delete(nome),
    match: async (req) => {
      const alvo = typeof req === "string" ? req : req.url.replace("https://elite-ai-comercial.vercel.app", "");
      for (const loja of lojas.values()) { const r = loja.get(alvo) || loja.get(req.url || ""); if (r) return r; }
      return undefined;
    },
  };
  const fetchStub = async (req) => {
    const url = typeof req === "string" ? req : req.url;
    if (redeLenta) await new Promise(r => setTimeout(r, 6000));
    if (falhas.has(url.replace("https://elite-ai-comercial.vercel.app", ""))) return { ok: false, status: 404, clone() { return this; } };
    return { ok: true, status: 200, url, clone() { return this; } };
  };
  const self = {
    addEventListener: (nome, fn) => { ouvintes[nome] = fn; },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => [] },
    registration: { showNotification: async () => {} },
  };
  const ctx = { self, caches, fetch: fetchStub, URL, console, Promise, setTimeout, clearTimeout, Map, Set, Object, Array, String, RegExp };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(swFonte, ctx);
  const disparar = async (nome, evento) => { let p; evento.waitUntil = (x) => { p = x; }; evento.respondWith = (x) => { p = x; }; ouvintes[nome](evento); return p; };
  return { disparar, lojas };
}

// 4) Precache parcial: um arquivo 404 nao derruba os outros.
{
  const s = simularSW({ falhas: new Set(["/icon.svg"]) });
  await s.disparar("install", {});
  const loja = s.lojas.get("elite360-app-7800");
  assert.ok(loja && loja.has("/elite-app-7800.js") && loja.has("/elite-react-7800.js"), "precache guarda os principais mesmo com um 404");
  console.log("4) SW: precache parcial nao derruba o pacote: ok");
}
// 5) Ativacao com pacote incompleto mantem o cache antigo; completo apaga.
{
  const antigo = { "elite360-app-7100": { "/elite-app-7100.js": { ok: true } } };
  const s = simularSW({ falhas: new Set(["/elite-app-7800.js"]), cacheInicial: antigo });
  await s.disparar("install", {});
  await s.disparar("activate", {});
  assert.ok(s.lojas.has("elite360-app-7100"), "pacote incompleto: cache antigo fica como reserva");
  const s2 = simularSW({ cacheInicial: antigo });
  await s2.disparar("install", {});
  await s2.disparar("activate", {});
  assert.ok(!s2.lojas.has("elite360-app-7100"), "pacote completo: cache antigo sai");
  console.log("5) SW: ativacao so apaga o antigo com pacote completo: ok");
}
// 6) Navegacao em rede lenta: cai para a copia guardada sem travar.
{
  const s = simularSW({ redeLenta: true, cacheInicial: { "elite360-app-7800": { "/": { ok: true, shell: true } } } });
  const t0 = Date.now();
  const r = await s.disparar("fetch", { request: { url: "https://elite-ai-comercial.vercel.app/", method: "GET", mode: "navigate" } });
  assert.ok(r && r.shell, "navegacao lenta serve a copia guardada");
  assert.ok(Date.now() - t0 < 5500, "navegacao nao espera a rede lenta inteira");
  console.log("6) SW: navegacao lenta usa a copia guardada: ok");
}
// 7) Arquivo versionado da versao anterior continua servindo na troca.
{
  const s = simularSW({ cacheInicial: { "elite360-app-7100": { "/elite-app-7100.js": { ok: true, velho: true } } } });
  const r = await s.disparar("fetch", { request: { url: "https://elite-ai-comercial.vercel.app/elite-app-7100.js", method: "GET", mode: "no-cors" } });
  assert.ok(r && r.velho, "arquivo da versao anterior serve do cache durante a troca");
  console.log("7) SW: arquivo anterior serve durante a troca: ok");
}
// 8) Versao 7800, pacote compativel e novidade 86 sem jargao.
{
  const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
  assert.ok(index.includes('content="2026.12.08.7800"'), "versao 7800 no shell");
  assert.ok(swFonte.includes('const CACHE_ATUAL = "elite360-app-7800"'), "cache do SW na versao 7800");
  assert.ok(index.includes("__eliteScriptsOk") && index.includes("__elitePasso"), "shell marca o progresso da abertura");
  const build = fs.readFileSync(new URL("../scripts/compilar-app.mjs", import.meta.url), "utf8");
  assert.ok(build.includes("preset-env") && build.includes('safari: "12"'), "pacote compilado compativel com Safari antigo");
  const bundle = fs.readFileSync(new URL("../elite-app-7800.js", import.meta.url), "utf8");
  assert.ok(bundle.includes("Atualizar ficou seguro"), "pacote 7800 com a novidade 86");
  assert.ok(!/\?\.[A-Za-z_$(\[]/.test(bundle.replace(/"[^"]*"/g, '""')), "pacote sem encadeamento opcional (Safari antigo le)");
  const ini = fonte.indexOf("const NOVIDADES = [");
  const fim = fonte.indexOf("];", ini);
  const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
  const nov86 = NOVIDADES.find((n) => n.id === 86);
  assert.ok(nov86 && nov86.v === "2026.12.08.7200", "novidade 86 na versao 7200");
  assert.ok(nov86 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend|service worker/i.test(nov86.x), "novidade 86 sem jargao");
  console.log("8) versao 7800 e novidade 86: ok");
}
console.log("PR79 boot: 8/8 ok");
