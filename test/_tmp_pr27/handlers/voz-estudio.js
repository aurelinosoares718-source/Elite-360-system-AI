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
function usuarioDaSessaoLocal(req) {
  const segredo = segredoSessaoLocal();
  if (!segredo) return null;
  const candidatos = [header(req, "x-elite-sessao-local"), String(req.body?.sessaoLocal || "")];
  for (const c of candidatos) {
    const local = verificarTokenLocal(String(c || ""), Date.now(), segredo);
    if (local) {
      const id = "local:" + createHmac("sha256", segredo).update(local.email + "|" + local.dispositivo).digest("hex").slice(0, 24);
      return { id, email: local.email };
    }
  }
  return null;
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

// lib/server/tts.ts
var VOZ_UNICA = { elevenlabs: "EXAVITQu4vr4xnSDxMaL", openai: "nova", gemini: "Aoede", qwen: "Cherry" };
var ESTILOS_VOZ = [
  { id: "natural", nome: "Natural", desc: "Conversa do dia a dia, como uma pessoa falando com voc\xEA", tom: 1, ritmo: 1, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "locutor", nome: "Locutor", desc: "Voz de r\xE1dio e an\xFAncio, firme e presente", tom: 0.85, ritmo: 0.98, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "animado", nome: "Animado", desc: "Energia alta para ofertas e chamadas", tom: 1.15, ritmo: 1.08, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "calmo", nome: "Calmo", desc: "Suave e acolhedor, para cuidar e explicar", tom: 0.95, ritmo: 0.9, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "comercial", nome: "Comercial", desc: "Direto e confiante, feito para vender", tom: 1.05, ritmo: 1.02, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "narrador", nome: "Narrador", desc: "Tom de document\xE1rio para contar hist\xF3rias", tom: 0.8, ritmo: 0.92, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen }
];
var LIMITE_TEXTO_VOZ = 2400;
function estiloVozPorId(id) {
  const v = String(id || "").trim().toLowerCase();
  return ESTILOS_VOZ.find((e) => e.id === v) || ESTILOS_VOZ[0];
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
function validarPedidoFala(texto, estilo) {
  const t = String(texto || "").trim();
  if (t.length < 2) return { ok: false, erro: "escreva ou dite o texto que voc\xEA quer ouvir" };
  if (t.length > LIMITE_TEXTO_VOZ) return { ok: false, erro: "texto grande demais: o limite \xE9 " + LIMITE_TEXTO_VOZ + " caracteres por fala. Divida em partes menores." };
  const e = String(estilo || "").trim().toLowerCase();
  if (e && !ESTILOS_VOZ.some((x) => x.id === e)) return { ok: false, erro: "estilo de voz desconhecido" };
  return { ok: true, erro: "" };
}
function frasePreviaVoz(estilo, empresa) {
  const nome = String(empresa || "").trim();
  const base = nome ? "Ol\xE1! Eu sou a voz do sistema da " + nome + ". " : "Ol\xE1! Eu sou a voz do seu sistema. ";
  return base + "\xC9 assim que eu falo no estilo " + estilo.nome.toLowerCase() + ".";
}

// lib/server/handlers/voz-estudio.ts
async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "m\xE9todo n\xE3o permitido" });
  try {
    const u = usuarioDaSessaoLocal(req) || await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sess\xE3o inv\xE1lida" });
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
          { id: "navegador", nome: "Voz do aparelho (emerg\xEAncia)", ligado: true }
        ]
      });
    }
    const previa = action === "previa";
    if (action !== "falar" && action !== "estimar" && !previa) return res.status(400).json({ error: "a\xE7\xE3o inv\xE1lida" });
    const estilo = estiloVozPorId(req.body?.estilo);
    const texto = limparTextoFaladoServidor(previa ? frasePreviaVoz(estilo, String(req.body?.empresa || "")) : String(req.body?.texto || ""));
    const v = validarPedidoFala(texto, estilo.id);
    if (!v.ok) return res.status(400).json({ error: v.erro });
    if (action === "estimar") {
      return res.status(200).json({ ok: true, provedor: "sistema", nomeProvedor: "Voz do sistema", premium: true, custoEstimadoUSD: 0, caracteres: texto.length, detalhe: "voz do sistema, sem custo de gera\xE7\xE3o e sem gastar seu limite de uso" });
    }
    return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, aviso: "" });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a fala" });
  }
}
export {
  handler as default
};
