/**
 * /api/meta-leads — leads de anúncios da Meta (Facebook e Instagram).
 *
 * Webhook (a Meta chama):
 * - GET  ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
 *   Verifica com o token da conta: a URL de configuração carrega
 *   ?u=<dono>&t=<token do dono>, e o hub.verify_token esperado é esse
 *   mesmo token. Sem dono na URL, vale META_LEADS_VERIFY_TOKEN do servidor.
 * - POST: valida X-Hub-Signature-256 com META_APP_SECRET (corpo bruto).
 *   Sem o segredo no servidor, aceita só com o token do dono válido na URL
 *   (modo guiado de configuração) e registra o lead com o que tem.
 *   O dono é resolvido pela página (elite_meta_paginas), pelo dono da URL
 *   ou pela conta do Instagram vinculada. Sem vínculo, o evento é descartado.
 *   Os detalhes (nome, telefone, respostas) vêm da Graph API com o token
 *   da página guardado no servidor; sem token, o lead entra com o ID e a
 *   tela mostra que os detalhes chegam quando a página for conectada.
 *
 * Configuração (sessão do dono):
 * - { action: "status" } → URL do webhook, token de verificação da conta,
 *   páginas conectadas e o que já está ligado (só booleans).
 * - { action: "salvar-pagina", pageId, nome, accessToken } → conecta a página.
 * - { action: "remover-pagina", pageId } → desconecta.
 * O token da página nunca volta para o navegador.
 */
import { assinaturaMetaValida, tokenValido, tokenWebhook, usuarioDaSessao } from "../auth";
import { baseUrlPublica, corpoBruto, cors, header, param, type Req, type Res } from "../http";
import { getStore } from "../store";
import { buscarDetalhesLeadMeta, parsearMetaLeadgen } from "../leads";
import { analisarLead } from "../../governance-engine";
import { avisarDono } from "../avisos";
import { notificarGestor } from "../notify";

function donoDaUrl(req: Req): string {
  const u = param(req, "u");
  const t = param(req, "t");
  return u && tokenValido(u, t) ? u : "";
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  try {
    // A verificação do webhook responde sem tocar o armazenamento: a Meta
    // precisa do 200/403 mesmo com o banco ainda não ligado no servidor.
    if (req.method === "GET") {
      if (param(req, "hub.mode") !== "subscribe") return res.status(400).json({ error: "verificação inválida" });
      const enviado = param(req, "hub.verify_token");
      const dono = donoDaUrl(req);
      const esperado = dono ? tokenWebhook(dono) : String(process.env.META_LEADS_VERIFY_TOKEN || "");
      const ok = !!esperado && enviado === esperado;
      return ok ? res.status(200).send(param(req, "hub.challenge")) : res.status(403).json({ error: "verificação negada" });
    }
    const st = getStore();
    if (req.method === "POST" && String(req.body?.action || "") && header(req, "authorization")) {
      // Ações de configuração com sessão (o webhook da Meta não manda Authorization).
      const u = await usuarioDaSessao(req);
      if (!u) return res.status(401).json({ error: "sessão inválida" });
      const email = String(u.email || "").toLowerCase();
      const action = String(req.body?.action || "");
      if (action === "status") {
        const base = baseUrlPublica(req);
        const paginas = await st.listarMetaPaginas(email).catch(() => []);
        return res.status(200).json({
          ok: true,
          webhookUrl: base + "/api/meta-leads?u=" + encodeURIComponent(u.id) + "&t=" + tokenWebhook(u.id),
          verifyToken: tokenWebhook(u.id),
          assinaturaLigada: !!process.env.META_APP_SECRET,
          paginas: paginas.map((p) => ({ pageId: p.pageId, nome: p.nome || "", comToken: !!p.accessToken })),
        });
      }
      if (action === "salvar-pagina") {
        const pageId = String(req.body?.pageId || "").replace(/\D/g, "").slice(0, 32);
        if (!pageId) return res.status(400).json({ error: "informe o ID da página" });
        const existente = await st.donoMetaPagina(pageId).catch(() => null);
        if (existente && existente.email.toLowerCase() !== email) return res.status(409).json({ error: "essa página já está conectada a outra conta" });
        await st.salvarMetaPagina({ pageId, owner: u.id, email, nome: String(req.body?.nome || "").slice(0, 80) || null, accessToken: String(req.body?.accessToken || "").trim().slice(0, 500) || (existente ? existente.accessToken : null) });
        return res.status(200).json({ ok: true });
      }
      if (action === "remover-pagina") {
        const pageId = String(req.body?.pageId || "").replace(/\D/g, "").slice(0, 32);
        if (!pageId) return res.status(400).json({ error: "página não informada" });
        await st.removerMetaPagina(email, pageId);
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: "ação desconhecida" });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });

    // Webhook da Meta: corpo bruto para a assinatura.
    const bruto = await corpoBruto(req);
    const donoUrl = donoDaUrl(req);
    const assinaturaOk = assinaturaMetaValida(bruto, header(req, "x-hub-signature-256"));
    if (!assinaturaOk && !donoUrl) return res.status(401).json({ error: "assinatura inválida" });
    let corpo: any = {};
    try { corpo = JSON.parse(bruto || "{}"); } catch { return res.status(400).json({ error: "corpo inválido" }); }
    const leads = parsearMetaLeadgen(corpo);
    for (const lead of leads) {
      let dono = donoUrl;
      let tokenPagina = "";
      const pagina = lead.pageId ? await st.donoMetaPagina(lead.pageId).catch(() => null) : null;
      if (pagina) { dono = pagina.owner; tokenPagina = String(pagina.accessToken || ""); }
      if (!dono && lead.pageId) dono = (await st.donoInstagram(lead.pageId).catch(() => null)) || "";
      if (!dono) continue;
      const detalhes = tokenPagina ? await buscarDetalhesLeadMeta(lead.leadgenId, tokenPagina) : null;
      const nome = detalhes ? detalhes.nome : "";
      const contato = detalhes ? (detalhes.telefone || detalhes.email) : "lead:" + lead.leadgenId;
      const texto = detalhes ? detalhes.texto : "Lead novo do anúncio. Conecte a página em O que está ligado para os dados do formulário chegarem completos.";
      const analise = await analisarLead({ nome, canal: "meta", agora: lead.criadoEm, historico: [{ direcao: "in", texto, ts: lead.criadoEm }] }, { openaiApiKey: process.env.OPENAI_API_KEY, modelo: process.env.OPENAI_MODEL });
      await st.salvarEvento({ owner: dono, canal: "meta", tipo: "lead", direcao: "in", nome, contato, texto, ts: lead.criadoEm, extId: "meta:" + lead.leadgenId, temperatura: analise.temperatura });
      const quente = analise.temperatura === "QUENTE";
      await avisarDono(dono, quente ? "lead-quente" : "lead-novo", quente ? "Lead quente do anúncio" : "Lead novo do anúncio", (nome || "Um contato novo") + " acabou de preencher o formulário. " + analise.diagnostico, "/").catch(() => {});
      if (quente) {
        const chave = "hot:meta:" + lead.leadgenId;
        if (!(await st.jaAlertado(dono, chave).catch(() => false)) && (await notificarGestor(dono, `Lead quente do anúncio Meta: ${nome || contato}. ${analise.diagnostico} Prazo: ${analise.followUp.rotulo}.`))) await st.marcarAlerta(dono, chave).catch(() => {});
      }
    }
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ error: "falha ao processar" });
  }
}
