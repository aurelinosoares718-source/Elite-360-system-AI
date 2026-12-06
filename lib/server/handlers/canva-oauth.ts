/**
 * POST /api/canva-oauth — conexão do Canva por OAuth + criar design.
 * Ações: { action: "status" | "auth-url" | "callback" | "disconnect" | "create-design" | "export" }.
 * - auth-url: { redirectUri, state, codeChallenge } — devolve a URL de
 *   autorização do Canva. O usuário entra com a própria conta Canva
 *   (grátis) e autoriza. Escopos: ler e escrever design e asset.
 *   PKCE: o desafio (S256) é gerado no navegador; o verificador fica no
 *   navegador até o callback.
 * - callback: { code, redirectUri, codeVerifier } — troca o código pelos
 *   tokens e guarda SÓ eles, por e-mail de login, na tabela
 *   elite_canva_tokens. Os tokens nunca aparecem na resposta.
 * - status: devolve se o Canva segue conectado (sem expor token nenhum).
 * - create-design: { titulo, formato } — cria um design em branco no
 *   tamanho do feed (1080x1080) ou dos stories (1080x1920) e devolve a URL
 *   para abrir e finalizar no Canva. A API do Canva não recebe o texto da
 *   arte: o texto pronto fica no sistema para copiar. O design volta como
 *   editável, não como imagem chapada.
 * - export: { designId } — exporta o design em PNG e devolve a URL.
 * O aplicativo do Canva (CANVA_CLIENT_ID / CANVA_CLIENT_SECRET) é criado
 * uma única vez na configuração do servidor no Canva Developer Portal (grátis) e
 * configurado como variável de ambiente no Vercel, com a URL do sistema
 * como URI de redirecionamento autorizado. O segredo nunca vai para o
 * código do cliente. O dono da conta é sempre o da sessão: nunca aceite
 * e-mail enviado no corpo.
 */
import { usuarioDaSessao } from "../auth";
import { getStore } from "../store";
import { cors, type Req, type Res } from "../http";

const AUTH_URL = "https://www.canva.com/api/oauth/authorize";
const TOKEN_URL = "https://api.canva.com/rest/v1/oauth/token";
const API = "https://api.canva.com/rest/v1";
const ESCOPOS = "design:content:read design:content:write asset:read asset:write";

/** URL de autorização do Canva (PKCE S256). Pura, testável. */
export function montarUrlAuthCanva(clientId: string, redirectUri: string, state: string, codeChallenge: string): string {
  return AUTH_URL + "?code_challenge=" + encodeURIComponent(codeChallenge)
    + "&code_challenge_method=S256&scope=" + encodeURIComponent(ESCOPOS)
    + "&client_id=" + encodeURIComponent(clientId)
    + "&redirect_uri=" + encodeURIComponent(redirectUri)
    + "&response_type=code"
    + (state ? "&state=" + encodeURIComponent(state) : "");
}

/** Pura, testável: tipo do design por formato do post. */
export function tipoDesignCanva(formato: string): { type: string; width: number; height: number } {
  return String(formato || "").trim().toLowerCase() === "stories"
    ? { type: "custom", width: 1080, height: 1920 }
    : { type: "custom", width: 1080, height: 1080 };
}

/** Pura, testável: tira os tokens da resposta do Canva. */
export function extrairTokenCanva(j: any): { access_token: string; refresh_token: string; expires_in: number } {
  return {
    access_token: String(j?.access_token || ""),
    refresh_token: String(j?.refresh_token || ""),
    expires_in: Math.max(0, parseInt(j?.expires_in, 10) || 0),
  };
}

async function trocarCodigo(clientId: string, clientSecret: string, code: string, redirectUri: string, codeVerifier: string): Promise<any> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  });
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() });
  return r.json().catch(() => ({}));
}

async function renovarToken(clientId: string, clientSecret: string, refreshToken: string): Promise<any> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
  });
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() });
  return r.json().catch(() => ({}));
}

async function chamarCanva(path: string, token: string, init: { method?: string; body?: unknown } = {}): Promise<{ ok: boolean; j: any }> {
  const r = await fetch(API + path, {
    method: init.method || "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const j: any = await r.json().catch(() => ({}));
  return { ok: r.ok, j };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    const clientId = process.env.CANVA_CLIENT_ID || "";
    const clientSecret = process.env.CANVA_CLIENT_SECRET || "";
    const store = getStore();

    if (action === "auth-url") {
      if (!clientId) return res.status(500).json({ error: "a conexão com o Canva está a caminho: enquanto isso, baixe a arte em PNG no Planejador e edite onde preferir." });
      const redirectUri = String(req.body?.redirectUri || "").trim();
      const state = String(req.body?.state || "").trim();
      const codeChallenge = String(req.body?.codeChallenge || "").trim();
      if (!redirectUri || !codeChallenge) return res.status(400).json({ error: "informe a URL de retorno e o desafio de segurança" });
      return res.status(200).json({ ok: true, url: montarUrlAuthCanva(clientId, redirectUri, state, codeChallenge) });
    }

    if (action === "callback") {
      const code = String(req.body?.code || "").trim();
      const redirectUri = String(req.body?.redirectUri || "").trim();
      const codeVerifier = String(req.body?.codeVerifier || "").trim();
      if (!code || !redirectUri || !codeVerifier) return res.status(400).json({ error: "código de autorização ausente" });
      if (!clientId || !clientSecret) return res.status(500).json({ error: "a conexão com o Canva está a caminho: enquanto isso, baixe a arte em PNG no Planejador e edite onde preferir." });
      const j1 = await trocarCodigo(clientId, clientSecret, code, redirectUri, codeVerifier);
      const t1 = extrairTokenCanva(j1);
      if (!t1.access_token) return res.status(400).json({ error: (j1?.error_description || j1?.error) || "o Canva recusou o código de autorização" });
      await store.salvarCanvaToken({ email: u.email, access_token: t1.access_token, refresh_token: t1.refresh_token, expires_at: t1.expires_in ? new Date(Date.now() + t1.expires_in * 1000).toISOString() : null });
      return res.status(200).json({ ok: true, email: u.email, conectado: true });
    }

    if (action === "status") {
      const rec = await store.obterCanvaToken(u.email);
      return res.status(200).json({ ok: true, conectado: !!(rec && rec.access_token) });
    }

    if (action === "disconnect") {
      await store.removerCanvaToken(u.email);
      return res.status(200).json({ ok: true });
    }

    if (action === "create-design" || action === "export") {
      const rec = await store.obterCanvaToken(u.email);
      if (!rec || !rec.access_token) return res.status(400).json({ error: "Canva não conectado: conecte a sua conta Canva para criar o design" });
      if (!clientId || !clientSecret) return res.status(500).json({ error: "a conexão com o Canva está a caminho: enquanto isso, baixe a arte em PNG no Planejador e edite onde preferir." });
      const tentar = async (token: string) => {
        if (action === "create-design") {
          const titulo = String(req.body?.titulo || "Arte Elite 360").trim().slice(0, 120) || "Arte Elite 360";
          const formato = String(req.body?.formato || "feed").trim().toLowerCase() === "stories" ? "stories" : "feed";
          return chamarCanva("/designs", token, { method: "POST", body: { design_type: tipoDesignCanva(formato), title: titulo } });
        }
        const designId = String(req.body?.designId || "").trim();
        if (!designId) return { ok: false, j: { error: "informe o design" } };
        return chamarCanva("/exports", token, { method: "POST", body: { design_id: designId, format: { type: "png" } } });
      };
      let r = await tentar(rec.access_token);
      if (!r.ok && rec.refresh_token) {
        const j2 = await renovarToken(clientId, clientSecret, rec.refresh_token);
        const t2 = extrairTokenCanva(j2);
        if (t2.access_token) {
          await store.salvarCanvaToken({ email: u.email, access_token: t2.access_token, refresh_token: t2.refresh_token || rec.refresh_token, expires_at: t2.expires_in ? new Date(Date.now() + t2.expires_in * 1000).toISOString() : null });
          r = await tentar(t2.access_token);
        }
      }
      if (!r.ok) {
        const msg = String(r.j?.error?.message || r.j?.error || "");
        if (/unauthorized|invalid_token|expired/i.test(msg)) return res.status(400).json({ error: "a conexão com o Canva expirou: conecte de novo" });
        return res.status(400).json({ error: msg || "o Canva recusou a ação — reconecte a conta" });
      }
      if (action === "create-design") {
        const d = r.j?.design || {};
        return res.status(200).json({ ok: true, designId: String(d.id || ""), url: String(d.url || "") });
      }
      const job = r.j?.job || {};
      const jobId = String(job.id || "");
      if (!jobId) return res.status(400).json({ error: "o Canva não devolveu a exportação" });
      const inicio = Date.now();
      while (Date.now() - inicio < 30000) {
        const rp = await chamarCanva("/exports/" + encodeURIComponent(jobId), rec.access_token);
        const urls = rp.j?.job?.urls || [];
        if (rp.ok && urls.length) return res.status(200).json({ ok: true, url: String(urls[0] || "") });
        if (rp.j?.job?.status === "failed") return res.status(400).json({ error: "a exportação falhou no Canva" });
        await new Promise((res2) => setTimeout(res2, 3000));
      }
      return res.status(400).json({ error: "a exportação não ficou pronta a tempo. Tente de novo." });
    }

    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao falar com o Canva" });
  }
}
