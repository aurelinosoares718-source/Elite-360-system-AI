/**
 * /api/agenda-hub: hub de agendas (parte 4).
 * - GET ?action=status (sessão): diz quais integrações de agenda estão
 *   ligadas para a conta (Google Agenda pelo token guardado; agendador
 *   externo e chamadas de vídeo chegam com as chaves do provedor).
 * - POST { action: "importar-ics", ics } (sessão): lê o arquivo .ics
 *   colado pelo cliente, guarda os compromissos isolados por conta e
 *   devolve a lista normalizada para o front somar à agenda local.
 * - POST { action: "webhook-agendador", token, eventos } (sem sessão):
 *   recebe reservas do agendador externo do cliente; só aceita com o
 *   token do servidor (AGENDA_HUB_TOKEN) e o e-mail da conta no corpo,
 *   no mesmo padrão fechado dos outros webhooks. Sem o token
 *   configurado, recusa tudo (falha fechada).
 * Nada é enviado para fora: o hub só recebe e organiza.
 */
import { usuarioDaSessao } from "../auth";
import { cors, param, type Req, type Res } from "../http";
import { getStore, type EventoAgendaHub } from "../store";

/** Pura, testável: lê um .ics e devolve os eventos normalizados. */
export function parseICSservidor(texto: unknown): { titulo: string; data: string; hora: string; extId: string }[] {
  const bruto = String(texto || "").replace(/\r\n[ \t]/g, "").replace(/\r/g, "\n");
  const blocos = bruto.split("BEGIN:VEVENT").slice(1);
  const eventos: { titulo: string; data: string; hora: string; extId: string }[] = [];
  for (const b of blocos.slice(0, 200)) {
    const pegar = (campo: string): string => {
      const m = new RegExp("^" + campo + "[^:\\n]*:([^\\n]*)", "im").exec(b);
      return m ? m[1].trim() : "";
    };
    const titulo = pegar("SUMMARY").replace(/\\,/g, ",").replace(/\\;/g, ";").slice(0, 160) || "Compromisso importado";
    const dt = pegar("DTSTART").replace(/[^0-9T]/g, "");
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(dt);
    if (!m) continue;
    eventos.push({ titulo, data: m[1] + "-" + m[2] + "-" + m[3], hora: m[4] ? m[4] + ":" + m[5] : "", extId: pegar("UID").slice(0, 120) });
  }
  return eventos;
}

/** Pura, testável: normaliza um evento vindo do agendador externo. */
export function normalizarEventoAgendador(e: unknown): { titulo: string; data: string; hora: string; extId: string } | null {
  if (!e || typeof e !== "object") return null;
  const o = e as Record<string, unknown>;
  const dataBruta = String(o.data || o.start || o.inicio || "");
  const m = /(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(dataBruta);
  if (!m) return null;
  return {
    titulo: String(o.titulo || o.title || o.nome || "Reserva do agendador").slice(0, 160),
    data: m[1] + "-" + m[2] + "-" + m[3],
    hora: m[4] ? m[4] + ":" + m[5] : String(o.hora || "").slice(0, 5),
    extId: String(o.id || o.uid || "").slice(0, 120),
  };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  try {
    const store = getStore();
    if (req.method === "GET" && param(req, "action") === "status") {
      const u = await usuarioDaSessao(req);
      if (!u) return res.status(401).json({ error: "sessão inválida" });
      const googleToken = await store.obterGoogleToken(u.email).catch(() => null);
      return res.status(200).json({ ok: true, google: !!googleToken, agendadorExterno: !!(process.env.AGENDA_HUB_TOKEN || ""), chamadasVideo: false });
    }
    if (req.method === "POST") {
      const action = String(req.body?.action || "");
      if (action === "webhook-agendador") {
        const token = process.env.AGENDA_HUB_TOKEN || "";
        const email = String(req.body?.email || "").trim().toLowerCase();
        if (!token || String(req.body?.token || "") !== token || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(401).json({ error: "não autorizado" });
        const brutos = Array.isArray(req.body?.eventos) ? req.body.eventos : [req.body?.evento];
        const eventos: EventoAgendaHub[] = brutos.map(normalizarEventoAgendador).filter(Boolean).map((e: any) => ({ email, titulo: e.titulo, data: e.data, hora: e.hora || null, origem: "Agendador externo", ext_id: e.extId || null }));
        const n = await store.salvarEventosAgendaHub(email, eventos);
        return res.status(200).json({ ok: true, recebidos: n });
      }
      const u = await usuarioDaSessao(req);
      if (!u) return res.status(401).json({ error: "sessão inválida" });
      if (action === "importar-ics") {
        const eventos = parseICSservidor(req.body?.ics);
        if (!eventos.length) return res.status(400).json({ error: "nenhum compromisso reconhecido no arquivo" });
        const linhas: EventoAgendaHub[] = eventos.map((e) => ({ email: u.email, titulo: e.titulo, data: e.data, hora: e.hora || null, origem: "Agenda importada", ext_id: e.extId || null }));
        const n = await store.salvarEventosAgendaHub(u.email, linhas);
        return res.status(200).json({ ok: true, importados: n, eventos });
      }
      if (action === "listar") {
        const eventos = await store.listarEventosAgendaHub(u.email);
        return res.status(200).json({ ok: true, eventos });
      }
      return res.status(400).json({ error: "ação inválida" });
    }
    return res.status(405).json({ error: "método não permitido" });
  } catch {
    return res.status(500).json({ error: "falha no hub de agendas" });
  }
}
