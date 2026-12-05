/**
 * POST /api/google-oauth — conexão da conta Google por OAuth (sem chave para colar).
 * Ações: { action: "auth-url" | "callback" | "status" | "disconnect" }.
 * - auth-url: { redirectUri, state } — devolve a URL de autorização do Google.
 *   O usuário entra com a conta que administra o perfil da empresa e autoriza.
 *   Escopos: business.manage (avaliações) + calendar (agenda), com access_type
 *   offline para receber o token de renovação.
 * - callback: { code, redirectUri } — troca o código pelo token de renovação e
 *   guarda SÓ ele, por e-mail de login, na tabela elite_google_tokens. O token
 *   de acesso (1 hora) nunca é guardado: cada chamada renova na hora.
 * - status: devolve se a conta segue conectada (sem expor token nenhum).
 * - disconnect: apaga o token de renovação do login.
 * O cliente OAuth (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET) é criado
 * uma única vez pelo dono do sistema no Google Cloud (grátis) e configurado como
 * variável de ambiente no Vercel, com a URL do sistema como URI de redirecionamento
 * autorizado. O segredo nunca vai para o código do cliente. O dono da conta é
 * sempre o da sessão: nunca aceite e-mail enviado no corpo.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { getStore } from "../lib/server/store";
import { cors, type Req, type Res } from "../lib/server/http";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ESCOPOS = "https://www.googleapis.com/auth/business.manage https://www.googleapis.com/auth/calendar";

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || "";
    const store = getStore();

    if (action === "auth-url") {
      if (!clientId) return res.status(500).json({ error: "o cliente OAuth do Google ainda não foi configurado no servidor — o dono do sistema precisa criar o cliente no Google Cloud e configurar GOOGLE_OAUTH_CLIENT_ID no Vercel" });
      const redirectUri = String(req.body?.redirectUri || "").trim();
      const state = String(req.body?.state || "").trim();
      if (!redirectUri) return res.status(400).json({ error: "informe a URL de retorno" });
      const url = AUTH_URL + "?client_id=" + encodeURIComponent(clientId)
        + "&redirect_uri=" + encodeURIComponent(redirectUri)
        + "&response_type=code&scope=" + encodeURIComponent(ESCOPOS)
        + "&access_type=offline&prompt=consent&include_granted_scopes=true"
        + (state ? "&state=" + encodeURIComponent(state) : "");
      return res.status(200).json({ ok: true, url });
    }

    if (action === "callback") {
      const code = String(req.body?.code || "").trim();
      const redirectUri = String(req.body?.redirectUri || "").trim();
      if (!code || !redirectUri) return res.status(400).json({ error: "código de autorização ausente" });
      if (!clientId || !clientSecret) return res.status(500).json({ error: "o cliente OAuth do Google ainda não foi configurado no servidor" });
      const r = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
      });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(400).json({ error: (j.error_description || j.error) || "o Google recusou o código de autorização" });
      if (!j.refresh_token) return res.status(400).json({ error: "o Google não devolveu um token de renovação — isso acontece quando a conta já tinha autorizado antes. Revogue o acesso do sistema em Conta Google, Segurança, Acesso de terceiros, e conecte de novo." });
      await store.salvarGoogleToken({ email: u.email, refresh_token: String(j.refresh_token), escopos: String(j.scope || ESCOPOS) });
      return res.status(200).json({ ok: true, email: u.email });
    }

    if (action === "status") {
      const rec = await store.obterGoogleToken(u.email);
      return res.status(200).json({ ok: true, conectado: !!(rec && rec.refresh_token), email: u.email });
    }

    if (action === "disconnect") {
      await store.removerGoogleToken(u.email);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao falar com o Google" });
  }
}
