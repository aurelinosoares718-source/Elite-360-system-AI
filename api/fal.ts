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
 * FAL_KEY no Vercel), criada uma única vez pelo dono do sistema (sem
 * mensalidade, paga por imagem gerada). A mesma chave serve vídeo
 * (Kling/Veo) e outros modelos depois. A chave nunca vai para o código do
 * cliente e nunca aparece na resposta. Sem a chave, a geração não funciona
 * e o front mostra a mensagem honesta. Sem wrapper não oficial: só a API
 * oficial do fal.ai. Nada de CapCut, Midjourney ou remove.bg aqui.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { cors, type Req, type Res } from "../lib/server/http";

const FAL_SUBMIT = "https://queue.fal.run/fal-ai/flux/schnell";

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
export function montarPromptArte(prompt: string, nicho: string, empresa: string): string {
  const p = String(prompt || "").trim();
  const n = String(nicho || "").trim();
  const e = String(empresa || "").trim();
  const base = "Photorealistic marketing image for a " + (n || "small business") + (e ? " called " + e : "") + ": " + p;
  return base + ". Vibrant, professional, clean composition, no text, no watermark, no logo.";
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
    if (action !== "generate") return res.status(400).json({ error: "ação inválida" });
    const prompt = String(req.body?.prompt || "").trim();
    const formato = String(req.body?.formato || "feed").trim().toLowerCase() === "stories" ? "stories" : "feed";
    const nicho = String(req.body?.nicho || "").trim();
    const empresa = String(req.body?.empresa || "").trim();
    if (prompt.length < 3) return res.status(400).json({ error: "descreva a imagem que você quer gerar" });
    if (prompt.length > 1000) return res.status(400).json({ error: "pedido grande demais" });
    const r0 = resolverChaveFal(process.env.FAL_KEY);
    if (!r0.chave) return res.status(400).json({ error: "a geração de arte por IA ainda não foi configurada: o dono do sistema precisa criar a chave do fal.ai e configurar FAL_KEY no Vercel. Enquanto isso, vale a arte em canvas." });
    const r1 = await fetch(FAL_SUBMIT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Key " + r0.chave },
      body: JSON.stringify({ prompt: montarPromptArte(prompt, nicho, empresa), image_size: tamanhoImagemFal(formato), num_inference_steps: 4, enable_safety_checker: true }),
    });
    const j1: any = await r1.json().catch(() => ({}));
    if (!r1.ok) return res.status(400).json({ error: (j1?.detail || j1?.error) || "o fal.ai recusou a geração — confira a chave e o saldo" });
    const responseUrl = String(j1.response_url || "");
    if (!responseUrl) return res.status(400).json({ error: "o fal.ai não devolveu a imagem" });
    const url = await esperarImagemFal(responseUrl, r0.chave);
    if (!url) return res.status(400).json({ error: "a imagem não ficou pronta a tempo. Tente de novo." });
    return res.status(200).json({ ok: true, url, modelo: "FLUX schnell (fal.ai)", formato });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a imagem" });
  }
}
