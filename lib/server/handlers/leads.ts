/**
 * /api/leads — caixa de leads unificada (sessão).
 * - { action: "listar" } → itens de todas as origens (Meta, Instagram,
 *   WhatsApp, Google, agendamento), do mais novo para o mais antigo, com
 *   origem, hora, temperatura e próxima ação. Reservas da página pública
 *   entram como itens de agendamento.
 * - { action: "processar", seq } → marca o item como tratado (a trava usa
 *   o registro de alertas da conta; o evento continua guardado).
 * - { action: "salvar-google-local", accountId, locationId, titulo } →
 *   guarda o perfil do Google escolhido, para a vigia de avaliações novas.
 * Só leitura e marcação: responder continua sendo aprovação do dono.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore } from "../store";
import { montarItemCaixa, type LeadCaixa } from "../leads";

const ORIGENS_CAIXA = ["meta", "instagram", "whatsapp", "google", "agendamento", "bolten"];

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const st = getStore();
    const action = String(req.body?.action || "");

    if (action === "listar") {
      const email = String(u.email || "").toLowerCase();
      const porDono = await st.listarEventos(u.id, 0, 400).catch(() => []);
      const porEmail = await st.listarEventos(email, 0, 200).catch(() => []);
      const eventos = [...porDono.map((e) => ({ ...e, dono: u.id })), ...porEmail.map((e) => ({ ...e, dono: email }))];
      const entradas = eventos.filter((e) => e.direcao === "in" && ORIGENS_CAIXA.includes(String(e.canal || "")));
      const itens: LeadCaixa[] = [];
      for (const e of entradas.slice(-160)) {
        const processado = await st.jaAlertado(e.dono, "inbox:done:" + e.seq).catch(() => false);
        itens.push(montarItemCaixa(e, processado));
      }
      try {
        const reservas = await st.listarReservasPublicas(String(u.email || "").toLowerCase());
        for (const r of reservas) {
          itens.push({
            seq: 0,
            dono: email,
            origem: "agendamento",
            tipo: "reserva",
            nome: r.nome || "",
            contato: r.tel || "",
            texto: "Agendou para " + r.data + " às " + r.hora + (r.servico ? " (" + r.servico + ")" : "") + " pela página pública.",
            ts: r.created_at || new Date().toISOString(),
            temperatura: "",
            proximaAcao: "confirmar-horario",
            processado: false,
            extId: "",
            virarLead: false,
          });
        }
      } catch {}
      itens.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
      const pendentes = itens.filter((i) => !i.processado).length;
      return res.status(200).json({ ok: true, itens: itens.slice(0, 120), pendentes });
    }
    if (action === "processar") {
      const seq = Math.floor(Number(req.body?.seq) || 0);
      if (!seq) return res.status(400).json({ error: "item inválido" });
      const email = String(u.email || "").toLowerCase();
      const dono = String(req.body?.dono || "") === email ? email : u.id;
      await st.marcarAlerta(dono, "inbox:done:" + seq);
      return res.status(200).json({ ok: true });
    }
    if (action === "salvar-google-local") {
      const accountId = String(req.body?.accountId || "").trim().slice(0, 64);
      const locationId = String(req.body?.locationId || "").trim().slice(0, 64);
      if (!accountId || !locationId) return res.status(400).json({ error: "escolha o perfil da empresa" });
      await st.salvarGoogleLocal({ email: String(u.email || "").toLowerCase(), accountId, locationId, titulo: String(req.body?.titulo || "").slice(0, 120) || null });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(503).json({ error: "caixa_indisponivel" });
  }
}
