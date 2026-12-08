import { createHmac, timingSafeEqual } from "node:crypto";
import { header, type Req } from "./http";

export interface Usuario { id: string; email: string; criadoEm?: string | null }

/**
 * Valida a sessão (JWT do Supabase Auth) e devolve o dono da conta.
 * O dono SEMPRE vem do token. Nunca aceite owner/e-mail enviado no corpo ou na URL.
 */
// Sessão local do aparelho (3700): a conta local nem sempre tem sessão
// da nuvem (login anônimo desligado no projeto ou cadastro aguardando
// confirmação de e-mail), e sem token a inteligência nunca era chamada
// (prova ao vivo de 2026-12-07). O servidor emite um token HMAC curto
// ligado ao e-mail da conta local e ao aparelho; ele vale como
// identidade para cota e medição, com os mesmos limites do plano
// sem_registro. O dono continua vindo do token, nunca do corpo.
const PREFIXO_TOKEN_LOCAL = "elite-local.";
const VALIDADE_TOKEN_LOCAL_MS = 12 * 60 * 60 * 1000;
function segredoSessaoLocal(): string {
  const s = String(process.env.SESSAO_LOCAL_SECRET || process.env.WEBHOOK_SECRET || "").trim();
  return s.length >= 16 ? s : "";
}
function b64url(texto: string): string { return Buffer.from(texto, "utf8").toString("base64url"); }
function assinarLocal(payload: string, segredo: string): string { return createHmac("sha256", segredo).update("sessao-local:" + payload).digest("base64url"); }
/** Pura, testável: emite o token local (null sem segredo do servidor). */
export function emitirTokenLocal(email: string, dispositivo: string, agora: number, segredo: string): { token: string; expiraEm: number } | null {
  const em = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || !segredo) return null;
  const expiraEm = agora + VALIDADE_TOKEN_LOCAL_MS;
  const payload = b64url(JSON.stringify({ e: em, d: String(dispositivo || "").slice(0, 64), exp: expiraEm }));
  return { token: PREFIXO_TOKEN_LOCAL + payload + "." + assinarLocal(payload, segredo), expiraEm };
}
/** Pura, testável: verifica assinatura e validade do token local. */
export function verificarTokenLocal(token: string, agora: number, segredo: string): { email: string; dispositivo: string } | null {
  const t = String(token || "");
  if (!segredo || !t.startsWith(PREFIXO_TOKEN_LOCAL)) return null;
  const resto = t.slice(PREFIXO_TOKEN_LOCAL.length);
  const ponto = resto.lastIndexOf(".");
  if (ponto < 1) return null;
  const payload = resto.slice(0, ponto), assinatura = resto.slice(ponto + 1);
  const esperada = assinarLocal(payload, segredo);
  const a = Buffer.from(assinatura), b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const j = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!j || typeof j.e !== "string" || Number(j.exp) <= agora) return null;
    return { email: String(j.e).toLowerCase(), dispositivo: String(j.d || "") };
  } catch { return null; }
}
/** Emite com o segredo do servidor (uso do handler de sessão local). */
export function emitirTokenLocalServidor(email: string, dispositivo: string): { token: string; expiraEm: number } | null {
  return emitirTokenLocal(email, dispositivo, Date.now(), segredoSessaoLocal());
}
export function segredoSessaoLocalPresente(): boolean { return !!segredoSessaoLocal(); }
/**
 * Identidade pela sessão local assinada (5300): aceita o token local
 * no cabeçalho "x-elite-sessao-local" ou no corpo ("sessaoLocal"),
 * além do Bearer. Serve aos endpoints que precisam do e-mail real da
 * conta (ex.: token dos cartões de integração) mesmo quando a sessão
 * da nuvem é anônima ou inexistente. O dono continua vindo do token
 * assinado, nunca de e-mail solto no corpo.
 */
export function usuarioDaSessaoLocal(req: Req): Usuario | null {
  const segredo = segredoSessaoLocal();
  if (!segredo) return null;
  const candidatos = [header(req, "x-elite-sessao-local"), String((req.body as any)?.sessaoLocal || "")];
  for (const c of candidatos) {
    const local = verificarTokenLocal(String(c || ""), Date.now(), segredo);
    if (local) {
      const id = "local:" + createHmac("sha256", segredo).update(local.email + "|" + local.dispositivo).digest("hex").slice(0, 24);
      return { id, email: local.email };
    }
  }
  return null;
}

export async function usuarioDaSessao(req: Req): Promise<Usuario | null> {
  const m = /^Bearer\s+(.+)$/i.exec(header(req, "authorization"));
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, ""), key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || "";
  if (!m) return devUsuario(req);
  if (m[1].startsWith(PREFIXO_TOKEN_LOCAL)) {
    const local = verificarTokenLocal(m[1], Date.now(), segredoSessaoLocal());
    if (!local) return null;
    const id = "local:" + createHmac("sha256", segredoSessaoLocal()).update(local.email + "|" + local.dispositivo).digest("hex").slice(0, 24);
    return { id, email: local.email };
  }
  if (!url || !key) return null;
  try {
    const r = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + m[1] } });
    if (!r.ok) return null;
    const j: any = await r.json();
    // Sessão anônima da nuvem (conta local do aparelho): identidade real
    // para cota e medição, sem e-mail. O dono continua vindo do token.
    if (j && j.id && j.is_anonymous) return { id: String(j.id), email: "anon:" + String(j.id) };
    return j && j.id && j.email ? { id: String(j.id), email: String(j.email).toLowerCase(), criadoEm: j.created_at ? String(j.created_at) : null } : null;
  } catch { return null; }
}

/** Apenas desenvolvimento local, sem Supabase: DEV_AUTH_OWNER + DEV_AUTH_EMAIL. Nunca vale em produção. */
function devUsuario(_req: Req): Usuario | null {
  if (process.env.NODE_ENV === "production" || process.env.SUPABASE_URL) return null;
  const id = process.env.DEV_AUTH_OWNER, email = process.env.DEV_AUTH_EMAIL;
  return id && email ? { id, email: email.toLowerCase() } : null;
}

const segredo = (): string => { const s = process.env.WEBHOOK_SECRET || ""; if (s.length < 16) throw new Error("WEBHOOK_SECRET ausente ou curto (mínimo 16 caracteres)"); return s; };
export const tokenWebhook = (owner: string): string => createHmac("sha256", segredo()).update("wh:" + owner).digest("hex").slice(0, 32);
export function tokenValido(owner: string, token: string): boolean {
  try { const a = Buffer.from(tokenWebhook(owner)), b = Buffer.from(String(token || "")); return a.length === b.length && timingSafeEqual(a, b); } catch { return false; }
}
// URL de um segmento só: em produção o roteador responde em /api/<canal>;
// caminhos com dois segmentos (/api/webhooks/<canal>) retornam 404 na borda.
export const urlWebhook = (base: string, canal: "whatsapp" | "instagram", owner: string): string => `${base}/api/${canal}?u=${encodeURIComponent(owner)}&t=${tokenWebhook(owner)}`;
export const donoValido = (s: string): boolean => /^[A-Za-z0-9_-]{8,64}$/.test(s);

/** Assinatura HMAC SHA-256 da Meta (X-Hub-Signature-256). */
export function assinaturaMetaValida(corpo: string, assinatura: string): boolean {
  const s = process.env.META_APP_SECRET || "";
  if (!s || !assinatura.startsWith("sha256=")) return false;
  const a = Buffer.from(createHmac("sha256", s).update(corpo).digest("hex")), b = Buffer.from(assinatura.slice(7));
  return a.length === b.length && timingSafeEqual(a, b);
}
