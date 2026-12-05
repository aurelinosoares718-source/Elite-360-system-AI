/**
 * POST /api/llm — escrita com IA (o cérebro do sistema).
 * Corpo: { action: "complete", sistema, usuario, maxTokens }.
 * Com a chave centralizada OPENAI_API_KEY no Vercel, o pedido vai para o
 * LLM e volta escrito de verdade. Sem a chave, responde 400 com a mensagem
 * honesta e o front usa o modelo guiado (marcado como modelo). A chave
 * nunca vai para o código do cliente e nunca aparece na resposta.
 * O servidor nunca inventa preço, prazo, garantia, cliente ou resultado:
 * o pedido é o que o usuário escreveu, e a resposta é sempre para revisar
 * antes de usar. Nada é enviado, publicado, agendado ou assinado aqui.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { chamarLLM } from "../lib/server/llm";
import { cors, type Req, type Res } from "../lib/server/http";

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action !== "complete") return res.status(400).json({ error: "ação inválida" });
    const sistema = String(req.body?.sistema || "");
    const usuario = String(req.body?.usuario || "");
    const maxTokens = parseInt(req.body?.maxTokens, 10) || 800;
    const r = await chamarLLM(process.env, { sistema, usuario, maxTokens });
    if (r.erro) return res.status(400).json({ error: r.erro, guiado: true });
    return res.status(200).json({ ok: true, texto: r.texto, origem: "ia" });
  } catch {
    return res.status(500).json({ error: "falha ao escrever com IA" });
  }
}
