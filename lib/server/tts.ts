/**
 * Voz do Estúdio: escada de provedores de TTS com estilos de voz.
 * Ordem: ElevenLabs -> OpenAI TTS -> Gemini TTS -> Qwen3-TTS (Model Studio,
 * a mesma chave da narração do PR 13). Sem nenhuma chave, a escada devolve
 * "navegador" e o front fala com a voz do navegador usando os mesmos
 * estilos (tom e ritmo ajustados por estilo). Nada é inventado: sem chave,
 * nenhum áudio premium é gerado.
 * Chaves só no servidor: ELEVENLABS_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY,
 * DASHSCOPE_API_KEY. Nenhuma chave aparece na resposta.
 * Custos declarados antes de gerar (estimativas públicas dos provedores,
 * conferidas em 2026-12-07): ElevenLabs ~US$ 0,30 por 1.000 caracteres;
 * OpenAI tts-1 US$ 15 por 1.000.000 de caracteres; Gemini TTS por tokens
 * (estimativa conservadora); Qwen3-TTS por caracteres (estimativa).
 */

export interface EstiloVoz {
  id: string;
  nome: string;
  desc: string;
  /** Ajustes para a voz do navegador (fallback sem chave). */
  tom: number;
  ritmo: number;
  /** Voz por provedor. */
  elevenlabs: string;
  openai: string;
  gemini: string;
  qwen: string;
}

/**
 * VOZ ÚNICA do sistema (3600): uma só voz por provedor para tour, chat,
 * agentes e Estúdio. Os estilos mudam só tom e ritmo, nunca a voz.
 * Trocar a voz do sistema é trocar esta constante (ou ELEVENLABS_VOICE_ID).
 */
export const VOZ_UNICA = { elevenlabs: "EXAVITQu4vr4xnSDxMaL", openai: "nova", gemini: "Aoede", qwen: "Cherry" } as const;

/** Catálogo de estilos de voz do Estúdio. Puro, testável. */
export const ESTILOS_VOZ: EstiloVoz[] = [
  { id: "natural", nome: "Natural", desc: "Conversa do dia a dia, como uma pessoa falando com você", tom: 1.0, ritmo: 1.0, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "locutor", nome: "Locutor", desc: "Voz de rádio e anúncio, firme e presente", tom: 0.85, ritmo: 0.98, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "animado", nome: "Animado", desc: "Energia alta para ofertas e chamadas", tom: 1.15, ritmo: 1.08, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "calmo", nome: "Calmo", desc: "Suave e acolhedor, para cuidar e explicar", tom: 0.95, ritmo: 0.9, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "comercial", nome: "Comercial", desc: "Direto e confiante, feito para vender", tom: 1.05, ritmo: 1.02, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "narrador", nome: "Narrador", desc: "Tom de documentário para contar histórias", tom: 0.8, ritmo: 0.92, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
];

/** Pura: voz ElevenLabs travada (env pode trocar a voz do sistema). */
export function vozElevenUnica(env: Record<string, string | undefined>): string {
  return String(env.ELEVENLABS_VOICE_ID || "").trim() || VOZ_UNICA.elevenlabs;
}

// Teto por fala (5400): a fala inteira vai numa geração só (voz única
// do começo ao fim e uma ação de cota por fala, não uma por trecho).
export const LIMITE_TEXTO_VOZ = 2400;

/** Puro, testável: estilo por id (padrão natural). */
export function estiloVozPorId(id: unknown): EstiloVoz {
  const v = String(id || "").trim().toLowerCase();
  return ESTILOS_VOZ.find((e) => e.id === v) || ESTILOS_VOZ[0];
}

export interface ProvedorVoz {
  id: "elevenlabs" | "openai" | "gemini" | "qwen" | "navegador";
  nome: string;
  ligado: boolean;
  custoPorMilCaracteresUSD: number;
}

/** Puro, testável: escada de provedores a partir das variáveis de ambiente. */
export function escadaVoz(env: Record<string, string | undefined>): ProvedorVoz[] {
  return [
    { id: "elevenlabs", nome: "ElevenLabs", ligado: !!String(env.ELEVENLABS_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.3 },
    { id: "openai", nome: "OpenAI", ligado: !!String(env.OPENAI_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.015 },
    { id: "gemini", nome: "Gemini", ligado: !!String(env.GEMINI_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.02 },
    { id: "qwen", nome: "Qwen3-TTS", ligado: !!String(env.DASHSCOPE_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.02 },
    { id: "navegador", nome: "Voz do navegador", ligado: true, custoPorMilCaracteresUSD: 0 },
  ];
}

/** Puro, testável: primeiro provedor ligado da escada. */
export function provedorVozAtivo(env: Record<string, string | undefined>): ProvedorVoz {
  return escadaVoz(env).find((p) => p.ligado) || escadaVoz(env)[4];
}

/** Puro, testável: custo estimado da fala, declarado antes de gerar. */
/** Pura: saneador do texto falado (3800). A voz só recebe palavra
 * falável: sem markdown, entidades, símbolos que a voz soletra
 * (^ ~ ´ ` & < >), emojis, hashtags ou marcas combinantes soltas.
 * Acento dentro de palavra normal fica. */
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

export function custoEstimadoVoz(texto: unknown, provedor: ProvedorVoz): { custoUSD: number; caracteres: number; detalhe: string } {
  const caracteres = String(texto || "").trim().length;
  const custoUSD = Math.round((caracteres / 1000) * provedor.custoPorMilCaracteresUSD * 100000) / 100000;
  const detalhe = provedor.id === "navegador"
    ? "voz do navegador, sem custo de geração"
    : caracteres + " caracteres no " + provedor.nome + ", estimativa do provedor";
  return { custoUSD, caracteres, detalhe };
}

/** Puro, testável: valida o pedido de fala. */
export function validarPedidoFala(texto: unknown, estilo: unknown): { ok: boolean; erro: string } {
  const t = String(texto || "").trim();
  if (t.length < 2) return { ok: false, erro: "escreva ou dite o texto que você quer ouvir" };
  if (t.length > LIMITE_TEXTO_VOZ) return { ok: false, erro: "texto grande demais: o limite é " + LIMITE_TEXTO_VOZ + " caracteres por fala. Divida em partes menores." };
  const e = String(estilo || "").trim().toLowerCase();
  if (e && !ESTILOS_VOZ.some((x) => x.id === e)) return { ok: false, erro: "estilo de voz desconhecido" };
  return { ok: true, erro: "" };
}

/** Puro, testável: corpo da chamada ElevenLabs. */
export function montarCorpoElevenLabs(texto: string, estilo: EstiloVoz): Record<string, unknown> {
  return {
    text: String(texto).trim(),
    model_id: "eleven_multilingual_v2",
    voice_settings: { stability: 0.5, similarity_boost: 0.75 },
  };
}

/** Puro, testável: corpo da chamada OpenAI TTS. */
export function montarCorpoOpenAI(texto: string, estilo: EstiloVoz): Record<string, unknown> {
  return { model: "tts-1", input: String(texto).trim(), voice: estilo.openai, response_format: "mp3" };
}

/** Puro, testável: corpo da chamada Gemini TTS. */
export function montarCorpoGemini(texto: string, estilo: EstiloVoz): Record<string, unknown> {
  return {
    contents: [{ parts: [{ text: "Fale em português brasileiro, com naturalidade: " + String(texto).trim() }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: estilo.gemini } } },
    },
  };
}

/** Puro, testável: extrai o áudio base64 da resposta do Gemini. */
export function extrairAudioGemini(j: any): { audioBase64: string; mime: string } {
  const parte = j?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data) || {};
  return {
    audioBase64: String(parte?.inlineData?.data || ""),
    mime: String(parte?.inlineData?.mimeType || "audio/wav"),
  };
}

/** Puro, testável: provedores premium ligados, na ordem da escada. */
export function ordemProvedoresVoz(env: Record<string, string | undefined>): ProvedorVoz[] {
  return escadaVoz(env).filter((p) => p.ligado && p.id !== "navegador");
}

export type ClasseErroVoz = "limite" | "acesso" | "pedido" | "temporario";

/** Puro, testável: classifica a falha do provedor premium para decidir a
 * reserva. Nenhuma classe silencia a fala: todas caem para o próximo
 * provedor ou para a voz do aparelho. */
export function classificarErroProvedorVoz(status: number, corpo: unknown): { classe: ClasseErroVoz; aviso: string } {
  const texto = JSON.stringify(corpo || "").toLowerCase();
  if (status === 429 || texto.includes("quota") || texto.includes("insufficient") || texto.includes("credit")) {
    return { classe: "limite", aviso: "A voz premium atingiu o limite deste período: quem fala agora é a voz mais natural do seu aparelho, sem silêncio." };
  }
  if (status === 401 || status === 403) {
    return { classe: "acesso", aviso: "A voz premium não respondeu agora: quem fala é a voz mais natural do seu aparelho." };
  }
  if (status === 400 || status === 404 || status === 422) {
    return { classe: "pedido", aviso: "A voz premium não conseguiu falar este texto: quem fala é a voz mais natural do seu aparelho." };
  }
  return { classe: "temporario", aviso: "A voz premium não respondeu agora: quem fala é a voz mais natural do seu aparelho." };
}

// Orçamento da voz premium (3700): quando o provedor premium atinge o
// limite do período, o estado fica registrado e as próximas falas vão
// direto para a reserva (sem gastar tentativa nem silenciar). O estado
// é só a palavra ("ok" ou "limite"), nunca valor de crédito nem chave.
export function registrarLimiteVozPremium(): void {
  try { (globalThis as any).__eliteVozOrcamento = { estado: "limite", quando: new Date().toISOString() }; } catch {}
}
export function orcamentoVozAtual(): string {
  try { const o = (globalThis as any).__eliteVozOrcamento; if (o && o.estado === "limite") return "limite"; } catch {}
  return "ok";
}
export function vozPremiumEmLimite(): boolean { return orcamentoVozAtual() === "limite"; }

/** Puro, testável: frase de prévia de cada estilo (curta, custo mínimo). */
export function frasePreviaVoz(estilo: EstiloVoz, empresa: string): string {
  const nome = String(empresa || "").trim();
  const base = nome ? "Olá! Eu sou a voz do sistema da " + nome + ". " : "Olá! Eu sou a voz do seu sistema. ";
  return base + "É assim que eu falo no estilo " + estilo.nome.toLowerCase() + ".";
}
