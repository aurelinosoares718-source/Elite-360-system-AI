/**
 * Caixa de leads: toda origem (Meta Lead Ads, Instagram, WhatsApp,
 * avaliações do Google e página de agendamento) cai no mesmo formato,
 * com origem, hora, temperatura e próxima ação. A próxima ação é uma
 * chave curta; a tela traduz para a linguagem do nicho do cliente.
 * Nada aqui envia mensagem: responder continua sendo aprovação do dono.
 */
import { eventoViraLead } from "./leads-externos";
import { classificarPorRegras } from "../governance-engine";

export type OrigemLead = "meta" | "instagram" | "whatsapp" | "google" | "agendamento";

export interface LeadCaixa {
  seq: number;
  dono: string;
  origem: OrigemLead | string;
  tipo: string;
  nome: string;
  contato: string;
  texto: string;
  ts: string;
  temperatura: string;
  proximaAcao: string;
  processado: boolean;
  extId: string;
  virarLead: boolean;
}

/** Pura, testável: próxima ação sugerida para um item da caixa. */
export function proximaAcaoLead(origem: string, tipo: string, temperatura: string): string {
  if (origem === "google" || tipo === "avaliacao") return "responder-avaliacao";
  if (origem === "agendamento" || tipo === "reserva") return "confirmar-horario";
  if (temperatura === "QUENTE") return "responder-agora";
  if (temperatura === "SOCIAL") return "responder-cordial";
  if (temperatura === "MORNO") return "responder-hoje";
  if (tipo === "lead" || temperatura === "NOVO") return "primeiro-contato";
  return "responder";
}

/** Pura, testável: rótulo da origem para a caixa de entrada. */
export function rotuloOrigem(origem: string): string {
  const mapa: Record<string, string> = {
    meta: "Anúncio Meta",
    instagram: "Instagram",
    whatsapp: "WhatsApp",
    bolten: "CRM (WhatsApp)",
    google: "Avaliação do Google",
    agendamento: "Página de agendamento",
  };
  return mapa[String(origem || "").toLowerCase()] || "Contato";
}

export interface MetaLeadBruto {
  leadgenId: string;
  pageId: string;
  formId: string;
  criadoEm: string;
}

/** Pura, testável: extrai os eventos leadgen de um webhook da Meta. */
export function parsearMetaLeadgen(corpo: any): MetaLeadBruto[] {
  const saida: MetaLeadBruto[] = [];
  for (const entry of Array.isArray(corpo?.entry) ? corpo.entry : []) {
    const pageId = String(entry?.id || "");
    for (const mudanca of Array.isArray(entry?.changes) ? entry.changes : []) {
      if (mudanca?.field !== "leadgen" || !mudanca?.value) continue;
      const v = mudanca.value;
      const leadgenId = String(v.leadgen_id || "");
      if (!leadgenId) continue;
      saida.push({
        leadgenId,
        pageId: String(v.page_id || pageId || ""),
        formId: String(v.form_id || ""),
        criadoEm: v.created_time ? new Date(Number(v.created_time) * 1000).toISOString() : new Date().toISOString(),
      });
    }
  }
  return saida;
}

export interface CamposLead {
  nome: string;
  email: string;
  telefone: string;
  texto: string;
}

/** Pura, testável: lê o field_data de um lead da Meta (nome, contato e respostas). */
export function parsearCamposLead(fieldData: any): CamposLead {
  const campos: Record<string, string> = {};
  for (const f of Array.isArray(fieldData) ? fieldData : []) {
    const nome = String(f?.name || "").toLowerCase();
    const valor = Array.isArray(f?.values) ? f.values.map((x: any) => String(x || "")).join(", ") : String(f?.value || "");
    if (nome) campos[nome] = valor.trim();
  }
  const pega = (...chaves: string[]): string => {
    for (const c of chaves) if (campos[c]) return campos[c];
    return "";
  };
  const nome = pega("full_name", "nome_completo", "nome", "name").slice(0, 80);
  const email = pega("email", "e-mail", "email_address").slice(0, 120);
  const telefone = pega("phone_number", "telefone", "celular", "whatsapp", "phone").replace(/\D/g, "").slice(0, 15);
  const extras = Object.entries(campos)
    .filter(([k]) => !["full_name", "nome_completo", "nome", "name", "email", "e-mail", "email_address", "phone_number", "telefone", "celular", "whatsapp", "phone"].includes(k))
    .map(([k, v]) => k + ": " + v)
    .join(" · ")
    .slice(0, 600);
  const texto = ("Lead do anúncio" + (extras ? " · " + extras : "") + (email ? " · " + email : "")).slice(0, 1000);
  return { nome, email, telefone, texto };
}

/**
 * Busca os detalhes do lead na Graph API com o token da página guardado
 * no servidor. Sem token ou sem resposta, devolve null e o chamador
 * registra o lead com o que tem (nunca inventa dado).
 */
export async function buscarDetalhesLeadMeta(leadgenId: string, tokenPagina: string, fetchImpl?: (url: string, init: any) => Promise<any>): Promise<CamposLead | null> {
  if (!leadgenId || !tokenPagina) return null;
  const f = fetchImpl || fetch;
  try {
    const r = await f("https://graph.facebook.com/v21.0/" + encodeURIComponent(leadgenId) + "?fields=field_data,created_time&access_token=" + encodeURIComponent(tokenPagina), { method: "GET" });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok || !Array.isArray(j.field_data)) return null;
    return parsearCamposLead(j.field_data);
  } catch {
    return null;
  }
}

/** Pura, testável: monta o item da caixa a partir de um evento guardado. */
export function montarItemCaixa(e: { seq: number; dono?: string; canal: string; tipo: string; nome: string; contato: string; texto: string; ts: string; temperatura?: string; extId?: string }, processado: boolean): LeadCaixa {
  const origem = String(e.canal || "");
  // Temperatura recalculada da intenção do texto (7800): evento antigo
  // gravado com a regra velha não continua quente sem sinal de compra.
  const temperatura = e.tipo === "avaliacao" || e.tipo === "reserva"
    ? (e.temperatura || "")
    : classificarPorRegras({ historico: [{ direcao: "in", texto: e.texto || "", ts: e.ts }], agora: e.ts }).temperatura;
  return {
    seq: e.seq,
    dono: String(e.dono || ""),
    origem,
    tipo: e.tipo,
    nome: e.nome || "",
    contato: e.contato || "",
    texto: e.texto || "",
    ts: e.ts,
    temperatura,
    proximaAcao: proximaAcaoLead(origem, e.tipo, temperatura),
    processado,
    extId: String(e.extId || ""),
    // 6700: aviso externo novo vira lead no CRM sozinho; evento de
    // teste anterior à correção fica só como histórico na caixa.
    virarLead: eventoViraLead({ tipo: e.tipo, direcao: "in", ts: e.ts, nome: e.nome, contato: e.contato }),
  };
}
