/**
 * Voz natural (PR 27): escada de provedores de TTS com som humano.
 * Ordem: ElevenLabs (mais natural, com clone consentido) -> OpenAI ->
 * Gemini -> Qwen (já ligado) -> voz do navegador escolhida pela mais
 * natural disponível. Presets de prosódia (ritmo, calor, pausa) para
 * nunca soar robótico. Builders puros e testáveis; I/O nos handlers.
 */

export type ProvedorVoz = "elevenlabs" | "openai" | "gemini" | "qwen" | "navegador";

export interface PresetVoz { id: string; nome: string; desc: string; ritmo: number; calor: number; estabilidade: number; pausaMs: number }

export const PRESETS_VOZ: PresetVoz[] = [
  { id: "natural", nome: "Natural (como uma pessoa falando)", desc: "conversa do dia a dia, com pausas de gente", ritmo: 1.0, calor: 0.6, estabilidade: 0.5, pausaMs: 260 },
  { id: "acolhedora", nome: "Acolhedora", desc: "calorosa e próxima, para atendimento e boas-vindas", ritmo: 0.96, calor: 0.85, estabilidade: 0.55, pausaMs: 320 },
  { id: "comercial", nome: "Comercial", desc: "energia de anúncio, sem gritar", ritmo: 1.06, calor: 0.5, estabilidade: 0.45, pausaMs: 200 },
  { id: "narrador", nome: "Narrador", desc: "pausada e firme, para vídeos e apresentações", ritmo: 0.94, calor: 0.4, estabilidade: 0.7, pausaMs: 380 },
  { id: "animada", nome: "Animada", desc: "leve e rápida, para redes sociais", ritmo: 1.1, calor: 0.7, estabilidade: 0.4, pausaMs: 180 },
];

export function presetVozPorId(id: string): PresetVoz {
  return PRESETS_VOZ.find(p => p.id === String(id || "").trim()) || PRESETS_VOZ[0];
}

/** Pura: escolhe o provedor pela escada, fail-closed para o navegador. */
export function escolherProvedorVoz(env: Record<string, string | undefined>): { provedor: ProvedorVoz; natural: boolean; motivo: string } {
  if (String(env.ELEVENLABS_API_KEY || "").trim()) return { provedor: "elevenlabs", natural: true, motivo: "voz premium mais natural ligada" };
  if (String(env.OPENAI_API_KEY || "").trim()) return { provedor: "openai", natural: true, motivo: "voz natural OpenAI ligada" };
  if (String(env.GEMINI_API_KEY || "").trim()) return { provedor: "gemini", natural: true, motivo: "voz natural Gemini ligada" };
  if (String(env.DASHSCOPE_API_KEY || "").trim()) return { provedor: "qwen", natural: true, motivo: "voz Qwen ligada" };
  return { provedor: "navegador", natural: false, motivo: "voz do aparelho: o sistema escolhe a mais natural disponível" };
}

/** Pura: vozes ElevenLabs em português (ids públicos estáveis do catálogo). */
export const VOZES_ELEVEN: { id: string; nome: string; desc: string }[] = [
  { id: "21m00Tcm4TlvDq8ikWAM", nome: "Rachel", desc: "calma e clara" },
  { id: "AZnzlk1XvdvUeBnXmlld", nome: "Domi", desc: "firme e confiante" },
  { id: "EXAVITQu4vr4xnSDxMaL", nome: "Bella", desc: "suave e próxima" },
  { id: "ErXwobaYiN019PkySvjV", nome: "Antoni", desc: "masculina calorosa" },
  { id: "MF3mGyEYCl7XYWbV9V6O", nome: "Elli", desc: "jovem e leve" },
  { id: "TxGEqnHWrfWFTfGW9XjX", nome: "Josh", desc: "masculina profunda" },
];

export function vozElevenPorId(id: string): { id: string; nome: string; desc: string } {
  return VOZES_ELEVEN.find(v => v.id === String(id || "").trim()) || VOZES_ELEVEN[0];
}

/** Pura: corpo ElevenLabs com prosódia do preset. */
export function montarPedidoEleven(texto: string, vozId: string, preset: PresetVoz): { url: string; corpo: Record<string, unknown> } {
  return {
    url: "https://api.elevenlabs.io/v1/text-to-speech/" + vozElevenPorId(vozId).id,
    corpo: {
      text: String(texto || "").trim().slice(0, 2500),
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: preset.estabilidade, similarity_boost: 0.75, style: Math.min(1, preset.calor), use_speaker_boost: true },
    },
  };
}

/** Pura: corpo OpenAI TTS. */
export function montarPedidoOpenAI(texto: string, preset: PresetVoz): { url: string; corpo: Record<string, unknown> } {
  return {
    url: "https://api.openai.com/v1/audio/speech",
    corpo: { model: "gpt-4o-mini-tts", voice: "nova", input: String(texto || "").trim().slice(0, 2000), instructions: "Fale em português brasileiro, tom " + preset.nome.toLowerCase() + ", ritmo natural de conversa, sem som de robô.", response_format: "mp3", speed: preset.ritmo },
  };
}

/** Pura: corpo Gemini TTS. */
export function montarPedidoGemini(texto: string, preset: PresetVoz): { url: string; corpo: Record<string, unknown> } {
  return {
    url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",
    corpo: { contents: [{ parts: [{ text: "Diga em português brasileiro, com voz " + preset.nome.toLowerCase() + " e ritmo natural: " + String(texto || "").trim().slice(0, 1500) }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } } } },
  };
}

/** Pura: saneador do texto falado. A voz só recebe palavra falável: sem
 * markdown, entidades, símbolos que a voz soletra, emojis ou marcas
 * combinantes soltas. Acento dentro de palavra normal fica. */
export function limparTextoFaladoServidor(texto: string): string {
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

/** Pura: prepara o texto para soar humano (pausas naturais, sem siglas soletradas). */
export function prepararTextoFalado(texto: string, preset: PresetVoz): string {
  let t = String(texto || "").trim().replace(/\s+/g, " ");
  t = t.replace(/([.!?])\s+/g, "$1 ").replace(/,\s+/g, ", ");
  // Siglas comuns faladas por extenso para não soar robótico.
  const trocas: [RegExp, string][] = [[/Elite\s*360\s*System\s*AI/gi, "Elite trezentos e sessenta System ei ai"], [/Elite\s*360/gi, "Elite trezentos e sessenta"], [/\bAI\b/g, "ei ai"], [/\bCRM\b/g, "ce erre eme"], [/\bIA\b/g, "inteligência artificial"], [/\bBI\b/g, "be i"], [/\bUGC\b/g, "u ge ce"], [/\bPix\b/gi, "Pix"]];
  for (const [re, sub] of trocas) t = t.replace(re, sub);
  t = limparTextoFaladoServidor(t);
  return t.slice(0, 2500);
}

/** Pura: consentimento do clone de voz (nunca clona sem aceite explícito). */
export function validarCloneVoz(entrada: { consentimento: unknown; nome: unknown; amostraSeg: unknown }): { ok: boolean; erro: string } {
  if (entrada.consentimento !== true) return { ok: false, erro: "o clone só nasce com o seu aceite explícito: confirme que a voz é sua e que você autoriza o uso" };
  if (!String(entrada.nome || "").trim()) return { ok: false, erro: "dê um nome para a sua voz clonada" };
  const seg = Number(entrada.amostraSeg);
  if (!Number.isFinite(seg) || seg < 10) return { ok: false, erro: "a amostra precisa de pelo menos 10 segundos de fala limpa" };
  if (seg > 300) return { ok: false, erro: "a amostra passa de 5 minutos: corte para o trecho mais limpo" };
  return { ok: true, erro: "" };
}

/** Pura: ranking das vozes do navegador (pt-BR natural primeiro). */
export function ranquearVozesNavegador(vozes: { name: string; lang: string; localService?: boolean }[]): { name: string; lang: string; nota: number }[] {
  return (vozes || []).map(v => {
    const nome = String(v.name || ""), lang = String(v.lang || "");
    let nota = 0;
    if (/^pt[-_]BR/i.test(lang)) nota += 50; else if (/^pt/i.test(lang)) nota += 30;
    if (/natural|neural|premium|enhanced/i.test(nome)) nota += 30;
    if (/google/i.test(nome)) nota += 15;
    if (/microsoft/i.test(nome)) nota += 10;
    if (v.localService) nota += 5;
    if (/espeak|festival|robot/i.test(nome)) nota -= 40;
    return { name: nome, lang, nota };
  }).sort((a, b) => b.nota - a.nota);
}
