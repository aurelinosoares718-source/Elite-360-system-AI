// PR55 (4900): resto da reprova da 4800 (2026-12-07 12:14).
// A legenda do post 2 ainda terminava com duas chamadas de
// agendamento: "...Agende sua avaliação hoje para conhecer o seu
// plano detalhado." e, depois de linha em branco, isolada,
// "Agende sua avaliação.". A deduplicação antiga trabalhava linha
// a linha e exigia o verbo no início da frase. Correção: a
// conferência roda na legenda final montada, depois de todas as
// junções, atravessando parágrafos e linhas em branco, frase a
// frase, com o verbo de chamada reconhecido também no meio da
// frase. Fica só a primeira chamada de cada objeto; a validação
// de estrutura recusa chamada duplicada e dispara a regeneração.
import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.06.5500"') && html.includes('{ id: 64, v: "2026.12.06.4900"'), "versao 4900 e novidade 64");
ok(html.includes("function blocosPost") && html.includes("function frasesDaLegenda"), "legenda final lida em blocos, atravessando paragrafos");
ok(html.includes("deduplicarCTA(removerInstrucoesVazadas(garantirEstruturaPost"), "dedupe por ultimo no caminho do post");
ok(html.includes("Guarda final (4900)") && html.includes('faltam.push("chamada duplicada")'), "validacao recusa chamada duplicada");
const iGarantir = html.indexOf("function garantirEstruturaPost");
const trechoGarantir = html.slice(iGarantir, html.indexOf("function respostaDiretaUmaFrase", iGarantir));
ok(trechoGarantir.lastIndexOf("deduplicarCTA(t)") > trechoGarantir.lastIndexOf("TEXTO DA ARTE: "), "dedupe e a ultima operacao da estrutura montada");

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
writeFileSync("/tmp/pr55-tela.mjs", codigo + "\nexport { limparTextoProvedor, removerInstrucoesVazadas, validarEstruturaPost, garantirEstruturaPost, deduplicarCTA, temCTADuplicada, ehFraseCTA, frasesDaLegenda, portaoQualidade };\n");
try {
  const tela = await import("/tmp/pr55-tela.mjs");
  const perfil = { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste" };
  const conta = { perfil };

  // Legenda exata do post 2 da reprova (chamada isolada depois
  // de linha em branco).
  const post2 = "GANCHO: O medo de não saber o que está incluso no tratamento impede muita gente de buscar um implante dentário.\n\nLEGENDA: Se você tem 35 a 65 anos e busca saúde bucal premium, o maior receio é iniciar um procedimento sem entender cada etapa. Aqui a nossa avaliação com tomografia é feita sem pressa, detalhando o plano em etapas antes de qualquer decisão. Como mostram os tours de clínicas bem sucedidas no YouTube Brasil, como o da Clínica Lilian Fonseca com mais de 5 mil visualizações, o paciente quer ver a estrutura e entender o processo com clareza. Oferecemos avaliação documentada com tomografia e acompanhamento pós-implante para garantir segurança total. Agende sua avaliação hoje para conhecer o seu plano detalhado.\n\nAgende sua avaliação.\n\n#implantedentario #saudebucal #implantepremium #avaliacaodentaria #clinicadentaria\n\nTEXTO DA ARTE: Avaliação com tomografia e plano em etapas";
  ok(tela.temCTADuplicada(post2), "chamada duplicada detectada atraves da linha em branco");
  const valSujo = tela.validarEstruturaPost(post2);
  ok(!valSujo.ok && valSujo.faltam.includes("chamada duplicada"), "validacao recusa o post 2 sujo e dispara regeneracao");
  const dedup = tela.deduplicarCTA(post2);
  ok((dedup.match(/Agende sua avaliação/g) || []).length === 1, "dedupe deixa uma chamada so");
  ok(/Agende sua avaliação hoje para conhecer o seu plano detalhado\./.test(dedup), "fica a primeira chamada, completa");
  ok(!/\n\nAgende sua avaliação\./.test(dedup), "chamada isolada depois da linha em branco sai");
  ok(dedup.includes("#implantedentario #saudebucal #implantepremium #avaliacaodentaria #clinicadentaria"), "hashtags intactas");
  ok(dedup.includes("TEXTO DA ARTE: Avaliação com tomografia e plano em etapas"), "texto da arte intacto");
  ok(!tela.temCTADuplicada(dedup), "sem duplicada depois do dedupe");
  const final = tela.deduplicarCTA(tela.removerInstrucoesVazadas(tela.garantirEstruturaPost(tela.limparTextoProvedor(post2), "Cria outro post, agora sobre avaliação com tomografia, com arte", conta)));
  const valFinal = tela.validarEstruturaPost(final);
  ok(valFinal.ok, "post 2 final passa na validacao: " + valFinal.faltam.join(", "));
  ok((final.match(/Agende sua avaliação/g) || []).length === 1, "post 2 final com uma chamada so");

  // Verbo de chamada no meio da frase tambem conta como chamada.
  const embutida = "GANCHO: Implante sem surpresa no orçamento?\n\nLEGENDA: Cada etapa é explicada com calma antes de qualquer decisão. Para garantir segurança total, agende sua avaliação hoje para conhecer o seu plano detalhado.\n\nAgende sua avaliação.\n\n#implantedentario #saudebucal\n\nTEXTO DA ARTE: Avaliação com tomografia";
  ok(tela.ehFraseCTA("Para garantir segurança total, agende sua avaliação hoje para conhecer o seu plano detalhado."), "chamada embutida na frase reconhecida");
  ok(tela.temCTADuplicada(embutida), "duplicada com chamada embutida detectada");
  const dedupEmb = tela.deduplicarCTA(embutida);
  ok(/agende sua avaliação hoje para conhecer o seu plano detalhado\./i.test(dedupEmb) && !/\n\nAgende sua avaliação\./.test(dedupEmb), "embutida fica, isolada sai");

  // Chamada quebrada em duas linhas do mesmo paragrafo.
  const quebrada = "LEGENDA: Cada etapa é explicada com calma. Agende sua avaliação hoje para conhecer o seu\nplano detalhado.\n\nAgende sua avaliação.\n\n#implantedentario\n\nTEXTO DA ARTE: Avaliação com tomografia";
  ok(tela.temCTADuplicada(quebrada), "duplicada com chamada em duas linhas detectada");
  ok((tela.deduplicarCTA(quebrada).match(/Agende sua avaliação/g) || []).length === 1, "chamada em duas linhas fica uma so");

  // Objetos diferentes coexistem; frase explicativa nao e chamada.
  const doisObjetos = tela.deduplicarCTA("LEGENDA: Agende sua avaliação hoje. Garanta sua visita ao showroom.");
  ok(/Agende sua avaliação hoje\./.test(doisObjetos) && /Garanta sua visita/.test(doisObjetos), "chamadas de objetos diferentes ficam");
  ok(!tela.ehFraseCTA("Na avaliação, a gente examina com calma e mostra cada etapa."), "frase explicativa sobre avaliacao nao e chamada");
  ok(!tela.ehFraseCTA("Oferecemos avaliação documentada com tomografia para garantir segurança total."), "garantir seguranca nao e chamada");
  const umaChamada = tela.deduplicarCTA("LEGENDA: Na avaliação, a gente examina com calma. Chame no WhatsApp para agendar sua avaliação.");
  ok(/Chame no WhatsApp para agendar sua avaliação\./.test(umaChamada), "chamada unica fica");

  // Gancho e texto da arte nao contam como chamada da legenda.
  const ganchoCTA = "GANCHO: Agende sua avaliação sem medo de surpresa?\n\nLEGENDA: Cada etapa é explicada com calma. Agende sua avaliação hoje para conhecer o seu plano detalhado.\n\n#implantedentario\n\nTEXTO DA ARTE: Agende sua avaliação";
  ok(!tela.temCTADuplicada(ganchoCTA), "gancho e arte fora da conta de chamadas");
} catch (e) {
  ok(false, "tela executavel: " + String(e && e.message || e).slice(0, 300));
}

console.log(falhas ? "\nPR55: " + falhas + " falha(s)" : "\nPR55: tudo verde");
process.exit(falhas ? 1 : 0);
