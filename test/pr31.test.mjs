// PR 31: microfone que funciona, voz que nunca fica muda, foto que chega
// ao editor, numeros na porta e auditoria dos fluxos principais.
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8") + "\n" + readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8"); // 5500: fonte do app fora do index
let pass = 0, fail = 0;
function ok(cond, nome) { if (cond) { pass++; console.log("  ok  " + nome); } else { fail++; console.log("FALHOU  " + nome); } }
function eq(a, b, nome) { ok(a === b, nome + " (" + JSON.stringify(a) + " === " + JSON.stringify(b) + ")"); }
function extraiFuncao(nome) {
  const i = html.indexOf("function " + nome + "(");
  if (i < 0) throw new Error("função não encontrada: " + nome);
  let prof = 0, j = i;
  for (; j < html.length; j++) { if (html[j] === "{") prof++; else if (html[j] === "}") { prof--; if (prof === 0) { j++; break; } } }
  return html.slice(i, j);
}
function extrai(inicio, fim) { const a = html.indexOf(inicio); const b = html.indexOf(fim, a); if (a < 0 || b < 0) throw new Error("extrai falhou: " + inicio); return html.slice(a, b); }

const deps = [
  extrai("const hojeISO =", "const fmtData"),
  extraiFuncao("semAcento"),
  extraiFuncao("detectarNavegadorMic"),
  extraiFuncao("orientacaoMicrofone"),
  extraiFuncao("mensagemErroMicrofone"),
  extraiFuncao("classificarFalhaDitado"),
  extraiFuncao("escolherMimeAudio"),
  extraiFuncao("escolherMimeVideo"),
  extraiFuncao("estrategiaMicrofone"),
  extraiFuncao("resolverFalaPremium"),
  extraiFuncao("classificarAutotesteVoz"),
  extraiFuncao("numerosDoDia"),
  extraiFuncao("intencaoEditarFoto"),
  extraiFuncao("intencaoChat"),
  extraiFuncao("planoEdicaoFoto"),
  extraiFuncao("mensagemErroEditor"),
  extraiFuncao("guiaOperacaoEditor"),
  extraiFuncao("dimensoesReduzidas"),
  extraiFuncao("calcularRecorte"),
  extraiFuncao("aprovacaoSofiaFoto"),
  extraiFuncao("classificarAnexo"),
  extraiFuncao("urlPhotopeaFront"),
  extrai("const tipoDeNicho =", "function nichoDoUsuario"),
  extraiFuncao("vocabNicho"),
  extrai("const ROT = {", "const RotCtx"),
  extrai("const PACOTES_COMANDO_TIPO = {", "function sinaisMercadoDaConta"),
  extraiFuncao("pacoteComandoNicho"),
  extraiFuncao("arteDoPacote"),
  extraiFuncao("apararPalavras"),
  extraiFuncao("textoArteDoPost"),
  extraiFuncao("textoArteInline"),
  extraiFuncao("roteiroVideoInline"),
  extraiFuncao("resumoSiteInline"),
  extraiFuncao("avaliarAnexoGrande"),
  extraiFuncao("textoDeStreamsPdf"),
  extraiFuncao("proximoEstadoDitado"),
].join("\n");
const fabrica = new Function(deps + "\nreturn { proximoEstadoDitado, textoArteInline, roteiroVideoInline, resumoSiteInline, avaliarAnexoGrande, textoDeStreamsPdf, detectarNavegadorMic, orientacaoMicrofone, mensagemErroMicrofone, classificarFalhaDitado, escolherMimeAudio, escolherMimeVideo, estrategiaMicrofone, resolverFalaPremium, classificarAutotesteVoz, numerosDoDia, intencaoEditarFoto, intencaoChat, planoEdicaoFoto, mensagemErroEditor, guiaOperacaoEditor, dimensoesReduzidas, calcularRecorte, aprovacaoSofiaFoto, classificarAnexo, urlPhotopeaFront };");
const F = fabrica();

// ---- deteccao de navegador ----
eq(F.detectarNavegadorMic("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"), "safari-ios", "iPhone Safari detectado");
eq(F.detectarNavegadorMic("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/120.0 Mobile/15E148 Safari/604.1"), "chrome-ios", "Chrome no iPhone detectado");
eq(F.detectarNavegadorMic("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120.0 Safari/537.36"), "chrome", "Chrome desktop detectado");
eq(F.detectarNavegadorMic("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Instagram 300.0.0.0"), "inapp", "navegador do Instagram detectado");
eq(F.detectarNavegadorMic("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 SamsungBrowser/23.0"), "android", "Android detectado");
ok(F.orientacaoMicrofone("safari-ios").join(" ").includes("Ajustes do iPhone"), "orientação iOS manda para Ajustes > Safari > Microfone");
ok(F.orientacaoMicrofone("chrome").join(" ").includes("cadeado"), "orientação Chrome manda para o cadeado");
ok(F.orientacaoMicrofone("inapp").join(" ").includes("Abrir no Safari"), "orientação in-app manda abrir no Safari/Chrome");

// ---- taxonomia de erros do microfone ----
for (const [cod, trecho] of [["NotAllowedError", "bloqueado"], ["NotFoundError", "Não encontrei"], ["NotReadableError", "ocupado"], ["SecurityError", "endereço"], ["sem-suporte", "não grava"], ["sem-audio", "Não ouvi"]]) {
  const m = F.mensagemErroMicrofone(cod, "safari-ios");
  ok(m.titulo.includes(trecho) && m.passos.length >= 2 && m.tentarDeNovo, "erro " + cod + " tem título, passos e tentar de novo");
}
ok(F.mensagemErroMicrofone("NotAllowedError", "safari-ios").passos.join(" ").includes("Microfone e escolha Permitir"), "negado no iPhone explica o caminho exato");
eq(F.mensagemErroMicrofone("aborted", "chrome").tentarDeNovo, false, "abortado não vira erro na tela");

// ---- ditado: falha cai para o gravador ----
eq(F.classificarFalhaDitado("not-allowed").cairParaGravador, true, "ditado sem permissão cai para o gravador");
eq(F.classificarFalhaDitado("network").cairParaGravador, true, "ditado sem rede cai para o gravador");
eq(F.classificarFalhaDitado("audio-capture").cairParaGravador, true, "ditado sem captura cai para o gravador");
eq(F.classificarFalhaDitado("no-speech").codigoMic, "sem-audio", "silêncio vira mensagem de não ouvi");

// ---- mime por plataforma ----
const suportaTudo = () => true;
eq(F.escolherMimeAudio(suportaTudo, "safari-ios"), "audio/mp4", "iPhone grava em audio/mp4 (o que a transcrição aceita)");
eq(F.escolherMimeAudio(suportaTudo, "chrome"), "audio/webm;codecs=opus", "Chrome grava em webm/opus");
eq(F.escolherMimeAudio((m) => m === "audio/webm", "safari-ios"), "audio/webm", "sem mp4, usa o suportado");
eq(F.escolherMimeVideo(suportaTudo, "safari-ios"), "video/mp4", "vídeo no iPhone em mp4");

// ---- estrategia ----
eq(F.estrategiaMicrofone({ navegador: "safari-ios", temSR: true, temGravador: true, seguro: true }).caminho, "gravador", "iPhone usa gravador (ditado falha após a permissão)");
eq(F.estrategiaMicrofone({ navegador: "chrome", temSR: true, temGravador: true, seguro: true }).caminho, "ditado", "Chrome usa ditado com reserva");
eq(F.estrategiaMicrofone({ navegador: "chrome", temSR: true, temGravador: true, seguro: true }).reserva, true, "ditado no Chrome tem reserva de gravador");
eq(F.estrategiaMicrofone({ navegador: "inapp", temSR: false, temGravador: false, seguro: true }).caminho, "nenhum", "in-app sem gravador orienta abrir no navegador");
eq(F.estrategiaMicrofone({ navegador: "chrome", temSR: true, temGravador: true, seguro: false }).codigo, "inseguro", "contexto inseguro é diagnosticado");

// ---- voz: resolucao da resposta premium (a causa do silencio) ----
const rOk = F.resolverFalaPremium({ ok: true, j: { audioBase64: "QUJD", mime: "audio/mpeg" } });
ok(rOk.tocar && rOk.src.startsWith("data:audio/mpeg;base64,QUJD"), "resposta premium vira áudio tocável");
eq(F.resolverFalaPremium({ ok: true, j: { navegador: true, aviso: "x" } }).via, "navegador", "servidor pedindo navegador cai para a voz do aparelho");
eq(F.resolverFalaPremium({ ok: false, j: { error: "sessão inválida" } }).via, "navegador", "erro do servidor nunca silencia: voz do aparelho");
eq(F.resolverFalaPremium(null).via, "navegador", "timeout do premium cai para a voz do aparelho");
eq(F.resolverFalaPremium({ ok: true, j: { audioUrl: "https://x/a.mp3" } }).tocar, true, "audioUrl também toca");

// ---- autoteste de voz ----
eq(F.classificarAutotesteVoz({ premiumLigado: true, premiumOk: true, navegadorOk: true, vozesPt: 3 }).estado, "premium", "autoteste: premium falando");
eq(F.classificarAutotesteVoz({ premiumLigado: true, premiumOk: false, navegadorOk: true, vozesPt: 3 }).estado, "reserva", "autoteste: premium falhou, aparelho fala");
eq(F.classificarAutotesteVoz({ premiumLigado: false, premiumOk: false, navegadorOk: false, vozesPt: 0 }).estado, "sem-voz", "autoteste: sem voz orienta o toque");
eq(F.classificarAutotesteVoz(null).estado, "pendente", "autoteste pendente antes do primeiro Ouvir");

// ---- numeros do dia ----
const hoje = "2026-12-07";
const dNum = {
  leads: [
    { id: "1", data: hoje, status: "Novo" },
    { id: "2", data: hoje, status: "Em Follow-up", proxAcaoData: hoje },
    { id: "3", data: "2026-12-01", status: "Fechado", proxAcaoData: hoje },
  ],
  vendas: [{ data: "2026-12-03", valor: 500 }, { data: "2026-12-05", valor: 300 }, { data: "2026-11-20", valor: 900 }],
  reputacao: [{ respondida: false }, { respondida: true }, { respondida: false }],
  agenda: [{ data: hoje, status: "Agendado" }, { data: hoje, status: "Cancelado" }],
  agentes: { aprovacoes: [{ estado: "pendente" }, { estado: "pendente" }, { estado: "aprovada" }] },
};
const n = F.numerosDoDia(dNum, hoje);
eq(n.leadsNovosHoje, 2, "números: leads novos de hoje");
eq(n.vendasMes, 2, "números: vendas do mês");
eq(n.receitaMes, 800, "números: receita do mês");
eq(n.avaliacoesSemResposta, 2, "números: avaliações sem resposta");
eq(n.tarefasHoje, 2, "números: tarefas de hoje (agenda + retorno)");
eq(n.aprovacoes, 2, "números: aprovações esperando");
ok(n.cartoes.length === 6 && n.cartoes.every(c => c.tab), "seis cartões tocáveis com destino (5400: conversões)");
eq(F.numerosDoDia({}, hoje).cartoes.length, 6, "sem dados, cartões zerados (sem quebrar)");

// ---- foto: intencao e roteamento (a causa da mensagem estranha) ----
eq(F.intencaoChat("edita essa foto pra mim"), "editar-foto", "'edita essa foto' é intenção de editar");
eq(F.intencaoChat("melhora essa arte"), "editar-foto", "'melhora essa arte' é intenção de editar");
eq(F.intencaoChat("tira o fundo dessa imagem"), "editar-foto", "'tira o fundo' é intenção de editar");
eq(F.intencaoChat("cria uma arte para divulgar"), "criar-foto", "criar continua criar");
eq(F.intencaoChat("roda a varredura do time"), "time", "varredura continua time");
eq(F.planoEdicaoFoto({ temFoto: false }).caminho, "pedir-foto", "sem foto, pede o anexo");
eq(F.planoEdicaoFoto({ temFoto: true }).caminho, "automatico", "com foto, melhoria automática primeiro");
eq(F.planoEdicaoFoto({ temFoto: true, pedido: "fundo" }).caminho, "editor", "fundo vai para o editor com a foto");
ok(F.mensagemErroEditor("sem-foto").opcoes.includes("mandar-sofia"), "erro do editor oferece a Sofia");
ok(F.mensagemErroEditor("servico").opcoes.includes("tentar-de-novo"), "erro do editor oferece tentar de novo");
ok(F.guiaOperacaoEditor("remover-fundo").includes("Remover fundo"), "guia de remover fundo é concreta");
eq(F.dimensoesReduzidas(4000, 3000, 2048).largura, 2048, "foto grande reduz para o editor");
eq(F.dimensoesReduzidas(800, 600, 2048).reduziu, false, "foto pequena não reduz");
const rec = F.calcularRecorte(1000, 1000, 0.8);
eq(rec.largura, 800, "recorte 4:5 centralizado");
const apSofia = F.aprovacaoSofiaFoto("arte.png", hoje);
ok(apSofia.agente === "design" && apSofia.estado === "pendente" && apSofia.titulo.includes("arte.png"), "aprovação da Sofia nasce pendente para o Design");
ok(F.urlPhotopeaFront("data:image/png;base64,QUJD").includes("photopea.com#"), "editor abre com a foto enviada (data URI)");
eq(F.classificarAnexo({ tipo: "image/png", nome: "arte.png" }).ofertas[0], "Editar e melhorar a foto", "anexo de foto oferece editar primeiro");

// ---- fonte: caminhos silenciosos fechados ----
const falar = extraiFuncao("falarUnificado");
const buscarPremium = extraiFuncao("buscarAudioPremium");
ok(buscarPremium.includes("/api/voz-fala") && falar.includes("buscarAudioPremium") && falar.includes("resolverFalaPremium"), "falarUnificado usa a rota da voz do sistema e lê r.j");
ok(!falar.includes('"/api/voz"'), "falarUnificado não chama mais a rota antiga sem voz");
ok(falar.includes("desbloquearAudio()"), "falarUnificado desbloqueia o áudio no toque");
ok(falar.includes("onErro"), "falarUnificado nunca termina em silêncio: avisa o erro");
ok(html.includes("gravando-anel") && html.includes("Parar a gravação para revisar"), "gravação dourada com Parar explícito");
ok(!html.includes("bg-red-400"), "nenhum botão de gravação vermelho");
ok(html.includes("OndasGravacao"), "ondas de gravação presentes");
ok(html.includes("guardarFotoPendente") && html.includes("lerFotoPendente"), "foto anexada é entregue ao editor");
ok(html.includes("Enviar foto do aparelho"), "editor aceita foto do aparelho (não só endereço)");
ok(html.includes("lerVideoPendente"), "vídeo anexado é entregue ao Estúdio");
ok(html.includes("Antes e depois da sua foto"), "antes e depois para aprovar na conversa");
const iNum = html.indexOf("<NumerosDoDia");
const iChat = html.indexOf("<ChatElite");
ok(iNum > 0 && iChat > iNum, "números acima da conversa na tela inicial");
ok(html.includes("Testar o som agora") && html.includes("elite_autoteste_voz"), "autoteste de som em O que está ligado");
ok(html.includes("rodarAutotesteVoz"), "autoteste roda no primeiro Ouvir");
ok(!html.includes('await audio.play().catch(() => {})'), "play da voz não engole erro em silêncio");

// ---- servidor: escada de voz e classificação ----
execSync("npx esbuild lib/server/tts.ts lib/server/handlers/voz-estudio.ts lib/server/handlers/voz.ts --bundle --platform=node --format=esm --outdir=test/_tmp_pr31", { stdio: "pipe" });
const tts = await import("./_tmp_pr31/tts.js");
const vozEstudio = await import("./_tmp_pr31/handlers/voz-estudio.js");
eq(tts.classificarErroProvedorVoz(429, "quota exceeded").classe, "limite", "servidor: limite do provedor classificado");
eq(tts.classificarErroProvedorVoz(401, "").classe, "acesso", "servidor: acesso negado classificado");
eq(tts.classificarErroProvedorVoz(400, "").classe, "pedido", "servidor: pedido recusado classificado");
eq(tts.classificarErroProvedorVoz(503, "").classe, "temporario", "servidor: instabilidade classificada");
ok(!/chave|token|saldo/i.test(tts.classificarErroProvedorVoz(429, "quota").aviso), "aviso de limite sem linguagem de bastidor");
eq(tts.ordemProvedoresVoz({ ELEVENLABS_API_KEY: "x", OPENAI_API_KEY: "y" }).map(p => p.id).join(","), "elevenlabs,openai", "escada tenta ElevenLabs e depois OpenAI");
eq(tts.ordemProvedoresVoz({}).length, 0, "sem provedor premium, escada vazia (voz do aparelho)");
function reqRes(corpo) {
  const res = { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; }, setHeader() {} };
  return [{ method: "POST", headers: {}, body: corpo }, res];
}
let [req1, res1] = reqRes({ action: "ping" });
await vozEstudio.default(req1, res1);
eq(res1.statusCode, 401, "ping sem sessão: 401 (fail-closed)");
let [req2, res2] = reqRes({ action: "falar", texto: "Olá", estilo: "natural" });
await vozEstudio.default(req2, res2);
eq(res2.statusCode, 401, "falar sem sessão: 401 (fail-closed)");
const veSrc = readFileSync(new URL("../lib/server/handlers/voz-estudio.ts", import.meta.url), "utf8");
ok(veSrc.includes("ordemProvedoresVoz") && veSrc.includes("classificarErroProvedorVoz"), "servidor tenta a escada inteira antes da reserva");
const vfSrc = readFileSync(new URL("../api/voz-fala.ts", import.meta.url), "utf8");
ok(vfSrc.includes("gerarFalaSistema") && !vfSrc.includes("avaliarCotaIA") && !vfSrc.includes("registrarUsoIA"), "voz do sistema sem cota: ouvir nunca é silenciado por limite");
ok(veSrc.includes('"ping"'), "servidor tem ping barato para o autoteste");
const vzSrc = readFileSync(new URL("../lib/server/handlers/voz.ts", import.meta.url), "utf8");
ok(vzSrc.includes("speakSemVoz"), "rota antiga: speak sem voz cai na escada premium");
ok(!vzSrc.includes("a voz não respondeu agora: tente de novo em instantes"), "rota antiga não devolve mais erro seco sem reserva");


// ---- QA jornada: regressao D1..D18 ----
ok(html.includes("resolverFalaPremium") && !html.includes("if (r && r.audioBase64) {\n        const audio"), "D1: voz le r.j e desbloqueia no gesto");
ok(!html.includes('tab: "conteudo", sec: "sec-editores-pro"') && html.includes('tab: "crescer", sec: "sec-editores-pro"'), "D2: editor abre na aba crescer, onde ele mora");
ok(html.includes("Falar e enviar") && html.includes("enviar(t)"), "D3: Falar no chat envia direto");
ok(html.indexOf("<NumerosDoDia") < html.indexOf("<ChatElite"), "D4: numeros no topo, acima da conversa");
ok(html.includes("gravando-anel") && !html.includes("bg-red-400"), "D5: gravacao dourada, sem vermelho");
eq(F.resolverFalaPremium({ ok: false, status: 401, j: {} }).aviso.includes("sua conta"), true, "D6: sem sessao da nuvem, aviso acionavel e voz do aparelho");
eq(F.classificarAutotesteVoz({ premiumOk: false, navegadorOk: true, sessao: false }).estado, "aparelho-sem-sessao", "D6: autoteste distingue login local");
ok(F.textoArteInline("cria uma arte para divulgar limpeza de pele", { empresa: "Clínica Luz", nicho: "Estética" }).titulo === "Comece pelo passo certo", "D7: arte nasce inline sem ecoar o pedido");
ok(F.textoArteInline("cria um post para atrair pacientes de implante dentário", { empresa: "Clínica Luz", nicho: "Odontologia implante" }, "Post pronto:\n\nTEXTO DA ARTE: Volte a sorrir sem medo").titulo === "Volte a sorrir sem medo", "D7b: arte usa o TEXTO DA ARTE do post");
eq(F.roteiroVideoInline("cria um video de bastidor", { empresa: "X", nichoTipo: "saude" }).length, 4, "D7: roteiro de video inline com 4 cenas");
ok(html.includes("Estado das suas conexões agora"), "D7: integrar mostra estado inline");
ok(html.includes('"Pedidos"') && html.includes('"Perdidos"') && html.includes('"Meu salário"') && !html.includes("Caixa Perdido"), "D8: nomes de aba claros");
ok(html.includes("Mais áreas"), "D8: abas extras atras de Mais");
ok(html.includes("Tour guiado"), "D9: tour visivel na conversa, sem depender de perfil completo");
eq(F.avaliarAnexoGrande("video", 10 * 1048576).rota, "estudio", "D10: video grande vai ao Estudio com limite declarado");
eq(F.avaliarAnexoGrande("foto", 20 * 1048576).ok, false, "D10: foto acima de 12 MB barrada com limite");
eq(F.avaliarAnexoGrande("audio", 1048576).ok, true, "D10: audio pequeno transcreve direto");
eq(F.textoDeStreamsPdf(["BT (Ola mundo) Tj (segunda linha) Tj ET"]), "Ola mundo segunda linha", "D11: texto de PDF extraido dos streams");
eq(F.textoDeStreamsPdf(["BT [(Par) 20 (te)] TJ ET"]), "Parte", "D11: TJ em pedacos junta o texto");
ok(html.includes("extrairTextoPdf"), "D11: PDF passa pela extracao real");
ok(n.cartoes.some(c => c.id === "aprovacoes" && c.tab === "agentes"), "D12: aprovacoes esperando no topo, tocavel");
ok(html.includes("toque no selo da nuvem no topo da tela"), "D13: 401 vira instrucao unica acionavel");
eq(F.intencaoChat("cria meu site"), "criar-site", "D14: 'cria meu site' tem intent proprio");
ok(F.resumoSiteInline({ empresa: "Loja Bela", nichoTipo: "produto" }).secoes.length === 6, "D14: resumo do site inline com secoes");
ok(html.includes('title="Anexar foto, vídeo ou arquivo">Anexar<') && !html.includes("📎<input"), "D15: anexo sem emoji, rotulo em texto");
ok(html.includes("Ajuda, suporte e ofertas da agência"), "D16: rodape comercial recolhido");
ok(html.includes("Algo não saiu como esperado."), "D17: erro em caixa visivel, nao texto pequeno");
ok(html.includes("tentativas < 40"), "D18: irParaSec espera o elemento em vez de timeout fixo");
ok(html.includes("crm_dados_") && html.includes("elite_users_v1") && html.includes("elite_session_v1"), "dados: chaves historicas preservadas (aditivo apenas)");


// ---- fluxo de audio: gravar -> revisar -> enviar/cancelar ----
eq(F.proximoEstadoDitado("parado", "tocar"), "gravando", "audio: toque no microfone grava");
eq(F.proximoEstadoDitado("gravando", "parar"), "gravado", "audio: parar mostra o audio pronto");
eq(F.proximoEstadoDitado("gravado", "enviar"), "enviando", "audio: Enviar transcreve e manda");
eq(F.proximoEstadoDitado("gravado", "cancelar"), "parado", "audio: Cancelar descarta");
eq(F.proximoEstadoDitado("enviando", "sucesso"), "parado", "audio: sucesso volta ao inicio");
eq(F.proximoEstadoDitado("enviando", "erro"), "erro", "audio: falha de envio vira erro guiado");
eq(F.proximoEstadoDitado("erro", "reenviar"), "enviando", "audio: erro reenvia o audio guardado");
eq(F.proximoEstadoDitado("gravando", "erro"), "erro", "audio: falha de gravacao vira erro guiado");
let fluxo = "parado";
fluxo = F.proximoEstadoDitado(fluxo, "tocar"); fluxo = F.proximoEstadoDitado(fluxo, "parar"); fluxo = F.proximoEstadoDitado(fluxo, "enviar"); fluxo = F.proximoEstadoDitado(fluxo, "sucesso");
eq(fluxo, "parado", "audio: jornada completa termina limpa");
ok(html.includes("Áudio pronto") && html.includes('aria-label="Enviar o áudio"'), "audio: botao Enviar aparece com o audio pronto");
ok(html.includes("Enviar de novo: o áudio continua guardado"), "audio: reenvio nao perde a gravacao");
ok(html.includes("enviarAudioEstudio"), "audio: Estudio tambem tem Enviar/Cancelar");

// ===== Entrada L1-L10 (QA clique sem conta, 2026-12-07) =====
const depsL = [
  extrai("const normResp =", "function PerguntaCampos"),
  extrai("const perguntaFinal =", "let SENHA_TMP"),
  extrai("const somaDiasISO =", "function perfilNegocioCompleto"),
].join("\n");
const L = new Function(depsL + "\nreturn { PERGUNTAS, MSG_CONTA_GENERICA, limparPin, forcaSenha, errosCadastro, modalPrioritario, EMAIL_DEMO, ehDemo, dadosDemo };")();
ok(L.MSG_CONTA_GENERICA.startsWith("Se este e-mail já tiver conta"), "L1 mensagem genérica não confirma existência");
ok(!html.includes("Conta identificada") && !html.includes("disabled={k === \"criar\""), "L1 sem cartão de conta identificada e sem travar Criar Conta");
ok(!html.includes("Não encontramos uma conta com este e-mail"), "L1 login não revela conta inexistente");
ok(html.includes("elite_cadastro_rascunho") && html.includes("sessionStorage.setItem(CHAVE_RASCUNHO"), "L2 rascunho de cadastro preservado entre recargas");
ok(html.includes('localStorage.removeItem("elite_email_lembrado"); sessionStorage.removeItem(CHAVE_RASCUNHO)'), "L2 sair limpa e-mail lembrado e rascunho");
ok(L.modalPrioritario({ novi: true, reaut: true }) === "reaut" && L.modalPrioritario({ novi: true, notif: true }) === "novi" && L.modalPrioritario({}) === "", "L3 um modal por vez, fila por prioridade");
ok(html.includes('modalTopo === "novi"') && html.includes('modalTopo === "seg"') && html.includes('modalLivre && !demo && nuvem.st.fase === "deslogado" && reaut'), "L3 renders de modal passam pela fila");
ok(L.limparPin("12a3b45") === "1234" && L.limparPin("") === "", "L4 PIN só números, máximo 4");
ok(html.includes('type={pin ? "password" : "text"}') && html.includes("de 4 digitados"), "L4 PIN mascarado com dica imediata");
ok(/const troca = \(m\) => \{[^}]*\}/.test(html) && !/const troca = \(m\) => \{[^}]*setResp/.test(html), "L5 trocar de aba não apaga o PIN/resposta");
const ems = L.errosCadastro({ email: "x", senha: "123", nomeU: "", tipoU: "", nichoU: "", sel: L.PERGUNTAS[0], custom: "", resp: "12", modo: "criar" });
ok(ems.email && ems.senha && ems.nome && ems.nicho && ems.pergunta, "L6 todos os erros de uma vez, por campo");
ok(Object.keys(L.errosCadastro({ email: "a@b.com", senha: "Senha1!", nomeU: "Ana", tipoU: "estetica", nichoU: "estética", sel: L.PERGUNTAS[0], custom: "", resp: "1234", modo: "criar" })).length === 0, "L6 cadastro válido sem erros");
ok(html.includes("{!rec && <div className=\"grid gap-2 text-sm text-gray-300\">"), "L7 recuperação sem checkboxes de sessão");
ok(html.includes("Se este e-mail tiver conta neste aparelho, a pergunta secreta aparece aqui") && !html.includes("entre e cadastre uma em Segurança"), "L7 recuperação honesta, sem instrução circular");
ok(html.includes('onChange={e => { setSel(e.target.value); setResp(""); }}'), "L8 trocar a pergunta limpa a resposta");
ok(L.forcaSenha("abc").nivel === 0 && L.forcaSenha("SenhaForte1!").nivel === 4 && L.forcaSenha("senha123").nivel >= 1, "L9 medidor de força da senha");
ok(html.includes("Força da senha:") && html.includes("termos.html") && html.includes("privacidade.html"), "L9 medidor visível e links de Termos e Privacidade");
ok(L.ehDemo("demo@elite360.demo") && !L.ehDemo("neto@empresa.com"), "L10 conta demo identificada");
const dd = L.dadosDemo("2026-12-07");
ok(dd.perfil.empresa && dd.leads.length === 3 && dd.vendas.length === 2 && dd.agenda.length === 1, "L10 dados de exemplo completos");
ok(Array.isArray(dd.reputacao) && dd.reputacao[0].respondida === false, "L10 avaliação de exemplo entra na reputação (número real na porta)");
ok(F.intencaoChat("conecta meu Instagram") === "integrar" && F.intencaoChat("liga meu WhatsApp") === "integrar", "prova: pedido de conexão em linguagem comum cai em integrar");
ok(html.includes("Explorar sem conta") && html.includes("Modo de demonstração") && html.includes("__eliteDemo"), "L10 explorar sem conta com faixa de demonstração e bloqueio externo");

// ===== Cérebro com reserva (Gemini entra sem deixar a escrita muda) =====
{
  const { execSync } = await import("node:child_process");
  execSync("npx esbuild lib/server/llm.ts --bundle --platform=node --format=esm --outfile=/tmp/pr31-llm.mjs --log-level=error", { stdio: "pipe" });
  const llm = await import("/tmp/pr31-llm.mjs");
  const respOk = (url) => ({ ok: true, status: 200, json: async () => url.includes("generativelanguage") ? { candidates: [{ content: { parts: [{ text: "resposta do Gemini" }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 4 } } : { choices: [{ message: { content: "resposta reserva" } }], usage: { prompt_tokens: 5, completion_tokens: 4 } } });
  const r1 = await llm.chamarLLM({ GEMINI_API_KEY: "k" }, { sistema: "s", usuario: "u" }, async (url) => respOk(url));
  ok(r1.texto === "resposta do Gemini" && r1.provedor === "gemini", "IA: só com a chave do Gemini, o Gemini responde");
  const r2 = await llm.chamarLLM({ GEMINI_API_KEY: "k", OPENAI_API_KEY: "k2" }, { sistema: "s", usuario: "u", provedor: "gemini" }, async (url) => url.includes("generativelanguage") ? { ok: false, status: 429, json: async () => ({}) } : respOk(url));
  ok(r2.texto === "resposta reserva" && r2.provedor === "openai", "IA: Gemini no limite cai para o cérebro reserva");
  const r3 = await llm.chamarLLM({}, { sistema: "s", usuario: "u" }, async (url) => respOk(url));
  ok(r3.texto === "" && r3.erro.includes("modelo guiado"), "IA: sem chave, modelo guiado honesto (nunca silêncio)");
  ok(llm.ordemProvedoresLLM({ GEMINI_API_KEY: "k", OPENAI_API_KEY: "k2" }, { provedor: "gemini" }).map(p => p.id).join(",") === "gemini,openai", "IA: ordem de tentativa põe o escolhido primeiro");
}

console.log("PR31: " + pass + " passaram, " + fail + " falharam");
process.exit(fail ? 1 : 0);
