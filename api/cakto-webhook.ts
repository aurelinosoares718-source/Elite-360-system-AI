/**
 * POST /api/cakto-webhook — recebe eventos de assinatura da Cakto e atualiza elite_subscriptions.
 * Verificação: segredo compartilhado em CAKTO_WEBHOOK_SECRET, enviado no cabeçalho
 * x-cakto-secret ou na query ?secret=. Configure o mesmo segredo na URL do webhook dentro da Cakto.
 * O payload da Cakto varia por evento; a leitura é tolerante: procura o e-mail do comprador e o
 * tipo do evento em vários nomes de campo comuns (inclusive dentro de customer/buyer/data).
 * Eventos desconhecidos respondem 200 sem gravar (a Cakto reenvia webhooks que devolvem erro).
 * Quem cancela a assinatura mensal continua com acesso até o fim do período pago (expira_em).
 */
import { cors, header, param, type Req, type Res } from "../lib/server/http";
import { getStore } from "../lib/server/store";
import { timingSafeEqual } from "node:crypto";

const igual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const UM_MES_MS = 30 * 24 * 60 * 60 * 1000;
const CAMPOS_EMAIL = ["email", "customer_email", "buyer_email", "email_comprador", "email_cliente", "payer_email"];
const CAMPOS_EVENTO = ["event", "type", "event_type", "tipo", "status", "subscription_status"];

const campo = (o: any, nomes: string[]): string => {
  if (!o || typeof o !== "object") return "";
  for (const n of nomes) { const v = o[n]; if (typeof v === "string" && v.trim()) return v.trim(); }
  return "";
};
const achaEmail = (o: any): string => {
  if (!o || typeof o !== "object") return "";
  const direto = campo(o, CAMPOS_EMAIL);
  if (direto) return direto.toLowerCase();
  for (const k of ["customer", "buyer", "data", "subscription", "cliente", "comprador"]) {
    const v = o[k];
    if (v && typeof v === "object") { const e = campo(v, CAMPOS_EMAIL); if (e) return e.toLowerCase(); }
  }
  return "";
};
const achaEvento = (o: any): string => {
  if (!o || typeof o !== "object") return "";
  const direto = campo(o, CAMPOS_EVENTO);
  if (direto) return direto.toLowerCase();
  for (const k of ["data", "subscription"]) {
    const v = o[k];
    if (v && typeof v === "object") { const e = campo(v, CAMPOS_EVENTO); if (e) return e.toLowerCase(); }
  }
  return "";
};

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  const segredo = process.env.CAKTO_WEBHOOK_SECRET || "";
  const enviado = header(req, "x-cakto-secret") || param(req, "secret") || "";
  if (!segredo || !enviado || !igual(enviado, segredo)) return res.status(401).json({ error: "não autorizado" });
  try {
    const corpo = req.body || {};
    const email = achaEmail(corpo);
    const evento = achaEvento(corpo);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(200).json({ ok: true, ignorado: "sem e-mail" });
    const store = getStore();
    const atual = await store.obterAssinatura(email);
    const agora = new Date();
    const expiraPadrao = new Date(agora.getTime() + UM_MES_MS).toISOString();
    if (/cancel/.test(evento)) {
      // Cancelou: mantém o período pago. O bloqueio só vale depois de expira_em.
      await store.salvarAssinatura({ email, plano: "mensal", status: "cancelada", expira_em: (atual && atual.expira_em) || expiraPadrao, origem: "cakto" });
      return res.status(200).json({ ok: true, evento: "cancelada" });
    }
    if (/expired|expirad/.test(evento)) {
      await store.salvarAssinatura({ email, plano: "mensal", status: "expirada", expira_em: (atual && atual.expira_em) || agora.toISOString(), origem: "cakto" });
      return res.status(200).json({ ok: true, evento: "expirada" });
    }
    if (/fail|inadimplente|past_due|unpaid/.test(evento)) {
      await store.salvarAssinatura({ email, plano: "mensal", status: "inadimplente", expira_em: (atual && atual.expira_em) || null, origem: "cakto" });
      return res.status(200).json({ ok: true, evento: "inadimplente" });
    }
    if (/creat|paid|succeed|charged|renew|active|ativ/.test(evento)) {
      await store.salvarAssinatura({ email, plano: "mensal", status: "ativa", expira_em: expiraPadrao, origem: "cakto" });
      return res.status(200).json({ ok: true, evento: "ativa" });
    }
    return res.status(200).json({ ok: true, ignorado: "evento desconhecido" });
  } catch {
    return res.status(500).json({ error: "falha ao processar" });
  }
}
