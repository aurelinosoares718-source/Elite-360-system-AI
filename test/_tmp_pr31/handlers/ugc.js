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
async function usuarioDaSessao(req) {
  const m = /^Bearer\s+(.+)$/i.exec(header(req, "authorization"));
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, ""), key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || "";
  if (!m) return devUsuario(req);
  if (!url || !key) return null;
  try {
    const r = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + m[1] } });
    if (!r.ok) return null;
    const j = await r.json();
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

// lib/server/handlers/fal.ts
var FAL_VIDEO_T2V = "minimax/h3-max/text-to-video";
var FAL_VIDEO_I2V = "minimax/h3-max/image-to-video";
function proporcaoVideoFal(formato) {
  return String(formato || "").trim().toLowerCase() === "stories" ? "9:16" : "16:9";
}
function duracaoVideoFal(duracao) {
  return String(duracao || "").trim() === "10" ? "10" : "5";
}
function montarCorpoVideoH3(prompt, imageUrl, formato, duracao, nicho, empresa) {
  const p = String(prompt || "").trim();
  const img = String(imageUrl || "").trim();
  const n = String(nicho || "").trim();
  const e = String(empresa || "").trim();
  const direcao = " Dire\xE7\xE3o: c\xE2mera est\xE1vel, um movimento s\xF3, sem corte brusco; luz natural do ambiente; som ambiente realista, sem m\xFAsica por cima da fala; se houver fala, ela sai exatamente como escrita entre aspas, em portugu\xEAs, com boca sincronizada; enquadramento com respiro no topo para a legenda entrar depois; nada de texto, logotipo ou marca dentro do v\xEDdeo.";
  const texto = (n || e ? "V\xEDdeo curto para " + (e ? "a empresa " + e : "uma empresa") + (n ? " do nicho " + n : "") + ": " : "") + p + direcao;
  const corpo = {
    prompt: texto,
    duration: duracaoVideoFal(duracao),
    resolution: "768p",
    prompt_expansion_mode: "on",
    enable_safety_checker: true
  };
  if (img) {
    corpo.image_url = img;
    return { modelo: FAL_VIDEO_I2V, corpo };
  }
  corpo.aspect_ratio = proporcaoVideoFal(formato);
  return { modelo: FAL_VIDEO_T2V, corpo };
}
function extrairVideoFal(j) {
  const v = j?.video || j?.data?.video || null;
  return String(v?.url || "").trim();
}
function extrairStatusUrlFal(j) {
  return String(j?.response_url || j?.status_url || "").trim();
}
function resolverChaveFal(chaveServidor) {
  const central = String(chaveServidor || "").trim();
  if (central) return { chave: central, origem: "centralizada" };
  return { chave: "", origem: "nenhuma" };
}

// lib/server/handlers/video.ts
function proporcaoRunway(formato) {
  return String(formato || "").trim().toLowerCase() === "stories" ? "720:1280" : "1280:720";
}
function montarCorpoRunway(prompt, imageUrl, formato, duracao, nicho, empresa) {
  const p = String(prompt || "").trim();
  const img = String(imageUrl || "").trim();
  const n = String(nicho || "").trim();
  const e = String(empresa || "").trim();
  const texto = (n || e ? "V\xEDdeo curto para " + (e ? "a empresa " + e : "uma empresa") + (n ? " do nicho " + n : "") + ": " : "") + p;
  const dur = duracaoVideoFal(duracao) === "10" ? 10 : 5;
  if (img) {
    return { rota: "/image_to_video", corpo: { model: "gen4_turbo", promptImage: img, promptText: texto, ratio: proporcaoRunway(formato), duration: dur } };
  }
  return { rota: "/text_to_video", corpo: { model: "gen4_turbo", promptText: texto, ratio: proporcaoRunway(formato), duration: dur } };
}
function extrairTarefaRunway(j) {
  return String(j?.id || "").trim();
}
function extrairVideoRunway(j) {
  if (String(j?.status || "").toUpperCase() !== "SUCCEEDED") return "";
  const saida = j?.output;
  if (Array.isArray(saida)) return String(saida[0] || "").trim();
  return String(saida || "").trim();
}
function estadoRunway(j) {
  const s = String(j?.status || "").toUpperCase();
  if (s === "SUCCEEDED") return "pronto";
  if (s === "FAILED" || s === "CANCELLED") return "falhou";
  return "pendente";
}

// lib/server/ugc.ts
var ESTILOS_UGC = [
  { id: "indicacao", rotulo: "Indica\xE7\xE3o de amiga", direcao: "tom de quem indica para uma amiga, conversa leve e direta" },
  { id: "reacao", rotulo: "Rea\xE7\xE3o", direcao: "rea\xE7\xE3o espont\xE2nea ao ver ou usar, surpresa contida e natural" },
  { id: "mostrando", rotulo: "Mostrando o produto", direcao: "mostra o produto ou o servi\xE7o em uso, sem virar apresenta\xE7\xE3o de venda" }
];
var PERSONAS_UGC = {
  saude: [
    { id: "saude-1", rotulo: "Cliente no espelho de casa", pessoa: "mulher brasileira, 34 anos, roupa de casa simples, cabelo preso, sem maquiagem pesada", cenario: "banheiro de apartamento com luz natural da janela, objetos do dia a dia na pia", acao: "fala olhando para a c\xE2mera enquanto arruma o cabelo" },
    { id: "saude-2", rotulo: "Cliente no carro depois da sess\xE3o", pessoa: "mulher brasileira, 41 anos, blusa simples, \xF3culos de grau", cenario: "banco do motorista com o carro parado, luz do dia entrando pela janela", acao: "fala para a c\xE2mera com o cinto ainda posto, tom de quem acabou de sair" },
    { id: "saude-3", rotulo: "Cliente na cozinha de manh\xE3", pessoa: "homem brasileiro, 38 anos, camiseta lisa, barba por fazer", cenario: "cozinha de casa pela manh\xE3, x\xEDcara na m\xE3o, luz natural", acao: "fala entre um gole e outro, olhando para a c\xE2mera" }
  ],
  imob: [
    { id: "imob-1", rotulo: "Compradora visitando o im\xF3vel", pessoa: "mulher brasileira, 36 anos, roupa casual de fim de semana", cenario: "sala vazia de apartamento em visita, luz natural das janelas grandes", acao: "anda devagar pela sala falando para a c\xE2mera" },
    { id: "imob-2", rotulo: "Comprador na porta do pr\xE9dio", pessoa: "homem brasileiro, 44 anos, camisa social sem gravata", cenario: "cal\xE7ada em frente ao pr\xE9dio, fim de tarde, rua movimentada ao fundo", acao: "fala para a c\xE2mera apontando o pr\xE9dio com a cabe\xE7a" },
    { id: "imob-3", rotulo: "Casal decidindo em casa", pessoa: "mulher brasileira, 32 anos, roupa de casa, cabelo solto", cenario: "mesa da cozinha com pap\xE9is e uma planta, luz natural", acao: "fala para a c\xE2mera como quem conta a novidade para a fam\xEDlia" }
  ],
  info: [
    { id: "info-1", rotulo: "Aluna estudando no quarto", pessoa: "mulher brasileira, 27 anos, moletom simples, fone no pesco\xE7o", cenario: "quarto com escrivaninha, caderno aberto e lumin\xE1ria acesa", acao: "fala para a c\xE2mera pausando a anota\xE7\xE3o" },
    { id: "info-2", rotulo: "Aluno no intervalo do trabalho", pessoa: "homem brasileiro, 31 anos, camisa polo, crach\xE1 no bolso", cenario: "\xE1rea externa do trabalho, luz do dia, movimento ao fundo", acao: "fala r\xE1pido para a c\xE2mera no intervalo" },
    { id: "info-3", rotulo: "Aluna no sof\xE1 \xE0 noite", pessoa: "mulher brasileira, 39 anos, roupa confort\xE1vel de casa", cenario: "sof\xE1 da sala \xE0 noite, notebook fechado ao lado, luz quente da sala", acao: "fala para a c\xE2mera em tom de conversa" }
  ],
  servicos: [
    { id: "serv-1", rotulo: "Cliente no escrit\xF3rio", pessoa: "homem brasileiro, 45 anos, camisa social, ambiente de trabalho real", cenario: "mesa de escrit\xF3rio com computador e pap\xE9is, luz natural da janela", acao: "fala para a c\xE2mera entre uma tarefa e outra" },
    { id: "serv-2", rotulo: "Cliente na loja dela", pessoa: "mulher brasileira, 38 anos, uniforme simples do pr\xF3prio neg\xF3cio", cenario: "balc\xE3o da pr\xF3pria loja, prateleiras ao fundo, luz do dia", acao: "fala para a c\xE2mera apoiada no balc\xE3o" },
    { id: "serv-3", rotulo: "Cliente no carro entre compromissos", pessoa: "mulher brasileira, 42 anos, blazer leve, maquiagem leve", cenario: "banco do motorista com o carro parado, luz do dia", acao: "fala para a c\xE2mera antes de sair para o pr\xF3ximo compromisso" }
  ],
  produto: [
    { id: "prod-1", rotulo: "Cliente em casa com o produto", pessoa: "mulher brasileira, 30 anos, roupa de casa, cabelo preso", cenario: "cozinha de apartamento, bancada com objetos do dia a dia, luz natural", acao: "segura o produto e fala para a c\xE2mera" },
    { id: "prod-2", rotulo: "Cliente abrindo a encomenda", pessoa: "homem brasileiro, 29 anos, camiseta estampada simples", cenario: "mesa da sala com a caixa rec\xE9m-aberta, luz natural", acao: "mostra o produto para a c\xE2mera enquanto fala" },
    { id: "prod-3", rotulo: "Cliente na rua depois da compra", pessoa: "mulher brasileira, 47 anos, roupa casual, sacola na m\xE3o", cenario: "cal\xE7ada movimentada em frente \xE0 loja, luz do dia", acao: "fala para a c\xE2mera andando devagar" }
  ],
  outros: [
    { id: "out-1", rotulo: "Cliente em casa", pessoa: "mulher brasileira, 35 anos, roupa simples do dia a dia", cenario: "sala de casa com luz natural, objetos comuns ao fundo", acao: "fala para a c\xE2mera em tom de conversa" },
    { id: "out-2", rotulo: "Cliente no trabalho", pessoa: "homem brasileiro, 40 anos, roupa de trabalho comum", cenario: "ambiente de trabalho real, luz do dia", acao: "fala para a c\xE2mera numa pausa r\xE1pida" },
    { id: "out-3", rotulo: "Cliente na rua", pessoa: "mulher brasileira, 28 anos, roupa casual", cenario: "rua do bairro, luz do dia, movimento natural ao fundo", acao: "fala para a c\xE2mera enquanto anda" }
  ]
};
var PERSONAS_SUBNICHO_UGC = {
  restaurante: [
    { id: "rest-1", rotulo: "Cliente esperando o pedido", pessoa: "mulher brasileira, 33 anos, roupa de casa, cabelo preso", cenario: "cozinha de casa \xE0 noite, mesa posta simples, luz quente", acao: "fala para a c\xE2mera enquanto espera a entrega" },
    { id: "rest-2", rotulo: "Cliente no almo\xE7o", pessoa: "homem brasileiro, 36 anos, camiseta lisa", cenario: "mesa de almo\xE7o em casa, prato \xE0 frente, luz natural", acao: "fala para a c\xE2mera entre uma garfada e outra" }
  ],
  dentista: [
    { id: "dent-1", rotulo: "Paciente no espelho", pessoa: "mulher brasileira, 38 anos, roupa simples, sem maquiagem pesada", cenario: "banheiro de casa, luz natural da janela", acao: "fala para a c\xE2mera sorrindo de leve, sem exagero" },
    { id: "dent-2", rotulo: "Paciente no carro", pessoa: "homem brasileiro, 47 anos, camisa social", cenario: "banco do motorista com o carro parado, luz do dia", acao: "fala para a c\xE2mera em tom tranquilo" }
  ],
  salao: [
    { id: "sal-1", rotulo: "Cliente saindo do sal\xE3o", pessoa: "mulher brasileira, 31 anos, cabelo rec\xE9m-arrumado, roupa casual", cenario: "cal\xE7ada em frente ao sal\xE3o, luz do dia", acao: "fala para a c\xE2mera passando a m\xE3o no cabelo" },
    { id: "sal-2", rotulo: "Cliente no espelho de casa", pessoa: "mulher brasileira, 26 anos, roupa de casa", cenario: "quarto com espelho e luz natural", acao: "fala para a c\xE2mera mostrando o visual" }
  ],
  academia: [
    { id: "aca-1", rotulo: "Aluno depois do treino", pessoa: "homem brasileiro, 30 anos, roupa de treino, toalha no ombro", cenario: "\xE1rea externa da academia, luz do dia, garrafa na m\xE3o", acao: "fala para a c\xE2mera ainda recuperando o f\xF4lego" },
    { id: "aca-2", rotulo: "Aluna em casa", pessoa: "mulher brasileira, 34 anos, roupa de treino simples", cenario: "sala de casa com tapete de exerc\xEDcio, luz natural", acao: "fala para a c\xE2mera sentada no tapete" }
  ],
  pet: [
    { id: "pet-1", rotulo: "Tutora com o pet no colo", pessoa: "mulher brasileira, 36 anos, roupa de casa, cachorro pequeno no colo", cenario: "sof\xE1 de casa, luz natural, brinquedo do pet ao lado", acao: "fala para a c\xE2mera fazendo carinho no pet" },
    { id: "pet-2", rotulo: "Tutor voltando do banho e tosa", pessoa: "homem brasileiro, 39 anos, camiseta simples, guia na m\xE3o", cenario: "cal\xE7ada em frente ao pet shop, luz do dia", acao: "fala para a c\xE2mera com o pet ao lado" }
  ],
  advocacia: [
    { id: "adv-1", rotulo: "Cliente no escrit\xF3rio dele", pessoa: "homem brasileiro, 48 anos, camisa social, ambiente de trabalho", cenario: "mesa de trabalho com pap\xE9is organizados, luz natural", acao: "fala para a c\xE2mera em tom s\xE9rio e calmo" },
    { id: "adv-2", rotulo: "Cliente em casa", pessoa: "mulher brasileira, 44 anos, roupa simples", cenario: "mesa da cozinha com documentos, luz natural", acao: "fala para a c\xE2mera como quem finalmente entendeu o caminho" }
  ],
  escola: [
    { id: "esc-1", rotulo: "Aluna praticando em casa", pessoa: "mulher brasileira, 24 anos, moletom simples, caderno na m\xE3o", cenario: "quarto com escrivaninha, luz natural", acao: "fala para a c\xE2mera depois de praticar" },
    { id: "esc-2", rotulo: "Aluno no intervalo", pessoa: "homem brasileiro, 28 anos, roupa casual", cenario: "\xE1rea externa com movimento ao fundo, luz do dia", acao: "fala para a c\xE2mera no intervalo do trabalho" }
  ],
  automotiva: [
    { id: "auto-1", rotulo: "Cliente ao lado do carro", pessoa: "homem brasileiro, 41 anos, camiseta lisa, bon\xE9", cenario: "garagem de casa com o carro limpo ao fundo, luz do dia", acao: "fala para a c\xE2mera passando a m\xE3o no cap\xF4" },
    { id: "auto-2", rotulo: "Cliente no carro", pessoa: "mulher brasileira, 37 anos, roupa casual", cenario: "banco do motorista com o carro parado, interior limpo, luz do dia", acao: "fala para a c\xE2mera mostrando o interior" }
  ]
};
var RESTRICOES_CANAL_UGC = {
  "reels-organico": { rotulo: "Reels org\xE2nico", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "transi\xE7\xF5es"] },
  anuncio: { rotulo: "An\xFAncio", naoIncluir: ["legendas queimadas", "textos na tela", "logos de terceiros", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "promessa de resultado na tela"] },
  tiktok: { rotulo: "TikTok", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "efeitos de transi\xE7\xE3o"] },
  shorts: { rotulo: "Shorts", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "bordas ou molduras"] }
};
function personasUGC(tipo, subnicho) {
  const sub = String(subnicho || "").trim().toLowerCase();
  if (sub && PERSONAS_SUBNICHO_UGC[sub]) return PERSONAS_SUBNICHO_UGC[sub];
  return PERSONAS_UGC[String(tipo || "outros")] || PERSONAS_UGC.outros;
}
function contarPalavras(frase) {
  return String(frase || "").trim().split(/\s+/).filter(Boolean).length;
}
function tempoFalaSeg(frase) {
  return Math.round(contarPalavras(frase) / 2.2 * 10) / 10;
}
function limparFrase(frase) {
  let f = String(frase || "").replace(/\s+/g, " ").trim();
  const palavras = f.split(" ").filter(Boolean);
  if (palavras.length > 18) f = palavras.slice(0, 18).join(" ").replace(/[,;:]$/, "") + ".";
  if (f && !/[.!?]$/.test(f)) f += ".";
  return f;
}
function contextoOfertaUGC(oferta, perfil) {
  const o = oferta || {};
  const pf = perfil || {};
  const ng = pf.negocio || {};
  const produto = String(o.nome || ng.oferta || pf.empresa || "o servi\xE7o").trim().slice(0, 80);
  const inclui = (Array.isArray(o.inclui) ? o.inclui : []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 4);
  const entrega = (inclui.length ? inclui.join(", ") : String(o.promessa || "").trim()).slice(0, 160);
  const publico = String(o.publico || ng.publico || "quem precisa disso no dia a dia").trim().slice(0, 80);
  const provas = String(o.provas || ng.briefing && ng.briefing.provas || "").trim();
  return {
    produto,
    entrega,
    publico,
    promessaComProva: provas ? String(o.promessa || "").trim().slice(0, 160) : "",
    temProva: !!provas
  };
}
function gerarGanchosUGC(args) {
  const pf = args.perfil || {};
  const v = args.vocab || {};
  const ctx = contextoOfertaUGC(args.oferta, pf);
  const evs = (Array.isArray(args.evidencias) ? args.evidencias : []).filter((e) => e && e.prova);
  const ev = evs[0] || null;
  const dor = Array.isArray(v.dores) && v.dores[0] || "n\xE3o saber por onde come\xE7ar";
  const servico = String(v.servico || "servi\xE7o").toLowerCase();
  const agendar = String(v.agendar || "agendar seu hor\xE1rio");
  const produtoCurto = ctx.produto.length > 34 ? servico : ctx.produto.toLowerCase();
  const base = [
    { estilo: "indicacao", frase: "Gente, olha essa ideia pra quem sofre com " + dor + ": " + produtoCurto + ".", angulo: ev ? "dor do nicho com evid\xEAncia do radar" : "dor do nicho declarada no perfil" },
    { estilo: "reacao", frase: "Eu n\xE3o esperava, mas foi s\xF3 " + agendar + " que eu entendi o caminho.", angulo: "rea\xE7\xE3o ao pr\xF3ximo passo, sem promessa de resultado" },
    { estilo: "mostrando", frase: "Olha como funciona: " + (ctx.entrega ? ctx.entrega.split(",")[0].toLowerCase() : "o atendimento") + ", simples assim, sem complica\xE7\xE3o.", angulo: "mostra a entrega real da oferta" }
  ];
  if (ctx.promessaComProva) {
    base[0] = { estilo: "indicacao", frase: "Gente, " + ctx.promessaComProva.replace(/\.$/, "").toLowerCase() + ". Foi assim comigo.", angulo: "promessa com prova registrada na oferta" };
  }
  return base.map((b) => {
    const frase = limparFrase(b.frase);
    return { estilo: b.estilo, frase, palavras: contarPalavras(frase), tempoSeg: tempoFalaSeg(frase), evidencia: ev, angulo: b.angulo };
  });
}
function montarPromptUGC(c) {
  const estilo = ESTILOS_UGC.find((e) => e.id === c.estilo) || ESTILOS_UGC[0];
  const canal = RESTRICOES_CANAL_UGC[String(c.canal || "reels-organico")] || RESTRICOES_CANAL_UGC["reels-organico"];
  const ctx = contextoOfertaUGC(c.oferta, c.perfil);
  const frase = limparFrase(c.frase);
  const acao = String(c.acao || c.persona.acao || "").trim();
  const prompt = [
    "V\xEDdeo vertical 9:16, estilo UGC, caseiro, gravado no celular.",
    "",
    "PESSOA: " + c.persona.pessoa + ".",
    "",
    "CEN\xC1RIO: " + c.persona.cenario + ", com objetos do dia a dia e luz natural.",
    "",
    "C\xC2MERA: selfie na m\xE3o, do peito para cima, leve tremor, sem cortes.",
    "",
    "ESTILO: " + estilo.rotulo.toLowerCase() + " (" + estilo.direcao + ").",
    "",
    "OFERTA (s\xF3 contexto): " + ctx.produto + (ctx.entrega ? ", que entrega " + ctx.entrega : "") + ", para " + ctx.publico + ".",
    "",
    "A\xC7\xC3O: " + acao + ".",
    "",
    "FALA em portugu\xEAs do Brasil, tom de conversa:",
    '"' + frase + '"',
    "",
    "\xC1UDIO: voz clara, som ambiente baixo, sem m\xFAsica.",
    "",
    "N\xC3O INCLUIR: " + canal.naoIncluir.join(", ") + "."
  ].join("\n");
  const roteiro = [
    "UGC " + estilo.rotulo + " \xB7 " + c.persona.rotulo,
    "Fala (" + contarPalavras(frase) + " palavras, cerca de " + tempoFalaSeg(frase) + "s): " + frase,
    "A\xE7\xE3o: " + acao,
    "Cen\xE1rio: " + c.persona.cenario,
    "Destino: " + canal.rotulo + ". Sem legenda queimada, sem texto na tela, sem logo, sem filtro."
  ].join("\n");
  return { prompt, roteiro, naoIncluir: canal.naoIncluir };
}
function portaoAutenticidadeUGC(prompt, frase) {
  const p = String(prompt || "");
  const f = String(frase || "");
  const tem = (re) => re.test(p);
  const itens = [
    { id: "formato", rotulo: "Vertical 9:16 caseiro", ok: tem(/9:16/) && tem(/caseiro/i), critico: true, correcao: "declare o formato vertical 9:16 caseiro, gravado no celular" },
    { id: "camera", rotulo: "Selfie na m\xE3o, peito para cima, leve tremor", ok: tem(/selfie/i) && tem(/peito para cima/i) && tem(/tremor/i), critico: true, correcao: "c\xE2mera selfie na m\xE3o, do peito para cima, com leve tremor" },
    { id: "sem-cortes", rotulo: "Tomada \xFAnica, sem cortes", ok: tem(/sem cortes/i), critico: true, correcao: "pe\xE7a tomada \xFAnica, sem cortes" },
    { id: "luz", rotulo: "Luz natural, nada de est\xFAdio", ok: tem(/luz natural/i), critico: true, correcao: "troque a luz de est\xFAdio por luz natural do ambiente" },
    { id: "cenario", rotulo: "Cen\xE1rio do dia a dia", ok: tem(/dia a dia/i), critico: false, correcao: "coloque objetos do dia a dia no cen\xE1rio" },
    { id: "audio", rotulo: "Voz clara, ambiente baixo, sem m\xFAsica", ok: tem(/sem m[úu]sica/i) && tem(/ambiente/i), critico: true, correcao: "\xE1udio com voz clara, ambiente baixo e sem m\xFAsica" },
    { id: "nao-incluir", rotulo: "Sem legenda, texto, logo e filtro", ok: tem(/N[ÃA]O INCLUIR/i) && tem(/legenda/i) && tem(/logo/i) && tem(/filtro/i), critico: true, correcao: "inclua a lista do que n\xE3o pode aparecer: legenda, texto, logo e filtro de beleza" },
    { id: "frase", rotulo: "Fala curta de conversa (at\xE9 18 palavras)", ok: contarPalavras(f) > 0 && contarPalavras(f) <= 18, critico: true, correcao: "encurte a fala para at\xE9 18 palavras, em tom de conversa" },
    { id: "oferta-contexto", rotulo: "Oferta s\xF3 como contexto", ok: tem(/OFERTA \(só contexto\)/i), critico: false, correcao: "mantenha a oferta no fundo: a fala \xE9 conversa, n\xE3o roteiro de venda" },
    { id: "sem-anuncio", rotulo: "Sem linguagem de an\xFAncio", ok: !tem(/compre agora|oferta imperd[íi]vel|promo[çc][ãa]o rel[âa]mpago|clique no link/i), critico: true, correcao: "tire a linguagem de an\xFAncio da fala e da a\xE7\xE3o" }
  ];
  const criticosOk = itens.filter((i) => i.critico).every((i) => i.ok);
  const nota = Math.round(itens.filter((i) => i.ok).length / itens.length * 100);
  return { nota, ok: criticosOk && nota >= 70, itens };
}
var RE_RESULTADO_FABRICADO = [
  /perdi\s+\d+\s*(kg|quilos)/i,
  /emagreci/i,
  /ganhei\s+R\$/i,
  /faturei/i,
  /curei/i,
  /sarou/i,
  /resultado garantido/i,
  /100%\s*(garantido|eficaz|comprovado)/i,
  /milhares de clientes/i,
  /todo mundo (está|ta) (comprando|usando)/i,
  /depoimento/i,
  /antes e depois/i
];
function governancaUGC(frase, oferta, perfil) {
  const ctx = contextoOfertaUGC(oferta, perfil);
  const bloqueios = [];
  const f = String(frase || "");
  if (RE_RESULTADO_FABRICADO.some((re) => re.test(f)) && !ctx.temProva) {
    bloqueios.push("a fala afirma um resultado que a sua oferta ainda n\xE3o prova: registre a prova real na oferta ou troque a fala pela experi\xEAncia e pelo pr\xF3ximo passo");
  }
  if (/garantido|garantia de resultado/i.test(f)) {
    bloqueios.push("garantia de resultado n\xE3o entra em UGC: fale da experi\xEAncia e do pr\xF3ximo passo");
  }
  return {
    ok: bloqueios.length === 0,
    bloqueios,
    divulgacao: "Conte\xFAdo gerado com IA a partir do roteiro aprovado por voc\xEA. Ao publicar, use a marca\xE7\xE3o de conte\xFAdo de IA que a plataforma pede e mantenha a fala fiel ao que a sua oferta prova."
  };
}
function rotaFalaUGC(env, duracaoSeg) {
  const dur = Math.min(10, Math.max(5, Number(duracaoSeg) || 8));
  if (String(env.FAL_KEY || "").trim()) {
    return { rota: "fal-nativo", nome: "V\xEDdeo com \xE1udio nativo (MiniMax H3)", custoUSD: Math.round(0.08 * dur * 100) / 100, limite: "a fala em portugu\xEAs com sincronia labial ainda est\xE1 em confer\xEAncia: assista ao resultado e aprove antes de publicar", prontoParaPublicar: false };
  }
  if (String(env.RUNWAY_API_KEY || "").trim()) {
    return { rota: "runway-voz", nome: "V\xEDdeo Runway + voz do sistema", custoUSD: Math.round(0.05 * dur * 100) / 100, limite: "o v\xEDdeo nasce sem fala: a voz entra pelo Est\xFAdio e a sincronia da boca pode n\xE3o acompanhar; confira antes de publicar", prontoParaPublicar: false };
  }
  return { rota: "guiado", nome: "Pacote pronto para gerar", custoUSD: 0, limite: "o prompt, a fala e o roteiro saem prontos para gerar no seu gerador e trazer o v\xEDdeo de volta para conferir", prontoParaPublicar: false };
}
function limparProjetoUGC(p, email) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const txt = (v, max) => String(v || "").slice(0, max);
  const id = txt(p.id, 60).trim();
  if (!id) return null;
  return {
    id,
    email: String(email || "").toLowerCase(),
    titulo: txt(p.titulo, 160) || "UGC sem t\xEDtulo",
    personaId: txt(p.personaId, 40),
    estilo: ESTILOS_UGC.some((e) => e.id === p.estilo) ? String(p.estilo) : "indicacao",
    canal: RESTRICOES_CANAL_UGC[String(p.canal || "")] ? String(p.canal) : "reels-organico",
    frase: txt(p.frase, 300),
    prompt: txt(p.prompt, 4e3),
    roteiro: txt(p.roteiro, 2e3),
    evidencia: txt(p.evidencia, 300),
    notaPortao: Math.min(100, Math.max(0, Number(p.notaPortao) || 0)),
    rota: txt(p.rota, 30),
    estado: ["rascunho", "gerando", "pronto", "guiado", "aprovado"].includes(String(p.estado || "")) ? String(p.estado) : "rascunho",
    videoUrl: /^https:\/\//.test(String(p.videoUrl || "")) ? txt(p.videoUrl, 600) : "",
    consulta: txt(p.consulta, 300),
    atualizadoEm: (/* @__PURE__ */ new Date()).toISOString()
  };
}

// lib/server/handlers/ugc.ts
var RUNWAY_URL = "https://api.dev.runwayml.com/v1";
var RUNWAY_VERSAO = "2024-11-06";
var LIMITE_ESPERA_MS = 5e4;
function vocabMinimo(perfil) {
  const v = perfil && perfil.vocabUGC || {};
  return {
    dores: Array.isArray(v.dores) ? v.dores.slice(0, 3).map((x) => String(x || "").slice(0, 80)) : [],
    servico: String(v.servico || "servi\xE7o").slice(0, 40),
    agendar: String(v.agendar || "agendar seu hor\xE1rio").slice(0, 60)
  };
}
function resolverPersona(perfil, personaId, personaCustom) {
  const tipo = String(perfil && perfil.nichoTipo || "outros");
  const sub = String(perfil && perfil.subnichoUGC || "");
  const lista = personasUGC(tipo, sub);
  const achada = lista.find((p) => p.id === personaId);
  if (achada) return achada;
  if (personaCustom && typeof personaCustom === "object") {
    const txt = (v, max) => String(v || "").slice(0, max).trim();
    const pessoa = txt(personaCustom.pessoa, 200);
    if (pessoa) return { id: "custom", rotulo: txt(personaCustom.rotulo, 80) || "Persona ajustada por voc\xEA", pessoa, cenario: txt(personaCustom.cenario, 200) || lista[0].cenario, acao: txt(personaCustom.acao, 200) || lista[0].acao };
  }
  return lista[0];
}
function montarTudo(body) {
  const perfil = body?.perfil && typeof body.perfil === "object" ? body.perfil : {};
  const oferta = body?.oferta && typeof body.oferta === "object" ? body.oferta : null;
  const evidencias = (Array.isArray(body?.evidencias) ? body.evidencias : []).slice(0, 5).map((e) => ({ prova: String(e?.prova || "").slice(0, 200), titulo: String(e?.titulo || "").slice(0, 160) })).filter((e) => e.prova);
  const persona = resolverPersona(perfil, String(body?.personaId || ""), body?.personaCustom);
  const estilo = String(body?.estilo || "indicacao");
  const canal = String(body?.canal || "reels-organico");
  const ganchos = gerarGanchosUGC({ perfil, vocab: vocabMinimo(perfil), oferta, evidencias });
  const frase = String(body?.frase || (ganchos.find((g) => g.estilo === estilo) || ganchos[0]).frase).slice(0, 300);
  const montado = montarPromptUGC({ persona, estilo, acao: String(body?.acao || "").slice(0, 200), frase, canal, oferta, perfil });
  const portao = portaoAutenticidadeUGC(montado.prompt, frase);
  const gov = governancaUGC(frase, oferta, perfil);
  const rota = rotaFalaUGC(process.env);
  return { perfil, oferta, evidencias, persona, estilo, canal, frase, ganchos, montado, portao, gov, rota, ctx: contextoOfertaUGC(oferta, perfil) };
}
async function esperarFal(statusUrl, chave, msMax) {
  const inicio = Date.now();
  while (Date.now() - inicio < msMax) {
    const r = await fetch(statusUrl, { headers: { Authorization: "Key " + chave } });
    const j = await r.json().catch(() => ({}));
    if (j?.status === "COMPLETED") return { url: extrairVideoFal(j), pendente: false };
    if (j?.status === "FAILED") return { url: "", pendente: false };
    if (r.ok && extrairVideoFal(j)) return { url: extrairVideoFal(j), pendente: false };
    await new Promise((res) => setTimeout(res, 3e3));
  }
  return { url: "", pendente: true };
}
async function esperarRunway(tarefaId, chave, msMax) {
  const inicio = Date.now();
  while (Date.now() - inicio < msMax) {
    const r = await fetch(RUNWAY_URL + "/tasks/" + encodeURIComponent(tarefaId), { headers: { Authorization: "Bearer " + chave, "X-Runway-Version": RUNWAY_VERSAO } });
    const j = await r.json().catch(() => ({}));
    const estado = estadoRunway(j);
    if (estado === "pronto") return { url: extrairVideoRunway(j), pendente: false };
    if (estado === "falhou") return { url: "", pendente: false };
    await new Promise((res) => setTimeout(res, 3e3));
  }
  return { url: "", pendente: true };
}
async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "m\xE9todo n\xE3o permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sess\xE3o inv\xE1lida" });
    const email = String(u.email || "").toLowerCase();
    const action = String(req.body?.action || "");
    const store = getStore();
    if (action === "montar") {
      const m = montarTudo(req.body);
      return res.status(200).json({
        ok: true,
        persona: m.persona,
        frase: m.frase,
        palavras: contarPalavras(m.frase),
        ganchos: m.ganchos,
        prompt: m.montado.prompt,
        roteiro: m.montado.roteiro,
        portao: m.portao,
        governanca: m.gov,
        rota: m.rota,
        oferta: m.ctx
      });
    }
    if (action === "status") {
      const provedor = String(req.body?.provedor || "").trim().toLowerCase();
      const consulta = String(req.body?.consulta || "").trim();
      if (provedor === "runway") {
        const chave = String(process.env.RUNWAY_API_KEY || "").trim();
        if (!chave) return res.status(400).json({ error: "a gera\xE7\xE3o est\xE1 a caminho: o prompt e o roteiro j\xE1 ficam prontos para gerar." });
        if (!/^[A-Za-z0-9-]{8,80}$/.test(consulta)) return res.status(400).json({ error: "consulta inv\xE1lida" });
        const r2 = await esperarRunway(consulta, chave, 2e4);
        if (r2.pendente) return res.status(200).json({ ok: true, pendente: true, provedor, consulta });
        if (!r2.url) return res.status(400).json({ error: "o v\xEDdeo n\xE3o ficou pronto. Tente gerar de novo." });
        return res.status(200).json({ ok: true, pendente: false, url: r2.url, provedor, modelo: "Runway Gen-4 Turbo", aviso: "Confira a boca e a fala antes de publicar: esta rota nasce sem fala e a voz entra pelo Est\xFAdio." });
      }
      const r0 = resolverChaveFal(process.env.FAL_KEY);
      if (!r0.chave) return res.status(400).json({ error: "a gera\xE7\xE3o est\xE1 a caminho: o prompt e o roteiro j\xE1 ficam prontos para gerar." });
      if (!consulta.startsWith("https://queue.fal.run/")) return res.status(400).json({ error: "link de consulta inv\xE1lido" });
      const r = await esperarFal(consulta, r0.chave, 2e4);
      if (r.pendente) return res.status(200).json({ ok: true, pendente: true, provedor: "fal", consulta });
      if (!r.url) return res.status(400).json({ error: "o v\xEDdeo n\xE3o ficou pronto. Tente gerar de novo." });
      return res.status(200).json({ ok: true, pendente: false, url: r.url, provedor: "fal", modelo: "MiniMax H3 (fal.ai)", aviso: "Assista e confira a fala e a sincronia antes de publicar." });
    }
    if (action === "gerar") {
      const m = montarTudo(req.body);
      if (!m.portao.ok) {
        return res.status(400).json({ error: "o port\xE3o de autenticidade barrou este UGC", portao: m.portao, ajustes: m.portao.itens.filter((i) => !i.ok).map((i) => i.correcao) });
      }
      if (!m.gov.ok) {
        return res.status(400).json({ error: "a governan\xE7a barrou esta fala", bloqueios: m.gov.bloqueios });
      }
      const base = { ok: true, prompt: m.montado.prompt, roteiro: m.montado.roteiro, frase: m.frase, portao: m.portao, governanca: m.gov, rota: m.rota };
      if (m.rota.rota === "guiado") {
        return res.status(200).json({ ...base, guiado: true, passos: ["Copie o prompt pronto abaixo.", "Gere o v\xEDdeo no seu gerador com \xE1udio nativo.", "Traga o v\xEDdeo de volta aqui para conferir autenticidade e fala antes de publicar."] });
      }
      const nicho = String(m.perfil.nicho || "").slice(0, 60);
      const empresa = String(m.perfil.empresa || "").slice(0, 80);
      if (m.rota.rota === "runway-voz") {
        const chave = String(process.env.RUNWAY_API_KEY || "").trim();
        const corpo = montarCorpoRunway(m.montado.prompt, "", "stories", duracaoVideoFal(8), nicho, empresa);
        const r12 = await fetch(RUNWAY_URL + corpo.rota, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave, "X-Runway-Version": RUNWAY_VERSAO }, body: JSON.stringify(corpo.corpo) });
        const j12 = await r12.json().catch(() => ({}));
        if (!r12.ok) return res.status(400).json({ error: String(j12?.error || "").slice(0, 200) || "o gerador de v\xEDdeo n\xE3o respondeu agora: tente de novo em instantes." });
        const tarefa = extrairTarefaRunway(j12);
        if (!tarefa) return res.status(400).json({ error: "o Runway n\xE3o devolveu a tarefa do v\xEDdeo" });
        const r22 = await esperarRunway(tarefa, chave, LIMITE_ESPERA_MS);
        if (r22.pendente) return res.status(200).json({ ...base, pendente: true, provedor: "runway", consulta: tarefa, modelo: "Runway Gen-4 Turbo", aviso: "O v\xEDdeo ainda est\xE1 sendo gerado. Toque em Verificar v\xEDdeo em instantes, sem gerar de novo." });
        if (!r22.url) return res.status(400).json({ error: "o v\xEDdeo n\xE3o ficou pronto a tempo. Tente de novo." });
        return res.status(200).json({ ...base, pendente: false, url: r22.url, provedor: "runway", modelo: "Runway Gen-4 Turbo", aviso: "Confira a boca e a fala antes de publicar: esta rota nasce sem fala e a voz entra pelo Est\xFAdio." });
      }
      const r0 = resolverChaveFal(process.env.FAL_KEY);
      if (!r0.chave) return res.status(400).json({ error: "a gera\xE7\xE3o est\xE1 a caminho: o prompt e o roteiro j\xE1 ficam prontos para gerar." });
      const v = montarCorpoVideoH3(m.montado.prompt, "", "stories", 8, nicho, empresa);
      const r1 = await fetch("https://queue.fal.run/" + v.modelo, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Key " + r0.chave }, body: JSON.stringify(v.corpo) });
      const j1 = await r1.json().catch(() => ({}));
      if (!r1.ok) return res.status(400).json({ error: String(j1?.detail || j1?.error || "").slice(0, 200) || "o gerador de v\xEDdeo n\xE3o respondeu agora: tente de novo em instantes." });
      const statusUrl = extrairStatusUrlFal(j1);
      if (!statusUrl) return res.status(400).json({ error: "o fal.ai n\xE3o devolveu o v\xEDdeo" });
      const r2 = await esperarFal(statusUrl, r0.chave, LIMITE_ESPERA_MS);
      if (r2.pendente) return res.status(200).json({ ...base, pendente: true, provedor: "fal", consulta: statusUrl, modelo: "MiniMax H3 (fal.ai)", aviso: "O v\xEDdeo ainda est\xE1 sendo gerado. Toque em Verificar v\xEDdeo em instantes, sem gerar de novo." });
      if (!r2.url) return res.status(400).json({ error: "o v\xEDdeo n\xE3o ficou pronto a tempo. Tente de novo." });
      return res.status(200).json({ ...base, pendente: false, url: r2.url, provedor: "fal", modelo: "MiniMax H3 (fal.ai)", aviso: "Assista e confira a fala e a sincronia antes de publicar." });
    }
    if (action === "listar") {
      try {
        const projetos = await store.listarProjetosUGC(email);
        return res.status(200).json({ ok: true, projetos, nuvem: true });
      } catch {
        return res.status(200).json({ ok: true, projetos: [], nuvem: false, aviso: "Os projetos UGC ficam guardados neste aparelho por enquanto." });
      }
    }
    if (action === "salvar") {
      const projeto = limparProjetoUGC(req.body?.projeto, email);
      if (!projeto) return res.status(400).json({ error: "projeto inv\xE1lido" });
      try {
        await store.salvarProjetoUGC(projeto);
        return res.status(200).json({ ok: true, nuvem: true, projeto });
      } catch {
        return res.status(200).json({ ok: true, nuvem: false, projeto, aviso: "Projeto guardado neste aparelho. A c\xF3pia na nuvem entra quando o banco estiver liberado." });
      }
    }
    if (action === "remover") {
      const id = String(req.body?.id || "").slice(0, 60).trim();
      if (!id) return res.status(400).json({ error: "informe o projeto" });
      try {
        await store.removerProjetoUGC(email, id);
      } catch {
      }
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "a\xE7\xE3o inv\xE1lida" });
  } catch {
    return res.status(500).json({ error: "falha no construtor de UGC" });
  }
}
export {
  handler as default
};
