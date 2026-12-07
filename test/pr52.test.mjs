// PR52 (4600): restos da reprova da 4500 (2026-12-07 11:13).
// 1. "valor iza": o reparo partia palavra valida. Correcao: lado
//    direito tambem precisa ser palavra conhecida; forma verbal
//    -iza/-izar e adverbio -mente nunca sao partidos; a juncao de
//    continuacao nao inventa espaco dentro de palavra.
// 2. Arte com gancho velho cortado: a arte anterior era guardada
//    como foto pendente e entrava na arte nova. Correcao: arte
//    gerada marcada, nunca usada como foto; arte limpa ao gerar;
//    titulo medido tambem na altura.
// 3. Hashtags com espaco ("#implante dentario"): normalizadas para
//    uma palavra so, sem acento.
// 4. Instrucao vazada na legenda ("Explique etapa por etapa...")
//    e rotulos ecoados da instrucao de formato: filtro remove a
//    frase de instrucao, rotulos normalizados, portao e validacao
//    recusam vazamento (regenera uma vez).
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.06.5600"') && html.includes('{ id: 61, v: "2026.12.06.4600"'), "versao 4700 com historico da 4600 e novidade 61");
ok(html.includes("VALIDAS_COLADAS") && llm.includes("VALIDAS_COLADAS") && llm.includes("juntarContinuacao"), "palavra valida protegida no servidor e na tela");
ok(html.includes("fotoUtilizavelNaArte(lerFotoPendente())") && html.includes("arteGerada: true") && html.includes("espacoTitulo"), "arte: gerada nunca vira foto e titulo mede altura");
ok(html.includes("normalizarHashtags") && html.includes("hashtags com espaco"), "hashtags normalizadas e validadas");
ok(html.includes("removerInstrucoesVazadas") && html.includes("normalizarRotulosPost") && html.includes("instrucao vazada"), "filtro de instrucao vazada e rotulos limpos");
ok(html.includes("nunca escreva instruções para você mesmo"), "prompt do post pede rotulos exatos e texto final");

// ---------- Comportamento: servidor ----------
mkdirSync("/tmp/pr52build", { recursive: true });
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts --module commonjs --target es2022 --outDir /tmp/pr52build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr52build/llm.js");

// 1. Palavra valida nunca e partida; colada de verdade ainda separa
for (const certa of ["valoriza", "valorizar", "organiza", "realiza", "utiliza", "finaliza", "atualiza", "prioriza", "resultados", "parada", "comum", "porque", "casamento", "temporal", "horário", "finalmente", "naturalmente", "importante", "paciente", "organização"]) {
  ok(mod.repararEspacosColados(certa) === certa, "reparo nao parte palavra valida: " + certa);
}
ok(mod.repararEspacosColados("quem valoriza critério") === "quem valoriza critério", "valoriza intacta na frase");
const coladas = [
  ["A quedade 20%", "A queda de 20%"],
  ["antesdo contato", "antes do contato"],
  ["resultadoduradouro", "resultado duradouro"],
  ["planoem etapas", "plano em etapas"],
  ["umamensagem", "uma mensagem"],
  ["parao tratamento", "para o tratamento"],
  ["ouna retenção", "ou na retenção"],
  ["pacientes de35 a 65", "pacientes de 35 a 65"],
];
for (const [entrada, esperado] of coladas) ok(mod.repararEspacosColados(entrada) === esperado, "reparo separa colada: " + entrada + " -> " + esperado);
// Juncao de continuacao nao inventa espaco dentro de palavra
ok(mod.juntarContinuacao("quem valor", "iza critério e resultado.") === "quem valoriza critério e resultado.", "continuacao junta valoriza sem espaco");
ok(mod.juntarContinuacao("A queda foi", " de 20% no mês.") === "A queda foi de 20% no mês.", "continuacao com espaco inicial junta direto");
ok(mod.juntarContinuacao("Primeiro passo.", "Retome os leads parados.") === "Primeiro passo. Retome os leads parados.", "continuacao apos ponto ganha espaco");
ok(mod.juntarContinuacao("Revise a jornada", "do paciente hoje.") === "Revise a jornada do paciente hoje.", "continuacao em fronteira de palavra ganha espaco");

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
for (const n of ["semAcento", "apararPalavras", "palavrasConteudo", "detectarQuedaReceita", "normNegocio", "ROT"]) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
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
writeFileSync("/tmp/pr52-tela.mjs", codigo + "\nexport { repararEspacosColados, limparTextoProvedor, validarEstruturaPost, temInstrucaoVazada, removerInstrucoesVazadas, normalizarRotulosPost, normalizarHashtags, hashtagsComEspaco, garantirEstruturaPost, textoArteInline, fotoUtilizavelNaArte, respostaObjecaoPaciente, portaoQualidade };\n");
try {
  const tela = await import("/tmp/pr52-tela.mjs");

  // 1. Tela: valoriza intacta, colada separa
  ok(tela.repararEspacosColados("paciente que valoriza critério") === "paciente que valoriza critério", "tela: valoriza intacta");
  ok(tela.repararEspacosColados("A quedade 20%") === "A queda de 20%", "tela: quedade separa");

  // 4. Instrucao vazada exata da reprova
  const vazada = "Explique etapa por etapa o que está incluso antes de falar de condição.";
  ok(tela.temInstrucaoVazada(vazada), "instrucao vazada detectada");
  const legenda = "Muita gente adia o implante por medo. " + vazada + " Na avaliação, a gente examina com calma.";
  const limpa = tela.removerInstrucoesVazadas(legenda);
  ok(!/explique etapa/i.test(limpa) && /adia o implante/.test(limpa) && /examina com calma/.test(limpa), "frase de instrucao removida, legenda do paciente fica");
  ok(!tela.temInstrucaoVazada("Chame no WhatsApp para agendar sua avaliação."), "CTA do cliente nao e instrucao vazada");
  ok(!tela.temInstrucaoVazada("Use fio dental todos os dias e volte a sorrir."), "imperativo para o paciente nao e vazamento");
  // Rotulos ecoados da instrucao de formato
  const ecoado = "GANCHO forte e específico do nicho: Dentadura soltando na hora de comer?\nLEGENDA com a dor nomeada e a prova do contexto: Na avaliação, a gente examina.\nUma única chamada para o próximo passo: Chame no WhatsApp para agendar.\nHashtags do nicho: #implante dentario #implante premium\nTEXTO DA ARTE: Volte a sorrir sem medo";
  const rotulos = tela.normalizarRotulosPost(ecoado);
  ok(rotulos.includes("GANCHO: Dentadura soltando") && rotulos.includes("LEGENDA: Na avaliação") && !/forte e específico|dor nomeada|Hashtags do nicho|Uma única chamada/.test(rotulos), "rotulos ecoados normalizados");
  ok(tela.temInstrucaoVazada(ecoado), "rotulo ecoado conta como vazamento para regenerar");
  // Limpeza completa do post ecoado + vazado
  const postSujo = ecoado.replace("Na avaliação, a gente examina.", "Na avaliação, a gente examina. " + vazada);
  const postLimpo = tela.garantirEstruturaPost(tela.removerInstrucoesVazadas(tela.limparTextoProvedor(postSujo)), "Cria um post de implante com arte", { perfil: { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste" } });
  const val = tela.validarEstruturaPost(postLimpo);
  ok(val.ok, "post limpo passa na validacao: " + val.faltam.join(", "));
  ok(!/explique etapa/i.test(postLimpo), "post final sem instrucao vazada");

  // 3. Hashtags com espaco
  ok(tela.normalizarHashtags("#implante dentario #implante premium") === "#implantedentario #implantepremium", "hashtags juntadas em uma palavra");
  ok(tela.normalizarHashtags("#implante dentário #sorriso") === "#implantedentario #sorriso", "hashtag sem acento");
  ok(tela.hashtagsComEspaco("#implante dentario") === true && tela.hashtagsComEspaco("#implantedentario #sorriso") === false, "deteccao de hashtag com espaco");
  ok(tela.normalizarHashtags("Chame no WhatsApp para agendar #implante") === "Chame no WhatsApp para agendar #implante", "linha de frase nao e remontada");
  ok(postLimpo.includes("#implantedentario") && postLimpo.includes("#implantepremium") && !postLimpo.includes("#implante dentario"), "post final com hashtags de uma palavra");

  // 2. Arte do post atual, duas geracoes seguidas
  const perfil = { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste" };
  const post1 = "GANCHO: Dentadura soltando na hora de comer? O implante devolve a mordida firme, sem medo de sorrir.\n\nTEXTO DA ARTE: Volte a sorrir sem medo";
  const post2 = "GANCHO: Vergonha de sorrir em foto? O implante devolve o sorriso inteiro.\n\nTEXTO DA ARTE: Sorria sem vergonha";
  const arte1 = tela.textoArteInline("Cria um post de implante com arte", perfil, post1);
  const arte2 = tela.textoArteInline("Cria um post de implante com arte", perfil, post2);
  ok(arte1.titulo === "Volte a sorrir sem medo", "arte 1 usa o texto do post 1");
  ok(arte2.titulo === "Sorria sem vergonha" && !arte2.titulo.includes("Volte"), "arte 2 usa o texto do post 2, sem gancho velho");
  ok(tela.fotoUtilizavelNaArte({ dataUrl: "data:image/jpeg;base64,x", arteGerada: true }) === null, "arte gerada nunca entra como foto");
  ok(!!tela.fotoUtilizavelNaArte({ dataUrl: "data:image/jpeg;base64,x", nome: "foto.jpg" }), "foto de verdade continua utilizavel");
  // Titulo longo cabe inteiro na medida (sem reticencias)
  const iQ = html.indexOf("const quebrarMedida");
  const blocoQ = html.slice(iQ, html.indexOf("};", iQ) + 2);
  const ctxFalso = { _tam: 64, set font(v) { this._tam = Number(String(v).match(/(\d+)px/)?.[1] || 64); }, get font() { return this._tam + "px"; }, measureText: function (t) { return { width: String(t).length * this._tam * 0.52 }; } };
  const quebrarMedida = new Function("ctx", blocoQ + "\nreturn quebrarMedida;")(ctxFalso);
  const ganchoLongo = "Dentadura soltando na hora de comer? O implante devolve a mordida firme, sem medo de sorrir.";
  let tam = 64, linhas = [];
  const espacoTitulo = Math.max(120, 1110 - 870); // com foto: topo 780, y 870
  while (tam >= 24) {
    ctxFalso.font = "800 " + tam + "px Arial, sans-serif";
    linhas = quebrarMedida(ganchoLongo, 880);
    if (linhas.length <= 5 && linhas.length * Math.round(tam * 1.18) <= espacoTitulo) break;
    tam -= 4;
  }
  ok(linhas.join(" ") === ganchoLongo && linhas.length * Math.round(tam * 1.18) <= espacoTitulo, "arte com foto: gancho inteiro em " + linhas.length + " linhas a " + tam + "px dentro da altura");
  ok(!linhas.some((l) => /\.\.\.|…$/.test(l)), "arte: sem reticencias");

  // Resposta de objecao em voz de cliente
  ok(tela.respostaObjecaoPaciente({ resposta: "explique etapa por etapa o que está incluso" }) !== "explique etapa por etapa o que está incluso", "objecao em voz de instrucao vira frase segura");
  ok(tela.respostaObjecaoPaciente({ resposta: "a gente explica etapa por etapa o que está incluso antes de falar de condição" }).startsWith("a gente explica"), "objecao em voz de cliente fica");
  // Portao recusa vazamento
  const perfilSaude = { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética" };
  const comVazamento = tela.portaoQualidade("Volte a mastigar sem medo com o implante premium. " + vazada + " Chame no WhatsApp para agendar sua avaliação. Próximo passo: agende hoje.", "Cria um post de implante", perfilSaude, { contexto: "", exigirProximoPasso: true });
  ok(!comVazamento.ok && comVazamento.motivos.some(m => /instrucao vazada/.test(m)), "portao recusa instrucao vazada: " + comVazamento.motivos.join("; "));
} catch (e) {
  ok(false, "tela executavel: " + String(e && e.message || e).slice(0, 300));
}

console.log(falhas ? "\nPR52: " + falhas + " falha(s)" : "\nPR52: tudo verde");
process.exit(falhas ? 1 : 0);
