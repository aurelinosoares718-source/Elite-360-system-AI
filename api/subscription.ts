/**
 * GET /api/subscription — consulta a assinatura da própria conta (sessão Bearer JWT).
 * Responde { bloqueado, plano, status, expira_em } ou { bloqueado:false, sem_registro:true }.
 * REGRA DE SEGURANÇA: sem registro, erro de leitura ou servidor sem Supabase, a resposta é
 * "não bloqueado" — ninguém perde acesso por falta de registro. Só bloqueia quando existe
 * um registro explícito de cancelamento/expiração com o período pago já encerrado.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { getStore } from "../lib/server/store";
import type { Req, Res } from "../lib/server/http";

export default async function handler(req: Req, res: Res) {
  if (req.method !== "GET") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const a = await getStore().obterAssinatura(u.email);
    if (!a) return res.status(200).json({ bloqueado: false, sem_registro: true });
    if (a.plano === "vitalicio") return res.status(200).json({ bloqueado: false, plano: "vitalicio", status: a.status });
    const expira = a.expira_em ? new Date(a.expira_em).getTime() : NaN;
    const periodoAberto = !Number.isNaN(expira) && expira > Date.now();
    const bloqueado = (a.status === "cancelada" || a.status === "expirada" || a.status === "inadimplente") && !periodoAberto;
    return res.status(200).json({ bloqueado, plano: a.plano, status: a.status, expira_em: a.expira_em || null });
  } catch {
    return res.status(200).json({ bloqueado: false, sem_registro: true });
  }
}
