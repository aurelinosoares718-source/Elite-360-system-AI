/**
 * POST /api/stock — fotos e vídeos gratuitos para o gerador de arte.
 * Corpo: { action: "search", q, tipo, fonte } ou { action: "audio", q }.
 * Busca fotos (e vídeos) de banco de imagem gratuito para usar como fundo
 * da arte no Planejador: Unsplash e Pixabay com as chaves centralizadas do
 * servidor, e Openverse sem chave (reserva que sempre funciona). A foto
 * escolhida vira o fundo da arte no editor, que já coloca o rodapé com o
 * nome da empresa do cliente. Licença comercial liberada nas três fontes;
 * cada resultado traz o autor e a licença. Sem raspagem: só as APIs
 * oficiais. Sem Pexels (a emissão de chaves novas está pausada).
 * A ação "audio" busca efeitos sonoros na Openverse (também sem chave) para
 * os vídeos e posts: o som volta com link, autor, licença e duração, para
 * ouvir antes de usar.
 * Chaves: UNSPLASH_ACCESS_KEY e PIXABAY_API_KEY no Vercel, criadas uma
 * única vez na configuração do servidor (grátis). Sem as chaves, a busca usa só a
 * Openverse e avisa. Nenhuma chave aparece na resposta.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";

const POR_PAGINA = 8;

/** Pura, testável: quais chaves de stock o servidor tem. */
export function resolverChavesStock(env: Record<string, string | undefined>): { unsplash: string; pixabay: string } {
  return {
    unsplash: String(env.UNSPLASH_ACCESS_KEY || "").trim(),
    pixabay: String(env.PIXABAY_API_KEY || "").trim(),
  };
}

/** Normaliza uma foto do Unsplash para o formato do sistema. Pura, testável. */
export function normalizarFotoUnsplash(item: any): { fonte: string; url: string; thumb: string; autor: string; licenca: string; pagina: string } {
  return {
    fonte: "Unsplash",
    url: String(item?.urls?.regular || item?.urls?.full || ""),
    thumb: String(item?.urls?.small || item?.urls?.thumb || ""),
    autor: String(item?.user?.name || ""),
    licenca: "Uso comercial liberado",
    pagina: String(item?.links?.html || ""),
  };
}

/** Normaliza uma foto do Pixabay para o formato do sistema. Pura, testável. */
export function normalizarFotoPixabay(item: any): { fonte: string; url: string; thumb: string; autor: string; licenca: string; pagina: string } {
  return {
    fonte: "Pixabay",
    url: String(item?.largeImageURL || item?.webformatURL || ""),
    thumb: String(item?.previewURL || item?.webformatURL || ""),
    autor: String(item?.user || ""),
    licenca: "Uso comercial liberado",
    pagina: String(item?.pageURL || ""),
  };
}

/** Normaliza um vídeo do Pixabay para o formato do sistema. Pura, testável. */
export function normalizarVideoPixabay(item: any): { fonte: string; url: string; thumb: string; autor: string; licenca: string; pagina: string } {
  const videos = item?.videos || {};
  const medio = videos.medium || videos.large || videos.small || videos.tiny || {};
  return {
    fonte: "Pixabay",
    url: String(medio.url || ""),
    thumb: String(item?.userImageURL || ""),
    autor: String(item?.user || ""),
    licenca: "Uso comercial liberado",
    pagina: String(item?.pageURL || ""),
  };
}

/** Normaliza um item da Openverse para o formato do sistema. Pura, testável. */
export function normalizarFotoOpenverse(item: any): { fonte: string; url: string; thumb: string; autor: string; licenca: string; pagina: string } {
  return {
    fonte: "Openverse",
    url: String(item?.url || ""),
    thumb: String(item?.thumbnail || item?.url || ""),
    autor: String(item?.creator || ""),
    licenca: String(item?.license || "Licença aberta (confira na página)"),
    pagina: String(item?.foreign_landing_url || ""),
  };
}

/** Normaliza um som da Openverse para o formato do sistema. Pura, testável. */
export function normalizarAudioOpenverse(item: any): { fonte: string; url: string; titulo: string; autor: string; licenca: string; pagina: string; duracaoSeg: number } {
  const ms = Number(item?.duration || 0) || 0;
  return {
    fonte: "Openverse",
    url: String(item?.url || ""),
    titulo: String(item?.title || "Som sem título"),
    autor: String(item?.creator || ""),
    licenca: String(item?.license || "Licença aberta (confira na página)"),
    pagina: String(item?.foreign_landing_url || ""),
    duracaoSeg: Math.max(0, Math.round(ms / 1000)),
  };
}

/** Pura, testável: duração em segundos como texto (ex.: 0:07). */
export function formatarDuracaoAudio(seg: number): string {
  const s = Math.max(0, Math.round(Number(seg) || 0));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

async function buscarUnsplash(q: string, chave: string): Promise<any[]> {
  const r = await fetch("https://api.unsplash.com/search/photos?query=" + encodeURIComponent(q) + "&per_page=" + POR_PAGINA, { headers: { Authorization: "Client-ID " + chave } });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return [];
  return (j.results || []).map(normalizarFotoUnsplash).filter((f: any) => f.url);
}

async function buscarPixabay(q: string, chave: string, tipo: string): Promise<any[]> {
  const video = tipo === "video";
  const url = "https://pixabay.com/api/" + (video ? "videos/" : "") + "?key=" + encodeURIComponent(chave)
    + "&q=" + encodeURIComponent(q) + "&per_page=" + POR_PAGINA + "&safesearch=true" + (video ? "" : "&image_type=photo");
  const r = await fetch(url);
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return [];
  const itens = j.hits || [];
  return itens.map(video ? normalizarVideoPixabay : normalizarFotoPixabay).filter((f: any) => f.url);
}

async function buscarOpenverse(q: string, tipo: string): Promise<any[]> {
  const recurso = tipo === "video" ? "videos" : "images";
  const r = await fetch("https://api.openverse.org/v1/" + recurso + "/?q=" + encodeURIComponent(q) + "&page_size=" + POR_PAGINA);
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return [];
  return (j.results || []).map(normalizarFotoOpenverse).filter((f: any) => f.url);
}

async function buscarAudioOpenverse(q: string): Promise<any[]> {
  const r = await fetch("https://api.openverse.org/v1/audio/?q=" + encodeURIComponent(q) + "&page_size=" + POR_PAGINA);
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return [];
  return (j.results || []).map(normalizarAudioOpenverse).filter((a: any) => a.url);
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action !== "search" && action !== "audio") return res.status(400).json({ error: "ação inválida" });
    const q = String(req.body?.q || "").trim();
    if (q.length < 2) return res.status(400).json({ error: "informe o que você quer buscar" });
    if (action === "audio") {
      const sons = await buscarAudioOpenverse(q);
      if (!sons.length) return res.status(400).json({ error: "nenhum som para essa busca. Tente outra palavra." });
      return res.status(200).json({ ok: true, total: sons.length, sons, fontes: ["Openverse"] });
    }
    const tipo = String(req.body?.tipo || "foto").trim().toLowerCase() === "video" ? "video" : "foto";
    const fonte = String(req.body?.fonte || "auto").trim().toLowerCase();
    const chaves = resolverChavesStock(process.env);
    const fotos: any[] = [];
    const fontesUsadas: string[] = [];
    const tentar = async (nome: string, fn: () => Promise<any[]>) => {
      try { const r = await fn(); if (r.length) { fotos.push(...r); fontesUsadas.push(nome); } } catch { /* fonte fora: segue com as outras */ }
    };
    if (fonte === "unsplash" || fonte === "auto") {
      if (chaves.unsplash && tipo === "foto") await tentar("Unsplash", () => buscarUnsplash(q, chaves.unsplash));
    }
    if (fonte === "pixabay" || fonte === "auto") {
      if (chaves.pixabay) await tentar("Pixabay", () => buscarPixabay(q, chaves.pixabay, tipo));
    }
    if (fonte === "openverse" || fonte === "auto") {
      await tentar("Openverse", () => buscarOpenverse(q, tipo));
    }
    if (!fotos.length) {
      if (fonte !== "auto") return res.status(400).json({ error: "nenhum resultado nessa fonte para essa busca. Tente outra palavra." });
      return res.status(400).json({ error: "nenhuma foto encontrada agora. Verifique a busca ou tente de novo em instantes." });
    }
    const aviso = (!chaves.unsplash && !chaves.pixabay)
      ? "Busca pela Openverse (sem chave). Configure as chaves gratuitas do Unsplash e do Pixabay no servidor para mais resultados."
      : "";
    return res.status(200).json({ ok: true, total: fotos.slice(0, POR_PAGINA).length, fotos: fotos.slice(0, POR_PAGINA), fontes: fontesUsadas, aviso });
  } catch {
    return res.status(500).json({ error: "falha ao buscar fotos" });
  }
}
