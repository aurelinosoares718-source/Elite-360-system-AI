/**
 * /api/agendamento — página pública de agendamento (padrão Cal.diy, nativo).
 *
 * - GET  ?slug=<endereco>                 → página pública: empresa, serviços e horários livres.
 * - POST { action: "reservar", slug, nome, tel, servico, data, hora }
 *        → reserva pública; o servidor confere o horário livre (expediente da
 *          vitrine + ocupados + reservas pendentes) e recusa duplicidade.
 * - POST { action: "publicar", slug, vitrine, publicado }  (sessão) → publica/atualiza a vitrine.
 * - GET  ?action=reservas                 (sessão) → reservas novas do dono.
 * - POST { action: "processar", id }      (sessão) → marca a reserva como processada.
 *
 * A página pública mostra só nome da empresa, serviços e horários livres:
 * nunca expõe dados de outros clientes. A reserva vira agenda + lead quando
 * o dono abre o sistema. Sem as tabelas (api/agendamento-publico.sql), as
 * respostas são honestas (503) e o front mostra o benefício em breve.
 */
import { usuarioDaSessao } from "../auth";
import { param, type Req, type Res } from "../http";
import { getStore } from "../store";
import { avisar } from "../avisos";

const hojeISO = (): string => new Date().toISOString().slice(0, 10);
const somaDias = (iso: string, n: number): string => {
  const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n);
  return d.toISOString().slice(0, 10);
};
const SLUG_OK = /^[a-z0-9-]{2,40}$/;

/** Horários livres de um dia a partir do expediente e dos ocupados. Pura, testável. */
export function horariosLivresServidor(expediente: any, ocupados: Record<string, string[]>, dataISO: string, hoje: string, horaAgora = ""): string[] {
  const exp = expediente || {};
  const dias: number[] = Array.isArray(exp.dias) && exp.dias.length ? exp.dias.map(Number) : [1, 2, 3, 4, 5];
  const d = new Date(Number(dataISO.slice(0, 4)), Number(dataISO.slice(5, 7)) - 1, Number(dataISO.slice(8, 10)));
  if (!dias.includes(d.getDay())) return [];
  const hIni = Number(String(exp.ini || "09:00").slice(0, 2)) || 9;
  const hFim = Number(String(exp.fim || "18:00").slice(0, 2)) || 18;
  const ocup = new Set((ocupados?.[dataISO] || []).map((x) => String(x).slice(0, 5)));
  const slots: string[] = [];
  for (let hh = hIni; hh < hFim; hh++) {
    const hora = String(hh).padStart(2, "0") + ":00";
    if (ocup.has(hora)) continue;
    if (dataISO === hoje && horaAgora && hora <= horaAgora) continue;
    slots.push(hora);
  }
  return slots;
}

/** A reserva cabe? Confere janela de 14 dias, expediente e duplicidade. Pura, testável. */
export function reservaCabe(vitrine: any, reservasPendentes: { data: string; hora: string }[], dataISO: string, hora: string, hoje: string): boolean {
  if (!dataISO || dataISO < hoje || dataISO > somaDias(hoje, 14)) return false;
  const ocupados: Record<string, string[]> = { ...((vitrine && vitrine.ocupados) || {}) };
  (reservasPendentes || []).forEach((r) => { (ocupados[r.data] = ocupados[r.data] || []).push(String(r.hora).slice(0, 5)); });
  return horariosLivresServidor(vitrine?.expediente, ocupados, dataISO, hoje, "").includes(String(hora || "").slice(0, 5));
}

export default async function handler(req: Req, res: Res) {
  const store = getStore();
  const hoje = hojeISO();
  try {
    if (req.method === "GET" && param(req, "action") === "reservas") {
      const u = await usuarioDaSessao(req);
      if (!u) return res.status(401).json({ error: "sessão inválida" });
      const reservas = await store.listarReservasPublicas(u.email);
      return res.status(200).json({ reservas });
    }
    if (req.method === "GET") {
      const slug = param(req, "slug").toLowerCase();
      if (!SLUG_OK.test(slug)) return res.status(400).json({ error: "endereço inválido" });
      const pagina = await store.obterPaginaAgendamento(slug);
      if (!pagina || !pagina.publicado) return res.status(404).json({ error: "página não encontrada" });
      const v: any = pagina.vitrine || {};
      const pendentes = await store.listarReservasPublicas(pagina.email);
      const ocupados: Record<string, string[]> = { ...(v.ocupados || {}) };
      pendentes.filter((r) => r.slug === slug).forEach((r) => { (ocupados[r.data] = ocupados[r.data] || []).push(String(r.hora).slice(0, 5)); });
      const dias = Array.from({ length: 7 }, (_, i) => {
        const data = somaDias(hoje, i);
        return { data, horarios: horariosLivresServidor(v.expediente, ocupados, data, hoje, "") };
      }).filter((d) => d.horarios.length > 0);
      return res.status(200).json({ empresa: String(v.empresa || ""), nicho: String(v.nicho || ""), servicos: Array.isArray(v.servicos) ? v.servicos : [], dias });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
    const b: any = req.body || {};
    if (b.action === "reservar") {
      const slug = String(b.slug || "").toLowerCase();
      if (!SLUG_OK.test(slug)) return res.status(400).json({ error: "endereço inválido" });
      const nome = String(b.nome || "").trim().slice(0, 80);
      const tel = String(b.tel || "").replace(/\D/g, "").slice(0, 15);
      const data = String(b.data || "").slice(0, 10);
      const hora = String(b.hora || "").slice(0, 5);
      if (!nome || !data || !hora) return res.status(400).json({ error: "preencha nome, dia e horário" });
      const pagina = await store.obterPaginaAgendamento(slug);
      if (!pagina || !pagina.publicado) return res.status(404).json({ error: "página não encontrada" });
      const pendentes = (await store.listarReservasPublicas(pagina.email)).filter((r) => r.slug === slug);
      if (!reservaCabe(pagina.vitrine, pendentes, data, hora, hoje)) return res.status(409).json({ error: "esse horário acabou de ser ocupado; escolha outro" });
      await store.criarReservaPublica({ slug, nome, tel, servico: String(b.servico || "").slice(0, 80), data, hora });
      await avisar(pagina.email, "agendamento", "Novo agendamento", nome + " agendou para " + data.split("-").reverse().join("/") + " às " + hora + " pela página pública.", "/").catch(() => {});
      return res.status(200).json({ ok: true });
    }
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    if (b.action === "publicar") {
      const slug = String(b.slug || "").toLowerCase();
      if (!SLUG_OK.test(slug)) return res.status(400).json({ error: "endereço inválido: use letras minúsculas, números e hífen" });
      const existente = await store.obterPaginaAgendamento(slug);
      if (existente && existente.email.toLowerCase() !== u.email.toLowerCase()) return res.status(409).json({ error: "esse endereço já está em uso; escolha outro" });
      const vitrine = b.vitrine && typeof b.vitrine === "object" ? b.vitrine : {};
      await store.salvarPaginaAgendamento({ slug, email: u.email, vitrine, publicado: b.publicado !== false });
      return res.status(200).json({ ok: true, slug });
    }
    if (b.action === "processar") {
      const id = Number(b.id) || 0;
      if (!id) return res.status(400).json({ error: "reserva inválida" });
      const minhas = await store.listarReservasPublicas(u.email);
      if (!minhas.some((r) => r.id === id)) return res.status(404).json({ error: "reserva não encontrada" });
      await store.marcarReservaProcessada(id);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(503).json({ error: "agendamento_indisponivel" });
  }
}
