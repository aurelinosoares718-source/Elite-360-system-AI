/**
 * POST /api/cakto-webhook — recebe os avisos da Cakto e mantém a assinatura da conta em dia.
 * A Cakto envia { secret, event, data }: a senha combinada (CAKTO_WEBHOOK_SECRET, só no
 * servidor) é conferida no campo secret do corpo, no cabeçalho x-cakto-secret ou na
 * consulta ?secret=. Aviso sem a senha certa é recusado (401) sem gravar nada.
 * Eventos tratados (nomes reais da Cakto):
 * - purchase_approved / subscription_renewed / reativada: assinatura ativa até o fim do
 *   mês pago (data de vencimento do aviso, ou 30 dias a partir da data do pagamento).
 * - subscription_canceled: encerrada, com acesso até o fim do mês já pago.
 * - refund / chargeback: encerrada, com acesso até o fim do mês já pago.
 * - purchase_refused / renovação recusada: pagamento pendente, acesso até o fim do mês pago.
 * Aviso repetido não duplica nada: a gravação é por e-mail e a data de vencimento nasce
 * da data do pagamento, então o mesmo aviso gera sempre o mesmo resultado.
 * Conta vitalícia nunca é alterada por aviso da Cakto. Evento desconhecido responde 200
 * sem gravar (a Cakto reenvia avisos que devolvem erro).
 */
import { cors, header, param, type Req, type Res } from "../http";
import { getStore } from "../store";
import { timingSafeEqual } from "node:crypto";

const igual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const UM_MES_MS = 30 * 24 * 60 * 60 * 1000;
const CAMPOS_EMAIL = ["email", "customer_email", "buyer_email", "email_comprador", "email_cliente", "payer_email"];
const CAMPOS_EVENTO = ["event", "type", "event_type", "tipo", "status", "subscription_status"];
const CAMPOS_VENCIMENTO = ["current_period_end", "next_billing_date", "next_charge_date", "next_payment_date", "expires_at", "expira_em", "data_vencimento", "vencimento", "period_end"];
const CAMPOS_DATA_EVENTO = ["paid_at", "approved_at", "payment_date", "data_pagamento", "created_at", "date", "data", "timestamp"];

const campo = (o: any, nomes: string[]): string => {
  if (!o || typeof o !== "object") return "";
  for (const n of nomes) { const v = o[n]; if (typeof v === "string" && v.trim()) return v.trim(); if (typeof v === "number" && v > 0) return String(v); }
  return "";
};
// Busca profunda e tolerante: o aviso da Cakto guarda os detalhes dentro de data
// (customer, subscription, order...). Procura o campo em qualquer nível.
export function buscarCampoCakto(o: any, nomes: string[], profundidade = 0): string {
  if (!o || typeof o !== "object" || profundidade > 4) return "";
  const direto = campo(o, nomes);
  if (direto) return direto;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === "object") { const achado = buscarCampoCakto(v, nomes, profundidade + 1); if (achado) return achado; }
  }
  return "";
}
export function extrairEmailCakto(corpo: any): string {
  const e = buscarCampoCakto(corpo, CAMPOS_EMAIL);
  return e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e.toLowerCase() : "";
}
export function extrairEventoCakto(corpo: any): string {
  return (buscarCampoCakto(corpo, CAMPOS_EVENTO) || "").toLowerCase();
}
const paraMs = (v: string): number => {
  if (!v) return NaN;
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? NaN : t;
};
// Fim do mês pago: vencimento informado no aviso; senão, 30 dias a partir da
// data do pagamento (a mesma data em aviso repetido gera o mesmo vencimento).
export function calcularExpiracaoCakto(corpo: any, agoraMs: number): string {
  const venc = paraMs(buscarCampoCakto(corpo, CAMPOS_VENCIMENTO));
  if (!Number.isNaN(venc)) return new Date(venc).toISOString();
  const dataEvento = paraMs(buscarCampoCakto(corpo, CAMPOS_DATA_EVENTO));
  const base = Number.isNaN(dataEvento) ? agoraMs : dataEvento;
  return new Date(base + UM_MES_MS).toISOString();
}
export type AcaoCakto = "ativa" | "cancelada" | "expirada" | "inadimplente" | "ignorar";
export function classificarEventoCakto(evento: string): AcaoCakto {
  const e = (evento || "").toLowerCase();
  if (!e) return "ignorar";
  if (/refund_requested|refund.*request|reembolso_solicitado/.test(e)) return "ignorar"; // solicitado ainda não é reembolso
  if (/refund|chargeback|estorn|reembols/.test(e)) return "expirada";
  if (/cancel/.test(e)) return "cancelada";
  if (/refused|recusad|failed|falha|past_due|unpaid|inadimplente|late|atrasad|paused|pausad/.test(e)) return "inadimplente";
  if (/purchase_approved|approved|aprovad|paid|pago|renewed|renovad|reactivat|reativad|recovered|recuperad|subscription_created|created|active|ativ|succeed|charged/.test(e)) return "ativa";
  return "ignorar";
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  const segredo = process.env.CAKTO_WEBHOOK_SECRET || "";
  const corpo = req.body || {};
  const enviado = (typeof corpo.secret === "string" ? corpo.secret : "") || header(req, "x-cakto-secret") || param(req, "secret") || "";
  if (!segredo || !enviado || !igual(enviado, segredo)) return res.status(401).json({ error: "não autorizado" });
  try {
    const email = extrairEmailCakto(corpo);
    const evento = extrairEventoCakto(corpo);
    const acao = classificarEventoCakto(evento);
    if (!email) return res.status(200).json({ ok: true, ignorado: "sem e-mail" });
    if (acao === "ignorar") return res.status(200).json({ ok: true, ignorado: "evento sem efeito na assinatura" });
    const store = getStore();
    const atual = await store.obterAssinatura(email);
    // Vitalício é para sempre: nenhum aviso mexe nessa conta.
    if (atual && atual.plano === "vitalicio") return res.status(200).json({ ok: true, ignorado: "conta vitalícia" });
    const agora = new Date();
    if (acao === "ativa") {
      const expira = calcularExpiracaoCakto(corpo, agora.getTime());
      await store.salvarAssinatura({ email, plano: "mensal", status: "ativa", expira_em: expira, origem: "cakto" });
      return res.status(200).json({ ok: true, evento: "ativa", expira_em: expira });
    }
    // Encerramento só vale para quem tem assinatura registrada: aviso de
    // cancelamento, reembolso ou recusa sem registro não cria trava nova.
    if (!atual) return res.status(200).json({ ok: true, ignorado: "sem assinatura registrada" });
    const fimDoMesPago = atual.expira_em || calcularExpiracaoCakto(corpo, agora.getTime());
    await store.salvarAssinatura({ email, plano: "mensal", status: acao, expira_em: fimDoMesPago, origem: "cakto" });
    return res.status(200).json({ ok: true, evento: acao, expira_em: fimDoMesPago });
  } catch {
    return res.status(500).json({ error: "falha ao processar" });
  }
}
