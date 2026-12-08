// lib/server/auth.ts
import { createHmac, timingSafeEqual } from "node:crypto";

// lib/server/http.ts
var header = (req, nome) => {
  const v = req.headers[nome.toLowerCase()];
  return Array.isArray(v) ? v[0] || "" : v || "";
};
function cors(req, res) {
  const o = process.env.ALLOWED_ORIGIN;
  if (o && header(req, "origin") === o) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

// lib/server/auth.ts
var PREFIXO_TOKEN_LOCAL = "elite-local.";
var VALIDADE_TOKEN_LOCAL_MS = 12 * 60 * 60 * 1e3;
function segredoSessaoLocal() {
  const s = String(process.env.SESSAO_LOCAL_SECRET || process.env.WEBHOOK_SECRET || "").trim();
  return s.length >= 16 ? s : "";
}
function assinarLocal(payload, segredo) {
  return createHmac("sha256", segredo).update("sessao-local:" + payload).digest("base64url");
}
function verificarTokenLocal(token, agora, segredo) {
  const t = String(token || "");
  if (!segredo || !t.startsWith(PREFIXO_TOKEN_LOCAL)) return null;
  const resto = t.slice(PREFIXO_TOKEN_LOCAL.length);
  const ponto = resto.lastIndexOf(".");
  if (ponto < 1) return null;
  const payload = resto.slice(0, ponto), assinatura = resto.slice(ponto + 1);
  const esperada = assinarLocal(payload, segredo);
  const a = Buffer.from(assinatura), b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const j = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!j || typeof j.e !== "string" || Number(j.exp) <= agora) return null;
    return { email: String(j.e).toLowerCase(), dispositivo: String(j.d || "") };
  } catch {
    return null;
  }
}
async function usuarioDaSessao(req) {
  const m = /^Bearer\s+(.+)$/i.exec(header(req, "authorization"));
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, ""), key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || "";
  if (!m) return devUsuario(req);
  if (m[1].startsWith(PREFIXO_TOKEN_LOCAL)) {
    const local = verificarTokenLocal(m[1], Date.now(), segredoSessaoLocal());
    if (!local) return null;
    const id = "local:" + createHmac("sha256", segredoSessaoLocal()).update(local.email + "|" + local.dispositivo).digest("hex").slice(0, 24);
    return { id, email: local.email };
  }
  if (!url || !key) return null;
  try {
    const r = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + m[1] } });
    if (!r.ok) return null;
    const j = await r.json();
    if (j && j.id && j.is_anonymous) return { id: String(j.id), email: "anon:" + String(j.id) };
    return j && j.id && j.email ? { id: String(j.id), email: String(j.email).toLowerCase() } : null;
  } catch {
    return null;
  }
}
function devUsuario(_req) {
  if (process.env.NODE_ENV === "production" || process.env.SUPABASE_URL) return null;
  const id = process.env.DEV_AUTH_OWNER, email = process.env.DEV_AUTH_EMAIL;
  return id && email ? { id, email: email.toLowerCase() } : null;
}

// lib/server/voz-natural.ts
var PRESETS_VOZ = [
  { id: "natural", nome: "Natural (como uma pessoa falando)", desc: "conversa do dia a dia, com pausas de gente", ritmo: 1, calor: 0.6, estabilidade: 0.5, pausaMs: 260 },
  { id: "acolhedora", nome: "Acolhedora", desc: "calorosa e pr\xF3xima, para atendimento e boas-vindas", ritmo: 0.96, calor: 0.85, estabilidade: 0.55, pausaMs: 320 },
  { id: "comercial", nome: "Comercial", desc: "energia de an\xFAncio, sem gritar", ritmo: 1.06, calor: 0.5, estabilidade: 0.45, pausaMs: 200 },
  { id: "narrador", nome: "Narrador", desc: "pausada e firme, para v\xEDdeos e apresenta\xE7\xF5es", ritmo: 0.94, calor: 0.4, estabilidade: 0.7, pausaMs: 380 },
  { id: "animada", nome: "Animada", desc: "leve e r\xE1pida, para redes sociais", ritmo: 1.1, calor: 0.7, estabilidade: 0.4, pausaMs: 180 }
];
function presetVozPorId(id) {
  return PRESETS_VOZ.find((p) => p.id === String(id || "").trim()) || PRESETS_VOZ[0];
}
function escolherProvedorVoz(env) {
  if (String(env.ELEVENLABS_API_KEY || "").trim()) return { provedor: "elevenlabs", natural: true, motivo: "voz premium mais natural ligada" };
  if (String(env.OPENAI_API_KEY || "").trim()) return { provedor: "openai", natural: true, motivo: "voz natural OpenAI ligada" };
  if (String(env.GEMINI_API_KEY || "").trim()) return { provedor: "gemini", natural: true, motivo: "voz natural Gemini ligada" };
  if (String(env.DASHSCOPE_API_KEY || "").trim()) return { provedor: "qwen", natural: true, motivo: "voz Qwen ligada" };
  return { provedor: "navegador", natural: false, motivo: "voz do aparelho: o sistema escolhe a mais natural dispon\xEDvel" };
}
var VOZES_ELEVEN = [
  { id: "21m00Tcm4TlvDq8ikWAM", nome: "Rachel", desc: "calma e clara" },
  { id: "AZnzlk1XvdvUeBnXmlld", nome: "Domi", desc: "firme e confiante" },
  { id: "EXAVITQu4vr4xnSDxMaL", nome: "Bella", desc: "suave e pr\xF3xima" },
  { id: "ErXwobaYiN019PkySvjV", nome: "Antoni", desc: "masculina calorosa" },
  { id: "MF3mGyEYCl7XYWbV9V6O", nome: "Elli", desc: "jovem e leve" },
  { id: "TxGEqnHWrfWFTfGW9XjX", nome: "Josh", desc: "masculina profunda" }
];
function vozElevenPorId(id) {
  return VOZES_ELEVEN.find((v) => v.id === String(id || "").trim()) || VOZES_ELEVEN[0];
}
function montarPedidoEleven(texto, vozId, preset) {
  return {
    url: "https://api.elevenlabs.io/v1/text-to-speech/" + vozElevenPorId(vozId).id,
    corpo: {
      text: String(texto || "").trim().slice(0, 2500),
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: preset.estabilidade, similarity_boost: 0.75, style: Math.min(1, preset.calor), use_speaker_boost: true }
    }
  };
}
function montarPedidoOpenAI(texto, preset) {
  return {
    url: "https://api.openai.com/v1/audio/speech",
    corpo: { model: "gpt-4o-mini-tts", voice: "nova", input: String(texto || "").trim().slice(0, 2e3), instructions: "Fale em portugu\xEAs brasileiro, tom " + preset.nome.toLowerCase() + ", ritmo natural de conversa, sem som de rob\xF4.", response_format: "mp3", speed: preset.ritmo }
  };
}
function montarPedidoGemini(texto, preset) {
  return {
    url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",
    corpo: { contents: [{ parts: [{ text: "Diga em portugu\xEAs brasileiro, com voz " + preset.nome.toLowerCase() + " e ritmo natural: " + String(texto || "").trim().slice(0, 1500) }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } } } }
  };
}
function limparTextoFaladoServidor(texto) {
  let t = String(texto || "").normalize("NFC");
  t = t.replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, "$1");
  t = t.replace(/&amp;/gi, " e ").replace(/&lt;/gi, " ").replace(/&gt;/gi, " ").replace(/&quot;/gi, " ").replace(/&#39;|&apos;/gi, " ").replace(/&nbsp;/gi, " ").replace(/&[a-z]+;/gi, " ");
  t = t.replace(/<[^>]+>/g, " ");
  t = t.replace(/\s&\s/g, " e ").replace(/&/g, " ");
  t = t.replace(/[*_`#~^´`¨¸]/g, " ");
  t = t.replace(/[\u0300-\u036F]/g, "");
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{FE0F}]/gu, " ");
  t = t.replace(/…/g, ". ").replace(/[—–]/g, ", ").replace(/·/g, ", ").replace(/•/g, ", ");
  t = t.replace(/@/g, " ").replace(/\//g, ", ").replace(/\\/g, ", ").replace(/\+/g, " mais ").replace(/=/g, " ");
  t = t.replace(/["“”«»]/g, " ").replace(/['‘’]/g, " ");
  t = t.replace(/\$/g, " ").replace(/%/g, " por cento ").replace(/[()\[\]{}<>|]/g, " ");
  t = t.replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").replace(/([.,!?;:])(\S)/g, "$1 $2").replace(/([.,!?;:])\s*([.,!?;:])/g, "$1").trim();
  return t;
}
function prepararTextoFalado(texto, preset) {
  let t = String(texto || "").trim().replace(/\s+/g, " ");
  t = t.replace(/([.!?])\s+/g, "$1 ").replace(/,\s+/g, ", ");
  const trocas = [[/Elite\s*360\s*System\s*AI/gi, "Elite trezentos e sessenta System ei ai"], [/Elite\s*360/gi, "Elite trezentos e sessenta"], [/\bAI\b/g, "ei ai"], [/\bCRM\b/g, "ce erre eme"], [/\bIA\b/g, "intelig\xEAncia artificial"], [/\bBI\b/g, "be i"], [/\bUGC\b/g, "u ge ce"], [/\bPix\b/gi, "Pix"]];
  for (const [re, sub] of trocas) t = t.replace(re, sub);
  t = limparTextoFaladoServidor(t);
  return t.slice(0, 2500);
}
function validarCloneVoz(entrada) {
  if (entrada.consentimento !== true) return { ok: false, erro: "o clone s\xF3 nasce com o seu aceite expl\xEDcito: confirme que a voz \xE9 sua e que voc\xEA autoriza o uso" };
  if (!String(entrada.nome || "").trim()) return { ok: false, erro: "d\xEA um nome para a sua voz clonada" };
  const seg = Number(entrada.amostraSeg);
  if (!Number.isFinite(seg) || seg < 10) return { ok: false, erro: "a amostra precisa de pelo menos 10 segundos de fala limpa" };
  if (seg > 300) return { ok: false, erro: "a amostra passa de 5 minutos: corte para o trecho mais limpo" };
  return { ok: true, erro: "" };
}

// lib/server/handlers/voz.ts
var DASHSCOPE_URL = "https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";
var MODELO_VOZ = "qwen3-tts-flash";
var LIMITE_TEXTO = 600;
var VOZES_QWEN = [
  { id: "Cherry", nome: "Cherry", desc: "Jovem, alegre e natural" },
  { id: "Serena", nome: "Serena", desc: "Jovem, suave e calma" },
  { id: "Ethan", nome: "Ethan", desc: "Jovem, caloroso e animado" },
  { id: "Kai", nome: "Kai", desc: "Calmo e suave" },
  { id: "Maia", nome: "Maia", desc: "Inteligente e gentil" },
  { id: "Ryan", nome: "Ryan", desc: "Ritmado e teatral" }
];
function resolverChaveVoz(chaveServidor) {
  const central = String(chaveServidor || "").trim();
  if (central) return { chave: central, origem: "centralizada" };
  return { chave: "", origem: "nenhuma" };
}
function validarPedidoVoz(texto, voz, vozPersonalizada) {
  const t = String(texto || "").trim();
  if (t.length < 3) return { ok: false, erro: "escreva o texto que voc\xEA quer ouvir" };
  if (t.length > LIMITE_TEXTO) return { ok: false, erro: "texto grande demais: o limite \xE9 " + LIMITE_TEXTO + " caracteres por narra\xE7\xE3o" };
  const v = String(voz || "").trim();
  const vp = String(vozPersonalizada || "").trim();
  if (!v && !vp) return { ok: false, erro: "escolha uma voz" };
  if (v && !VOZES_QWEN.some((x) => x.id === v)) return { ok: false, erro: "voz desconhecida" };
  if (vp && vp.length > 120) return { ok: false, erro: "id da voz personalizada grande demais" };
  return { ok: true, erro: "" };
}
function escolherVoz(voz, vozPersonalizada) {
  const vp = String(vozPersonalizada || "").trim();
  if (vp) return vp;
  const v = String(voz || "").trim();
  return VOZES_QWEN.some((x) => x.id === v) ? v : "Cherry";
}
function montarCorpoVoz(texto, voz) {
  return {
    model: MODELO_VOZ,
    input: { text: String(texto).trim(), voice: voz, language_type: "Portuguese" }
  };
}
function extrairAudioVoz(j) {
  const audio = j?.output?.audio || {};
  return {
    url: String(audio.url || "").trim(),
    expiraEm: Number(audio.expires_at || 0) || 0
  };
}
async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "m\xE9todo n\xE3o permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sess\xE3o inv\xE1lida" });
    const action = String(req.body?.action || "");
    if (action === "catalogo-natural") {
      const esc = escolherProvedorVoz(process.env);
      return res.status(200).json({ ok: true, provedor: esc.provedor, natural: esc.natural, motivo: esc.motivo, presets: PRESETS_VOZ, vozesEleven: VOZES_ELEVEN, vozesQwen: VOZES_QWEN });
    }
    if (action === "validar-clone") {
      const vc = validarCloneVoz({ consentimento: req.body?.consentimento, nome: req.body?.nome, amostraSeg: req.body?.amostraSeg });
      return res.status(vc.ok ? 200 : 400).json(vc.ok ? { ok: true, aviso: "clone autorizado: a voz nasce s\xF3 com o seu aceite e fica ligada \xE0 sua conta" } : { error: vc.erro });
    }
    const speakSemVoz = action === "speak" && !String(req.body?.voz || "").trim() && !String(req.body?.vozPersonalizada || "").trim();
    if (action === "falar-natural" || speakSemVoz) {
      const textoBruto = String(req.body?.texto || "");
      if (textoBruto.trim().length < 3) return res.status(400).json({ error: "escreva o texto que voc\xEA quer ouvir" });
      const preset = presetVozPorId(String(req.body?.preset || req.body?.estilo || "natural"));
      const texto2 = prepararTextoFalado(textoBruto, preset);
      const esc = escolherProvedorVoz(process.env);
      if (esc.provedor === "navegador") {
        return res.status(200).json({ ok: true, caminho: "navegador", preset, texto: texto2, aviso: "a voz premium est\xE1 a caminho: por enquanto o sistema fala com a voz mais natural do seu aparelho" });
      }
      if (esc.provedor === "elevenlabs") {
        const p = montarPedidoEleven(texto2, String(req.body?.vozEleven || ""), preset);
        const r2 = await fetch(p.url, { method: "POST", headers: { "xi-api-key": String(process.env.ELEVENLABS_API_KEY || ""), "Content-Type": "application/json", Accept: "audio/mpeg" }, body: JSON.stringify(p.corpo) });
        if (!r2.ok) return res.status(200).json({ ok: true, caminho: "navegador", navegador: true, preset, texto: texto2, aviso: "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho." });
        const buf = Buffer.from(await r2.arrayBuffer());
        return res.status(200).json({ ok: true, caminho: "elevenlabs", preset: preset.id, audioBase64: buf.toString("base64"), formato: "mp3" });
      }
      if (esc.provedor === "openai") {
        const p = montarPedidoOpenAI(texto2, preset);
        const r2 = await fetch(p.url, { method: "POST", headers: { Authorization: "Bearer " + String(process.env.OPENAI_API_KEY || ""), "Content-Type": "application/json" }, body: JSON.stringify(p.corpo) });
        if (!r2.ok) return res.status(200).json({ ok: true, caminho: "navegador", navegador: true, preset, texto: texto2, aviso: "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho." });
        const buf = Buffer.from(await r2.arrayBuffer());
        return res.status(200).json({ ok: true, caminho: "openai", preset: preset.id, audioBase64: buf.toString("base64"), formato: "mp3" });
      }
      if (esc.provedor === "gemini") {
        const p = montarPedidoGemini(texto2, preset);
        const r2 = await fetch(p.url + "?key=" + encodeURIComponent(String(process.env.GEMINI_API_KEY || "")), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p.corpo) });
        const j2 = await r2.json().catch(() => ({}));
        const dados = j2?.candidates?.[0]?.content?.parts?.find((x) => x?.inlineData?.data)?.inlineData?.data || "";
        if (!r2.ok || !dados) return res.status(200).json({ ok: true, caminho: "navegador", navegador: true, preset, texto: texto2, aviso: "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho." });
        return res.status(200).json({ ok: true, caminho: "gemini", preset: preset.id, audioBase64: dados, formato: "pcm" });
      }
    }
    if (action !== "speak" && action !== "falar-natural") return res.status(400).json({ error: "a\xE7\xE3o inv\xE1lida" });
    const texto = String(req.body?.texto || "");
    const voz = String(req.body?.voz || "");
    const vozPersonalizada = String(req.body?.vozPersonalizada || "");
    const v = validarPedidoVoz(texto, voz, vozPersonalizada);
    if (!v.ok) return res.status(400).json({ error: v.erro });
    const r0 = resolverChaveVoz(process.env.DASHSCOPE_API_KEY);
    if (!r0.chave) return res.status(400).json({ error: "a narra\xE7\xE3o com IA est\xE1 a caminho: enquanto isso, grave a sua voz ou use o texto pronto para narrar." });
    const vozEfetiva = escolherVoz(voz, vozPersonalizada);
    const r = await fetch(DASHSCOPE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + r0.chave },
      body: JSON.stringify(montarCorpoVoz(texto, vozEfetiva))
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(400).json({ error: j?.message || j?.code || "a narra\xE7\xE3o n\xE3o respondeu agora: tente de novo em instantes." });
    const a = extrairAudioVoz(j);
    if (!a.url) return res.status(400).json({ error: "o Model Studio n\xE3o devolveu o \xE1udio" });
    return res.status(200).json({ ok: true, audioUrl: a.url, voz: vozEfetiva, modelo: "Qwen3-TTS (Model Studio)", expiraEm: a.expiraEm, aviso: "O link do \xE1udio vale por 24 horas: baixe o \xE1udio se for usar depois." });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a narra\xE7\xE3o" });
  }
}
export {
  VOZES_QWEN,
  handler as default,
  escolherVoz,
  extrairAudioVoz,
  montarCorpoVoz,
  resolverChaveVoz,
  validarPedidoVoz
};
