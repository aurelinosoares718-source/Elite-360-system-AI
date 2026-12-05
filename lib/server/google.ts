/**
 * Google OAuth compartilhado pelas APIs do servidor (avaliações + agenda).
 * O usuário conecta a conta Google uma única vez (botão "Conectar Google"):
 * entra com a conta que administra o perfil da empresa e autoriza. O servidor
 * guarda SÓ o token de renovação (refresh token), por e-mail de login, na tabela
 * elite_google_tokens (nunca no navegador, nunca no código do cliente). Cada
 * chamada troca o token de renovação por um token de acesso novo, de 1 hora.
 * O token colado manualmente (opção avançada) continua valendo e tem prioridade.
 * Cada chamada usa só o token da sessão: uma empresa nunca lê ou escreve com
 * a conta Google de outra.
 */
import { getStore } from "./store";

const TOKEN_URL = "https://oauth2.googleapis.com/token";

/** De onde vem o token desta chamada. Pura, testável. */
export function origemTokenGoogle(tokenColado: string | undefined | null, temRefresh: boolean): "colado" | "oauth" | "nenhum" {
  if (String(tokenColado || "").trim()) return "colado";
  if (temRefresh) return "oauth";
  return "nenhum";
}

/** Troca o token de renovação do login por um token de acesso novo. Null se não houver conexão. */
export async function obterAccessTokenGoogle(email: string): Promise<string | null> {
  const store = getStore();
  const rec = await store.obterGoogleToken(email);
  if (!rec || !rec.refresh_token) return null;
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || "";
  if (!clientId || !clientSecret) return null;
  try {
    const r = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: rec.refresh_token, grant_type: "refresh_token" }),
    });
    const j: any = await r.json().catch(() => ({}));
    return r.ok && j.access_token ? String(j.access_token) : null;
  } catch {
    return null;
  }
}

/** Resolve o token da chamada: colado (avançado) primeiro, OAuth conectado depois. */
export async function resolverTokenGoogle(email: string, tokenColado?: string | null): Promise<string | null> {
  if (String(tokenColado || "").trim()) return String(tokenColado).trim();
  return obterAccessTokenGoogle(email);
}
