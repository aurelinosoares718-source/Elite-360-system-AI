// PR49 (4300): defeitos da prova ao vivo de 2026-12-07 09:42.
// 1. Gemini 404 nos dois modelos 2.5 sem causa visivel. Correcao:
//    autodiagnostico com lista de modelos da chave, erro saneado no
//    health, combinacao versao+modelo verificada e guardada, campo
//    rejeitado (thinkingConfig/systemInstruction) sai do pedido.
// 2. Mercado aceitava noticia negativa com vocabulario do nicho na
//    descricao. Correcao: barreira de negativos, vocabulario do
//    subnicho exigido e ordem por relevancia antes de views.
// 3. Post perdeu hashtags e TEXTO DA ARTE (formatador aparava ate a
//    ultima frase com ponto) e a arte cortava no meio da palavra.
//    Correcao: post estruturado fora do formatador, estrutura
//    garantida e arte medida com fonte que encolhe ate caber.
// 4. Gramatica: "sem resposta), Com o contexto". Correcao: ponto e
//    maiuscula na juncao.
// 5. Uma frase no guiado levava o aviso colado depois da frase.
//    Correcao: aviso separado (avisoGuiado) vira selo na tela.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
const health = readFileSync("lib/server/handlers/health.ts", "utf8");
const outliers = readFileSync("lib/server/handlers/outliers.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.8400"') && html.includes('{ id: 59, v: "2026.12.06.4400"'), "versao 4400 e novidade 59");
ok(llm.includes("autodiagnosticoGemini") && llm.includes("listarModelosGemini") && llm.includes("urlGemini") && llm.includes("sanitizarErroGemini"), "autodiagnostico do Gemini no servidor");
ok(llm.includes("registrarComboGeminiVerificado") && llm.includes("invalidarComboGemini") && llm.includes("campoRejeitadoGemini"), "combinacao verificada guardada e campo rejeitado detectado");
ok(health.includes("llmUltimoErro") && health.includes("geminiComboVerificado") && health.includes("geminiDiagnostico") && health.includes("diag=ia"), "health expoe erro saneado e autodiagnostico");
ok(outliers.includes("avaliarVideoMercado") && outliers.includes("sinalNegativoMercado") && outliers.includes("VOCAB_SUBNICHO_MERCADO"), "mercado com barreira de negativos e vocabulario do subnicho");
ok(html.includes("garantirEstruturaPost") && html.includes("apararPalavras") && html.includes("quebrarMedida"), "post garantido e arte medida na tela");
ok(html.includes("avisoGuiado") && html.includes('avisoGuiado: "Resposta guiada, pronta para revisar"'), "uma frase no guiado sem aviso colado");
ok(!html.includes('sem resposta), " + atracao') && html.includes('sem resposta). " + atracao.charAt(0).toUpperCase()'), "gramatica da juncao corrigida");
ok(html.includes("FORMATO DO POST: entregue o post completo"), "prompt do post pede estrutura completa");

// ---------- Comportamento: provedor simulado ----------
mkdirSync("/tmp/pr49build", { recursive: true });
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts lib/server/handlers/outliers.ts lib/server/auth.ts lib/server/http.ts --module commonjs --target es2022 --outDir /tmp/pr49build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr49build/llm.js");
const out = await import("/tmp/pr49build/handlers/outliers.js");
const env = { GEMINI_API_KEY: "chave-teste" };
function resp(status, corpo) { return { ok: status >= 200 && status < 300, status, json: async () => corpo }; }
const corpoOk = { candidates: [{ content: { parts: [{ text: "ok" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } };
const listaModelos = { models: [
  { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-3.5-flash", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-embedding-001", supportedGenerationMethods: ["embedContent"] },
  { name: "models/gemini-2.5-flash-image", supportedGenerationMethods: ["generateContent"] },
] };

// URL nas duas formas de nome e nas duas versoes
ok(mod.urlGemini("v1", "models/gemini-2.5-flash", "generateContent") === "https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent", "url v1 com prefixo models/");
ok(mod.urlGemini("v1beta", "gemini-2.5-flash", "generateContent") === "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", "url v1beta sem prefixo");

// erro saneado nunca carrega material de chave
const erroSujo = mod.sanitizarErroGemini(404, { error: { status: "NOT_FOUND", message: "models/gemini-2.5-flash is not found for API version v1beta (key AIzaSyExemploDeChave123456789)" } }, "gemini-2.5-flash", "v1beta");
ok(erroSujo.codigo === "NOT_FOUND" && erroSujo.mensagem.includes("not found") && !erroSujo.mensagem.includes("AIza"), "erro saneado: codigo e mensagem sem chave");

// lista da chave decide a ordem: flash antes de pro, embedding e imagem fora
const ordenados = mod.ordenarModelosGeminiVerificados(mod.interpretarListaModelosGemini(listaModelos), env, "padrao");
ok(ordenados[0] === "gemini-3.5-flash" && !ordenados.includes("gemini-2.5-flash") && !ordenados.includes("gemini-embedding-001") && !ordenados.includes("gemini-2.5-flash-image"), "ordem pela lista da chave, 2.5 fora: " + ordenados.join(","));

// autodiagnostico: v1beta 404, v1 responde; combinacao guardada e a v1
let diag = await mod.autodiagnosticoGemini(env, async (url) => {
  const u = String(url);
  if (u.includes("/models?")) return resp(200, listaModelos);
  if (u.includes("/v1beta/")) return resp(404, { error: { status: "NOT_FOUND", message: "models/gemini-2.5-flash is not found for API version v1beta, or is not supported for generateContent. Call ListModels to see the list of available models." } });
  return resp(200, corpoOk);
}, { forcar: true });
ok(diag.verificado && diag.verificado.modelo === "gemini-3.5-flash" && diag.verificado.versao === "v1", "autodiagnostico verifica v1 quando v1beta da 404");
ok(diag.tentativas.some((t) => t.status === 404 && t.codigo === "NOT_FOUND"), "tentativas guardam o 404 com codigo");
ok(mod.comboGeminiVerificado() && mod.comboGeminiVerificado().versao === "v1", "combinacao verificada guardada");
ok(diag.modelosDisponiveis.includes("gemini-3.5-flash"), "diagnostico lista os modelos da chave");

// campo rejeitado: thinkingConfig sai do pedido e a chamada passa
ok(mod.campoRejeitadoGemini({ mensagem: "thinkingConfig is not supported for this model" }) === "raciocinio", "detecta thinkingConfig rejeitado");
ok(mod.campoRejeitadoGemini({ mensagem: "systemInstruction is not supported" }) === "sistema", "detecta systemInstruction rejeitada");
let r = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, async (url, init) => {
  const u = String(url);
  if (u.includes("/models?")) return resp(200, listaModelos);
  const corpo = JSON.parse(String(init.body || "{}"));
  if (corpo.generationConfig && corpo.generationConfig.thinkingConfig) return resp(400, { error: { status: "INVALID_ARGUMENT", message: "thinkingConfig is not supported for this model" } });
  return resp(200, { candidates: [{ content: { parts: [{ text: "Resposta sem campo rejeitado." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 5 } });
});
ok(r.texto === "Resposta sem campo rejeitado.", "400 de thinkingConfig: repete sem o campo e responde");

// 404 em tudo: motivo pedido, erro exato visivel, nenhum verificado
const mock404 = async (url) => {
  const u = String(url);
  if (u.includes("/models?")) return resp(200, listaModelos);
  return resp(404, { error: { status: "NOT_FOUND", message: "models/gemini-2.5-flash is not found for API version v1beta, or is not supported for generateContent." } });
};
r = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, mock404);
ok(!r.texto && r.motivo === "gemini_pedido", "404 geral cai para o guiado com motivo pedido");
ok(mod.ultimoErroGemini().codigo === "NOT_FOUND" && mod.ultimoErroGemini().mensagem.includes("not found"), "ultimo erro exato guardado para o health");
diag = await mod.autodiagnosticoGemini(env, mock404, { forcar: true });
ok(diag.verificado === null && diag.tentativas.length >= 2, "autodiagnostico sem verificado quando tudo da 404");

// ---------- Comportamento: mercado ----------
ok(out.avaliarVideoMercado("Falsos cirurgiões presos em operação policial", "implante dentario barato", "implante dentário", [], "dentista").motivo === "negativo", "noticia negativa nunca entra, mesmo citando o nicho");
ok(out.avaliarVideoMercado("Implante dentário: como funciona a cirurgia", "", "implante dentário", [], "dentista").ok, "video do subnicho no titulo passa");
ok(!out.avaliarVideoMercado("Rotina de skincare barata", "no fim falo de implante", "implante dentário", [], "dentista").ok, "um acerto solto na descricao nao e sinal");
ok(out.avaliarVideoMercado("Odontologia moderna: prótese sobre implante", "guia de mastigacao", "implante dentário", [], "dentista").ok, "vocabulario do subnicho (odontologia, protese) passa");
const notaTitulo = out.avaliarVideoMercado("Implante dentário sem dor", "", "implante dentário", [], "dentista").score;
const notaDescricao = out.avaliarVideoMercado("Guia completo para você", "implante dentario explicado", "implante dentário", [], "dentista").score;
ok(notaTitulo > notaDescricao, "relevancia: titulo pesa mais que descricao");
ok(out.sinalNegativoMercado("Escândalo: clínica de estética investigada", ""), "escandalo barrado");
ok(!out.sinalNegativoMercado("Implante dentário sem dor: guia completo", ""), "conteudo legitimo nao e negativo");

// ---------- Comportamento: tela (post, arte, frase, gramatica) ----------
function extraiFn(fonte, nome) {
  let i = fonte.indexOf("function " + nome + "(");
  if (i < 0) i = fonte.indexOf("const " + nome + " =");
  if (i < 0) return "";
  let prof = 0, j = fonte.indexOf("{", i);
  for (let k = j; k < fonte.length; k++) { if (fonte[k] === "{") prof++; if (fonte[k] === "}") { prof--; if (!prof) return fonte.slice(i, k + 1); } }
  return "";
}
const nomes = ["semAcento", "vocabNicho", "pacoteComandoNicho", "honrarFormatoPedido", "fraseUnicaValida", "frasesContextoMarketing", "contextoMarketingConta", "normNegocio", "respostaGuiadaInteligente", "numerosContaIA", "detectarQuedaReceita", "sinaisMercadoDaConta", "recomendacoesConfiguracao", "compararMetricasGoogle", "alertasLeads", "normLeads", "normVendas", "hojeISO", "clienteIdealDaConta", "postGuiadoEspecifico", "vocabPorTexto", "arteDoPacote", "apararPalavras", "textoArteDoPost", "garantirEstruturaPost", "sinalNegativoMercado", "normAgentes", "ROT", "VOCAB_TIPO", "ofertaParaUGC", "montarOferta", "numPos", "contextoOfertaUGC", "perfilNegocioCompleto", "explicarConceito", "ehPerguntaConceitual", "respostaDiretaUmaFrase"];
let codigo = "";
for (const n of nomes) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
const iFmt = html.indexOf("function formatarAcaoPrimeiro");
codigo += html.slice(iFmt, html.indexOf("function honrarFormatoPedido", iFmt)) + "\n";
const fatia = (inicio, fim) => { const i = html.indexOf(inicio); return i >= 0 ? html.slice(i, html.indexOf(fim, i) + fim.length) + "\n" : ""; };
codigo += fatia("const VOCAB_SUBNICHO", "];");
codigo += fatia("const PACOTES_COMANDO_TIPO", "};");
codigo += fatia("const PACOTES_COMANDO_SUBNICHO", "};");
codigo += fatia("const CONCEITOS_GOVERNANCA", "};");
codigo += fatia("const TERMOS_NEGATIVOS_MERCADO", "];");
// 4600: garantirEstruturaPost e postGuiadoEspecifico usam os
// filtros novos (hashtags, rotulos, instrucao vazada).
codigo += fatia("const VERBOS_INSTRUCAO", "]);");
codigo += fatia("const MARCADORES_META", "];");
codigo += fatia("const OBJETOS_META", "];");
for (const n of ["primeiraPalavraInstrucao", "dividirFrasesInstrucao", "sentencaInstrucaoVazada", "temInstrucaoVazada", "removerInstrucoesVazadas", "normalizarRotulosPost", "normalizarHashtags", "hashtagsComEspaco", "respostaObjecaoPaciente"]) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
writeFileSync("/tmp/pr49-tela.mjs", codigo + "\nexport { formatarAcaoPrimeiro, garantirEstruturaPost, apararPalavras, textoArteDoPost, sinalNegativoMercado, respostaGuiadaInteligente };\n");
try {
  const tela = await import("/tmp/pr49-tela.mjs");
  const postCompleto = "Post pronto para revisar:\n\nGANCHO: Dentadura soltando na hora de comer?\n\nLEGENDA:\nNa avaliação, a gente examina e explica cada etapa.\n\nChame no WhatsApp para agendar.\n\n#implantedentario #odontologia\n\nTEXTO DA ARTE: Volte a sorrir sem medo";
  const formatado = tela.formatarAcaoPrimeiro(postCompleto);
  ok(formatado.includes("#implantedentario") && formatado.includes("TEXTO DA ARTE: Volte a sorrir sem medo"), "formatador preserva hashtags e texto da arte");
  ok(!formatado.includes("Próximo passo: me diga"), "formatador nao suja o post com proximo passo generico");
  const conta = { perfil: { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste", negocio: { posicionamento: "implante premium com triagem antes do WhatsApp", briefing: { provas: "avaliação com tomografia e plano em etapas" } } }, vendas: [], leads: [] };
  const restaurado = tela.garantirEstruturaPost("GANCHO: Volte a mastigar sem medo.\n\nLEGENDA:\nCada etapa é explicada antes de você decidir.\n\nChame no WhatsApp para agendar.", "Cria um post de implante dentário", conta);
  ok(/(^|\n)\s*#[a-z0-9_]/i.test(restaurado) && restaurado.includes("TEXTO DA ARTE:"), "estrutura do post restaurada: hashtags e texto da arte");
  ok(tela.apararPalavras("O implante devolve a mordida firme e o sorriso", 24) === "O implante devolve a", "corte de arte respeita a palavra inteira");
  ok(tela.textoArteDoPost("GANCHO: O implante devolve a mordida firme para comer sem medo todos os dias") === "O implante devolve a mordida firme para comer sem medo todos os dias", "texto da arte longo inteiro, sem corte (4500)");
  ok(tela.sinalNegativoMercado("Falsos cirurgiões de implante presos") && !tela.sinalNegativoMercado("Implante dentário sem dor"), "barreira de negativos na tela");
  const geral = tela.respostaGuiadaInteligente("Como atraio mais pacientes esse mês?", conta, null);
  ok(!geral.includes("sem resposta), Com") && geral.includes("sem resposta). Com o seu posicionamento"), "gramatica: ponto e maiuscula na juncao do contexto");
} catch (e) {
  ok(false, "tela executavel: " + String(e && e.message || e).slice(0, 160));
}

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
