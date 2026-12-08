/**
 * POST /api/voz-estudio — catálogo da voz do sistema (7400).
 * A fala em si mora em /api/voz-fala (voz única brasileira, gratuita e
 * sem limite, sem cota de IA). Aqui ficam só as consultas leves:
 *  - "ping": a voz do sistema está ligada.
 *  - "estilos": catálogo de estilos (mudam só o ritmo, nunca a voz).
 *  - "estimar": custo declarado antes de gerar (a voz do sistema é
 *    gratuita: custo zero, dito com honestidade).
 *  - "falar"/"previa" (legado): devolve { navegador: true } e o front
 *    atual busca a fala em /api/voz-fala.
 */
import { usuarioDaSessao, usuarioDaSessaoLocal } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore } from "../store";
import { avaliarCotaIA, mesUsoIA, usoQueContaCota } from "../uso-ia";
import {
  ESTILOS_VOZ,
  classificarErroProvedorVoz,
  custoEstimadoVoz,
  escadaVoz,
  estiloVozPorId,
  extrairAudioGemini,
  frasePreviaVoz,
  limparTextoFaladoServidor,
  montarCorpoElevenLabs,
  montarCorpoGemini,
  montarCorpoOpenAI,
  ordemProvedoresVoz,
  provedorVozAtivo,
  registrarLimiteVozPremium,
  validarPedidoFala,
  vozElevenUnica,
  vozPremiumEmLimite,
  type EstiloVoz,
  type ProvedorVoz,
} from "../tts";

const URL_ELEVENLABS = "https://api.elevenlabs.io/v1/text-to-speech/";
const URL_OPENAI = "https://api.openai.com/v1/audio/speech";
const URL_GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent";
const URL_QWEN = "https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";

type ResultadoFala = { audioBase64?: string; audioUrl?: string; mime?: string; status: number; corpo?: unknown };

async function falarElevenLabs(texto: string, estilo: EstiloVoz, chave: string): Promise<ResultadoFala> {
  const r = await fetch(URL_ELEVENLABS + vozElevenUnica(process.env), {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": chave },
    body: JSON.stringify(montarCorpoElevenLabs(texto, estilo)),
  });
  if (!r.ok) return { status: r.status, corpo: await r.text().catch(() => "") };
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return { status: 502 };
  return { audioBase64: buf.toString("base64"), mime: "audio/mpeg", status: 200 };
}

async function falarOpenAI(texto: string, estilo: EstiloVoz, chave: string): Promise<ResultadoFala> {
  const r = await fetch(URL_OPENAI, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
    body: JSON.stringify(montarCorpoOpenAI(texto, estilo)),
  });
  if (!r.ok) return { status: r.status, corpo: await r.text().catch(() => "") };
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return { status: 502 };
  return { audioBase64: buf.toString("base64"), mime: "audio/mpeg", status: 200 };
}

async function falarGemini(texto: string, estilo: EstiloVoz, chave: string): Promise<ResultadoFala> {
  const r = await fetch(URL_GEMINI, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
    body: JSON.stringify(montarCorpoGemini(texto, estilo)),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status, corpo: j };
  const a = extrairAudioGemini(j);
  return a.audioBase64 ? { ...a, status: 200 } : { status: 502 };
}

async function falarQwen(texto: string, estilo: EstiloVoz, chave: string): Promise<ResultadoFala> {
  const r = await fetch(URL_QWEN, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
    body: JSON.stringify({ model: "qwen3-tts-flash", input: { text: String(texto).trim().slice(0, 600), voice: estilo.qwen, language_type: "Portuguese" } }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status, corpo: j };
  const url = String(j?.output?.audio?.url || "").trim();
  return url ? { audioUrl: url, status: 200 } : { status: 502 };
}

// Cache de áudio por texto+estilo (3700): repetir o mesmo Ouvir não
// gasta crédito de novo. Memória do processo, teto de entradas.
const cacheAudioVoz = new Map<string, { audio: ResultadoFala; provedor: ProvedorVoz; quando: number }>();
function chaveCacheAudio(texto: string, estiloId: string): string {
  let h = 0; const txt = estiloId + "\n" + texto;
  for (let i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) >>> 0;
  return "v" + h + ":" + texto.length;
}

async function gerarFalaUm(texto: string, estilo: EstiloVoz, provedor: ProvedorVoz): Promise<ResultadoFala> {
  if (provedor.id === "elevenlabs") return falarElevenLabs(texto, estilo, String(process.env.ELEVENLABS_API_KEY || "").trim());
  if (provedor.id === "openai") return falarOpenAI(texto, estilo, String(process.env.OPENAI_API_KEY || "").trim());
  if (provedor.id === "gemini") return falarGemini(texto, estilo, String(process.env.GEMINI_API_KEY || "").trim());
  if (provedor.id === "qwen") return falarQwen(texto, estilo, String(process.env.DASHSCOPE_API_KEY || "").trim());
  return { status: 400 };
}

/** Escada de verdade: tenta cada provedor ligado em ordem; o primeiro que
 * entrega áudio vence. Falha de um nunca silencia a fala. */
async function gerarFala(texto: string, estilo: EstiloVoz): Promise<{ ok: true; audio: ResultadoFala; provedor: ProvedorVoz } | { ok: false; aviso: string; classe: string }> {
  const ordem = ordemProvedoresVoz(process.env);
  let ultimoAviso = "A voz premium não respondeu agora: quem fala é a voz mais natural do seu aparelho.";
  let ultimaClasse = "temporario";
  for (const p of ordem) {
    // Orçamento: premium em limite não recebe novas tentativas neste
    // período; a fala segue na reserva sem silêncio.
    if (p.id === "elevenlabs" && vozPremiumEmLimite()) { ultimaClasse = "limite"; ultimoAviso = "A voz premium atingiu o limite deste período: quem fala agora é a voz mais natural do seu aparelho, sem silêncio."; continue; }
    try {
      const r = await gerarFalaUm(texto, estilo, p);
      if (r.audioBase64 || r.audioUrl) return { ok: true, audio: r, provedor: p };
      const c = classificarErroProvedorVoz(r.status, r.corpo);
      if (c.classe === "limite" && p.id === "elevenlabs") registrarLimiteVozPremium();
      ultimoAviso = c.aviso;
      ultimaClasse = c.classe;
    } catch {
      const c = classificarErroProvedorVoz(0, "");
      ultimoAviso = c.aviso;
      ultimaClasse = c.classe;
    }
  }
  return { ok: false, aviso: ultimoAviso, classe: ultimaClasse };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    // Sessão local assinada primeiro (5400, mesmo caminho do 5300): ela
    // carrega o e-mail real da conta, e é esse e-mail que amarra plano
    // e cota. Com a sessão anônima da nuvem na frente, a conta caía em
    // "sem registro" (40 ações) e a voz premium morria no meio do mês,
    // jogando o tour para a voz robótica do aparelho.
    const u = usuarioDaSessaoLocal(req) || (await usuarioDaSessao(req));
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");

    if (action === "ping") {
      return res.status(200).json({ ok: true, premium: true, provedor: "sistema", nomeProvedor: "Voz do sistema" });
    }

    if (action === "estilos") {
      return res.status(200).json({
        ok: true,
        estilos: ESTILOS_VOZ.map((e) => ({ id: e.id, nome: e.nome, desc: e.desc, tom: e.tom, ritmo: e.ritmo })),
        provedorAtivo: "sistema",
        nomeProvedor: "Voz do sistema",
        premium: true,
        escada: [
          { id: "sistema", nome: "Voz do sistema", ligado: true },
          { id: "navegador", nome: "Voz do aparelho (emergência)", ligado: true },
        ],
      });
    }

    const previa = action === "previa";
    if (action !== "falar" && action !== "estimar" && !previa) return res.status(400).json({ error: "ação inválida" });
    const estilo = estiloVozPorId(req.body?.estilo);
    const texto = limparTextoFaladoServidor(previa ? frasePreviaVoz(estilo, String(req.body?.empresa || "")) : String(req.body?.texto || ""));
    const v = validarPedidoFala(texto, estilo.id);
    if (!v.ok) return res.status(400).json({ error: v.erro });

    if (action === "estimar") {
      return res.status(200).json({ ok: true, provedor: "sistema", nomeProvedor: "Voz do sistema", premium: true, custoEstimadoUSD: 0, caracteres: texto.length, detalhe: "voz do sistema, sem custo de geração e sem gastar seu limite de uso" });
    }

    // Legado (7400): a fala mora em /api/voz-fala. Front antigo recebe
    // navegador:true e fala com a voz do aparelho até atualizar.
    return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, aviso: "" });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a fala" });
  }
}
