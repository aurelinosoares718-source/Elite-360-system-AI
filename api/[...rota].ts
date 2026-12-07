/**
 * Roteador único de /api/* (PR 11 — consolidação para o limite do plano
 * Hobby do Vercel: no máximo 12 funções serverless por deployment).
 * Antes cada endpoint era um arquivo em api/ (20 funções); agora UMA só
 * função serve todas as rotas e os handlers moram em lib/server/handlers/
 * (um módulo por endpoint, com o mesmo código e o mesmo comportamento).
 * As URLs chamadas pelo front NÃO mudam: /api/health, /api/llm,
 * /api/transcribe, /api/fal, /api/voz, /api/tribunal, /api/stock,
 * /api/canva-oauth, /api/outliers, /api/ad-library, /api/google-oauth,
 * /api/google-reviews, /api/google-calendar, /api/ads-account, /api/finder,
 * /api/subscription, /api/trial, /api/notify e /api/cakto-webhook continuam
 * iguais.
 * Bônus: /api/whatsapp/status|connect|disconnect|events e
 * /api/webhooks/whatsapp e /api/webhooks/instagram passam a funcionar
 * (antes davam 404, porque não existia arquivo para esses caminhos — a
 * URL de webhook gerada pelo sistema é /api/webhooks/<canal>).
 * O webhook do Instagram continua no arquivo próprio api/instagram.ts
 * (bodyParser desativado para validar a assinatura da Meta com o corpo
 * bruto); a rota /api/webhooks/instagram chega aqui e é repassada para
 * ele SEM ler o corpo antes. Por isso este arquivo também desativa o
 * bodyParser e lê o corpo JSON à mão nas outras rotas (limite 6 MB, para
 * caber o áudio da transcrição em base64).
 */
import { cors, type Req, type Res } from "../lib/server/http";
import instagramHandler from "./instagram";
import healthHandler from "../lib/server/handlers/health";
import llmHandler from "../lib/server/handlers/llm";
import transcribeHandler from "../lib/server/handlers/transcribe";
import falHandler from "../lib/server/handlers/fal";
import vozHandler from "../lib/server/handlers/voz";
import tribunalHandler from "../lib/server/handlers/tribunal";
import stockHandler from "../lib/server/handlers/stock";
import canvaHandler from "../lib/server/handlers/canva-oauth";
import outliersHandler from "../lib/server/handlers/outliers";
import adLibraryHandler from "../lib/server/handlers/ad-library";
import googleOauthHandler from "../lib/server/handlers/google-oauth";
import googleReviewsHandler from "../lib/server/handlers/google-reviews";
import googleCalendarHandler from "../lib/server/handlers/google-calendar";
import adsAccountHandler from "../lib/server/handlers/ads-account";
import finderHandler from "../lib/server/handlers/finder";
import subscriptionHandler from "../lib/server/handlers/subscription";
import trialHandler from "../lib/server/handlers/trial";
import notifyHandler from "../lib/server/handlers/notify";
import caktoHandler from "../lib/server/handlers/cakto-webhook";
import whatsappHandler from "../lib/server/handlers/whatsapp";
import whatsappPainelHandler from "../lib/server/handlers/whatsapp-painel";
import agendamentoHandler from "../lib/server/handlers/agendamento";
import videoHandler from "../lib/server/handlers/video";
import pesquisaHandler from "../lib/server/handlers/pesquisa";
import ponteHandler from "../lib/server/handlers/ponte-automacao";
import pushHandler from "../lib/server/handlers/push";
import googlePerformanceHandler from "../lib/server/handlers/google-performance";
import melhoriaHandler from "../lib/server/handlers/melhoria";
import leadsHandler from "../lib/server/handlers/leads";
import metaLeadsHandler from "../lib/server/handlers/meta-leads";
import iconeHandler from "../lib/server/handlers/icone";
import agendaHubHandler from "../lib/server/handlers/agenda-hub";
import leadsMetaHandler from "../lib/server/handlers/leads-meta";
import analyticsSiteHandler from "../lib/server/handlers/analytics-site";
import siteproHandler from "../lib/server/handlers/sitepro";
import vozEstudioHandler from "../lib/server/handlers/voz-estudio";
import midiaProjetosHandler from "../lib/server/handlers/midia-projetos";
import integracoesHandler from "../lib/server/handlers/integracoes";
import skillsHandler from "../lib/server/handlers/skills";
import editoresProHandler from "../lib/server/handlers/editores-pro";
import ugcHandler from "../lib/server/handlers/ugc";
import leadsExternoHandler from "../lib/server/handlers/leads-externo";

export const config = { api: { bodyParser: false } };

const LIMITE_CORPO = 6_000_000;

/** Rotas de um só segmento: nome da rota -> handler. Puro, testável. */
export const ROTAS: Record<string, (req: Req, res: Res) => Promise<unknown>> = {
  health: healthHandler,
  llm: llmHandler,
  transcribe: transcribeHandler,
  fal: falHandler,
  voz: vozHandler,
  tribunal: tribunalHandler,
  stock: stockHandler,
  "canva-oauth": canvaHandler,
  outliers: outliersHandler,
  "ad-library": adLibraryHandler,
  "google-oauth": googleOauthHandler,
  "google-reviews": googleReviewsHandler,
  "google-calendar": googleCalendarHandler,
  "ads-account": adsAccountHandler,
  finder: finderHandler,
  subscription: subscriptionHandler,
  trial: trialHandler,
  notify: notifyHandler,
  "cakto-webhook": caktoHandler,
  agendamento: agendamentoHandler,
  video: videoHandler,
  pesquisa: pesquisaHandler,
  "ponte-automacao": ponteHandler,
  push: pushHandler,
  "google-performance": googlePerformanceHandler,
  melhoria: melhoriaHandler,
  leads: leadsHandler,
  // meta-leads também tem entrada aqui para o mapa de rotas ficar completo;
  // o desvio acima atende antes, com o corpo bruto para a assinatura.
  "meta-leads": metaLeadsHandler,
  icone: iconeHandler,
  "agenda-hub": agendaHubHandler,
  "leads-meta": leadsMetaHandler,
  "analytics-site": analyticsSiteHandler,
  sitepro: siteproHandler,
  "voz-estudio": vozEstudioHandler,
  "midia-projetos": midiaProjetosHandler,
  integracoes: integracoesHandler,
  skills: skillsHandler,
  "editores-pro": editoresProHandler,
  ugc: ugcHandler,
  "leads-externo": leadsExternoHandler,
};

/** Segmentos do caminho depois de /api/ (o parâmetro catch-all "rota"). Puro, testável. */
export function segmentosRota(req: Req): string[] {
  const r = (req.query as any)?.rota;
  const lista = Array.isArray(r) ? r : r ? [r] : [];
  const porQuery = lista.map((s: any) => String(s || "").trim()).filter(Boolean);
  if (porQuery.length) return porQuery;
  // Fallback (PR 12): em produção o Vercel não popula req.query.rota a partir
  // do caminho; parsear req.url (sem query string, sem o prefixo /api/).
  const caminho = String((req as any).url || "").split("?")[0].replace(/^\/api\/?/, "");
  return caminho.split("/").map((s) => s.trim()).filter(Boolean);
}

/** Lê o corpo bruto e interpreta como JSON (o bodyParser está desativado). */
async function lerCorpoJson(req: Req): Promise<{ ok: boolean; corpo: any }> {
  const partes: Buffer[] = [];
  let n = 0;
  try {
    await new Promise<void>((ok, no) => {
      req.on!("data", (c: Buffer) => { n += c.length; if (n > LIMITE_CORPO) no(new Error("corpo grande")); else partes.push(Buffer.from(c)); });
      req.on!("end", () => ok());
      req.on!("error", no);
    });
  } catch {
    return { ok: false, corpo: null };
  }
  const texto = Buffer.concat(partes).toString("utf8").trim();
  if (!texto) return { ok: true, corpo: undefined };
  try {
    return { ok: true, corpo: JSON.parse(texto) };
  } catch {
    return { ok: false, corpo: null };
  }
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  const seg = segmentosRota(req);
  // Webhook do Instagram: o corpo bruto NÃO pode ser lido aqui — o handler
  // valida a assinatura da Meta com os bytes exatos do corpo.
  if ((seg[0] === "webhooks" && seg[1] === "instagram") || seg[0] === "instagram") {
    return instagramHandler(req, res);
  }
  // Webhook de leads da Meta: o corpo bruto NÃO pode ser lido aqui — o
  // handler valida a assinatura com os bytes exatos do corpo. As ações de
  // configuração (com Authorization) também passam por ele.
  if ((seg[0] === "webhooks" && seg[1] === "meta-leads") || seg[0] === "meta-leads") {
    return metaLeadsHandler(req, res);
  }
  // Webhook do WhatsApp (Evolution/Z-API): /api/whatsapp e /api/webhooks/whatsapp.
  if (seg[0] === "whatsapp" && seg.length === 1) return whatsappHandler(req, res);
  if (seg[0] === "webhooks" && seg[1] === "whatsapp" && seg.length === 2) return whatsappHandler(req, res);
  // Painel do WhatsApp: /api/whatsapp/<status|connect|disconnect|events>.
  // O handler lê a ação em req.query.action; o roteador a preenche com o
  // segundo segmento do caminho.
  if (seg[0] === "whatsapp" && seg.length >= 2) {
    (req.query as any).action = seg[1];
    return whatsappPainelHandler(req, res);
  }
  // Webhooks de leads externos (PR 57): CRM parceiro e automação de
  // Direct empurram o lead para a caixa da conta (e-mail como chave).
  if (seg[0] === "webhooks" && (seg[1] === "bolten" || seg[1] === "instagram-automacao") && seg.length === 2) {
    const lido = await lerCorpoJson(req);
    if (!lido.ok) return res.status(400).json({ error: "corpo inválido" });
    (req as any).body = { ...(lido.corpo && typeof lido.corpo === "object" ? lido.corpo : {}), canal: seg[1] };
    try { return await leadsExternoHandler(req, res); } catch { return res.status(503).json({ error: "serviço indisponível no momento, tente de novo em instantes" }); }
  }
  const alvo = seg.length === 1 ? ROTAS[seg[0]] : undefined;
  if (!alvo) return res.status(404).json({ error: "rota desconhecida" });
  if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
    const lido = await lerCorpoJson(req);
    if (!lido.ok) return res.status(400).json({ error: "corpo inválido" });
    if (lido.corpo !== undefined) (req as any).body = lido.corpo;
  }
  try {
    return await alvo(req, res);
  } catch {
    // Falha fechada e honesta: nunca derrubar a função com erro de plataforma.
    return res.status(503).json({ error: "serviço indisponível no momento, tente de novo em instantes" });
  }
}
