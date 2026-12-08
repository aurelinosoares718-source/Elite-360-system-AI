// lib/server/auth.ts
import { createHmac, timingSafeEqual } from "node:crypto";

// lib/server/http.ts
var header = (req, nome) => {
  const v = req.headers[nome.toLowerCase()];
  return Array.isArray(v) ? v[0] || "" : v || "";
};
function cors(req, res) {
  const o = process.env.ALLOWED_ORIGIN;
  if (o && header(req, "origin") === o) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

// lib/server/auth.ts
var PREFIXO_TOKEN_LOCAL = "elite-local.";
var VALIDADE_TOKEN_LOCAL_MS = 12 * 60 * 60 * 1e3;
function segredoSessaoLocal() {
  const s = String(process.env.SESSAO_LOCAL_SECRET || process.env.WEBHOOK_SECRET || "").trim();
  return s.length >= 16 ? s : "";
}
function assinarLocal(payload, segredo) {
  return createHmac("sha256", segredo).update("sessao-local:" + payload).digest("base64url");
}
function verificarTokenLocal(token, agora, segredo) {
  const t = String(token || "");
  if (!segredo || !t.startsWith(PREFIXO_TOKEN_LOCAL)) return null;
  const resto = t.slice(PREFIXO_TOKEN_LOCAL.length);
  const ponto = resto.lastIndexOf(".");
  if (ponto < 1) return null;
  const payload = resto.slice(0, ponto), assinatura = resto.slice(ponto + 1);
  const esperada = assinarLocal(payload, segredo);
  const a = Buffer.from(assinatura), b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const j = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!j || typeof j.e !== "string" || Number(j.exp) <= agora) return null;
    return { email: String(j.e).toLowerCase(), dispositivo: String(j.d || "") };
  } catch {
    return null;
  }
}
function usuarioDaSessaoLocal(req) {
  const segredo = segredoSessaoLocal();
  if (!segredo) return null;
  const candidatos = [header(req, "x-elite-sessao-local"), String(req.body?.sessaoLocal || "")];
  for (const c of candidatos) {
    const local = verificarTokenLocal(String(c || ""), Date.now(), segredo);
    if (local) {
      const id = "local:" + createHmac("sha256", segredo).update(local.email + "|" + local.dispositivo).digest("hex").slice(0, 24);
      return { id, email: local.email };
    }
  }
  return null;
}
async function usuarioDaSessao(req) {
  const m = /^Bearer\s+(.+)$/i.exec(header(req, "authorization"));
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, ""), key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || "";
  if (!m) return devUsuario(req);
  if (m[1].startsWith(PREFIXO_TOKEN_LOCAL)) {
    const local = verificarTokenLocal(m[1], Date.now(), segredoSessaoLocal());
    if (!local) return null;
    const id = "local:" + createHmac("sha256", segredoSessaoLocal()).update(local.email + "|" + local.dispositivo).digest("hex").slice(0, 24);
    return { id, email: local.email };
  }
  if (!url || !key) return null;
  try {
    const r = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + m[1] } });
    if (!r.ok) return null;
    const j = await r.json();
    if (j && j.id && j.is_anonymous) return { id: String(j.id), email: "anon:" + String(j.id) };
    return j && j.id && j.email ? { id: String(j.id), email: String(j.email).toLowerCase() } : null;
  } catch {
    return null;
  }
}
function devUsuario(_req) {
  if (process.env.NODE_ENV === "production" || process.env.SUPABASE_URL) return null;
  const id = process.env.DEV_AUTH_OWNER, email = process.env.DEV_AUTH_EMAIL;
  return id && email ? { id, email: email.toLowerCase() } : null;
}

// lib/server/store.ts
import fs from "node:fs";
import path from "node:path";
var SB_URL = () => (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
var SB_KEY = () => process.env.SUPABASE_KEY || "";
var usaSupabase = () => !!(SB_URL() && SB_KEY());
var enc = encodeURIComponent;
async function sb(rota, init = {}) {
  const r = await fetch(SB_URL() + "/rest/v1/" + rota, {
    method: init.method || "GET",
    headers: { apikey: SB_KEY(), Authorization: "Bearer " + SB_KEY(), "Content-Type": "application/json", ...init.prefer ? { Prefer: init.prefer } : {} },
    body: init.body === void 0 ? void 0 : JSON.stringify(init.body)
  });
  if (!r.ok) throw new Error("supabase " + r.status + " " + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
var COLS = "seq,canal,tipo,direcao,nome,contato,texto,ts,temperatura";
var supabaseStore = {
  async salvarEvento(e) {
    await sb("elite_wh_events?on_conflict=owner,ext_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: [{ owner: e.owner, canal: e.canal, tipo: e.tipo, direcao: e.direcao, nome: e.nome, contato: e.contato, texto: e.texto, ts: e.ts, ext_id: e.extId || null, temperatura: e.temperatura || null }] });
  },
  listarEventos: (owner, since, limit) => sb(`elite_wh_events?owner=eq.${enc(owner)}&seq=gt.${Math.max(0, since | 0)}&order=seq.asc&limit=${limit}&select=${COLS}`),
  async historico(owner, canal, contato, limit) {
    const r = await sb(`elite_wh_events?owner=eq.${enc(owner)}&canal=eq.${enc(canal)}&contato=eq.${enc(contato)}&order=ts.desc&limit=${limit}&select=${COLS}`);
    return r.reverse();
  },
  recentes: (owner, desde) => sb(`elite_wh_events?owner=eq.${enc(owner)}&ts=gte.${enc(desde)}&order=ts.asc&limit=1000&select=${COLS}`),
  async obterInstancia(owner) {
    const r = await sb(`elite_wh_instances?owner=eq.${enc(owner)}&select=owner,instance,status,qr,updated_at`);
    return r && r[0] ? r[0] : null;
  },
  async salvarInstancia(i) {
    await sb("elite_wh_instances?on_conflict=owner", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ ...i, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async obterGestor(owner) {
    const r = await sb(`elite_wh_settings?owner=eq.${enc(owner)}&select=manager_phone`);
    return r && r[0] && r[0].manager_phone || "";
  },
  async salvarGestor(owner, tel) {
    await sb("elite_wh_settings?on_conflict=owner", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ owner, manager_phone: tel, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async jaAlertado(owner, chave) {
    const r = await sb(`elite_wh_alerts?owner=eq.${enc(owner)}&chave=eq.${enc(chave)}&select=chave`);
    return !!(r && r.length);
  },
  async marcarAlerta(owner, chave) {
    await sb("elite_wh_alerts?on_conflict=owner,chave", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: [{ owner, chave }] });
  },
  async donoInstagram(igId) {
    const r = await sb(`elite_wh_ig_accounts?ig_id=eq.${enc(igId)}&select=owner`);
    return r && r[0] ? r[0].owner : null;
  },
  async donosConectados() {
    const r = await sb("elite_wh_instances?status=eq.conectado&select=owner");
    return (r || []).map((x) => x.owner);
  },
  async obterAssinatura(email) {
    const r = await sb(`elite_subscriptions?email=eq.${enc(email.toLowerCase())}&select=email,plano,status,expira_em,origem`);
    return r && r[0] ? r[0] : null;
  },
  async salvarAssinatura(a) {
    await sb("elite_subscriptions?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: a.email.toLowerCase(), plano: a.plano, status: a.status, expira_em: a.expira_em || null, origem: a.origem || "cakto", updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async obterGoogleToken(email) {
    const r = await sb(`elite_google_tokens?email=eq.${enc(email.toLowerCase())}&select=email,refresh_token,escopos,updated_at`);
    return r && r[0] ? r[0] : null;
  },
  async salvarGoogleToken(t) {
    await sb("elite_google_tokens?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: t.email.toLowerCase(), refresh_token: t.refresh_token, escopos: t.escopos || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async removerGoogleToken(email) {
    await sb(`elite_google_tokens?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" });
  },
  async obterMetaAdsToken(email) {
    const r = await sb(`elite_meta_ads_tokens?email=eq.${enc(email.toLowerCase())}&select=email,access_token,ad_account_id,ad_account_name,updated_at`);
    return r && r[0] ? r[0] : null;
  },
  async salvarMetaAdsToken(t) {
    await sb("elite_meta_ads_tokens?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: t.email.toLowerCase(), access_token: t.access_token, ad_account_id: t.ad_account_id, ad_account_name: t.ad_account_name || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async removerMetaAdsToken(email) {
    await sb(`elite_meta_ads_tokens?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" });
  },
  async obterCanvaToken(email) {
    const r = await sb(`elite_canva_tokens?email=eq.${enc(email.toLowerCase())}&select=email,access_token,refresh_token,expires_at,updated_at`);
    return r && r[0] ? r[0] : null;
  },
  async salvarCanvaToken(t) {
    await sb("elite_canva_tokens?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: t.email.toLowerCase(), access_token: t.access_token, refresh_token: t.refresh_token || "", expires_at: t.expires_at || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async removerCanvaToken(email) {
    await sb(`elite_canva_tokens?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" });
  },
  async salvarPaginaAgendamento(p) {
    await sb("elite_paginas_agendamento?on_conflict=slug", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ slug: p.slug, email: p.email.toLowerCase(), vitrine: p.vitrine, publicado: p.publicado, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async obterPaginaAgendamento(slug) {
    const r = await sb(`elite_paginas_agendamento?slug=eq.${enc(slug)}&select=slug,email,vitrine,publicado,updated_at`);
    return r && r[0] ? r[0] : null;
  },
  async criarReservaPublica(r) {
    await sb("elite_reservas_publicas", { method: "POST", prefer: "return=minimal", body: [{ slug: r.slug, nome: r.nome, tel: r.tel || null, servico: r.servico || null, data: r.data, hora: r.hora }] });
  },
  async listarReservasPublicas(email) {
    const paginas = await sb(`elite_paginas_agendamento?email=eq.${enc(email.toLowerCase())}&select=slug`);
    const slugs = (paginas || []).map((p) => p.slug);
    if (!slugs.length) return [];
    return sb(`elite_reservas_publicas?slug=in.(${slugs.map(enc).join(",")})&processada=eq.false&order=created_at.asc&limit=50&select=id,slug,nome,tel,servico,data,hora,processada,created_at`);
  },
  async marcarReservaProcessada(id) {
    await sb(`elite_reservas_publicas?id=eq.${Number(id) || 0}`, { method: "PATCH", prefer: "return=minimal", body: { processada: true } });
  },
  async registrarUsoIA(u) {
    await sb("elite_uso_ia", { method: "POST", prefer: "return=minimal", body: [{ email: u.email.toLowerCase(), mes: u.mes, provedor: u.provedor, modelo: u.modelo, tarefa: u.tarefa, tokens_entrada: Math.max(0, Math.floor(u.tokensEntrada) || 0), tokens_saida: Math.max(0, Math.floor(u.tokensSaida) || 0), custo_usd: Number(u.custoUSD) || 0, chave_propria: u.chavePropria === true }] });
  },
  async listarUsoIA(email, mes) {
    const r = await sb(`elite_uso_ia?email=eq.${enc(email.toLowerCase())}&mes=eq.${enc(mes)}&order=created_at.desc&limit=1000&select=email,mes,provedor,modelo,tarefa,tokens_entrada,tokens_saida,custo_usd,chave_propria,created_at`);
    return (r || []).map((x) => ({ email: x.email, mes: x.mes, provedor: x.provedor, modelo: x.modelo, tarefa: x.tarefa, tokensEntrada: Number(x.tokens_entrada) || 0, tokensSaida: Number(x.tokens_saida) || 0, custoUSD: Number(x.custo_usd) || 0, chavePropria: x.chave_propria === true, criadoEm: x.created_at || "" }));
  },
  async obterChaveIA(email) {
    const r = await sb(`elite_chaves_ia?email=eq.${enc(email.toLowerCase())}&select=email,provedor,chave,updated_at`);
    return r && r[0] ? r[0] : null;
  },
  async salvarChaveIA(c) {
    await sb("elite_chaves_ia?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: c.email.toLowerCase(), provedor: c.provedor, chave: c.chave, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async removerChaveIA(email) {
    await sb(`elite_chaves_ia?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" });
  },
  async salvarPushInscricao(p) {
    await sb("elite_push_inscricoes?on_conflict=endpoint", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ owner: p.owner, email: p.email.toLowerCase(), endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth, aparelho: p.aparelho || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarPushPorEmail(email) {
    const r = await sb(`elite_push_inscricoes?email=eq.${enc(email.toLowerCase())}&select=owner,email,endpoint,p256dh,auth,aparelho,updated_at`);
    return r || [];
  },
  async removerPushInscricao(email, endpoint) {
    await sb(`elite_push_inscricoes?email=eq.${enc(email.toLowerCase())}&endpoint=eq.${enc(endpoint)}`, { method: "DELETE" });
  },
  async emailDoDono(owner) {
    try {
      const r = await sb(`elite_push_inscricoes?owner=eq.${enc(owner)}&select=email&limit=1`);
      if (r && r[0] && r[0].email) return r[0].email;
    } catch {
    }
    try {
      const s = await sb(`elite_wh_settings?owner=eq.${enc(owner)}&select=email`);
      return s && s[0] && s[0].email || "";
    } catch {
      return "";
    }
  },
  async obterAvisosPrefs(email) {
    const r = await sb(`elite_avisos_prefs?email=eq.${enc(email.toLowerCase())}&select=email,push,sms,tipos,silencio_ini,silencio_fim,resumo_hora,sms_telefone,sms_cap_mes,updated_at`);
    if (!r || !r[0]) return null;
    const x = r[0];
    return { email: x.email, push: x.push !== false, sms: x.sms === true, tipos: x.tipos && typeof x.tipos === "object" ? x.tipos : {}, silencioIni: x.silencio_ini || "22:00", silencioFim: x.silencio_fim || "07:00", resumoHora: x.resumo_hora || "08:00", smsTelefone: x.sms_telefone || "", smsCapMes: Number(x.sms_cap_mes) || 50, updated_at: x.updated_at };
  },
  async salvarAvisosPrefs(p) {
    await sb("elite_avisos_prefs?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: p.email.toLowerCase(), push: p.push !== false, sms: p.sms === true, tipos: p.tipos || {}, silencio_ini: p.silencioIni || "22:00", silencio_fim: p.silencioFim || "07:00", resumo_hora: p.resumoHora || "08:00", sms_telefone: p.smsTelefone || "", sms_cap_mes: Math.max(0, Math.min(500, Math.floor(Number(p.smsCapMes) || 0))), updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async registrarSms(s) {
    await sb("elite_sms_log", { method: "POST", prefer: "return=minimal", body: [{ email: s.email.toLowerCase(), mes: s.mes, tipo: s.tipo, destino: s.destino, texto: s.texto, custo_usd: Number(s.custoUSD) || 0, enviado: s.enviado === true }] });
  },
  async listarSms(email, mes) {
    const r = await sb(`elite_sms_log?email=eq.${enc(email.toLowerCase())}&mes=eq.${enc(mes)}&order=created_at.desc&limit=500&select=email,mes,tipo,destino,texto,custo_usd,enviado,created_at`);
    return (r || []).map((x) => ({ email: x.email, mes: x.mes, tipo: x.tipo, destino: x.destino, texto: x.texto, custoUSD: Number(x.custo_usd) || 0, enviado: x.enviado === true, criadoEm: x.created_at || "" }));
  },
  async salvarMetaPagina(p) {
    await sb("elite_meta_paginas?on_conflict=page_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ page_id: p.pageId, owner: p.owner, email: p.email.toLowerCase(), nome: p.nome || null, access_token: p.accessToken || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarMetaPaginas(email) {
    const r = await sb(`elite_meta_paginas?email=eq.${enc(email.toLowerCase())}&select=page_id,owner,email,nome,access_token,updated_at`);
    return (r || []).map((x) => ({ pageId: x.page_id, owner: x.owner, email: x.email, nome: x.nome, accessToken: x.access_token, updated_at: x.updated_at }));
  },
  async removerMetaPagina(email, pageId) {
    await sb(`elite_meta_paginas?email=eq.${enc(email.toLowerCase())}&page_id=eq.${enc(pageId)}`, { method: "DELETE" });
  },
  async donoMetaPagina(pageId) {
    const r = await sb(`elite_meta_paginas?page_id=eq.${enc(pageId)}&select=page_id,owner,email,nome,access_token,updated_at`);
    if (!r || !r[0]) return null;
    const x = r[0];
    return { pageId: x.page_id, owner: x.owner, email: x.email, nome: x.nome, accessToken: x.access_token, updated_at: x.updated_at };
  },
  async salvarGoogleLocal(g) {
    await sb("elite_google_locais?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: g.email.toLowerCase(), account_id: g.accountId, location_id: g.locationId, titulo: g.titulo || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async obterGoogleLocal(email) {
    const r = await sb(`elite_google_locais?email=eq.${enc(email.toLowerCase())}&select=email,account_id,location_id,titulo,updated_at`);
    if (!r || !r[0]) return null;
    const x = r[0];
    return { email: x.email, accountId: x.account_id, locationId: x.location_id, titulo: x.titulo, updated_at: x.updated_at };
  },
  async listarGoogleLocais() {
    const r = await sb("elite_google_locais?select=email,account_id,location_id,titulo,updated_at&limit=500");
    return (r || []).map((x) => ({ email: x.email, accountId: x.account_id, locationId: x.location_id, titulo: x.titulo, updated_at: x.updated_at }));
  },
  async salvarEventosAgendaHub(email, eventos) {
    const linhas = eventos.slice(0, 200).map((e) => ({ email: email.toLowerCase(), titulo: String(e.titulo || "").slice(0, 160), data: String(e.data || "").slice(0, 10), hora: e.hora ? String(e.hora).slice(0, 5) : null, origem: String(e.origem || "importado").slice(0, 40), ext_id: e.ext_id ? String(e.ext_id).slice(0, 120) : null }));
    if (!linhas.length) return 0;
    await sb("elite_agenda_hub?on_conflict=email,ext_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: linhas });
    return linhas.length;
  },
  listarEventosAgendaHub: (email) => sb(`elite_agenda_hub?email=eq.${enc(email.toLowerCase())}&order=data.asc&limit=400&select=id,email,titulo,data,hora,origem,ext_id,created_at`),
  async salvarLeadMeta(l) {
    await sb("elite_leads_meta?on_conflict=email,leadgen_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: [{ email: l.email.toLowerCase(), nome: String(l.nome || "").slice(0, 120), tel: l.tel ? String(l.tel).slice(0, 30) : null, contato_email: l.contato_email ? String(l.contato_email).slice(0, 160) : null, origem: String(l.origem || "Formul\xE1rio Meta").slice(0, 60), leadgen_id: l.leadgen_id ? String(l.leadgen_id).slice(0, 80) : null }] });
  },
  listarLeadsMeta: (email) => sb(`elite_leads_meta?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=200&select=id,email,nome,tel,contato_email,origem,leadgen_id,created_at`),
  async salvarEventosAnalytics(email, eventos) {
    const linhas = eventos.slice(0, 500).map((e) => ({ email: email.toLowerCase(), tipo: String(e.tipo || "visita").slice(0, 30), pagina: String(e.pagina || "/").slice(0, 200), botao: e.botao ? String(e.botao).slice(0, 80) : null, etapa: e.etapa ? String(e.etapa).slice(0, 60) : null, data: String(e.data || "").slice(0, 10) }));
    if (!linhas.length) return 0;
    await sb("elite_analytics_site", { method: "POST", prefer: "return=minimal", body: linhas });
    return linhas.length;
  },
  listarEventosAnalytics: (email, limite) => sb(`elite_analytics_site?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=${Math.min(3e3, Math.max(1, limite | 0))}&select=id,email,tipo,pagina,botao,etapa,data,created_at`),
  async salvarGoogleMetricas(g) {
    await sb("elite_google_metricas?on_conflict=email,mes", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: g.email.toLowerCase(), mes: g.mes, origem: g.origem === "api" ? "api" : "manual", metricas: g.metricas || {}, palavras: g.palavras || [], updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarGoogleMetricas(email) {
    const r = await sb(`elite_google_metricas?email=eq.${enc(email.toLowerCase())}&order=mes.desc&limit=24&select=email,mes,origem,metricas,palavras,updated_at`);
    return (r || []).map((x) => ({ email: x.email, mes: x.mes, origem: x.origem === "api" ? "api" : "manual", metricas: x.metricas && typeof x.metricas === "object" ? x.metricas : {}, palavras: Array.isArray(x.palavras) ? x.palavras : [], updated_at: x.updated_at }));
  },
  async registrarAuditoriaMelhoria(a) {
    await sb("elite_melhoria_auditorias", { method: "POST", prefer: "return=minimal", body: [{ email: a.email.toLowerCase(), data: a.data, verificou: a.verificou || [], achados: a.achados || [], propostas: Math.max(0, Math.floor(Number(a.propostas) || 0)) }] });
  },
  async listarAuditoriasMelhoria(email) {
    const r = await sb(`elite_melhoria_auditorias?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=24&select=email,data,verificou,achados,propostas,created_at`);
    return (r || []).map((x) => ({ email: x.email, data: x.data, verificou: Array.isArray(x.verificou) ? x.verificou : [], achados: Array.isArray(x.achados) ? x.achados : [], propostas: Number(x.propostas) || 0, criadoEm: x.created_at || "" }));
  },
  async salvarSiteDominio(s) {
    await sb("elite_sites_dominios?on_conflict=email,dominio", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: s.email.toLowerCase(), dominio: String(s.dominio || "").toLowerCase(), status: s.status || "rascunho", registrador: s.registrador || "", preco: typeof s.preco === "number" ? s.preco : null, moeda: s.moeda || "", expira_em: s.expiraEm || null, projeto_vercel: s.projetoVercel || "", url_publicada: s.urlPublicada || "", referencia_url: s.referenciaUrl || "", estilo_id: s.estiloId || "", nota_anti_amador: Math.max(0, Math.min(10, Number(s.notaAntiAmador) || 0)), updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarSitesDominios(email) {
    const r = await sb(`elite_sites_dominios?email=eq.${enc(email.toLowerCase())}&order=updated_at.desc&limit=50&select=email,dominio,status,registrador,preco,moeda,expira_em,projeto_vercel,url_publicada,referencia_url,estilo_id,nota_anti_amador,updated_at`);
    return (r || []).map((x) => ({ email: x.email, dominio: x.dominio, status: x.status, registrador: x.registrador, preco: typeof x.preco === "number" ? x.preco : null, moeda: x.moeda, expiraEm: x.expira_em || "", projetoVercel: x.projeto_vercel, urlPublicada: x.url_publicada, referenciaUrl: x.referencia_url, estiloId: x.estilo_id, notaAntiAmador: Number(x.nota_anti_amador) || 0, updated_at: x.updated_at }));
  },
  async salvarMidiaProjeto(p) {
    await sb("elite_midia_projetos?on_conflict=email,id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ id: p.id, email: p.email.toLowerCase(), titulo: p.titulo, duracao_seg: p.duracaoSeg, formato: p.formato, estilo_legenda: p.estiloLegenda, cortes: p.cortes || [], musica: p.musica || {}, transcricao: p.transcricao || "", palavras: p.palavras || [], capa_seg: p.capaSeg || 0, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarMidiaProjetos(email) {
    const r = await sb(`elite_midia_projetos?email=eq.${enc(email.toLowerCase())}&order=updated_at.desc&limit=40&select=id,email,titulo,duracao_seg,formato,estilo_legenda,cortes,musica,transcricao,palavras,capa_seg,updated_at`);
    return (r || []).map((x) => ({ id: x.id, email: x.email, titulo: x.titulo || "", duracaoSeg: Number(x.duracao_seg) || 0, formato: x.formato || "9:16", estiloLegenda: x.estilo_legenda || "classica", cortes: Array.isArray(x.cortes) ? x.cortes : [], musica: x.musica && typeof x.musica === "object" ? x.musica : { titulo: "", autor: "", url: "", volume: 0.25 }, transcricao: x.transcricao || "", palavras: Array.isArray(x.palavras) ? x.palavras : [], capaSeg: Number(x.capa_seg) || 0, atualizadoEm: x.updated_at || "" }));
  },
  async removerMidiaProjeto(email, id) {
    await sb(`elite_midia_projetos?email=eq.${enc(email.toLowerCase())}&id=eq.${enc(id)}`, { method: "DELETE", prefer: "return=minimal" });
  },
  async salvarIntegracaoConta(i) {
    await sb("elite_integracoes_conta?on_conflict=email,integracao", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: i.email.toLowerCase(), integracao: i.integracao, estado: i.estado, escopos: i.escopos || [], token_ref: i.tokenRef || null, expira_em: i.expiraEm || null, ligado_em: i.ligadoEm || null, ultimo_teste_em: i.ultimoTesteEm || null, ultimo_teste_ok: !!i.ultimoTesteOk, detalhe: (i.detalhe || "").slice(0, 300) || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarIntegracoesConta(email) {
    const r = await sb(`elite_integracoes_conta?email=eq.${enc(email.toLowerCase())}&select=email,integracao,estado,escopos,token_ref,expira_em,ligado_em,ultimo_teste_em,ultimo_teste_ok,detalhe,updated_at`);
    return (r || []).map((x) => ({ email: x.email, integracao: x.integracao, estado: x.estado, escopos: Array.isArray(x.escopos) ? x.escopos : [], tokenRef: x.token_ref, expiraEm: x.expira_em, ligadoEm: x.ligado_em, ultimoTesteEm: x.ultimo_teste_em, ultimoTesteOk: !!x.ultimo_teste_ok, detalhe: x.detalhe, updated_at: x.updated_at }));
  },
  async removerIntegracaoConta(email, integracao) {
    await sb(`elite_integracoes_conta?email=eq.${enc(email.toLowerCase())}&integracao=eq.${enc(integracao)}`, { method: "DELETE", prefer: "return=minimal" });
  },
  async salvarSkillAtiva(s) {
    await sb("elite_skills_ativas?on_conflict=email,skill", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: s.email.toLowerCase(), skill: s.skill, nivel: s.nivel === "escrita" ? "escrita" : "leitura", ativada_em: s.ativadaEm || (/* @__PURE__ */ new Date()).toISOString(), recibo: (s.recibo || "").slice(0, 500) || null, updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarSkillsAtivas(email) {
    const r = await sb(`elite_skills_ativas?email=eq.${enc(email.toLowerCase())}&select=email,skill,nivel,ativada_em,recibo,updated_at`);
    return (r || []).map((x) => ({ email: x.email, skill: x.skill, nivel: x.nivel === "escrita" ? "escrita" : "leitura", ativadaEm: x.ativada_em || "", recibo: x.recibo, updated_at: x.updated_at }));
  },
  async removerSkillAtiva(email, skill) {
    await sb(`elite_skills_ativas?email=eq.${enc(email.toLowerCase())}&skill=eq.${enc(skill)}`, { method: "DELETE", prefer: "return=minimal" });
  },
  async registrarMidiaProJob(j) {
    await sb("elite_midia_pro_jobs", { method: "POST", prefer: "return=minimal", body: [{ email: j.email.toLowerCase(), tipo: j.tipo === "video" ? "video" : "foto", acao: String(j.acao || "").slice(0, 60), estado: ["preparado", "concluido", "erro"].includes(j.estado) ? j.estado : "preparado", detalhe: (j.detalhe || "").slice(0, 300) || null }] });
  },
  async listarMidiaProJobs(email) {
    const r = await sb(`elite_midia_pro_jobs?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=50&select=id,email,tipo,acao,estado,detalhe,created_at`);
    return (r || []).map((x) => ({ id: x.id, email: x.email, tipo: x.tipo === "video" ? "video" : "foto", acao: x.acao, estado: x.estado, detalhe: x.detalhe, created_at: x.created_at }));
  },
  async salvarProjetoUGC(p) {
    await sb("elite_ugc_projetos?on_conflict=email,id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ id: p.id, email: p.email.toLowerCase(), titulo: p.titulo, persona_id: p.personaId || "", estilo: p.estilo, canal: p.canal, frase: p.frase || "", prompt: p.prompt || "", roteiro: p.roteiro || "", evidencia: p.evidencia || "", nota_portao: p.notaPortao || 0, rota: p.rota || "", estado: p.estado, video_url: p.videoUrl || "", consulta: p.consulta || "", updated_at: (/* @__PURE__ */ new Date()).toISOString() }] });
  },
  async listarProjetosUGC(email) {
    const r = await sb(`elite_ugc_projetos?email=eq.${enc(email.toLowerCase())}&order=updated_at.desc&limit=40&select=id,email,titulo,persona_id,estilo,canal,frase,prompt,roteiro,evidencia,nota_portao,rota,estado,video_url,consulta,updated_at`);
    return (r || []).map((x) => ({ id: x.id, email: x.email, titulo: x.titulo || "", personaId: x.persona_id || "", estilo: x.estilo || "indicacao", canal: x.canal || "reels-organico", frase: x.frase || "", prompt: x.prompt || "", roteiro: x.roteiro || "", evidencia: x.evidencia || "", notaPortao: Number(x.nota_portao) || 0, rota: x.rota || "", estado: x.estado || "rascunho", videoUrl: x.video_url || "", consulta: x.consulta || "", atualizadoEm: x.updated_at || "" }));
  },
  async removerProjetoUGC(email, id) {
    await sb(`elite_ugc_projetos?email=eq.${enc(email.toLowerCase())}&id=eq.${enc(id)}`, { method: "DELETE", prefer: "return=minimal" });
  }
};
var arq = () => path.resolve(process.env.ELITE_DEV_STORE || ".data/elite-store.json");
var ler = () => {
  try {
    return JSON.parse(fs.readFileSync(arq(), "utf8"));
  } catch {
    return { seq: 0, events: [], inst: {}, set: {}, ig: {}, alerts: {}, subs: {}, gtokens: {}, matokens: {}, cmtokens: {} };
  }
};
var gravar = (d) => {
  fs.mkdirSync(path.dirname(arq()), { recursive: true });
  fs.writeFileSync(arq(), JSON.stringify(d));
};
var pub = (e) => ({ seq: e.seq, canal: e.canal, tipo: e.tipo, direcao: e.direcao, nome: e.nome, contato: e.contato, texto: e.texto, ts: e.ts, temperatura: e.temperatura });
var jsonStore = {
  async salvarEvento(e) {
    const d = ler();
    if (e.extId && d.events.some((x) => x.owner === e.owner && x.extId === e.extId)) return;
    d.events.push({ seq: ++d.seq, owner: e.owner, canal: e.canal, tipo: e.tipo, direcao: e.direcao, nome: e.nome, contato: e.contato, texto: e.texto, ts: e.ts, temperatura: e.temperatura, extId: e.extId });
    d.events = d.events.slice(-5e3);
    gravar(d);
  },
  async listarEventos(owner, since, limit) {
    return ler().events.filter((x) => x.owner === owner && x.seq > since).slice(0, limit).map(pub);
  },
  async historico(owner, canal, contato, limit) {
    return ler().events.filter((x) => x.owner === owner && x.canal === canal && x.contato === contato).sort((a, b) => a.ts.localeCompare(b.ts)).slice(-limit).map(pub);
  },
  async recentes(owner, desde) {
    return ler().events.filter((x) => x.owner === owner && x.ts >= desde).sort((a, b) => a.ts.localeCompare(b.ts)).map(pub);
  },
  async obterInstancia(owner) {
    return ler().inst[owner] || null;
  },
  async salvarInstancia(i) {
    const d = ler();
    d.inst[i.owner] = { ...d.inst[i.owner] || { instance: "", status: "desconectado", qr: null }, ...i, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
    gravar(d);
  },
  async obterGestor(owner) {
    return ler().set[owner] || "";
  },
  async salvarGestor(owner, tel) {
    const d = ler();
    d.set[owner] = tel;
    gravar(d);
  },
  async jaAlertado(owner, chave) {
    return !!ler().alerts[owner + "|" + chave];
  },
  async marcarAlerta(owner, chave) {
    const d = ler();
    d.alerts[owner + "|" + chave] = true;
    gravar(d);
  },
  async donoInstagram(igId) {
    return ler().ig[igId] || null;
  },
  async donosConectados() {
    return Object.values(ler().inst).filter((i) => i.status === "conectado").map((i) => i.owner);
  },
  async obterAssinatura(email) {
    return ler().subs[email.toLowerCase()] || null;
  },
  async salvarAssinatura(a) {
    const d = ler();
    d.subs[a.email.toLowerCase()] = { ...a, email: a.email.toLowerCase() };
    gravar(d);
  },
  async obterGoogleToken(email) {
    const d = ler();
    return (d.gtokens || {})[email.toLowerCase()] || null;
  },
  async salvarGoogleToken(t) {
    const d = ler();
    d.gtokens = d.gtokens || {};
    d.gtokens[t.email.toLowerCase()] = { ...t, email: t.email.toLowerCase() };
    gravar(d);
  },
  async removerGoogleToken(email) {
    const d = ler();
    if (d.gtokens) delete d.gtokens[email.toLowerCase()];
    gravar(d);
  },
  async obterMetaAdsToken(email) {
    const d = ler();
    return (d.matokens || {})[email.toLowerCase()] || null;
  },
  async salvarMetaAdsToken(t) {
    const d = ler();
    d.matokens = d.matokens || {};
    d.matokens[t.email.toLowerCase()] = { ...t, email: t.email.toLowerCase() };
    gravar(d);
  },
  async removerMetaAdsToken(email) {
    const d = ler();
    if (d.matokens) delete d.matokens[email.toLowerCase()];
    gravar(d);
  },
  async obterCanvaToken(email) {
    const d = ler();
    return (d.cmtokens || {})[email.toLowerCase()] || null;
  },
  async salvarCanvaToken(t) {
    const d = ler();
    d.cmtokens = d.cmtokens || {};
    d.cmtokens[t.email.toLowerCase()] = { ...t, email: t.email.toLowerCase() };
    gravar(d);
  },
  async removerCanvaToken(email) {
    const d = ler();
    if (d.cmtokens) delete d.cmtokens[email.toLowerCase()];
    gravar(d);
  },
  async salvarPaginaAgendamento(p) {
    const d = ler();
    d.paginas = d.paginas || {};
    d.paginas[p.slug] = { ...p, email: p.email.toLowerCase(), updated_at: (/* @__PURE__ */ new Date()).toISOString() };
    gravar(d);
  },
  async obterPaginaAgendamento(slug) {
    return (ler().paginas || {})[slug] || null;
  },
  async criarReservaPublica(r) {
    const d = ler();
    d.reservas = d.reservas || [];
    d.reservas.push({ ...r, id: d.reservas.length + 1, processada: false, created_at: (/* @__PURE__ */ new Date()).toISOString() });
    gravar(d);
  },
  async listarReservasPublicas(email) {
    const d = ler();
    const slugs = Object.values(d.paginas || {}).filter((p) => p.email === email.toLowerCase()).map((p) => p.slug);
    return (d.reservas || []).filter((r) => slugs.includes(r.slug) && !r.processada).slice(0, 50);
  },
  async marcarReservaProcessada(id) {
    const d = ler();
    (d.reservas || []).forEach((r) => {
      if (r.id === id) r.processada = true;
    });
    gravar(d);
  },
  async registrarUsoIA(u) {
    const d = ler();
    d.usoIA = d.usoIA || [];
    d.usoIA.unshift({ ...u, email: u.email.toLowerCase(), criadoEm: (/* @__PURE__ */ new Date()).toISOString() });
    d.usoIA = d.usoIA.slice(0, 5e3);
    gravar(d);
  },
  async listarUsoIA(email, mes) {
    return (ler().usoIA || []).filter((u) => u.email === email.toLowerCase() && u.mes === mes).slice(0, 1e3);
  },
  async obterChaveIA(email) {
    return (ler().chavesIA || {})[email.toLowerCase()] || null;
  },
  async salvarChaveIA(c) {
    const d = ler();
    d.chavesIA = d.chavesIA || {};
    d.chavesIA[c.email.toLowerCase()] = { ...c, email: c.email.toLowerCase(), updated_at: (/* @__PURE__ */ new Date()).toISOString() };
    gravar(d);
  },
  async removerChaveIA(email) {
    const d = ler();
    if (d.chavesIA) delete d.chavesIA[email.toLowerCase()];
    gravar(d);
  },
  async salvarPushInscricao(p) {
    const d = ler();
    d.pushInsc = (d.pushInsc || []).filter((x) => x.endpoint !== p.endpoint);
    d.pushInsc.push({ ...p, email: p.email.toLowerCase(), updated_at: (/* @__PURE__ */ new Date()).toISOString() });
    gravar(d);
  },
  async listarPushPorEmail(email) {
    return (ler().pushInsc || []).filter((x) => x.email === email.toLowerCase());
  },
  async removerPushInscricao(email, endpoint) {
    const d = ler();
    d.pushInsc = (d.pushInsc || []).filter((x) => !(x.email === email.toLowerCase() && x.endpoint === endpoint));
    gravar(d);
  },
  async emailDoDono(owner) {
    const p = (ler().pushInsc || []).find((x) => x.owner === owner);
    return p ? p.email : "";
  },
  async obterAvisosPrefs(email) {
    return (ler().avisosPrefs || {})[email.toLowerCase()] || null;
  },
  async salvarAvisosPrefs(p) {
    const d = ler();
    d.avisosPrefs = d.avisosPrefs || {};
    d.avisosPrefs[p.email.toLowerCase()] = { ...p, email: p.email.toLowerCase(), updated_at: (/* @__PURE__ */ new Date()).toISOString() };
    gravar(d);
  },
  async registrarSms(s) {
    const d = ler();
    d.smsLog = d.smsLog || [];
    d.smsLog.unshift({ ...s, email: s.email.toLowerCase(), criadoEm: (/* @__PURE__ */ new Date()).toISOString() });
    d.smsLog = d.smsLog.slice(0, 2e3);
    gravar(d);
  },
  async listarSms(email, mes) {
    return (ler().smsLog || []).filter((x) => x.email === email.toLowerCase() && x.mes === mes).slice(0, 500);
  },
  async salvarMetaPagina(p) {
    const d = ler();
    d.metaPaginas = (d.metaPaginas || []).filter((x) => x.pageId !== p.pageId);
    d.metaPaginas.push({ ...p, email: p.email.toLowerCase(), updated_at: (/* @__PURE__ */ new Date()).toISOString() });
    gravar(d);
  },
  async listarMetaPaginas(email) {
    return (ler().metaPaginas || []).filter((x) => x.email === email.toLowerCase());
  },
  async removerMetaPagina(email, pageId) {
    const d = ler();
    d.metaPaginas = (d.metaPaginas || []).filter((x) => !(x.email === email.toLowerCase() && x.pageId === pageId));
    gravar(d);
  },
  async donoMetaPagina(pageId) {
    return (ler().metaPaginas || []).find((x) => x.pageId === pageId) || null;
  },
  async salvarGoogleLocal(g) {
    const d = ler();
    d.googleLocais = d.googleLocais || {};
    d.googleLocais[g.email.toLowerCase()] = { ...g, email: g.email.toLowerCase(), updated_at: (/* @__PURE__ */ new Date()).toISOString() };
    gravar(d);
  },
  async obterGoogleLocal(email) {
    return (ler().googleLocais || {})[email.toLowerCase()] || null;
  },
  async listarGoogleLocais() {
    return Object.values(ler().googleLocais || {});
  },
  async salvarEventosAgendaHub(email, eventos) {
    const d = ler();
    d.agendaHub = d.agendaHub || [];
    let n = 0;
    eventos.slice(0, 200).forEach((e) => {
      const ext = e.ext_id || "";
      if (ext && d.agendaHub.some((x) => x.email === email.toLowerCase() && x.ext_id === ext)) return;
      d.agendaHub.push({ ...e, email: email.toLowerCase(), id: d.agendaHub.length + 1, created_at: (/* @__PURE__ */ new Date()).toISOString() });
      n++;
    });
    gravar(d);
    return n;
  },
  async listarEventosAgendaHub(email) {
    return (ler().agendaHub || []).filter((x) => x.email === email.toLowerCase()).slice(0, 400);
  },
  async salvarLeadMeta(l) {
    const d = ler();
    d.leadsMeta = d.leadsMeta || [];
    if (l.leadgen_id && d.leadsMeta.some((x) => x.email === l.email.toLowerCase() && x.leadgen_id === l.leadgen_id)) return;
    d.leadsMeta.unshift({ ...l, email: l.email.toLowerCase(), id: d.leadsMeta.length + 1, created_at: (/* @__PURE__ */ new Date()).toISOString() });
    d.leadsMeta = d.leadsMeta.slice(0, 500);
    gravar(d);
  },
  async listarLeadsMeta(email) {
    return (ler().leadsMeta || []).filter((x) => x.email === email.toLowerCase()).slice(0, 200);
  },
  async salvarEventosAnalytics(email, eventos) {
    const d = ler();
    d.analytics = d.analytics || [];
    const novos = eventos.slice(0, 500).map((e) => ({ ...e, email: email.toLowerCase(), created_at: (/* @__PURE__ */ new Date()).toISOString() }));
    d.analytics = [...novos, ...d.analytics].slice(0, 1e4);
    gravar(d);
    return novos.length;
  },
  async listarEventosAnalytics(email, limite) {
    return (ler().analytics || []).filter((x) => x.email === email.toLowerCase()).slice(0, Math.min(3e3, Math.max(1, limite | 0)));
  },
  async salvarGoogleMetricas(g) {
    const d = ler();
    const em = g.email.toLowerCase();
    d.googleMetricas = (d.googleMetricas || []).filter((x) => !(x.email === em && x.mes === g.mes));
    d.googleMetricas.push({ ...g, email: em, updated_at: (/* @__PURE__ */ new Date()).toISOString() });
    gravar(d);
  },
  async listarGoogleMetricas(email) {
    return (ler().googleMetricas || []).filter((x) => x.email === email.toLowerCase()).sort((a, b) => String(b.mes).localeCompare(String(a.mes))).slice(0, 24);
  },
  async registrarAuditoriaMelhoria(a) {
    const d = ler();
    d.melhoriaAuditorias = d.melhoriaAuditorias || [];
    d.melhoriaAuditorias.unshift({ ...a, email: a.email.toLowerCase(), criadoEm: (/* @__PURE__ */ new Date()).toISOString() });
    d.melhoriaAuditorias = d.melhoriaAuditorias.slice(0, 200);
    gravar(d);
  },
  async listarAuditoriasMelhoria(email) {
    return (ler().melhoriaAuditorias || []).filter((x) => x.email === email.toLowerCase()).slice(0, 24);
  },
  async salvarSiteDominio(s) {
    const d = ler();
    d.sitesDominios = d.sitesDominios || [];
    const reg = { ...s, email: s.email.toLowerCase(), dominio: String(s.dominio || "").toLowerCase(), updated_at: (/* @__PURE__ */ new Date()).toISOString() };
    const i = d.sitesDominios.findIndex((x) => x.email === reg.email && x.dominio === reg.dominio);
    if (i >= 0) d.sitesDominios[i] = reg;
    else d.sitesDominios.unshift(reg);
    d.sitesDominios = d.sitesDominios.slice(0, 200);
    gravar(d);
  },
  async listarSitesDominios(email) {
    return (ler().sitesDominios || []).filter((x) => x.email === email.toLowerCase()).slice(0, 50);
  },
  async salvarMidiaProjeto(p) {
    const d = ler();
    const em = p.email.toLowerCase();
    d.midiaProjetos = (d.midiaProjetos || []).filter((x) => !(x.email === em && x.id === p.id));
    d.midiaProjetos.unshift({ ...p, email: em, atualizadoEm: (/* @__PURE__ */ new Date()).toISOString() });
    d.midiaProjetos = d.midiaProjetos.slice(0, 200);
    gravar(d);
  },
  async listarMidiaProjetos(email) {
    return (ler().midiaProjetos || []).filter((x) => x.email === email.toLowerCase()).slice(0, 40);
  },
  async removerMidiaProjeto(email, id) {
    const d = ler();
    d.midiaProjetos = (d.midiaProjetos || []).filter((x) => !(x.email === email.toLowerCase() && x.id === id));
    gravar(d);
  },
  async salvarIntegracaoConta(i) {
    const d = ler();
    const em = i.email.toLowerCase();
    d.integracoesConta = (d.integracoesConta || []).filter((x) => !(x.email === em && x.integracao === i.integracao));
    d.integracoesConta.push({ ...i, email: em, updated_at: (/* @__PURE__ */ new Date()).toISOString() });
    gravar(d);
  },
  async listarIntegracoesConta(email) {
    return (ler().integracoesConta || []).filter((x) => x.email === email.toLowerCase());
  },
  async removerIntegracaoConta(email, integracao) {
    const d = ler();
    d.integracoesConta = (d.integracoesConta || []).filter((x) => !(x.email === email.toLowerCase() && x.integracao === integracao));
    gravar(d);
  },
  async salvarSkillAtiva(s) {
    const d = ler();
    const em = s.email.toLowerCase();
    d.skillsAtivas = (d.skillsAtivas || []).filter((x) => !(x.email === em && x.skill === s.skill));
    d.skillsAtivas.push({ ...s, email: em, nivel: s.nivel === "escrita" ? "escrita" : "leitura", updated_at: (/* @__PURE__ */ new Date()).toISOString() });
    gravar(d);
  },
  async listarSkillsAtivas(email) {
    return (ler().skillsAtivas || []).filter((x) => x.email === email.toLowerCase());
  },
  async removerSkillAtiva(email, skill) {
    const d = ler();
    d.skillsAtivas = (d.skillsAtivas || []).filter((x) => !(x.email === email.toLowerCase() && x.skill === skill));
    gravar(d);
  },
  async registrarMidiaProJob(j) {
    const d = ler();
    d.midiaProJobs = d.midiaProJobs || [];
    d.midiaProJobs.unshift({ ...j, email: j.email.toLowerCase(), id: d.midiaProJobs.length + 1, created_at: (/* @__PURE__ */ new Date()).toISOString() });
    d.midiaProJobs = d.midiaProJobs.slice(0, 300);
    gravar(d);
  },
  async listarMidiaProJobs(email) {
    return (ler().midiaProJobs || []).filter((x) => x.email === email.toLowerCase()).slice(0, 50);
  },
  async salvarProjetoUGC(p) {
    const d = ler();
    const em = p.email.toLowerCase();
    d.ugcProjetos = (d.ugcProjetos || []).filter((x) => !(x.email === em && x.id === p.id));
    d.ugcProjetos.unshift({ ...p, email: em, atualizadoEm: (/* @__PURE__ */ new Date()).toISOString() });
    d.ugcProjetos = d.ugcProjetos.slice(0, 200);
    gravar(d);
  },
  async listarProjetosUGC(email) {
    return (ler().ugcProjetos || []).filter((x) => x.email === email.toLowerCase()).slice(0, 40);
  },
  async removerProjetoUGC(email, id) {
    const d = ler();
    d.ugcProjetos = (d.ugcProjetos || []).filter((x) => !(x.email === email.toLowerCase() && x.id === id));
    gravar(d);
  }
};
function getStore() {
  if (usaSupabase()) return supabaseStore;
  if (process.env.NODE_ENV === "production") throw new Error("Armazenamento do servidor indispon\xEDvel no momento");
  return jsonStore;
}

// lib/server/uso-ia.ts
var COTAS_PLANO = {
  vitalicio: 600,
  mensal: 150,
  trial: 40,
  sem_registro: 40
};
function planoParaCota(plano) {
  const p = String(plano || "").trim().toLowerCase();
  if (p === "vitalicio" || p === "mensal" || p === "trial") return p;
  return "sem_registro";
}
function mesUsoIA(dataISO) {
  const s = String(dataISO || "").slice(0, 7);
  return /^\d{4}-\d{2}$/.test(s) ? s : (/* @__PURE__ */ new Date()).toISOString().slice(0, 7);
}
function avaliarCotaIA(plano, usoMes, chavePropria) {
  const p = planoParaCota(plano);
  const limite = COTAS_PLANO[p];
  const usado = Math.max(0, Math.floor(Number(usoMes) || 0));
  if (chavePropria) return { permitido: true, limite, usado, restante: Math.max(0, limite - usado), plano: p };
  return { permitido: usado < limite, limite, usado, restante: Math.max(0, limite - usado), plano: p };
}
function usoQueContaCota(registros) {
  return (registros || []).filter((r) => r && !r.chavePropria).length;
}

// lib/server/tts.ts
var VOZ_UNICA = { elevenlabs: "EXAVITQu4vr4xnSDxMaL", openai: "nova", gemini: "Aoede", qwen: "Cherry" };
var ESTILOS_VOZ = [
  { id: "natural", nome: "Natural", desc: "Conversa do dia a dia, como uma pessoa falando com voc\xEA", tom: 1, ritmo: 1, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "locutor", nome: "Locutor", desc: "Voz de r\xE1dio e an\xFAncio, firme e presente", tom: 0.85, ritmo: 0.98, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "animado", nome: "Animado", desc: "Energia alta para ofertas e chamadas", tom: 1.15, ritmo: 1.08, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "calmo", nome: "Calmo", desc: "Suave e acolhedor, para cuidar e explicar", tom: 0.95, ritmo: 0.9, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "comercial", nome: "Comercial", desc: "Direto e confiante, feito para vender", tom: 1.05, ritmo: 1.02, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "narrador", nome: "Narrador", desc: "Tom de document\xE1rio para contar hist\xF3rias", tom: 0.8, ritmo: 0.92, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen }
];
function vozElevenUnica(env) {
  return String(env.ELEVENLABS_VOICE_ID || "").trim() || VOZ_UNICA.elevenlabs;
}
var LIMITE_TEXTO_VOZ = 2400;
function estiloVozPorId(id) {
  const v = String(id || "").trim().toLowerCase();
  return ESTILOS_VOZ.find((e) => e.id === v) || ESTILOS_VOZ[0];
}
function escadaVoz(env) {
  return [
    { id: "elevenlabs", nome: "ElevenLabs", ligado: !!String(env.ELEVENLABS_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.3 },
    { id: "openai", nome: "OpenAI", ligado: !!String(env.OPENAI_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.015 },
    { id: "gemini", nome: "Gemini", ligado: !!String(env.GEMINI_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.02 },
    { id: "qwen", nome: "Qwen3-TTS", ligado: !!String(env.DASHSCOPE_API_KEY || "").trim(), custoPorMilCaracteresUSD: 0.02 },
    { id: "navegador", nome: "Voz do navegador", ligado: true, custoPorMilCaracteresUSD: 0 }
  ];
}
function provedorVozAtivo(env) {
  return escadaVoz(env).find((p) => p.ligado) || escadaVoz(env)[4];
}
function limparTextoFaladoServidor(texto) {
  let t = String(texto || "").normalize("NFC");
  t = t.replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, "$1");
  t = t.replace(/&amp;/gi, " e ").replace(/&lt;/gi, " ").replace(/&gt;/gi, " ").replace(/&quot;/gi, " ").replace(/&#39;|&apos;/gi, " ").replace(/&nbsp;/gi, " ").replace(/&[a-z]+;/gi, " ");
  t = t.replace(/<[^>]+>/g, " ");
  t = t.replace(/\s&\s/g, " e ").replace(/&/g, " ");
  t = t.replace(/[*_`#~^´`¨¸]/g, " ");
  t = t.replace(/[\u0300-\u036F]/g, "");
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{FE0F}]/gu, " ");
  t = t.replace(/…/g, ". ").replace(/[—–]/g, ", ").replace(/·/g, ", ").replace(/•/g, ", ");
  t = t.replace(/@/g, " ").replace(/\//g, ", ").replace(/\\/g, ", ").replace(/\+/g, " mais ").replace(/=/g, " ");
  t = t.replace(/["“”«»]/g, " ").replace(/['‘’]/g, " ");
  t = t.replace(/\$/g, " ").replace(/%/g, " por cento ").replace(/[()\[\]{}<>|]/g, " ");
  t = t.replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").replace(/([.,!?;:])(\S)/g, "$1 $2").replace(/([.,!?;:])\s*([.,!?;:])/g, "$1").trim();
  return t;
}
function custoEstimadoVoz(texto, provedor) {
  const caracteres = String(texto || "").trim().length;
  const custoUSD = Math.round(caracteres / 1e3 * provedor.custoPorMilCaracteresUSD * 1e5) / 1e5;
  const detalhe = provedor.id === "navegador" ? "voz do navegador, sem custo de gera\xE7\xE3o" : caracteres + " caracteres no " + provedor.nome + ", estimativa do provedor";
  return { custoUSD, caracteres, detalhe };
}
function validarPedidoFala(texto, estilo) {
  const t = String(texto || "").trim();
  if (t.length < 2) return { ok: false, erro: "escreva ou dite o texto que voc\xEA quer ouvir" };
  if (t.length > LIMITE_TEXTO_VOZ) return { ok: false, erro: "texto grande demais: o limite \xE9 " + LIMITE_TEXTO_VOZ + " caracteres por fala. Divida em partes menores." };
  const e = String(estilo || "").trim().toLowerCase();
  if (e && !ESTILOS_VOZ.some((x) => x.id === e)) return { ok: false, erro: "estilo de voz desconhecido" };
  return { ok: true, erro: "" };
}
function montarCorpoElevenLabs(texto, estilo) {
  return {
    text: String(texto).trim(),
    model_id: "eleven_multilingual_v2",
    voice_settings: { stability: 0.5, similarity_boost: 0.75 }
  };
}
function montarCorpoOpenAI(texto, estilo) {
  return { model: "tts-1", input: String(texto).trim(), voice: estilo.openai, response_format: "mp3" };
}
function montarCorpoGemini(texto, estilo) {
  return {
    contents: [{ parts: [{ text: "Fale em portugu\xEAs brasileiro, com naturalidade: " + String(texto).trim() }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: estilo.gemini } } }
    }
  };
}
function extrairAudioGemini(j) {
  const parte = j?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data) || {};
  return {
    audioBase64: String(parte?.inlineData?.data || ""),
    mime: String(parte?.inlineData?.mimeType || "audio/wav")
  };
}
function ordemProvedoresVoz(env) {
  return escadaVoz(env).filter((p) => p.ligado && p.id !== "navegador");
}
function classificarErroProvedorVoz(status, corpo) {
  const texto = JSON.stringify(corpo || "").toLowerCase();
  if (status === 429 || texto.includes("quota") || texto.includes("insufficient") || texto.includes("credit")) {
    return { classe: "limite", aviso: "A voz premium atingiu o limite deste per\xEDodo: quem fala agora \xE9 a voz mais natural do seu aparelho, sem sil\xEAncio." };
  }
  if (status === 401 || status === 403) {
    return { classe: "acesso", aviso: "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho." };
  }
  if (status === 400 || status === 404 || status === 422) {
    return { classe: "pedido", aviso: "A voz premium n\xE3o conseguiu falar este texto: quem fala \xE9 a voz mais natural do seu aparelho." };
  }
  return { classe: "temporario", aviso: "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho." };
}
function registrarLimiteVozPremium() {
  try {
    globalThis.__eliteVozOrcamento = { estado: "limite", quando: (/* @__PURE__ */ new Date()).toISOString() };
  } catch {
  }
}
function orcamentoVozAtual() {
  try {
    const o = globalThis.__eliteVozOrcamento;
    if (o && o.estado === "limite") return "limite";
  } catch {
  }
  return "ok";
}
function vozPremiumEmLimite() {
  return orcamentoVozAtual() === "limite";
}
function frasePreviaVoz(estilo, empresa) {
  const nome = String(empresa || "").trim();
  const base = nome ? "Ol\xE1! Eu sou a voz do sistema da " + nome + ". " : "Ol\xE1! Eu sou a voz do seu sistema. ";
  return base + "\xC9 assim que eu falo no estilo " + estilo.nome.toLowerCase() + ".";
}

// lib/server/handlers/voz-estudio.ts
var URL_ELEVENLABS = "https://api.elevenlabs.io/v1/text-to-speech/";
var URL_OPENAI = "https://api.openai.com/v1/audio/speech";
var URL_GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent";
var URL_QWEN = "https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";
async function falarElevenLabs(texto, estilo, chave) {
  const r = await fetch(URL_ELEVENLABS + vozElevenUnica(process.env), {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": chave },
    body: JSON.stringify(montarCorpoElevenLabs(texto, estilo))
  });
  if (!r.ok) return { status: r.status, corpo: await r.text().catch(() => "") };
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return { status: 502 };
  return { audioBase64: buf.toString("base64"), mime: "audio/mpeg", status: 200 };
}
async function falarOpenAI(texto, estilo, chave) {
  const r = await fetch(URL_OPENAI, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
    body: JSON.stringify(montarCorpoOpenAI(texto, estilo))
  });
  if (!r.ok) return { status: r.status, corpo: await r.text().catch(() => "") };
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return { status: 502 };
  return { audioBase64: buf.toString("base64"), mime: "audio/mpeg", status: 200 };
}
async function falarGemini(texto, estilo, chave) {
  const r = await fetch(URL_GEMINI, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
    body: JSON.stringify(montarCorpoGemini(texto, estilo))
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status, corpo: j };
  const a = extrairAudioGemini(j);
  return a.audioBase64 ? { ...a, status: 200 } : { status: 502 };
}
async function falarQwen(texto, estilo, chave) {
  const r = await fetch(URL_QWEN, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
    body: JSON.stringify({ model: "qwen3-tts-flash", input: { text: String(texto).trim().slice(0, 600), voice: estilo.qwen, language_type: "Portuguese" } })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status, corpo: j };
  const url = String(j?.output?.audio?.url || "").trim();
  return url ? { audioUrl: url, status: 200 } : { status: 502 };
}
var cacheAudioVoz = /* @__PURE__ */ new Map();
function chaveCacheAudio(texto, estiloId) {
  let h = 0;
  const txt = estiloId + "\n" + texto;
  for (let i = 0; i < txt.length; i++) h = h * 31 + txt.charCodeAt(i) >>> 0;
  return "v" + h + ":" + texto.length;
}
async function gerarFalaUm(texto, estilo, provedor) {
  if (provedor.id === "elevenlabs") return falarElevenLabs(texto, estilo, String(process.env.ELEVENLABS_API_KEY || "").trim());
  if (provedor.id === "openai") return falarOpenAI(texto, estilo, String(process.env.OPENAI_API_KEY || "").trim());
  if (provedor.id === "gemini") return falarGemini(texto, estilo, String(process.env.GEMINI_API_KEY || "").trim());
  if (provedor.id === "qwen") return falarQwen(texto, estilo, String(process.env.DASHSCOPE_API_KEY || "").trim());
  return { status: 400 };
}
async function gerarFala(texto, estilo) {
  const ordem = ordemProvedoresVoz(process.env);
  let ultimoAviso = "A voz premium n\xE3o respondeu agora: quem fala \xE9 a voz mais natural do seu aparelho.";
  let ultimaClasse = "temporario";
  for (const p of ordem) {
    if (p.id === "elevenlabs" && vozPremiumEmLimite()) {
      ultimaClasse = "limite";
      ultimoAviso = "A voz premium atingiu o limite deste per\xEDodo: quem fala agora \xE9 a voz mais natural do seu aparelho, sem sil\xEAncio.";
      continue;
    }
    try {
      const r = await gerarFalaUm(texto, estilo, p);
      if (r.audioBase64 || r.audioUrl) return { ok: true, audio: r, provedor: p };
      const c = classificarErroProvedorVoz(r.status, r.corpo);
      if (c.classe === "limite" && p.id === "elevenlabs") registrarLimiteVozPremium();
      ultimoAviso = c.aviso;
      ultimaClasse = c.classe;
    } catch {
      const c = classificarErroProvedorVoz(0, "");
      ultimoAviso = c.aviso;
      ultimaClasse = c.classe;
    }
  }
  return { ok: false, aviso: ultimoAviso, classe: ultimaClasse };
}
async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "m\xE9todo n\xE3o permitido" });
  try {
    const u = usuarioDaSessaoLocal(req) || await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sess\xE3o inv\xE1lida" });
    const email = String(u.email || "").toLowerCase();
    const action = String(req.body?.action || "");
    const provedor = provedorVozAtivo(process.env);
    if (action === "ping") {
      return res.status(200).json({ ok: true, premium: provedor.id !== "navegador", provedor: provedor.id, nomeProvedor: provedor.nome });
    }
    if (action === "estilos") {
      return res.status(200).json({
        ok: true,
        estilos: ESTILOS_VOZ.map((e) => ({ id: e.id, nome: e.nome, desc: e.desc, tom: e.tom, ritmo: e.ritmo })),
        provedorAtivo: provedor.id,
        nomeProvedor: provedor.nome,
        premium: provedor.id !== "navegador",
        escada: escadaVoz(process.env).map((p) => ({ id: p.id, nome: p.nome, ligado: p.ligado }))
      });
    }
    const previa = action === "previa";
    if (action !== "falar" && action !== "estimar" && !previa) return res.status(400).json({ error: "a\xE7\xE3o inv\xE1lida" });
    const estilo = estiloVozPorId(req.body?.estilo);
    const texto = limparTextoFaladoServidor(previa ? frasePreviaVoz(estilo, String(req.body?.empresa || "")) : String(req.body?.texto || ""));
    const v = validarPedidoFala(texto, estilo.id);
    if (!v.ok) return res.status(400).json({ error: v.erro });
    const est = custoEstimadoVoz(texto, provedor);
    if (action === "estimar") {
      return res.status(200).json({ ok: true, provedor: provedor.id, nomeProvedor: provedor.nome, premium: provedor.id !== "navegador", custoEstimadoUSD: est.custoUSD, caracteres: est.caracteres, detalhe: est.detalhe });
    }
    if (provedor.id === "navegador") {
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, aviso: "A voz premium com IA est\xE1 a caminho: por enquanto quem fala \xE9 a voz do seu navegador, no estilo escolhido." });
    }
    const mes = mesUsoIA((/* @__PURE__ */ new Date()).toISOString());
    let plano = "sem_registro";
    let registros = [];
    try {
      const a = await getStore().obterAssinatura(email);
      if (a) plano = a.plano;
    } catch {
    }
    try {
      registros = await getStore().listarUsoIA(email, mes);
    } catch {
    }
    let permitido = true;
    try {
      permitido = avaliarCotaIA(plano, usoQueContaCota(registros), false).permitido;
    } catch {
      permitido = true;
    }
    if (!permitido) {
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, cotaEsgotada: true, aviso: "Voc\xEA j\xE1 usou as a\xE7\xF5es de IA deste m\xEAs do seu plano. A voz do navegador continua falando no estilo escolhido." });
    }
    const chaveCache = chaveCacheAudio(texto, estilo.id);
    const emCache = cacheAudioVoz.get(chaveCache);
    const resultado = emCache && Date.now() - emCache.quando < 6 * 60 * 60 * 1e3 ? { ok: true, audio: emCache.audio, provedor: emCache.provedor } : await gerarFala(texto, estilo);
    if (resultado.ok && !emCache) {
      cacheAudioVoz.set(chaveCache, { audio: resultado.audio, provedor: resultado.provedor, quando: Date.now() });
      if (cacheAudioVoz.size > 120) cacheAudioVoz.delete(cacheAudioVoz.keys().next().value);
    }
    if (resultado.ok === false) {
      const falha = resultado;
      return res.status(200).json({ ok: true, navegador: true, provedor: "navegador", estilo: estilo.id, tom: estilo.tom, ritmo: estilo.ritmo, custoUSD: 0, classeErro: falha.classe, aviso: falha.aviso });
    }
    const audio = resultado.audio;
    const provedorUsado = resultado.provedor;
    const custoReal = emCache ? { custoUSD: 0, caracteres: 0, detalhe: "cache" } : custoEstimadoVoz(texto, provedorUsado);
    if (!emCache) {
      try {
        await getStore().registrarUsoIA({ email, mes, provedor: provedorUsado.id, modelo: "tts-" + provedorUsado.id, tarefa: previa ? "voz-previa" : "voz-estudio", tokensEntrada: custoReal.caracteres, tokensSaida: 0, custoUSD: custoReal.custoUSD, chavePropria: false });
      } catch {
      }
    }
    return res.status(200).json({
      ok: true,
      navegador: false,
      provedor: provedorUsado.id,
      nomeProvedor: provedorUsado.nome,
      estilo: estilo.id,
      audioBase64: audio.audioBase64 || "",
      audioUrl: audio.audioUrl || "",
      mime: audio.mime || "audio/mpeg",
      custoUSD: custoReal.custoUSD,
      caracteres: custoReal.caracteres
    });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a fala" });
  }
}
export {
  handler as default
};
