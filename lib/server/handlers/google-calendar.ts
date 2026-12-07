/**
 * POST /api/google-calendar — agenda do Google pela sessão do usuário.
 * Ações: { action: "list" | "create" }.
 * - list: { token?, calendarId } — próximos compromissos do calendário.
 * - create: { token?, calendarId, evento } — cria o compromisso no Google.
 * Conexão gratuita via OAuth (escopo calendar), sem processo de aprovação como
 * o do Google Business. A pessoa conecta a conta Google uma única vez (botão
 * "Conectar Google" na seção de avaliações) e o servidor renova o acesso
 * sozinho, por e-mail de login. O token colado (opção avançada) continua
 * valendo e tem prioridade. Cada chamada usa só a agenda da sessão: uma
 * empresa nunca lê ou escreve na agenda de outra.
 */
import { usuarioDaSessao } from "../auth";
import { resolverTokenGoogle } from "../google";
import type { Req, Res } from "../http";

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    const token = await resolverTokenGoogle(u.email, req.body?.token);
    const calendarId = String(req.body?.calendarId || "primary").trim() || "primary";
    if (!token) return res.status(400).json({ error: "conecte a conta Google primeiro (botão Conectar Google na seção de avaliações, sem colar chave)" });
    if (action === "list") {
      const url = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(calendarId) + "/events?singleEvents=true&orderBy=startTime&maxResults=50&timeMin=" + encodeURIComponent(new Date().toISOString());
      const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(400).json({ error: (j.error && j.error.message) || "o Google não respondeu à leitura agora: tente de novo em instantes." });
      return res.status(200).json({ ok: true, eventos: (j.items || []).map((e: any) => ({ id: e.id, summary: e.summary || "", description: e.description || "", start: e.start || {}, end: e.end || {} })) });
    }
    if (action === "create") {
      const ev = req.body?.evento;
      if (!ev || !ev.summary || !ev.start || !ev.start.dateTime) return res.status(400).json({ error: "compromisso incompleto" });
      const url = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(calendarId) + "/events";
      const r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ summary: ev.summary, description: ev.description || "", start: { dateTime: ev.start.dateTime }, end: ev.end || { dateTime: ev.start.dateTime } }) });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(400).json({ error: (j.error && j.error.message) || "o Google não respondeu agora: tente de novo em instantes." });
      return res.status(200).json({ ok: true, id: j.id || null });
    }
    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao falar com o Google" });
  }
}
