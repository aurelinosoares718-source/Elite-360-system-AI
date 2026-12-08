// Testes do PR 9 — ferramentas externas (Deepgram, fal.ai, stock, YouTube,
// Canva, OpenAI), Em breve novo e diagnóstico estendido.
// Roda com: node test/pr9.test.mjs
// Extrai as funções puras do index.html e os resolvedores dos endpoints TS
// (via esbuild) e roda asserções sem tocar em rede, conta ou dado real.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(raiz, "index.html"), "utf8") + "\n" + readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8"); // 5500: fonte do app fora do index

// ---- shim de localStorage para os testes de isolamento/migração ----
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

// ---- extrator de funções puras do index.html (mesmo padrão do PR 8) ----
function extrairFonte(nome) {
  const padroes = [new RegExp("function " + nome + "\\s*\\("), new RegExp("const " + nome + "\\s*=")];
  let idx = -1;
  for (const p of padroes) { const m = p.exec(html); if (m) { idx = m.index; break; } }
  if (idx < 0) throw new Error("função não encontrada no index.html: " + nome);
  // inclui o "async " quando a função é assíncrona (o padrão casa só "function")
  if (html.slice(Math.max(0, idx - 6), idx) === "async ") idx -= 6;
  let prof = 0, i = idx, aspas = null, regex = false, classe = false, esc = false, comentario = null;
  let prev = "";
  const ultimoSignificativo = (j) => { for (let k = j - 1; k >= idx; k--) { const c = html[k]; if (c !== " " && c !== "\t" && c !== "\n" && c !== "\r") return c; } return ""; };
  for (; i < html.length; i++) {
    const c = html[i], n = html[i + 1] || "";
    if (comentario === "linha") { if (c === "\n") comentario = null; continue; }
    if (comentario === "bloco") { if (c === "*" && n === "/") { comentario = null; i++; } continue; }
    if (aspas) {
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === aspas) aspas = null;
      continue;
    }
    if (regex) {
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === "[") classe = true;
      else if (c === "]") classe = false;
      else if (c === "/" && !classe) regex = false;
      continue;
    }
    if (c === "/" && n === "/") { comentario = "linha"; i++; continue; }
    if (c === "/" && n === "*") { comentario = "bloco"; i++; continue; }
    if (c === "'" || c === '"' || c === "`") { aspas = c; continue; }
    if (c === "/") {
      const p = ultimoSignificativo(i);
      if ("=(:,[!&|?{};".includes(p) || p === "") { regex = true; classe = false; continue; }
    }
    if (c === "{" || c === "[" || c === "(") prof++;
    else if (c === "}" || c === "]") {
      prof--;
      if (prof === 0) {
        let fim = i + 1;
        while (html[fim] === " " || html[fim] === "\t" || html[fim] === "\n" || html[fim] === "\r") fim++;
        if (html[fim] === ";") fim++;
        return html.slice(idx, fim);
      }
    } else if (c === ")") prof--;
    else if (c === ";" && prof === 0) {
      return html.slice(idx, i + 1);
    }
  }
  throw new Error("fim de declaração não encontrado: " + nome);
}

const nomes = [
  "diagnosticoServidor", "gerarTextoIA", "seloIA",
  "base64urlPKCE", "gerarVerificadorPKCE", "desafioPKCE",
  "VERBOS_TAREFA", "sugerirTarefasTranscricao",
  "chaveTranscricoes", "ITENS_EM_BREVE", "NOVIDADES",
];
const tmpFront = "/tmp/pr9-extraido.mjs";
// diagnosticoServidor usa o cache de módulo; tokenSessao é substituído por
// um stub para os testes do gerarTextoIA (a sessão de verdade é do navegador).
const iLimpeza = html.indexOf("function corrigirEspacosTexto");
// 4700: limparTextoProvedor agora chama removerInstrucoesVazadas,
// que usa semAcento: a extracao inclui semAcento antes do bloco.
const blocoLimpeza = iLimpeza >= 0 ? extrairFonte("semAcento") + "\n" + html.slice(iLimpeza, html.indexOf("function portaoQualidade", iLimpeza)) : "";
writeFileSync(tmpFront,
  "let cacheDiagServidor;\nasync function tokenSessao() { return \"token-teste\"; }\n"
  + blocoLimpeza + "\n"
  + nomes.map(extrairFonte).join("\n") + "\nexport { " + nomes.join(", ") + " };\n");
const F = await import(tmpFront);

// ---- endpoints TS compilados com esbuild ----
function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("lib/server/handlers/health.ts", "/tmp/pr9-health.mjs");
compilar("lib/server/handlers/transcribe.ts", "/tmp/pr9-transcribe.mjs");
compilar("lib/server/handlers/fal.ts", "/tmp/pr9-fal.mjs");
compilar("lib/server/handlers/stock.ts", "/tmp/pr9-stock.mjs");
compilar("lib/server/handlers/llm.ts", "/tmp/pr9-llm.mjs");
compilar("lib/server/handlers/canva-oauth.ts", "/tmp/pr9-canva.mjs");
compilar("lib/server/handlers/outliers.ts", "/tmp/pr9-outliers.mjs");
compilar("lib/server/llm.ts", "/tmp/pr9-lib-llm.mjs");
const saude = await import("/tmp/pr9-health.mjs");
const transcribe = await import("/tmp/pr9-transcribe.mjs");
const fal = await import("/tmp/pr9-fal.mjs");
const stock = await import("/tmp/pr9-stock.mjs");
const llmApi = await import("/tmp/pr9-llm.mjs");
const canva = await import("/tmp/pr9-canva.mjs");
const outliers = await import("/tmp/pr9-outliers.mjs");
const llmLib = await import("/tmp/pr9-lib-llm.mjs");

// ---- harness ----
let passou = 0, falhou = 0;
const falhas = [];
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; falhas.push(nome); console.error("FALHOU: " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }
const CIFRAO = "R" + "$";

// ============ 1. Transcrição: tarefas sugeridas ============
{
  eq(F.sugerirTarefasTranscricao(""), [], "transcrição: texto vazio, sem tarefas");
  eq(F.sugerirTarefasTranscricao("O cliente gostou do atendimento."), [], "transcrição: frase sem verbo de ação, sem tarefas");
  const t = F.sugerirTarefasTranscricao("Vou ligar para o cliente amanhã. Preciso enviar a proposta até sexta. O cliente gostou do atendimento.");
  eq(t.length, 2, "transcrição: só as frases com verbo de ação viram tarefa");
  ok(t[0].toLowerCase().includes("ligar"), "transcrição: tarefa de ligar");
  ok(t[1].toLowerCase().includes("enviar"), "transcrição: tarefa de enviar");
  const longa = "Vou agendar " + "a".repeat(250) + ".";
  eq(F.sugerirTarefasTranscricao(longa), [], "transcrição: frase maior que 200 caracteres não vira tarefa");
  const muitas = Array.from({ length: 12 }, (_, i) => "Vou ligar para o cliente " + i + ".").join(" ");
  eq(F.sugerirTarefasTranscricao(muitas).length, 10, "transcrição: no máximo 10 tarefas");
  ok(F.VERBOS_TAREFA.length >= 10, "transcrição: lista de verbos de ação presente");
}

// ============ 2. Deepgram: chave e extração ============
{
  eq(transcribe.resolverChaveDeepgram("chave-x").origem, "centralizada", "deepgram: com chave, centralizada");
  eq(transcribe.resolverChaveDeepgram("").origem, "nenhuma", "deepgram: sem chave, nenhuma");
  eq(transcribe.resolverChaveDeepgram(undefined).origem, "nenhuma", "deepgram: chave ausente, nenhuma");
  const r = transcribe.extrairTranscricaoDeepgram({ results: { channels: [{ alternatives: [{ transcript: "Olá, bom dia.", paragraphs: { paragraphs: [{ sentences: [{ text: "Olá," }, { text: "bom dia." }] }] } }] }] } });
  eq(r.transcricao, "Olá, bom dia.", "deepgram: texto da transcrição");
  ok(r.paragrafos.length >= 1, "deepgram: parágrafos extraídos");
  eq(transcribe.extrairTranscricaoDeepgram({}).transcricao, "", "deepgram: resposta vazia, texto vazio");
}

// ============ 3. fal.ai: chave, tamanho, prompt e URL ============
{
  eq(fal.resolverChaveFal("fal-x").origem, "centralizada", "fal: com chave, centralizada");
  eq(fal.resolverChaveFal("").origem, "nenhuma", "fal: sem chave, nenhuma");
  eq(fal.tamanhoImagemFal("feed"), "square_hd", "fal: feed é quadrado");
  eq(fal.tamanhoImagemFal("stories"), "portrait_4_5", "fal: stories é vertical");
  eq(fal.tamanhoImagemFal("outro"), "square_hd", "fal: formato desconhecido cai no quadrado");
  const p = fal.montarPromptArte("pote de creme em fundo dourado", "Estética", "Clínica Sorriso");
  ok(p.includes("pote de creme em fundo dourado"), "fal: prompt mantém o pedido do usuário");
  ok(p.includes("Estética") && p.includes("Clínica Sorriso"), "fal: prompt leva nicho e empresa");
  ok(p.toLowerCase().includes("sem texto") || p.toLowerCase().includes("no text"), "fal: prompt pede imagem sem texto embutido");
  ok(!p.includes("Elite 360"), "fal: prompt nunca leva a marca do sistema");
  eq(fal.extrairUrlFal({ images: [{ url: "https://exemplo.com/img.png" }] }), "https://exemplo.com/img.png", "fal: URL da imagem gerada");
  eq(fal.extrairUrlFal({}), "", "fal: sem imagem, URL vazia");
}

// ============ 4. Stock: chaves e normalizadores ============
{
  eq(stock.resolverChavesStock({ UNSPLASH_ACCESS_KEY: "u", PIXABAY_API_KEY: "p" }).unsplash, "u", "stock: chave do Unsplash resolvida");
  eq(stock.resolverChavesStock({}).pixabay, "", "stock: sem chave do Pixabay, vazia");
  const u = stock.normalizarFotoUnsplash({ urls: { regular: "https://exemplo.com/u.jpg", small: "https://exemplo.com/u-thumb.jpg" }, user: { name: "Ana" }, links: { html: "https://unsplash.com/foto" }, alt_description: "massagem" });
  eq(u.fonte, "Unsplash", "stock: Unsplash marca a fonte");
  eq(u.url, "https://exemplo.com/u.jpg", "stock: Unsplash URL da foto");
  eq(u.autor, "Ana", "stock: Unsplash autor");
  ok(u.pagina.includes("unsplash.com"), "stock: Unsplash link da fonte");
  const px = stock.normalizarFotoPixabay({ webformatURL: "https://exemplo.com/p.jpg", previewURL: "https://exemplo.com/p-thumb.jpg", user: "Carlos", pageURL: "https://pixabay.com/foto" });
  eq(px.fonte, "Pixabay", "stock: Pixabay marca a fonte");
  eq(px.url, "https://exemplo.com/p.jpg", "stock: Pixabay URL da foto");
  const v = stock.normalizarVideoPixabay({ videos: { medium: { url: "https://exemplo.com/v.mp4", thumbnail: "https://exemplo.com/v-thumb.jpg" } }, user: "Duda", pageURL: "https://pixabay.com/video" });
  eq(v.fonte, "Pixabay", "stock: vídeo do Pixabay marca a fonte");
  eq(v.url, "https://exemplo.com/v.mp4", "stock: vídeo do Pixabay URL");
  const ov = stock.normalizarFotoOpenverse({ url: "https://exemplo.com/o.jpg", thumbnail: "https://exemplo.com/o-thumb.jpg", creator: "Bia", foreign_landing_url: "https://flickr.com/foto", license: "by" });
  eq(ov.fonte, "Openverse", "stock: Openverse marca a fonte");
  eq(ov.autor, "Bia", "stock: Openverse autor");
  eq(stock.normalizarFotoUnsplash({}).url, "", "stock: foto vazia, URL vazia");
}

// ============ 5. YouTube: chave centralizada ligada ao health ============
{
  eq(outliers.resolverChaveYouTube("yt-x").origem, "centralizada", "youtube: com chave, centralizada");
  eq(outliers.resolverChaveYouTube("").origem, "nenhuma", "youtube: sem chave, nenhuma");
  eq(saude.diagnosticoServidor({ YOUTUBE_API_KEY: "yt-x" }).youtube, true, "health: com YOUTUBE_API_KEY, youtube true");
  eq(saude.diagnosticoServidor({}).youtube, false, "health: sem YOUTUBE_API_KEY, youtube false");
}

// ============ 6. Canva: URL de autorização, tamanho e token ============
{
  const url = canva.montarUrlAuthCanva("canva-id", "https://elite-ai-comercial.vercel.app/", "canva", "desafio-abc");
  ok(url.includes("client_id=canva-id"), "canva: URL com o id do aplicativo");
  ok(url.includes("code_challenge=desafio-abc"), "canva: URL com o desafio PKCE");
  ok(url.includes("code_challenge_method=S256"), "canva: PKCE com S256");
  ok(url.includes("design%3Acontent%3Awrite") || url.includes("design:content:write"), "canva: URL pede escopo de escrita de design");
  ok(!url.includes("SECRET") && !url.includes("segredo"), "canva: URL sem segredo");
  eq(canva.tipoDesignCanva("feed"), { type: "custom", width: 1080, height: 1080 }, "canva: feed 1080x1080");
  eq(canva.tipoDesignCanva("stories"), { type: "custom", width: 1080, height: 1920 }, "canva: stories 1080x1920");
  eq(canva.tipoDesignCanva("outro"), { type: "custom", width: 1080, height: 1080 }, "canva: formato desconhecido cai no feed");
  eq(canva.extrairTokenCanva({ access_token: "a", refresh_token: "r", expires_in: 3600 }), { access_token: "a", refresh_token: "r", expires_in: 3600 }, "canva: token extraído");
  eq(canva.extrairTokenCanva({}).access_token, "", "canva: sem token, vazio");
}

// ============ 7. PKCE: verificador e desafio ============
{
  const v = F.gerarVerificadorPKCE();
  ok(v.length >= 43 && /^[A-Za-z0-9_-]+$/.test(v), "pkce: verificador em base64url, 43 caracteres ou mais");
  ok(F.gerarVerificadorPKCE() !== v, "pkce: cada verificador é diferente");
  eq(F.base64urlPKCE(new Uint8Array([251, 255, 191])), "-_-_", "pkce: base64url sem +, / ou =");
  const d = await F.desafioPKCE("verificador-teste");
  eq(d.length, 43, "pkce: desafio SHA-256 tem 43 caracteres");
  ok(/^[A-Za-z0-9_-]+$/.test(d), "pkce: desafio em base64url");
}

// ============ 8. LLM (o cérebro): disponibilidade, validação e corpo ============
{
  eq(llmLib.llmDisponivel({ OPENAI_API_KEY: "sk-x" }), true, "llm: com chave, disponível");
  eq(llmLib.llmDisponivel({}), false, "llm: sem chave, indisponível");
  eq(llmLib.llmDisponivel({ OPENAI_API_KEY: "   " }), false, "llm: chave em branco, indisponível");
  eq(llmLib.validarPedidoLLM("sistema", "usuário").ok, true, "llm: pedido válido");
  eq(llmLib.validarPedidoLLM("", "usuário").ok, false, "llm: sem sistema, inválido");
  eq(llmLib.validarPedidoLLM("sistema", "").ok, false, "llm: sem usuário, inválido");
  eq(llmLib.validarPedidoLLM("sistema", "x".repeat(9001)).ok, false, "llm: usuário maior que 9.000, inválido");
  eq(llmLib.validarPedidoLLM("x".repeat(6001), "usuário").ok, false, "llm: sistema maior que 6.000, inválido");
  eq(llmLib.validarPedidoLLM("x".repeat(5000), "usuário").ok, true, "llm: sistema de 5.000 cabe (comando mestre)");
  const corpo = llmLib.montarCorpoLLM("sistema", "usuário", "gpt-4o-mini", 800);
  eq(corpo.model, "gpt-4o-mini", "llm: corpo com o modelo");
  eq(corpo.messages, [{ role: "system", content: "sistema" }, { role: "user", content: "usuário" }], "llm: corpo com sistema e usuário");
  eq(corpo.max_tokens, 800, "llm: corpo com o limite de tokens");
  eq(llmLib.extrairTextoLLM({ choices: [{ message: { content: "  texto gerado  " } }] }), "texto gerado", "llm: texto extraído e sem espaço extra");
  eq(llmLib.extrairTextoLLM({}), "", "llm: sem resposta, texto vazio");
  eq(llmLib.extrairTextoLLM({ choices: [] }), "", "llm: sem escolhas, texto vazio");
}

// ============ 9. gerarTextoIA no front (fetch simulado) ============
{
  eq(F.seloIA("ia"), "Gerado com IA · revise antes de usar", "selo: gerado com IA");
  eq(F.seloIA("guiado"), "Modelo guiado · revise antes de usar", "selo: modelo guiado");
  // Com a chave: o texto vem do LLM.
  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/health")) return { ok: true, json: async () => ({ llm: true }) };
    return { ok: true, json: async () => ({ texto: "texto gerado pelo cérebro" }) };
  };
  const F1 = await import(tmpFront + "?c=1");
  const r1 = await F1.gerarTextoIA({ sistema: "s", usuario: "u", fallback: "modelo guiado" });
  eq(r1, { texto: "texto gerado pelo cérebro", origem: "ia", aviso: "", provedor: "", modelo: "", nivel: "", custoUSD: 0, tokensEntrada: 0, tokensSaida: 0, cota: null }, "gerarTextoIA: com chave, usa o LLM (parte 3 devolve provedor, custo e cota junto)");
  // Sem a chave: o modelo guiado vale, com aviso.
  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/health")) return { ok: true, json: async () => ({ llm: false }) };
    throw new Error("não deveria chamar o LLM");
  };
  const F2 = await import(tmpFront + "?c=2");
  const r2 = await F2.gerarTextoIA({ sistema: "s", usuario: "u", fallback: "modelo guiado" });
  eq(r2.origem, "guiado", "gerarTextoIA: sem chave, origem guiado");
  eq(r2.texto, "modelo guiado", "gerarTextoIA: sem chave, texto é o modelo guiado");
  ok(r2.aviso.includes("está a caminho"), "gerarTextoIA: sem chave, aviso honesto");
  // Servidor fora: o modelo guiado vale, com aviso.
  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/health")) return { ok: true, json: async () => ({ llm: true }) };
    throw new Error("rede fora");
  };
  const F3 = await import(tmpFront + "?c=3");
  const r3 = await F3.gerarTextoIA({ sistema: "s", usuario: "u", fallback: "modelo guiado" });
  eq(r3.origem, "guiado", "gerarTextoIA: servidor fora, origem guiado");
  eq(r3.texto, "modelo guiado", "gerarTextoIA: servidor fora, texto é o modelo guiado");
}

// ============ 10. Health: só booleans, sem valores ============
{
  const vazio = saude.diagnosticoServidor({});
  eq(vazio, { supabase: false, nuvemServidor: false, metaToken: false, youtube: false, metaAds: false, googleOAuth: false, llm: false, gemini: false, claude: false, groq: false, transcricao: false, fal: false, runway: false, stock: false, canva: false, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: false, melhoria: false, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: false, publicacao: false, vozIA: true, estudioVoz: false, midiaProjetos: false, integracoes: false, skills: false, photoshop: false, photopea: true, editoresPro: true, vozNatural: false, elevenlabs: false, ugc: true, ugcGeracao: false }, "health: sem nada configurado, tudo false menos a busca de domínios (pública)");
  const cheio = saude.diagnosticoServidor({ SUPABASE_URL: "u", SUPABASE_ANON_KEY: "a", META_AD_LIBRARY_TOKEN: "m", YOUTUBE_API_KEY: "y", META_ADS_APP_ID: "i", META_ADS_APP_SECRET: "s", GOOGLE_OAUTH_CLIENT_ID: "g", GOOGLE_OAUTH_CLIENT_SECRET: "h", OPENAI_API_KEY: "o", GEMINI_API_KEY: "ge", ANTHROPIC_API_KEY: "an", RUNWAY_API_KEY: "rw", DEEPGRAM_API_KEY: "d", FAL_KEY: "f", UNSPLASH_ACCESS_KEY: "un", CANVA_CLIENT_ID: "c", CANVA_CLIENT_SECRET: "cs", DASHSCOPE_API_KEY: "sk", HOSTINGER_API_TOKEN: "ht", VERCEL_TOKEN: "vt" });
  eq(cheio, { supabase: true, nuvemServidor: false, metaToken: true, youtube: true, metaAds: true, googleOAuth: true, llm: true, gemini: true, claude: true, groq: false, transcricao: true, fal: true, runway: true, stock: true, canva: true, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: true, melhoria: true, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: true, publicacao: true, vozIA: true, estudioVoz: true, midiaProjetos: true, integracoes: true, skills: true, photoshop: false, photopea: true, editoresPro: true, vozNatural: true, elevenlabs: false, ugc: true, ugcGeracao: true }, "health: com tudo configurado, tudo true");
  eq(saude.diagnosticoServidor({ PIXABAY_API_KEY: "p" }).stock, true, "health: só Pixabay já liga o stock");
  eq(saude.diagnosticoServidor({ SUPABASE_URL: "u" }).supabase, false, "health: Supabase precisa da URL e da chave anônima");
  eq(saude.diagnosticoServidor({ CANVA_CLIENT_ID: "c" }).canva, false, "health: Canva precisa do id e do segredo");
  // O endpoint de verdade: mock de req/res, sem rede.
  const salvo = { ...process.env };
  process.env.OPENAI_API_KEY = "sk-secreta-que-nunca-vaza";
  process.env.DEEPGRAM_API_KEY = "dg-secreta-que-nunca-vaza";
  delete process.env.FAL_KEY;
  let corpo = null, codigo = 0;
  const res = { status: (c) => { codigo = c; return res; }, json: (o) => { corpo = o; return res; } };
  await saude.default({ method: "GET", headers: {} }, res);
  eq(codigo, 200, "health: endpoint responde 200");
  eq(corpo.llm, true, "health: endpoint vê o LLM configurado");
  eq(corpo.transcricao, true, "health: endpoint vê a transcrição configurada");
  eq(corpo.fal, false, "health: endpoint vê o fal.ai desligado");
  ok(!JSON.stringify(corpo).includes("sk-secreta") && !JSON.stringify(corpo).includes("dg-secreta"), "health: nenhum valor de chave vaza na resposta");
  process.env = salvo;
}

// ============ 11. Isolamento por login ============
{
  ok(F.chaveTranscricoes("Ana@exemplo.com") !== F.chaveTranscricoes("bia@exemplo.com"), "isolamento: cada login tem a sua chave de transcrições");
  eq(F.chaveTranscricoes("Ana@exemplo.com"), "elite_transcricoes_ana@exemplo.com", "isolamento: chave por login, e-mail em minúsculo");
  ok(html.includes("chaveTranscricoes(email)"), "isolamento: transcrições salvas por login");
  ok(html.includes("chaveBriefings(email)") && html.includes("chavePropostas(email)"), "isolamento: briefing e proposta já eram por login");
}

// ============ 12. Render: as seções novas existem no index.html ============
{
  ok(html.includes('id="sec-transcricao"'), "render: seção de transcrição existe");
  ok(html.includes("Transcrição de reuniões"), "render: título da transcrição");
  ok(html.includes("Gerar imagem com IA"), "render: botão de gerar imagem com IA");
  ok(html.includes("Buscar foto de fundo gratuita"), "render: busca de foto de fundo");
  ok(html.includes("Conectar Canva"), "render: botão de conectar o Canva");
  ok(html.includes("Criar design no Canva"), "render: botão de criar design no Canva");
  ok(html.includes("Escrever com IA"), "render: botão de escrever o briefing com IA");
  ok(html.includes("Reescrever com IA"), "render: botão de reescrever a resposta com IA");
  ok(html.includes("Gerar com IA"), "render: botão de gerar legendas com IA");
  ok(html.includes("Modelo guiado · revise antes de usar"), "render: selo de modelo guiado");
  ok(html.includes("Gerado com IA") && html.includes("revise antes de usar"), "render: selo de gerado com IA (parte 3 nomeia o provedor)");
  ok(html.includes("Transcrição de reuniões"), "menu: Transcrição de reuniões no menu");
  ok(html.includes("/api/transcribe") && html.includes("/api/fal") && html.includes("/api/stock") && html.includes("/api/canva-oauth") && html.includes("/api/llm"), "render: front chama os 5 endpoints novos");
  ok(html.includes("2026.12.06.3500"), "render: versão 2026.12.06.3500");
  ok(html.includes("id: 29"), "render: Novidades id 29");
  ok(html.includes("Agendamento de posts") && html.includes("E-mail do prospecto na Prospecção") && html.includes("Assinatura eletrônica do contrato") && html.includes("Vídeo pesado montado fora do seu aparelho"), "render: Em breve com os itens novos (só benefício, sem nome de fornecedor na tela)");
  ok(html.includes("Automações sem programação"), "render: automações lançadas (saíram do Em breve)");
  ok(html.includes("está a caminho"), "render: mensagem honesta, benefício primeiro");
  ok(html.includes("nunca a do sistema"), "render: arte leva a marca da empresa do cliente");
}

// ============ 13. Em breve: só benefício, nunca o que falta ============
{
  const src = extrairFonte("ITENS_EM_BREVE");
  ok(!src.includes("Falta"), "em breve: nenhum item diz o que falta");
  ok(!src.includes(CIFRAO), "em breve: nenhum preço nos itens");
  ok(!src.includes("Viver de IA"), "em breve: zero Viver de IA");
  const ids = F.ITENS_EM_BREVE.map(i => i.id);
  for (const id of ["transcricao", "arte-ia", "img-ads", "voz-ia"]) ok(!ids.includes(id), "em breve: " + id + " saiu do Em breve (agora é real)");
  for (const id of ["agendamento", "enriquecimento", "assinatura", "edicao-nuvem"]) ok(ids.includes(id), "em breve: " + id + " está no Em breve");
  const nov = F.NOVIDADES.find(n => n.id === 29);
  ok(!!nov, "novidades: id 29 existe");
  ok(!JSON.stringify(nov).includes(CIFRAO) && !JSON.stringify(nov).includes("Viver de IA"), "novidades: id 29 sem preço e sem Viver de IA");
}

// ============ 14. Regras absolutas no que é novo ============
{
  ok(!html.includes("Viver de IA"), "regras: zero Viver de IA no index.html inteiro");
  for (const arq of ["lib/server/handlers/transcribe.ts", "lib/server/handlers/fal.ts", "lib/server/handlers/stock.ts", "lib/server/handlers/llm.ts", "lib/server/handlers/canva-oauth.ts", "api/canva-tokens.sql", "lib/server/llm.ts"]) {
    const txt = readFileSync(path.join(raiz, arq), "utf8");
    ok(!txt.includes("Viver de IA"), "regras: zero Viver de IA em " + arq);
    ok(!txt.includes(CIFRAO), "regras: zero preço em " + arq);
  }
  const readme = readFileSync(path.join(raiz, "api", "README.md"), "utf8");
  ok(!readme.includes("Viver de IA"), "regras: zero Viver de IA no README da API");
  ok(readme.includes("DEEPGRAM_API_KEY") && readme.includes("FAL_KEY") && readme.includes("UNSPLASH_ACCESS_KEY") && readme.includes("PIXABAY_API_KEY") && readme.includes("CANVA_CLIENT_ID") && readme.includes("YOUTUBE_API_KEY"), "regras: README documenta as variáveis novas");
  ok(readme.includes("remove.bg") && readme.includes("CapCut") && readme.includes("Midjourney") && readme.includes("raspagem"), "regras: README diz o que nunca entra");
  const sql = readFileSync(path.join(raiz, "api", "canva-tokens.sql"), "utf8");
  ok(sql.includes("elite_canva_tokens") && sql.includes("email"), "regras: SQL da tabela de tokens do Canva por login");
}

console.log("\nPR 9: " + passou + " passaram, " + falhou + " falharam.");
if (falhou) { console.error("Falhas: " + falhas.join(" | ")); process.exit(1); }
