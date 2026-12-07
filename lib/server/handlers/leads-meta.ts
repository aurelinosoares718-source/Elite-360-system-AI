/**
 * /api/leads-meta: captação de leads dos formulários do Facebook e do
 * Instagram (parte 4).
 * - GET ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...:
 *   verificação do webhook da Meta. Só responde o challenge quando o
 *   token bate com META_LEADS_VERIFY_TOKEN do servidor (falha fechada).
 * - POST (webhook da Meta): recebe os avisos de lead novo (leadgen),
 *   valida a assinatura quando META_APP_SECRET está configurado,
 *   normaliza nome/telefone/e-mail quando o aviso traz os campos e
 *   guarda o lead isolado pela conta dona da página (?email= na URL do
 *   webhook, o mesmo padrão dos outros webhooks do sistema). Sem
 *   token de página não há como buscar os campos depois: o aviso
 *   guardado fica visível para o cliente importar o CSV do formulário.
 * - POST { action: "listar" } (sessão): lista os leads guardados da
 *   conta para o front somar ao CRM.
 * Nada é enviado para fora.
 */
import { assinaturaMetaValida, usuarioDaSessao } from "../auth";
import { corpoBruto, cors, header, param, type Req, type Res } from "../http";
import { getStore } from "../store";

/** Pura, testável: a verificação do webhook da Meta confere? */
export function verificarHubMeta(modo: unknown, token: unknown, esperado: string): boolean {
  return String(modo || "") === "subscribe" && !!esperado && String(token || "") === esperado;
}

/** Pura, testável: extrai os leads de um aviso da Meta (leadgen). */
export function normalizarAvisoLeadMeta(corpo: unknown): { nome: string; tel: string; contatoEmail: string; leadgenId: string; paginaId: string }[] {
  const leads: { nome: string; tel: string; contatoEmail: string; leadgenId: string; paginaId: string }[] = [];
  const entries = (corpo as any)?.entry;
  if (!Array.isArray(entries)) return leads;
  for (const entry of entries.slice(0, 20)) {
    const paginaId = String(entry?.id || "").slice(0, 40);
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const ch of changes.slice(0, 20)) {
      if (String(ch?.field || "") !== "leadgen") continue;
      const v = ch?.value || {};
      const campos: Record<string, string> = {};
      const fd = Array.isArray(v.field_data) ? v.field_data : [];
      for (const f of fd.slice(0, 20)) {
        const nome = String(f?.name || "").toLowerCase();
        const valor = Array.isArray(f?.values) ? String(f.values[0] || "") : "";
        if (nome) campos[nome] = valor.slice(0, 160);
      }
      leads.push({
        nome: (campos.full_name || campos.nome || campos.name || "").slice(0, 120),
        tel: (campos.phone_number || campos.telefone || campos.whatsapp || "").slice(0, 30),
        contatoEmail: (campos.email || campos.e_mail || "").slice(0, 160),
        leadgenId: String(v.leadgen_id || "").slice(0, 80),
        paginaId,
      });
    }
  }
  return leads;
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  try {
    if (req.method === "GET") {
      const esperado = process.env.META_LEADS_VERIFY_TOKEN || "";
      if (verificarHubMeta(param(req, "hub.mode"), param(req, "hub.verify_token"), esperado)) {
        return res.status(200).send(param(req, "hub.challenge"));
      }
      return res.status(403).json({ error: "verificação recusada" });
    }
    if (req.method === "POST") {
      const action = String(req.body?.action || "");
      if (action === "listar") {
        const u = await usuarioDaSessao(req);
        if (!u) return res.status(401).json({ error: "sessão inválida" });
        const leads = await getStore().listarLeadsMeta(u.email);
        return res.status(200).json({ ok: true, leads });
      }
      // Webhook da Meta (sem sessão): a conta dona vem no ?email= da URL
      // configurada na conta; a assinatura valida a origem.
      const email = param(req, "email").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: "conta não identificada" });
      const bruto = await corpoBruto(req);
      const assinatura = header(req, "x-hub-signature-256");
      if ((process.env.META_APP_SECRET || "") && !assinaturaMetaValida(bruto, assinatura)) return res.status(401).json({ error: "assinatura inválida" });
      let corpo: unknown = req.body;
      try { corpo = JSON.parse(bruto); } catch { corpo = req.body; }
      const leads = normalizarAvisoLeadMeta(corpo);
      const store = getStore();
      for (const l of leads) {
        await store.salvarLeadMeta({ email, nome: l.nome || "Lead do formulário", tel: l.tel || null, contato_email: l.contatoEmail || null, origem: "Formulário Meta", leadgen_id: l.leadgenId || null });
      }
      return res.status(200).json({ ok: true, recebidos: leads.length });
    }
    return res.status(405).json({ error: "método não permitido" });
  } catch {
    return res.status(500).json({ error: "falha na captação de leads" });
  }
}
