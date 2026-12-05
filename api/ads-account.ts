/**
 * POST /api/ads-account — conexão e leitura da conta de anúncios (Meta Ads, skill ads).
 * Ações: { action: "status" | "auth-url" | "callback" | "read" | "disconnect" }.
 * - auth-url: { redirectUri, state } — devolve a URL de autorização da Meta.
 *   O usuário entra com a conta que administra os anúncios e autoriza.
 *   Escopos: ads_read (só leitura: nunca altera orçamento, publica, ativa,
 *   pausa, edita ou apaga nada) + business_management.
 * - callback: { code, redirectUri } — troca o código pelo token de acesso de
 *   longa duração e guarda SÓ ele, por e-mail de login, na tabela
 *   elite_meta_ads_tokens, junto com a primeira conta de anúncios encontrada.
 *   O token nunca aparece na resposta de nenhuma ação.
 * - status: devolve se a conta segue conectada (sem expor token nenhum).
 * - read: lê os anúncios dos últimos 30 dias (gasto, resultados, custo por
 *   resultado, CTR, frequência, orçamento diário) e devolve as linhas para a
 *   análise no sistema. Sem conexão, o front usa os números colados à mão.
 * - disconnect: apaga o token do login.
 * O aplicativo da Meta (META_ADS_APP_ID / META_ADS_APP_SECRET) é criado uma
 * única vez pelo dono do sistema no Meta for Developers (grátis) e configurado
 * como variável de ambiente no Vercel, com a URL do sistema como URI de
 * redirecionamento autorizado. O segredo nunca vai para o código do cliente.
 * O dono da conta é sempre o da sessão: nunca aceite e-mail enviado no corpo.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { getStore } from "../lib/server/store";
import { cors, type Req, type Res } from "../lib/server/http";

const AUTH_URL = "https://www.facebook.com/v21.0/dialog/oauth";
const TOKEN_URL = "https://graph.facebook.com/v21.0/oauth/access_token";
const GRAPH = "https://graph.facebook.com/v21.0";
const ESCOPOS = "ads_read,business_management";
const TIPOS_RESULTADO = ["lead", "offsite_conversion.fb_pixel_lead", "offsite_conversion.fb_pixel_purchase", "purchase", "complete_registration"];

/** URL de autorização da Meta. Pura, testável. */
export function montarUrlAuthMeta(clientId: string, redirectUri: string, state: string): string {
  return AUTH_URL + "?client_id=" + encodeURIComponent(clientId)
    + "&redirect_uri=" + encodeURIComponent(redirectUri)
    + "&scope=" + encodeURIComponent(ESCOPOS)
    + (state ? "&state=" + encodeURIComponent(state) : "");
}

/** Normaliza uma linha de insights da Meta para a análise do sistema. Pura, testável. */
export function normalizarLinhaAnuncio(row: any): {
  nome: string; gasto: number; resultados: number; custoPorResultado: number; ctr: number; frequencia: number; orcamentoDiario: number;
} {
  const gasto = Math.max(0, parseFloat(row?.spend || "0") || 0);
  const acoes = Array.isArray(row?.actions) ? row.actions : [];
  const resultados = acoes.filter((a: any) => TIPOS_RESULTADO.includes(String(a?.action_type || ""))).reduce((s: number, a: any) => s + (parseFloat(a?.value || "0") || 0), 0);
  return {
    nome: String(row?.campaign_name || row?.ad_name || "").trim(),
    gasto,
    resultados,
    custoPorResultado: resultados > 0 ? gasto / resultados : 0,
    ctr: Math.max(0, parseFloat(row?.ctr || "0") || 0),
    frequencia: Math.max(0, parseFloat(row?.frequency || "0") || 0),
    orcamentoDiario: Math.max(0, parseFloat(row?.daily_budget || "0") || 0) / 100,
  };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    const clientId = process.env.META_ADS_APP_ID || "";
    const clientSecret = process.env.META_ADS_APP_SECRET || "";
    const store = getStore();

    if (action === "auth-url") {
      if (!clientId) return res.status(500).json({ error: "a conexão com a conta de anúncios ainda não foi configurada no servidor: o dono do sistema precisa criar o aplicativo da Meta e configurar META_ADS_APP_ID no Vercel" });
      const redirectUri = String(req.body?.redirectUri || "").trim();
      const state = String(req.body?.state || "").trim();
      if (!redirectUri) return res.status(400).json({ error: "informe a URL de retorno" });
      return res.status(200).json({ ok: true, url: montarUrlAuthMeta(clientId, redirectUri, state) });
    }

    if (action === "callback") {
      const code = String(req.body?.code || "").trim();
      const redirectUri = String(req.body?.redirectUri || "").trim();
      if (!code || !redirectUri) return res.status(400).json({ error: "código de autorização ausente" });
      if (!clientId || !clientSecret) return res.status(500).json({ error: "a conexão com a conta de anúncios ainda não foi configurada no servidor" });
      const r1 = await fetch(TOKEN_URL + "?client_id=" + encodeURIComponent(clientId)
        + "&client_secret=" + encodeURIComponent(clientSecret)
        + "&redirect_uri=" + encodeURIComponent(redirectUri)
        + "&code=" + encodeURIComponent(code));
      const j1: any = await r1.json().catch(() => ({}));
      if (!r1.ok || !j1.access_token) return res.status(400).json({ error: (j1.error && j1.error.message) || "a Meta recusou o código de autorização" });
      const r2 = await fetch(TOKEN_URL + "?grant_type=fb_exchange_token&client_id=" + encodeURIComponent(clientId)
        + "&client_secret=" + encodeURIComponent(clientSecret)
        + "&fb_exchange_token=" + encodeURIComponent(j1.access_token));
      const j2: any = await r2.json().catch(() => ({}));
      const token = String(j2.access_token || j1.access_token);
      const r3 = await fetch(GRAPH + "/me/adaccounts?access_token=" + encodeURIComponent(token) + "&fields=id,name,account_status&limit=10");
      const j3: any = await r3.json().catch(() => ({}));
      const conta = (j3.data || []).find((a: any) => a?.account_status === 1) || (j3.data || [])[0];
      if (!conta) return res.status(400).json({ error: "nenhuma conta de anúncios encontrada nessa conta da Meta" });
      await store.salvarMetaAdsToken({ email: u.email, access_token: token, ad_account_id: String(conta.id), ad_account_name: String(conta.name || "") });
      return res.status(200).json({ ok: true, email: u.email, conta: String(conta.name || "") });
    }

    if (action === "status") {
      const rec = await store.obterMetaAdsToken(u.email);
      return res.status(200).json({ ok: true, conectado: !!(rec && rec.access_token), contaId: rec ? rec.ad_account_id : "", conta: rec ? rec.ad_account_name : "" });
    }

    if (action === "read") {
      const rec = await store.obterMetaAdsToken(u.email);
      if (!rec || !rec.access_token) return res.status(400).json({ error: "conta de anúncios não conectada: conecte a conta ou cole os números do Gerenciador de Anúncios" });
      const r = await fetch(GRAPH + "/" + encodeURIComponent(rec.ad_account_id) + "/insights?access_token=" + encodeURIComponent(rec.access_token)
        + "&fields=campaign_name,ad_name,spend,actions,ctr,frequency,daily_budget&date_preset=last_30d&level=ad&limit=50");
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(400).json({ error: (j.error && j.error.message) || "a Meta recusou a leitura da conta — reconecte a conta de anúncios" });
      const linhas = (j.data || []).map(normalizarLinhaAnuncio).filter((l: any) => l.nome);
      return res.status(200).json({ ok: true, total: linhas.length, linhas });
    }

    if (action === "disconnect") {
      await store.removerMetaAdsToken(u.email);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao falar com a Meta" });
  }
}
