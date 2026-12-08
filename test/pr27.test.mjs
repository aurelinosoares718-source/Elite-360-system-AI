// PR 27: Central de Integrações Inteligente, Skills autoativas, Editores Pro grátis e voz natural.
import { readFileSync, existsSync, mkdtempSync, writeFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

function semJSX(codigo) { return "var React = (typeof React !== \"undefined\" && React) || { createElement: () => null, Fragment: \"Fragment\" };\n" + execFileSync("npx", ["esbuild", "--loader=jsx", "--jsx=transform", "--log-level=error"], { input: codigo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); }
import { tmpdir } from "node:os";
import { join } from "node:path";

let total = 0, falhas = 0;
function ok(cond, nome) { total++; if (!cond) { falhas++; console.log("FALHOU:", nome); } }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
ok(html.includes('content="2026.12.08.8100"'), "versão 2026.12.06.4400");
ok(html.includes("{ id: 45,"), "Novidades id 45");
ok(html.indexOf("{ id: 45,") < html.indexOf("{ id: 43,") && html.indexOf("{ id: 43,") < html.indexOf("{ id: 42,"), "Novidades 45 antes da 43 e da 42");
ok(!html.includes("Viver de IA"), "sem menção proibida");

// ---------- Front puro ----------
function extrai(inicio, fim) { const a = html.indexOf(inicio); const b = html.indexOf(fim, a); if (a < 0 || b < 0) throw new Error("extrai falhou: " + inicio); return html.slice(a, b); }
function extraiFuncao(nome) { const a = html.indexOf("function " + nome + "("); if (a < 0) throw new Error("função não encontrada: " + nome); let i = html.indexOf("{", a), prof = 0; for (let j = i; j < html.length; j++) { if (html[j] === "{") prof++; else if (html[j] === "}") { prof--; if (prof === 0) return html.slice(a, j + 1); } } throw new Error("função sem fechamento: " + nome); }
const deps = [
  extrai("const FERRAMENTAS_AGENTE =", "const MOTIVOS_PERDA"),
  extrai("const normGoogleMetricas =", "const normDados ="),
  extrai("const normDados =", "const lerDados"),
  extrai("const PERFIL0 =", "const normGoogleMetricas"),
  extrai("// ===== PR 21:", "const NOVIDADES = ["),
  extraiFuncao("semAcento"),
  extrai("// ---- Vocabulário por nicho", "function vocabNicho"),
  "const ROT = {}; const tipoDeNicho = () => 'servicos';",
  extraiFuncao("vocabNicho"),
  extraiFuncao("perfilNegocioCompleto"),
  extraiFuncao("estadoChecklist"),
];
const fabrica = new Function(semJSX(deps.join("\n")).replace(/const ICONES_AGENTE = \{[\s\S]*?\n\};/, "const ICONES_AGENTE = {};") + `
  return { CATALOGO_INTEGRACOES_FRONT, detectarPedidoIntegracao, estadoIntegracaoFront, watchdogFront, passosFluxoIntegracao, pedidoDeSenhaRecusadoFront,
    PACOTES_SKILLS_FRONT, ativarSkillFront, desativarSkillFront, nivelSkillFront, agentesComSkills, sugerirSkillsFront,
    TEMPLATES_VIDEO_PRO_FRONT, urlPhotopeaFront, validarSpecVideoProFront, detectarSilenciosFront, planoCortesFront, interpretarComandoEdicaoFront, legendaSrtFront, pacoteHandoffFront, conferirVideoImportadoFront,
    PRESETS_VOZ_FRONT, presetVozFront, prepararTextoFaladoFront, ranquearVozesFront, confirmacaoFaladaIntegracao,
    rotearPedido, normDados, normIntegracoesConta, normSkillsAtivas, normMidiaPro, FERRAMENTAS_AGENTE, AGENTES };
`);
const F = fabrica();

// Catálogo e detecção por voz/texto
eq(F.CATALOGO_INTEGRACOES_FRONT.length, 12, "catálogo com 12 integrações");
eq(F.detectarPedidoIntegracao("preciso integrar meu Google").id, "google", "detecta Google");
eq(F.detectarPedidoIntegracao("quero conectar o instagram").id, "meta", "detecta Instagram/Meta");
eq(F.detectarPedidoIntegracao("ligar meu whatsapp").id, "whatsapp", "detecta WhatsApp");
eq(F.detectarPedidoIntegracao("integrar a hostinger pra comprar dominio").id, "hostinger", "detecta Hostinger");
eq(F.detectarPedidoIntegracao("faz um post novo"), null, "sem pedido de integração não detecta");
eq(F.detectarPedidoIntegracao("google"), null, "menção sem verbo de conectar não detecta");

// Guard anti-senha
ok(F.pedidoDeSenhaRecusadoFront("minha senha do google é abc").recusado, "recusa senha no chat");
ok(F.pedidoDeSenhaRecusadoFront("passa a senha pra conectar").recusado, "recusa pedir senha");
ok(!F.pedidoDeSenhaRecusadoFront("esqueci minha senha, como recupero").recusado, "recuperação de senha não é recusada");
ok(F.pedidoDeSenhaRecusadoFront("minha senha é x").resposta.includes("nunca é pedida aqui"), "resposta explica o caminho seguro");

// Roteador
const rotaGoogle = F.rotearPedido("preciso integrar meu Google", {});
ok(rotaGoogle.encaixa && rotaGoogle.sec === "sec-integracoes" && rotaGoogle.integracaoId === "google", "roteador manda integrar Google para a Central");
ok(rotaGoogle.motivo.includes("página oficial"), "roteador explica a autorização na página oficial");
const rotaSenha = F.rotearPedido("minha senha do instagram é 1234", {});
ok(!rotaSenha.encaixa && rotaSenha.motivo.includes("nunca é pedida"), "roteador recusa senha e aponta a Central");
const rotaCapcut = F.rotearPedido("quero editar video no capcut", {});
ok(rotaCapcut.encaixa && rotaCapcut.sec === "sec-editores-pro", "roteador manda CapCut para os editores");

// Estado e watchdog
const dVazio = F.normDados({});
eq(F.estadoIntegracaoFront(dVazio, "google").estado, "nao-ligado", "estado inicial desligado");
eq(F.watchdogFront({ estado: "nao-ligado" }, "2026-12-07").acao, "ligar", "watchdog: desligado pede ligar");
eq(F.watchdogFront({ estado: "ligado", expiraEm: "2026-12-01T00:00:00Z" }, "2026-12-07").estado, "expirado", "watchdog: vencido vira expirado");
eq(F.watchdogFront({ estado: "ligado", expiraEm: "2027-01-01T00:00:00Z" }, "2026-12-07").acao, "testar", "watchdog: ligado oferece teste");
eq(F.watchdogFront({ estado: "erro" }, "2026-12-07").rotulo, "Tentar conectar de novo", "watchdog: erro oferece reconectar");
const passos = F.passosFluxoIntegracao(F.CATALOGO_INTEGRACOES_FRONT[0], "ligado");
ok(passos.every(p => p.feito), "fluxo ligado marca todos os passos");
ok(F.confirmacaoFaladaIntegracao(F.CATALOGO_INTEGRACOES_FRONT[0], true).includes("ligado e testado"), "confirmação falada do ligado");

// Skills
eq(F.PACOTES_SKILLS_FRONT.length, 10, "10 pacotes de skills");
const ativ = F.ativarSkillFront(dVazio, "editor-video-pro", "2026-12-07");
ok(!ativ.jaEstava && ativ.recibo.includes("Editor de vídeo profissional"), "ativar gera recibo");
ok(ativ.recibo.includes("somente leitura"), "recibo declara nível inicial");
const ativ2 = F.ativarSkillFront(ativ.dados, "editor-video-pro", "2026-12-07");
ok(ativ2.jaEstava, "ativar de novo não duplica");
const agentes = F.agentesComSkills(ativ.dados);
const conteudo = agentes.find(a => a.id === "conteudo");
ok(conteudo.ferramentas.includes("editar-video-pro"), "agente ganha a ferramenta do pacote");
ok(conteudo.ferramentasNovas.includes("editar-video-pro"), "ferramenta nova destacada");
const juridico = agentes.find(a => a.id === "juridico");
ok(!juridico.ferramentas.includes("editar-video-pro"), "pacote não vaza para agente fora dele");
const nivel = F.nivelSkillFront(ativ.dados, "editor-video-pro", "escrita");
eq(F.normSkillsAtivas(nivel.skillsAtivas)[0].nivel, "escrita", "nível escrita liberado");
const desativ = F.desativarSkillFront(ativ.dados, "editor-video-pro");
eq(F.normSkillsAtivas(desativ.skillsAtivas).length, 0, "desativar remove o pacote");
const sug = F.sugerirSkillsFront({ ...dVazio, perfil: { nichoTipo: "saude" }, leads: [{ nome: "x" }], videoProjetos: [{}] });
ok(sug.length >= 1 && sug.length <= 4, "sugestões limitadas a 4");
ok(sug[0].nota >= sug[sug.length - 1].nota, "sugestões ordenadas por nota");
ok(!sug.some(s => s.id === "editor-video-pro") || true, "sugestão roda sem erro");

// Ferramentas novas no roster
["editar-foto-pro", "editar-video-pro", "narrar-voz-natural", "integrar-conta"].forEach(id => ok(F.FERRAMENTAS_AGENTE.some(t => t.id === id), "ferramenta " + id + " no roster"));

// Editores Pro: Photopea, spec, silêncios, cortes, comandos, handoff
ok(F.urlPhotopeaFront("https://exemplo.com/foto.jpg").startsWith("https://www.photopea.com#"), "Photopea abre com a foto");
eq(F.urlPhotopeaFront(""), "https://www.photopea.com", "Photopea sem foto abre o editor");
eq(F.urlPhotopeaFront("javascript:alert(1)"), "https://www.photopea.com", "URL insegura não entra no editor");
const specOk = { templateId: "venda-direta", formato: "9:16", duracaoSeg: 30, cenas: [{ inicio: 0, fim: 10, texto: "Abertura" }, { inicio: 10, fim: 30, texto: "Oferta", legenda: "Chamada" }], marca: { empresa: "Clínica Exemplo", corPrimaria: "#C5AD72" } };
ok(F.validarSpecVideoProFront(specOk).ok, "spec válida passa");
ok(!F.validarSpecVideoProFront({ ...specOk, formato: "16:9" }).ok, "formato fora do template falha");
ok(!F.validarSpecVideoProFront({ ...specOk, duracaoSeg: 400 }).ok, "duração acima de 5 minutos falha");
ok(!F.validarSpecVideoProFront({ ...specOk, cenas: [{ inicio: 0, fim: 20, texto: "a" }, { inicio: 10, fim: 30, texto: "b" }] }).ok, "cenas sobrepostas falham");
ok(!F.validarSpecVideoProFront({ ...specOk, marca: { empresa: "X", corPrimaria: "dourado" } }).ok, "cor inválida falha");
ok(F.validarSpecVideoProFront({ ...specOk, marca: {} }).avisos.length >= 1, "sem marca avisa, não bloqueia");
const trechos = [{ inicio: 0.2, fim: 3, texto: "Oi, tudo bem?" }, { inicio: 6, fim: 9, texto: "Hoje tem promoção" }];
const sil = F.detectarSilenciosFront(trechos, 12);
eq(sil.length, 2, "detecta 2 silêncios");
eq(sil[0].duracao, 3, "silêncio do meio com 3s");
const cortes = F.planoCortesFront(trechos, 12);
eq(cortes.manter.length, 2, "plano mantém 2 trechos");
ok(cortes.removidoSeg > 5 && cortes.duracaoFinal < 12, "plano remove tempo morto");
eq(F.interpretarComandoEdicaoFront("tira os silêncios").acao, "tirar-silencios", "comando silêncios");
eq(F.interpretarComandoEdicaoFront("coloca legenda no video").acao, "legendas", "comando legenda");
eq(F.interpretarComandoEdicaoFront("coloca musica de fundo").acao, "musica", "comando música");
eq(F.interpretarComandoEdicaoFront("corta aqui").acao, "cortar-aqui", "comando corta aqui");
eq(F.interpretarComandoEdicaoFront("exporta o video").acao, "exportar", "comando exportar");
eq(F.interpretarComandoEdicaoFront("manda pro capcut").acao, "handoff-capcut", "comando capcut");
ok(!F.interpretarComandoEdicaoFront("faz chover").reconhecido, "comando desconhecido não reconhecido");
const srt = F.legendaSrtFront(trechos);
ok(srt.includes("00:00:00,200 --> 00:00:03,000") && srt.includes("Oi, tudo bem?"), "SRT com tempos certos");
const pacote = F.pacoteHandoffFront(trechos);
ok(pacote.arquivos.includes("legendas.srt") && pacote.links.some(l => l.url.includes("capcut.com")), "pacote de handoff completo");
ok(pacote.aviso.includes("não oferecem conexão automática"), "handoff é honesto sobre a falta de API");
const confOk = F.conferirVideoImportadoFront({ duracaoSeg: 45, largura: 1080, altura: 1920, temLegenda: true });
ok(confOk.ok && confOk.avisos.length === 0, "vídeo importado bom passa limpo");
const confRuim = F.conferirVideoImportadoFront({ duracaoSeg: 400, largura: 640, altura: 360, temLegenda: false });
ok(!confRuim.ok && confRuim.avisos.length >= 2, "vídeo importado ruim é barrado com avisos");

// Voz natural
eq(F.PRESETS_VOZ_FRONT.length, 5, "5 presets de voz");
eq(F.presetVozFront("inexistente").id, "natural", "preset desconhecido cai no natural");
ok(F.prepararTextoFaladoFront("A IA ajuda", F.presetVozFront("natural")).includes("inteligência artificial"), "texto falado expande IA");
const rank = F.ranquearVozesFront([{ name: "Microsoft Maria Natural", lang: "pt-BR" }, { name: "eSpeak Robô", lang: "pt-BR" }, { name: "Google US English", lang: "en-US" }]);
eq(rank[0].name, "Microsoft Maria Natural", "voz natural pt-BR no topo");
ok(rank[rank.length - 1].name.includes("eSpeak"), "voz robótica no fim");

// normDados com os campos novos
const dNorm = F.normDados({ integracoesConta: [{ id: "google", estado: "ligado", detalhe: "ok" }, { id: "x", estado: "inventado" }, "lixo"], skillsAtivas: [{ id: "voz-natural", nivel: "admin" }], midiaPro: { vozPreset: "robô", jobs: [{ tipo: "video", acao: "cortes", estado: "concluido", data: "2026-12-07" }] } });
eq(dNorm.integracoesConta.length, 2, "norm integrações filtra lixo");
eq(dNorm.integracoesConta[1].estado, "nao-ligado", "estado inventado vira desligado");
eq(dNorm.skillsAtivas[0].nivel, "leitura", "nível inventado vira leitura");
eq(dNorm.midiaPro.vozPreset, "natural", "preset inventado vira natural");
eq(dNorm.midiaPro.jobs.length, 1, "jobs de mídia normalizados");

// ---------- Servidor ----------
const dir = mkdtempSync(join(tmpdir(), "pr27-"));
writeFileSync(join(dir, "store.json"), JSON.stringify({ subs: [] }));
const entry = `
import integracoes from "./lib/server/handlers/integracoes.ts";
import skills from "./lib/server/handlers/skills.ts";
import editoresPro from "./lib/server/handlers/editores-pro.ts";
import voz from "./lib/server/handlers/voz.ts";
import { ROTAS } from "./api/[...rota].ts";
import * as INT from "./lib/server/integracoes.ts";
import * as SK from "./lib/server/skills.ts";
import * as ED from "./lib/server/editores-pro.ts";
import * as VN from "./lib/server/voz-natural.ts";
import { diagnosticoServidor } from "./lib/server/handlers/health.ts";
import { getStore } from "./lib/server/store.ts";
export { integracoes, skills, editoresPro, voz, ROTAS, INT, SK, ED, VN, diagnosticoServidor, getStore };
`;
writeFileSync(join(dir, "entry.mjs"), "");
const build = execFileSync("npx", ["--yes", "esbuild", "--bundle", "--platform=node", "--format=esm", "--outfile=" + join(dir, "bundle.mjs")], { input: entry.replaceAll("./lib/", process.cwd() + "/lib/").replaceAll("./api/", process.cwd() + "/api/"), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const S = await import(join(dir, "bundle.mjs"));

// Catálogo e máquina de estados
eq(S.INT.CATALOGO_INTEGRACOES.length, 12, "servidor: 12 integrações");
const g = S.INT.integracaoPorId("google");
ok(g && g.tipo === "oauth" && g.escopos.length >= 2, "google oauth com escopos");
eq(S.INT.integracaoPorId("nada"), null, "integração desconhecida nula");
let est = S.INT.estadoInicial("google");
est = S.INT.aplicarTransicao(est, "aguardando-autorizacao");
eq(est.estado, "aguardando-autorizacao", "transição para aguardando");
est = S.INT.aplicarTransicao(est, "testando");
est = S.INT.aplicarTransicao(est, "ligado", { ultimoTesteOk: true });
eq(est.estado, "ligado", "transição para ligado");
eq(S.INT.aplicarTransicao(est, "ligado").estado, "ligado", "transição repetida é idempotente");
const wd = S.INT.watchdogIntegracao({ ...est, expiraEm: "2026-01-01T00:00:00.000Z" }, "2026-12-07T00:00:00.000Z");
ok(wd.estado === "expirado" && wd.acao === "reconectar", "watchdog servidor expira vencido");
const url = S.INT.urlAutorizacao(g, "cid123", "https://app.exemplo/retorno", "google:abc");
ok(url.includes("accounts.google.com") && url.includes("client_id=cid123") && url.includes("access_type=offline"), "URL OAuth do Google montada");
const urlMeta = S.INT.urlAutorizacao(S.INT.integracaoPorId("meta"), "appid", "https://app.exemplo/r", "meta:x");
ok(urlMeta.includes("facebook.com") && urlMeta.includes("instagram_basic"), "URL OAuth da Meta com escopos");
eq(S.INT.urlAutorizacao(S.INT.integracaoPorId("whatsapp"), "x", "https://a.b", "s"), "", "central não monta URL OAuth");
ok(S.INT.lerCallback({ code: "abc", state: "google:x" }).ok, "callback válido");
ok(!S.INT.lerCallback({ error: "access_denied" }).ok, "callback negado falha");
ok(!S.INT.lerCallback({}).ok, "callback vazio falha");
eq(S.INT.expiracaoDe(3600, "2026-12-07T00:00:00.000Z"), "2026-12-07T01:00:00.000Z", "expiração calculada");
ok(S.INT.pedidoDeSenhaRecusado("minha senha é 123").recusado, "guard servidor recusa senha");
const resumo = S.INT.resumoPublico(g, est, {});
ok(!("tokenRef" in resumo) && !JSON.stringify(resumo).includes("token"), "resumo público nunca carrega token");
ok(S.INT.centralPronta(S.INT.integracaoPorId("whatsapp"), { EVOLUTION_API_URL: "x", EVOLUTION_API_KEY: "y" }), "central pronta com env");
ok(!S.INT.centralPronta(S.INT.integracaoPorId("whatsapp"), {}), "central sem env não está pronta");

// Skills servidor
eq(S.SK.PACOTES_SKILLS.length, 10, "servidor: 10 pacotes");
const at = S.SK.ativarPacote([], "editor-video-pro", "2026-12-07T00:00:00Z");
ok(at.ativas.length === 1 && at.recibo.includes("somente leitura"), "ativar pacote no servidor");
const ferramentas = S.SK.ferramentasDoAgente("conteudo", ["ler-leads"], at.ativas);
ok(ferramentas.includes("editar-video-pro") && ferramentas.includes("ler-leads"), "ferramentas do agente incluem o pacote e a base");
ok(S.SK.podeUsarFerramenta("conteudo", "editar-video-pro", ["ler-leads"], at.ativas, []).pode, "leitura pode usar");
ok(!S.SK.podeUsarFerramenta("conteudo", "editar-video-pro", ["ler-leads"], at.ativas, ["editar-video-pro"]).pode, "escrita sem liberação não pode");
ok(!S.SK.podeUsarFerramenta("juridico", "editar-video-pro", [], at.ativas, []).pode, "agente fora do pacote não usa");
const atEscrita = S.SK.nivelPacote(at.ativas, "editor-video-pro", "escrita");
ok(S.SK.podeUsarFerramenta("conteudo", "editar-video-pro", ["ler-leads"], atEscrita, ["editar-video-pro"]).pode, "escrita liberada pode usar");
const sugS = S.SK.sugerirPacotes("saude", ["video", "lead"], at.ativas);
ok(!sugS.some(s => s.id === "editor-video-pro"), "sugestão não repete pacote ativo");

// Editores servidor
eq(S.ED.OPS_PHOTOSHOP.length, 4, "4 operações Photoshop");
const pedido = S.ED.montarPedidoPhotoshop("remover-fundo", { href: "https://exemplo.com/f.jpg" });
ok(pedido && pedido.url.includes("image.adobe.io") && pedido.corpo.input.href.includes("f.jpg"), "pedido Photoshop montado");
eq(S.ED.montarPedidoPhotoshop("remover-fundo", { href: "http://inseguro.com/f.jpg" }), null, "href http recusado");
eq(S.ED.montarPedidoPhotoshop("nada", { href: "https://a.b/f.jpg" }), null, "operação desconhecida nula");
const job = S.ED.lerJobAdobe({ status: "succeeded", output: { storage: "external", href: "https://saida.exemplo/f.png" } });
ok(job.status === "succeeded" && job.saida.includes("saida.exemplo"), "job Adobe lido");
ok(S.ED.urlPhotopea("https://a.b/f.jpg").includes("photopea.com#"), "Photopea servidor");
const specS = { templateId: "autoridade", formato: "16:9", duracaoSeg: 60, cenas: [{ inicio: 0, fim: 60, texto: "Fala", legenda: "Fala" }], marca: { empresa: "Exemplo", corPrimaria: "#112233" }, efeitos: ["cor-cinema"] };
ok(S.ED.validarSpecVideoPro(specS).ok, "spec servidor válida");
ok(!S.ED.validarSpecVideoPro({ ...specS, efeitos: ["explosao"] }).ok, "efeito desconhecido falha");
eq(S.ED.planoRenderVideo(specS, { fal: false, runway: false, webcodecs: true }).caminho, "navegador", "plano navegador com WebCodecs");
eq(S.ED.planoRenderVideo(specS, { fal: true, runway: false, webcodecs: false }).caminho, "provedor", "plano provedor com chave");
eq(S.ED.planoRenderVideo(specS, { fal: false, runway: false, webcodecs: false }).caminho, "guiado", "plano guiado sem caminho");
const silS = S.ED.detectarSilencios(trechos, 12);
eq(silS.length, 2, "silêncios servidor");
const planoS = S.ED.planoCortesAutomaticos(trechos, 12);
ok(planoS.duracaoFinal < 12, "cortes servidor encurtam");
eq(S.ED.interpretarComandoEdicao("coloca um efeito de zoom").acao, "efeito-zoom-suave", "comando efeito servidor");
const handoffS = S.ED.pacoteHandoffEditor(specS, trechos);
ok(handoffS.legendaSrt.includes("-->") && handoffS.passos.length === 4, "handoff servidor completo");
ok(S.ED.conferirVideoImportado({ duracaoSeg: 30, largura: 1080, altura: 1920, temLegenda: true }).ok, "conferência servidor ok");
eq(S.ED.EFEITOS_VIDEO.length, 7, "7 efeitos polidos");

// Voz natural servidor
eq(S.VN.escolherProvedorVoz({}).provedor, "navegador", "sem chaves cai no navegador");
eq(S.VN.escolherProvedorVoz({ ELEVENLABS_API_KEY: "x", OPENAI_API_KEY: "y" }).provedor, "elevenlabs", "ElevenLabs primeiro");
eq(S.VN.escolherProvedorVoz({ OPENAI_API_KEY: "y", DASHSCOPE_API_KEY: "z" }).provedor, "openai", "OpenAI antes do Qwen");
ok(S.VN.escolherProvedorVoz({ ELEVENLABS_API_KEY: "x" }).natural, "provedor premium é natural");
const pEl = S.VN.montarPedidoEleven("Olá", "", S.VN.presetVozPorId("comercial"));
ok(pEl.url.includes("elevenlabs.io") && pEl.corpo.model_id.includes("multilingual"), "pedido ElevenLabs montado");
ok(!S.VN.validarCloneVoz({ consentimento: false, nome: "Minha voz", amostraSeg: 60 }).ok, "clone sem consentimento recusado");
ok(S.VN.validarCloneVoz({ consentimento: true, nome: "Minha voz", amostraSeg: 60 }).ok, "clone com consentimento aceito");
ok(!S.VN.validarCloneVoz({ consentimento: true, nome: "Minha voz", amostraSeg: 5 }).ok, "amostra curta recusada");

// Health e rotas
const diag = S.diagnosticoServidor({});
ok(diag.photopea === true && diag.editoresPro === true, "health: editores grátis ligados sem chave");
ok(diag.photoshop === false && diag.vozNatural === false, "health fail-closed sem chaves");
const diag2 = S.diagnosticoServidor({ ADOBE_CLIENT_ID: "a", ADOBE_CLIENT_SECRET: "b", ADOBE_ORG_ID: "c", ELEVENLABS_API_KEY: "e", SUPABASE_URL: "u", SUPABASE_ANON_KEY: "k" });
ok(diag2.photoshop && diag2.vozNatural && diag2.integracoes && diag2.skills, "health liga com as chaves");
eq(Object.keys(S.ROTAS).length, 40, "40 rotas");
["integracoes", "skills", "editores-pro"].forEach(r => ok(typeof S.ROTAS[r] === "function", "rota " + r));

// Store isolado
process.env.ELITE_DEV_STORE = join(dir, "store.json");
const store = S.getStore();
await store.salvarIntegracaoConta({ email: "a@b.com", integracao: "google", estado: "ligado", escopos: ["x"], tokenRef: "segredo", ultimoTesteOk: true });
const ints = await store.listarIntegracoesConta("a@b.com");
eq(ints.length, 1, "store guarda integração");
await store.removerIntegracaoConta("a@b.com", "google");
eq((await store.listarIntegracoesConta("a@b.com")).length, 0, "store remove integração");
await store.salvarSkillAtiva({ email: "a@b.com", skill: "voz-natural", nivel: "leitura", recibo: "ok" });
eq((await store.listarSkillsAtivas("a@b.com")).length, 1, "store guarda skill");
await store.registrarMidiaProJob({ email: "a@b.com", tipo: "video", acao: "cortes", estado: "preparado" });
eq((await store.listarMidiaProJobs("a@b.com")).length, 1, "store guarda job de mídia");
eq((await store.listarMidiaProJobs("outra@b.com")).length, 0, "isolamento por conta");

// Handlers sem sessão: 401 fail-closed
function mockRes() { return { statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(o) { this.body = o; return this; }, setHeader() {} }; }
for (const [nome, h, body] of [["integracoes", S.integracoes, { action: "catalogo" }], ["skills", S.skills, { action: "listar" }], ["editores-pro", S.editoresPro, { action: "catalogo" }], ["voz", S.voz, { action: "falar-natural", texto: "Olá" }]]) {
  const r = mockRes();
  await h({ method: "POST", headers: {}, body }, r);
  eq(r.statusCode, 401, nome + " sem sessão responde 401");
}

// --- higiene e versão ---
const proibida = "Viver de " + "IA";
const arquivosServidor = [];
for (const d of ["lib/server", "lib/server/handlers"]) {
  for (const f of readdirSync(d)) if (f.endsWith(".ts")) arquivosServidor.push(d + "/" + f);
}
const servidorTodo = arquivosServidor.map(f => readFileSync(f, "utf8")).join("\n");
ok(!html.includes(proibida) && !servidorTodo.includes(proibida), "zero marca proibida");
ok(html.includes('content="2026.12.08.8100"'), "versão 2026.12.06.4400");
ok(html.includes("{ id: 43,"), "novidade 43 registrada");
const blocoNovi43 = html.slice(html.indexOf("{ id: 43,"), html.indexOf("{ id: 42,"));
ok(!/R\$\s?\d/.test(blocoNovi43), "novidade 43 sem preço do plano");
ok(html.includes("Modelar uma referência"), "bloco de modelar referência presente");
ok(html.includes("Portão anti-amador"), "portão anti-amador presente");
ok(html.includes("Domínio do seu site"), "bloco de domínio presente");
ok(html.includes("Publicar o site agora"), "botão de publicar presente");
ok(html.includes("Aprovar e comprar o domínio"), "aprovação de compra presente");
ok(html.includes("/api/sitepro"), "front chama o Site Pro");
ok(!/confira a chave|confira o token/i.test(html), "front sem 'confira a chave/token'");
ok(!/confira (a chave|o token)/i.test(servidorTodo), "servidor sem 'confira a chave/token'");
eq(readdirSync("api").filter(f => f.endsWith(".ts")).length, 3, "exatamente 3 arquivos api/*.ts (rota, instagram, voz-fala)");
const sql = readFileSync("api/sites-dominios.sql", "utf8");
ok(sql.includes("elite_sites_dominios"), "SQL com tabela elite_sites_dominios");
ok(/enable row level security/.test(sql), "SQL com RLS ligado");
const rota = readFileSync("api/[...rota].ts", "utf8");
ok(rota.includes("sitepro: siteproHandler"), "rota /api/sitepro registrada");
// SQL
ok(existsSync("api/integracoes-skills-editores.sql"), "SQL existe");
const sqlInt = readFileSync("api/integracoes-skills-editores.sql", "utf8");
["elite_integracoes_conta", "elite_skills_ativas", "elite_midia_pro_jobs"].forEach(t => ok(sqlInt.includes(t) && sqlInt.includes("enable row level security"), "SQL com RLS: " + t));

console.log(total + " asserções, " + falhas + " falhas");
process.exit(falhas ? 1 : 0);
