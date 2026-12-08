// PR60 (5400): voz robotica do tour e tela inicial com parede de texto.
// Causa raiz da voz: o health lia "voz" so da chave Qwen (DASHSCOPE) e
// vinha falso com a ElevenLabs ligada; o front fechava a porta da voz
// premium e caia na voz do aparelho. Somado a isso, cada trecho da
// fala queimava uma acao da cota (inclusive trechos em cache) e a
// sessao anonima jogava a conta em "sem registro" (40 acoes): a voz
// premium morria e o tour falava robotico. Correcao: health.voz =
// qualquer provedor premium, fala inteira numa geracao so (uma acao
// por fala), cache sem registro de uso, sessao local primeiro no
// endpoint de voz, nova tentativa em falha transitoria e ranking da
// reserva que prefere vozes pt-BR naturais e pune as roboticas.
// Home: numeros (com conversoes) no topo, leads quentes/frios logo
// abaixo, conversa em seguida; mercado e contexto foram para
// "Mais do seu dia".
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const sw = readFileSync("sw.js", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.8100"') && html.includes('{ id: 69, v: "2026.12.06.5400"'), "versao 5400 e novidade 69");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8100"'), "cache do SW na versao 5400");
const healthTs = readFileSync("lib/server/handlers/health.ts", "utf8");
ok(healthTs.includes("voz: true"), "health: voz do sistema sempre ligada (motor embutido, sem chave)");
const vozTs = readFileSync("lib/server/handlers/voz-estudio.ts", "utf8");
ok(vozTs.includes("usuarioDaSessaoLocal(req) || (await usuarioDaSessao(req))"), "endpoint de voz: sessao local (e-mail real) primeiro");
const kokoroTs = readFileSync("lib/server/voz-kokoro.ts", "utf8");
const falaTs = readFileSync("api/voz-fala.ts", "utf8");
ok(kokoroTs.includes("cacheFala") && !falaTs.includes("registrarUsoIA") && !falaTs.includes("avaliarCotaIA"), "cache de voz nao registra uso nem queima cota");
const ttsTs = readFileSync("lib/server/tts.ts", "utf8");
ok(ttsTs.includes("export const LIMITE_TEXTO_VOZ = 2400"), "teto da fala inteira em 2400 caracteres");
ok(html.includes("voz: !!(j.vozIA || j.voz)"), "diagnostico do front abre a porta com vozIA");
ok(html.includes("async function buscarAudioPremium") && html.includes("tentativa < 2"), "busca premium com nova tentativa em falha transitoria");
ok(html.includes("promessaProximo") && html.includes("trecho a trecho (7400)"), "fala trecho a trecho com o proximo gerando enquanto toca");
ok(html.includes("let premiumDisponivel = true"), "porta da voz do sistema sempre aberta: quem decide e a resposta do servidor");
ok(html.includes("relógio do contexto não andar") && html.includes("paradoDesde"), "vigia por relogio do audio, fala longa nao e cortada");
ok(html.includes("luciana|felipe|francisca") && html.includes("eddy|flo|grandma"), "ranking da reserva: naturais pt-BR sobem, roboticas descem");
ok(html.includes("function passoNovidadeTour()") && html.includes("passoNovidadeTour()"), "tour com passo vivo da novidade");
ok(html.includes("AUDIOS_TOUR") && html.includes("bufferEstatico(url)"), "tour pre-carrega os audios prontos dos passos");
const iNum = html.indexOf("<NumerosDoDia d={d} rec={rec} irPara={irPara} setD={setD} valoresProtegidos={valoresProtegidos} />");
const iLeads = html.indexOf("<LeadsQuentesFrios d={d} irPara={irPara} />");
const iChat = html.indexOf("<ChatElite d={d} setD={setD} email={email} irPara={irPara} irParaSec={irParaSec} diag={{ voz: true }} />");
const iMercado = html.indexOf("<MercadoDoDia d={d} setD={setD} email={email} irParaSec={irParaSec} />");
ok(iNum > 0 && iLeads > iNum && iChat > iLeads && iMercado > iChat, "home: numeros, leads quentes/frios, conversa; mercado depois");
ok(html.includes("Conversões do mês") && html.includes("taxaConversaoMes"), "numeros com conversoes do mes e taxa");
ok(html.includes("Leads quentes") && html.includes("Leads frios") && html.includes("Nenhum lead quente agora"), "caixa de leads com estados vazios elegantes");

// ---------- Comportamento: funcoes puras do front ----------
function trecho(ini, fim) {
  const a = html.indexOf(ini); const b = html.indexOf(fim, a);
  if (a < 0 || b < 0) throw new Error("trecho nao encontrado: " + ini);
  return html.slice(a, b);
}
const vozFront = trecho("const PRESETS_VOZ_FRONT", "function confirmacaoFaladaIntegracao");
const planoChunk = trecho("function partirTrechosFala", "function escolherVozNatural");
const leadsChunk = trecho("function classificarLeadsHome", "function LeadsQuentesFrios");
const classificadorChunk = trecho("const semAcentoLead", "function classificarIntencao");
const diasChunk = trecho("const diasDesde", "function statusLead");
const hojeChunk = trecho("const hojeISO", "const fmtData");
const numerosChunk = trecho("function numerosDoDia", "function ambienteMicAtual");
const api = new Function(vozFront + "\n" + planoChunk + "\n" + hojeChunk + "\n" + diasChunk + "\n" + classificadorChunk + "\n" + leadsChunk + "\n" + numerosChunk + "\nreturn { planoFala, prepararTextoFaladoFront, ranquearVozesFront, classificarLeadsHome, tempoRelativoLead, numerosDoDia };")();

// Sanitizacao e pronuncia
const falado = api.planoFala("**Elite 360 System AI** custa R$ 19,90/mês & vale 50% ^~` 😀 #promo", "natural").trechos.join(" ");
ok(falado.includes("Elite trezentos e sessenta System ei ai"), "marca falada por extenso, sem soletrar acento");
ok(!/[*_#^~`&😀]/.test(falado) && falado.includes("por cento") && falado.includes("dezenove reais"), "texto falado sem markdown/simbolos/emoji, valores por extenso: " + falado);
const longo = api.planoFala("Frase curta. ".repeat(60), "natural");
ok(longo.trechos.every(t => t.length <= 480) && longo.trechos.join(" ").length <= 2400 + 60, "trechos dentro do teto do servidor");

// Ranking da reserva
const vozes = [
  { name: "Eddy (Português (Brasil))", lang: "pt-BR", localService: true },
  { name: "Luciana", lang: "pt-BR", localService: true },
  { name: "Microsoft Maria Online (Natural)", lang: "pt-BR", localService: false },
  { name: "Samantha", lang: "en-US", localService: true },
];
const rank = api.ranquearVozesFront(vozes);
ok(rank[0].name.includes("Maria") && rank[1].name === "Luciana" && rank.find(v => v.name.includes("Eddy")).nota < rank[1].nota, "reserva: natural primeiro, robotica punida abaixo das naturais pt-BR");

// Classificacao quente/frio
const AGORA = new Date("2026-12-07T15:00:00-03:00").getTime();
const leads = [
  { id: 1, nome: "Respondeu ontem", data: "2026-12-01", ultimaInteracao: "2026-12-06T10:00:00-03:00", msg: "quero saber mais", convertido: false },
  { id: 2, nome: "Novo de anuncio", data: "2026-12-07", msg: "", origem: "instagram", convertido: false },
  { id: 3, nome: "Etapa quente antiga", data: "2026-11-10", etapa: "Quente", convertido: false },
  { id: 4, nome: "Aguardando pix", data: "2026-11-20", etapa: "Aguardando Pix", convertido: false },
  { id: 5, nome: "Sumiu faz tempo", data: "2026-11-01", msg: "vi o anuncio de voces", convertido: false },
  { id: 6, nome: "Ja virou cliente", data: "2026-12-06", convertido: true },
  { id: 7, nome: "Morno antigo", data: "2026-11-15", etapa: "Morno", convertido: false },
  { id: 8, nome: "Oracoes diarias", data: "2026-12-07", msg: "Bom dia! Que Deus abençoe o seu dia. Amém. Quero te desejar uma semana abençoada.", convertido: false },
];
const inbox = [
  { id: 90, canal: "whatsapp", nome: "Chegou agora", contato: "5511999999999", texto: "quero agendar", quando: "2026-12-07T14:00:00-03:00", lido: false, leadId: null },
  { id: 91, canal: "instagram", nome: "Ja lido", contato: "x", texto: "oi", quando: "2026-12-07T14:00:00-03:00", lido: true, leadId: null },
  { id: 92, canal: "whatsapp", nome: "Oracao na caixa", contato: "5511888888888", texto: "Que Deus abençoe o seu dia, amém!", quando: "2026-12-07T14:30:00-03:00", lido: false, leadId: null },
];
const cls = api.classificarLeadsHome(leads, inbox, AGORA);
const nomesQ = cls.quentes.map(x => x.nome), nomesF = cls.frios.map(x => x.nome);
ok(nomesQ.includes("Etapa quente antiga") && nomesQ.includes("Aguardando pix") && nomesQ.includes("Chegou agora") && nomesQ.length === 3, "quentes so com intencao de compra: etapa quente, aguardando pagamento e caixa pedindo agendamento");
ok(nomesF.includes("Respondeu ontem") && nomesF.includes("Sumiu faz tempo") && nomesF.includes("Morno antigo") && !nomesQ.includes("Ja virou cliente") && !nomesF.includes("Ja virou cliente"), "frios: interesse sem pedido direto, esfriado e morno; convertido fora das filas");
ok(!nomesF.includes("Novo de anuncio"), "lead novo sem intencao conhecida nunca aparece como frio");
ok(!nomesQ.includes("Oracoes diarias") && !nomesF.includes("Oracoes diarias") && !nomesQ.includes("Oracao na caixa") && !nomesF.includes("Oracao na caixa"), "oracao diaria e contato social: fora das filas de venda");
ok(cls.quentes[0].nome === "Chegou agora", "quentes ordenados por recencia");
ok(api.tempoRelativoLead(AGORA - 3600000, AGORA) === "hoje" && api.tempoRelativoLead(AGORA - 3 * 86500000, AGORA) === "há 3 dias", "tempo relativo legivel");

// Numeros com conversoes
const n = api.numerosDoDia({ leads: [
  { id: 1, data: "2026-12-02", convertido: true }, { id: 2, data: "2026-12-03", convertido: false },
  { id: 3, data: "2026-12-07", convertido: false }, { id: 4, data: "2026-11-20", convertido: true },
], vendas: [{ data: "2026-12-05", valor: 100 }], reputacao: [], agenda: [], agentes: { aprovacoes: [] } }, "2026-12-07");
ok(n.conversoesMes === 1 && n.taxaConversaoMes === 33 && n.cartoes.some(c => c.id === "conversoes"), "conversoes do mes: 1 de 3 leads = 33%");

// ---------- Servidor: health e teto de voz ----------
mkdirSync("/tmp/pr60build", { recursive: true });
execSync("npx tsc lib/server/handlers/health.ts lib/server/tts.ts --module commonjs --target es2022 --outDir /tmp/pr60build --skipLibCheck --esModuleInterop", { stdio: "pipe" });
const health = await import("/tmp/pr60build/handlers/health.js");
const tts = await import("/tmp/pr60build/tts.js");
const d1 = health.diagnosticoServidor({ ELEVENLABS_API_KEY: "x" });
ok(d1.voz === true && d1.vozIA === true, "health: voz do sistema ligada");
const d2 = health.diagnosticoServidor({});
ok(d2.voz === true && d2.vozIA === true, "health sem chave nenhuma: voz do sistema segue ligada (motor embutido)");
ok(tts.validarPedidoFala("a".repeat(2400), "natural").ok === true && tts.validarPedidoFala("a".repeat(2401), "natural").ok === false, "teto de 2400 caracteres por fala inteira");

console.log(falhas === 0 ? "PR60: tudo verde" : "PR60: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
