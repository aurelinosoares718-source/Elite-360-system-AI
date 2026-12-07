/**
 * POST /api/melhoria — recibos do Agente de Melhoria Contínua (sessão).
 * A auditoria roda no sistema, sobre os registros do próprio login; este
 * endpoint guarda o recibo de cada rodada (o que foi verificado, o que foi
 * achado e quantas propostas saíram) isolado por e-mail, para o histórico
 * sobreviver entre aparelhos. Só registro e leitura: nenhuma ação é
 * executada aqui, e nada sai para fora do sistema por este caminho.
 * - { action: "registrar-auditoria", data, verificou, achados, propostas }
 * - { action: "listar" }
 */
import { usuarioDaSessao } from "../auth";
import type { Req, Res } from "../http";
import { getStore } from "../store";

const txt = (v: any, max: number) => String(v || "").slice(0, max);

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = String(u.email || "").toLowerCase();
    const st = getStore();
    const action = String(req.body?.action || "");

    if (action === "listar") {
      const auditorias = await st.listarAuditoriasMelhoria(email).catch(() => []);
      return res.status(200).json({ ok: true, auditorias });
    }

    if (action === "registrar-auditoria") {
      const data = txt(req.body?.data, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return res.status(400).json({ error: "data da auditoria inválida" });
      const verificou = (Array.isArray(req.body?.verificou) ? req.body.verificou : []).map((v: any) => txt(v, 80)).filter(Boolean).slice(0, 16);
      const achados = (Array.isArray(req.body?.achados) ? req.body.achados : [])
        .filter((a: any) => a && typeof a === "object")
        .map((a: any) => ({ id: txt(a.id, 40), titulo: txt(a.titulo, 140), impacto: Math.min(100, Math.max(0, Math.floor(Number(a.impacto) || 0))) }))
        .filter((a: { titulo: string }) => a.titulo)
        .slice(0, 24);
      const propostas = Math.min(80, Math.max(0, Math.floor(Number(req.body?.propostas) || 0)));
      await st.registrarAuditoriaMelhoria({ email, data, verificou, achados, propostas });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(503).json({ error: "melhoria_indisponivel" });
  }
}
