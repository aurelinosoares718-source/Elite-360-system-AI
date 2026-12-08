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
 *
 * Regras de preço (decisão do Neto, 2026-12-08): compra de pagamento único, sem
 * renovação (Lote Pioneiro), marca a conta como vitalícia: nunca é cobrada de
 * novo e nunca é travada. Quem assina mensal guarda o valor contratado no
 * registro; renovação não troca esse valor. Preço novo no futuro entra por um
 * novo link de checkout para novos assinantes; quem já assina mantém o valor
 * do produto contratado na Cakto, que é quem cobra a renovação.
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
const CAMPOS_VALOR = ["subscription_price", "plan_price", "recurring_amount", "price", "preco", "valor_mensal", "amount", "valor", "value", "total_amount", "total", "valor_total"];
const CAMPOS_NOME_PRODUTO = ["product_name", "plan_name", "nome_produto", "nome_plano", "product", "plan", "plano", "name", "nome", "title", "titulo"];
const CHAVES_RECORRENCIA = ["subscription", "subscription_id", "assinatura", "assinatura_id", "next_billing_date", "next_charge_date", "next_payment_date", "current_period_end", "period_end", "billing_period", "billing_interval", "recurrence", "recorrencia"];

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
// Valor contratado em centavos, lido do aviso (preço do plano antes do total
// do pedido, que pode trazer taxas). Aceita reais (19.9) ou centavos (1990).
export function extrairValorContratadoCakto(corpo: any): number | null {
  for (const nome of CAMPOS_VALOR) {
    const bruto = buscarCampoCakto(corpo, [nome]);
    if (!bruto) continue;
    const limpo = String(bruto).trim();
    const n = Number((limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo).replace(/[^\d.]/g, ""));
    if (!Number.isFinite(n) || n <= 0) continue;
    return n >= 500 ? Math.round(n) : Math.round(n * 100);
  }
  return null;
}
// Tem sinal de assinatura recorrente no aviso? (objeto de assinatura, próximo
// vencimento, período de cobrança ou recorrente marcado como verdadeiro)
export function temRecorrenciaCakto(o: any, profundidade = 0): boolean {
  if (!o || typeof o !== "object" || profundidade > 4) return false;
  for (const k of Object.keys(o)) {
    const v = o[k], kl = k.toLowerCase();
    if (CHAVES_RECORRENCIA.includes(kl) && v !== null && v !== undefined && v !== "" && v !== false) return true;
    if ((kl === "recurring" || kl === "is_subscription" || kl === "assinatura_recorrente") && (v === true || v === "true" || v === 1)) return true;
    if (v && typeof v === "object" && temRecorrenciaCakto(v, profundidade + 1)) return true;
  }
  return false;
}
// Compra de pagamento único (Lote Pioneiro) vira vitalícia. Renovação e aviso
// de assinatura são sempre mensais. Sinal de vitalício no produto/plano manda;
// sem sinal de recorrência, compra aprovada é pagamento único.
export function ehCompraVitaliciaCakto(corpo: any, evento: string): boolean {
  const e = (evento || "").toLowerCase();
  if (/renewed|renovad|subscription_|assinatura_|reactivat|reativad/.test(e)) return false;
  const nomeProduto = CAMPOS_NOME_PRODUTO.map(n => buscarCampoCakto(corpo, [n])).join(" ").toLowerCase();
  const tipo = buscarCampoCakto(corpo, ["product_type", "billing_type", "payment_type", "tipo_produto", "type"]).toLowerCase();
  if (/pioneiro|vital[ií]cio|lifetime|one[_ ]?time|single[_ ]?purchase|pagamento[_ ]?[uú]nico/.test(nomeProduto + " " + tipo)) return true;
  if (/mensal|monthly|assinatura|subscription/.test(nomeProduto)) return false;
  if (temRecorrenciaCakto(corpo)) return false;
  return /purchase_approved|approved|aprovad|paid|pago/.test(e);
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
      const valorAviso = extrairValorContratadoCakto(corpo);
      // Pagamento único (Lote Pioneiro): vitalício para sempre, sem vencimento.
      if (ehCompraVitaliciaCakto(corpo, evento)) {
        const valor = valorAviso ?? atual?.valor_contratado_centavos ?? null;
        await store.salvarAssinatura({ email, plano: "vitalicio", status: "ativa", expira_em: null, origem: "cakto", valor_contratado_centavos: valor });
        return res.status(200).json({ ok: true, evento: "vitalicia", valor_contratado_centavos: valor });
      }
      const expira = calcularExpiracaoCakto(corpo, agora.getTime());
      // Preço travado: assinatura mensal ativa mantém o valor contratado;
      // renovação não troca o valor. Valor novo só entra em assinatura nova
      // (primeira compra ou compra depois de encerrada).
      const valor = atual && atual.status === "ativa" && atual.valor_contratado_centavos != null
        ? atual.valor_contratado_centavos
        : valorAviso ?? atual?.valor_contratado_centavos ?? null;
      await store.salvarAssinatura({ email, plano: "mensal", status: "ativa", expira_em: expira, origem: "cakto", valor_contratado_centavos: valor });
      return res.status(200).json({ ok: true, evento: "ativa", expira_em: expira, valor_contratado_centavos: valor });
    }
    // Encerramento só vale para quem tem assinatura registrada: aviso de
    // cancelamento, reembolso ou recusa sem registro não cria trava nova.
    if (!atual) return res.status(200).json({ ok: true, ignorado: "sem assinatura registrada" });
    const fimDoMesPago = atual.expira_em || calcularExpiracaoCakto(corpo, agora.getTime());
    await store.salvarAssinatura({ email, plano: "mensal", status: acao, expira_em: fimDoMesPago, origem: "cakto", valor_contratado_centavos: atual.valor_contratado_centavos ?? null });
    return res.status(200).json({ ok: true, evento: acao, expira_em: fimDoMesPago, valor_contratado_centavos: atual.valor_contratado_centavos ?? null });
  } catch {
    return res.status(500).json({ error: "falha ao processar" });
  }
}
