// PR54 (4800): restos da reprova da 4700 (2026-12-07 11:56).
// 1. Palavra partida "o a gente" no lugar de "o agente": o reparo
//    de espacos partia "agente" ("a" de funcao + "gente" conhecida)
//    e a juncao de continuacao inventava espaco entre fragmentos.
//    Correcao: vocabulario do sistema protegido (agente, triagem,
//    aprovacao...), juncao de continuacao so insere espaco quando
//    os dois lados sao palavras soltas conhecidas e a forma junta
//    nao e palavra, e passada final junta palavra partida no
//    contexto certo sem tocar em frase valida ("a gente faz").
// 2. Chamada duplicada na legenda do post 2 ("Agende sua
//    avaliacao hoje..." e depois, isolada, "Agende sua
//    avaliacao."). Correcao: a legenda montada guarda so a
//    primeira chamada de agendamento de cada objeto; a validacao
//    recusa chamada duplicada.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.7900"') && html.includes('{ id: 63, v: "2026.12.06.4800"'), "versao 4900 com historico da 4800 e novidade 63");
ok(html.includes("juntarPalavrasPartidas") && llm.includes("juntarPalavrasPartidas"), "palavra partida rejuntada no servidor e na tela");
ok(html.includes('"agente","agentes","triagem"') && llm.includes('"agente","agentes","triagem"'), "vocabulario do sistema protegido");
ok(html.includes("deduplicarCTA") && html.includes("temCTADuplicada") && html.includes("chamada duplicada"), "chamada duplicada removida e validada");
ok(llm.includes("juntaConhecida || !solta(primeiraB)"), "continuacao so ganha espaco em fronteira de palavra");

// ---------- Comportamento: servidor ----------
mkdirSync("/tmp/pr54build", { recursive: true });
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts --module commonjs --target es2022 --outDir /tmp/pr54build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr54build/llm.js");

// 1. "agente" nunca e partido; partida volta a ser inteira
ok(mod.repararEspacosColados("agente") === "agente", "agente intacto");
ok(mod.repararEspacosColados("acione o agente responsável pela triagem") === "acione o agente responsável pela triagem", "o agente responsavel intacto");
ok(mod.repararEspacosColados("acione o a gente responsável pela triagem") === "acione o agente responsável pela triagem", "o a gente responsavel vira o agente responsavel");
ok(mod.repararEspacosColados("a gente faz a triagem com calma") === "a gente faz a triagem com calma", "a gente faz (frase valida) fica");
ok(mod.repararEspacosColados("quem valoriza critério") === "quem valoriza critério", "valoriza intacta");
ok(mod.repararEspacosColados("quem valor iza critério") === "quem valoriza critério", "valor iza volta a ser valoriza");
ok(mod.repararEspacosColados("A quedade 20%") === "A queda de 20%", "colada de verdade ainda separa");
ok(mod.juntarPalavrasPartidas("o a gente da triagem") === "o agente da triagem", "o a gente da vira o agente da");
ok(mod.juntarPalavrasPartidas("a gente decide junto") === "a gente decide junto", "a gente decide fica");
// Juncao de continuacao: fragmentos juntam sem espaco inventado
ok(mod.juntarContinuacao("acione o a", "gente responsável pela triagem.") === "acione o agente responsável pela triagem.", "continuacao a+gente junta agente");
ok(mod.juntarContinuacao("quem valor", "iza critério e resultado.") === "quem valoriza critério e resultado.", "continuacao valor+iza junta valoriza");
ok(mod.juntarContinuacao("Revise a jornada", "do paciente hoje.") === "Revise a jornada do paciente hoje.", "continuacao entre palavras soltas ganha espaco");
ok(mod.juntarContinuacao("A queda foi", " de 20% no mês.") === "A queda foi de 20% no mês.", "continuacao com espaco inicial junta direto");
// Partes do provedor juntam sem espaco inventado
ok(mod.extrairTextoGemini({ candidates: [{ content: { parts: [{ text: "acione o a" }, { text: "gente responsável" }] } }] }) === "acione o agente responsável", "partes do Gemini juntam agente sem espaco");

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
writeFileSync("/tmp/pr54-tela.mjs", codigo + "\nexport { repararEspacosColados, juntarPalavrasPartidas, limparTextoProvedor, validarEstruturaPost, garantirEstruturaPost, deduplicarCTA, temCTADuplicada, portaoQualidade };\n");
try {
  const tela = await import("/tmp/pr54-tela.mjs");
  const perfil = { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste" };
  const conta = { perfil };

  // 1. Tela: agente inteiro, frase valida intacta
  ok(tela.repararEspacosColados("acione o agente responsável") === "acione o agente responsável", "tela: o agente responsavel intacto");
  ok(tela.repararEspacosColados("acione o a gente responsável") === "acione o agente responsável", "tela: o a gente responsavel vira o agente responsavel");
  ok(tela.repararEspacosColados("a gente faz a triagem") === "a gente faz a triagem", "tela: a gente faz fica");
  ok(tela.repararEspacosColados("paciente que valor iza critério") === "paciente que valoriza critério", "tela: valor iza volta a ser valoriza");
  ok(tela.limparTextoProvedor("O primeiro passo é acionar o agente responsável pela triagem dos leads parados.") === "O primeiro passo é acionar o agente responsável pela triagem dos leads parados.", "tela: resposta de vendas com agente inteiro");

  // 2. Chamada duplicada na legenda do post 2 (reprova)
  const legendaPost2 = "Para adultos de 35 a 65 anos que buscam saúde bucal premium, a incerteza sobre o procedimento é o maior obstáculo. Por isso, nossa triagem é feita antes do WhatsApp e cada etapa é explicada com calma. A nossa avaliação documentada com tomografia garante que você entenda cada detalhe do plano em etapas, sem pressa. Agende sua avaliação hoje para conhecer o seu plano em etapas com tomografia. Agende sua avaliação.";
  const post2Sujo = "GANCHO: O maior medo de quem perdeu um dente é passar meses no consultório sem saber exatamente o que está acontecendo no seu implante dentário.\n\nLEGENDA:\n" + legendaPost2 + "\n\n#implantedentario #saudebucal #implantepremium #reabilitacaooral #sorrisonovo\n\nTEXTO DA ARTE: Implante com planejamento e tomografia.";
  ok(tela.temCTADuplicada(post2Sujo), "chamada duplicada detectada no post 2");
  const post2Limpo = tela.garantirEstruturaPost(tela.limparTextoProvedor(post2Sujo), "Cria outro post, agora sobre avaliação com tomografia, com arte", conta);
  ok(!tela.temCTADuplicada(post2Limpo), "post 2 final sem chamada duplicada");
  ok((post2Limpo.match(/Agende sua avaliação/g) || []).length === 1, "post 2 final com uma chamada so");
  ok(/Agende sua avaliação hoje para conhecer o seu plano em etapas com tomografia\./.test(post2Limpo), "fica a primeira chamada, completa");
  ok(!/\nAgende sua avaliação\./.test(post2Limpo) && !/Agende sua avaliação\.$/m.test(post2Limpo.replace("Agende sua avaliação hoje para conhecer o seu plano em etapas com tomografia.", "")), "chamada isolada repetida sai");
  const val2 = tela.validarEstruturaPost(post2Limpo);
  ok(val2.ok, "post 2 limpo passa na validacao: " + val2.faltam.join(", "));
  // Chamada unica continua; objetos diferentes coexistem
  const umaChamada = tela.deduplicarCTA("LEGENDA: Na avaliação, a gente examina com calma. Chame no WhatsApp para agendar sua avaliação.");
  ok(/Chame no WhatsApp para agendar sua avaliação\./.test(umaChamada), "chamada unica fica");
  const doisObjetos = tela.deduplicarCTA("LEGENDA: Agende sua avaliação hoje. Garanta sua visita ao showroom.");
  ok(/Agende sua avaliação hoje\./.test(doisObjetos) && /Garanta sua visita/.test(doisObjetos), "chamadas de objetos diferentes ficam");
  const valDup = tela.validarEstruturaPost(post2Sujo);
  ok(!valDup.ok && valDup.faltam.includes("chamada duplicada"), "validacao recusa chamada duplicada");
} catch (e) {
  ok(false, "tela executavel: " + String(e && e.message || e).slice(0, 300));
}

console.log(falhas ? "\nPR54: " + falhas + " falha(s)" : "\nPR54: tudo verde");
process.exit(falhas ? 1 : 0);
