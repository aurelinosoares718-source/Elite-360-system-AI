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
function vozElevenUnica(env) {
  return String(env.ELEVENLABS_VOICE_ID || "").trim() || VOZ_UNICA.elevenlabs;
}
var LIMITE_TEXTO_VOZ = 2400;
function estiloVozPorId(id) {
  const v = String(id || "").trim().toLowerCase();
  return ESTILOS_VOZ.find((e) => e.id === v) || ESTILOS_VOZ[0];
}
function escadaVoz(env) {
  return [
    { id: "elevenlabs", nome: "ElevenLabs", ligado: !!String(env.ELEVENLABS_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.3 },
    { id: "openai", nome: "OpenAI", ligado: !!String(env.OPENAI_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.015 },
    { id: "gemini", nome: "Gemini", ligado: !!String(env.GEMINI_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.02 },
    { id: "qwen", nome: "Qwen3-TTS", ligado: !!String(env.DASHSCOPE_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.02 },
    { id: "navegador", nome: "Voz do navegador", ligado: true, custoPorMilCaracteresUSD: 0 }
  ];
}
function provedorVozAtivo(env) {
  return escadaVoz(env).find((p) => p.ligado) || escadaVoz(env)[4];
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
function custoEstimadoVoz(texto, provedor) {
  const caracteres = String(texto || "").trim().length;
  const custoUSD = Math.round(caracteres / 1e3 * provedor.custoPorMilCaracteresUSD * 1e5) / 1e5;
  const detalhe = provedor.id === "navegador" ? "voz do navegador, sem custo de gera\xE7\xE3o" : caracteres + " caracteres no " + provedor.nome + ", estimativa do provedor";
  return { custoUSD, caracteres, detalhe };
}
function validarPedidoFala(texto, estilo) {
  const t = String(texto || "").trim();
  if (t.length < 2) return { ok: false, erro: "escreva ou dite o texto que voc\xEA quer ouvir" };
  if (t.length > LIMITE_TEXTO_VOZ) return { ok: false, erro: "texto grande demais: o limite \xE9 " + LIMITE_TEXTO_VOZ + " caracteres por fala. Divida em partes menores." };
  const e = String(estilo || "").trim().toLowerCase();
  if (e && !ESTILOS_VOZ.some((x) => x.id === e)) return { ok: false, erro: "estilo de voz desconhecido" };
  return { ok: true, erro: "" };
}
function montarCorpoElevenLabs(texto, estilo) {
  return {
    text: String(texto).trim(),
    model_id: "eleven_multilingual_v2",
    voice_settings: { stability: 0.5, similarity_boost: 0.75 }
  };
}
function montarCorpoOpenAI(texto, estilo) {
  return { model: "tts-1", input: String(texto).trim(), voice: estilo.openai, response_format: "mp3" };
}
function montarCorpoGemini(texto, estilo) {
  return {
    contents: [{ parts: [{ text: "Fale em portugu\xEAs brasileiro, com naturalidade: " + String(texto).trim() }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: estilo.gemini } } }
    }
  };
}
function extrairAudioGemini(j) {
  const parte = j?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data) || {};
  return {
    audioBase64: String(parte?.inlineData?.data || ""),
    mime: String(parte?.inlineData?.mimeType || "audio/wav")
  };
}
function ordemProvedoresVoz(env) {
  return escadaVoz(env).filter((p) => p.ligado && p.id !== "navegador");
}
function classificarErroProvedorVoz(status, corpo) {
  const texto = JSON.stringify(corpo || "").toLowerCase();
  if (status === 429 || texto.includes("quota") || texto.includes("insufficient") || texto.includes("credit")) {
    return { classe: "limite", aviso: "A voz premium atingiu o limite deste per\xEDodo: quem fala agora \xE9 a voz mais natural do seu aparelho, sem sil\xEAncio." };
  }
  if (status === 401 || status === 403) {
    return { classe: "acesso", aviso: "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho." };
  }
  if (status === 400 || status === 404 || status === 422) {
    return { classe: "pedido", aviso: "A voz premium n\xE3o conseguiu falar este texto: quem fala \xE9 a voz mais natural do seu aparelho." };
  }
  return { classe: "temporario", aviso: "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho." };
}
function registrarLimiteVozPremium() {
  try {
    globalThis.__eliteVozOrcamento = { estado: "limite", quando: (/* @__PURE__ */ new Date()).toISOString() };
  } catch {
  }
}
function orcamentoVozAtual() {
  try {
    const o = globalThis.__eliteVozOrcamento;
    if (o && o.estado === "limite") return "limite";
  } catch {
  }
  return "ok";
}
function vozPremiumEmLimite() {
  return orcamentoVozAtual() === "limite";
}
function frasePreviaVoz(estilo, empresa) {
  const nome = String(empresa || "").trim();
  const base = nome ? "Ol\xE1! Eu sou a voz do sistema da " + nome + ". " : "Ol\xE1! Eu sou a voz do seu sistema. ";
  return base + "\xC9 assim que eu falo no estilo " + estilo.nome.toLowerCase() + ".";
}
export {
  ESTILOS_VOZ,
  LIMITE_TEXTO_VOZ,
  VOZ_UNICA,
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
  orcamentoVozAtual,
  ordemProvedoresVoz,
  provedorVozAtivo,
  registrarLimiteVozPremium,
  validarPedidoFala,
  vozElevenUnica,
  vozPremiumEmLimite
};
