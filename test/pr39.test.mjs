// PR39 (4200): defeitos da prova ao vivo de 2026-12-07 09:27.
// 1. Gemini 404 intermitente: gemini-3.5-flash nao existe para a chave
//    e envenenava o health; relogio unico de 30s abortava a cadeia;
//    agente e fluxo usavam um modelo so. Correcao: cadeia so com
//    modelos vivos, relogio por tentativa, status por modelo, 429
//    tambem tenta o proximo (cota e por modelo).
// 2. Respostas cortavam no meio da frase: teto de 700 tokens no chat
//    e finishReason ignorado. Correcao: teto maior, continuacao em
//    MAX_TOKENS e apara ate a ultima frase completa.
// 3. "No second sentence?": vazamento de instrucao de formato.
//    Correcao: fraseUnicaValida + regeneracao + frase direta.
// 4. Mercado fora do nicho: termo generico "estetica". Correcao:
//    termos por subnicho em pt-BR e filtro de vocabulario no servidor.
// 5. Novidades inconsistente e rodape sem versao.
import { readFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
const health = readFileSync("lib/server/handlers/health.ts", "utf8");
const outliers = readFileSync("lib/server/handlers/outliers.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(/ordem = \[[^\]]*gemini-3\.1-flash-lite/.test(llm) && !/ordem = \[[^\]]*gemini-2\.5/.test(llm), "cadeia adaptativa sem 2.5 (4500)");
ok(llm.includes("registrarStatusModeloGemini") && llm.includes("statusModelosGemini"), "status por modelo registrado");
ok(health.includes("modelosGemini"), "health expoe status por modelo");
ok(llm.includes("parouPorTetoSaida") && llm.includes("apararFraseCompleta") && llm.includes("Continue exatamente de onde o texto parou"), "corte por teto: continua e apara");
ok(llm.includes("comTempo") && llm.includes("75000"), "relogio por tentativa, tolera geracao longa");
ok(html.includes("fraseUnicaValida") && html.includes("PRIMEIRO PASSO CONCRETO DE RECEITA"), "frase unica validada e regra de receita no prompt");
ok(html.includes("maxTokens: o.maxTokens || 2200"), "chat com teto de saida maior");
ok(html.includes("termosMercadoNicho") && html.includes('"implante dentário"') && html.includes('"harmonização facial"'), "mercado busca por subnicho em pt-BR");
ok(outliers.includes("videoDoNicho") && outliers.includes("palavrasDoNicho"), "servidor filtra video fora do nicho");
ok(html.includes('content="2026.12.08.8400"') && html.includes('{ id: 57, v: "2026.12.06.4200"'), "versao 4300 com historico da 4200");
ok(html.includes("atualizações registradas · a mais recente é a nº"), "contagem de novidades da mesma fonte do numero mais recente");
ok(html.includes("© Elite Estratégia · Engenheiro de Escala · Elite 360 System AI · versão {APP_VERSAO}"), "versao no rodape visivel");

// ---------- Comportamento: provedor simulado ----------
mkdirSync("/tmp/pr39build", { recursive: true });
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts lib/server/handlers/outliers.ts lib/server/auth.ts lib/server/http.ts --module commonjs --target es2022 --outDir /tmp/pr39build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr39build/llm.js");
const out = await import("/tmp/pr39build/handlers/outliers.js");
const env = { GEMINI_API_KEY: "chave-teste" };
function resp(status, corpo) { return { ok: status >= 200 && status < 300, status, json: async () => corpo }; }
const corpoOk = { candidates: [{ content: { parts: [{ text: "Resposta viva do provedor." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } };

// cadeia sem modelo inexistente
ok(mod.modelosGemini(env, "padrao")[0] === "gemini-3.1-flash-lite" && !mod.modelosGemini(env, "padrao").some((m) => m.startsWith("gemini-2.5")), "cadeia abre no 3.1 e sem 2.5 (4500)");

// 404 no primario, sucesso na reserva: provedor limpo, modelo marcado
let r = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, async (url) => String(url).includes("gemini-3.5-flash:") ? resp(200, corpoOk) : resp(404, { error: { message: "not found" } }));
ok(r.texto === "Resposta viva do provedor." && r.modelo === "gemini-3.5-flash", "404 no primario: reserva responde");
ok(mod.statusModelosGemini()["gemini-3.1-flash-lite"].status === 404 && mod.statusModelosGemini()["gemini-3.5-flash"].status === 200, "status por modelo: 404 e 200 separados");
ok(mod.ultimoMotivoLLM().status === 200 && mod.ultimoMotivoLLM().motivo === "", "sucesso limpa o motivo do provedor");

// 429 no primario (cota por modelo) cai para a reserva
r = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, async (url) => String(url).includes("gemini-3.5-flash:") ? resp(200, corpoOk) : resp(429, { error: { message: "quota" } }));
ok(r.texto === "Resposta viva do provedor.", "429 no primario: proximo modelo responde");

// MAX_TOKENS: continua de onde parou e fecha a frase
let chamadas = 0;
r = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, async (url) => {
  if (String(url).includes("/models?")) return resp(200, { models: [{ name: "models/gemini-3.5-flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemini-3.1-flash-lite", supportedGenerationMethods: ["generateContent"] }] });
  chamadas++;
  if (chamadas === 1) return resp(200, { candidates: [{ content: { parts: [{ text: "Vamos agir para reverter esse cenario" }] }, finishReason: "MAX_TOKENS" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 50 } });
  return resp(200, { candidates: [{ content: { parts: [{ text: "chamando os clientes antigos hoje." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8 } });
});
ok(r.texto.includes("reverter esse cenario chamando os clientes antigos hoje."), "MAX_TOKENS continua e completa a frase");
ok(mod.apararFraseCompleta("Primeira frase completa. Segunda cortada no meio") === "Primeira frase completa.", "apara ate a ultima frase completa");
ok(mod.parouPorTetoSaida("gemini", { candidates: [{ finishReason: "MAX_TOKENS" }] }), "detecta parada por teto");

// filtro de nicho do mercado
ok(out.videoDoNicho("Implante dentário sem dor: guia completo", "", "implante dentário"), "video do nicho passa");
ok(!out.videoDoNicho("When she started playing temple run #aesthetic #kpop", "", "implante dentário"), "video fora do nicho nao passa");
ok(!out.videoDoNicho("#cutebabies #aesthetic", "", "harmonização facial"), "bebe aesthetic nao e harmonizacao");

// ---------- Comportamento: frase unica (funcoes da tela) ----------
function extraiFn(fonte, nome) {
  let i = fonte.indexOf("function " + nome + "(");
  if (i < 0) return "";
  let prof = 0, j = fonte.indexOf("{", i);
  for (let k = j; k < fonte.length; k++) { if (fonte[k] === "{") prof++; if (fonte[k] === "}") { prof--; if (!prof) return fonte.slice(i, k + 1); } }
  return "";
}
const codigo = ["semAcento", "honrarFormatoPedido", "fraseUnicaValida", "respostaDiretaUmaFrase", "explicarConceito", "vocabNicho", "pacoteComandoNicho"].map(n => extraiFn(html, n)).join("\n")
  + "\n" + html.slice(html.indexOf("const CONCEITOS_GOVERNANCA"), html.indexOf("};", html.indexOf("const CONCEITOS_GOVERNANCA")) + 2)
  + "\n" + html.slice(html.indexOf("const VOCAB_SUBNICHO"), html.indexOf("];", html.indexOf("const VOCAB_SUBNICHO")) + 2)
  + "\n" + html.slice(html.indexOf("const PACOTES_COMANDO_TIPO"), html.indexOf("};", html.indexOf("const PACOTES_COMANDO_TIPO")) + 2)
  + "\n" + html.slice(html.indexOf("const ROT ="), html.indexOf("};", html.indexOf("const ROT =")) + 2)
  + "\n" + html.slice(html.indexOf("const VOCAB_TIPO"), html.indexOf("};", html.indexOf("const VOCAB_TIPO")) + 2);
const fn = new Function(codigo + "\nreturn { fraseUnicaValida, respostaDiretaUmaFrase, honrarFormatoPedido };");
const tela = fn();
const pedido = "Resuma em uma frase por que triagem antes do WhatsApp aumenta agendamento";
ok(!tela.fraseUnicaValida("No second sentence?", pedido), "vazamento de formato rejeitado");
const direta = tela.respostaDiretaUmaFrase(pedido, { perfil: { nicho: "clínica médica saúde estética", nichoTipo: "saude" } });
ok(tela.fraseUnicaValida(direta, pedido) && /triagem/i.test(direta), "frase direta menciona triagem e e valida: " + direta.slice(0, 60));
ok(tela.honrarFormatoPedido("No second sentence? A triagem filtra quem tem perfil antes da conversa e por isso mais gente agenda.", pedido).startsWith("A triagem"), "honrador pula a frase de formato");

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
