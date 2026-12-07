/**
 * POST /api/transcribe — transcrição de áudio (Deepgram).
 * Corpo: { action: "transcribe", audioBase64, mime }.
 * A transcrição que estava no Em breve vira função de verdade: o áudio vai
 * para a API do Deepgram (modelo Nova-3, português) e volta o texto, com
 * parágrafos. O texto fica para copiar e gerar as tarefas sugeridas no
 * sistema. Nada é publicado ou enviado sozinho.
 * Chave: o servidor usa SÓ UMA chave centralizada (variável de ambiente
 * DEEPGRAM_API_KEY no Vercel), criada uma única vez na configuração do servidor
 * (conta grátis, sem cartão e sem expiração). A chave nunca vai para o
 * código do cliente e nunca aparece na resposta. Sem a chave, a transcrição
 * não funciona e o front mostra a mensagem honesta. Limite: áudio de até
 * 4 MB em base64 (o limite do corpo da função no servidor).
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";

const DEEPGRAM_URL = "https://api.deepgram.com/v1/listen?model=nova-3&language=pt&smart_format=true&paragraphs=true";
const LIMITE_BASE64 = 4000000;

/** Só a chave centralizada do servidor: o usuário nunca cola chave. Pura, testável. */
export function resolverChaveDeepgram(chaveServidor: string | undefined | null): { chave: string; origem: "centralizada" | "nenhuma" } {
  const central = String(chaveServidor || "").trim();
  if (central) return { chave: central, origem: "centralizada" };
  return { chave: "", origem: "nenhuma" };
}

/** Normaliza a resposta do Deepgram para o formato do sistema. Pura, testável. */
export function extrairTranscricaoDeepgram(j: any): { transcricao: string; paragrafos: string[]; palavras: { palavra: string; inicio: number; fim: number }[] } {
  const alt = j?.results?.channels?.[0]?.alternatives?.[0] || {};
  const transcricao = String(alt.transcript || "").trim();
  const ps = alt?.paragraphs?.paragraphs || [];
  const paragrafos = (Array.isArray(ps) ? ps : []).map((p: any) => String((p?.sentences || []).map((s: any) => String(s?.text || "")).join(" ")).trim()).filter(Boolean);
  const palavras = (Array.isArray(alt.words) ? alt.words : []).map((w: any) => ({
    palavra: String(w?.punctuated_word || w?.word || "").trim(),
    inicio: Math.round(Number(w?.start || 0) * 100) / 100,
    fim: Math.round(Number(w?.end || 0) * 100) / 100,
  })).filter((w: any) => w.palavra).slice(0, 2000);
  return { transcricao, paragrafos: paragrafos.length ? paragrafos : (transcricao ? [transcricao] : []), palavras };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action !== "transcribe") return res.status(400).json({ error: "ação inválida" });
    const audioBase64 = String(req.body?.audioBase64 || "");
    const mime = String(req.body?.mime || "audio/mpeg").trim() || "audio/mpeg";
    if (!audioBase64) return res.status(400).json({ error: "envie um arquivo de áudio" });
    if (audioBase64.length > LIMITE_BASE64) return res.status(400).json({ error: "áudio grande demais: o limite é 4 MB por envio" });
    if (!/^[A-Za-z0-9+/=]+$/.test(audioBase64)) return res.status(400).json({ error: "áudio inválido" });
    const r0 = resolverChaveDeepgram(process.env.DEEPGRAM_API_KEY);
    if (!r0.chave) return res.status(400).json({ error: "a transcrição automática está a caminho: enquanto isso, cole o texto da reunião e o sistema organiza as tarefas." });
    const r = await fetch(DEEPGRAM_URL, {
      method: "POST",
      headers: { "Content-Type": mime, Authorization: "Token " + r0.chave },
      body: Buffer.from(audioBase64, "base64"),
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(400).json({ error: (j?.err_msg || j?.error) || "a transcrição não respondeu agora: confira o áudio e tente de novo." });
    const t = extrairTranscricaoDeepgram(j);
    if (!t.transcricao) return res.status(200).json({ ok: true, transcricao: "", paragrafos: [], palavras: [] });
    return res.status(200).json({ ok: true, transcricao: t.transcricao, paragrafos: t.paragrafos, palavras: t.palavras });
  } catch {
    return res.status(500).json({ error: "falha ao transcrever o áudio" });
  }
}
