// Suíte PR 27: Estúdio de Voz e Vídeo com IA.
import fs from "node:fs";
import { execSync, execFileSync } from "node:child_process";

function semJSX(codigo) { return "var React = (typeof React !== \"undefined\" && React) || { createElement: () => null, Fragment: \"Fragment\" };\n" + execFileSync("npx", ["esbuild", "--loader=jsx", "--jsx=transform", "--log-level=error"], { input: codigo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); }

let passou = 0, falhou = 0;
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; console.log("FALHOU:", nome); } }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8") + "\n" + fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8"); // 5500: fonte do app fora do index
ok(html.includes('content="2026.12.08.7700"'), "versão 2026.12.06.4100");
ok(html.includes("{ id: 44,"), "novidade 44 registrada");
ok(!/R\$\s?\d/.test(html.slice(html.indexOf("{ id: 44,"), html.indexOf("{ id: 43,"))), "novidade 44 sem preço");
ok(html.includes('id="sec-estudio-voz"'), "seção do Estúdio existe");
ok(html.includes("EstudioVozVideo"), "componente do Estúdio existe");
ok(!html.includes("edicao-mac"), "Em breve de edição no Mac saiu (o editor existe no navegador)");
ok(html.includes("Vídeo pesado montado fora do seu aparelho"), "Em breve honesto: renderização pesada na nuvem");
const sqlMidia = fs.readFileSync(new URL("../api/midia-projetos.sql", import.meta.url), "utf8");
ok(sqlMidia.includes("enable row level security"), "SQL de projetos: RLS ligado");
ok(!/create policy/i.test(sqlMidia), "SQL de projetos: sem policy pública");

function extrai(inicio, fim) {
  const i = html.indexOf(inicio), f = html.indexOf(fim);
  if (i < 0 || f <= i) throw new Error("bloco não encontrado: " + inicio);
  return html.slice(i, f);
}
const blocoPuro = [
  extrai("function semAcento", "function rotearPedido"),
  extrai("const ROTAS_PEDIDO = [", "function rotearPedido"),
  extrai("function rotearPedido", "function recomendacoesConfiguracao"),
  extrai("// ===== PR 27: Estúdio de Voz e Vídeo com IA", "const NOVIDADES = ["),
].join("\n");
const P = new Function("function vocabNicho() { return { sinonimosAgenda: [] }; }\nfunction perfilNegocioCompleto() { return { pct: 100, faltantes: [] }; }\n" + semJSX(blocoPuro) + "; return { ESTILOS_VOZ_FRONT, estiloVozFront, validarVideoEstudio, FORMATOS_EXPORTACAO, formatoExportacao, ESTILOS_LEGENDA, estiloLegendaPorId, limparPalavrasVideo, montarLegendas, tempoLegenda, gerarSRT, gerarVTT, sugerirCortesVideo, segmentosAposCortes, ganhoTrilhaEm, planoPedacosTranscricao, juntarPalavrasPedacos, classificarPedidoVoz, interpretarComandoEditor, normVozEstudio, respostaFaladaEstudio, rotearPedido, LIMITE_VIDEO_SEG, LIMITE_VIDEO_BYTES };")();

// Portões de vídeo
eq(P.validarVideoEstudio(299, 1000000).ok, true, "vídeo de 299s passa");
eq(P.validarVideoEstudio(301, 1000000).ok, false, "vídeo de 301s barra");
ok(P.validarVideoEstudio(301, 1000000).erro.includes("5 minutos"), "mensagem do limite fala dos 5 minutos");
eq(P.validarVideoEstudio(60, P.LIMITE_VIDEO_BYTES + 1).ok, false, "arquivo acima do limite barra");
eq(P.LIMITE_VIDEO_SEG, 300, "limite de 5 minutos");

// Legendas a partir de transcrição com tempos
const fala = [
  { palavra: "Oi", inicio: 0.1, fim: 0.4 }, { palavra: "pessoal", inicio: 0.45, fim: 0.8 },
  { palavra: "hoje", inicio: 0.85, fim: 1.1 }, { palavra: "tem", inicio: 1.15, fim: 1.3 },
  { palavra: "novidade", inicio: 1.35, fim: 1.9 }, { palavra: "boa", inicio: 1.95, fim: 2.2 },
  { palavra: "demais", inicio: 2.25, fim: 2.6 }, { palavra: "confere", inicio: 4.5, fim: 4.9 },
  { palavra: "aqui", inicio: 4.95, fim: 5.2 },
];
const legendas = P.montarLegendas(fala);
eq(legendas.length, 3, "legendas: 6 palavras, pausa de 1.9s quebra");
eq(legendas[0].texto, "Oi pessoal hoje tem novidade boa", "primeira legenda junta 6 palavras");
eq(legendas[0].inicio, 0.1, "legenda começa na primeira palavra");
eq(legendas[2].texto, "confere aqui", "depois da pausa, legenda nova");
ok(P.montarLegendas([]).length === 0, "sem palavras, sem legenda");
const srt = P.gerarSRT(legendas);
ok(srt.includes("00:00:00,100 --> 00:00:02,200"), "SRT: tempo com vírgula");
ok(srt.includes("Oi pessoal hoje tem novidade boa"), "SRT: texto da legenda");
const vtt = P.gerarVTT(legendas);
ok(vtt.startsWith("WEBVTT"), "VTT: cabeçalho");
ok(vtt.includes("00:00:00.100 --> 00:00:02.200"), "VTT: tempo com ponto");
eq(P.tempoLegenda(3661.5, ","), "01:01:01,500", "tempoLegenda formata hora");

// Estilos de legenda e formatos
eq(P.ESTILOS_LEGENDA.length, 4, "quatro estilos de legenda");
eq(P.estiloLegendaPorId("palavra").destaque, "#D4AF37", "estilo palavra destaca em dourado");
eq(P.estiloLegendaPorId("inexistente").id, "classica", "estilo desconhecido cai no clássico");
eq(P.formatoExportacao("9:16").largura, 720, "9:16 tem 720 de largura");
eq(P.formatoExportacao("1:1").altura, 1080, "1:1 tem 1080 de altura");
eq(P.formatoExportacao("4:5").altura, 1350, "4:5 tem 1350 de altura");
eq(P.formatoExportacao("nada").id, "9:16", "formato desconhecido cai no vertical");

// Cortes sugeridos
const cortes = P.sugerirCortesVideo(fala);
eq(cortes.length, 1, "um silêncio longo vira um corte");
eq(cortes[0].inicio, 2.75, "corte começa depois da respiração");
ok(cortes[0].motivo.includes("silêncio"), "motivo do corte é silêncio");
const comRep = [
  { palavra: "vem", inicio: 0, fim: 0.3 }, { palavra: "vem", inicio: 0.4, fim: 0.7 }, { palavra: "conferir", inicio: 0.8, fim: 1.2 },
];
const cortesRep = P.sugerirCortesVideo(comRep);
eq(cortesRep.length, 1, "palavra repetida vira corte");
ok(cortesRep[0].motivo.includes("repetida"), "motivo do corte é repetição");
const segmentos = P.segmentosAposCortes(10, [{ inicio: 3, fim: 5 }]);
eq(segmentos.length, 2, "corte divide em dois segmentos");
eq(segmentos[1].inicio, 5, "segundo segmento começa no fim do corte");
eq(P.segmentosAposCortes(10, []).length, 1, "sem cortes, um segmento só");

// Trilha com ducking
eq(P.ganhoTrilhaEm(1.0, fala, 0.25), 0.045, "durante a fala a trilha cai para 18% do volume");
eq(P.ganhoTrilhaEm(3.5, fala, 0.25), 0.25, "no silêncio a trilha volta ao volume cheio");

// Pedaços de transcrição
const pedacos = P.planoPedacosTranscricao(180);
eq(pedacos.length, 4, "3 minutos viram 4 pedaços de até 55s");
eq(pedacos[3].fim, 180, "último pedaço fecha no fim do vídeo");
const juntadas = P.juntarPalavrasPedacos([
  { inicio: 0, palavras: [{ palavra: "oi", inicio: 0.1, fim: 0.3 }] },
  { inicio: 55, palavras: [{ palavra: "tchau", inicio: 1, fim: 1.4 }] },
]);
eq(juntadas[1].inicio, 56, "pedaço desloca os tempos para o vídeo inteiro");

// Voz: estilos e pedidos
eq(P.ESTILOS_VOZ_FRONT.length, 6, "seis estilos de voz");
eq(P.estiloVozFront("locutor").tom, 0.85, "locutor tem tom grave");
eq(P.estiloVozFront("nada").id, "natural", "estilo desconhecido cai no natural");
eq(P.classificarPedidoVoz("cria uma foto de um bolo de chocolate").tipo, "criar-foto", "pedido de foto roteado");
eq(P.classificarPedidoVoz("faz um vídeo de um cachorro correndo").tipo, "criar-video", "pedido de vídeo roteado");
eq(P.classificarPedidoVoz("corta o silêncio do vídeo").tipo, "editar-video", "pedido de edição roteado");
eq(P.classificarPedidoVoz("como estão minhas vendas?").tipo, "conversa", "pergunta vira conversa");
const cmd = P.interpretarComandoEditor("legenda grande, por favor");
eq(cmd.acao, "estilo-legenda", "comando de legenda grande entendido");
eq(cmd.estilo, "grande", "comando escolhe o estilo grande");
eq(P.interpretarComandoEditor("troca a música").acao, "trocar-musica", "comando de música entendido");
eq(P.interpretarComandoEditor("corta os silêncios").acao, "aplicar-cortes", "comando de cortes entendido");
eq(P.interpretarComandoEditor("formato vertical").formato, "9:16", "comando de formato vertical");
eq(P.interpretarComandoEditor("exporta").acao, "exportar", "comando de exportar entendido");
eq(P.interpretarComandoEditor("faz um bolo"), null, "comando estranho não vira ação");
const rota = P.rotearPedido("quero editar o video com legenda", {});
eq(rota.encaixa, true, "roteador encaixa edição no Estúdio");
eq(rota.sec, "sec-estudio-voz", "rota aponta para a seção do Estúdio");
const resp = P.respostaFaladaEstudio("cria uma foto de um bolo", rota, { tipo: "criar-foto" });
ok(resp.includes("custo"), "resposta falada declara custo antes de gerar");

// normVozEstudio
const cfg = P.normVozEstudio({ estiloVoz: "locutor", responderFalando: false, projetos: [{ id: "a", titulo: "Vídeo", duracaoSeg: 30, palavras: fala, cortes: [{ inicio: 1, fim: 2, motivo: "x" }], musica: { url: "https://x", volume: 0.3 } }, { sem: "id" }] });
eq(cfg.estiloVoz, "locutor", "voz escolhida guardada");
eq(cfg.responderFalando, false, "responder falando desligado guardado");
eq(cfg.projetos.length, 1, "projeto sem id é descartado");
eq(cfg.projetos[0].palavras.length, fala.length, "palavras do projeto guardadas");
eq(P.normVozEstudio({ estiloVoz: "xyz" }).estiloVoz, "natural", "estilo inválido cai no natural");
eq(P.normVozEstudio(null).responderFalando, true, "padrão: responde falando");

// Servidor: escada de voz e projetos
execSync("npx esbuild lib/server/tts.ts lib/server/handlers/voz-estudio.ts lib/server/handlers/midia-projetos.ts lib/server/handlers/health.ts --bundle --platform=node --format=esm --outdir=test/_tmp_pr27", { stdio: "pipe" });
const tts = await import("./_tmp_pr27/tts.js");
const vozHandler = await import("./_tmp_pr27/handlers/voz-estudio.js");
const midiaHandler = await import("./_tmp_pr27/handlers/midia-projetos.js");
const health = await import("./_tmp_pr27/handlers/health.js");

eq(tts.ESTILOS_VOZ.length, 6, "servidor: seis estilos de voz");
eq(tts.estiloVozPorId("narrador").openai, "nova", "voz unica: narrador usa a mesma voz do sistema no OpenAI");
eq(tts.escadaVoz({}).length, 5, "escada tem cinco degraus");
eq(tts.provedorVozAtivo({}).id, "navegador", "sem chaves, a voz ativa é o navegador");
eq(tts.provedorVozAtivo({ OPENAI_API_KEY: "x" }).id, "openai", "com OpenAI, OpenAI lidera");
eq(tts.provedorVozAtivo({ ELEVENLABS_API_KEY: "x", OPENAI_API_KEY: "y" }).id, "elevenlabs", "ElevenLabs lidera quando presente");
eq(tts.provedorVozAtivo({ GEMINI_API_KEY: "x" }).id, "gemini", "com Gemini, Gemini lidera");
eq(tts.provedorVozAtivo({ DASHSCOPE_API_KEY: "x" }).id, "qwen", "com Qwen, Qwen lidera");
ok(tts.custoEstimadoVoz("x".repeat(1000), tts.provedorVozAtivo({ OPENAI_API_KEY: "x" })).custoUSD === 0.015, "custo OpenAI por mil caracteres");
eq(tts.validarPedidoFala("x".repeat(2500), "natural").ok, false, "texto gigante de fala barra");
eq(tts.validarPedidoFala("oi", "natural").ok, true, "texto curto de fala passa");
const corpoEL = tts.montarCorpoElevenLabs("olá", tts.estiloVozPorId("comercial"));
eq(corpoEL.model_id, "eleven_multilingual_v2", "ElevenLabs usa o modelo multilíngue");
const audioGem = tts.extrairAudioGemini({ candidates: [{ content: { parts: [{ inlineData: { data: "QUJD", mimeType: "audio/L16" } }] } }] });
eq(audioGem.audioBase64, "QUJD", "Gemini: áudio extraído da resposta");
ok(tts.frasePreviaVoz(tts.estiloVozPorId("natural"), "Loja Bela").includes("Loja Bela"), "prévia fala o nome da empresa");
ok(!/\b(chave|token|saldo|api key)\b/i.test(tts.frasePreviaVoz(tts.estiloVozPorId("natural"), "X")), "prévia sem termo técnico");

const limpo = midiaHandler.limparProjetoMidia({ id: "abc", titulo: "Vídeo", duracaoSeg: 400, formato: "9:16", estiloLegenda: "palavra", palavras: fala, cortes: [{ inicio: 1, fim: 2 }], musica: { url: "https://x", volume: 2 }, segredo: "nao" }, "dona@loja.com");
eq(limpo.duracaoSeg, 400, "projeto: duração guardada como veio (o limite de 5 min é aplicado na entrada do vídeo)");
eq(limpo.musica.volume, 1, "projeto: volume limitado");
eq(limpo.segredo, undefined, "projeto: campo estranho fora");
eq(midiaHandler.limparProjetoMidia({ titulo: "sem id" }, "dona@loja.com"), null, "projeto sem id é recusado");

const h = health.diagnosticoServidor({ DEEPGRAM_API_KEY: "x" });
eq(h.estudioVoz, true, "health: estúdio ligado com transcrição");
eq(h.vozIA, true, "health: voz do sistema ligada sem provedor pago");
eq(health.diagnosticoServidor({ OPENAI_API_KEY: "x" }).vozIA, true, "health: OpenAI liga a voz premium");
eq(health.diagnosticoServidor({ ELEVENLABS_API_KEY: "x" }).vozIA, true, "health: ElevenLabs liga a voz premium");
eq(health.diagnosticoServidor({}).estudioVoz, false, "health: sem transcrição, estúdio desligado");

// Handlers sem sessão: fail-closed (401), nunca vazam nem quebram
function reqRes(corpo) {
  const res = { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; }, setHeader() {} };
  return [{ method: "POST", headers: {}, body: corpo }, res];
}
let [req1, res1] = reqRes({ action: "falar", texto: "Olá, tudo bem?", estilo: "natural" });
await vozHandler.default(req1, res1);
eq(res1.statusCode, 401, "voz: sem sessão, 401 (fail-closed)");
let [req5, res5] = reqRes({ action: "salvar", projeto: { id: "p1", titulo: "Vídeo", duracaoSeg: 30 } });
await midiaHandler.default(req5, res5);
eq(res5.statusCode, 401, "projetos: sem sessão, 401 (fail-closed)");
let [req7, res7] = reqRes({ action: "listar" });
await midiaHandler.default(req7, res7);
eq(res7.statusCode, 401, "projetos: listar sem sessão, 401");

console.log("PR27: " + passou + " passaram, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
