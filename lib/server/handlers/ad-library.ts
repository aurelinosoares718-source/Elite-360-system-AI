/**
 * POST /api/ad-library — busca na Biblioteca de Anúncios (Meta Ad Library API) pela sessão do usuário.
 * Corpo: { action: "search", q, country }.
 * Chave: o servidor usa SÓ UMA chave centralizada (variável de ambiente
 * META_AD_LIBRARY_TOKEN no Vercel), criada uma única vez na configuração do servidor no
 * Meta for Developers (grátis, permissão ads_read). O usuário nunca vê campo
 * de chave e nunca cola nada. Nenhum valor de token é embutido no código.
 * O token viaja apenas até este servidor.
 * O endpoint chama graph.facebook.com/ads_archive e devolve os anúncios normalizados.
 * Sem a chave centralizada, a busca ao vivo não funciona:
 * use o modo manual dentro do sistema.
 * A busca direta em facebook.com/ads/library é bloqueada pelo servidor da Meta (HTTP 403),
 * por isso o caminho é a API oficial, com o token e a permissão ads_read.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";

const CAMPOS = "id,page_id,page_name,ad_creative_bodies,ad_creative_link_titles,ad_creative_link_captions,ad_creative_link_descriptions,ad_snapshot_url,ad_delivery_start_time,ad_delivery_stop_time,ad_reached_countries,publisher_platforms";

/** Só a chave centralizada do servidor: o usuário nunca cola chave. Pura, testável. */
export function resolverTokenBiblioteca(tokenServidor: string | undefined | null): { token: string; origem: "centralizada" | "nenhuma" } {
  const central = String(tokenServidor || "").trim();
  if (central) return { token: central, origem: "centralizada" };
  return { token: "", origem: "nenhuma" };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const q = String(req.body?.q || "").trim();
    const country = String(req.body?.country || "BR").trim().toUpperCase();
    const r0 = resolverTokenBiblioteca(process.env.META_AD_LIBRARY_TOKEN);
    if (!r0.token) return res.status(400).json({ error: "a busca ao vivo está a caminho: enquanto isso, use o modo manual para modelar os anúncios que você encontrar." });
    if (q.length < 2) return res.status(400).json({ error: "informe o nicho ou a palavra-chave" });
    const token = r0.token;
    const url = "https://graph.facebook.com/v21.0/ads_archive?access_token=" + encodeURIComponent(token)
      + "&search_terms=" + encodeURIComponent(q)
      + "&ad_reached_countries=" + encodeURIComponent(country)
      + "&ad_type=ALL&ad_active_status=ACTIVE&limit=50&fields=" + encodeURIComponent(CAMPOS);
    const r = await fetch(url);
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msgMeta = String((j.error && j.error.message) || "");
      const codigoMeta = Number(j.error && j.error.code) || 0;
      // Permissão de leitura de anúncios ainda ligando no aplicativo:
      // estado guiado honesto (não é "zero resultados"). Assim que a
      // permissão entrar, a mesma busca passa a responder.
      if (/permission|does not have permission|ads_archive/i.test(msgMeta) || codigoMeta === 200 || codigoMeta === 10) {
        return res.status(400).json({ error: "A Biblioteca está ligando a permissão de leitura de anúncios no aplicativo da Meta. Enquanto isso, use o modo manual aqui embaixo para modelar os anúncios que você encontrar; a busca ao vivo volta sozinha assim que a permissão entrar.", codigo: "permissao" });
      }
      if (/token|session|expired|invalid/i.test(msgMeta) || codigoMeta === 190) {
        return res.status(400).json({ error: "A conexão com a Biblioteca precisa ser renovada no servidor. Use o modo manual enquanto isso; a busca ao vivo volta assim que a conexão for renovada.", codigo: "token" });
      }
      return res.status(400).json({ error: msgMeta || "a Meta não respondeu à busca agora: tente de novo em instantes.", codigo: "meta" });
    }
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
