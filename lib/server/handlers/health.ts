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

/** Pura, testável: só booleans a partir das variáveis de ambiente. */
export function diagnosticoServidor(env: Record<string, string | undefined>): {
  supabase: boolean; metaToken: boolean; youtube: boolean; metaAds: boolean; googleOAuth: boolean;
  llm: boolean; gemini: boolean; claude: boolean; transcricao: boolean; fal: boolean; runway: boolean; stock: boolean; canva: boolean; voz: boolean; whatsapp: boolean;
  push: boolean; sms: boolean; metaLeads: boolean; evolution: boolean;
  googlePerformance: boolean; melhoria: boolean;
  dominios: boolean; compraDominio: boolean; publicacao: boolean;
  integracoes: boolean; skills: boolean; photoshop: boolean; photopea: boolean; editoresPro: boolean; vozNatural: boolean; elevenlabs: boolean;
} {
  return {
    supabase: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    metaToken: !!env.META_AD_LIBRARY_TOKEN,
    youtube: !!env.YOUTUBE_API_KEY,
    metaAds: !!(env.META_ADS_APP_ID && env.META_ADS_APP_SECRET),
    googleOAuth: !!(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET),
    llm: !!(env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.ANTHROPIC_API_KEY),
    gemini: !!env.GEMINI_API_KEY,
    claude: !!env.ANTHROPIC_API_KEY,
    transcricao: !!env.DEEPGRAM_API_KEY,
    fal: !!env.FAL_KEY,
    runway: !!env.RUNWAY_API_KEY,
    stock: !!(env.UNSPLASH_ACCESS_KEY || env.PIXABAY_API_KEY),
    canva: !!(env.CANVA_CLIENT_ID && env.CANVA_CLIENT_SECRET),
    voz: !!env.DASHSCOPE_API_KEY,
    whatsapp: !!((env.WA_API_URL && env.WA_API_KEY) || (env.EVOLUTION_API_URL && env.EVOLUTION_API_KEY)),
    push: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    sms: !!(env.SMS_API_URL && env.SMS_API_KEY),
    metaLeads: !!env.META_APP_SECRET,
    evolution: !!((env.EVOLUTION_API_URL && env.EVOLUTION_API_KEY) || (env.WA_API_URL && env.WA_API_KEY)),
    googlePerformance: !!(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET),
    melhoria: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    dominios: true,
    compraDominio: !!(env.HOSTINGER_API_TOKEN || env.VERCEL_TOKEN),
    publicacao: !!env.VERCEL_TOKEN,
    integracoes: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    skills: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    photoshop: !!(env.ADOBE_CLIENT_ID && env.ADOBE_CLIENT_SECRET && env.ADOBE_ORG_ID),
    photopea: true,
    editoresPro: true,
    vozNatural: !!(env.ELEVENLABS_API_KEY || env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.DASHSCOPE_API_KEY),
    elevenlabs: !!env.ELEVENLABS_API_KEY,
  };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "GET") return res.status(405).json({ error: "método não permitido" });
  return res.status(200).json({ ok: true, ...diagnosticoServidor(process.env) });
}
