// PR38 (4100): provedor de inteligencia aposentado + defeitos da prova
// das 08:54. Causa raiz: o padrao chamava gemini-2.0-flash, aposentado
// pelo provedor (404), e toda resposta caia no guiado com o aviso de
// recusado. Correcao: modelos 2.5 com cadeia de reservas vivas em
// 400/401/404, raciocinio interno desligado nos 2.5 (senao a resposta
// curta volta vazia) e status HTTP do provedor no health. Guiado:
// "em uma frase" entrega a frase, o contexto de marketing aparece na
// resposta e o mercado do dia traz YouTube Brasil ao vivo.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
const health = readFileSync("lib/server/handlers/health.ts", "utf8");
const outliers = readFileSync("lib/server/handlers/outliers.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(!llm.includes('"gemini-2.0-flash"'), "modelo aposentado fora do padrao");
ok(llm.includes("modelosGemini") && llm.includes('"gemini-3.5-flash"') && llm.includes('"gemini-flash-latest"'), "cadeia de modelos vivos com reserva");
ok(llm.includes("thinkingBudget: 0"), "raciocinio interno desligado nos 2.5 (resposta curta nao volta vazia)");
ok(llm.includes("registrarStatusModeloGemini"), "reserva tenta o proximo modelo e registra status por modelo");
ok(health.includes("llmStatus"), "health mostra o status HTTP do provedor (sem segredo)");
ok(html.includes("respostaDiretaUmaFrase") && html.includes('"triagem":'), "guiado responde direto a pergunta conceitual e de uma frase");
ok(html.includes("frasesContextoMarketing") && html.includes("triagem antes do WhatsApp, para a sua equipe atender quem já chega com perfil"), "guiado reflete o contexto de marketing e atrai paciente");
ok(!html.includes('"Post pronto para revisar" + (tema'), "arte e post sem eco do tema do pedido");
ok(html.includes('action: "mercado"') && outliers.includes("regionCode=BR"), "mercado do dia com YouTube Brasil ao vivo");
ok(html.includes('{ id: 56, v: "2026.12.06.4100"'), "novidade 56 preservada no historico");
ok(html.includes("Elite 360 System AI · versão {APP_VERSAO}"), "versao no rodape da pagina");

// ---------- Comportamento: provedor simulado ----------
mkdirSync("/tmp/pr38build", { recursive: true });
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts --module commonjs --target es2022 --outDir /tmp/pr38build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr38build/llm.js");
const env = { GEMINI_API_KEY: "chave-de-teste" };
function resp(status, corpo) { return { ok: status >= 200 && status < 300, status, json: async () => corpo }; }
const corpoOk = { candidates: [{ content: { parts: [{ text: "Resposta viva do provedor." }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } };

// sucesso direto no modelo primario
let urls = [];
let r = await mod.chamarLLM(env, { sistema: "Sistema de teste.", usuario: "Pergunta de teste?", tarefa: "conversa" }, async (url) => { urls.push(String(url)); return resp(200, corpoOk); });
ok(r.texto === "Resposta viva do provedor." && r.modelo === "gemini-3.1-flash-lite", "sucesso no modelo primario 3.1 (4500)");
ok(urls.some((u) => u.includes("gemini-3.1-flash-lite:generateContent")), "endpoint generateContent do modelo vivo");

// 404 no primario (modelo aposentado) cai para a reserva e responde
urls = [];
r = await mod.chamarLLM(env, { sistema: "Sistema de teste.", usuario: "Pergunta de teste?", tarefa: "conversa" }, async (url) => { urls.push(String(url)); return String(url).includes("gemini-flash-latest") ? resp(200, corpoOk) : resp(404, { error: { message: "model not found" } }); });
ok(r.texto === "Resposta viva do provedor." && r.modelo === "gemini-flash-latest", "404 no primario: reserva responde");
ok(mod.statusModelosGemini()["gemini-3.5-flash"].status === 404, "diagnostico guarda 404 por modelo sem envenenar o provedor");

// 429 (cota) e por modelo: a cadeia tenta o proximo e so desiste no fim
urls = [];
r = await mod.chamarLLM(env, { sistema: "Sistema de teste.", usuario: "Pergunta de teste?", tarefa: "conversa" }, async (url) => { urls.push(String(url)); return resp(429, { error: { message: "quota" } }); });
ok(!r.texto && r.motivo === "gemini_limite" && urls.length >= 2, "429 tenta o proximo modelo (cota e por modelo)");
ok(mod.ultimoMotivoLLM().status === 429, "diagnostico guarda status 429");

// corpo do 2.5 leva thinkingBudget 0; corpo do 3.x nao leva campo de raciocinio
const c25 = mod.montarCorpoGemini("s", "u", 800, "gemini-2.5-flash");
const c3 = mod.montarCorpoGemini("s", "u", 800, "gemini-3.5-flash");
ok(c25.generationConfig.thinkingConfig && c25.generationConfig.thinkingConfig.thinkingBudget === 0, "corpo 2.5 com thinkingBudget 0");
ok(!c3.generationConfig.thinkingConfig, "corpo 3.x sem campo de raciocinio (evita 400)");

// ---------- Comportamento: guiado direto (funcoes da tela) ----------
function extraiFn(fonte, nome) {
  let i = fonte.indexOf("function " + nome + "(");
  if (i < 0) i = fonte.indexOf("const " + nome + " =");
  if (i < 0) return "";
  let prof = 0, j = fonte.indexOf("{", i);
  for (let k = j; k < fonte.length; k++) { if (fonte[k] === "{") prof++; if (fonte[k] === "}") { prof--; if (!prof) return fonte.slice(i, k + 1); } }
  return "";
}
const nomes = ["semAcento", "vocabNicho", "honrarFormatoPedido", "ehPerguntaConceitual", "explicarConceito", "respostaDiretaUmaFrase", "frasesContextoMarketing", "contextoMarketingConta", "normNegocio", "respostaGuiadaInteligente", "numerosContaIA", "detectarQuedaReceita", "sinaisMercadoDaConta", "recomendacoesConfiguracao", "compararMetricasGoogle", "alertasLeads", "normLeads", "normVendas", "hojeISO", "clienteIdealDaConta", "postGuiadoEspecifico", "vocabPorTexto", "arteDoPacote", "normAgentes", "ROT", "VOCAB_TIPO", "ofertaParaUGC", "montarOferta", "numPos", "contextoOfertaUGC", "perfilNegocioCompleto", "clienteIdealNicho", "padroesViraisDaConta", "classificarPadraoViral", "padraoViralPorId", "ganchoDoPadrao", "chamadaDoObjetivo", "legendaDoNicho", "respostaObjecaoPaciente", "primeiraPalavraInstrucao"]
let codigo = "";
for (const n of nomes) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
const iConc = html.indexOf("const CONCEITOS_GOVERNANCA");
const trechoConc = html.slice(iConc, html.indexOf("};", iConc) + 2);
const iVocab = html.indexOf("const VOCAB_SUBNICHO");
const trechoVocab = iVocab >= 0 ? html.slice(iVocab, html.indexOf("];", iVocab) + 2) : "";
const iCiT = html.indexOf("const CLIENTE_IDEAL_TIPO");
const trechoCiT = iCiT >= 0 ? html.slice(iCiT, html.indexOf("};", iCiT) + 2) : "";
const iVerb = html.indexOf("const VERBOS_INSTRUCAO");
const trechoVerb = iVerb >= 0 ? html.slice(iVerb, html.indexOf("];", iVerb) + 2) : "";
const iCiSub = html.indexOf("const CLIENTE_IDEAL_SUBNICHO");
const trechoCiSub = iCiSub >= 0 ? html.slice(iCiSub, html.indexOf("function clienteIdealNicho", iCiSub)) : "";
const iCiDe = html.indexOf("const ciDe");
const trechoCiDe = iCiDe >= 0 ? html.slice(iCiDe, html.indexOf("const CLIENTE_IDEAL_TIPO", iCiDe)) : "";
const iCiC = html.indexOf("const CI_CAMPOS");
const trechoCiC = iCiC >= 0 ? html.slice(iCiC, html.indexOf("];", iCiC) + 2) : "";
const iSd = html.indexOf("const sementeDia");
const iNorm = html.indexOf("const normConteudoEvidencias");
const trechoSd = (iSd >= 0 ? html.slice(iSd, html.indexOf("\n", iSd)) : "") + "\n" + (iNorm >= 0 ? html.slice(iNorm, html.indexOf("\n", iNorm)) : "");
const iPv = html.indexOf("const PADROES_VIRAIS");
const trechoPv = iPv >= 0 ? html.slice(iPv, html.indexOf("function classificarPadraoViral", iPv)) : "";
const iPkT = html.indexOf("const PACOTES_COMANDO_TIPO");
const trechoPkT = iPkT >= 0 ? html.slice(iPkT, html.indexOf("const CI_CAMPOS", iPkT)) : "";
const iPkS = html.indexOf("const PACOTES_COMANDO_SUBNICHO");
const trechoPkS = iPkS >= 0 ? html.slice(iPkS, html.indexOf("};", iPkS) + 2) : "";
writeFileSync("/tmp/pr38-guiado.mjs", "" + trechoVocab + "\n" + trechoPkT + "\n" + trechoCiT + "\n" + trechoCiC + "\n" + trechoCiDe + "\n" + trechoCiSub + "\n" + trechoVerb + "\n" + trechoPv + "\n" + trechoSd + "\n" + trechoConc + "\n" + codigo + "\nexport { respostaGuiadaInteligente, respostaDiretaUmaFrase };\n");
try {
  const g = await import("/tmp/pr38-guiado.mjs");
  const conta = { perfil: { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética", empresa: "Clínica Teste", negocio: { posicionamento: "implante premium com triagem antes do WhatsApp", briefing: { provas: "avaliação com tomografia e plano em etapas" } } }, vendas: [], leads: [] };
  const umaFrase = g.respostaGuiadaInteligente("Resuma em uma frase por que triagem antes do WhatsApp aumenta agendamento", conta, null);
  ok(umaFrase.includes("Triagem antes do WhatsApp aumenta") && (umaFrase.match(/[.!?]/g) || []).length === 1 && !umaFrase.startsWith("Entendi"), "uma frase entrega a frase de verdade, sem Entendi");
  const geral = g.respostaGuiadaInteligente("Como atraio mais pacientes esse mês?", conta, null);
  ok(geral.includes("implante premium") && geral.includes("tomografia") && geral.includes("atrair"), "guiado usa o contexto salvo e fala de atrair paciente");
  const post = g.respostaGuiadaInteligente("Cria um post de implante dentário com arte dizendo Volte a sorrir sem medo", conta, null);
  ok(post.includes("TEXTO DA ARTE: Volte a sorrir sem medo") && !post.includes("(de implante"), "post sem eco do tema e arte com o texto da arte");
  ok(post.includes("tomografia"), "post guiado usa a prova do contexto");
} catch (e) {
  ok(false, "guiado executavel: " + String(e && e.message || e).slice(0, 120));
}

// cadeia de provedores: Gemini -> OpenAI -> Claude -> guiado
ok(llm.includes('CADEIA_PROVEDORES: ProvedorIA[] = ["gemini", "groq", "openai", "claude"]'), "cadeia Gemini, OpenAI, Claude");
ok(health.includes("provedoresIA"), "health com estado por provedor");
const envCadeia = { GEMINI_API_KEY: "k1", OPENAI_API_KEY: "k2", ANTHROPIC_API_KEY: "k3" };
ok(JSON.stringify(mod.ordemProvedoresLLM(envCadeia, {}).map((p) => p.id)) === JSON.stringify(["gemini", "openai", "claude"]), "ordem da cadeia com as tres chaves");
ok(JSON.stringify(mod.ordemProvedoresLLM({ GEMINI_API_KEY: "k1" }, {}).map((p) => p.id)) === JSON.stringify(["gemini"]), "sem chave, provedor nao entra na cadeia");
let urlsCadeia = [];
r = await mod.chamarLLM(envCadeia, { sistema: "Sistema de teste.", usuario: "Pergunta?", tarefa: "conversa" }, async (url) => {
  urlsCadeia.push(String(url));
  if (String(url).includes("generativelanguage")) return resp(429, { error: { message: "quota" } });
  return resp(200, { choices: [{ message: { content: "Resposta da reserva OpenAI." } }], usage: { prompt_tokens: 3, completion_tokens: 4 } });
});
ok(r.texto === "Resposta da reserva OpenAI." && r.provedor === "openai", "Gemini em limite: OpenAI assume");
ok(mod.statusPorProvedorLLM().gemini && mod.statusPorProvedorLLM().gemini.status === 429, "status por provedor registrado");

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTUDO OK");
process.exit(falhas ? 1 : 0);
