/**
 * Entrada de leads de fora (PR 57): o CRM parceiro (Bolten, vendido
 * como Elite 360 System CRM) e as ferramentas de automação de
 * Direct do Instagram empurram o lead para a caixa do Elite 360.
 *
 * A chave de casamento é o E-MAIL: o cliente usa o mesmo e-mail no
 * CRM e no Elite 360, e o lead cai na caixa da conta desse e-mail.
 *
 * Segurança: cada conta tem um token próprio, derivado por HMAC do
 * segredo do servidor (nunca gravado em banco). O webhook aceita o
 * MESMO token em qualquer formato comum (5600): cabeçalho
 * "x-elite-token", cabeçalho "x-api-key" (o "Api key" das
 * ferramentas de CRM), "Authorization: Bearer <token>", ou ainda o
 * corpo ("token"), como antes. Sem segredo do servidor configurado,
 * a entrada fica fechada (falha honesta, nada entra sem
 * autenticação).
 */
import crypto from "node:crypto";

export type CanalExterno = "bolten" | "instagram-automacao";

export function segredoServidor(): string {
  const s = process.env.WEBHOOK_SECRET || process.env.SESSAO_LOCAL_SECRET || "";
  return s.length >= 16 ? s : "";
}

/** Pura, testável: token da conta para um canal (HMAC, sem banco). */
export function tokenConta(email: string, canal: string, segredo: string): string {
  if (!segredo) return "";
  return crypto.createHmac("sha256", segredo).update("elite-leads:" + String(canal || "") + ":" + String(email || "").toLowerCase()).digest("hex").slice(0, 40);
}

/** Pura, testável: comparação em tempo constante do token. */
export function tokenConfere(email: string, canal: string, recebido: string, segredo: string): boolean {
  const esperado = tokenConta(email, canal, segredo);
  const rec = String(recebido || "");
  if (!esperado || rec.length !== esperado.length) return false;
  try { return crypto.timingSafeEqual(Buffer.from(rec), Buffer.from(esperado)); } catch { return false; }
}

/**
 * Pura, testável (5600): todos os tokens candidatos do pedido.
 * Ferramentas de CRM (Bolten) só oferecem "Api key" (cabeçalho fixo
 * X-API-Key) ou "Token" (Bearer), sem cabeçalho personalizado; por
 * isso o mesmo token da conta é aceito em x-elite-token, x-api-key
 * ou Authorization: Bearer. Nomes de cabeçalho são comparados sem
 * diferenciar maiúsculas. Corpo ("token") e query seguem aceitos,
 * como antes.
 */
export function tokensDoPedido(headers: any, corpo: any, query: any): string[] {
  const porNome: Record<string, string> = {};
  const fonte = headers && typeof headers === "object" ? headers : {};
  for (const nome of Object.keys(fonte)) {
    const bruto = fonte[nome];
    const valor = Array.isArray(bruto) ? String(bruto[0] || "") : String(bruto || "");
    if (valor.trim()) porNome[nome.toLowerCase()] = valor.trim();
  }
  const candidatos: string[] = [];
  const junta = (v: string) => { const t = String(v || "").trim(); if (t && !candidatos.includes(t)) candidatos.push(t); };
  junta(porNome["x-elite-token"] || "");
  junta(porNome["x-api-key"] || "");
  const auth = porNome["authorization"] || "";
  const bearer = /^bearer\s+(.+)$/i.exec(auth);
  if (bearer) junta(bearer[1]);
  junta(corpo && corpo.token ? String(corpo.token) : "");
  junta(query && query.token ? String(query.token) : "");
  return candidatos;
}

/** Pura, testável (5600): algum candidato é o token da conta? */
export function tokenPedidoConfere(email: string, canal: string, headers: any, corpo: any, query: any, segredo: string): boolean {
  return tokensDoPedido(headers, corpo, query).some((t) => tokenConfere(email, canal, t, segredo));
}

export interface LeadExterno {
  nome: string;
  contato: string;
  emailLead: string;
  texto: string;
  interesse: string;
  extId: string;
}

const txt = (v: any, max: number): string => String(v == null ? "" : v).trim().slice(0, max);
const pega = (o: any, chaves: string[], max: number): string => {
  for (const c of chaves) { const v = txt(o && o[c], max); if (v) return v; }
  return "";
};

/**
 * Pura, testável: lê o lead de um payload externo realista.
 * Aceita os formatos comuns: campos soltos (nome/telefone/mensagem),
 * aninhados em lead/contato/data, e os nomes em inglês das
 * ferramentas de automação (name/phone/message/username).
 */
export function parsearLeadExterno(corpo: any): LeadExterno {
  const raiz = corpo && typeof corpo === "object" ? corpo : {};
  const dentro = (raiz.lead && typeof raiz.lead === "object" && raiz.lead) || (raiz.contato && typeof raiz.contato === "object" && raiz.contato) || (raiz.data && typeof raiz.data === "object" && raiz.data) || (raiz.contact && typeof raiz.contact === "object" && raiz.contact) || {};
  const o: any = { ...raiz, ...dentro };
  const nome = pega(o, ["nome", "name", "nome_completo", "full_name", "cliente", "username", "instagram", "usuario"], 80);
  const fone = pega(o, ["telefone", "phone", "celular", "whatsapp", "phone_number", "numero", "contato_telefone"], 30).replace(/[^\d+]/g, "");
  const emailLead = pega(o, ["email_lead", "emailLead", "email_cliente", "lead_email"], 120);
  const mensagem = pega(o, ["mensagem", "message", "texto", "text", "ultima_mensagem", "last_message", "resposta"], 800);
  const interesse = pega(o, ["interesse", "etiqueta", "tag", "tags", "assunto", "subject", "produto", "imovel", "property"], 120);
  const origemDetalhe = pega(o, ["origem", "source", "canal_origem", "campanha", "campaign", "post", "anuncio"], 120);
  const extId = pega(o, ["id", "lead_id", "contact_id", "conversa_id", "conversation_id", "evento_id", "event_id"], 80);
  const partes: string[] = [];
  if (mensagem) partes.push(mensagem);
  if (interesse) partes.push("Interesse: " + interesse);
  if (origemDetalhe) partes.push("Veio de: " + origemDetalhe);
  if (emailLead) partes.push(emailLead);
  const texto = (partes.join(" · ") || "Lead novo chegou pela integração.").slice(0, 1000);
  return { nome, contato: fone || emailLead, emailLead, texto, interesse, extId };
}

/** Pura, testável: canal da caixa para cada entrada externa. */
export function canalDaCaixa(canal: string): string {
  if (canal === "bolten") return "bolten";
  if (canal === "instagram-automacao") return "instagram";
  return "";
}

/** Pura, testável: temperatura simples pelo interesse declarado. */
export function temperaturaLeadExterno(lead: LeadExterno): string {
  const t = (lead.texto + " " + lead.interesse).toLowerCase();
  if (/agendar|visita|comprar|quero|preço|preco|valor|detalhes/.test(t)) return "QUENTE";
  return "";
}
