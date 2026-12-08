/**
 * /api/leads-externo — entrada de leads do CRM parceiro e das
 * automações de Direct (PR 57), com o e-mail como chave.
 *
 * - { action: "config" } (sessão) → endereço do webhook e token da
 *   conta para cada canal, com o estado honesto: "aguardando o
 *   primeiro lead" ou "recebendo" (com a data do último).
 * - POST público (webhook) com token válido → grava o lead na caixa
 *   da conta do e-mail informado, origem identificada. O e-mail da
 *   conta vem no corpo ("email") ou na URL (?email=). O mesmo token
 *   da conta é aceito em "x-elite-token", "x-api-key",
 *   "Authorization: Bearer <token>" ou no corpo ("token") (5600).
 * - { action: "testar" } (sessão) → confere se a entrada está aberta
 *   para a conta (segredo do servidor presente) sem criar lead.
 *
 * Nada aqui responde ao lead: responder continua sendo aprovação do
 * dono. Sem o segredo do servidor, a entrada fica fechada.
 */
import { usuarioDaSessao, usuarioDaSessaoLocal } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore } from "../store";
import { canalDaCaixa, montarLeadRecebido, parsearLeadExterno, segredoServidor, temperaturaLeadExterno, tokenConta, tokenPedidoConfere } from "../leads-externos";

const CANAIS = ["bolten", "instagram-automacao"];

function origemPublica(req: Req): string {
  const host = String((req.headers as any)?.host || "");
  const proto = String((req.headers as any)?.["x-forwarded-proto"] || "https");
  return host ? proto + "://" + host : "";
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  const segredo = segredoServidor();
  const action = String(req.body?.action || "");

  try {
    if (action === "config" || action === "testar") {
      // O token do cartao e amarrado ao e-mail real da conta. A sessao
      // da nuvem pode ser anonima (sem e-mail) ou nem existir; nesses
      // casos a sessao local assinada (5300) identifica a conta sem
      // depender da chave de servidor do Supabase.
      let u = await usuarioDaSessao(req);
      if (!u || String(u.email || "").startsWith("anon:")) u = usuarioDaSessaoLocal(req) || u;
      const email = String(u?.email || "").toLowerCase();
      if (!u || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(401).json({ error: "sessão inválida" });
      const base = origemPublica(req);
      // 5800: endereco e codigo da conta nunca dependem do banco.
      // Se a leitura dos eventos falhar ou demorar, o cartao recebe
      // endereco e codigo na hora; o estado "recebendo" se confirma
      // na proxima abertura. (Era isto que prendia o codigo: a
      // leitura lancava excecao e a config inteira caia.)
      let eventos: any[] = [];
      try {
        const st = getStore();
        eventos = await Promise.race([
          st.listarEventos(email, 0, 400).catch(() => []),
          new Promise<any[]>((res) => setTimeout(() => res([]), 2500)),
        ]);
      } catch { eventos = []; }
      const canais = CANAIS.map((canal) => {
        const caixa = canalDaCaixa(canal);
        const doCanal = eventos.filter((e) => e.canal === caixa && e.direcao === "in" && String(e.tipo || "").startsWith("externo"));
        const ultimo = doCanal.length ? doCanal[doCanal.length - 1].ts : "";
        return {
          canal,
          url: base + "/api/webhooks/" + canal + "?email=" + encodeURIComponent(email),
          token: segredo ? tokenConta(email, canal, segredo) : "",
          aberta: !!segredo,
          estado: !segredo ? "fechada" : doCanal.length ? "recebendo" : "aguardando",
          recebidos: doCanal.length,
          ultimoEm: ultimo,
        };
      });
      return res.status(200).json({ ok: true, email, canais });
    }

    // Webhook público: token por conta, e-mail como chave.
    const canal = String(req.body?.canal || (req.query as any)?.canal || "");
    const caixa = canalDaCaixa(canal);
    if (!caixa) return res.status(400).json({ error: "canal desconhecido" });
    const email = String(req.body?.email || (req.query as any)?.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: "e-mail da conta ausente" });
    // 5600: o mesmo token vale em x-elite-token, x-api-key ou
    // Authorization: Bearer (formatos que as ferramentas oferecem).
    // Token errado ou ausente: 401 e nada é gravado, como antes.
    if (!tokenPedidoConfere(email, canal, req.headers, req.body, req.query, segredo)) return res.status(401).json({ error: "token inválido" });
    const lead = parsearLeadExterno(req.body);
    const st = getStore();
    const ts = new Date().toISOString();
    await st.salvarEvento({
      owner: email,
      canal: caixa as any,
      tipo: "externo-" + canal,
      direcao: "in",
      nome: lead.nome,
      contato: lead.contato,
      texto: lead.texto,
      ts,
      extId: lead.extId ? canal + ":" + lead.extId : undefined,
      temperatura: temperaturaLeadExterno(lead) || undefined,
    });
    // 6700: o aviso válido cria o lead no CRM da conta na hora, com
    // nome, telefone, origem do canal e etapa inicial. Aviso
    // repetido atualiza o mesmo lead, nunca duplica. Se a criação
    // no servidor falhar, o evento já está guardado e a
    // sincronização da tela cria o mesmo lead sem duplicar.
    let leadCriado = false;
    if (lead.nome || lead.contato) {
      try { leadCriado = await st.criarLeadRecebido(email, montarLeadRecebido(lead, canal, ts)); } catch { leadCriado = false; }
    }
    return res.status(200).json({ ok: true, recebido: true, leadCriado });
  } catch {
    return res.status(503).json({ error: "entrada indisponível no momento" });
  }
}
