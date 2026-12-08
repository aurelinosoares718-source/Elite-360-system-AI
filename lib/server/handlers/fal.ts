/**
 * POST /api/fal — geração de imagem por IA (fal.ai, FLUX schnell).
 * Corpo: { action: "generate", prompt, formato }.
 * A "geração de arte por IA" do Em breve vira função de verdade: o pedido
 * vira uma imagem gerada pelo FLUX schnell, no formato do feed (quadrado)
 * ou dos stories (vertical). A imagem volta com a URL para usar como fundo
 * no editor de arte, que já coloca o rodapé com o nome da empresa do
 * cliente (nunca a marca Elite 360). A imagem gerada não leva texto: o
 * texto da arte é o do editor, que o sistema acerta melhor.
 * Chave: o servidor usa SÓ UMA chave centralizada (variável de ambiente
 * FAL_KEY no Vercel), criada uma única vez na configuração do servidor (sem
 * mensalidade, paga por imagem gerada). A mesma chave serve vídeo
 * (MiniMax H3, com áudio nativo) e outros modelos depois. A chave nunca vai
 * para o código do cliente e nunca aparece na resposta. Sem a chave, a
 * geração não funciona e o front mostra a mensagem honesta. Sem wrapper não
 * oficial: só a API oficial do fal.ai. Nada de CapCut, Midjourney ou
 * remove.bg aqui. O vídeo demora mais que a imagem: o pedido fica na fila
 * e o front consulta o andamento com "video-status", sem gerar de novo
 * (gerar de novo cobra outra vez).
 */
import { usuarioDaSessao } from "../auth";
import { getStore } from "../store";
import { avaliarCotaIA, mesUsoIA, usoQueContaCota } from "../uso-ia";
import { cors, type Req, type Res } from "../http";

/**
 * Cota mensal por plano também na mídia: cada geração (imagem ou
 * vídeo) conta 1 ação da cota centralizada, igual à escrita com IA.
 * Bateu o limite, a geração pausa e o resto do sistema segue.
 */
async function cotaMidia(email: string) {
  const mes = mesUsoIA(new Date().toISOString());
  let plano = "sem_registro";
  let registros: Awaited<ReturnType<ReturnType<typeof getStore>["listarUsoIA"]>> = [];
  try { const a = await getStore().obterAssinatura(email); if (a) plano = a.plano; } catch {}
  try { registros = await getStore().listarUsoIA(email, mes); } catch {}
  return { mes, cota: avaliarCotaIA(plano, usoQueContaCota(registros), false) };
}

async function registrarGeracaoMidia(email: string, mes: string, tarefa: string, modelo: string, custoUSD: number) {
  try { await getStore().registrarUsoIA({ email, mes, provedor: "fal", modelo, tarefa, tokensEntrada: 0, tokensSaida: 0, custoUSD, chavePropria: false }); } catch {}
}

const FAL_SUBMIT = "https://queue.fal.run/fal-ai/flux/schnell";
// PR 13: vídeo com áudio (MiniMax H3, via fal.ai). O H3 gera o vídeo e o
// áudio nativo juntos (diálogo, efeitos e ambiente descritos no prompt).
// Usa a variante H3 Max do fal.ai (480p/768p, clipes de 5 a 15 segundos),
// que é o H3 pós-treinado pelo fal.ai para aderência ao prompt e velocidade.
// Endpoints: minimax/h3-max/text-to-video e minimax/h3-max/image-to-video.
const FAL_VIDEO_T2V = "minimax/h3-max/text-to-video";
const FAL_VIDEO_I2V = "minimax/h3-max/image-to-video";
const LIMITE_ESPERA_VIDEO_MS = 50000;

/** Pura, testável: proporção do vídeo por formato do post. */
export function proporcaoVideoFal(formato: string): string {
  return String(formato || "").trim().toLowerCase() === "stories" ? "9:16" : "16:9";
}

/** Pura, testável: duração do clipe (5 ou 10 segundos; o padrão é 5). */
export function duracaoVideoFal(duracao: unknown): string {
  return String(duracao || "").trim() === "10" ? "10" : "5";
}

/**
 * Pura, testável: monta o modelo e o corpo do vídeo. Com imagem, o vídeo
 * nasce dela (primeiro quadro); sem imagem, nasce só do texto. O prompt
 * leva o nicho e a empresa do cliente; o diálogo vai escrito no prompt,
 * entre aspas, para o modelo falar.
 */
export function montarCorpoVideoH3(prompt: string, imageUrl: string, formato: string, duracao: unknown, nicho: string, empresa: string): { modelo: string; corpo: Record<string, unknown> } {
  const p = String(prompt || "").trim();
  const img = String(imageUrl || "").trim();
  const n = String(nicho || "").trim();
  const e = String(empresa || "").trim();
  // Estrutura de direção: cena, câmera, som e fala. O pedido do usuário
  // entra inteiro; as linhas de direção só completam o que ele não disse.
  const direcao = " Direção: câmera estável, um movimento só, sem corte brusco; luz natural do ambiente; som ambiente realista, sem música por cima da fala; se houver fala, ela sai exatamente como escrita entre aspas, em português, com boca sincronizada; enquadramento com respiro no topo para a legenda entrar depois; nada de texto, logotipo ou marca dentro do vídeo.";
  const texto = (n || e ? "Vídeo curto para " + (e ? "a empresa " + e : "uma empresa") + (n ? " do nicho " + n : "") + ": " : "") + p + direcao;
  const corpo: Record<string, unknown> = {
    prompt: texto,
    duration: duracaoVideoFal(duracao),
    resolution: "768p",
    prompt_expansion_mode: "on",
    enable_safety_checker: true,
  };
  if (img) {
    corpo.image_url = img;
    return { modelo: FAL_VIDEO_I2V, corpo };
  }
  corpo.aspect_ratio = proporcaoVideoFal(formato);
  return { modelo: FAL_VIDEO_T2V, corpo };
}

/** Pura, testável: tira a URL do vídeo da resposta do fal.ai. */
export function extrairVideoFal(j: any): string {
  const v = j?.video || j?.data?.video || null;
  return String(v?.url || "").trim();
}

/** Pura, testável: tira a URL de consulta da resposta da fila do fal.ai. */
export function extrairStatusUrlFal(j: any): string {
  return String(j?.response_url || j?.status_url || "").trim();
}

async function esperarVideoFal(responseUrl: string, chave: string, msMax: number): Promise<{ url: string; pendente: boolean }> {
  const inicio = Date.now();
  while (Date.now() - inicio < msMax) {
    const r = await fetch(responseUrl, { headers: { Authorization: "Key " + chave } });
    const j: any = await r.json().catch(() => ({}));
    if (j?.status === "COMPLETED") return { url: extrairVideoFal(j), pendente: false };
    if (j?.status === "FAILED") return { url: "", pendente: false };
    if (r.ok && extrairVideoFal(j)) return { url: extrairVideoFal(j), pendente: false };
    await new Promise((res) => setTimeout(res, 3000));
  }
  return { url: "", pendente: true };
}

/** Só a chave centralizada do servidor: o usuário nunca cola chave. Pura, testável. */
export function resolverChaveFal(chaveServidor: string | undefined | null): { chave: string; origem: "centralizada" | "nenhuma" } {
  const central = String(chaveServidor || "").trim();
  if (central) return { chave: central, origem: "centralizada" };
  return { chave: "", origem: "nenhuma" };
}

/** Pura, testável: tamanho da imagem por formato do post. */
export function tamanhoImagemFal(formato: string): string {
  return String(formato || "").trim().toLowerCase() === "stories" ? "portrait_4_5" : "square_hd";
}

/**
 * Pura, testável: monta o prompt da imagem a partir do pedido do usuário,
 * do nicho e da empresa do cliente. Sem texto na imagem (o texto vai no
 * editor), sem preço, sem marca do sistema.
 */
export function montarPromptArte(prompt: string, nicho: string, empresa: string, paleta?: string): string {
  const p = String(prompt || "").trim();
  const n = String(nicho || "").trim();
  const e = String(empresa || "").trim();
  const cores = String(paleta || "").trim();
  // Prompt estruturado: assunto, contexto, composição, luz, estilo e
  // travas. O pedido do usuário entra inteiro como assunto; o resto
  // dirige a cena para a arte nascer pronta para o editor (texto entra
  // depois, no editor, nunca dentro da imagem gerada).
  const partes = [
    "Photorealistic marketing photograph. Subject: " + p + ".",
    "Context: a real " + (n || "small business") + (e ? " called " + e : "") + ", authentic Brazilian small-business setting, real people and real materials, nothing staged like a stock cliché.",
    "Composition: rule of thirds, main subject in the lower two thirds, clean negative space in the top third reserved for a headline that will be added later in the editor, generous margins on all sides.",
    "Lighting: soft natural window light, gentle shadows, true-to-life skin tones.",
    "Style: vibrant but natural color, professional advertising photography, sharp focus on the subject, shallow depth of field on the background.",
  ];
  if (cores) partes.push("Brand palette to respect in props and background accents: " + cores + ".");
  partes.push("Constraints: no text, no watermark, no logo, no distorted hands or faces, no extra fingers, no readable brand names.");
  return partes.join(" ");
}

/**
 * Pura, testável: custo estimado da geração no provedor, declarado antes
 * de gerar (mesma regra do cérebro de IA). Valores públicos do fal.ai
 * conferidos em 2026-12-06: FLUX schnell US$ 0,003 por megapixel
 * (imagem de 1 MP sai por cerca de US$ 0,003); MiniMax H3 Max em 768p
 * US$ 0,08 por segundo. São estimativas do provedor, não preço do
 * Elite 360; o painel do provedor confirma o valor final.
 */
export function custoEstimadoMidia(tipo: string, duracaoSeg?: unknown): { custoUSD: number; detalhe: string } {
  if (String(tipo || "").trim().toLowerCase() === "video") {
    const seg = duracaoVideoFal(duracaoSeg) === "10" ? 10 : 5;
    return { custoUSD: Math.round(seg * 0.08 * 1000) / 1000, detalhe: "vídeo de " + seg + "s no MiniMax H3 Max (768p), estimativa do provedor" };
  }
  return { custoUSD: 0.003, detalhe: "imagem no FLUX schnell (1 MP), estimativa do provedor" };
}

/** Pura, testável: tira a URL da imagem da resposta do fal.ai. */
export function extrairUrlFal(j: any): string {
  const imgs = j?.images || j?.data?.images || [];
  const url = String((Array.isArray(imgs) ? imgs[0] : null)?.url || "").trim();
  return url;
}

async function esperarImagemFal(responseUrl: string, chave: string): Promise<string> {
  const inicio = Date.now();
  while (Date.now() - inicio < 45000) {
    const r = await fetch(responseUrl, { headers: { Authorization: "Key " + chave } });
    const j: any = await r.json().catch(() => ({}));
    if (j?.status === "COMPLETED") return extrairUrlFal(j);
    if (j?.status === "FAILED") return "";
    if (r.ok && extrairUrlFal(j)) return extrairUrlFal(j);
    await new Promise((res) => setTimeout(res, 3000));
  }
  return "";
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action !== "generate" && action !== "video" && action !== "video-status") return res.status(400).json({ error: "ação inválida" });
    const r0 = resolverChaveFal(process.env.FAL_KEY);
    if (!r0.chave) return res.status(400).json({ error: "a geração por IA está a caminho: enquanto isso, a arte em canvas já entrega o post pronto para baixar." });
    const email = String(u.email || "").toLowerCase();
    const { mes, cota } = await cotaMidia(email);
    if (action !== "video-status" && !cota.permitido) {
      return res.status(400).json({ error: "Você já usou as ações de IA deste mês do seu plano. A geração de imagem e vídeo volta no mês que vem, e o restante do sistema continua funcionando.", motivo: "cota", cotaEsgotada: true, cota });
    }
    if (action === "video-status") {
      const statusUrl = String(req.body?.statusUrl || "").trim();
      if (!statusUrl.startsWith("https://queue.fal.run/")) return res.status(400).json({ error: "link de consulta inválido" });
      const r = await esperarVideoFal(statusUrl, r0.chave, 20000);
      if (r.pendente) return res.status(200).json({ ok: true, pendente: true, statusUrl });
      if (!r.url) return res.status(400).json({ error: "o vídeo não ficou pronto. Tente gerar de novo." });
      return res.status(200).json({ ok: true, pendente: false, url: r.url, modelo: "MiniMax H3 (fal.ai)" });
    }
    if (action === "video") {
      const prompt = String(req.body?.prompt || "").trim();
      const imageUrl = String(req.body?.imageUrl || "").trim();
      const formato = String(req.body?.formato || "feed").trim().toLowerCase() === "stories" ? "stories" : "feed";
      const nicho = String(req.body?.nicho || "").trim();
      const empresa = String(req.body?.empresa || "").trim();
      if (prompt.length < 3) return res.status(400).json({ error: "descreva o vídeo que você quer gerar" });
      if (prompt.length > 1000) return res.status(400).json({ error: "pedido grande demais" });
      if (imageUrl && !/^https:\/\//.test(imageUrl)) return res.status(400).json({ error: "a imagem de início precisa ser um link válido" });
      const v = montarCorpoVideoH3(prompt, imageUrl, formato, req.body?.duracao, nicho, empresa);
      const r1 = await fetch("https://queue.fal.run/" + v.modelo, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Key " + r0.chave },
        body: JSON.stringify(v.corpo),
      });
      const j1: any = await r1.json().catch(() => ({}));
      if (!r1.ok) return res.status(400).json({ error: (j1?.detail || j1?.error) || "o gerador de vídeo não respondeu agora: tente de novo em instantes." });
      const statusUrl = extrairStatusUrlFal(j1);
      if (!statusUrl) return res.status(400).json({ error: "o fal.ai não devolveu o vídeo" });
      const custoV = custoEstimadoMidia("video", req.body?.duracao);
      await registrarGeracaoMidia(email, mes, "video", "MiniMax H3 (fal.ai)", custoV.custoUSD);
      const r2 = await esperarVideoFal(statusUrl, r0.chave, LIMITE_ESPERA_VIDEO_MS);
      if (r2.pendente) return res.status(200).json({ ok: true, pendente: true, statusUrl, modelo: "MiniMax H3 (fal.ai)", custoEstimadoUSD: custoV.custoUSD, aviso: "O vídeo ainda está sendo gerado. Toque em Verificar vídeo em instantes, sem gerar de novo." });
      if (!r2.url) return res.status(400).json({ error: "o vídeo não ficou pronto a tempo. Tente de novo." });
      return res.status(200).json({ ok: true, pendente: false, url: r2.url, modelo: "MiniMax H3 (fal.ai)", formato, custoEstimadoUSD: custoV.custoUSD });
    }
    const prompt = String(req.body?.prompt || "").trim();
    const formato = String(req.body?.formato || "feed").trim().toLowerCase() === "stories" ? "stories" : "feed";
    const nicho = String(req.body?.nicho || "").trim();
    const empresa = String(req.body?.empresa || "").trim();
    if (prompt.length < 3) return res.status(400).json({ error: "descreva a imagem que você quer gerar" });
    if (prompt.length > 1000) return res.status(400).json({ error: "pedido grande demais" });
    const r1 = await fetch(FAL_SUBMIT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Key " + r0.chave },
      body: JSON.stringify({ prompt: montarPromptArte(prompt, nicho, empresa, String(req.body?.paleta || "").slice(0, 200)), image_size: tamanhoImagemFal(formato), num_inference_steps: 4, enable_safety_checker: true }),
    });
    const j1: any = await r1.json().catch(() => ({}));
    if (!r1.ok) return res.status(400).json({ error: (j1?.detail || j1?.error) || "o gerador de imagem não respondeu agora: tente de novo em instantes." });
    const responseUrl = String(j1.response_url || "");
    if (!responseUrl) return res.status(400).json({ error: "o fal.ai não devolveu a imagem" });
    const url = await esperarImagemFal(responseUrl, r0.chave);
    if (!url) return res.status(400).json({ error: "a imagem não ficou pronta a tempo. Tente de novo." });
    await registrarGeracaoMidia(email, mes, "imagem", "FLUX schnell (fal.ai)", custoEstimadoMidia("imagem").custoUSD);
    const depois = await cotaMidia(email);
    return res.status(200).json({ ok: true, url, modelo: "FLUX schnell (fal.ai)", formato, custoEstimadoUSD: custoEstimadoMidia("imagem").custoUSD, cota: depois.cota });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a imagem" });
  }
}
