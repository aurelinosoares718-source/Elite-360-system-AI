/**
 * POST /api/outliers — vídeos que viralizaram no YouTube (skill Outliers).
 * Corpo: { action: "search", terms, limit }.
 * A busca cobre só vídeos em inglês no YouTube dos Estados Unidos (limite
 * fixo da skill original): serve para achar o que viralizou lá fora antes de
 * chegar aqui, com os títulos em português no sistema. A nota de cada vídeo é
 * views divididas pela mediana do canal (últimos 30 vídeos): só vale como
 * outlier com nota 2x ou mais e pelo menos 10 mil views (regra no front).
 * Chave: o servidor usa SÓ UMA chave centralizada (variável de ambiente
 * YOUTUBE_API_KEY no Vercel), criada uma única vez na configuração do servidor no
 * Google Cloud (grátis, cota de 10 mil unidades por dia, cerca de 30 buscas
 * por dia). A chave nunca vai para o código do cliente e nunca aparece na
 * resposta. Sem a chave, a busca ao vivo não funciona e o front mostra a
 * mensagem honesta. Sem raspagem: só a API oficial do YouTube.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";

const YT_SEARCH = "https://www.googleapis.com/youtube/v3/search";
const YT_VIDEOS = "https://www.googleapis.com/youtube/v3/videos";
const YT_CHANNELS = "https://www.googleapis.com/youtube/v3/channels";

/** Só a chave centralizada do servidor: o usuário nunca cola chave. Pura, testável. */
export function resolverChaveYouTube(chaveServidor: string | undefined | null): { chave: string; origem: "centralizada" | "nenhuma" } {
  const central = String(chaveServidor || "").trim();
  if (central) return { chave: central, origem: "centralizada" };
  return { chave: "", origem: "nenhuma" };
}

/** Normaliza um item da API do YouTube para o formato do sistema. Pura, testável. */
export function normalizarVideoOutliers(item: any, mediana: number): {
  titulo: string; canal: string; views: number; mediana: number; dias: number; url: string;
} {
  const sn = item?.snippet || {};
  const st = item?.statistics || {};
  const publicado = String(sn.publishedAt || "");
  const dias = publicado ? Math.max(0, Math.round((Date.now() - Date.parse(publicado)) / 86400000)) : 0;
  return {
    titulo: String(sn.title || "").trim(),
    canal: String(sn.channelTitle || "").trim(),
    views: Math.max(0, parseInt(st.viewCount || "0", 10) || 0),
    mediana: Math.max(1, mediana | 0),
    dias,
    url: "https://www.youtube.com/watch?v=" + String(item?.id || "").trim(),
  };
}

/** Pura, testável: palavras do nicho que um vídeo precisa citar para valer como sinal. */
export function palavrasDoNicho(termos: string): string[] {
  const genericas = new Set(["para", "com", "sem", "dos", "das", "que", "video", "videos", "brasil"]);
  const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return [...new Set(norm(String(termos || "")).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !genericas.has(w)))];
}

/**
 * Pura, testável: o vídeo fala do nicho? Título ou descrição precisa
 * citar ao menos uma palavra do nicho. Busca genérica ("estética")
 * devolve kpop e bebês: sem essa conferência, sinal real vira ruído.
 */
export function videoDoNicho(titulo: string, descricao: string, termos: string): boolean {
  const palavras = palavrasDoNicho(termos);
  if (!palavras.length) return false;
  const norm = (x: string) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const texto = norm(titulo) + " " + norm(descricao);
  return palavras.some((w) => texto.includes(w));
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action === "mercado") {
      // Leitura de mercado do dia: vídeos recentes do nicho no Brasil,
      // ordenados por views, com a fonte rotulada no sistema.
      const termosMercado = String(req.body?.terms || "").trim();
      const limiteMercado = Math.max(1, Math.min(10, parseInt(req.body?.limit, 10) || 5));
      if (termosMercado.length < 2) return res.status(400).json({ error: "informe o assunto para buscar" });
      const rChave = resolverChaveYouTube(process.env.YOUTUBE_API_KEY);
      if (!rChave.chave) return res.status(400).json({ error: "a busca de vídeos está a caminho" });
      const data30m = new Date(Date.now() - 30 * 86400000).toISOString();
      const r1m = await fetch(YT_SEARCH + "?key=" + encodeURIComponent(rChave.chave)
        + "&part=snippet&type=video&order=viewCount&maxResults=10"
        + "&publishedAfter=" + encodeURIComponent(data30m)
        + "&regionCode=BR&relevanceLanguage=pt&q=" + encodeURIComponent(termosMercado));
      const j1m: any = await r1m.json().catch(() => ({}));
      if (!r1m.ok) return res.status(400).json({ error: "o YouTube não respondeu à busca agora: tente de novo em instantes." });
      const itensM = (j1m.items || []).filter((v: any) => v?.id?.videoId);
      if (!itensM.length) return res.status(200).json({ ok: true, total: 0, videos: [] });
      const idsM = itensM.map((v: any) => v.id.videoId).join(",");
      const r2m = await fetch(YT_VIDEOS + "?key=" + encodeURIComponent(rChave.chave) + "&part=snippet,statistics&id=" + encodeURIComponent(idsM));
      const j2m: any = await r2m.json().catch(() => ({}));
      // Só sinal do nicho: vídeo fora do assunto não entra na leitura.
      // Se nenhum passar, total 0 e o sistema mostra o fallback honesto.
      const videosM = (j2m.items || []).filter((v: any) => v?.id && videoDoNicho(String(v.snippet?.title || ""), String(v.snippet?.description || ""), termosMercado)).map((v: any) => normalizarVideoOutliers(v, 1)).sort((a: any, b: any) => b.views - a.views).slice(0, limiteMercado);
      return res.status(200).json({ ok: true, total: videosM.length, videos: videosM });
    }
    if (action !== "search") return res.status(400).json({ error: "ação inválida" });
    const terms = String(req.body?.terms || "").trim();
    const limit = Math.max(1, Math.min(10, parseInt(req.body?.limit, 10) || 10));
    if (terms.length < 2) return res.status(400).json({ error: "informe o assunto para buscar" });
    const r0 = resolverChaveYouTube(process.env.YOUTUBE_API_KEY);
    if (!r0.chave) return res.status(400).json({ error: "a busca de vídeos está a caminho: enquanto isso, cole o título e o link do vídeo e o sistema adapta os títulos ao seu nicho." });
    const key = r0.chave;
    // Passo 1: busca os vídeos recentes do assunto, em inglês, nos EUA.
    const data30 = new Date(Date.now() - 30 * 86400000).toISOString();
    const r1 = await fetch(YT_SEARCH + "?key=" + encodeURIComponent(key)
      + "&part=snippet&type=video&order=viewCount&maxResults=" + limit
      + "&publishedAfter=" + encodeURIComponent(data30)
      + "&regionCode=US&relevanceLanguage=en&q=" + encodeURIComponent(terms));
    const j1: any = await r1.json().catch(() => ({}));
    if (!r1.ok) return res.status(400).json({ error: (j1.error && j1.error.message) || "o YouTube não respondeu à busca agora: tente de novo em instantes." });
    const itens = (j1.items || []).filter((v: any) => v?.id?.videoId);
    if (!itens.length) return res.status(200).json({ ok: true, total: 0, videos: [] });
    const ids = itens.map((v: any) => v.id.videoId).join(",");
    // Passo 2: views de cada vídeo.
    const r2 = await fetch(YT_VIDEOS + "?key=" + encodeURIComponent(key) + "&part=snippet,statistics&id=" + encodeURIComponent(ids));
    const j2: any = await r2.json().catch(() => ({}));
    const videosBrutos = (j2.items || []).filter((v: any) => v?.id);
    if (!videosBrutos.length) return res.status(200).json({ ok: true, total: 0, videos: [] });
    // Passo 3: mediana dos últimos 30 vídeos de cada canal (1 chamada por canal).
    const canais: string[] = [...new Set<string>(videosBrutos.map((v: any) => String(v.snippet?.channelId || "")))].filter(Boolean);
    const medianas: Record<string, number> = {};
    for (const canal of canais) {
      try {
        const rc = await fetch(YT_CHANNELS + "?key=" + encodeURIComponent(key) + "&part=contentDetails&id=" + encodeURIComponent(canal));
        const jc: any = await rc.json().catch(() => ({}));
        const uploads = jc?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads || "";
        if (!uploads) continue;
        const rp = await fetch("https://www.googleapis.com/youtube/v3/playlistItems?key=" + encodeURIComponent(key) + "&part=contentDetails&playlistId=" + encodeURIComponent(uploads) + "&maxResults=30");
        const jp: any = await rp.json().catch(() => ({}));
        const vids = (jp.items || []).map((p: any) => p?.contentDetails?.videoId).filter(Boolean);
        if (!vids.length) continue;
        const rv = await fetch(YT_VIDEOS + "?key=" + encodeURIComponent(key) + "&part=statistics&id=" + encodeURIComponent(vids.join(",")));
        const jv: any = await rv.json().catch(() => ({}));
        const views = (jv.items || []).map((v: any) => parseInt(v?.statistics?.viewCount || "0", 10) || 0).sort((a: number, b: number) => a - b);
        if (views.length) medianas[canal] = views[Math.floor(views.length / 2)];
      } catch { /* sem mediana, o vídeo fica fora: nunca inventar número */ }
    }
    const videos = videosBrutos
      .map((v: any) => normalizarVideoOutliers(v, medianas[String(v.snippet?.channelId || "")] || 0))
      .filter((v: any) => v.mediana > 1 && v.titulo);
    return res.status(200).json({ ok: true, total: videos.length, videos });
  } catch {
    return res.status(500).json({ error: "falha ao buscar os vídeos" });
  }
}
