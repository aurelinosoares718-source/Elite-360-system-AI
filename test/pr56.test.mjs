// PR56 (5000): restos da reprova da 4900 (2026-12-07 12:25).
// 1. Palavra partida na legenda: "Muita gente a dia o tratamento"
//    (o certo é "adia"). "a" e "dia" são palavras soltas, então a
//    junção nunca acontecia, e a legenda montada não passava pela
//    conferência final de palavras. Correção: verbos comuns
//    protegidos (adia, agenda, agende, garante...), regra de
//    contexto sujeito + "a" + fragmento de verbo, e a legenda
//    final passa pela integridade de palavras em
//    garantirEstruturaPost. "dia a dia" e "a gente faz" intactos.
// 2. Hashtags genéricas no post de implante ("#estetica #bemestar
//    #autocuidado #saude #beleza"), ainda por cima depois do
//    TEXTO DA ARTE. Correção: a validação exige pelo menos 2
//    hashtags do vocabulário do nicho; conjunto genérico é
//    recusado e regenerado; se voltar genérico, as hashtags do
//    pacote do nicho substituem. Hashtags moram na legenda, antes
//    do TEXTO DA ARTE.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.8000"') && html.includes('{ id: 65, v: "2026.12.06.5000"'), "versao 5000 e novidade 65");
ok(html.includes("FRAG_VERBO_A") && llm.includes("FRAG_VERBO_A"), "regra de verbo partido na tela e no servidor");
ok(html.includes('"adia","adiar"') && llm.includes('"adia","adiar"'), "verbos comuns protegidos nos dois lados");
ok(html.includes("function integridadePalavrasPost") && html.includes("function moverHashtagsAntesDaArte"), "integridade e posicao das hashtags na estrutura");
ok(html.includes('faltam.push("hashtags genericas")') && html.includes("function corrigirHashtagsNicho"), "portao de hashtags do nicho com substituicao");
ok(html.includes("validarEstruturaPost(postLimpo, dados)") && html.includes("corrigirHashtagsNicho(post2, texto, dados)"), "fluxo valida com a conta e substitui apos regenerar");
const iGarantir = html.indexOf("function garantirEstruturaPost");
const trechoGarantir = html.slice(iGarantir, html.indexOf("function respostaDiretaUmaFrase", iGarantir));
ok(trechoGarantir.includes("integridadePalavrasPost(t)") && trechoGarantir.includes("moverHashtagsAntesDaArte(t)"), "garantirEstruturaPost confere palavras e posicao no fim");

// ---------- Comportamento: servidor ----------
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts --module commonjs --target es2022 --outDir /tmp/pr56build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr56build/llm.js");
ok(mod.juntarPalavrasPartidas("Muita gente a dia o tratamento por medo") === "Muita gente adia o tratamento por medo", "servidor: a dia vira adia depois de sujeito");
ok(mod.juntarPalavrasPartidas("o cuidado dia a dia do paciente") === "o cuidado dia a dia do paciente", "servidor: dia a dia intacto");
ok(mod.juntarPalavrasPartidas("a gente faz com calma") === "a gente faz com calma", "servidor: a gente faz intacto");
ok(mod.juntarPalavrasPartidas("o paciente a genda a avaliacao") === "o paciente agenda a avaliacao", "servidor: a genda vira agenda");
ok(mod.repararEspacosColados("Muita gente a dia o tratamento").includes("adia o tratamento"), "servidor: reparo completo junta adia");
ok(mod.repararEspacosColados("quem adia o implante sofre") === "quem adia o implante sofre", "servidor: adia inteiro nunca e partido");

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
for (const n of ["vocabNicho", "pacoteComandoNicho", "arteDoPacote", "textoArteDoPost", "vocabPorTexto", "integridadePalavrasPost", "moverHashtagsAntesDaArte", "corrigirHashtagsNicho", "garantirEstruturaPost", "respostaObjecaoPaciente"]) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
writeFileSync("/tmp/pr56-tela.mjs", codigo + "\nexport { limparTextoProvedor, removerInstrucoesVazadas, validarEstruturaPost, garantirEstruturaPost, deduplicarCTA, juntarPalavrasPartidas, repararEspacosColados, contarHashtagsNicho, corrigirHashtagsNicho, moverHashtagsAntesDaArte, hashtagsDoTexto };\n");
try {
  const tela = await import("/tmp/pr56-tela.mjs");
  const perfil = { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste" };
  const conta = { perfil };
  const pedido = "Cria outro post, agora sobre avaliação com tomografia, com arte";

  // Legenda do post 2 da reprova da 4900: "a dia" partido e
  // hashtags genericas depois do TEXTO DA ARTE.
  const post4900 = "GANCHO: O medo de não saber o que está incluso no tratamento impede muita gente de buscar um implante dentário.\n\nLEGENDA: Muita gente a dia o tratamento por medo de não entender cada etapa. Aqui a nossa avaliação com tomografia é feita sem pressa, detalhando o plano em etapas antes de qualquer decisão. Oferecemos avaliação documentada com tomografia e acompanhamento pós-implante para garantir segurança total. Agende sua avaliação hoje para conhecer o seu plano detalhado.\n\nTEXTO DA ARTE: Avaliação com tomografia e plano em etapas\n\n#estetica #bemestar #autocuidado #saude #beleza";

  // Palavra partida: a estrutura montada junta "adia".
  const montado = tela.garantirEstruturaPost(tela.limparTextoProvedor(post4900), pedido, conta);
  ok(montado.includes("Muita gente adia o tratamento"), "legenda final com adia inteiro");
  ok(!/gente a dia o/.test(montado), "nada de a dia partido na legenda");
  ok(tela.juntarPalavrasPartidas("o cuidado dia a dia do paciente") === "o cuidado dia a dia do paciente", "tela: dia a dia intacto");
  ok(tela.juntarPalavrasPartidas("a gente faz com calma") === "a gente faz com calma", "tela: a gente faz intacto");
  const comDiaADia = tela.garantirEstruturaPost("GANCHO: Cuidado sem pressa?\n\nLEGENDA: O cuidado dia a dia do paciente com implante começa na avaliação. Agende sua avaliação hoje.\n\n#implantedentario #saudebucal\n\nTEXTO DA ARTE: Avaliação com tomografia", pedido, conta);
  ok(comDiaADia.includes("dia a dia do paciente"), "dia a dia sobrevive a estrutura montada");

  // Posicao: hashtags genericas saem de depois da arte para antes.
  ok(montado.indexOf("#estetica") > 0 && montado.indexOf("#estetica") < montado.indexOf("TEXTO DA ARTE:"), "hashtags movidas para antes do TEXTO DA ARTE");
  const movido = tela.moverHashtagsAntesDaArte(post4900);
  ok(movido.indexOf("#estetica") < movido.indexOf("TEXTO DA ARTE:"), "moverHashtagsAntesDaArte direto");

  // Portao: conjunto generico recusado com a conta conhecida.
  const valGenerico = tela.validarEstruturaPost(montado, conta);
  ok(!valGenerico.ok && valGenerico.faltam.includes("hashtags genericas"), "validacao recusa hashtags genericas e dispara regeneracao");
  ok(tela.contarHashtagsNicho(montado, perfil) < 2, "conjunto generico tem menos de 2 do nicho");
  ok(tela.validarEstruturaPost(montado).ok, "sem conta, portao de nicho nao inventa recusa");

  // Substituicao deterministica apos regeneracao generica.
  const corrigido = tela.corrigirHashtagsNicho(montado, pedido, conta);
  ok(tela.contarHashtagsNicho(corrigido, perfil) >= 2, "substituicao traz hashtags do nicho");
  ok(!/#estetica|#bemestar|#autocuidado|#beleza/.test(corrigido), "genericas saem na substituicao");
  ok(corrigido.indexOf("#") < corrigido.indexOf("TEXTO DA ARTE:"), "hashtags do nicho antes do TEXTO DA ARTE");
  ok(corrigido.includes("Muita gente adia o tratamento"), "legenda intacta na substituicao");
  const valFinal = tela.validarEstruturaPost(corrigido, conta);
  ok(valFinal.ok, "post corrigido passa na validacao: " + valFinal.faltam.join(", "));

  // Conjunto do nicho fica como veio.
  const postNicho = "GANCHO: O medo de não saber o que está incluso no tratamento impede muita gente de buscar um implante dentário.\n\nLEGENDA: Muita gente adia o tratamento por medo. Aqui a avaliação com tomografia detalha o plano em etapas antes de qualquer decisão. Agende sua avaliação hoje para conhecer o seu plano detalhado.\n\n#implantedentario #saudebucal #implantepremium #avaliacaodentaria #clinicadentaria\n\nTEXTO DA ARTE: Avaliação com tomografia e plano em etapas";
  ok(tela.contarHashtagsNicho(postNicho, perfil) >= 2, "conjunto do nicho conta 2 ou mais");
  ok(tela.validarEstruturaPost(postNicho, conta).ok, "post do nicho passa direto");
  const finalNicho = tela.garantirEstruturaPost(postNicho, pedido, conta);
  ok(finalNicho.includes("#implantedentario #saudebucal #implantepremium"), "hashtags do nicho preservadas na estrutura");
  ok(tela.validarEstruturaPost(finalNicho, conta).ok, "post do nicho final valido");

  // Uma hashtag do nicho so nao basta.
  const umaSo = postNicho.replace("#implantedentario #saudebucal #implantepremium #avaliacaodentaria #clinicadentaria", "#implantedentario #estetica #beleza");
  ok(tela.validarEstruturaPost(umaSo, conta).faltam.includes("hashtags genericas"), "uma hashtag do nicho so nao passa");
} catch (e) {
  ok(false, "tela executavel: " + String(e && e.message || e).slice(0, 300));
}

console.log(falhas ? "\nPR56: " + falhas + " falha(s)" : "\nPR56: tudo verde");
process.exit(falhas ? 1 : 0);
