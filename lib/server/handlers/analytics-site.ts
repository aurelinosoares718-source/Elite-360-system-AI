/**
 * /api/analytics-site: contador do site do cliente (parte 4).
 * - POST { email, token, eventos }: o trechinho de código no site do
 *   cliente envia visitas, cliques e etapas do funil. Só aceita com o
 *   token do contador (ANALYTICS_SITE_TOKEN) e o e-mail da conta;
 *   sem o token configurado, recusa tudo (falha fechada). Os eventos
 *   ficam isolados por conta.
 * - POST { action: "resumo" } (sessão): devolve o resumo calculado
 *   (visitas, cliques, páginas, botões e onde o funil para).
 * Nada é enviado para fora.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore, type EventoAnalytics } from "../store";

/** Pura, testável: valida e normaliza um lote de eventos do contador. */
export function normalizarEventosAnalytics(brutos: unknown, email: string, hoje: string): EventoAnalytics[] {
  if (!Array.isArray(brutos)) return [];
  const tipos = ["visita", "clique", "conversao", "etapa"];
  return brutos.slice(0, 500).map((e: any) => ({
    email,
    tipo: tipos.includes(String(e?.tipo || "")) ? String(e.tipo) : "visita",
    pagina: String(e?.pagina || "/").slice(0, 200),
    botao: e?.botao ? String(e.botao).slice(0, 80) : null,
    etapa: e?.etapa ? String(e.etapa).slice(0, 60) : null,
    data: /^\d{4}-\d{2}-\d{2}$/.test(String(e?.data || "")) ? String(e.data) : hoje,
  }));
}

/** Pura, testável: resumo do funil a partir dos eventos guardados. */
export function resumirAnalyticsServidor(eventos: EventoAnalytics[]): { visitas: number; cliques: number; conversoes: number; taxaConversao: number; porPagina: { pagina: string; visitas: number }[]; porBotao: { botao: string; cliques: number }[]; parada: { etapa: string; qtd: number; pct: number } | null } {
  const visitas = eventos.filter((e) => e.tipo === "visita").length;
  const cliques = eventos.filter((e) => e.tipo === "clique").length;
  const conversoes = eventos.filter((e) => e.tipo === "conversao").length;
  const pag = new Map<string, number>(), bot = new Map<string, number>(), eta = new Map<string, number>();
  eventos.forEach((e) => {
    if (e.tipo === "visita") pag.set(e.pagina, (pag.get(e.pagina) || 0) + 1);
    if (e.tipo === "clique" && e.botao) bot.set(e.botao, (bot.get(e.botao) || 0) + 1);
    if (e.etapa) eta.set(e.etapa, (eta.get(e.etapa) || 0) + 1);
  });
  const etapas = [...eta.entries()].map(([etapa, qtd]) => ({ etapa, qtd })).sort((a, b) => b.qtd - a.qtd);
  const totalEtapas = etapas.reduce((s, x) => s + x.qtd, 0);
  return {
    visitas, cliques, conversoes,
    taxaConversao: visitas ? Math.round((conversoes / visitas) * 1000) / 10 : 0,
    porPagina: [...pag.entries()].map(([pagina, v]) => ({ pagina, visitas: v })).sort((a, b) => b.visitas - a.visitas).slice(0, 10),
    porBotao: [...bot.entries()].map(([botao, c]) => ({ botao, cliques: c })).sort((a, b) => b.cliques - a.cliques).slice(0, 10),
    parada: etapas.length ? { etapa: etapas[0].etapa, qtd: etapas[0].qtd, pct: totalEtapas ? Math.round((etapas[0].qtd / totalEtapas) * 100) : 0 } : null,
  };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const store = getStore();
    const action = String(req.body?.action || "");
    if (action === "resumo") {
      const u = await usuarioDaSessao(req);
      if (!u) return res.status(401).json({ error: "sessão inválida" });
      const eventos = await store.listarEventosAnalytics(u.email, 3000);
      return res.status(200).json({ ok: true, resumo: resumirAnalyticsServidor(eventos), total: eventos.length });
    }
    const token = process.env.ANALYTICS_SITE_TOKEN || "";
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!token || String(req.body?.token || "") !== token || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(401).json({ error: "não autorizado" });
    const hoje = new Date().toISOString().slice(0, 10);
    const eventos = normalizarEventosAnalytics(req.body?.eventos, email, hoje);
    if (!eventos.length) return res.status(400).json({ error: "nenhum evento válido" });
    const n = await store.salvarEventosAnalytics(email, eventos);
    return res.status(200).json({ ok: true, recebidos: n });
  } catch {
    return res.status(500).json({ error: "falha no contador do site" });
  }
}
