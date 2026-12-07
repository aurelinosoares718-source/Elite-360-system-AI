/**
 * POST /api/transcribe — transcrição de áudio (Deepgram, com reserva Gemini).
 * Corpo: { action: "transcribe", audioBase64, mime, duracaoSegundos }.
 * A ação ausente com audioBase64 presente é aceita (compatibilidade): o
 * ditado por voz chamava sem action e toda gravação era recusada com
 * "ação inválida" (defeito provado ao vivo em 2026-12-07: gravar, tocar
 * Enviar e nada ser enviado). Deepgram (Nova-3, português) é o caminho
 * principal; se ele falhar ou não ouvir fala, o Gemini transcreve como
 * reserva antes de qualquer erro chegar ao usuário. Erros carregam
 * `codigo` (curto, sem-fala, sessao, servico) para a tela mostrar o
 * caminho certo sem perder a gravação. Chaves só no servidor.
 * Limite: áudio de até 4 MB em base64 (limite do corpo da função).
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";

const DEEPGRAM_URL = "https://api.deepgram.com/v1/listen?model=nova-3&language=pt&smart_format=true&paragraphs=true";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";
const LIMITE_BASE64 = 4000000;
const MINIMO_BYTES_AUDIO = 800;

/** Só a chave centralizada do servidor: o usuário nunca cola chave. Pura, testável. */
export function resolverChaveDeepgram(chaveServidor: string | undefined | null): { chave: string; origem: "centralizada" | "nenhuma" } {
  const central = String(chaveServidor || "").trim();
  if (central) return { chave: central, origem: "centralizada" };
  return { chave: "", origem: "nenhuma" };
}

/** Pura: ação ausente com áudio presente vale como transcrição (compatibilidade). */
export function decidirAcaoTranscricao(action: unknown, audioBase64: unknown): "transcribe" | "invalida" {
  const a = String(action || "").trim();
  if (a === "transcribe") return "transcribe";
  if (!a && String(audioBase64 || "").trim()) return "transcribe";
  return "invalida";
}

/** Pura: normaliza o mime gravado (iPhone mp4, Chrome webm/opus) para o provedor. */
export function normalizarMimeAudio(mime: unknown): string {
  const base = String(mime || "").trim().toLowerCase().split(";")[0].trim();
  const mapa: Record<string, string> = {
    "audio/x-m4a": "audio/mp4",
    "audio/m4a": "audio/mp4",
    "audio/mp3": "audio/mpeg",
    "audio/x-wav": "audio/wav",
    "audio/wave": "audio/wav",
  };
  if (mapa[base]) return mapa[base];
  if (base.startsWith("audio/")) return base;
  return "audio/mp4";
}

/** Pura: áudio curto demais não vai ao provedor; a tela pede regravar. */
export function avaliarTamanhoAudio(bytes: number): { ok: boolean; codigo: string; erro: string } {
  if (!Number.isFinite(bytes) || bytes <= 0) return { ok: false, codigo: "curto", erro: "Não chegou áudio nenhum. Grave de novo, falando perto do microfone." };
  if (bytes < MINIMO_BYTES_AUDIO) return { ok: false, codigo: "curto", erro: "O áudio ficou muito curto para transcrever. Grave de novo falando por pelo menos 2 segundos." };
  return { ok: true, codigo: "", erro: "" };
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

/** Pura: corpo da reserva Gemini (áudio inline + pedido de transcrição fiel). */
export function montarCorpoTranscricaoGemini(audioBase64: string, mime: string): Record<string, unknown> {
  return {
    contents: [{
      parts: [
        { inlineData: { mimeType: normalizarMimeAudio(mime), data: String(audioBase64 || "") } },
        { text: "Transcreva este áudio em português brasileiro, fielmente, com pontuação. Devolva SOMENTE o texto transcrito, sem comentários. Se não houver fala audível, devolva exatamente: SEM_FALA" },
      ],
    }],
    generationConfig: { temperature: 0, maxOutputTokens: 2048 },
  };
}

/** Pura: extrai o texto da resposta do Gemini. */
export function extrairTranscricaoGemini(j: any): string {
  const partes = j?.candidates?.[0]?.content?.parts || [];
  const texto = (Array.isArray(partes) ? partes : []).map((p: any) => String(p?.text || "")).join(" ").trim();
  if (!texto || texto === "SEM_FALA") return "";
  return texto;
}

async function transcreverDeepgram(audioBase64: string, mime: string, chave: string): Promise<{ ok: boolean; transcricao: string; paragrafos: string[]; palavras: { palavra: string; inicio: number; fim: number }[] }> {
  const r = await fetch(DEEPGRAM_URL, {
    method: "POST",
    headers: { "Content-Type": normalizarMimeAudio(mime), Authorization: "Token " + chave },
    body: Buffer.from(audioBase64, "base64"),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, transcricao: "", paragrafos: [], palavras: [] };
  const t = extrairTranscricaoDeepgram(j);
  return { ok: true, ...t };
}

async function transcreverGemini(audioBase64: string, mime: string, chave: string): Promise<string> {
  const r = await fetch(GEMINI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
    body: JSON.stringify(montarCorpoTranscricaoGemini(audioBase64, mime)),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return "";
  return extrairTranscricaoGemini(j);
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida", codigo: "sessao" });
    const audioBase64 = String(req.body?.audioBase64 || "");
    if (decidirAcaoTranscricao(req.body?.action, audioBase64) !== "transcribe") return res.status(400).json({ error: "ação inválida", codigo: "acao" });
    const mime = normalizarMimeAudio(req.body?.mime);
    if (!audioBase64) return res.status(400).json({ error: "envie um arquivo de áudio", codigo: "curto" });
    if (audioBase64.length > LIMITE_BASE64) return res.status(400).json({ error: "áudio grande demais: o limite é 4 MB por envio", codigo: "grande" });
    if (!/^[A-Za-z0-9+/=]+$/.test(audioBase64)) return res.status(400).json({ error: "áudio inválido", codigo: "invalido" });
    const tamanho = avaliarTamanhoAudio(Buffer.from(audioBase64, "base64").length);
    if (!tamanho.ok) return res.status(400).json({ error: tamanho.erro, codigo: tamanho.codigo });
    const chaveDeepgram = resolverChaveDeepgram(process.env.DEEPGRAM_API_KEY).chave;
    const chaveGemini = String(process.env.GEMINI_API_KEY || "").trim();
    if (!chaveDeepgram && !chaveGemini) return res.status(400).json({ error: "a transcrição automática está a caminho: enquanto isso, cole o texto da reunião e o sistema organiza as tarefas.", codigo: "servico" });

    let transcricao = "";
    let paragrafos: string[] = [];
    let palavras: { palavra: string; inicio: number; fim: number }[] = [];
    let fonte = "";
    let deepgramRespondeu = false;
    if (chaveDeepgram) {
      try {
        const t = await transcreverDeepgram(audioBase64, mime, chaveDeepgram);
        deepgramRespondeu = t.ok;
        if (t.transcricao) { transcricao = t.transcricao; paragrafos = t.paragrafos; palavras = t.palavras; fonte = "deepgram"; }
      } catch { deepgramRespondeu = false; }
    }
    if (!transcricao && chaveGemini) {
      try {
        const tg = await transcreverGemini(audioBase64, mime, chaveGemini);
        if (tg) { transcricao = tg; paragrafos = [tg]; fonte = "gemini"; }
      } catch {}
    }
    if (transcricao) return res.status(200).json({ ok: true, transcricao, paragrafos, palavras, fonte });
    if (deepgramRespondeu || chaveGemini) return res.status(200).json({ ok: true, transcricao: "", paragrafos: [], palavras: [], vazia: true, codigo: "sem-fala" });
    return res.status(502).json({ error: "a transcrição não respondeu agora: confira o áudio e tente de novo.", codigo: "servico" });
  } catch {
    return res.status(500).json({ error: "falha ao transcrever o áudio", codigo: "servico" });
  }
}
