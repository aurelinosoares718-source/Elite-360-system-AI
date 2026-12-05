/**
 * POST /api/trial — ativa o teste de 30 dias para a PRÓPRIA conta (sessão Bearer JWT).
 * Corpo: { empresa? } — o e-mail é sempre o da sessão, nunca o do corpo.
 * REGRA DE SEGURANÇA: nunca sobrescreve um registro existente (vitalício, mensal ou
 * outro trial). Quem já tem qualquer plano fica como está. Só cria quando não há
 * registro para o e-mail. O teste dura 30 dias a partir da criação; ao vencer, o
 * login trava e mostra o link de renovação (ver api/subscription.ts).
 * Isolamento por login: o teste é criado só para o e-mail da sessão.
 */
import { usuarioDaSessao } from "../lib/server/auth";
import { getStore } from "../lib/server/store";
import type { Req, Res } from "../lib/server/http";

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const store = getStore();
    const atual = await store.obterAssinatura(u.email);
    if (atual) return res.status(200).json({ ok: true, ja_tinha: true, plano: atual.plano, status: atual.status, expira_em: atual.expira_em || null });
    const expira = new Date(Date.now() + 30 * 86400000).toISOString();
    await store.salvarAssinatura({ email: u.email, plano: "trial", status: "ativa", expira_em: expira, origem: "convite" });
    return res.status(200).json({ ok: true, ja_tinha: false, plano: "trial", status: "ativa", expira_em: expira });
  } catch {
    return res.status(500).json({ error: "não foi possível ativar o teste agora" });
  }
}
