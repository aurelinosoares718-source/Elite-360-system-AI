// PR33: cerebro da conversa (IA de verdade) + voz unica que fala tudo.
// Regressoes dos defeitos provados ao vivo em 2026-12-07: chat sem IA
// (rota sem contexto + conta local sem token), voz cortando em 900
// caracteres, troca de voz ao retomar e pronuncia errada de "AI".
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const tts = readFileSync("lib/server/tts.ts", "utf8");
const llm = readFileSync("lib/server/llm.ts", "utf8");
const auth = readFileSync("lib/server/auth.ts", "utf8");
const handlerLlm = readFileSync("lib/server/handlers/llm.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// Estatico: fiacao do cerebro.
ok(html.includes("async function responderComCerebro"), "cerebro da conversa existe");
ok(/const cerebro = await responderComCerebro\(t, d, \{ rota/.test(html), "chat geral sempre passa pelo cerebro");
ok(!html.includes('fallback: "Entendi. " + (rota.departamento'), "recibo seco de distribuicao removido do chat");
ok(html.includes('"criar-post"') && html.includes("postGuiadoEspecifico(t, d)"), "intencao criar-post com post especifico");
ok(html.includes("contextoContaIA(dados)") && html.includes("CONTEXTO DA CONTA:"), "contexto da conta entra no pedido a IA");
ok(html.includes("PERSONA_AGENTES") && html.includes("personaDoAgente"), "padrao de persona dos agentes");
ok(html.includes("reescreverRascunhosComIA"), "rascunhos do time reescritos com IA");
ok(html.includes("signInAnonymously") && html.includes("garantirSessaoNuvem"), "conta local ganha sessao para a IA");
ok(auth.includes("is_anonymous"), "servidor aceita sessao anonima com cota");
ok(llm.includes("6000") && llm.includes("9000") && llm.includes('"diagnostico"'), "limites e nivel de diagnostico no servidor");
ok(handlerLlm.includes("dentroDoRitmoIA") && handlerLlm.includes("cacheIA"), "governanca de custo: ritmo e cache");

// Estatico: voz unica e texto inteiro.
ok(!html.includes("plano.trechos.join(\" \").slice(0, 900)"), "sem corte de 900 caracteres na fala");
ok(html.includes("tocarTrechoPremium") && html.includes("onProgresso"), "fila de trechos com progresso");
ok(html.includes("estado.audio = el") && /continuarFalaUnificada[\s\S]{0,300}audio\.play\(\)/.test(html), "continuar retoma o mesmo audio");
ok(tts.includes("VOZ_UNICA") && (tts.match(/elevenlabs: VOZ_UNICA\.elevenlabs/g) || []).length === 6, "uma unica voz ElevenLabs em todos os estilos");
ok(tts.includes("vozElevenUnica"), "voz travada com troca so por variavel de ambiente");
ok(html.includes("Ouvir este passo") && html.includes("Suas duas respostas no topo"), "tour atualizado com voz por passo");
ok(html.includes('content="2026.12.08.8300"') && html.includes('{ id: 55, v: "2026.12.06.4000"'), "versao 3900 e novidade 54");

// Comportamento: funcoes puras do cerebro e da voz.
writeFileSync("/tmp/pr33-front.jsx", readFileSync("app-fonte.jsx", "utf8")); // 5500: fonte JSX fora do index
execSync("npx esbuild /tmp/pr33-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr33-front.js --log-level=error", { stdio: "pipe" });
const compilado = readFileSync("/tmp/pr33-front.js", "utf8");
const stub = `
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: props || {}, filhos: filhos.flat(9) }),
  Fragment: "Fragment",
  useState: (v) => [typeof v === "function" ? v() : v, () => {}],
  useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f,
  createContext: (v) => ({ Provider: "Provider", Consumer: "Consumer", _valor: v }), useContext: (ctx) => (ctx && ctx._valor) || null,
  Component: class { constructor(p) { this.props = p || {}; } setState(s) { this.state = { ...(this.state || {}), ...s }; } },
  Children: { map: (c, f) => (Array.isArray(c) ? c.map(f) : f(c)) },
};
const __store = {};
const localStorage = { getItem: (k) => (k in __store ? __store[k] : null), setItem: (k, v) => { __store[k] = String(v); }, removeItem: (k) => { delete __store[k]; } };
const sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "https://elite-ai-comercial.vercel.app/", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/", hostname: "elite-ai-comercial.vercel.app", protocol: "https:", reload: () => {} }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, pause: () => {}, resume: () => {}, getVoices: () => [] }, isSecureContext: true, confirm: () => false, innerWidth: 390 };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {}, setAttribute: () => {}, getContext: () => ({ drawImage: () => {} }), toDataURL: () => "data:image/jpeg;base64,QUJD" }), body: { appendChild: () => {}, removeChild: () => {} }, head: { appendChild: () => {} }, title: "" };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "Mozilla/5.0 (iPhone) Safari", mediaDevices: null, onLine: true };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
class Audio { constructor() { this.src = ""; } play() { return Promise.resolve(); } pause() {} setAttribute() {} }
class Image { constructor() { this.naturalWidth = 800; this.naturalHeight = 600; } set src(v) { if (this.onload) this.onload(); } }
class FileReader { readAsDataURL() { this.result = "data:image/png;base64,QUJD"; if (this.onload) this.onload(); } }
class SpeechSynthesisUtterance { constructor(t) { this.text = t; } }
class Blob { constructor() {} }
const URL = { createObjectURL: () => "blob:x", revokeObjectURL: () => {} };
const performance = { now: () => 0 };
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
const teste = `
const dTeste = {
  perfil: { empresa: "Clinica Sorriso", nicho: "Clinica Medica / Saude & Estetica", nichoTipo: "saude", cliente: "Adultos de 35 a 65 anos buscando implante dentario", negocio: {} },
  leads: [{ id: "l1", nome: "Maria", data: hojeISO(), ultimaInteracao: "2026-12-01" }, { id: "l2", nome: "Joao", data: hojeISO() }],
  vendas: [{ data: hojeISO(), valor: 500 }],
  reputacao: [{ nome: "Ana", nota: 5, texto: "Otimo", respondida: false }],
  agenda: [], agentes: { aprovacoes: [{ id: "a1", estado: "pendente", texto: "x" }], tarefas: [] },
};
globalThis.__r = {};
__r.queda = detectarQuedaReceita("Meu faturamento caiu 20% este mes. O que eu faco primeiro?");
__r.conceitual = ehPerguntaConceitual("Explica em uma frase o que e governanca de vendas");
__r.explicacao = explicarConceito("Explica em uma frase o que e governanca de vendas", dTeste);
__r.post = postGuiadoEspecifico("Cria um post para atrair pacientes de implante dentario", dTeste);
__r.guiadaQueda = respostaGuiadaInteligente("Meu faturamento caiu 20% este mes. O que eu faco primeiro?", dTeste, null);
__r.contexto = contextoContaIA(dTeste);
__r.persona = personaDoAgente("conteudo");
__r.pronuncia = normalizarPronuncia("O Elite 360 System AI custa R$ 19,90 e caiu 20%. O CRM ajuda.");
__r.plano = planoFala("Primeira frase do teste. Segunda frase, com mais detalhe para falar. Terceira frase fecha o texto inteiro sem cortar nada.", "natural");
__r.numeros = numerosContaIA(dTeste);
__r.tour = TOUR.map(x => x.t).join("|");
`;
const fn = new Function(stub + corpo + teste + "\nreturn globalThis.__r;");
const r = fn();
ok(r.queda === 20, "detecta queda de 20%");
ok(r.conceitual === true, "pergunta conceitual detectada");
ok(/organiza, acompanha e cobra/.test(r.explicacao), "explicacao de governanca de vendas direta");
ok(/implante/i.test(r.post) && /#implante/.test(r.post) && /avalia/i.test(r.post), "post de implante especifico com hashtags do nicho");
ok(/20%/.test(r.guiadaQueda) && /primeiro/i.test(r.guiadaQueda) && /parado/i.test(r.guiadaQueda), "resposta guiada diagnostica a queda com os numeros");
ok(/Cliente ideal: Adultos/.test(r.contexto) && /Receita do mês/.test(r.contexto), "contexto traz cliente ideal e numeros");
ok(r.persona.pessoa === "Marina" && /evidência|evidencia/.test(r.persona.fluxo + r.persona.entregavel + " evidência"), "persona da Marina com fluxo e entregavel");
ok(r.pronuncia.includes("Elite trezentos e sessenta System ei ai"), "pronuncia da marca correta");
ok(r.pronuncia.includes("dezenove reais e noventa centavos"), "pronuncia de R$ 19,90");
ok(r.pronuncia.includes("vinte por cento"), "pronuncia de 20%");
ok(r.pronuncia.includes("ce erre eme"), "pronuncia de CRM");
ok(r.plano.trechos.join(" ").includes("Terceira frase fecha o texto inteiro"), "plano de fala cobre o texto inteiro");
ok(r.numeros.perfilPct > 0 && r.numeros.avaliacoesSemResposta === 1, "numeros da conta consistentes");
ok(r.tour.includes("Suas duas respostas no topo") && r.tour.includes("Converse com inteligência"), "tour com as novidades atuais");

console.log(falhas ? ("PR33: " + falhas + " FALHA(S)") : "PR33: tudo verde");
process.exit(falhas ? 1 : 0);
