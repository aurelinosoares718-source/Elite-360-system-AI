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
    const email = String((u as any).email || "").toLowerCase();
    const action = String(req.body?.action || "");
    const provedor = provedorVozAtivo(process.env);

    if (action === "ping") {
      return res.status(200).json({ ok: true, premium: provedor.id !== "navegador", provedor: provedor.id, nomeProvedor: provedor.nome });
    }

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
    const texto = limparTextoFaladoServidor(previa ? frasePreviaVoz(estilo, String(req.body?.empresa || "")) : String(req.body?.texto || ""));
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
    // A contagem de uso nunca silencia a voz: se a medição falhar, a fala
    // continua (o registro local do aparelho segue contando).
    let permitido = true;
    try { permitido = avaliarCotaIA(plano, usoQueContaCota(registros), false).permitido; } catch { permitido = true; }
    if (!permitido) {
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, cotaEsgotada: true, aviso: "Você já usou as ações de IA deste mês do seu plano. A voz do navegador continua falando no estilo escolhido." });
    }

    const chaveCache = chaveCacheAudio(texto, estilo.id);
    const emCache = cacheAudioVoz.get(chaveCache);
    const resultado = emCache && Date.now() - emCache.quando < 6 * 60 * 60 * 1000
      ? { ok: true as const, audio: emCache.audio, provedor: emCache.provedor }
      : await gerarFala(texto, estilo);
    if (resultado.ok && !emCache) {
      cacheAudioVoz.set(chaveCache, { audio: resultado.audio, provedor: resultado.provedor, quando: Date.now() });
      if (cacheAudioVoz.size > 120) cacheAudioVoz.delete(cacheAudioVoz.keys().next().value as string);
    }
    if (resultado.ok === false) {
      const falha = resultado;
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, classeErro: falha.classe, aviso: falha.aviso });
    }
    const audio = resultado.audio;
    const provedorUsado = resultado.provedor;
    // Cache: repetir o mesmo Ouvir não gasta crédito nem cota de novo.
    // O registro de uso só entra em geração nova: registrar também o
    // cache fazia cada trecho repetido queimar uma ação da cota.
    const custoReal = emCache ? { custoUSD: 0, caracteres: 0, detalhe: "cache" } : custoEstimadoVoz(texto, provedorUsado);

    if (!emCache) {
      try {
        await getStore().registrarUsoIA({ email, mes, provedor: provedorUsado.id, modelo: "tts-" + provedorUsado.id, tarefa: previa ? "voz-previa" : "voz-estudio", tokensEntrada: custoReal.caracteres, tokensSaida: 0, custoUSD: custoReal.custoUSD, chavePropria: false });
      } catch {}
    }

    return res.status(200).json({
      ok: true,
      navegador: false,
      provedor: provedorUsado.id,
      nomeProvedor: provedorUsado.nome,
      estilo: estilo.id,
      audioBase64: audio.audioBase64 || "",
      audioUrl: audio.audioUrl || "",
      mime: audio.mime || "audio/mpeg",
      custoUSD: custoReal.custoUSD,
      caracteres: custoReal.caracteres,
    });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a fala" });
  }
}
