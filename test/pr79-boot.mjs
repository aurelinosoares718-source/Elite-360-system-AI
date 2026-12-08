// PR79 boot: caminho de atualizacao sem travar a abertura
// (evidencia iPhone 2026-12-08 13:45-13:47: atualizar -> vigia de
// abertura em loop, botao de recuperacao nao recuperava).
// 8400 (evidencia iPhone 2026-12-08 18:06, bateria em economia):
// aparelho lento recebia recuperacao no meio de uma abertura
// saudavel e entrava em loop. O sistema avisa cada passo, o vigia
// espera com folga havendo progresso, a recuperacao automatica
// acontece no maximo duas vezes por versao e "Abrir mesmo assim"
// desliga o vigia.
// Simula o vigia do index.html e o service worker com relogio e
// rede controlados.
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";

const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const swFonte = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");

// ---------- Vigia de abertura ----------
function extrairVigia() {
  const ini = index.indexOf("// Vigia de abertura (8400)");
  assert.ok(ini > 0, "vigia 8400 presente no shell");
  const abre = index.indexOf("<script>", ini - 200);
  const fecha = index.indexOf("</script>", ini);
  return index.slice(index.indexOf(">", abre) + 1, fecha);
}
function simularVigia({ busca = "", guarda = null } = {}) {
  let agoraMs = 0;
  const timers = [];
  const acoes = { reloads: [], unregisters: 0, cachesApagados: 0, updates: 0 };
  const sessao = new Map();
  const local = new Map();
  if (guarda) local.set("elite-recuperacao-8400", JSON.stringify(guarda));
  const elementos = {
    "elite-boot-msg": { textContent: "Carregando seu painel..." },
    "elite-boot-acao": { filhos: [], get firstChild() { return this.filhos[0] || null; }, appendChild(b) { this.filhos.push(b); } },
  };
  const listeners = {};
  const ctx = {
    console,
    Date: { now: () => agoraMs },
    setTimeout: (fn, ms) => { const t = { fn, em: agoraMs + ms, vivo: true }; timers.push(t); return t; },
    clearTimeout: (t) => { if (t) t.vivo = false; },
    sessionStorage: { getItem: (k) => sessao.has(k) ? sessao.get(k) : null, setItem: (k, v) => sessao.set(k, String(v)), removeItem: (k) => sessao.delete(k) },
    localStorage: { getItem: (k) => local.has(k) ? local.get(k) : null, setItem: (k, v) => local.set(k, String(v)), removeItem: (k) => local.delete(k) },
    location: { pathname: "/", search: busca, replace: (u) => acoes.reloads.push(u), href: "" },
    document: { getElementById: (id) => elementos[id] || null, createElement: () => ({ style: {}, onclick: null, textContent: "", id: "" }) },
    navigator: { serviceWorker: { getRegistrations: async () => { acoes.unregisters++; return [{ unregister: async () => true, update: async () => { acoes.updates++; }, waiting: { postMessage: () => {} } }]; } } },
    caches: { keys: async () => ["elite360-app-7100"], delete: async () => { acoes.cachesApagados++; return true; } },
    Promise, String, Object, Array, JSON, RegExp,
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
  return { ctx, acoes, elementos, avancar, sessao, local, listeners };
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
// 2) Aparelho lento com passos de montagem: 20s apos os scripts,
//    com o sistema avisando progresso, nao recarrega nem mostra
//    recuperacao; a montagem tardia encerra o vigia.
{
  const s = simularVigia();
  s.ctx.__eliteScriptsOk();
  for (let i = 0; i < 4; i++) { s.avancar(5000); s.ctx.__elitePasso(); }
  assert.equal(s.acoes.reloads.length, 0, "montagem lenta com progresso nao pode recarregar");
  assert.equal(s.elementos["elite-boot-acao"].firstChild, null, "montagem lenta nao mostra recuperacao");
  s.ctx.__eliteMontou();
  s.avancar(60000);
  assert.equal(s.acoes.reloads.length, 0, "montagem tardia encerra o vigia sem recarregar");
  assert.equal(s.local.get("elite-recuperacao-8400"), undefined, "montagem limpa a guarda de recuperacao");
  console.log("2) vigia: aparelho lento com progresso monta sem recarregar: ok");
}
// 3) Scripts chegaram e nenhum passo por 25s: passo 1 atualiza o
//    guardiao de arquivos e recarrega uma vez; persistindo, passo 2
//    limpa os arquivos guardados; persistindo de novo, quem decide
//    e a pessoa, com "Abrir mesmo assim" desligando o vigia.
{
  const s = simularVigia();
  s.ctx.__eliteScriptsOk();
  s.avancar(29000);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(s.acoes.reloads.length, 1, "sem progresso apos scripts: recarrega uma vez");
  assert.ok(s.acoes.updates >= 1, "passo 1 pede a versao nova ao guardiao de arquivos");
  assert.equal(s.acoes.cachesApagados, 0, "passo 1 mantem os arquivos guardados");
  assert.equal(JSON.parse(s.local.get("elite-recuperacao-8400")).etapa, 1, "guarda registra o passo 1");
  const s2 = simularVigia({ guarda: { etapa: 1, em: 0 } });
  s2.ctx.__eliteScriptsOk();
  s2.avancar(29000);
  await new Promise(r => setTimeout(r, 30));
  assert.ok(s2.acoes.cachesApagados >= 1, "passo 2 limpa os arquivos guardados");
  assert.equal(JSON.parse(s2.local.get("elite-recuperacao-8400")).etapa, 2, "guarda registra o passo 2");
  const s3 = simularVigia({ guarda: { etapa: 2, em: 0 } });
  s3.ctx.__eliteScriptsOk();
  s3.avancar(29000);
  assert.equal(s3.acoes.reloads.length, 0, "sem loop: terceira vez nao recarrega sozinho");
  const botoes = s3.elementos["elite-boot-acao"].filhos;
  assert.equal(botoes.length, 2, "mostra recarregar e abrir mesmo assim");
  botoes[1].onclick();
  assert.ok(s3.acoes.reloads[0].includes("sem-vigia=1"), "abrir mesmo assim desliga o vigia");
  console.log("3) vigia: recuperacao em dois passos, sem loop, com saida manual: ok");
}
// 4) Erro isolado com a abertura avancando nao derruba; erro sem
//    nenhum passo por tempo longo escala para o passo 1.
{
  const s = simularVigia();
  s.ctx.__eliteScriptsOk();
  s.avancar(5000);
  s.listeners.error({ message: "Script error" });
  s.ctx.__elitePasso();
  s.avancar(6000);
  assert.equal(s.acoes.reloads.length, 0, "erro isolado com progresso nao recarrega");
  assert.ok(s.sessao.get("elite-boot-erro"), "erro fica registrado para diagnostico");
  s.avancar(30000);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(s.acoes.reloads.length, 1, "erro sem progresso escala");
  console.log("4) vigia: erro isolado espera, erro sem progresso escala: ok");
}
// 5) sem-vigia: nunca recarrega sozinho, so avisa que esta abrindo.
{
  const s = simularVigia({ busca: "?sem-vigia=1" });
  s.ctx.__eliteScriptsOk();
  s.avancar(120000);
  assert.equal(s.acoes.reloads.length, 0, "sem-vigia nunca recarrega sozinho");
  assert.ok(/Abrindo o seu painel/.test(s.elementos["elite-boot-msg"].textContent), "sem-vigia avisa que esta abrindo");
  console.log("5) vigia: sem-vigia abre no tempo do aparelho: ok");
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

// 6) Precache parcial: um arquivo 404 nao derruba os outros.
{
  const s = simularSW({ falhas: new Set(["/icon.svg"]) });
  await s.disparar("install", {});
  const loja = s.lojas.get("elite360-app-8400");
  assert.ok(loja && loja.has("/elite-app-8400.js") && loja.has("/elite-react-8400.js"), "precache guarda os principais mesmo com um 404");
  console.log("6) SW: precache parcial nao derruba o pacote: ok");
}
// 7) Ativacao com pacote incompleto mantem o cache antigo; completo apaga.
{
  const antigo = { "elite360-app-7100": { "/elite-app-7100.js": { ok: true } } };
  const s = simularSW({ falhas: new Set(["/elite-app-8400.js"]), cacheInicial: antigo });
  await s.disparar("install", {});
  await s.disparar("activate", {});
  assert.ok(s.lojas.has("elite360-app-7100"), "pacote incompleto: cache antigo fica como reserva");
  const s2 = simularSW({ cacheInicial: antigo });
  await s2.disparar("install", {});
  await s2.disparar("activate", {});
  assert.ok(!s2.lojas.has("elite360-app-7100"), "pacote completo: cache antigo sai");
  console.log("7) SW: ativacao so apaga o antigo com pacote completo: ok");
}
// 8) Navegacao em rede lenta: cai para a copia guardada sem travar.
{
  const s = simularSW({ redeLenta: true, cacheInicial: { "elite360-app-8400": { "/": { ok: true, shell: true } } } });
  const t0 = Date.now();
  const r = await s.disparar("fetch", { request: { url: "https://elite-ai-comercial.vercel.app/", method: "GET", mode: "navigate" } });
  assert.ok(r && r.shell, "navegacao lenta serve a copia guardada");
  assert.ok(Date.now() - t0 < 5500, "navegacao nao espera a rede lenta inteira");
  console.log("8) SW: navegacao lenta usa a copia guardada: ok");
}
// 9) Arquivo versionado da versao anterior continua servindo na troca.
{
  const s = simularSW({ cacheInicial: { "elite360-app-7100": { "/elite-app-7100.js": { ok: true, velho: true } } } });
  const r = await s.disparar("fetch", { request: { url: "https://elite-ai-comercial.vercel.app/elite-app-7100.js", method: "GET", mode: "no-cors" } });
  assert.ok(r && r.velho, "arquivo da versao anterior serve do cache durante a troca");
  console.log("9) SW: arquivo anterior serve durante a troca: ok");
}
// 10) Versao 8400, pacote compativel, sinal de montagem cedo e novidades sem jargao.
{
  const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
  assert.ok(index.includes('content="2026.12.08.8400"'), "versao 8300 no shell");
  assert.ok(swFonte.includes('const CACHE_ATUAL = "elite360-app-8400"'), "cache do SW na versao 8300");
  assert.ok(index.includes("__eliteScriptsOk") && index.includes("__elitePasso"), "shell marca o progresso da abertura");
  const build = fs.readFileSync(new URL("../scripts/compilar-app.mjs", import.meta.url), "utf8");
  assert.ok(build.includes("preset-env") && build.includes('safari: "12"'), "pacote compilado compativel com Safari antigo");
  const bundle = fs.readFileSync(new URL("../elite-app-8400.js", import.meta.url), "utf8");
  assert.ok(bundle.includes("Atualizar ficou seguro"), "pacote com a novidade 86");
  assert.ok(bundle.includes("A abertura ficou paciente e segura"), "pacote 8400 com a novidade 100");
  assert.ok(fonte.includes("useLayoutEffect") && fonte.includes("__eliteMontou"), "sinal de montagem no efeito de layout (cedo)");
  assert.ok(fonte.includes("__elitePasso"), "sistema avisa os passos da abertura");
  assert.ok(!/\?\.[A-Za-z_$(\[]/.test(bundle.replace(/"[^"]*"/g, '""')), "pacote sem encadeamento opcional (Safari antigo le)");
  const ini = fonte.indexOf("const NOVIDADES = [");
  const fim = fonte.indexOf("];", ini);
  const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
  const nov86 = NOVIDADES.find((n) => n.id === 86);
  assert.ok(nov86 && nov86.v === "2026.12.08.7200", "novidade 86 na versao 7200");
  assert.ok(nov86 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend|service worker/i.test(nov86.x), "novidade 86 sem jargao");
  const nov100 = NOVIDADES.find((n) => n.id === 100);
  assert.ok(nov100 && nov100.v === "2026.12.08.8400", "novidade 100 na versao 8400");
  assert.ok(nov100 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend|service worker/i.test(nov100.x), "novidade 100 sem jargao");
  console.log("10) versao 8400, montagem cedo e novidades sem jargao: ok");
}
console.log("PR79 boot: 10/10 ok");
