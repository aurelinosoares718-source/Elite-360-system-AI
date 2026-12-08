// PR50 (4400): falhas da reprova da 4300 (2026-12-07 10:30).
// 1. Cadeia instavel: 2.5 da 404 "no longer available to new users",
//    3.1-flash-lite da 503 de demanda. Correcao: gemini-3.5-flash
//    abre a fila, 2.5 fora da cadeia, 503 ganha nova tentativa.
// 2. Post vazou instrucao interna em ingles e comecou cortado.
//    Correcao: limpeza do texto do provedor, validacao de estrutura,
//    regeneracao unica e post guiado como reserva.
// 3. Resposta de vendas rasa (so reconhece e pede permissao, com
//    "eo" colado). Correcao: portao exige primeiro passo concreto
//    de receita e barra espaco colado.
// 4. Uma frase: selo guiado fora do texto da resposta.
// 5. Arte: linha de baixo medida, encolhida e quebrada ate caber.
// 6. Gramatica: juncao do sinal de mercado com ponto final.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const llm = readFileSync("lib/server/llm.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.7900"') && html.includes('{ id: 59, v: "2026.12.06.4400"'), "versao 4500 com historico 4400");
ok(html.includes("limparTextoProvedor") && html.includes("linhaAndaimePrompt") && html.includes("validarEstruturaPost") && html.includes("inicioCortado"), "limpeza e validacao do post na tela");
ok(html.includes("sem primeiro passo concreto de receita") && html.includes("só pede permissão"), "portao exige passo concreto de receita");
ok(html.includes('avisoGuiado: "Resposta guiada, pronta para revisar"'), "uma frase: selo curto fora do texto");
ok(html.includes("linhasRodape") && html.includes("tamSub"), "arte mede subtitulo e rodape ate caber");
ok(html.includes('replace(/([.!?…])?$/, ".")'), "juncao do mercado com ponto final");
ok(llm.includes('"gemini-3.5-flash"') && llm.includes("retentou503"), "cadeia 3.5 primeiro e nova tentativa no 503");

// ---------- Comportamento: provedor simulado ----------
mkdirSync("/tmp/pr50build", { recursive: true });
execSync("npx tsc lib/server/llm.ts lib/server/ferramentas-ia.ts --module commonjs --target es2022 --outDir /tmp/pr50build --skipLibCheck", { stdio: "pipe" });
const mod = await import("/tmp/pr50build/llm.js");
const env = { GEMINI_API_KEY: "chave-de-teste" };
function resp(status, corpo) { return { ok: status >= 200 && status < 300, status, json: async () => corpo }; }
const corpoOk = { candidates: [{ content: { parts: [{ text: "Resposta viva do provedor." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } };

const cadeia = mod.modelosGemini(env, "padrao");
ok(cadeia[0] === "gemini-3.1-flash-lite" && !cadeia.some((m) => m.startsWith("gemini-2.5")), "cadeia abre no 3.1 (4500) e nao tem 2.5: " + cadeia.join(","));
ok(mod.pontuarModeloGemini("gemini-3.1-flash-lite") < mod.pontuarModeloGemini("gemini-3.5-flash") && mod.pontuarModeloGemini("gemini-3.5-flash") < mod.pontuarModeloGemini("gemini-flash-latest") && mod.pontuarModeloGemini("gemini-2.5-flash") === 999, "pontuacao: 3.1, 3.5, latest; 2.5 fora (4500)");

// 503 passageiro: nova tentativa no mesmo modelo responde
let chamadas503 = 0;
let r = await mod.chamarLLM(env, { sistema: "Sistema.", usuario: "Pergunta?", tarefa: "conversa" }, async (url) => {
  const u = String(url);
  if (u.includes("/models?")) return resp(200, { models: [{ name: "models/gemini-3.5-flash", supportedGenerationMethods: ["generateContent"] }] });
  chamadas503++;
  if (chamadas503 === 1) return resp(503, { error: { status: "UNAVAILABLE", message: "This model is currently experiencing high demand." } });
  return resp(200, corpoOk);
});
ok(r.texto === "Resposta viva do provedor." && r.modelo === "gemini-3.5-flash" && chamadas503 === 2, "503 ganha nova tentativa e responde no mesmo modelo");

// ---------- Comportamento: tela ----------
function extraiFn(fonte, nome) {
  let i = fonte.indexOf("function " + nome + "(");
  if (i < 0) i = fonte.indexOf("const " + nome + " =");
  if (i < 0) return "";
  let prof = 0, j = fonte.indexOf("{", i);
  for (let k = j; k < fonte.length; k++) { if (fonte[k] === "{") prof++; if (fonte[k] === "}") { prof--; if (!prof) return fonte.slice(i, k + 1); } }
  return "";
}
const nomes = ["semAcento", "apararPalavras", "honrarFormatoPedido", "detectarQuedaReceita", "palavrasConteudo", "pacoteComandoNicho", "vocabNicho", "normNegocio", "ROT"];
let codigo = "";
for (const n of nomes) { const f = extraiFn(html, n); if (f) codigo += f + "\n"; }
// Bloco novo da 4400 entra por fatia (o contador de chaves quebra
// em regex com "}" dentro).
const iBloco = html.indexOf("function corrigirEspacosTexto");
codigo += html.slice(iBloco, html.indexOf("function formatarAcaoPrimeiro", iBloco)) + "\n";
const fatia = (inicio, fim) => { const i = html.indexOf(inicio); return i >= 0 ? html.slice(i, html.indexOf(fim, i) + fim.length) + "\n" : ""; };
codigo += fatia("const VOCAB_TIPO", "};");
codigo += fatia("const VOCAB_SUBNICHO", "];");
codigo += fatia("const PACOTES_COMANDO_TIPO", "};");
codigo += fatia("const PACOTES_COMANDO_SUBNICHO", "};");
codigo += fatia("const TERMOS_EXCLUSIVOS_NICHO", "};");
codigo += fatia("const FRASES_GENERICAS", "];");
writeFileSync("/tmp/pr50-tela.mjs", codigo + "\nexport { limparTextoProvedor, inicioCortado, validarEstruturaPost, apararPalavras, honrarFormatoPedido, corrigirEspacosTexto, portaoQualidade };\n");
try {
  const tela = await import("/tmp/pr50-tela.mjs");
  const vazado = "*Market signal reference*: Can subtly embed the trend about implants.\n/resultado natural para quem quer sorrir.\nChame no WhatsApp para agendar.";
  const limpo = tela.limparTextoProvedor(vazado);
  ok(!/market signal|subtly/i.test(limpo), "vazamento de instrucao em ingles removido");
  ok(tela.inicioCortado("/resultado natural para quem quer sorrir."), "inicio cortado detectado");
  ok(!tela.inicioCortado("Volte a sorrir sem medo com implante."), "inicio inteiro nao e cortado");
  const postOk = "GANCHO: Dentadura soltando na hora de comer?\n\nLEGENDA:\nNa avaliação, a gente examina e explica cada etapa.\n\nChame no WhatsApp para agendar.\n\n#implantedentario\n\nTEXTO DA ARTE: Volte a sorrir sem medo";
  ok(tela.validarEstruturaPost(postOk).ok, "post completo passa na validacao");
  ok(!tela.validarEstruturaPost("Texto solto sem chamada nem hashtags.").ok, "post incompleto nao passa");
  ok(tela.corrigirEspacosTexto("Vendas caíram.Para reverter, retome eo cliente antigo.") === "Vendas caíram. Para reverter, retome e o cliente antigo.", "espaco colado corrigido");
  const perfil = { nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética" };
  const rasa = tela.portaoQualidade("Entendi, uma queda de 20% preocupa mesmo. Quer que eu monte um plano para você?", "Minhas vendas caíram 20% esse mês, o que eu faço primeiro?", perfil, { contexto: "", exigirProximoPasso: true });
  ok(!rasa.ok, "resposta rasa de vendas recusada: " + rasa.motivos.join("; "));
  const concreta = tela.portaoQualidade("A queda de 20% quase nunca é falta de gente: é vazamento entre o interesse e o fechamento. Primeiro passo de hoje: retome os leads parados com a retomada leve e responda os quentes sem resposta. Próximo passo: rode a varredura do time agora.", "Minhas vendas caíram 20% esse mês, o que eu faço primeiro?", perfil, { contexto: "", exigirProximoPasso: true });
  ok(concreta.ok, "resposta com passo concreto passa: " + concreta.motivos.join("; "));
  ok(tela.apararPalavras("O implante devolve a mordida firme para comer sem medo todos os dias...", 48) === "O implante devolve a mordida firme para comer", "linha longa da arte aparada sem reticencias nem palavra cortada");
  const umaFrase = tela.honrarFormatoPedido("A triagem antes do WhatsApp filtra curiosos e entrega à equipe quem já tem perfil, por isso o agendamento sobe. (Inteligência completa indisponível neste momento: resposta guiada.)", "Resuma em uma frase por que triagem antes do WhatsApp aumenta agendamento");
  ok((umaFrase.match(/[.!?]+/g) || []).length === 1 && !umaFrase.includes("Inteligência completa"), "uma frase entrega so a frase, sem aviso colado");
} catch (e) {
  ok(false, "tela executavel: " + String(e && e.message || e).slice(0, 200));
}

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
