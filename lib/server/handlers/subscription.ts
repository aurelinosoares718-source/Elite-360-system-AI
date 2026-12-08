/**
 * GET /api/subscription — consulta a assinatura da própria conta (sessão Bearer JWT).
 * Responde { bloqueado, plano, status, expira_em, dias_restantes } ou { bloqueado:false, sem_registro:true }.
 * REGRA DE SEGURANÇA: sem registro, erro de leitura ou servidor sem Supabase, a resposta é
 * "não bloqueado" — ninguém perde acesso por falta de registro. Só bloqueia quando existe
 * um registro explícito de cancelamento/expiração com o período pago já encerrado,
 * ou quando o teste de 30 dias venceu.
 * Isolamento por login: a consulta usa só o e-mail da sessão; nunca lista assinaturas de outros.
 */
import { usuarioDaSessao } from "../auth";
import { getStore } from "../store";
import type { Req, Res } from "../http";

// Decisão pura de bloqueio (testável sem servidor): recebe o registro e o agora.
// - sem registro: liberado. - vitalício: liberado sempre. - mensal ativo: liberado.
// - cancelada/expirada/inadimplente com o período fechado: bloqueado.
// - trial com o prazo vencido: bloqueado (mesmo com status ativa).
export function avaliarAssinatura(a: { plano: string; status: string; expira_em?: string | null; valor_contratado_centavos?: number | null } | null, agoraMs: number) {
  if (!a) return { bloqueado: false, sem_registro: true, estado: "sem_registro", dias_restantes: null };
  // Vitalício é para sempre: nunca vence, nunca é cobrado de novo.
  if (a.plano === "vitalicio") return { bloqueado: false, plano: "vitalicio", status: a.status, estado: "vitalicia", expira_em: a.expira_em || null, dias_restantes: null, valor_contratado_centavos: a.valor_contratado_centavos ?? null };
  const expira = a.expira_em ? new Date(a.expira_em).getTime() : NaN;
  const periodoAberto = !Number.isNaN(expira) && expira > agoraMs;
  const diasRestantes = Number.isNaN(expira) ? null : Math.max(0, Math.ceil((expira - agoraMs) / 86400000));
  if (a.plano === "trial") {
    return { bloqueado: !periodoAberto, plano: "trial", status: periodoAberto ? a.status : "expirada", estado: periodoAberto ? "teste" : "encerrada", expira_em: a.expira_em || null, dias_restantes: diasRestantes };
  }
  // Mensal: entra até o fim do mês pago. Com o mês pago encerrado, trava,
  // tenha o aviso de encerramento chegado ou não. Sem data de vencimento
  // conhecida, só trava com encerramento registrado (nunca por falta de dado).
  const encerrada = a.status === "cancelada" || a.status === "expirada" || a.status === "inadimplente";
  const bloqueado = !periodoAberto && (!Number.isNaN(expira) || encerrada);
  const estado = bloqueado ? "encerrada" : encerrada ? "encerrada_com_acesso" : "ativa";
  // Valor contratado guardado no registro: é o valor da pessoa enquanto a
  // assinatura estiver ativa. Preço novo só vale para assinantes novos.
  const valor = a.valor_contratado_centavos ?? null;
  return { bloqueado, plano: a.plano, status: a.status, estado, expira_em: a.expira_em || null, dias_restantes: diasRestantes, valor_contratado_centavos: valor, preco_travado: valor != null };
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== "GET") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const a = await getStore().obterAssinatura(u.email);
    return res.status(200).json(avaliarAssinatura(a as any, Date.now()));
  } catch {
    return res.status(200).json({ bloqueado: false, sem_registro: true, dias_restantes: null });
  }
}
