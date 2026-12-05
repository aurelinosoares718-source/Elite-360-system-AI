/**
 * POST /api/ad-library — busca na Biblioteca de Anúncios (Meta Ad Library API) pela sessão do usuário.
 * Corpo: { action: "search", token, q, country } — o token é o da conta Meta do próprio usuário
 * (chave da API da Biblioteca, guardada só no navegador dele) e viaja apenas até este servidor.
 * O endpoint chama graph.facebook.com/ads_archive e devolve os anúncios normalizados.
 * Sem token, a busca ao vivo não funciona: use o modo manual dentro do sistema.
 * A busca direta em facebook.com/ads/library é bloqueada pelo servidor da Meta (HTTP 403),
 * por isso o caminho é a API oficial, com o token e a permissão ads_read.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { cors, type Req, type Res } from "../lib/server/http";

const CAMPOS = "id,page_id,page_name,ad_creative_bodies,ad_creative_link_titles,ad_creative_link_captions,ad_creative_link_descriptions,ad_snapshot_url,ad_delivery_start_time,ad_delivery_stop_time,ad_reached_countries,publisher_platforms";

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const token = String(req.body?.token || "").trim();
    const q = String(req.body?.q || "").trim();
    const country = String(req.body?.country || "BR").trim().toUpperCase();
    if (!token) return res.status(400).json({ error: "token da Meta não informado" });
    if (q.length < 2) return res.status(400).json({ error: "informe o nicho ou a palavra-chave" });
    const url = "https://graph.facebook.com/v21.0/ads_archive?access_token=" + encodeURIComponent(token)
      + "&search_terms=" + encodeURIComponent(q)
      + "&ad_reached_countries=" + encodeURIComponent(country)
      + "&ad_type=ALL&ad_active_status=ACTIVE&limit=50&fields=" + encodeURIComponent(CAMPOS);
    const r = await fetch(url);
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(400).json({ error: (j.error && j.error.message) || "a Meta recusou a busca — confira o token e a permissão ads_read" });
    const ads = (j.data || []).map((a: any) => ({
      id: a.id, pagina: a.page_name || "", pagina_id: a.page_id || "",
      texto: ((a.ad_creative_bodies || [])[0]) || "",
      titulo: ((a.ad_creative_link_titles || [])[0]) || "",
      link: ((a.ad_creative_link_captions || [])[0]) || "",
      imagem: a.ad_snapshot_url || "",
      inicio: a.ad_delivery_start_time || null, fim: a.ad_delivery_stop_time || null,
      paises: a.ad_reached_countries || [], plataformas: a.publisher_platforms || [],
    }));
    return res.status(200).json({ ok: true, total: ads.length, ads });
  } catch {
    return res.status(500).json({ error: "falha ao buscar na Biblioteca" });
  }
}
