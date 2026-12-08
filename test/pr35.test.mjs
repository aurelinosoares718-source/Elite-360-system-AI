// PR35 (3800): voz que fala limpo + lote 46 (biblioteca de prompts
// UGC, legendas de gancho, funil de palavra-chave). Regressoes:
// voz soletrava acento ("acento circunflexo" ouvido ao vivo em
// 2026-12-07 08:20) e a marca soava errada; UGC sem prompt
// estruturado por nicho; comentario com palavra-chave sem captura
// governada.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const vozNatural = readFileSync("lib/server/voz-natural.ts", "utf8");
const tts = readFileSync("lib/server/tts.ts", "utf8");
const vozEstudio = readFileSync("lib/server/handlers/voz-estudio.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico: voz limpa ----------
ok(html.includes("function limparTextoFalado(") && html.includes("limparTextoFalado(normalizarPronuncia(texto))"), "saneador no caminho de toda fala da tela");
ok(!html.includes("êi ái") && !html.includes("cê erre eme") && !html.includes("u gê cê"), "pronuncia sem letra acentuada solta");
ok(html.includes('"Elite trezentos e sessenta System ei ai"'), "marca falada sem acento solto");
ok(vozNatural.includes("limparTextoFaladoServidor") && tts.includes("limparTextoFaladoServidor") && vozEstudio.includes("limparTextoFaladoServidor("), "saneador tambem no servidor (voz natural e premium)");
ok(!vozNatural.includes("êi ái"), "servidor sem acento solto na pronuncia");
ok(!html.includes('"$1 … "') && !vozNatural.includes('"$1 … "'), "sem reticencias decorativas na fala");

// ---------- Estatico: lote 46 ----------
ok(html.includes("function bibliotecaPromptsUGC(") && html.includes("Biblioteca de prompts do seu nicho"), "biblioteca de prompts UGC na tela");
ok(html.includes("Usar no construtor") && html.includes("Copiar prompt estruturado"), "um toque preenche o construtor");
ok(html.includes("function gerarLegendasGanchoUGC(") && html.includes("Copiar legendas de gancho"), "legendas de gancho com tempos");
ok(html.includes("function FunilPalavraChave(") && html.includes("Funil de palavra-chave nos comentários"), "funil de palavra-chave na tela");
ok(html.includes("Aprovar e registrar na caixa de leads") && html.includes("Nada é enviado sem a sua aprovação"), "funil com aprovacao antes de qualquer envio");
ok(html.includes("funilPalavraChave: normFunilPalavraChave"), "funil guardado na conta");
ok(html.includes('content="2026.12.08.8100"') && html.includes('{ id: 55, v: "2026.12.06.4000"'), "versao 3900 e novidade 54");

// ---------- Servidor: saneador puro ----------
function extraiTs(fonte, nome) {
  const i = fonte.indexOf("function " + nome + "(");
  if (i < 0) throw new Error("funcao nao encontrada: " + nome);
  let par = 0, j = fonte.indexOf("(", i);
  for (; j < fonte.length; j++) { if (fonte[j] === "(") par++; else if (fonte[j] === ")") { par--; if (par === 0) { j++; break; } } }
  while (j < fonte.length && /\s/.test(fonte[j])) j++;
  if (fonte[j] === ":") { j++; while (j < fonte.length && /\s/.test(fonte[j])) j++; if (fonte[j] === "{") { let d = 0; for (; j < fonte.length; j++) { if (fonte[j] === "{") d++; else if (fonte[j] === "}") { d--; if (d === 0) { j++; break; } } } } }
  while (j < fonte.length && fonte[j] !== "{") j++;
  let prof = 0;
  for (; j < fonte.length; j++) { if (fonte[j] === "{") prof++; else if (fonte[j] === "}") { prof--; if (prof === 0) { j++; break; } } }
  return fonte.slice(i, j);
}
writeFileSync("/tmp/pr35-servidor.ts", [extraiTs(tts, "limparTextoFaladoServidor"), "globalThis.__s = { limparTextoFaladoServidor };"].join("\n"));
execSync("npx esbuild /tmp/pr35-servidor.ts --loader:.ts=ts --format=cjs --platform=node --outfile=/tmp/pr35-servidor.cjs --log-level=error", { stdio: "pipe" });
const S = (await import("/tmp/pr35-servidor.cjs")).default?.__s || globalThis.__s;
const limpoServidor = S.limparTextoFaladoServidor("**Olá!** Veja o #implante ^aqui~ &amp; confira 😀 em https://exemplo.com — vale 100%");
ok(!/[#^~*&<>😀—]/.test(limpoServidor), "servidor: saneador tira simbolo, markdown e emoji");
ok(limpoServidor.includes("implante") && limpoServidor.includes("por cento"), "servidor: saneador mantem a palavra e fala o percentual");

// ---------- Front compilado ----------
writeFileSync("/tmp/pr35-front.jsx", readFileSync("app-fonte.jsx", "utf8")); // 5500: fonte JSX fora do index
execSync("npx esbuild /tmp/pr35-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr35-front.js --log-level=error", { stdio: "pipe" });
const compilado = readFileSync("/tmp/pr35-front.js", "utf8");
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
const dClinica = {
  perfil: { empresa: "Clinica Sorriso", nicho: "Odontologia implante", nichoTipo: "saude", cliente: "Adultos buscando implante dentario", negocio: {} },
  leads: [], vendas: [], reputacao: [], agenda: [], inbox: [], agentes: { aprovacoes: [], tarefas: [] }, ofertas: [], conteudoEvidencias: [],
  funilPalavraChave: { palavra: "UGC", materialTitulo: "prompt UGC pronto", materialTexto: "Aqui esta o prompt: grave em casa, fale a frase e chame no WhatsApp.", ativo: true },
};
const dRest = { ...dClinica, perfil: { empresa: "Cantina Bella", nicho: "Restaurante italiano", nichoTipo: "produto", cliente: "Familias no almoco de domingo", negocio: {} } };
globalThis.__r = {};
__r.marca = prepararTextoFaladoFront("Ao abrir o Elite 360 System AI, voce ve o seu dia em numeros.", null);
__r.sujo = prepararTextoFaladoFront("**Post pronto!** #implante &amp; #sorriso 😀 veja https://exemplo.com/a~b ^teste — vale R$ 19,90 e caiu 20%…", null);
__r.soSimbolos = limparTextoFalado("*** ### ^^^ ~~~ &&& <<< >>>");
__r.tour0 = prepararTextoFaladoFront(TOUR[0].t + ". " + TOUR[0].x, null);
__r.bibClinica = bibliotecaPromptsUGC(dClinica);
__r.bibRest = bibliotecaPromptsUGC(dRest);
__r.personasClinica = personasUGC(dClinica.perfil).map(p => p.id);
__r.montado = montarPromptUGC({ persona: personasUGC(dClinica.perfil)[0], estilo: "indicacao", acao: "", frase: __r.bibClinica[0].frase, canal: "reels-organico", oferta: ofertaParaUGC(dClinica), perfil: dClinica.perfil });
__r.portao = portaoAutenticidadeUGC(__r.montado.prompt, __r.bibClinica[0].frase);
__r.leg = gerarLegendasGanchoUGC(__r.bibClinica[0].frase, dClinica.perfil, ofertaParaUGC(dClinica));
__r.temPalavra = comentarioTemPalavra("Quero o UGC por favor!", "ugc");
__r.semPalavra = comentarioTemPalavra("adorei o video, parabens", "ugc");
__r.acentoPalavra = comentarioTemPalavra("quero a promocao de hoje", "promoção");
__r.preparo = prepararFunilPalavraChave(dClinica.funilPalavraChave, "UGC", "Maria", dClinica.perfil);
__r.registro = registrarLeadPalavraChave(dClinica, { nome: "Maria", contato: "@maria.silva", comentario: "UGC" });
__r.registro2 = registrarLeadPalavraChave(__r.registro.dados, { nome: "Maria", contato: "@maria.silva", comentario: "UGC" });
__r.semRegistro = registrarLeadPalavraChave(dClinica, { nome: "Joao", contato: "@joao", comentario: "muito bom" });
__r.norm = normDados({ funilPalavraChave: { palavra: "  UGC  ", materialTitulo: "prompt", materialTexto: "texto", ativo: true }, ugc: { projetos: [{ id: "p1", legendas: "0,0s a 1,8s · Sofre com medo?" }] } });
`;
const fn = new Function(stub + corpo + teste + "\nreturn globalThis.__r;");
const r = fn();

const soFalavel = (t) => /^[\p{L}\s.,!?;:]+$/u.test(t);
ok(r.marca.includes("Elite trezentos e sessenta System ei ai"), "marca falada: Elite trezentos e sessenta System ei ai");
ok(soFalavel(r.marca), "marca: so letras, espacos e pontuacao basica");
ok(soFalavel(r.sujo), "texto sujo vira so palavra falavel");
ok(r.sujo.includes("implante") && r.sujo.includes("dezenove reais e noventa centavos") && r.sujo.includes("vinte por cento"), "saneador mantem conteudo e valores por extenso");
ok(!/[#^~*&<>😀—…]/.test(r.sujo), "sem simbolo que a voz soletra");
ok(r.soSimbolos === "", "so simbolos vira vazio (nada para soletrar)");
ok(soFalavel(r.tour0) ok(soFalavel(r.tour0) && r.tour0.includes("Elite trezentos e sessenta System ei ai"), "boas-vindas do tour fala limpo");ok(soFalavel(r.tour0) && r.tour0.includes("Elite trezentos e sessenta System ei ai"), "boas-vindas do tour fala limpo"); r.tour0.includes("quanto falta vender para a meta"), "boas-vindas do tour fala limpo");
ok(r.bibClinica.length >= 4, "biblioteca com 4 prompts do nicho");
ok(r.bibClinica.every(b => b.blocos.produto && b.blocos.publico && b.blocos.cena && b.blocos.falas.length >= 1 && b.blocos.legendas.length === 4 && b.blocos.cta), "todo prompt tem os 6 blocos");
ok(r.bibClinica[0].promptTexto.includes("PRODUTO:") && r.bibClinica[0].promptTexto.includes("PÚBLICO:") && r.bibClinica[0].promptTexto.includes("CENA:") && r.bibClinica[0].promptTexto.includes("FALAS") && r.bibClinica[0].promptTexto.includes("LEGENDAS DE GANCHO") && r.bibClinica[0].promptTexto.includes("CTA:"), "prompt estruturado com blocos rotulados");
ok(r.bibClinica.every(b => r.personasClinica.includes(b.personaId) && ["indicacao", "reacao", "mostrando"].includes(b.estilo) && b.frase === b.blocos.falas[0]), "usar no construtor preenche persona, estilo e frase");
ok(r.bibClinica.every(b => b.blocos.falas.every(f => f.split(/\\s+/).filter(Boolean).length <= 18)), "falas da biblioteca cabem em 18 palavras");
ok(/implante|dentista|avaliação|avaliacao|sorriso/i.test(r.bibClinica.map(b => b.promptTexto).join(" ")), "biblioteca da clinica fala a lingua do nicho");
ok(/mesa|reserva|cardápio|cardapio|almoço|almoco/i.test(r.bibRest.map(b => b.promptTexto).join(" ")), "biblioteca do restaurante fala a lingua do nicho");
ok(r.montado.roteiro.includes("Legendas de gancho para a edição"), "roteiro traz o plano de legendas");
ok(r.montado.prompt.includes("NÃO INCLUIR") && r.portao.ok, "geracao continua sem legenda queimada e o portao libera");
ok(r.leg.length === 4 && r.leg[0].inicio === 0 && r.leg.every((l, k) => k === 0 || l.inicio === r.leg[k - 1].fim), "legendas cobrem o video sem buraco");
ok(r.leg.every(l => l.texto.length <= 42) && /WhatsApp/.test(r.leg[3].texto), "legendas curtas com chamada no fim");
ok(r.temPalavra === true && r.semPalavra === false && r.acentoPalavra === true, "palavra-chave detectada sem acento e sem falso positivo");
ok(r.preparo.detectou && r.preparo.dm.includes("prompt UGC pronto") && r.preparo.respostaPublica.includes("direct"), "funil prepara resposta publica e material");
ok(r.registro.leadId && r.registro.dados.leads.length === 1 && r.registro.dados.leads[0].origem === "Instagram", "aprovacao registra o lead na caixa unificada");
ok(r.registro.dados.inbox[0].funilPalavra === "UGC" && r.registro.dados.inbox[0].respostaPreparada.includes("prompt UGC pronto"), "resposta preparada guardada junto do lead");
ok(r.registro2.dados.leads.length === 1, "mesmo comentario nao duplica o lead");
ok(r.semRegistro.leadId === null && r.semRegistro.dados.leads.length === 0, "sem palavra-chave, nenhum lead e criado");
ok(r.norm.funilPalavraChave.palavra === "UGC" && r.norm.ugc.projetos[0].legendas.includes("Sofre com medo"), "funil e legendas sobrevivem a normalizacao");

console.log(falhas ? ("PR35: " + falhas + " FALHA(S)") : "PR35: tudo verde");
process.exit(falhas ? 1 : 0);
