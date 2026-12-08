// Testes do PR 13 — ferramentas do Henrique da IA (Qwen3-TTS, Tribunal de
// IAs, códigos de foto + 8K, vídeo com áudio MiniMax H3, sons da Openverse).
// Roda com: node test/pr13.test.mjs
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

// ---- extrator de funções puras do index.html (mesmo padrão do PR 8/9) ----
function extrairFonte(nome) {
  const padroes = [new RegExp("function " + nome + "\\s*\\("), new RegExp("const " + nome + "\\s*=")];
  let idx = -1;
  for (const p of padroes) { const m = p.exec(html); if (m) { idx = m.index; break; } }
  if (idx < 0) throw new Error("função não encontrada no index.html: " + nome);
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
  "diagnosticoServidor", "seloIA",
  "CODIGOS_FOTO", "aplicarCodigoFoto", "pontuarIdeia", "julgarIdeiaGuiada",
  "VOZES_SISTEMA", "ITENS_EM_BREVE", "NOVIDADES",
];
const tmpFront = "/tmp/pr13-extraido.mjs";
writeFileSync(tmpFront,
  "let cacheDiagServidor;\nasync function tokenSessao() { return \"token-teste\"; }\n"
  + nomes.map(extrairFonte).join("\n") + "\nexport { " + nomes.join(", ") + " };\n");
const F = await import(tmpFront);

// ---- endpoints TS compilados com esbuild ----
function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("lib/server/handlers/health.ts", "/tmp/pr13-health.mjs");
compilar("lib/server/handlers/voz.ts", "/tmp/pr13-voz.mjs");
compilar("lib/server/handlers/tribunal.ts", "/tmp/pr13-tribunal.mjs");
compilar("lib/server/handlers/fal.ts", "/tmp/pr13-fal.mjs");
compilar("lib/server/handlers/stock.ts", "/tmp/pr13-stock.mjs");
compilar("api/[...rota].ts", "/tmp/pr13-roteador.mjs");
const saude = await import("/tmp/pr13-health.mjs");
const voz = await import("/tmp/pr13-voz.mjs");
const tribunal = await import("/tmp/pr13-tribunal.mjs");
const fal = await import("/tmp/pr13-fal.mjs");
const stock = await import("/tmp/pr13-stock.mjs");
const roteador = await import("/tmp/pr13-roteador.mjs");

// ---- harness ----
let passou = 0, falhou = 0;
const falhas = [];
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; falhas.push(nome); console.error("FALHOU: " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }
const CIFRAO = "R" + "$";

// ============ 1. Voz: chave, vozes, validação e corpo ============
{
  eq(voz.resolverChaveVoz("sk-x").origem, "centralizada", "voz: com chave, centralizada");
  eq(voz.resolverChaveVoz("").origem, "nenhuma", "voz: sem chave, nenhuma");
  eq(voz.resolverChaveVoz(undefined).origem, "nenhuma", "voz: chave ausente, nenhuma");
  ok(Array.isArray(voz.VOZES_QWEN) && voz.VOZES_QWEN.length >= 6, "voz: lista de vozes do sistema presente");
  ok(voz.VOZES_QWEN.map(v => v.id).includes("Cherry"), "voz: Cherry é voz do sistema");
  ok(voz.VOZES_QWEN.map(v => v.id).includes("Serena") && voz.VOZES_QWEN.map(v => v.id).includes("Ethan"), "voz: Serena e Ethan são vozes do sistema");
  ok(voz.VOZES_QWEN.every(v => v.id && v.nome && v.desc), "voz: cada voz tem id, nome e descrição");
  eq(voz.validarPedidoVoz("", "Cherry", "").ok, false, "voz: texto vazio, inválido");
  eq(voz.validarPedidoVoz("oi", "Cherry", "").ok, false, "voz: texto com 2 caracteres, inválido");
  eq(voz.validarPedidoVoz("x".repeat(601), "Cherry", "").ok, false, "voz: texto maior que 600, inválido");
  eq(voz.validarPedidoVoz("Olá, bom dia.", "Cherry", "").ok, true, "voz: pedido válido");
  eq(voz.validarPedidoVoz("Olá, bom dia.", "", "voz-clonada-123").ok, true, "voz: voz personalizada vale sem voz do sistema");
  eq(voz.validarPedidoVoz("Olá, bom dia.", "", "").ok, false, "voz: sem voz e sem personalizada, inválido");
  eq(voz.validarPedidoVoz("Olá, bom dia.", "VozQueNaoExiste", "").ok, false, "voz: voz desconhecida, inválido");
  eq(voz.validarPedidoVoz("Olá, bom dia.", "Cherry", "x".repeat(121)).ok, false, "voz: id personalizado grande demais, inválido");
  eq(voz.escolherVoz("Serena", "voz-clonada-1"), "voz-clonada-1", "voz: a personalizada vence a do sistema");
  eq(voz.escolherVoz("Serena", ""), "Serena", "voz: sem personalizada, vale a do sistema");
  eq(voz.escolherVoz("VozQueNaoExiste", ""), "Cherry", "voz: voz desconhecida cai na Cherry");
  eq(voz.escolherVoz("", ""), "Cherry", "voz: sem voz, cai na Cherry");
  const corpo = voz.montarCorpoVoz("Olá, tudo bem?", "Cherry");
  eq(corpo.model, "qwen3-tts-flash", "voz: corpo com o modelo qwen3-tts-flash");
  eq(corpo.input.text, "Olá, tudo bem?", "voz: corpo com o texto");
  eq(corpo.input.voice, "Cherry", "voz: corpo com a voz");
  eq(corpo.input.language_type, "Portuguese", "voz: corpo em português");
  ok(!JSON.stringify(corpo).includes("sk-"), "voz: corpo sem chave");
  eq(voz.extrairAudioVoz({ output: { audio: { url: "https://exemplo.com/a.wav", expires_at: 1234567890 } } }), { url: "https://exemplo.com/a.wav", expiraEm: 1234567890 }, "voz: URL e expiração do áudio");
  eq(voz.extrairAudioVoz({}), { url: "", expiraEm: 0 }, "voz: sem áudio, vazio");
}

// ============ 2. Tribunal: validação, sistema e parse ============
{
  eq(tribunal.validarIdeia("curto").ok, false, "tribunal: ideia curta demais, inválida");
  eq(tribunal.validarIdeia("Vender pacotes de posts para clínicas de estética de Indaiatuba que já anunciam.").ok, true, "tribunal: ideia válida");
  eq(tribunal.validarIdeia("x".repeat(3001)).ok, false, "tribunal: ideia maior que 3000, inválida");
  const s = tribunal.montarSistemaTribunal("Estética", "Clínica Sorriso");
  ok(s.includes("O QUE ACREDITA") && s.includes("O CÉTICO") && s.includes("O INVESTIDOR") && s.includes("O JUIZ"), "tribunal: sistema tem as quatro vozes");
  ok(s.includes("VEREDITO") && s.includes("CONSTRUIR") && s.includes("CORRIGIR") && s.includes("DESISTIR"), "tribunal: sistema tem os três vereditos");
  ok(s.includes("Estética") && s.includes("Clínica Sorriso"), "tribunal: sistema leva nicho e empresa");
  ok(!s.includes(CIFRAO) && !s.includes("Viver de IA"), "tribunal: sistema sem preço e sem Viver de IA");
  const texto = "VEREDITO: CONSTRUIR\nO QUE ACREDITA: O público está claro.\nO CÉTICO: O canal pode falhar.\nO INVESTIDOR: O esforço é baixo.\nO JUIZ: Público e oferta claros.\nPRÓXIMO PASSO 1: Escrever a oferta.\nPRÓXIMO PASSO 2: Mostrar para 3 pessoas.\nPRÓXIMO PASSO 3: Definir o próximo passo do cliente.";
  const j = tribunal.parsearJulgamento(texto);
  eq(j.veredito, "CONSTRUIR", "tribunal: parse lê CONSTRUIR");
  eq(j.acredita, "O público está claro.", "tribunal: parse lê o que acredita");
  eq(j.cetico, "O canal pode falhar.", "tribunal: parse lê o cético");
  eq(j.investidor, "O esforço é baixo.", "tribunal: parse lê o investidor");
  eq(j.juiz, "Público e oferta claros.", "tribunal: parse lê o juiz");
  eq(j.proximosPassos.length, 3, "tribunal: parse lê os 3 próximos passos");
  eq(tribunal.lerVeredito("VEREDITO: DESISTIR"), "DESISTIR", "tribunal: lê DESISTIR");
  eq(tribunal.lerVeredito("sem veredito nenhum"), "CORRIGIR", "tribunal: sem veredito, cai em CORRIGIR");
  const vazio = tribunal.parsearJulgamento("");
  eq(vazio.veredito, "CORRIGIR", "tribunal: texto vazio, CORRIGIR");
  eq(vazio.proximosPassos, [], "tribunal: texto vazio, sem passos");
  eq(tribunal.lerCampoJulgamento(texto, "O JUIZ"), "Público e oferta claros.", "tribunal: lê campo com acento");
  eq(tribunal.lerCampoJulgamento(texto, "CAMPO INEXISTENTE"), "", "tribunal: campo inexistente, vazio");
}

// ============ 3. Vídeo com áudio: proporção, duração, corpo e URL ============
{
  eq(fal.proporcaoVideoFal("feed"), "16:9", "vídeo: feed é 16:9");
  eq(fal.proporcaoVideoFal("stories"), "9:16", "vídeo: stories é 9:16");
  eq(fal.proporcaoVideoFal("outro"), "16:9", "vídeo: formato desconhecido cai no 16:9");
  eq(fal.duracaoVideoFal("10"), "10", "vídeo: 10 segundos vale");
  eq(fal.duracaoVideoFal("5"), "5", "vídeo: 5 segundos vale");
  eq(fal.duracaoVideoFal("15"), "5", "vídeo: duração fora do par cai em 5");
  eq(fal.duracaoVideoFal(undefined), "5", "vídeo: sem duração, 5");
  const t2v = fal.montarCorpoVideoH3("dona da clínica sorrindo e dizendo olá", "", "stories", "5", "Estética", "Clínica Sorriso");
  eq(t2v.modelo, "minimax/h3-max/text-to-video", "vídeo: sem imagem, texto para vídeo");
  eq(t2v.corpo.aspect_ratio, "9:16", "vídeo: stories vertical");
  eq(t2v.corpo.duration, "5", "vídeo: duração 5");
  eq(t2v.corpo.resolution, "768p", "vídeo: resolução 768p");
  ok(String(t2v.corpo.prompt).includes("dona da clínica sorrindo"), "vídeo: prompt mantém o pedido");
  ok(String(t2v.corpo.prompt).includes("Estética") && String(t2v.corpo.prompt).includes("Clínica Sorriso"), "vídeo: prompt leva nicho e empresa");
  ok(!String(t2v.corpo.prompt).includes("Elite 360"), "vídeo: prompt nunca leva a marca do sistema");
  const i2v = fal.montarCorpoVideoH3("a mulher acena", "https://exemplo.com/foto.jpg", "feed", "10", "Estética", "Clínica Sorriso");
  eq(i2v.modelo, "minimax/h3-max/image-to-video", "vídeo: com imagem, imagem para vídeo");
  eq(i2v.corpo.image_url, "https://exemplo.com/foto.jpg", "vídeo: imagem de início");
  eq(i2v.corpo.duration, "10", "vídeo: duração 10");
  ok(!("aspect_ratio" in i2v.corpo), "vídeo: imagem para vídeo não leva proporção");
  eq(fal.extrairVideoFal({ video: { url: "https://exemplo.com/v.mp4" } }), "https://exemplo.com/v.mp4", "vídeo: URL do vídeo");
  eq(fal.extrairVideoFal({}), "", "vídeo: sem vídeo, URL vazia");
  eq(fal.extrairStatusUrlFal({ response_url: "https://queue.fal.run/abc" }), "https://queue.fal.run/abc", "vídeo: URL de consulta da fila");
  eq(fal.extrairStatusUrlFal({}), "", "vídeo: sem URL de consulta, vazia");
}

// ============ 4. Sons da Openverse: normalização e duração ============
{
  const a = stock.normalizarAudioOpenverse({ url: "https://exemplo.com/som.mp3", title: "Aplauso", creator: "Ana", license: "by", foreign_landing_url: "https://freesound.org/som", duration: 7230 });
  eq(a.fonte, "Openverse", "som: Openverse marca a fonte");
  eq(a.url, "https://exemplo.com/som.mp3", "som: URL do som");
  eq(a.titulo, "Aplauso", "som: título do som");
  eq(a.autor, "Ana", "som: autor do som");
  eq(a.duracaoSeg, 7, "som: duração em milissegundos vira segundos");
  eq(a.licenca, "by", "som: licença do som");
  ok(a.pagina.includes("freesound.org"), "som: link da fonte");
  eq(stock.normalizarAudioOpenverse({}).titulo, "Som sem título", "som: sem título, padrão");
  eq(stock.normalizarAudioOpenverse({}).duracaoSeg, 0, "som: sem duração, zero");
  eq(stock.formatarDuracaoAudio(7), "0:07", "som: 7 segundos formata 0:07");
  eq(stock.formatarDuracaoAudio(65), "1:05", "som: 65 segundos formata 1:05");
  eq(stock.formatarDuracaoAudio(0), "0:00", "som: zero formata 0:00");
}

// ============ 5. Health: voz entra no diagnóstico ============
{
  eq(saude.diagnosticoServidor({ DASHSCOPE_API_KEY: "sk-x" }).voz, true, "health: com DASHSCOPE_API_KEY, voz true");
  eq(saude.diagnosticoServidor({}).voz, true, "health: sem chave de voz, voz do sistema segue ligada");
  const vazio = saude.diagnosticoServidor({});
  eq(vazio, { supabase: false, nuvemServidor: false, metaToken: false, youtube: false, metaAds: false, googleOAuth: false, llm: false, gemini: false, claude: false, groq: false, transcricao: false, fal: false, runway: false, stock: false, canva: false, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: false, melhoria: false, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: false, publicacao: false, vozIA: true, estudioVoz: false, midiaProjetos: false, integracoes: false, skills: false, photoshop: false, photopea: true, editoresPro: true, vozNatural: false, elevenlabs: false, ugc: true, ugcGeracao: false }, "health: sem nada configurado, tudo false menos a busca de domínios (com voz)");
  const cheio = saude.diagnosticoServidor({ SUPABASE_URL: "u", SUPABASE_ANON_KEY: "a", META_AD_LIBRARY_TOKEN: "m", YOUTUBE_API_KEY: "y", META_ADS_APP_ID: "i", META_ADS_APP_SECRET: "s", GOOGLE_OAUTH_CLIENT_ID: "g", GOOGLE_OAUTH_CLIENT_SECRET: "h", OPENAI_API_KEY: "o", GEMINI_API_KEY: "ge", ANTHROPIC_API_KEY: "an", RUNWAY_API_KEY: "rw", DEEPGRAM_API_KEY: "d", FAL_KEY: "f", UNSPLASH_ACCESS_KEY: "un", CANVA_CLIENT_ID: "c", CANVA_CLIENT_SECRET: "cs", DASHSCOPE_API_KEY: "sk", HOSTINGER_API_TOKEN: "ht", VERCEL_TOKEN: "vt" });
  eq(cheio, { supabase: true, nuvemServidor: false, metaToken: true, youtube: true, metaAds: true, googleOAuth: true, llm: true, gemini: true, claude: true, groq: false, transcricao: true, fal: true, runway: true, stock: true, canva: true, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: true, melhoria: true, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: true, publicacao: true, vozIA: true, estudioVoz: true, midiaProjetos: true, integracoes: true, skills: true, photoshop: false, photopea: true, editoresPro: true, vozNatural: true, elevenlabs: false, ugc: true, ugcGeracao: true }, "health: com tudo configurado, tudo true (com voz)");
}

// ============ 6. Front: códigos de foto e tribunal guiado ============
{
  eq(F.CODIGOS_FOTO.length, 6, "foto: 6 modelos (5 códigos + 8K)");
  for (const id of ["rosto", "estudio", "nitidez", "limpar", "pose", "oito-k"]) ok(F.CODIGOS_FOTO.some(c => c.id === id), "foto: código " + id + " presente");
  ok(F.CODIGOS_FOTO.every(c => c.t && c.c), "foto: cada código tem título e texto");
  ok(!JSON.stringify(F.CODIGOS_FOTO).includes(CIFRAO) && !JSON.stringify(F.CODIGOS_FOTO).includes("Viver de IA"), "foto: códigos sem preço e sem Viver de IA");
  eq(F.aplicarCodigoFoto("rosto", ""), F.CODIGOS_FOTO.find(c => c.id === "rosto").c, "foto: pedido vazio, vale o código");
  const aplicado = F.aplicarCodigoFoto("estudio", "pote de creme");
  ok(aplicado.startsWith("pote de creme") && aplicado.includes("/studio quality"), "foto: código entra depois do pedido");
  eq(F.aplicarCodigoFoto("rosto", F.CODIGOS_FOTO.find(c => c.id === "rosto").c), F.CODIGOS_FOTO.find(c => c.id === "rosto").c, "foto: mesmo código duas vezes, não duplica");
  eq(F.aplicarCodigoFoto("inexistente", "pedido"), "pedido", "foto: código inexistente, pedido intacto");
  const completa = F.julgarIdeiaGuiada("Vou oferecer pacotes de posts para clínicas de estética de Indaiatuba que já anunciam no Instagram, e já vendi para duas clínicas com resultado.", "Estética");
  eq(completa.veredito, "CONSTRUIR", "tribunal guiado: ideia completa, CONSTRUIR");
  eq(completa.proximosPassos.length, 3, "tribunal guiado: 3 próximos passos");
  ok(completa.acredita && completa.cetico && completa.investidor && completa.juiz, "tribunal guiado: as quatro vozes falam");
  const vazia = F.julgarIdeiaGuiada("fazer alguma coisa legal", "Estética");
  eq(vazia.veredito, "DESISTIR", "tribunal guiado: ideia sem base, DESISTIR");
  const parcial = F.julgarIdeiaGuiada("Vou oferecer um serviço novo para clínicas de estética.", "Estética");
  eq(parcial.veredito, "CORRIGIR", "tribunal guiado: ideia parcial, CORRIGIR");
  ok(!JSON.stringify(completa).includes(CIFRAO) && !JSON.stringify(vazia).includes("Viver de IA"), "tribunal guiado: sem preço e sem Viver de IA");
  const p = F.pontuarIdeia("Vou oferecer pacotes para clínicas de estética que perdem clientes e já atendi duas clínicas pelo Instagram.");
  eq(p.total, 5, "tribunal guiado: ideia completa pontua 5");
  eq(F.pontuarIdeia("").total, 0, "tribunal guiado: ideia vazia pontua 0");
  eq(F.VOZES_SISTEMA.map(v => v[0]).join(","), voz.VOZES_QWEN.map(v => v.id).join(","), "voz: vozes do front iguais às do servidor");
}

// ============ 7. Roteador: as duas rotas novas existem ============
{
  ok(typeof roteador.ROTAS.voz === "function", "rotas: /api/voz existe no roteador");
  ok(typeof roteador.ROTAS.tribunal === "function", "rotas: /api/tribunal existe no roteador");
  eq(Object.keys(roteador.ROTAS).length, 40, "rotas: 35 rotas de um só segmento (parte 4 soma push, leads, meta-leads, icone, hub de agendas, leads Meta e analítica; Site Pro soma sitepro; Estúdio soma voz-estudio e midia-projetos)");
  const funcoes = (await import("node:fs")).readdirSync(path.join(raiz, "api")).filter((f) => f.endsWith(".ts"));
  eq(funcoes, ["[...rota].ts", "instagram.ts", "voz-fala.ts"], "funções: ainda só o roteador e o webhook do Instagram em api/");
}

// ============ 8. Render: as seções novas existem no index.html ============
{
  ok(html.includes('id="sec-voz"'), "render: seção de voz existe");
  ok(html.includes('id="sec-tribunal"'), "render: seção do tribunal existe");
  ok(html.includes("Voz com IA · narração e mascote"), "render: título da voz");
  ok(html.includes("Tribunal de IAs · julgar ideia e oferta"), "render: título do tribunal");
  ok(html.includes("Gerar narração"), "render: botão de gerar narração");
  ok(html.includes("Julgar minha ideia"), "render: botão de julgar a ideia");
  ok(html.includes("Gerar vídeo com áudio"), "render: botão de gerar vídeo com áudio");
  ok(html.includes("Verificar vídeo"), "render: botão de verificar o vídeo");
  ok(html.includes("Sons e efeitos para os vídeos"), "render: bloco de sons");
  ok(html.includes("Buscar sons"), "render: botão de buscar sons");
  ok(html.includes("Travar o rosto") && html.includes("Cara de estúdio") && html.includes("Mais nitidez") && html.includes("Limpar") && html.includes("Mudar a pose") && html.includes("Foto 8K"), "render: os 6 modelos de foto no editor");
  ok(html.includes("Voz com IA · narração e mascote") && html.includes("Tribunal de IAs · julgar ideia e oferta"), "menu: voz e tribunal no menu");
  ok(html.includes("Vídeo com áudio") && html.includes("Sons e efeitos para vídeos"), "menu: vídeo e sons no menu");
  ok(html.includes("/api/voz") && html.includes("/api/tribunal"), "render: front chama /api/voz e /api/tribunal");
  ok(html.includes('"video"') && html.includes('"video-status"') && html.includes('"audio"'), "render: front usa as ações de vídeo e áudio");
  ok(html.includes("2026.12.06.3500"), "render: versão 2026.12.06.3500");
  ok(html.includes("id: 30"), "render: Novidades id 30");
  ok(!html.includes("2026.12.05.0900"), "render: versão antiga não aparece mais");
  ok(html.includes("Voz clonada (id da voz, opcional)"), "render: campo da voz clonada");
  ok(html.includes("O link do áudio vale por 24 horas"), "render: aviso de validade do áudio");
}

// ============ 9. Em breve: voz com IA saiu, resto só benefício ============
{
  const src = extrairFonte("ITENS_EM_BREVE");
  ok(!src.includes("Falta"), "em breve: nenhum item diz o que falta");
  ok(!src.includes(CIFRAO), "em breve: nenhum preço nos itens");
  ok(!src.includes("Viver de IA"), "em breve: zero Viver de IA");
  const ids = F.ITENS_EM_BREVE.map(i => i.id);
  ok(!ids.includes("voz-ia"), "em breve: voz-ia saiu do Em breve (agora é real)");
  for (const id of ["agendamento", "enriquecimento", "assinatura", "edicao-nuvem"]) ok(ids.includes(id), "em breve: " + id + " continua no Em breve");
  const nov = F.NOVIDADES.find(n => n.id === 30);
  ok(!!nov, "novidades: id 30 existe");
  ok(!JSON.stringify(nov).includes(CIFRAO) && !JSON.stringify(nov).includes("Viver de IA"), "novidades: id 30 sem preço e sem Viver de IA");
  ok(nov.x.includes("Voz com IA") && nov.x.includes("Tribunal") && nov.x.includes("vídeo com áudio") && nov.x.includes("sons"), "novidades: id 30 cita voz, tribunal, vídeo e sons");
}

// ============ 10. Regras absolutas no que é novo ============
{
  ok(!html.includes("Viver de IA"), "regras: zero Viver de IA no index.html inteiro");
  for (const arq of ["lib/server/handlers/voz.ts", "lib/server/handlers/tribunal.ts", "lib/server/handlers/fal.ts", "lib/server/handlers/stock.ts", "lib/server/handlers/health.ts", "api/[...rota].ts"]) {
    const txt = readFileSync(path.join(raiz, arq), "utf8");
    ok(!txt.includes("Viver de IA"), "regras: zero Viver de IA em " + arq);
    ok(!txt.includes(CIFRAO), "regras: zero preço em " + arq);
  }
  const readme = readFileSync(path.join(raiz, "api", "README.md"), "utf8");
  ok(!readme.includes("Viver de IA"), "regras: zero Viver de IA no README da API");
  ok(readme.includes("DASHSCOPE_API_KEY"), "regras: README documenta a chave da voz");
  ok(readme.includes("voz") && readme.includes("tribunal"), "regras: README documenta as rotas novas");
  ok(readme.includes("MiniMax H3"), "regras: README documenta o vídeo com áudio");
}

console.log("\nPR 13: " + passou + " passaram, " + falhou + " falharam.");
if (falhou) { console.error("Falhas: " + falhas.join(" | ")); process.exit(1); }
