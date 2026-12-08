/**
 * GET /api/subscription — consulta a assinatura da própria conta (sessão Bearer JWT).
 * Responde { bloqueado, plano, status, expira_em, dias_restantes, leitura_ok }.
 *
 * REGRAS DE ACESSO (Neto, 2026-12-08):
 * - Dono do sistema: acesso total sempre, sem tela de ativação.
 * - Comprador vitalício (Lote Pioneiro, pagamento único): entra para sempre,
 *   nunca é travado nem cobrado de novo, em qualquer formato de registro.
 * - Conta antiga (criada antes da trava de cadastro público) sem registro
 *   de assinatura: entra sempre. A trava nunca pode expulsar quem já era
 *   da casa; a migração planejada tratava essas contas como vitalícias.
 * - Mensal em dia: entra. Mensal vencida: trava na renovação.
 * - Conta nova sem pagamento e sem teste de convite: trava na ativação.
 * - Erro de leitura ou de rede: NUNCA trava. A resposta marca erro_leitura
 *   e a tela mantém o acesso (assinante não fica trancado por falha nossa).
 * Isolamento por login: a consulta usa só o e-mail da sessão; nunca lista assinaturas de outros.
 */
import { usuarioDaSessao } from "../auth";
import { getStore } from "../store";
import type { Req, Res } from "../http";

// Dono do sistema: acesso total sempre (conta do Neto).
export const EMAIL_DONO = "aurelinosoares718@gmail.com";
// Corte da trava de cadastro público (blindagem da demonstração, 7900):
// contas criadas antes deste instante são da casa e nunca travam por
// falta de registro; contas novas sem pagamento travam na ativação.
export const CORTE_TRAVA_CADASTRO_MS = Date.parse("2026-12-08T03:00:00.000Z"); // 2026-12-08 00:00 America/Sao_Paulo

const norm = (s: unknown) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// Vitalício em qualquer formato de registro já usado (atual ou antigo).
export function ehPlanoVitalicio(plano: unknown): boolean {
  const p = norm(plano);
  return p === "vitalicio" || p === "vitalicia" || p === "lifetime" || p === "unico" || p === "pagamento_unico" || p === "pagamento unico" || p === "pioneiro" || p === "lote_pioneiro" || p === "lote pioneiro";
}

type Registro = { plano: string; status: string; expira_em?: string | null; valor_contratado_centavos?: number | null } | null;

// Decisão pura de bloqueio (testável sem servidor): recebe o registro, o
// agora e, quando conhecidos, o e-mail e a data de criação da conta.
// - dono: liberado sempre. - vitalício: liberado sempre.
// - conta antiga sem registro: liberado (legado).
// - conta nova sem registro: sem_registro confirmado (a tela trava).
// - mensal ativo: liberado. - cancelada/expirada com período fechado: bloqueado.
// - trial com o prazo vencido: bloqueado (mesmo com status ativa).
export function avaliarAssinatura(a: Registro, agoraMs: number, opts?: { email?: string | null; criadoEm?: string | null }) {
  const email = norm(opts?.email);
  if (email && email === EMAIL_DONO) {
    return { bloqueado: false, plano: "vitalicio", status: "ativa", estado: "vitalicia", expira_em: null, dias_restantes: null, valor_contratado_centavos: null, leitura_ok: true, dono: true };
  }
  if (!a) {
    const criadoMs = opts?.criadoEm ? Date.parse(String(opts.criadoEm)) : NaN;
    const legado = !Number.isNaN(criadoMs) && criadoMs < CORTE_TRAVA_CADASTRO_MS;
    if (legado) return { bloqueado: false, plano: "vitalicio", status: "ativa", estado: "vitalicia", expira_em: null, dias_restantes: null, valor_contratado_centavos: null, leitura_ok: true, legado: true };
    return { bloqueado: false, sem_registro: true, estado: "sem_registro", dias_restantes: null, leitura_ok: true, legado: false };
  }
  // Vitalício é para sempre: nunca vence, nunca é cobrado de novo.
  if (ehPlanoVitalicio(a.plano)) return { bloqueado: false, plano: "vitalicio", status: a.status, estado: "vitalicia", expira_em: a.expira_em || null, dias_restantes: null, valor_contratado_centavos: a.valor_contratado_centavos ?? null, leitura_ok: true };
  const expira = a.expira_em ? new Date(a.expira_em).getTime() : NaN;
  const periodoAberto = !Number.isNaN(expira) && expira > agoraMs;
  const diasRestantes = Number.isNaN(expira) ? null : Math.max(0, Math.ceil((expira - agoraMs) / 86400000));
  if (norm(a.plano) === "trial") {
    return { bloqueado: !periodoAberto, plano: "trial", status: periodoAberto ? a.status : "expirada", estado: periodoAberto ? "teste" : "encerrada", expira_em: a.expira_em || null, dias_restantes: diasRestantes, leitura_ok: true };
  }
  // Mensal: entra até o fim do mês pago. Com o mês pago encerrado, trava,
  // tenha o aviso de encerramento chegado ou não. Sem data de vencimento
  // conhecida, só trava com encerramento registrado (nunca por falta de dado).
  const st = norm(a.status);
  const encerrada = st === "cancelada" || st === "cancelado" || st === "expirada" || st === "expirado" || st === "inadimplente";
  const bloqueado = !periodoAberto && (!Number.isNaN(expira) || encerrada);
  const estado = bloqueado ? "encerrada" : encerrada ? "encerrada_com_acesso" : "ativa";
  // Valor contratado guardado no registro: é o valor da pessoa enquanto a
  // assinatura estiver ativa. Preço novo só vale para assinantes novos.
  const valor = a.valor_contratado_centavos ?? null;
  return { bloqueado, plano: a.plano, status: a.status, estado, expira_em: a.expira_em || null, dias_restantes: diasRestantes, valor_contratado_centavos: valor, preco_travado: valor != null, leitura_ok: true };
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== "GET") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    // Dono entra direto, sem depender de registro nenhum.
    if (norm(u.email) === EMAIL_DONO) return res.status(200).json(avaliarAssinatura(null, Date.now(), { email: u.email, criadoEm: u.criadoEm }));
    const a = await getStore().obterAssinatura(u.email);
    return res.status(200).json(avaliarAssinatura(a as any, Date.now(), { email: u.email, criadoEm: u.criadoEm }));
  } catch {
    // Falha nossa nunca tranca assinante: erro_leitura mantém o acesso.
    return res.status(200).json({ bloqueado: false, erro_leitura: true, leitura_ok: false, dias_restantes: null });
  }
}
