/**
 * /api/push — avisos no celular (Web Push) e preferências de aviso.
 * Tudo com sessão: o dono e o e-mail vêm do token, nunca do corpo.
 * - { action: "chave-publica" }      → chave VAPID pública (ou guiado)
 * - { action: "inscrever", subscription } → guarda o aparelho
 * - { action: "desinscrever", endpoint }  → remove o aparelho
 * - { action: "prefs-obter" }        → preferências + estado dos canais
 * - { action: "prefs-salvar", prefs }→ salva preferências
 * - { action: "teste" }              → push de teste nos aparelhos da conta
 * - { action: "sms-teste" }          → SMS de teste (ou registro guiado)
 * - { action: "avisar", tipo, titulo, corpo, url } → aviso da própria conta
 *   (ex.: agente terminou e espera aprovação, com o sistema fechado)
 * - { action: "gerar-chaves" }       → par VAPID novo, devolvido uma vez
 *   para colar nas variáveis do servidor. Não guarda nada.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore } from "../store";
import { chavePublicaVapid, gerarParVapid, inscricaoValida, vapidConfigurado } from "../push";
import { avisar, estadoCanais, normalizarPrefs, prefsPadrao, TIPOS_AVISO, type TipoAviso } from "../avisos";
import { custoSmsUSD, enviarSms, normalizarTelefoneSms, smsConfigurado } from "../sms";

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = String(u.email || "").toLowerCase();
    const action = String(req.body?.action || "");
    const st = getStore();

    if (action === "chave-publica") {
      return res.status(200).json({ ok: true, ligado: vapidConfigurado(process.env), chavePublica: chavePublicaVapid(process.env) });
    }
    if (action === "inscrever") {
      const insc = inscricaoValida(req.body?.subscription);
      if (!insc) return res.status(400).json({ error: "inscrição do aparelho inválida" });
      await st.salvarPushInscricao({ owner: u.id, email, endpoint: insc.endpoint, p256dh: insc.p256dh, auth: insc.auth, aparelho: String(req.body?.aparelho || "").slice(0, 120) || null });
      return res.status(200).json({ ok: true, ligado: vapidConfigurado(process.env) });
    }
    if (action === "desinscrever") {
      const endpoint = String(req.body?.endpoint || "").trim();
      if (!endpoint) return res.status(400).json({ error: "aparelho não informado" });
      await st.removerPushInscricao(email, endpoint);
      return res.status(200).json({ ok: true });
    }
    if (action === "prefs-obter") {
      let prefs = prefsPadrao(email);
      try { const salva = await st.obterAvisosPrefs(email); if (salva) prefs = normalizarPrefs(email, salva); } catch {}
      let aparelhos = 0;
      try { aparelhos = (await st.listarPushPorEmail(email)).length; } catch {}
      const mes = new Date().toISOString().slice(0, 7);
      let smsMes = 0, smsCustoMes = 0;
      try { const lista = await st.listarSms(email, mes); smsMes = lista.filter((s) => s.enviado).length; smsCustoMes = lista.reduce((x, s) => x + (Number(s.custoUSD) || 0), 0); } catch {}
      return res.status(200).json({ ok: true, prefs, canais: estadoCanais(process.env), aparelhos, smsMes, smsCustoMes: Math.round(smsCustoMes * 1000000) / 1000000 });
    }
    if (action === "prefs-salvar") {
      const prefs = normalizarPrefs(email, req.body?.prefs);
      if (prefs.sms && prefs.smsTelefone && !normalizarTelefoneSms(prefs.smsTelefone)) return res.status(400).json({ error: "telefone de SMS inválido: use DDD + número" });
      await st.salvarAvisosPrefs(prefs);
      return res.status(200).json({ ok: true, prefs });
    }
    if (action === "teste") {
      const r = await avisar(email, "teste", "Teste de aviso do Elite 360", "Se este aviso chegou na tela do celular, os avisos estão funcionando.", "/");
      return res.status(200).json({ ok: true, ...r });
    }
    if (action === "sms-teste") {
      let prefs = prefsPadrao(email);
      try { const salva = await st.obterAvisosPrefs(email); if (salva) prefs = normalizarPrefs(email, salva); } catch {}
      const telefone = String(req.body?.telefone || prefs.smsTelefone || "").replace(/\D/g, "");
      if (!normalizarTelefoneSms(telefone)) return res.status(400).json({ error: "informe o telefone com DDD para o teste" });
      const texto = "Elite 360: teste de aviso por SMS. Lead quente e agendamento novo chegam aqui quando você ligar o SMS.";
      const r = await enviarSms(process.env, telefone, texto);
      try { await st.registrarSms({ email, mes: new Date().toISOString().slice(0, 7), tipo: "teste", destino: telefone, texto, custoUSD: r.custoUSD, enviado: r.ok }); } catch {}
      return res.status(200).json({ ok: true, enviado: r.ok, guiado: r.guiado, custoUSD: r.custoUSD, custoDeclaradoUSD: custoSmsUSD(process.env, texto), ligado: smsConfigurado(process.env) });
    }
    if (action === "avisar") {
      const tipo = String(req.body?.tipo || "") as TipoAviso;
      if (!(TIPOS_AVISO as readonly string[]).includes(tipo)) return res.status(400).json({ error: "tipo de aviso inválido" });
      const titulo = String(req.body?.titulo || "").trim().slice(0, 120);
      const corpo = String(req.body?.corpo || "").trim().slice(0, 300);
      if (!titulo) return res.status(400).json({ error: "título do aviso vazio" });
      const r = await avisar(email, tipo, titulo, corpo, String(req.body?.url || "/").slice(0, 300));
      return res.status(200).json({ ok: true, ...r });
    }
    if (action === "gerar-chaves") {
      const par = gerarParVapid();
      return res.status(200).json({ ok: true, ...par, aviso: "Guarde agora: cole VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY nas variáveis do servidor e faça um novo deploy. Este par não fica guardado no sistema." });
    }
    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(503).json({ error: "avisos_indisponiveis" });
  }
}
