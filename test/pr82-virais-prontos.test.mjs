// PR82 — Conteúdo que viraliza, pronto para aprovar + Groq reserva.
// Servidor: Groq entra na cadeia (Gemini falha, Groq responde), chave
// própria Groq válida, imagem consome cota e pausa no limite exato.
// Front: opt-in nasce desligado, opções nascem do nicho com legenda e
// pedido de imagem, fila aprova e o pacote sai pronto com lembrete.
// Roda com: node test/pr82-virais-prontos.test.mjs
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("lib/server/llm.ts", "/tmp/pr82-llm.mjs");
compilar("lib/server/uso-ia.ts", "/tmp/pr82-uso.mjs");
compilar("lib/server/handlers/fal.ts", "/tmp/pr82-fal.mjs");
compilar("lib/server/auth.ts", "/tmp/pr82-auth.mjs");
const llm = await import("/tmp/pr82-llm.mjs");
const uso = await import("/tmp/pr82-uso.mjs");
const fal = (await import("/tmp/pr82-fal.mjs")).default;
const auth = await import("/tmp/pr82-auth.mjs");

// ---- Groq no roteador ----
const envGroq = { GROQ_API_KEY: "chave-teste-groq" };
ok(llm.catalogoProvedores(envGroq).some(p => p.id === "groq"), "catálogo inclui o Groq");
eq(llm.chaveCentralizada(envGroq, "groq"), "chave-teste-groq", "chave do Groq vem da variável do servidor");
eq(llm.CADEIA_PROVEDORES.join(","), "gemini,groq,openai,claude", "cadeia: Gemini, Groq reserva, OpenAI, Claude");
eq(llm.ordemProvedoresLLM(envGroq, {}).map(p => p.id).join(","), "groq", "só com Groq ligado, a cadeia é o Groq");
eq(uso.validarChavePropria("groq", "gsk_123456789012345").ok, true, "chave própria Groq é aceita");

const fetchFake = async (url) => {
  const u = String(url);
  if (u.includes("generativelanguage")) return { ok: false, status: 429, json: async () => ({ error: { message: "limite" } }) };
  if (u.includes("api.groq.com")) return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "Legenda do Groq para o nicho." }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 50 } }) };
  return { ok: false, status: 500, json: async () => ({}) };
};
const rGroq = await llm.chamarLLM({ GEMINI_API_KEY: "chave-teste-gemini", GROQ_API_KEY: "chave-teste-groq" }, { sistema: "Escreva uma legenda.", usuario: "Post de implantes.", tarefa: "conteudo", maxTokens: 400 }, fetchFake);
eq(rGroq.provedor, "groq", "Gemini limita e o Groq assume sem derrubar a escrita");
ok(String(rGroq.texto || "").includes("Groq"), "texto veio do Groq");
eq(rGroq.tokensEntrada, 100, "uso do Groq é medido");

// ---- imagem consome cota e pausa no limite exato ----
process.env.SESSAO_LOCAL_SECRET = "segredo-de-teste-pr82-123456";
process.env.FAL_KEY = "chave-teste-fal";
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_KEY; delete process.env.NODE_ENV;
const emitido = auth.emitirTokenLocalServidor("viral-" + Date.now() + "@teste.local", "aparelho-teste");
ok(!!emitido, "sessão local de teste emitida");
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === "https://queue.fal.run/fal-ai/flux/schnell") return { ok: true, status: 200, json: async () => ({ response_url: "https://queue.fal.run/fal-ai/flux/schnell/requests/teste" }) };
  if (u.includes("queue.fal.run")) return { ok: true, status: 200, json: async () => ({ status: "COMPLETED", images: [{ url: "https://exemplo.test/imagem.png" }] }) };
  return fetchOriginal(url, init);
};
function mockRes() { return { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; }, end() { return this; } }; }
async function gerarImagem() {
  const res = mockRes();
  await fal({ method: "POST", headers: { authorization: "Bearer " + emitido.token }, body: { action: "generate", prompt: "sorriso à mesa de domingo", nicho: "implantes", empresa: "Clínica Teste" } }, res);
  return res;
}
const primeira = await gerarImagem();
eq(primeira.code, 200, "primeira imagem gera");
eq(primeira.body.url, "https://exemplo.test/imagem.png", "imagem devolve a URL");
eq(primeira.body.cota && primeira.body.cota.usado, 1, "geração contou 1 ação da cota");
let ultima = primeira;
for (let i = 0; i < 40; i++) ultima = await gerarImagem();
eq(ultima.code, 400, "na ação 41 do plano de teste, a geração pausa");
eq(ultima.body.cotaEsgotada, true, "pausa declarada como cota esgotada");
ok(String(ultima.body.error || "").includes("restante do sistema continua"), "mensagem da pausa é honesta e simples");
globalThis.fetch = fetchOriginal;

// ---- front: opt-in, opções e fila ----
const { transformSync } = await import("@babel/core");
const fonte = readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("ReactDOM.createRoot");
const corpo = code.slice(0, corte > 0 ? corte : code.length);
function compilarFront() {
  const ls = new Map();
  const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: (k) => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/", hostname: "elite-ai-comercial.vercel.app", protocol: "https:" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
  g.window = g;
  const React = {
    Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
    useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
    useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
    __slots: [], __i: 0,
  };
  new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
    window.__t = { ConteudoViral, normConteudoViral, montarOpcoesVirais, custoAcoesViral, pacoteProntoTexto, promptImagemViral };
  `)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
  return { React, t: g.__t };
}
function expandir(no, prof = 0) {
  if (!no || typeof no !== "object" || prof > 80) return no;
  if (Array.isArray(no)) return no.map(n => expandir(n, prof + 1));
  if (typeof no.tipo === "function") { try {
    if (no.tipo.prototype && typeof no.tipo.prototype.render === "function") { const inst = new no.tipo({ ...(no.props || {}), children: no.filhos }); inst.props = { ...(no.props || {}), children: no.filhos }; if (!inst.state) inst.state = {}; inst.setState = () => {}; return expandir(inst.render(), prof + 1); }
    return expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), prof + 1);
  } catch (e) { return { tipo: "erro", props: {}, filhos: [String(e && e.stack || e)] }; } }
  return { ...no, filhos: expandir(no.filhos || [], prof + 1) };
}
function textoDe(no) {
  if (no == null) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(textoDe).join(" ");
  return textoDe(no.filhos || []);
}
const { React, t } = compilarFront();
const PERFIL = { empresa: "Clínica Sorriso", nicho: "implantes dentários", nichoTipo: "saude", cliente: "Pessoas de 50 a 70 anos que usam dentadura", negocio: {} };
eq(t.normConteudoViral(null).ativo, false, "opt-in nasce desligado");
eq(t.custoAcoesViral(3, 2), 5, "custo em ações: 3 legendas + 2 imagens = 5");
const opcoes = t.montarOpcoesVirais(PERFIL, [], "2026-12-08");
eq(opcoes.length, 3, "três opções montadas do nicho");
ok(opcoes.every(o => o.legenda.includes("#")), "legenda guiada sai com hashtags do nicho");
ok(opcoes.every(o => o.promptImagem.includes("Clínica Sorriso")), "pedido de imagem leva a empresa do cliente");
ok(opcoes.every(o => /banco do seu nicho/.test(o.referencia)), "sem pesquisa ao vivo, a referência diz a fonte com honestidade");
ok(t.pacoteProntoTexto({ ...opcoes[0], lembrete: "2026-12-09T19:00" }).includes("Lembrete de horário"), "pacote pronto leva o lembrete de horário");

function renderizar(dados) {
  React.__i = 0; React.__slots = [];
  return textoDe(expandir(t.ConteudoViral({ perfil: PERFIL, d: dados, setD: () => {}, email: "viral@teste.local" })));
}
const desligado = renderizar({ perfil: PERFIL, conteudoViral: { ativo: false, fila: [], aprovados: [] } });
ok(desligado.includes("Conteúdo que viraliza, pronto para aprovar"), "seção aparece na tela");
ok(desligado.includes("desligado"), "interruptor começa desligado");
const ligado = renderizar({ perfil: PERFIL, conteudoViral: { ativo: true, fila: [{ ...opcoes[0], id: "op1" }], aprovados: [{ ...opcoes[1], id: "op2", lembrete: "2026-12-09T19:00" }] } });
ok(ligado.includes("Prontos para você aprovar"), "fila de aprovação aparece");
ok(ligado.includes("Gerar imagem (1 ação)"), "gerar imagem declara o custo em ações");
ok(ligado.includes("Aprovar"), "botão de aprovar presente");
ok(ligado.includes("Aprovados, prontos para postar"), "aprovados viram pacote pronto");
ok(ligado.includes("publicação direta pelo sistema chega com a aprovação da Meta"), "sem promessa de publicação automática");
ok(!/token|webhook|deploy|cache/i.test(ligado), "texto da tela sem jargão técnico");

console.log("\n" + (total - falhas) + "/" + total + " verdes");
process.exit(falhas ? 1 : 0);
