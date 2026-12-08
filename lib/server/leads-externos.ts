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

/** Pura, testável: temperatura simples pelo interesse declarado. */
export function temperaturaLeadExterno(lead: LeadExterno): string {
  const t = (lead.texto + " " + lead.interesse).toLowerCase();
  if (/agendar|visita|comprar|quero|preço|preco|valor|detalhes/.test(t)) return "QUENTE";
  return "";
}
