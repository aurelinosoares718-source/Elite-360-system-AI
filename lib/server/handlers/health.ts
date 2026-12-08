/**
 * GET /api/health — diagnóstico de configuração do servidor.
 * Responde SÓ com booleans (o que está configurado), nunca revela valores:
 * nenhum segredo, token ou chave aparece na resposta, nem parcial.
 * Sem autenticação: saber que uma variável existe não dá acesso a nada.
 * O front consulta antes de chamar a busca ao vivo (e as outras funções da
 * nuvem) para mostrar a mensagem certa quando algo falha: servidor sem
 * configuração, conta sem confirmar, ou chave que falta.
 */
import { cors, type Req, type Res } from "../http";
import { autodiagnosticoGemini, comboGeminiVerificado, diagnosticoGeminiCache, statusModelosGemini, statusPorProvedorLLM, ultimoErroGemini, ultimoMotivoLLM } from "../llm";
import { orcamentoVozAtual } from "../tts";

/** Pura, testável: só booleans a partir das variáveis de ambiente. */
export function diagnosticoServidor(env: Record<string, string | undefined>): {
  supabase: boolean; nuvemServidor: boolean; metaToken: boolean; youtube: boolean; metaAds: boolean; googleOAuth: boolean;
  llm: boolean; gemini: boolean; claude: boolean; groq: boolean; transcricao: boolean; fal: boolean; runway: boolean; stock: boolean; canva: boolean; voz: boolean; whatsapp: boolean;
  push: boolean; sms: boolean; metaLeads: boolean; evolution: boolean;
  googlePerformance: boolean; melhoria: boolean; melhoriaNuvem: boolean; avisosAutomaticos: boolean;
  dominios: boolean; compraDominio: boolean; publicacao: boolean;
  vozIA: boolean; estudioVoz: boolean; midiaProjetos: boolean;
  integracoes: boolean; skills: boolean; photoshop: boolean; photopea: boolean; editoresPro: boolean; vozNatural: boolean; elevenlabs: boolean;
  ugc: boolean; ugcGeracao: boolean;
} {
  // Duas camadas de nuvem, separadas de propósito:
  // - supabase: login e sincronização dos dados do próprio usuário (chave pública).
  // - nuvemServidor: persistência do servidor (tokens, push, leads, métricas,
  //   reservas), que exige a chave de serviço. Sem ela, essas rotas respondem
  //   de forma honesta e nada é gravado no servidor.
  const nuvemServidor = !!(env.SUPABASE_URL && env.SUPABASE_KEY);
  return {
    supabase: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    nuvemServidor,
    metaToken: !!env.META_AD_LIBRARY_TOKEN,
    youtube: !!env.YOUTUBE_API_KEY,
    metaAds: !!(env.META_ADS_APP_ID && env.META_ADS_APP_SECRET),
    googleOAuth: !!(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET),
    llm: !!(env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.ANTHROPIC_API_KEY || env.GROQ_API_KEY),
    gemini: !!env.GEMINI_API_KEY,
    claude: !!env.ANTHROPIC_API_KEY,
    groq: !!env.GROQ_API_KEY,
    transcricao: !!env.DEEPGRAM_API_KEY,
    fal: !!env.FAL_KEY,
    runway: !!env.RUNWAY_API_KEY,
    stock: !!(env.UNSPLASH_ACCESS_KEY || env.PIXABAY_API_KEY),
    canva: !!(env.CANVA_CLIENT_ID && env.CANVA_CLIENT_SECRET),
    // Voz premium (5400): "voz" é a voz do servidor que fala no tour e
    // nos botões Ouvir. Antes lia só a chave Qwen (DASHSCOPE) e vinha
    // falsa com a ElevenLabs ligada: o front fechava a porta da voz
    // premium e caía na voz robótica do aparelho. Voz ligada é
    // qualquer provedor premium da escada.
    voz: true, // 7500: voz do sistema embutida (motor aberto no servidor), sem chave
    whatsapp: !!((env.WA_API_URL && env.WA_API_KEY) || (env.EVOLUTION_API_URL && env.EVOLUTION_API_KEY)),
    push: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    sms: !!(env.SMS_API_URL && env.SMS_API_KEY),
    metaLeads: !!env.META_APP_SECRET,
    evolution: !!((env.EVOLUTION_API_URL && env.EVOLUTION_API_KEY) || (env.WA_API_URL && env.WA_API_KEY)),
    googlePerformance: !!(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET),
    // melhoria: o agente roda na conta do usuário (local-first) com a nuvem do
    // login pronta; melhoriaNuvem: as auditorias também persistem no servidor.
    melhoria: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    melhoriaNuvem: nuvemServidor,
    // Avisos automáticos: o agendador (cron) só dispara com o segredo presente;
    // sem ele a rota de varredura responde 401 e nada é enviado.
    avisosAutomaticos: !!env.CRON_SECRET,
    dominios: true,
    compraDominio: !!(env.HOSTINGER_API_TOKEN || env.VERCEL_TOKEN),
    publicacao: !!env.VERCEL_TOKEN,
    vozIA: true, // 7500: idem voz
    estudioVoz: !!env.DEEPGRAM_API_KEY,
    midiaProjetos: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    integracoes: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    skills: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    photoshop: !!(env.ADOBE_CLIENT_ID && env.ADOBE_CLIENT_SECRET && env.ADOBE_ORG_ID),
    photopea: true,
    editoresPro: true,
    vozNatural: !!(env.ELEVENLABS_API_KEY || env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.DASHSCOPE_API_KEY),
    elevenlabs: !!env.ELEVENLABS_API_KEY,
    // Construtor de UGC: o construtor (prompt, gancho, portão) trabalha sem
    // chave; a geração do vídeo depende das rotas de vídeo ligadas.
    ugc: true,
    ugcGeracao: !!(String(env.FAL_KEY || "").trim() || String(env.RUNWAY_API_KEY || "").trim()),
  };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "GET") return res.status(405).json({ error: "método não permitido" });
  // Diagnóstico de operação sem segredo: último motivo de falha da IA e
  // estado do orçamento da voz premium (só a palavra do estado).
  // Com ?diag=ia, roda o autodiagnóstico do cérebro (lista os modelos
  // da chave e prova uma geração mínima, com cache de 60 segundos):
  // saem só nomes de modelo, status e erro saneado, nunca a chave.
  const motivo = ultimoMotivoLLM();
  const querDiag = String((req.query as any)?.diag || "") === "ia" || String((req as any).url || "").includes("diag=ia");
  const diagGemini = querDiag ? await autodiagnosticoGemini(process.env).catch(() => diagnosticoGeminiCache()) : diagnosticoGeminiCache();
  return res.status(200).json({ ok: true, ...diagnosticoServidor(process.env), transcricaoReserva: !!process.env.GEMINI_API_KEY, llmMotivo: motivo.motivo, llmStatus: ultimoMotivoLLM().status, provedoresIA: { gemini: { ligado: !!process.env.GEMINI_API_KEY, status: (statusPorProvedorLLM().gemini || {}).status || 0, motivo: (statusPorProvedorLLM().gemini || {}).motivo || "" }, openai: { ligado: !!process.env.OPENAI_API_KEY, status: (statusPorProvedorLLM().openai || {}).status || 0, motivo: (statusPorProvedorLLM().openai || {}).motivo || "" }, claude: { ligado: !!process.env.ANTHROPIC_API_KEY, status: (statusPorProvedorLLM().claude || {}).status || 0, motivo: (statusPorProvedorLLM().claude || {}).motivo || "" }, groq: { ligado: !!process.env.GROQ_API_KEY, status: (statusPorProvedorLLM().groq || {}).status || 0, motivo: (statusPorProvedorLLM().groq || {}).motivo || "" } }, llmMotivoQuando: motivo.quando, modelosGemini: statusModelosGemini(), llmUltimoErro: ultimoErroGemini(), geminiComboVerificado: comboGeminiVerificado(), geminiDiagnostico: diagGemini, vozOrcamento: orcamentoVozAtual() });
}
