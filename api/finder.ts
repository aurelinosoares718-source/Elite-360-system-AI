/**
 * POST /api/finder — verifica a fonte de um sinal da Busca por dor (skill
 * First Customer Finder). Corpo: { action: "verify", url }.
 * A busca em si roda no navegador do usuário (links de pesquisa prontos, sem
 * login): este endpoint só verifica se o link do post original existe e está
 * no ar, e devolve o título da página. Só pesquisa: nunca manda mensagem,
 * comenta ou segue ninguém. Só aceita URL pública (http/https, sem login,
 * sem paywall, sem credencial na URL, sem endereço local ou privado). Nunca
 * guarda e-mail, telefone ou dado sensível: só o link e o título.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { cors, type Req, type Res } from "../lib/server/http";

/** Só URL pública: sem credencial, sem localhost, sem rede privada. Pura, testável. */
export function hostPermitido(url: string): boolean {
  let u: URL;
  try { u = new URL(String(url || "").trim()); } catch { return false; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local")) return false;
  if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|0\.0\.0\.0)/.test(host)) return false;
  if (host === "[::1]") return false;
  return true;
}

/** Título da página a partir do HTML (primeiro <title>). Pura, testável. */
export function tituloDaPagina(html: string): string {
  const m = String(html || "").match(/<title[^>]*>([^<]{1,200})<\/title>/i);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action !== "verify") return res.status(400).json({ error: "ação inválida" });
    const url = String(req.body?.url || "").trim();
    if (!hostPermitido(url)) return res.status(400).json({ error: "informe um link público (http ou https) do post original" });
    const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Elite360SystemAI/1.0" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(400).json({ error: "a fonte não respondeu (código " + r.status + "): confira o link" });
    const html = await r.text();
    const titulo = tituloDaPagina(html);
    return res.status(200).json({ ok: true, url, titulo, status: r.status });
  } catch {
    return res.status(500).json({ error: "falha ao verificar a fonte" });
  }
}
