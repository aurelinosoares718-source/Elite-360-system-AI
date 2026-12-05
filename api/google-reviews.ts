/**
 * POST /api/google-reviews — avaliações do Google pela sessão do usuário.
 * Ações: { action: "list" | "reply" | "places" | "discover" }.
 * Conexão por OAuth, sem chave para o usuário colar: ele toca em "Conectar
 * Google", entra com a conta que administra o perfil da empresa e autoriza.
 * O servidor guarda só o token de renovação, por e-mail de login, e renova o
 * acesso a cada chamada. O token colado (opção avançada) continua valendo e
 * tem prioridade. Cada chamada usa só as credenciais da sessão: as avaliações
 * de uma empresa nunca são lidas com a conta de outra.
 * - list: { token?, accountId, locationId } — lista as avaliações do local via
 *   Business Profile API v4 (mybusiness.googleapis.com). Só funciona depois que
 *   o Google aprovar o acesso da API do aplicativo e com a conta que
 *   administra o perfil (escopo business.manage).
 * - reply: { token?, accountId, locationId, reviewId, texto } — publica a resposta
 *   aprovada pelo usuário no Google. Nunca publica sem aprovação no sistema.
 * - discover: { token? } — lista as contas e os perfis de empresa que a conta
 *   Google conectada administra, para a pessoa escolher o perfil sem colar IDs.
 * - places: { key?, placeId } — leitura rápida pelo Places API (New): no máximo
 *   as 5 avaliações mais recentes, só leitura, sem resposta. A chave é a
 *   centralizada do servidor (GOOGLE_PLACES_API_KEY) por padrão; a chave colada
 *   é opção avançada.
 * Sem raspagem do Google Maps: viola os termos do Google.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { resolverTokenGoogle } from "../lib/server/google";
import type { Req, Res } from "../lib/server/http";

const norm = (a: any) => ({
  id: a.reviewId || a.name || "",
  nome: (a.reviewer && (a.reviewer.displayName || "")) || "",
  estrelas: { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 }[(a.starRating || "") as string] || 0,
  texto: a.comment || "",
  data: (a.createTime || "").slice(0, 10),
  resposta: (a.reviewReply && a.reviewReply.comment) || "",
});

const ultimoSegmento = (nome: string): string => {
  const partes = String(nome || "").split("/").filter(Boolean);
  return partes.length ? partes[partes.length - 1] : "";
};

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action === "list") {
      const token = await resolverTokenGoogle(u.email, req.body?.token);
      const accountId = String(req.body?.accountId || "").trim();
      const locationId = String(req.body?.locationId || "").trim();
      if (!token) return res.status(400).json({ error: "conecte a conta Google primeiro (botão Conectar Google, sem colar chave)" });
      if (!accountId || !locationId) return res.status(400).json({ error: "escolha o perfil da empresa (toque em Procurar meus perfis)" });
      const url = "https://mybusiness.googleapis.com/v4/accounts/" + encodeURIComponent(accountId) + "/locations/" + encodeURIComponent(locationId) + "/reviews?pageSize=50&orderBy=updateTime%20desc";
      const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(400).json({ error: (j.error && j.error.message) || "o Google recusou a leitura, confira a conexão e a aprovação da API" });
      const avaliacoes = (j.reviews || []).map(norm);
      return res.status(200).json({ ok: true, media: j.averageRating || null, total: j.totalReviewCount || avaliacoes.length, avaliacoes });
    }
    if (action === "reply") {
      const token = await resolverTokenGoogle(u.email, req.body?.token);
      const accountId = String(req.body?.accountId || "").trim();
      const locationId = String(req.body?.locationId || "").trim();
      const reviewId = String(req.body?.reviewId || "").trim();
      const texto = String(req.body?.texto || "").trim();
      if (!token) return res.status(400).json({ error: "conecte a conta Google primeiro (botão Conectar Google, sem colar chave)" });
      if (!accountId || !locationId || !reviewId) return res.status(400).json({ error: "informe a conta, o local e a avaliação" });
      if (texto.length < 3 || texto.length > 4000) return res.status(400).json({ error: "a resposta precisa ter entre 3 e 4000 caracteres" });
      const url = "https://mybusiness.googleapis.com/v4/accounts/" + encodeURIComponent(accountId) + "/locations/" + encodeURIComponent(locationId) + "/reviews/" + encodeURIComponent(reviewId) + "/reply";
      const r = await fetch(url, { method: "PUT", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ comment: texto }) });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(400).json({ error: (j.error && j.error.message) || "o Google recusou a resposta, confira a conexão e a aprovação da API" });
      return res.status(200).json({ ok: true });
    }
    if (action === "discover") {
      const token = await resolverTokenGoogle(u.email, req.body?.token);
      if (!token) return res.status(400).json({ error: "conecte a conta Google primeiro (botão Conectar Google, sem colar chave)" });
      const ra = await fetch("https://mybusinessaccountmanagement.googleapis.com/v1/accounts", { headers: { Authorization: "Bearer " + token } });
      const ja: any = await ra.json().catch(() => ({}));
      if (!ra.ok) return res.status(400).json({ error: (ja.error && ja.error.message) || "o Google recusou a leitura das contas" });
      const locais: { accountId: string; locationId: string; titulo: string; conta: string }[] = [];
      for (const conta of ja.accounts || []) {
        const nomeConta = String(conta.name || "");
        const idConta = ultimoSegmento(nomeConta);
        if (!idConta) continue;
        const rl = await fetch("https://mybusinessbusinessinformation.googleapis.com/v1/" + encodeURIComponent(nomeConta) + "/locations?readMask=name,title", { headers: { Authorization: "Bearer " + token } });
        const jl: any = await rl.json().catch(() => ({}));
        if (!rl.ok) continue;
        for (const loc of jl.locations || []) {
          const idLocal = ultimoSegmento(String(loc.name || ""));
          if (idLocal) locais.push({ accountId: idConta, locationId: idLocal, titulo: String(loc.title || idLocal), conta: String(conta.accountName || "") });
        }
      }
      return res.status(200).json({ ok: true, locais });
    }
    if (action === "places") {
      const key = String(req.body?.key || "").trim() || (process.env.GOOGLE_PLACES_API_KEY || "").trim();
      const placeId = String(req.body?.placeId || "").trim();
      if (!key) return res.status(400).json({ error: "a chave do Places ainda não foi configurada no servidor — o dono do sistema precisa configurar GOOGLE_PLACES_API_KEY no Vercel" });
      if (!placeId) return res.status(400).json({ error: "informe o ID do local" });
      const url = "https://places.googleapis.com/v1/places/" + encodeURIComponent(placeId);
      const r = await fetch(url, { headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "rating,userRatingCount,reviews" } });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(400).json({ error: (j.error && j.error.message) || "o Google recusou a leitura, confira a chave e o ID do local" });
      const avaliacoes = (j.reviews || []).slice(0, 5).map((a: any) => ({
        id: a.name || "",
        nome: (a.authorAttribution && a.authorAttribution.displayName) || "",
        estrelas: a.rating | 0,
        texto: (a.text && a.text.text) || "",
        data: (a.publishTime || "").slice(0, 10),
        resposta: "",
      }));
      return res.status(200).json({ ok: true, media: j.rating || null, total: j.userRatingCount || avaliacoes.length, avaliacoes });
    }
    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao falar com o Google" });
  }
}
