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
const ehObj = (v: any): boolean => !!v && typeof v === "object" && !Array.isArray(v);
/** Pura, testável: mapa de chaves em minúsculas de um objeto. */
const mapa = (o: any): Record<string, any> => {
  const m: Record<string, any> = {};
  if (ehObj(o)) for (const k of Object.keys(o)) m[k.toLowerCase()] = o[k];
  return m;
};
/** Pura, testável: primeiro valor de texto entre objetos e chaves (sem diferenciar maiúsculas). */
const buscar = (objetos: any[], chaves: string[], max: number): string => {
  for (const o of objetos) {
    const m = mapa(o);
    for (const c of chaves) { const v = txt(m[c.toLowerCase()], max); if (v) return v; }
  }
  return "";
};
/** Pura, testável: primeiro objeto aninhado entre chaves (sem diferenciar maiúsculas). */
const objetoEm = (o: any, chaves: string[]): any => {
  const m = mapa(o);
  for (const c of chaves) { const v = m[c.toLowerCase()]; if (ehObj(v)) return v; }
  return null;
};

/**
 * Pura, testável: lê o lead de um payload externo realista.
 * Aceita os formatos comuns: campos soltos (nome/telefone/mensagem),
 * aninhados em lead/contato/data, os nomes em inglês das
 * ferramentas de automação (name/phone/message/username) e o
 * formato real da Bolten (6200): o contato vem dentro da
 * oportunidade ("opportunity.Contato.Nome/Telefone") ou no evento
 * de contato criado, com maiúsculas e em português. Sem nome e
 * telefone o evento não vira lead na caixa, por isso a busca é
 * profunda e sem diferenciar maiúsculas.
 */
export function parsearLeadExterno(corpo: any): LeadExterno {
  const raiz = ehObj(corpo) ? corpo : {};
  const oportunidade = objetoEm(raiz, ["opportunity", "oportunidade", "deal", "negocio", "negócio"]);
  const dados = objetoEm(raiz, ["data", "dados", "payload", "evento", "event"]);
  const contatoRaiz = objetoEm(raiz, ["contato", "contact", "lead", "cliente", "customer", "person", "pessoa"]);
  const contatoOportunidade = oportunidade ? objetoEm(oportunidade, ["contato", "contact", "lead", "cliente", "customer", "person", "pessoa"]) : null;
  const contatoDados = dados ? objetoEm(dados, ["contato", "contact", "lead", "cliente", "customer", "person", "pessoa"]) : null;
  const oportunidadeDados = dados ? objetoEm(dados, ["opportunity", "oportunidade", "deal", "negocio", "negócio"]) : null;
  const contatoOportunidadeDados = oportunidadeDados ? objetoEm(oportunidadeDados, ["contato", "contact", "lead", "cliente", "customer", "person", "pessoa"]) : null;
  // Ordem: contato mais específico primeiro; raiz por último (na
  // raiz, "email" é a conta dona e "name" pode ser o evento).
  const contatos = [contatoOportunidade, contatoOportunidadeDados, contatoRaiz, contatoDados].filter(Boolean);
  const contextos = [...contatos, oportunidade, oportunidadeDados, dados, raiz].filter(Boolean);
  // Nome só do contato (ou solto na raiz): o "nome" da oportunidade
  // é o título do negócio e vai para o interesse, não para a pessoa.
  const nome = buscar([...contatos, dados, raiz].filter(Boolean), ["nome", "name", "nome_completo", "full_name", "fullname", "nome_contato", "contact_name", "cliente", "username", "instagram", "usuario"], 80);
  let fone = buscar(contextos, ["telefone", "phone", "celular", "whatsapp", "phone_number", "phonenumber", "numero", "contato_telefone", "telefone_contato", "mobile", "cellphone", "fone"], 30).replace(/[^\d+]/g, "");
  if (!fone) {
    // "contato" solto como texto com cara de telefone.
    const solto = buscar(contextos, ["contato", "contact"], 30).replace(/[^\d+]/g, "");
    if (solto.replace(/\D/g, "").length >= 8) fone = solto;
  }
  // E-mail do lead só dentro do contato (na raiz, email = conta).
  const emailLead = buscar(contatos, ["email", "e-mail", "mail"], 120) || buscar(contextos, ["email_lead", "emaillead", "email_cliente", "lead_email"], 120);
  const mensagem = buscar(contextos, ["mensagem", "message", "texto", "text", "ultima_mensagem", "last_message", "resposta", "descricao", "description", "observacao", "observação", "obs", "notas", "notes", "note"], 800);
  const interesse = buscar([oportunidade, oportunidadeDados].filter(Boolean), ["titulo", "title", "nome", "name", "nome_oportunidade", "opportunity_name"], 120) || buscar(contextos, ["interesse", "etiqueta", "tag", "tags", "assunto", "subject", "produto", "imovel", "property", "etapa", "stage", "funil", "pipeline"], 120);
  const origemDetalhe = buscar(contextos, ["origem", "source", "canal_origem", "campanha", "campaign", "post", "anuncio"], 120);
  const extId = buscar(contextos, ["id", "lead_id", "contact_id", "id_contato", "opportunity_id", "id_oportunidade", "conversa_id", "conversation_id", "evento_id", "event_id"], 80);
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

/** Pura, testável: temperatura pela intenção da mensagem (mesma regra do motor de governança). */
export function temperaturaLeadExterno(lead: LeadExterno): string {
  const t = (lead.texto + " " + lead.interesse).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/\b(sem interesse|nao tenho interesse|nao quero|cancel\w*|pare de|nao me chame)\b/.test(t)) return "FRIO";
  if (/\b(preco|precos|valor|valores|quanto (custa|fica|e|sai|cobra)|orcamento|investimento|agendar|agendamento|marcar|reservar|visita|consulta|reuniao|disponivel|disponibilidade|tem vaga|tem horario|encaixe|qual (o|e o) (preco|valor|prazo)|prazo de (entrega|execucao)|pix|cartao|parcel\w*|boleto|quero (fechar|contratar|comprar|agendar|marcar|reservar|comecar)|contratar|comprar|urgente|o quanto antes)\b/.test(t)) return "QUENTE";
  if (/\b(como funciona|informacao|informacoes|detalhes|saber mais|me explica|duvida|duvidas|o que inclui|vou pensar|talvez|comparar)\b/.test(t)) return "MORNO";
  if (/\b(oracao|oracoes|amem|abencoe|abencoado|abencoada|versiculo|salmo|corrente|repasse|feliz aniversario|parabens|palavra do dia|devocional|igreja|missa|culto|bom dia|boa tarde|boa noite|boa semana|otimo dia)\b/.test(t)) return "SOCIAL";
  return "";
}

// ===== Evento recebido vira lead no CRM (6700) =====
// Diagnóstico ao vivo (2026-12-08): o aviso entregava, o evento
// gravava com nome e telefone e o cartão contava os recebidos, mas
// a lista de Leads seguia vazia: ninguém transformava o evento em
// lead do CRM. A partir daqui, aviso válido cria o lead na conta
// dona (no servidor, na hora) e a sincronização da tela traz o
// mesmo lead sem duplicar. Eventos de teste anteriores a esta
// correção ficam só como histórico e não viram lead sozinhos.
export const VIRAR_LEAD_DESDE = "2026-12-08T16:20:00.000Z";

/** Pura, testável: este evento deve virar lead automaticamente? */
export function eventoViraLead(e: { tipo?: string; direcao?: string; ts?: string; nome?: string; contato?: string }): boolean {
  if (!e || e.direcao !== "in") return false;
  if (!String(e.tipo || "").startsWith("externo")) return false;
  if (String(e.ts || "") < VIRAR_LEAD_DESDE) return false;
  return !!(String(e.nome || "").trim() || String(e.contato || "").trim());
}

/** Pura, testável: origem do lead recebido, pelo canal real. */
export function origemLeadRecebido(canal: string, texto: string): string {
  const c = String(canal || "").toLowerCase();
  if (c === "bolten") return /whats|wpp|zap/i.test(String(texto || "")) ? "WhatsApp" : "CRM";
  if (c === "instagram-automacao" || c === "instagram") return "Instagram";
  return "";
}

/** Pura, testável: chave de contato (telefone só dígitos ou e-mail). */
export function chaveContatoRecebido(contato: string): string {
  const t = String(contato || "").trim().toLowerCase();
  const dg = t.replace(/\D/g, "");
  return dg.length >= 8 ? dg : t;
}

/** Pura, testável: referência estável do lead recebido (dedupe). */
export function refLeadRecebido(canal: string, lead: LeadExterno): string {
  const c = String(canal || "").toLowerCase();
  if (lead.extId) return c + ":" + lead.extId;
  const chave = chaveContatoRecebido(lead.contato || lead.emailLead || lead.nome);
  return c + ":" + chave;
}

export interface LeadRecebidoCRM {
  id: string;
  nome: string;
  tel: string;
  email: string;
  serv: string;
  msg: string;
  data: string;
  convertido: boolean;
  origem: string;
  etapaGuiada: string;
  ultimaInteracao: string;
  chegouEm: string;
  extRef: string;
  historico: { data: string; texto: string }[];
}

/** Pura, testável: monta o lead do CRM a partir do aviso recebido. */
export function montarLeadRecebido(lead: LeadExterno, canal: string, ts: string): LeadRecebidoCRM {
  const quando = ts || new Date().toISOString();
  const data = quando.slice(0, 10);
  const ref = refLeadRecebido(canal, lead);
  const contatoEhEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(lead.contato || ""));
  const email = lead.emailLead || (contatoEhEmail ? String(lead.contato || "") : "");
  const origem = origemLeadRecebido(canal, lead.texto);
  return {
    id: "ext-" + ref.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60),
    nome: lead.nome || lead.contato || "Contato",
    tel: contatoEhEmail ? "" : String(lead.contato || ""),
    email,
    serv: lead.interesse || "",
    msg: lead.texto || "",
    data,
    convertido: false,
    origem,
    etapaGuiada: "novo",
    ultimaInteracao: quando,
    chegouEm: quando,
    extRef: ref,
    historico: [{ data, texto: "Lead chegou pela integração" + (origem ? " (" + origem + ")" : "") + "." }],
  };
}

/**
 * Pura, testável: junta o lead recebido à lista do CRM sem
 * duplicar. Mesmo contato ou mesma referência atualiza o lead
 * existente (último contato, mensagem nova no histórico e origem
 * só se ainda não tiver); etapa, venda e o resto ficam intactos.
 */
export function mesclarLeadRecebido(leads: any[], novo: LeadRecebidoCRM): { leads: any[]; criado: boolean; leadId: string } {
  const lista = Array.isArray(leads) ? leads : [];
  const chaveNova = chaveContatoRecebido(novo.tel || novo.email);
  const ex = lista.find((l) => l && (String(l.extRef || "") === novo.extRef || String(l.id || "") === novo.id
    || (chaveNova && (chaveContatoRecebido(l.tel || "") === chaveNova || (l.email && String(l.email).toLowerCase() === chaveNova)))));
  if (!ex) return { leads: [...lista, novo], criado: true, leadId: novo.id };
  const atualizado = lista.map((l) => {
    if (l !== ex) return l;
    const msgNova = novo.msg && novo.msg !== String(l.msg || "") ? novo.msg : String(l.msg || "");
    const historico = Array.isArray(l.historico) ? l.historico : [];
    const entrada = novo.msg && novo.msg !== String(l.msg || "") ? [{ data: novo.data, texto: "Novo contato chegou pela integração: " + novo.msg.slice(0, 200) }] : [];
    return {
      ...l,
      nome: String(l.nome || "").trim() ? l.nome : novo.nome,
      tel: String(l.tel || "").trim() ? l.tel : novo.tel,
      email: String(l.email || "").trim() ? l.email : novo.email,
      serv: String(l.serv || "").trim() ? l.serv : novo.serv,
      msg: msgNova,
      origem: String(l.origem || "").trim() ? l.origem : novo.origem,
      ultimaInteracao: novo.ultimaInteracao > String(l.ultimaInteracao || "") ? novo.ultimaInteracao : (l.ultimaInteracao || novo.ultimaInteracao),
      chegouEm: l.chegouEm || novo.chegouEm,
      extRef: l.extRef || novo.extRef,
      historico: [...historico, ...entrada],
    };
  });
  return { leads: atualizado, criado: false, leadId: String(ex.id || novo.id) };
}
