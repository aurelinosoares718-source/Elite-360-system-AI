// PR51 (4500): restos da reprova da 4400 (2026-12-07 10:58).
// 1. Espacos colados ("quedade", "antesdo", "de35"): a extracao do
//    Gemini aparava cada pedaco do fluxo. Correcao: sem trim por
//    pedaco + rede de reparo conservadora.
// 2. Cota: 429 no 3.5 e no flash-latest, 200 no 3.1. Correcao:
//    cadeia adaptativa com pausa de 30 min por modelo.
// 3. Arte: gancho cortado em 48 caracteres. Correcao: texto inteiro
//    medido e quebrado dentro da moldura.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.8000"') && html.includes('{ id: 60, v: "2026.12.06.4500"'), "versao 4500 e novidade 60");
ok(html.includes("repararEspacosColados") && llm.includes("repararEspacosColados"), "reparo de espacos no servidor e na tela");
ok(llm.includes("registrarCooldownGemini") && llm.includes("cooldownAte"), "pausa de cota por modelo exposta no diagnostico");
ok(html.includes("apararPalavras(m[1], 120)") && html.includes("tamTitulo >= 24") && html.includes("linhasTitulo.slice(0, 5)") && html.includes("tamSub >= 16"), "arte: gancho inteiro, titulo ate 5 linhas encolhendo");

// ---------- Comportamento: provedor simulado ----------
mkdirSync("/tmp/pr51build", { recursive: true });
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts --module commonjs --target es2022 --outDir /tmp/pr51build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr51build/llm.js");
const env = { GEMINI_API_KEY: "chave-de-teste" };
function resp(status, corpo) { return { ok: status >= 200 && status < 300, status, json: async () => corpo }; }
const listaModelos = { models: [
  { name: "models/gemini-3.1-flash-lite", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-3.5-flash", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
] };
const corpoOk = { candidates: [{ content: { parts: [{ text: "Resposta viva do provedor." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } };

// Reparo: casos exatos da reprova
const casos = [
  ["A quedade 20%", "A queda de 20%"],
  ["antesdo contato", "antes do contato"],
  ["resultadoduradouro", "resultado duradouro"],
  ["planoem etapas", "plano em etapas"],
  ["pacientes de35 a 65", "pacientes de 35 a 65"],
  ["umamensagem", "uma mensagem"],
  ["parao tratamento", "para o tratamento"],
  ["ouna retenção", "ou na retenção"],
];
for (const [entrada, esperado] of casos) ok(mod.repararEspacosColados(entrada) === esperado, "reparo: " + entrada + " -> " + esperado);
// Palavra certa nunca e partida
for (const certa of ["queda", "porque", "comum", "parada", "nada", "depois", "antes", "sempre", "semana", "resultados", "mensagens", "pacientes", "quando", "empresa", "comando"]) {
  ok(mod.repararEspacosColados(certa) === certa, "reparo nao parte palavra certa: " + certa);
}

// Extracao sem trim: pedaco com espaco inicial sobrevive
ok(mod.extrairTextoGemini({ candidates: [{ content: { parts: [{ text: " de 20%" }] } }] }) === " de 20%", "extrairTextoGemini preserva espaco do pedaco");
const delta = mod.deltaStreamGemini('data: {"candidates":[{"content":{"parts":[{"text":" de 20%"}]}}]}');
ok(delta.texto === " de 20%", "delta do fluxo preserva espaco inicial");

// Fluxo completo: pedacos "A queda" + " de 20%" + " no mes." colam certo
function corpoSSE(linhas) {
  const enc = new TextEncoder();
  let i = 0;
  return { getReader: () => ({ read: async () => i < linhas.length ? { done: false, value: enc.encode(linhas[i++]) } : { done: true, value: undefined } }) };
}
let deltas = "";
const rStream = await mod.chamarLLMStream(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, (d) => { deltas += d; }, async (url) => {
  const u = String(url);
  if (u.includes("/models?")) return resp(200, listaModelos);
  return { ok: true, status: 200, body: corpoSSE([
    'data: {"candidates":[{"content":{"parts":[{"text":"A queda"}]}}]}\n',
    'data: {"candidates":[{"content":{"parts":[{"text":" de 20%"}]}}]}\n',
    'data: {"candidates":[{"content":{"parts":[{"text":" no mês."}]}}],"usageMetadata":{"promptTokenCount":10,"candidatesTokenCount":5}}\n',
  ]), json: async () => ({}) };
});
ok(rStream.texto === "A queda de 20% no mês." && deltas === "A queda de 20% no mês.", "fluxo remonta com espacos: " + rStream.texto);

// Cota: 429 no 3.1 poe o modelo em pausa; a chamada seguinte abre no 3.5
let tentativas1 = [];
const r1 = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, async (url) => {
  const u = String(url);
  if (u.includes("/models?")) return resp(200, listaModelos);
  tentativas1.push(u);
  if (u.includes("gemini-3.1-flash-lite")) return resp(429, { error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded." } });
  return resp(200, corpoOk);
});
ok(r1.texto === "Resposta viva do provedor." && r1.modelo === "gemini-3.5-flash", "429 no 3.1 cai para o 3.5 na mesma chamada");
ok(mod.modeloGeminiEmCooldown("gemini-3.1-flash-lite") === true, "3.1 entrou em pausa de cota");
ok(!!mod.statusModelosGemini()["gemini-3.1-flash-lite"]?.cooldownAte, "diagnostico expoe cooldownAte do 3.1");
let tentativas2 = [];
const r2 = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, async (url) => {
  const u = String(url);
  if (u.includes("/models?")) return resp(200, listaModelos);
  tentativas2.push(u);
  return resp(200, corpoOk);
});
ok(r2.modelo === "gemini-3.5-flash" && !tentativas2.some((u) => u.includes("gemini-3.1-flash-lite")), "chamada seguinte pula o modelo em pausa");
const cadeia = mod.modelosGemini(env, "padrao");
ok(cadeia[0] === "gemini-3.1-flash-lite" && cadeia[1] === "gemini-3.5-flash" && cadeia[2] === "gemini-3.5-flash-lite" && cadeia[3] === "gemini-flash-latest", "cadeia adaptativa: 3.1, 3.5, 3.5-lite, latest");

// ---------- Comportamento: arte ----------
const gancho = "Dentadura soltando na hora de comer? O implante devolve a mordida firme, sem medo de sorrir.";
// Extrai quebrarMedida do montarArteInline e roda com medicao falsa
// proporcional (largura = caracteres * fonte * 0.52, margem generosa).
const iQ = html.indexOf("const quebrarMedida");
const blocoQ = html.slice(iQ, html.indexOf("};", iQ) + 2);
const ctxFalso = { _tam: 64, set font(v) { this._tam = Number(String(v).match(/(\d+)px/)?.[1] || 64); }, get font() { return this._tam + "px"; }, measureText: function (t) { return { width: String(t).length * this._tam * 0.52 }; } };
const quebrarMedida = new Function("ctx", blocoQ + "\nreturn quebrarMedida;")(ctxFalso);
let tam = 64, linhas = [];
while (tam >= 24) {
  ctxFalso.font = "800 " + tam + "px Arial, sans-serif";
  linhas = quebrarMedida(gancho, 880);
  if (linhas.length <= 5) break;
  tam -= 4;
}
ok(linhas.join(" ") === gancho, "arte: gancho inteiro em " + linhas.length + " linhas a " + tam + "px, sem corte");
ok(!linhas.some((l) => /\.\.\.|…$/.test(l)) && linhas.every((l) => ctxFalso.measureText(l).width <= 880), "arte: nenhuma linha com reticencias ou fora da moldura");
// textoArteDoPost nao corta mais em 48
function extraiFn(fonte, nome) {
  let i = fonte.indexOf("function " + nome + "(");
  if (i < 0) return "";
  let prof = 0, j = fonte.indexOf("{", i);
  for (let k = j; k < fonte.length; k++) { if (fonte[k] === "{") prof++; if (fonte[k] === "}") { prof--; if (!prof) return fonte.slice(i, k + 1); } }
  return "";
}
writeFileSync("/tmp/pr51-arte.mjs", extraiFn(html, "apararPalavras") + "\n" + extraiFn(html, "textoArteDoPost") + "\nexport { textoArteDoPost };\n");
const arte = await import("/tmp/pr51-arte.mjs");
const doPost = arte.textoArteDoPost("Legenda qualquer.\nTEXTO DA ARTE: " + gancho);
ok(doPost === gancho, "textoArteDoPost entrega o gancho inteiro (" + doPost.length + " caracteres)");

console.log(falhas ? "\nPR51: " + falhas + " falha(s)" : "\nPR51: tudo verde");
process.exit(falhas ? 1 : 0);
