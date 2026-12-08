// PR53 (4700): restos da reprova da 4600 (2026-12-07 11:34).
// 1. Segundo post nao gerou arte nova: "Cria outro post, agora sobre
//    avaliacao com tomografia, com arte" nao casava com o padrao de
//    intencao (verbo colado no "post"), caia no caminho geral e a
//    arte exibida continuava a do post 1. Correcao: pedido de
//    post/legenda com verbo de criacao, "outro/novo" ou "com arte"
//    e criar-post; post com arte sempre gera a arte do post atual,
//    substitui a anterior e inclui a linha da arte.
// 2. Instrucao vazada voltou na legenda do post 2 ("Explique etapa
//    por etapa o que esta incluso antes de falar de condicao.").
//    Correcao: filtro roda na legenda final montada, frase a frase,
//    com divisao que separa ponto colado em maiuscula e rotulo nao
//    esconde a frase; verbo de instrucao + objeto de meta (etapa,
//    condicao, incluso, preco, valor) e instrucao, nunca copia do
//    cliente; CTA do cliente fica.
// 3. Arte do post 1 com titulos residuo de artes anteriores no topo:
//    arte antiga guardada na sessao (sem a marca arteGerada) entrava
//    como foto. Correcao: nome de arte gerada e ultima arte gerada
//    sao recusados como foto; arte nasce do zero a cada geracao.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.7700"') && html.includes('{ id: 62, v: "2026.12.06.4700"'), "versao 4700 e novidade 62");
ok(html.includes("pedePostChat") && html.includes("function pedidoPostComArte"), "intencao de post com arte reconhecida");
ok(html.includes("dividirFrasesInstrucao") && html.includes("OBJETOS_META"), "divisao de frases a prova de juncao e objetos de meta");
ok(html.includes("removerInstrucoesVazadas(garantirEstruturaPost(honrado") && html.includes("if (typeof removerInstrucoesVazadas === \"function\") t = removerInstrucoesVazadas(t);"), "filtro na legenda final montada, depois das juncoes");
ok(html.includes("ultimaArteGeradaUrl") && html.includes("arte-(post|criada|elite)"), "arte antiga nunca entra como foto, nem sem a marca");
ok(html.includes("ctx.clearRect(0, 0, 1080, 1350)"), "arte nasce do zero a cada geracao");
ok(html.includes("Montei também a arte aqui embaixo") && html.includes("pedidoPostComArte(t)) artePost = await montarArteInline"), "post com arte gera arte e avisa na resposta");

// ---------- Comportamento: tela ----------
function extraiFn(fonte, nome) {
  let i = fonte.indexOf("function " + nome + "(");
  if (i < 0) i = fonte.indexOf("const " + nome + " =");
  if (i < 0) return "";
  let prof = 0, j = fonte.indexOf("{", i);
  for (let k = j; k < fonte.length; k++) { if (fonte[k] === "{") prof++; if (fonte[k] === "}") { prof--; if (!prof) return fonte.slice(i, k + 1); } }
  return "";
}
let codigo = "";
for (const n of ["semAcento", "apararPalavras", "palavrasConteudo", "detectarQuedaReceita", "normNegocio", "ROT", "intencaoEditarFoto", "intencaoChat", "pedidoPostComArte"]) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
const iBloco = html.indexOf("function corrigirEspacosTexto");
codigo += html.slice(iBloco, html.indexOf("function formatarAcaoPrimeiro", iBloco)) + "\n";
const fatia = (inicio, fim) => { const i = html.indexOf(inicio); return i >= 0 ? html.slice(i, html.indexOf(fim, i) + fim.length) + "\n" : ""; };
codigo += fatia("const VOCAB_TIPO", "};");
codigo += fatia("const VOCAB_SUBNICHO", "];");
codigo += fatia("const PACOTES_COMANDO_TIPO", "};");
codigo += fatia("const PACOTES_COMANDO_SUBNICHO", "};");
codigo += fatia("const TERMOS_EXCLUSIVOS_NICHO", "};");
codigo += fatia("const FRASES_GENERICAS", "];");
for (const n of ["vocabNicho", "pacoteComandoNicho", "arteDoPacote", "textoArteDoPost", "textoArteInline", "fotoUtilizavelNaArte", "vocabPorTexto", "garantirEstruturaPost", "respostaObjecaoPaciente"]) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
writeFileSync("/tmp/pr53-tela.mjs", codigo + "\nexport { intencaoChat, pedidoPostComArte, repararEspacosColados, limparTextoProvedor, validarEstruturaPost, temInstrucaoVazada, removerInstrucoesVazadas, dividirFrasesInstrucao, garantirEstruturaPost, textoArteInline, fotoUtilizavelNaArte, portaoQualidade };\n");
try {
  const tela = await import("/tmp/pr53-tela.mjs");
  const perfil = { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste" };
  const conta = { perfil };

  // 1. Segundo post com arte e criar-post, sempre
  ok(tela.intencaoChat("Cria um post de implante com arte") === "criar-post", "post 1 com arte e criar-post");
  ok(tela.intencaoChat("Cria outro post, agora sobre avaliação com tomografia, com arte") === "criar-post", "post 2 (outro post com arte) e criar-post");
  ok(tela.intencaoChat("cria outro post sobre implante") === "criar-post", "outro post sem arte tambem e criar-post");
  ok(tela.intencaoChat("faz um novo post de implante") === "criar-post", "novo post e criar-post");
  ok(tela.intencaoChat("O que é um post?") !== "criar-post", "pergunta conceitual sobre post nao vira criar-post");
  ok(tela.intencaoChat("cria uma arte para divulgar") === "criar-foto", "arte sem post continua criar-foto");
  ok(tela.pedidoPostComArte("Cria outro post, agora sobre avaliação com tomografia, com arte") === true, "pedidoPostComArte reconhece o post 2");
  ok(tela.pedidoPostComArte("Cria um post de implante") === false, "post sem arte nao pede arte");

  // 2. Instrucao vazada na legenda final montada (post 2 da reprova)
  const vazada = "Explique etapa por etapa o que está incluso antes de falar de condição.";
  const legendaPost2 = "Para adultos de 35 a 65 anos que buscam saúde bucal premium, a incerteza sobre o procedimento é o maior obstáculo. Ninguém quer surpresas no meio do tratamento. Por isso, nossa triagem é feita antes do WhatsApp e cada etapa é explicada com calma. Aqui, a sua segurança começa antes de qualquer intervenção. A nossa avaliação documentada com tomografia e o acompanhamento pós-implante garantem que você entenda cada detalhe do plano em etapas, sem pressa. Mostramos a avaliação antes de decidir para afastar qualquer medo de procedimento artificial ou dor. " + vazada;
  const post2Sujo = "GANCHO: O maior medo de quem perdeu um dente é passar meses no consultório sem saber exatamente o que está acontecendo no seu implante dentário.\n\nLEGENDA:\n" + legendaPost2 + "\n\nAgende sua avaliação para conhecer o seu plano em etapas com tomografia.\n\n#implantedentario #saudebucal #implantepremium #reabilitacaooral #sorrisonovo\n\nTEXTO DA ARTE: Implante com planejamento e tomografia.";
  const post2Limpo = tela.removerInstrucoesVazadas(tela.garantirEstruturaPost(tela.limparTextoProvedor(post2Sujo), "Cria outro post, agora sobre avaliação com tomografia, com arte", conta));
  ok(!/explique etapa/i.test(post2Limpo), "post 2 final sem a instrucao vazada");
  ok(/Agende sua avaliação/.test(post2Limpo), "post 2 final mantem a chamada para agendar");
  ok(/avaliação documentada com tomografia/.test(post2Limpo), "post 2 final mantem a legenda do paciente");
  const val2 = tela.validarEstruturaPost(post2Limpo);
  ok(val2.ok, "post 2 limpo passa na validacao: " + val2.faltam.join(", "));
  // Variante colada: ponto sem espaco antes da frase vazada
  const colada = legendaPost2.replace(". " + vazada, "." + vazada);
  ok(tela.temInstrucaoVazada(colada), "vazada colada na frase anterior e detectada");
  ok(!/explique etapa/i.test(tela.removerInstrucoesVazadas(colada)), "vazada colada e removida");
  // Variante logo depois do rotulo da legenda
  const aposRotulo = "LEGENDA: " + vazada + " Na avaliação, a gente examina com calma. Chame no WhatsApp para agendar sua avaliação.";
  const rotuloLimpo = tela.removerInstrucoesVazadas(aposRotulo);
  ok(!/explique etapa/i.test(rotuloLimpo) && /Chame no WhatsApp para agendar/.test(rotuloLimpo) && rotuloLimpo.startsWith("LEGENDA:"), "vazada apos o rotulo sai, CTA e rotulo ficam");
  // Verbo + objeto de meta e instrucao; imperativo do cliente fica
  ok(tela.temInstrucaoVazada("Mostre a condição real do tratamento antes de fechar."), "verbo + objeto de meta e instrucao");
  ok(tela.temInstrucaoVazada("Fale do valor somente depois da avaliação."), "fale do valor e instrucao");
  ok(!tela.temInstrucaoVazada("Use fio dental todos os dias e volte a sorrir."), "imperativo para o paciente fica");
  ok(!tela.temInstrucaoVazada("Chame no WhatsApp para agendar sua avaliação."), "CTA do cliente fica");
  ok(!tela.temInstrucaoVazada("Na avaliação, a gente examina, explica cada etapa com calma e mostra a condição real, sem surpresa."), "voz de cliente com etapa e condicao fica");
  // Divisao de frases separa ponto colado
  ok(tela.dividirFrasesInstrucao("Sem medo de dor.Explique etapa por etapa.").length === 2, "divisao separa ponto colado em maiuscula");

  // 3. Duas artes seguidas na mesma sessao: a segunda e do post 2
  const post1 = "GANCHO: Dentadura soltando na hora de comer? O implante devolve a mordida firme, sem medo de sorrir.\n\nLEGENDA:\nNa avaliação, a gente examina com calma.\n\nChame no WhatsApp para agendar sua avaliação.\n\n#implante #sorriso\n\nTEXTO DA ARTE: Volte a sorrir sem medo";
  const arte1 = tela.textoArteInline("Cria um post de implante com arte", perfil, post1);
  const arte2 = tela.textoArteInline("Cria outro post, agora sobre avaliação com tomografia, com arte", perfil, post2Limpo);
  ok(arte1.titulo === "Volte a sorrir sem medo", "arte 1 usa o texto do post 1");
  ok(arte2.titulo === "Implante com planejamento e tomografia.", "arte 2 usa o texto do post 2");
  ok(!arte2.titulo.includes("Volte a sorrir") && !arte2.subtitulo.includes("Volte a sorrir") && !arte2.rodape.includes("Volte a sorrir"), "arte 2 sem nenhum texto da arte 1");
  // Arte antiga guardada na sessao nunca entra como foto
  ok(tela.fotoUtilizavelNaArte({ dataUrl: "data:image/jpeg;base64,x", nome: "arte-post.jpg" }) === null, "arte antiga sem marca (arte-post.jpg) recusada como foto");
  ok(tela.fotoUtilizavelNaArte({ dataUrl: "data:image/jpeg;base64,x", nome: "arte-criada.jpg" }) === null, "arte antiga sem marca (arte-criada.jpg) recusada como foto");
  ok(tela.fotoUtilizavelNaArte({ dataUrl: "data:image/jpeg;base64,x", nome: "arte-post.jpg", arteGerada: true }) === null, "arte gerada marcada recusada como foto");
  ok(!!tela.fotoUtilizavelNaArte({ dataUrl: "data:image/jpeg;base64,x", nome: "IMG_2041.jpg" }), "foto de verdade do cliente continua utilizavel");
  ok(tela.fotoUtilizavelNaArte(null) === null, "sem foto pendente, arte nasce limpa");
  // Portao recusa a legenda vazada mesmo colada
  const comVazamento = tela.portaoQualidade("Volte a mastigar sem medo com o implante premium. Mostramos a avaliação antes de decidir." + vazada + " Chame no WhatsApp para agendar sua avaliação. Próximo passo: agende hoje.", "Cria outro post, agora sobre avaliação com tomografia, com arte", perfil, { contexto: "", exigirProximoPasso: true });
  ok(!comVazamento.ok && comVazamento.motivos.some(m => /instrucao vazada/.test(m)), "portao recusa vazada colada: " + comVazamento.motivos.join("; "));
} catch (e) {
  ok(false, "tela executavel: " + String(e && e.message || e).slice(0, 300));
}

console.log(falhas ? "\nPR53: " + falhas + " falha(s)" : "\nPR53: tudo verde");
process.exit(falhas ? 1 : 0);
