/**
 * POST /api/voz-estudio — voz do Estúdio de Voz e Vídeo.
 * Ações:
 *  - "estilos": catálogo de estilos + qual provedor está ligado (só booleans).
 *  - "estimar": custo declarado antes de gerar (sem gerar nada).
 *  - "falar": gera a fala no primeiro provedor ligado da escada
 *    (ElevenLabs -> OpenAI -> Gemini -> Qwen3-TTS) e devolve o áudio em
 *    base64. Sem nenhuma chave, devolve { navegador: true } e o front fala
 *    com a voz do navegador no mesmo estilo (tom e ritmo do catálogo).
 * O uso entra na cota de IA do plano (mesma contagem das outras gerações),
 * com custo declarado antes e realizado registrado depois.
 * Chaves só no servidor; nenhuma aparece na resposta.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore } from "../store";
import { avaliarCotaIA, mesUsoIA, usoQueContaCota } from "../uso-ia";
import {
  ESTILOS_VOZ,
  custoEstimadoVoz,
  escadaVoz,
  estiloVozPorId,
  extrairAudioGemini,
  frasePreviaVoz,
  montarCorpoElevenLabs,
  montarCorpoGemini,
  montarCorpoOpenAI,
  provedorVozAtivo,
  validarPedidoFala,
  type EstiloVoz,
  type ProvedorVoz,
} from "../tts";

const URL_ELEVENLABS = "https://api.elevenlabs.io/v1/text-to-speech/";
const URL_OPENAI = "https://api.openai.com/v1/audio/speech";
const URL_GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent";
const URL_QWEN = "https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";

async function falarElevenLabs(texto: string, estilo: EstiloVoz, chave: string): Promise<{ audioBase64: string; mime: string } | null> {
  const r = await fetch(URL_ELEVENLABS + estilo.elevenlabs, {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": chave },
    body: JSON.stringify(montarCorpoElevenLabs(texto, estilo)),
  });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return null;
  return { audioBase64: buf.toString("base64"), mime: "audio/mpeg" };
}

async function falarOpenAI(texto: string, estilo: EstiloVoz, chave: string): Promise<{ audioBase64: string; mime: string } | null> {
  const r = await fetch(URL_OPENAI, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
    body: JSON.stringify(montarCorpoOpenAI(texto, estilo)),
  });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return null;
  return { audioBase64: buf.toString("base64"), mime: "audio/mpeg" };
}

async function falarGemini(texto: string, estilo: EstiloVoz, chave: string): Promise<{ audioBase64: string; mime: string } | null> {
  const r = await fetch(URL_GEMINI, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
    body: JSON.stringify(montarCorpoGemini(texto, estilo)),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return null;
  const a = extrairAudioGemini(j);
  return a.audioBase64 ? a : null;
}

async function falarQwen(texto: string, estilo: EstiloVoz, chave: string): Promise<{ audioUrl: string } | null> {
  const r = await fetch(URL_QWEN, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
    body: JSON.stringify({ model: "qwen3-tts-flash", input: { text: String(texto).trim().slice(0, 600), voice: estilo.qwen, language_type: "Portuguese" } }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return null;
  const url = String(j?.output?.audio?.url || "").trim();
  return url ? { audioUrl: url } : null;
}

async function gerarFala(texto: string, estilo: EstiloVoz, provedor: ProvedorVoz): Promise<{ audioBase64?: string; audioUrl?: string; mime?: string } | null> {
  if (provedor.id === "elevenlabs") return falarElevenLabs(texto, estilo, String(process.env.ELEVENLABS_API_KEY || "").trim());
  if (provedor.id === "openai") return falarOpenAI(texto, estilo, String(process.env.OPENAI_API_KEY || "").trim());
  if (provedor.id === "gemini") return falarGemini(texto, estilo, String(process.env.GEMINI_API_KEY || "").trim());
  if (provedor.id === "qwen") return falarQwen(texto, estilo, String(process.env.DASHSCOPE_API_KEY || "").trim());
  return null;
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = String((u as any).email || "").toLowerCase();
    const action = String(req.body?.action || "");
    const provedor = provedorVozAtivo(process.env);

    if (action === "estilos") {
      return res.status(200).json({
        ok: true,
        estilos: ESTILOS_VOZ.map((e) => ({ id: e.id, nome: e.nome, desc: e.desc, tom: e.tom, ritmo: e.ritmo })),
        provedorAtivo: provedor.id,
        nomeProvedor: provedor.nome,
        premium: provedor.id !== "navegador",
        escada: escadaVoz(process.env).map((p) => ({ id: p.id, nome: p.nome, ligado: p.ligado })),
      });
    }

    const previa = action === "previa";
    if (action !== "falar" && action !== "estimar" && !previa) return res.status(400).json({ error: "ação inválida" });
    const estilo = estiloVozPorId(req.body?.estilo);
    const texto = previa ? frasePreviaVoz(estilo, String(req.body?.empresa || "")) : String(req.body?.texto || "");
    const v = validarPedidoFala(texto, estilo.id);
    if (!v.ok) return res.status(400).json({ error: v.erro });
    const est = custoEstimadoVoz(texto, provedor);

    if (action === "estimar") {
      return res.status(200).json({ ok: true, provedor: provedor.id, nomeProvedor: provedor.nome, premium: provedor.id !== "navegador", custoEstimadoUSD: est.custoUSD, caracteres: est.caracteres, detalhe: est.detalhe });
    }

    if (provedor.id === "navegador") {
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, aviso: "A voz premium com IA está a caminho: por enquanto quem fala é a voz do seu navegador, no estilo escolhido." });
    }

    const mes = mesUsoIA(new Date().toISOString());
    let plano = "sem_registro";
    let registros: Awaited<ReturnType<ReturnType<typeof getStore>["listarUsoIA"]>> = [];
    try { const a = await getStore().obterAssinatura(email); if (a) plano = a.plano; } catch {}
    try { registros = await getStore().listarUsoIA(email, mes); } catch {}
    const cota = avaliarCotaIA(plano, usoQueContaCota(registros), false);
    if (!cota.permitido) {
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, cotaEsgotada: true, aviso: "Você já usou as ações de IA deste mês do seu plano. A voz do navegador continua falando no estilo escolhido." });
    }

    const audio = await gerarFala(texto, estilo, provedor);
    if (!audio) {
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, aviso: "A voz premium não respondeu agora: quem fala é a voz do seu navegador, no estilo escolhido." });
    }

    try {
      await getStore().registrarUsoIA({ email, mes, provedor: provedor.id, modelo: "tts-" + provedor.id, tarefa: previa ? "voz-previa" : "voz-estudio", tokensEntrada: est.caracteres, tokensSaida: 0, custoUSD: est.custoUSD, chavePropria: false });
    } catch {}

    return res.status(200).json({
      ok: true,
      navegador: false,
      provedor: provedor.id,
      nomeProvedor: provedor.nome,
      estilo: estilo.id,
      audioBase64: audio.audioBase64 || "",
      audioUrl: audio.audioUrl || "",
      mime: audio.mime || "audio/mpeg",
      custoUSD: est.custoUSD,
      caracteres: est.caracteres,
    });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a fala" });
  }
}
