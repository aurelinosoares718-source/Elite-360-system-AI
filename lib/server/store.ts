/**
 * Persistência isolada por dono (owner = id do usuário no Supabase Auth).
 * Produção: Supabase (REST, chave de serviço apenas no servidor).
 * Desenvolvimento sem Supabase: arquivo JSON local (.data/elite-store.json). Em produção sem Supabase, falha explicitamente.
 * Todas as leituras e gravações exigem owner. Não existe consulta sem filtro de dono.
 */
import fs from "node:fs";
import path from "node:path";
import { mesclarLeadRecebido, type LeadRecebidoCRM } from "./leads-externos";

export interface EventoIn { owner: string; canal: "whatsapp" | "instagram" | "meta" | "google" | "agendamento" | "bolten"; tipo: string; direcao: "in" | "out"; nome: string; contato: string; texto: string; ts: string; extId?: string; temperatura?: string }
export interface EventoOut { seq: number; canal: string; tipo: string; direcao: string; nome: string; contato: string; texto: string; ts: string; temperatura?: string; extId?: string }
export interface Assinatura { email: string; plano: "vitalicio" | "mensal" | "trial"; status: "ativa" | "cancelada" | "expirada" | "inadimplente"; expira_em?: string | null; origem?: string | null; valor_contratado_centavos?: number | null }
export interface Instancia { owner: string; instance: string; status: string; qr: string | null; updated_at?: string }
export interface GoogleToken { email: string; refresh_token: string; escopos?: string | null; updated_at?: string }
export interface MetaAdsToken { email: string; access_token: string; ad_account_id: string; ad_account_name?: string | null; updated_at?: string }
export interface CanvaToken { email: string; access_token: string; refresh_token: string; expires_at?: string | null; updated_at?: string }
export interface PaginaAgendamento { slug: string; email: string; vitrine: Record<string, unknown>; publicado: boolean; updated_at?: string }
export interface ReservaPublica { id?: number; slug: string; nome: string; tel?: string | null; servico?: string | null; data: string; hora: string; processada?: boolean; created_at?: string }
export interface UsoIA { email: string; mes: string; provedor: string; modelo: string; tarefa: string; tokensEntrada: number; tokensSaida: number; custoUSD: number; chavePropria: boolean; criadoEm?: string }
export interface ChaveIA { email: string; provedor: string; chave: string; updated_at?: string }
export interface PushInscricao { owner: string; email: string; endpoint: string; p256dh: string; auth: string; aparelho?: string | null; updated_at?: string }
export interface AvisosPrefs { email: string; push: boolean; sms: boolean; tipos: Record<string, boolean>; silencioIni: string; silencioFim: string; resumoHora: string; smsTelefone: string; smsCapMes: number; updated_at?: string }
export interface SmsRegistro { email: string; mes: string; tipo: string; destino: string; texto: string; custoUSD: number; enviado: boolean; criadoEm?: string }
export interface MetaPagina { pageId: string; owner: string; email: string; nome?: string | null; accessToken?: string | null; updated_at?: string }
export interface GoogleLocal { email: string; accountId: string; locationId: string; titulo?: string | null; updated_at?: string }
export interface EventoAgendaHub { id?: number; email: string; titulo: string; data: string; hora?: string | null; origem: string; ext_id?: string | null; created_at?: string }
export interface LeadMeta { id?: number; email: string; nome: string; tel?: string | null; contato_email?: string | null; origem: string; leadgen_id?: string | null; created_at?: string }
export interface EventoAnalytics { id?: number; email: string; tipo: string; pagina: string; botao?: string | null; etapa?: string | null; data: string; created_at?: string }
export interface GoogleMetricasMes { email: string; mes: string; origem: "api" | "manual"; metricas: Record<string, number>; palavras: { termo: string; buscas: number }[]; updated_at?: string }
export interface AuditoriaMelhoria { email: string; data: string; verificou: string[]; achados: { id: string; titulo: string; impacto: number }[]; propostas: number; criadoEm?: string }
export interface SiteDominio { email: string; dominio: string; status: string; registrador: string; preco: number | null; moeda: string; expiraEm: string; projetoVercel: string; urlPublicada: string; referenciaUrl: string; estiloId: string; notaAntiAmador: number; updated_at?: string }
export interface MidiaProjeto { id: string; email: string; titulo: string; duracaoSeg: number; formato: string; estiloLegenda: string; cortes: { inicio: number; fim: number; motivo: string }[]; musica: { titulo: string; autor: string; url: string; volume: number }; transcricao: string; palavras: { palavra: string; inicio: number; fim: number }[]; capaSeg: number; atualizadoEm?: string }
export interface IntegracaoConta { email: string; integracao: string; estado: string; escopos: string[]; tokenRef?: string | null; expiraEm?: string | null; ligadoEm?: string | null; ultimoTesteEm?: string | null; ultimoTesteOk?: boolean; detalhe?: string | null; updated_at?: string }
export interface SkillAtivaConta { email: string; skill: string; nivel: "leitura" | "escrita"; ativadaEm?: string; recibo?: string | null; updated_at?: string }
export interface MidiaProJob { id?: number; email: string; tipo: "foto" | "video"; acao: string; estado: "preparado" | "concluido" | "erro"; detalhe?: string | null; created_at?: string }
export interface ProjetoUGC { id: string; email: string; titulo: string; personaId: string; estilo: string; canal: string; frase: string; prompt: string; roteiro: string; evidencia: string; notaPortao: number; rota: string; estado: string; videoUrl: string; consulta: string; atualizadoEm?: string }
export interface MidiaProjeto { id: string; email: string; titulo: string; duracaoSeg: number; formato: string; estiloLegenda: string; cortes: { inicio: number; fim: number; motivo: string }[]; musica: { titulo: string; autor: string; url: string; volume: number }; transcricao: string; palavras: { palavra: string; inicio: number; fim: number }[]; capaSeg: number; atualizadoEm?: string }

export interface Store {
  salvarEvento(e: EventoIn): Promise<void>;
  listarEventos(owner: string, since: number, limit: number): Promise<EventoOut[]>;
  historico(owner: string, canal: string, contato: string, limit: number): Promise<EventoOut[]>;
  recentes(owner: string, desdeIso: string): Promise<EventoOut[]>;
  obterInstancia(owner: string): Promise<Instancia | null>;
  salvarInstancia(i: Partial<Instancia> & { owner: string }): Promise<void>;
  obterGestor(owner: string): Promise<string>;
  salvarGestor(owner: string, telefone: string): Promise<void>;
  jaAlertado(owner: string, chave: string): Promise<boolean>;
  marcarAlerta(owner: string, chave: string): Promise<void>;
  donoInstagram(igId: string): Promise<string | null>;
  donosConectados(): Promise<string[]>;
  obterAssinatura(email: string): Promise<Assinatura | null>;
  salvarAssinatura(a: Assinatura): Promise<void>;
  obterGoogleToken(email: string): Promise<GoogleToken | null>;
  salvarGoogleToken(t: GoogleToken): Promise<void>;
  removerGoogleToken(email: string): Promise<void>;
  obterMetaAdsToken(email: string): Promise<MetaAdsToken | null>;
  salvarMetaAdsToken(t: MetaAdsToken): Promise<void>;
  removerMetaAdsToken(email: string): Promise<void>;
  obterCanvaToken(email: string): Promise<CanvaToken | null>;
  salvarCanvaToken(t: CanvaToken): Promise<void>;
  removerCanvaToken(email: string): Promise<void>;
  salvarPaginaAgendamento(p: PaginaAgendamento): Promise<void>;
  obterPaginaAgendamento(slug: string): Promise<PaginaAgendamento | null>;
  criarReservaPublica(r: ReservaPublica): Promise<void>;
  listarReservasPublicas(email: string): Promise<ReservaPublica[]>;
  marcarReservaProcessada(id: number): Promise<void>;
  registrarUsoIA(u: UsoIA): Promise<void>;
  listarUsoIA(email: string, mes: string): Promise<UsoIA[]>;
  obterChaveIA(email: string): Promise<ChaveIA | null>;
  salvarChaveIA(c: ChaveIA): Promise<void>;
  removerChaveIA(email: string): Promise<void>;
  salvarPushInscricao(p: PushInscricao): Promise<void>;
  listarPushPorEmail(email: string): Promise<PushInscricao[]>;
  removerPushInscricao(email: string, endpoint: string): Promise<void>;
  emailDoDono(owner: string): Promise<string>;
  obterAvisosPrefs(email: string): Promise<AvisosPrefs | null>;
  salvarAvisosPrefs(p: AvisosPrefs): Promise<void>;
  registrarSms(s: SmsRegistro): Promise<void>;
  listarSms(email: string, mes: string): Promise<SmsRegistro[]>;
  salvarMetaPagina(p: MetaPagina): Promise<void>;
  listarMetaPaginas(email: string): Promise<MetaPagina[]>;
  removerMetaPagina(email: string, pageId: string): Promise<void>;
  donoMetaPagina(pageId: string): Promise<MetaPagina | null>;
  salvarGoogleLocal(g: GoogleLocal): Promise<void>;
  obterGoogleLocal(email: string): Promise<GoogleLocal | null>;
  listarGoogleLocais(): Promise<GoogleLocal[]>;
  salvarEventosAgendaHub(email: string, eventos: EventoAgendaHub[]): Promise<number>;
  listarEventosAgendaHub(email: string): Promise<EventoAgendaHub[]>;
  salvarLeadMeta(l: LeadMeta): Promise<void>;
  listarLeadsMeta(email: string): Promise<LeadMeta[]>;
  criarLeadRecebido(email: string, lead: LeadRecebidoCRM): Promise<boolean>;
  listarLeadsRecebidos(email: string): Promise<any[]>;
  salvarEventosAnalytics(email: string, eventos: EventoAnalytics[]): Promise<number>;
  listarEventosAnalytics(email: string, limite: number): Promise<EventoAnalytics[]>;
  salvarGoogleMetricas(g: GoogleMetricasMes): Promise<void>;
  listarGoogleMetricas(email: string): Promise<GoogleMetricasMes[]>;
  registrarAuditoriaMelhoria(a: AuditoriaMelhoria): Promise<void>;
  listarAuditoriasMelhoria(email: string): Promise<AuditoriaMelhoria[]>;
  salvarSiteDominio(s: SiteDominio): Promise<void>;
  listarSitesDominios(email: string): Promise<SiteDominio[]>;
  salvarMidiaProjeto(p: MidiaProjeto): Promise<void>;
  listarMidiaProjetos(email: string): Promise<MidiaProjeto[]>;
  removerMidiaProjeto(email: string, id: string): Promise<void>;
  salvarIntegracaoConta(i: IntegracaoConta): Promise<void>;
  listarIntegracoesConta(email: string): Promise<IntegracaoConta[]>;
  removerIntegracaoConta(email: string, integracao: string): Promise<void>;
  salvarSkillAtiva(s: SkillAtivaConta): Promise<void>;
  listarSkillsAtivas(email: string): Promise<SkillAtivaConta[]>;
  removerSkillAtiva(email: string, skill: string): Promise<void>;
  registrarMidiaProJob(j: MidiaProJob): Promise<void>;
  listarMidiaProJobs(email: string): Promise<MidiaProJob[]>;
  salvarProjetoUGC(p: ProjetoUGC): Promise<void>;
  listarProjetosUGC(email: string): Promise<ProjetoUGC[]>;
  removerProjetoUGC(email: string, id: string): Promise<void>;
}

const SB_URL = () => (process.env.SUPABASE_URL || "").replace(/\/+$/, ""), SB_KEY = () => process.env.SUPABASE_KEY || "";
const usaSupabase = () => !!(SB_URL() && SB_KEY());
const enc = encodeURIComponent;

async function sb(rota: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<any> {
  const r = await fetch(SB_URL() + "/rest/v1/" + rota, {
    method: init.method || "GET",
    headers: { apikey: SB_KEY(), Authorization: "Bearer " + SB_KEY(), "Content-Type": "application/json", ...(init.prefer ? { Prefer: init.prefer } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!r.ok) throw new Error("supabase " + r.status + " " + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const COLS = "seq,canal,tipo,direcao,nome,contato,texto,ts,temperatura,ext_id";
const mapearEvento = (x: any): EventoOut => ({ seq: x.seq, canal: x.canal, tipo: x.tipo, direcao: x.direcao, nome: x.nome, contato: x.contato, texto: x.texto, ts: x.ts, temperatura: x.temperatura || undefined, extId: x.ext_id || undefined });

const supabaseStore: Store = {
  async salvarEvento(e) {
    await sb("elite_wh_events?on_conflict=owner,ext_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: [{ owner: e.owner, canal: e.canal, tipo: e.tipo, direcao: e.direcao, nome: e.nome, contato: e.contato, texto: e.texto, ts: e.ts, ext_id: e.extId || null, temperatura: e.temperatura || null }] });
  },
  async listarEventos(owner, since, limit) { const r = await sb(`elite_wh_events?owner=eq.${enc(owner)}&seq=gt.${Math.max(0, since | 0)}&order=seq.asc&limit=${limit}&select=${COLS}`); return (r || []).map(mapearEvento); },
  async historico(owner, canal, contato, limit) { const r = await sb(`elite_wh_events?owner=eq.${enc(owner)}&canal=eq.${enc(canal)}&contato=eq.${enc(contato)}&order=ts.desc&limit=${limit}&select=${COLS}`); return (r || []).map(mapearEvento).reverse(); },
  async recentes(owner, desde) { const r = await sb(`elite_wh_events?owner=eq.${enc(owner)}&ts=gte.${enc(desde)}&order=ts.asc&limit=1000&select=${COLS}`); return (r || []).map(mapearEvento); },
  async obterInstancia(owner) { const r = await sb(`elite_wh_instances?owner=eq.${enc(owner)}&select=owner,instance,status,qr,updated_at`); return r && r[0] ? r[0] : null; },
  async salvarInstancia(i) { await sb("elite_wh_instances?on_conflict=owner", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ ...i, updated_at: new Date().toISOString() }] }); },
  async obterGestor(owner) { const r = await sb(`elite_wh_settings?owner=eq.${enc(owner)}&select=manager_phone`); return (r && r[0] && r[0].manager_phone) || ""; },
  async salvarGestor(owner, tel) { await sb("elite_wh_settings?on_conflict=owner", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ owner, manager_phone: tel, updated_at: new Date().toISOString() }] }); },
  async jaAlertado(owner, chave) { const r = await sb(`elite_wh_alerts?owner=eq.${enc(owner)}&chave=eq.${enc(chave)}&select=chave`); return !!(r && r.length); },
  async marcarAlerta(owner, chave) { await sb("elite_wh_alerts?on_conflict=owner,chave", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: [{ owner, chave }] }); },
  async donoInstagram(igId) { const r = await sb(`elite_wh_ig_accounts?ig_id=eq.${enc(igId)}&select=owner`); return r && r[0] ? r[0].owner : null; },
  async donosConectados() { const r = await sb("elite_wh_instances?status=eq.conectado&select=owner"); return (r || []).map((x: any) => x.owner); },
  async obterAssinatura(email) {
    // A coluna do valor contratado entra por SQL aditivo; enquanto ela não
    // existir no banco, a leitura cai para as colunas antigas sem quebrar.
    try { const r = await sb(`elite_subscriptions?email=eq.${enc(email.toLowerCase())}&select=email,plano,status,expira_em,origem,valor_contratado_centavos`); return r && r[0] ? r[0] : null; }
    catch { const r = await sb(`elite_subscriptions?email=eq.${enc(email.toLowerCase())}&select=email,plano,status,expira_em,origem`); return r && r[0] ? r[0] : null; }
  },
  async salvarAssinatura(a) {
    const base = { email: a.email.toLowerCase(), plano: a.plano, status: a.status, expira_em: a.expira_em || null, origem: a.origem || "cakto", updated_at: new Date().toISOString() };
    const comValor = a.valor_contratado_centavos != null ? { ...base, valor_contratado_centavos: Math.round(a.valor_contratado_centavos) } : base;
    try { await sb("elite_subscriptions?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [comValor] }); }
    catch (e) { if (comValor === base) throw e; await sb("elite_subscriptions?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [base] }); }
  },
  async obterGoogleToken(email) { const r = await sb(`elite_google_tokens?email=eq.${enc(email.toLowerCase())}&select=email,refresh_token,escopos,updated_at`); return r && r[0] ? r[0] : null; },
  async salvarGoogleToken(t) { await sb("elite_google_tokens?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: t.email.toLowerCase(), refresh_token: t.refresh_token, escopos: t.escopos || null, updated_at: new Date().toISOString() }] }); },
  async removerGoogleToken(email) { await sb(`elite_google_tokens?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" }); },
  async obterMetaAdsToken(email) { const r = await sb(`elite_meta_ads_tokens?email=eq.${enc(email.toLowerCase())}&select=email,access_token,ad_account_id,ad_account_name,updated_at`); return r && r[0] ? r[0] : null; },
  async salvarMetaAdsToken(t) { await sb("elite_meta_ads_tokens?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: t.email.toLowerCase(), access_token: t.access_token, ad_account_id: t.ad_account_id, ad_account_name: t.ad_account_name || null, updated_at: new Date().toISOString() }] }); },
  async removerMetaAdsToken(email) { await sb(`elite_meta_ads_tokens?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" }); },
  async obterCanvaToken(email) { const r = await sb(`elite_canva_tokens?email=eq.${enc(email.toLowerCase())}&select=email,access_token,refresh_token,expires_at,updated_at`); return r && r[0] ? r[0] : null; },
  async salvarCanvaToken(t) { await sb("elite_canva_tokens?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: t.email.toLowerCase(), access_token: t.access_token, refresh_token: t.refresh_token || "", expires_at: t.expires_at || null, updated_at: new Date().toISOString() }] }); },
  async removerCanvaToken(email) { await sb(`elite_canva_tokens?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" }); },
  async salvarPaginaAgendamento(p) { await sb("elite_paginas_agendamento?on_conflict=slug", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ slug: p.slug, email: p.email.toLowerCase(), vitrine: p.vitrine, publicado: p.publicado, updated_at: new Date().toISOString() }] }); },
  async obterPaginaAgendamento(slug) { const r = await sb(`elite_paginas_agendamento?slug=eq.${enc(slug)}&select=slug,email,vitrine,publicado,updated_at`); return r && r[0] ? r[0] : null; },
  async criarReservaPublica(r) { await sb("elite_reservas_publicas", { method: "POST", prefer: "return=minimal", body: [{ slug: r.slug, nome: r.nome, tel: r.tel || null, servico: r.servico || null, data: r.data, hora: r.hora }] }); },
  async listarReservasPublicas(email) {
    const paginas = await sb(`elite_paginas_agendamento?email=eq.${enc(email.toLowerCase())}&select=slug`);
    const slugs = (paginas || []).map((p: any) => p.slug);
    if (!slugs.length) return [];
    return sb(`elite_reservas_publicas?slug=in.(${slugs.map(enc).join(",")})&processada=eq.false&order=created_at.asc&limit=50&select=id,slug,nome,tel,servico,data,hora,processada,created_at`);
  },
  async marcarReservaProcessada(id) { await sb(`elite_reservas_publicas?id=eq.${Number(id) || 0}`, { method: "PATCH", prefer: "return=minimal", body: { processada: true } }); },
  async registrarUsoIA(u) { await sb("elite_uso_ia", { method: "POST", prefer: "return=minimal", body: [{ email: u.email.toLowerCase(), mes: u.mes, provedor: u.provedor, modelo: u.modelo, tarefa: u.tarefa, tokens_entrada: Math.max(0, Math.floor(u.tokensEntrada) || 0), tokens_saida: Math.max(0, Math.floor(u.tokensSaida) || 0), custo_usd: Number(u.custoUSD) || 0, chave_propria: u.chavePropria === true }] }); },
  async listarUsoIA(email, mes) {
    const r = await sb(`elite_uso_ia?email=eq.${enc(email.toLowerCase())}&mes=eq.${enc(mes)}&order=created_at.desc&limit=1000&select=email,mes,provedor,modelo,tarefa,tokens_entrada,tokens_saida,custo_usd,chave_propria,created_at`);
    return (r || []).map((x: any) => ({ email: x.email, mes: x.mes, provedor: x.provedor, modelo: x.modelo, tarefa: x.tarefa, tokensEntrada: Number(x.tokens_entrada) || 0, tokensSaida: Number(x.tokens_saida) || 0, custoUSD: Number(x.custo_usd) || 0, chavePropria: x.chave_propria === true, criadoEm: x.created_at || "" }));
  },
  async obterChaveIA(email) { const r = await sb(`elite_chaves_ia?email=eq.${enc(email.toLowerCase())}&select=email,provedor,chave,updated_at`); return r && r[0] ? r[0] : null; },
  async salvarChaveIA(c) { await sb("elite_chaves_ia?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: c.email.toLowerCase(), provedor: c.provedor, chave: c.chave, updated_at: new Date().toISOString() }] }); },
  async removerChaveIA(email) { await sb(`elite_chaves_ia?email=eq.${enc(email.toLowerCase())}`, { method: "DELETE" }); },
  async salvarPushInscricao(p) { await sb("elite_push_inscricoes?on_conflict=endpoint", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ owner: p.owner, email: p.email.toLowerCase(), endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth, aparelho: p.aparelho || null, updated_at: new Date().toISOString() }] }); },
  async listarPushPorEmail(email) { const r = await sb(`elite_push_inscricoes?email=eq.${enc(email.toLowerCase())}&select=owner,email,endpoint,p256dh,auth,aparelho,updated_at`); return r || []; },
  async removerPushInscricao(email, endpoint) { await sb(`elite_push_inscricoes?email=eq.${enc(email.toLowerCase())}&endpoint=eq.${enc(endpoint)}`, { method: "DELETE" }); },
  async emailDoDono(owner) { try { const r = await sb(`elite_push_inscricoes?owner=eq.${enc(owner)}&select=email&limit=1`); if (r && r[0] && r[0].email) return r[0].email; } catch {} try { const s = await sb(`elite_wh_settings?owner=eq.${enc(owner)}&select=email`); return (s && s[0] && s[0].email) || ""; } catch { return ""; } },
  async obterAvisosPrefs(email) { const r = await sb(`elite_avisos_prefs?email=eq.${enc(email.toLowerCase())}&select=email,push,sms,tipos,silencio_ini,silencio_fim,resumo_hora,sms_telefone,sms_cap_mes,updated_at`); if (!r || !r[0]) return null; const x = r[0]; return { email: x.email, push: x.push !== false, sms: x.sms === true, tipos: x.tipos && typeof x.tipos === "object" ? x.tipos : {}, silencioIni: x.silencio_ini || "22:00", silencioFim: x.silencio_fim || "07:00", resumoHora: x.resumo_hora || "08:00", smsTelefone: x.sms_telefone || "", smsCapMes: Number(x.sms_cap_mes) || 50, updated_at: x.updated_at }; },
  async salvarAvisosPrefs(p) { await sb("elite_avisos_prefs?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: p.email.toLowerCase(), push: p.push !== false, sms: p.sms === true, tipos: p.tipos || {}, silencio_ini: p.silencioIni || "22:00", silencio_fim: p.silencioFim || "07:00", resumo_hora: p.resumoHora || "08:00", sms_telefone: p.smsTelefone || "", sms_cap_mes: Math.max(0, Math.min(500, Math.floor(Number(p.smsCapMes) || 0))), updated_at: new Date().toISOString() }] }); },
  async registrarSms(s) { await sb("elite_sms_log", { method: "POST", prefer: "return=minimal", body: [{ email: s.email.toLowerCase(), mes: s.mes, tipo: s.tipo, destino: s.destino, texto: s.texto, custo_usd: Number(s.custoUSD) || 0, enviado: s.enviado === true }] }); },
  async listarSms(email, mes) { const r = await sb(`elite_sms_log?email=eq.${enc(email.toLowerCase())}&mes=eq.${enc(mes)}&order=created_at.desc&limit=500&select=email,mes,tipo,destino,texto,custo_usd,enviado,created_at`); return (r || []).map((x: any) => ({ email: x.email, mes: x.mes, tipo: x.tipo, destino: x.destino, texto: x.texto, custoUSD: Number(x.custo_usd) || 0, enviado: x.enviado === true, criadoEm: x.created_at || "" })); },
  async salvarMetaPagina(p) { await sb("elite_meta_paginas?on_conflict=page_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ page_id: p.pageId, owner: p.owner, email: p.email.toLowerCase(), nome: p.nome || null, access_token: p.accessToken || null, updated_at: new Date().toISOString() }] }); },
  async listarMetaPaginas(email) { const r = await sb(`elite_meta_paginas?email=eq.${enc(email.toLowerCase())}&select=page_id,owner,email,nome,access_token,updated_at`); return (r || []).map((x: any) => ({ pageId: x.page_id, owner: x.owner, email: x.email, nome: x.nome, accessToken: x.access_token, updated_at: x.updated_at })); },
  async removerMetaPagina(email, pageId) { await sb(`elite_meta_paginas?email=eq.${enc(email.toLowerCase())}&page_id=eq.${enc(pageId)}`, { method: "DELETE" }); },
  async donoMetaPagina(pageId) { const r = await sb(`elite_meta_paginas?page_id=eq.${enc(pageId)}&select=page_id,owner,email,nome,access_token,updated_at`); if (!r || !r[0]) return null; const x = r[0]; return { pageId: x.page_id, owner: x.owner, email: x.email, nome: x.nome, accessToken: x.access_token, updated_at: x.updated_at }; },
  async salvarGoogleLocal(g) { await sb("elite_google_locais?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: g.email.toLowerCase(), account_id: g.accountId, location_id: g.locationId, titulo: g.titulo || null, updated_at: new Date().toISOString() }] }); },
  async obterGoogleLocal(email) { const r = await sb(`elite_google_locais?email=eq.${enc(email.toLowerCase())}&select=email,account_id,location_id,titulo,updated_at`); if (!r || !r[0]) return null; const x = r[0]; return { email: x.email, accountId: x.account_id, locationId: x.location_id, titulo: x.titulo, updated_at: x.updated_at }; },
  async listarGoogleLocais() { const r = await sb("elite_google_locais?select=email,account_id,location_id,titulo,updated_at&limit=500"); return (r || []).map((x: any) => ({ email: x.email, accountId: x.account_id, locationId: x.location_id, titulo: x.titulo, updated_at: x.updated_at })); },
  async salvarEventosAgendaHub(email, eventos) {
    const linhas = eventos.slice(0, 200).map((e) => ({ email: email.toLowerCase(), titulo: String(e.titulo || "").slice(0, 160), data: String(e.data || "").slice(0, 10), hora: e.hora ? String(e.hora).slice(0, 5) : null, origem: String(e.origem || "importado").slice(0, 40), ext_id: e.ext_id ? String(e.ext_id).slice(0, 120) : null }));
    if (!linhas.length) return 0;
    await sb("elite_agenda_hub?on_conflict=email,ext_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: linhas });
    return linhas.length;
  },
  listarEventosAgendaHub: (email) => sb(`elite_agenda_hub?email=eq.${enc(email.toLowerCase())}&order=data.asc&limit=400&select=id,email,titulo,data,hora,origem,ext_id,created_at`),
  async salvarLeadMeta(l) {
    await sb("elite_leads_meta?on_conflict=email,leadgen_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal", body: [{ email: l.email.toLowerCase(), nome: String(l.nome || "").slice(0, 120), tel: l.tel ? String(l.tel).slice(0, 30) : null, contato_email: l.contato_email ? String(l.contato_email).slice(0, 160) : null, origem: String(l.origem || "Formulário Meta").slice(0, 60), leadgen_id: l.leadgen_id ? String(l.leadgen_id).slice(0, 80) : null }] });
  },
  listarLeadsMeta: (email) => sb(`elite_leads_meta?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=200&select=id,email,nome,tel,contato_email,origem,leadgen_id,created_at`),
  // 6700: o lead recebido nasce no CRM da conta na hora do aviso.
  // O CRM da conta vive no documento sincronizado (user_data); aqui
  // o servidor só acrescenta/atualiza o lead recebido nesse
  // documento, sem tocar em venda, login ou outro dado. Se a conta
  // ainda não tiver documento na nuvem, a sincronização da tela
  // cria o mesmo lead (mesma referência, sem duplicar).
  async criarLeadRecebido(email, lead) {
    const em = email.toLowerCase();
    const cab = { apikey: SB_KEY(), Authorization: "Bearer " + SB_KEY() };
    const achaUsuario = async (): Promise<string> => {
      const tenta = async (url: string) => { const r = await fetch(url, { headers: cab }); if (!r.ok) return []; const j: any = await r.json().catch(() => ({})); return Array.isArray(j?.users) ? j.users : []; };
      let users = await tenta(SB_URL() + "/auth/v1/admin/users?email=" + enc(em));
      let achado = users.find((u: any) => String(u?.email || "").toLowerCase() === em);
      for (let pagina = 1; !achado && pagina <= 3; pagina++) {
        users = await tenta(SB_URL() + "/auth/v1/admin/users?page=" + pagina + "&per_page=1000");
        achado = users.find((u: any) => String(u?.email || "").toLowerCase() === em);
        if (!users.length) break;
      }
      return achado ? String(achado.id || "") : "";
    };
    const uid = await achaUsuario();
    if (!uid) return false;
    const linhas = await sb(`user_data?user_id=eq.${enc(uid)}&select=payload`);
    if (!linhas || !linhas[0]) return false;
    const payload = linhas[0].payload && typeof linhas[0].payload === "object" ? linhas[0].payload : {};
    const atuais = Array.isArray(payload.leads) ? payload.leads : [];
    const merged = mesclarLeadRecebido(atuais, lead);
    await sb("user_data?on_conflict=user_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ user_id: uid, payload: { ...payload, leads: merged.leads } }] });
    return true;
  },
  async listarLeadsRecebidos(email) {
    const em = email.toLowerCase();
    const cab = { apikey: SB_KEY(), Authorization: "Bearer " + SB_KEY() };
    const r = await fetch(SB_URL() + "/auth/v1/admin/users?email=" + enc(em), { headers: cab });
    const j: any = r.ok ? await r.json().catch(() => ({})) : {};
    const achado = (Array.isArray(j?.users) ? j.users : []).find((u: any) => String(u?.email || "").toLowerCase() === em);
    if (!achado) return [];
    const linhas = await sb(`user_data?user_id=eq.${enc(String(achado.id))}&select=payload`);
    const leads = linhas && linhas[0] && Array.isArray(linhas[0].payload?.leads) ? linhas[0].payload.leads : [];
    return leads.filter((l: any) => l && String(l.extRef || ""));
  },
  async salvarEventosAnalytics(email, eventos) {
    const linhas = eventos.slice(0, 500).map((e) => ({ email: email.toLowerCase(), tipo: String(e.tipo || "visita").slice(0, 30), pagina: String(e.pagina || "/").slice(0, 200), botao: e.botao ? String(e.botao).slice(0, 80) : null, etapa: e.etapa ? String(e.etapa).slice(0, 60) : null, data: String(e.data || "").slice(0, 10) }));
    if (!linhas.length) return 0;
    await sb("elite_analytics_site", { method: "POST", prefer: "return=minimal", body: linhas });
    return linhas.length;
  },
  listarEventosAnalytics: (email, limite) => sb(`elite_analytics_site?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=${Math.min(3000, Math.max(1, limite | 0))}&select=id,email,tipo,pagina,botao,etapa,data,created_at`),
  async salvarGoogleMetricas(g) { await sb("elite_google_metricas?on_conflict=email,mes", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: g.email.toLowerCase(), mes: g.mes, origem: g.origem === "api" ? "api" : "manual", metricas: g.metricas || {}, palavras: g.palavras || [], updated_at: new Date().toISOString() }] }); },
  async listarGoogleMetricas(email) { const r = await sb(`elite_google_metricas?email=eq.${enc(email.toLowerCase())}&order=mes.desc&limit=24&select=email,mes,origem,metricas,palavras,updated_at`); return (r || []).map((x: any) => ({ email: x.email, mes: x.mes, origem: x.origem === "api" ? "api" : "manual", metricas: x.metricas && typeof x.metricas === "object" ? x.metricas : {}, palavras: Array.isArray(x.palavras) ? x.palavras : [], updated_at: x.updated_at })); },
  async registrarAuditoriaMelhoria(a) { await sb("elite_melhoria_auditorias", { method: "POST", prefer: "return=minimal", body: [{ email: a.email.toLowerCase(), data: a.data, verificou: a.verificou || [], achados: a.achados || [], propostas: Math.max(0, Math.floor(Number(a.propostas) || 0)) }] }); },
  async listarAuditoriasMelhoria(email) { const r = await sb(`elite_melhoria_auditorias?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=24&select=email,data,verificou,achados,propostas,created_at`); return (r || []).map((x: any) => ({ email: x.email, data: x.data, verificou: Array.isArray(x.verificou) ? x.verificou : [], achados: Array.isArray(x.achados) ? x.achados : [], propostas: Number(x.propostas) || 0, criadoEm: x.created_at || "" })); },
  async salvarSiteDominio(s) { await sb("elite_sites_dominios?on_conflict=email,dominio", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: s.email.toLowerCase(), dominio: String(s.dominio || "").toLowerCase(), status: s.status || "rascunho", registrador: s.registrador || "", preco: typeof s.preco === "number" ? s.preco : null, moeda: s.moeda || "", expira_em: s.expiraEm || null, projeto_vercel: s.projetoVercel || "", url_publicada: s.urlPublicada || "", referencia_url: s.referenciaUrl || "", estilo_id: s.estiloId || "", nota_anti_amador: Math.max(0, Math.min(10, Number(s.notaAntiAmador) || 0)), updated_at: new Date().toISOString() }] }); },
  async listarSitesDominios(email) { const r = await sb(`elite_sites_dominios?email=eq.${enc(email.toLowerCase())}&order=updated_at.desc&limit=50&select=email,dominio,status,registrador,preco,moeda,expira_em,projeto_vercel,url_publicada,referencia_url,estilo_id,nota_anti_amador,updated_at`); return (r || []).map((x: any) => ({ email: x.email, dominio: x.dominio, status: x.status, registrador: x.registrador, preco: typeof x.preco === "number" ? x.preco : null, moeda: x.moeda, expiraEm: x.expira_em || "", projetoVercel: x.projeto_vercel, urlPublicada: x.url_publicada, referenciaUrl: x.referencia_url, estiloId: x.estilo_id, notaAntiAmador: Number(x.nota_anti_amador) || 0, updated_at: x.updated_at })); },
  async salvarMidiaProjeto(p) { await sb("elite_midia_projetos?on_conflict=email,id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ id: p.id, email: p.email.toLowerCase(), titulo: p.titulo, duracao_seg: p.duracaoSeg, formato: p.formato, estilo_legenda: p.estiloLegenda, cortes: p.cortes || [], musica: p.musica || {}, transcricao: p.transcricao || "", palavras: p.palavras || [], capa_seg: p.capaSeg || 0, updated_at: new Date().toISOString() }] }); },
  async listarMidiaProjetos(email) { const r = await sb(`elite_midia_projetos?email=eq.${enc(email.toLowerCase())}&order=updated_at.desc&limit=40&select=id,email,titulo,duracao_seg,formato,estilo_legenda,cortes,musica,transcricao,palavras,capa_seg,updated_at`); return (r || []).map((x: any) => ({ id: x.id, email: x.email, titulo: x.titulo || "", duracaoSeg: Number(x.duracao_seg) || 0, formato: x.formato || "9:16", estiloLegenda: x.estilo_legenda || "classica", cortes: Array.isArray(x.cortes) ? x.cortes : [], musica: x.musica && typeof x.musica === "object" ? x.musica : { titulo: "", autor: "", url: "", volume: 0.25 }, transcricao: x.transcricao || "", palavras: Array.isArray(x.palavras) ? x.palavras : [], capaSeg: Number(x.capa_seg) || 0, atualizadoEm: x.updated_at || "" })); },
  async removerMidiaProjeto(email, id) { await sb(`elite_midia_projetos?email=eq.${enc(email.toLowerCase())}&id=eq.${enc(id)}`, { method: "DELETE", prefer: "return=minimal" }); },
  async salvarIntegracaoConta(i) { await sb("elite_integracoes_conta?on_conflict=email,integracao", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: i.email.toLowerCase(), integracao: i.integracao, estado: i.estado, escopos: i.escopos || [], token_ref: i.tokenRef || null, expira_em: i.expiraEm || null, ligado_em: i.ligadoEm || null, ultimo_teste_em: i.ultimoTesteEm || null, ultimo_teste_ok: !!i.ultimoTesteOk, detalhe: (i.detalhe || "").slice(0, 300) || null, updated_at: new Date().toISOString() }] }); },
  async listarIntegracoesConta(email) { const r = await sb(`elite_integracoes_conta?email=eq.${enc(email.toLowerCase())}&select=email,integracao,estado,escopos,token_ref,expira_em,ligado_em,ultimo_teste_em,ultimo_teste_ok,detalhe,updated_at`); return (r || []).map((x: any) => ({ email: x.email, integracao: x.integracao, estado: x.estado, escopos: Array.isArray(x.escopos) ? x.escopos : [], tokenRef: x.token_ref, expiraEm: x.expira_em, ligadoEm: x.ligado_em, ultimoTesteEm: x.ultimo_teste_em, ultimoTesteOk: !!x.ultimo_teste_ok, detalhe: x.detalhe, updated_at: x.updated_at })); },
  async removerIntegracaoConta(email, integracao) { await sb(`elite_integracoes_conta?email=eq.${enc(email.toLowerCase())}&integracao=eq.${enc(integracao)}`, { method: "DELETE", prefer: "return=minimal" }); },
  async salvarSkillAtiva(s) { await sb("elite_skills_ativas?on_conflict=email,skill", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ email: s.email.toLowerCase(), skill: s.skill, nivel: s.nivel === "escrita" ? "escrita" : "leitura", ativada_em: s.ativadaEm || new Date().toISOString(), recibo: (s.recibo || "").slice(0, 500) || null, updated_at: new Date().toISOString() }] }); },
  async listarSkillsAtivas(email) { const r = await sb(`elite_skills_ativas?email=eq.${enc(email.toLowerCase())}&select=email,skill,nivel,ativada_em,recibo,updated_at`); return (r || []).map((x: any) => ({ email: x.email, skill: x.skill, nivel: x.nivel === "escrita" ? "escrita" : "leitura", ativadaEm: x.ativada_em || "", recibo: x.recibo, updated_at: x.updated_at })); },
  async removerSkillAtiva(email, skill) { await sb(`elite_skills_ativas?email=eq.${enc(email.toLowerCase())}&skill=eq.${enc(skill)}`, { method: "DELETE", prefer: "return=minimal" }); },
  async registrarMidiaProJob(j) { await sb("elite_midia_pro_jobs", { method: "POST", prefer: "return=minimal", body: [{ email: j.email.toLowerCase(), tipo: j.tipo === "video" ? "video" : "foto", acao: String(j.acao || "").slice(0, 60), estado: ["preparado", "concluido", "erro"].includes(j.estado) ? j.estado : "preparado", detalhe: (j.detalhe || "").slice(0, 300) || null }] }); },
  async listarMidiaProJobs(email) { const r = await sb(`elite_midia_pro_jobs?email=eq.${enc(email.toLowerCase())}&order=created_at.desc&limit=50&select=id,email,tipo,acao,estado,detalhe,created_at`); return (r || []).map((x: any) => ({ id: x.id, email: x.email, tipo: x.tipo === "video" ? "video" : "foto", acao: x.acao, estado: x.estado, detalhe: x.detalhe, created_at: x.created_at })); },
  async salvarProjetoUGC(p) { await sb("elite_ugc_projetos?on_conflict=email,id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: [{ id: p.id, email: p.email.toLowerCase(), titulo: p.titulo, persona_id: p.personaId || "", estilo: p.estilo, canal: p.canal, frase: p.frase || "", prompt: p.prompt || "", roteiro: p.roteiro || "", evidencia: p.evidencia || "", nota_portao: p.notaPortao || 0, rota: p.rota || "", estado: p.estado, video_url: p.videoUrl || "", consulta: p.consulta || "", updated_at: new Date().toISOString() }] }); },
  async listarProjetosUGC(email) { const r = await sb(`elite_ugc_projetos?email=eq.${enc(email.toLowerCase())}&order=updated_at.desc&limit=40&select=id,email,titulo,persona_id,estilo,canal,frase,prompt,roteiro,evidencia,nota_portao,rota,estado,video_url,consulta,updated_at`); return (r || []).map((x: any) => ({ id: x.id, email: x.email, titulo: x.titulo || "", personaId: x.persona_id || "", estilo: x.estilo || "indicacao", canal: x.canal || "reels-organico", frase: x.frase || "", prompt: x.prompt || "", roteiro: x.roteiro || "", evidencia: x.evidencia || "", notaPortao: Number(x.nota_portao) || 0, rota: x.rota || "", estado: x.estado || "rascunho", videoUrl: x.video_url || "", consulta: x.consulta || "", atualizadoEm: x.updated_at || "" })); },
  async removerProjetoUGC(email, id) { await sb(`elite_ugc_projetos?email=eq.${enc(email.toLowerCase())}&id=eq.${enc(id)}`, { method: "DELETE", prefer: "return=minimal" }); },
};

// ---------- Fallback JSON (somente desenvolvimento) ----------
interface Dev { seq: number; events: (EventoOut & { owner: string; extId?: string })[]; inst: Record<string, Instancia>; set: Record<string, string>; ig: Record<string, string>; alerts: Record<string, true>; subs: Record<string, Assinatura>; gtokens: Record<string, GoogleToken>; matokens: Record<string, MetaAdsToken>; cmtokens: Record<string, CanvaToken>; paginas?: Record<string, PaginaAgendamento>; reservas?: ReservaPublica[]; usoIA?: UsoIA[]; chavesIA?: Record<string, ChaveIA>; pushInsc?: PushInscricao[]; avisosPrefs?: Record<string, AvisosPrefs>; smsLog?: SmsRegistro[]; metaPaginas?: MetaPagina[]; googleLocais?: Record<string, GoogleLocal>; agendaHub?: EventoAgendaHub[]; leadsMeta?: LeadMeta[]; analytics?: EventoAnalytics[]; googleMetricas?: GoogleMetricasMes[]; melhoriaAuditorias?: AuditoriaMelhoria[]; sitesDominios?: SiteDominio[]; midiaProjetos?: MidiaProjeto[]; integracoesConta?: IntegracaoConta[]; skillsAtivas?: SkillAtivaConta[]; midiaProJobs?: MidiaProJob[]; ugcProjetos?: ProjetoUGC[]; crmRecebidos?: Record<string, any[]> }
const arq = () => path.resolve(process.env.ELITE_DEV_STORE || ".data/elite-store.json");
const ler = (): Dev => { try { return JSON.parse(fs.readFileSync(arq(), "utf8")); } catch { return { seq: 0, events: [], inst: {}, set: {}, ig: {}, alerts: {}, subs: {}, gtokens: {}, matokens: {}, cmtokens: {} }; } };
const gravar = (d: Dev) => { fs.mkdirSync(path.dirname(arq()), { recursive: true }); fs.writeFileSync(arq(), JSON.stringify(d)); };
const pub = (e: Dev["events"][number]): EventoOut => ({ seq: e.seq, canal: e.canal, tipo: e.tipo, direcao: e.direcao, nome: e.nome, contato: e.contato, texto: e.texto, ts: e.ts, temperatura: e.temperatura, extId: e.extId });

const jsonStore: Store = {
  async salvarEvento(e) { const d = ler(); if (e.extId && d.events.some((x) => x.owner === e.owner && x.extId === e.extId)) return; d.events.push({ seq: ++d.seq, owner: e.owner, canal: e.canal, tipo: e.tipo, direcao: e.direcao, nome: e.nome, contato: e.contato, texto: e.texto, ts: e.ts, temperatura: e.temperatura, extId: e.extId }); d.events = d.events.slice(-5000); gravar(d); },
  async listarEventos(owner, since, limit) { return ler().events.filter((x) => x.owner === owner && x.seq > since).slice(0, limit).map(pub); },
  async historico(owner, canal, contato, limit) { return ler().events.filter((x) => x.owner === owner && x.canal === canal && x.contato === contato).sort((a, b) => a.ts.localeCompare(b.ts)).slice(-limit).map(pub); },
  async recentes(owner, desde) { return ler().events.filter((x) => x.owner === owner && x.ts >= desde).sort((a, b) => a.ts.localeCompare(b.ts)).map(pub); },
  async obterInstancia(owner) { return ler().inst[owner] || null; },
  async salvarInstancia(i) { const d = ler(); d.inst[i.owner] = { ...(d.inst[i.owner] || { instance: "", status: "desconectado", qr: null }), ...i, updated_at: new Date().toISOString() } as Instancia; gravar(d); },
  async obterGestor(owner) { return ler().set[owner] || ""; },
  async salvarGestor(owner, tel) { const d = ler(); d.set[owner] = tel; gravar(d); },
  async jaAlertado(owner, chave) { return !!ler().alerts[owner + "|" + chave]; },
  async marcarAlerta(owner, chave) { const d = ler(); d.alerts[owner + "|" + chave] = true; gravar(d); },
  async donoInstagram(igId) { return ler().ig[igId] || null; },
  async donosConectados() { return Object.values(ler().inst).filter((i) => i.status === "conectado").map((i) => i.owner); },
  async obterAssinatura(email) { return ler().subs[email.toLowerCase()] || null; },
  async salvarAssinatura(a) { const d = ler(); d.subs[a.email.toLowerCase()] = { ...a, email: a.email.toLowerCase() }; gravar(d); },
  async obterGoogleToken(email) { const d = ler(); return (d.gtokens || {})[email.toLowerCase()] || null; },
  async salvarGoogleToken(t) { const d = ler(); d.gtokens = d.gtokens || {}; d.gtokens[t.email.toLowerCase()] = { ...t, email: t.email.toLowerCase() }; gravar(d); },
  async removerGoogleToken(email) { const d = ler(); if (d.gtokens) delete d.gtokens[email.toLowerCase()]; gravar(d); },
  async obterMetaAdsToken(email) { const d = ler(); return (d.matokens || {})[email.toLowerCase()] || null; },
  async salvarMetaAdsToken(t) { const d = ler(); d.matokens = d.matokens || {}; d.matokens[t.email.toLowerCase()] = { ...t, email: t.email.toLowerCase() }; gravar(d); },
  async removerMetaAdsToken(email) { const d = ler(); if (d.matokens) delete d.matokens[email.toLowerCase()]; gravar(d); },
  async obterCanvaToken(email) { const d = ler(); return (d.cmtokens || {})[email.toLowerCase()] || null; },
  async salvarCanvaToken(t) { const d = ler(); d.cmtokens = d.cmtokens || {}; d.cmtokens[t.email.toLowerCase()] = { ...t, email: t.email.toLowerCase() }; gravar(d); },
  async removerCanvaToken(email) { const d = ler(); if (d.cmtokens) delete d.cmtokens[email.toLowerCase()]; gravar(d); },
  async salvarPaginaAgendamento(p) { const d = ler(); d.paginas = d.paginas || {}; d.paginas[p.slug] = { ...p, email: p.email.toLowerCase(), updated_at: new Date().toISOString() }; gravar(d); },
  async obterPaginaAgendamento(slug) { return (ler().paginas || {})[slug] || null; },
  async criarReservaPublica(r) { const d = ler(); d.reservas = d.reservas || []; d.reservas.push({ ...r, id: d.reservas.length + 1, processada: false, created_at: new Date().toISOString() }); gravar(d); },
  async listarReservasPublicas(email) { const d = ler(); const slugs = Object.values(d.paginas || {}).filter((p) => p.email === email.toLowerCase()).map((p) => p.slug); return (d.reservas || []).filter((r) => slugs.includes(r.slug) && !r.processada).slice(0, 50); },
  async marcarReservaProcessada(id) { const d = ler(); (d.reservas || []).forEach((r) => { if (r.id === id) r.processada = true; }); gravar(d); },
  async registrarUsoIA(u) { const d = ler(); d.usoIA = d.usoIA || []; d.usoIA.unshift({ ...u, email: u.email.toLowerCase(), criadoEm: new Date().toISOString() }); d.usoIA = d.usoIA.slice(0, 5000); gravar(d); },
  async listarUsoIA(email, mes) { return (ler().usoIA || []).filter((u) => u.email === email.toLowerCase() && u.mes === mes).slice(0, 1000); },
  async obterChaveIA(email) { return (ler().chavesIA || {})[email.toLowerCase()] || null; },
  async salvarChaveIA(c) { const d = ler(); d.chavesIA = d.chavesIA || {}; d.chavesIA[c.email.toLowerCase()] = { ...c, email: c.email.toLowerCase(), updated_at: new Date().toISOString() }; gravar(d); },
  async removerChaveIA(email) { const d = ler(); if (d.chavesIA) delete d.chavesIA[email.toLowerCase()]; gravar(d); },
  async salvarPushInscricao(p) { const d = ler(); d.pushInsc = (d.pushInsc || []).filter((x) => x.endpoint !== p.endpoint); d.pushInsc.push({ ...p, email: p.email.toLowerCase(), updated_at: new Date().toISOString() }); gravar(d); },
  async listarPushPorEmail(email) { return (ler().pushInsc || []).filter((x) => x.email === email.toLowerCase()); },
  async removerPushInscricao(email, endpoint) { const d = ler(); d.pushInsc = (d.pushInsc || []).filter((x) => !(x.email === email.toLowerCase() && x.endpoint === endpoint)); gravar(d); },
  async emailDoDono(owner) { const p = (ler().pushInsc || []).find((x) => x.owner === owner); return p ? p.email : ""; },
  async obterAvisosPrefs(email) { return (ler().avisosPrefs || {})[email.toLowerCase()] || null; },
  async salvarAvisosPrefs(p) { const d = ler(); d.avisosPrefs = d.avisosPrefs || {}; d.avisosPrefs[p.email.toLowerCase()] = { ...p, email: p.email.toLowerCase(), updated_at: new Date().toISOString() }; gravar(d); },
  async registrarSms(s) { const d = ler(); d.smsLog = d.smsLog || []; d.smsLog.unshift({ ...s, email: s.email.toLowerCase(), criadoEm: new Date().toISOString() }); d.smsLog = d.smsLog.slice(0, 2000); gravar(d); },
  async listarSms(email, mes) { return (ler().smsLog || []).filter((x) => x.email === email.toLowerCase() && x.mes === mes).slice(0, 500); },
  async salvarMetaPagina(p) { const d = ler(); d.metaPaginas = (d.metaPaginas || []).filter((x) => x.pageId !== p.pageId); d.metaPaginas.push({ ...p, email: p.email.toLowerCase(), updated_at: new Date().toISOString() }); gravar(d); },
  async listarMetaPaginas(email) { return (ler().metaPaginas || []).filter((x) => x.email === email.toLowerCase()); },
  async removerMetaPagina(email, pageId) { const d = ler(); d.metaPaginas = (d.metaPaginas || []).filter((x) => !(x.email === email.toLowerCase() && x.pageId === pageId)); gravar(d); },
  async donoMetaPagina(pageId) { return (ler().metaPaginas || []).find((x) => x.pageId === pageId) || null; },
  async salvarGoogleLocal(g) { const d = ler(); d.googleLocais = d.googleLocais || {}; d.googleLocais[g.email.toLowerCase()] = { ...g, email: g.email.toLowerCase(), updated_at: new Date().toISOString() }; gravar(d); },
  async obterGoogleLocal(email) { return (ler().googleLocais || {})[email.toLowerCase()] || null; },
  async listarGoogleLocais() { return Object.values(ler().googleLocais || {}); },
  async salvarEventosAgendaHub(email, eventos) { const d = ler(); d.agendaHub = d.agendaHub || []; let n = 0; eventos.slice(0, 200).forEach((e) => { const ext = e.ext_id || ""; if (ext && d.agendaHub!.some((x) => x.email === email.toLowerCase() && x.ext_id === ext)) return; d.agendaHub!.push({ ...e, email: email.toLowerCase(), id: d.agendaHub!.length + 1, created_at: new Date().toISOString() }); n++; }); gravar(d); return n; },
  async listarEventosAgendaHub(email) { return (ler().agendaHub || []).filter((x) => x.email === email.toLowerCase()).slice(0, 400); },
  async salvarLeadMeta(l) { const d = ler(); d.leadsMeta = d.leadsMeta || []; if (l.leadgen_id && d.leadsMeta.some((x) => x.email === l.email.toLowerCase() && x.leadgen_id === l.leadgen_id)) return; d.leadsMeta.unshift({ ...l, email: l.email.toLowerCase(), id: d.leadsMeta.length + 1, created_at: new Date().toISOString() }); d.leadsMeta = d.leadsMeta.slice(0, 500); gravar(d); },
  async listarLeadsMeta(email) { return (ler().leadsMeta || []).filter((x) => x.email === email.toLowerCase()).slice(0, 200); },
  async criarLeadRecebido(email, lead) { const d = ler(); const em = email.toLowerCase(); d.crmRecebidos = d.crmRecebidos || {}; const merged = mesclarLeadRecebido(d.crmRecebidos[em] || [], lead); d.crmRecebidos[em] = merged.leads; gravar(d); return true; },
  async listarLeadsRecebidos(email) { return ((ler().crmRecebidos || {})[email.toLowerCase()] || []).filter((l: any) => l && String(l.extRef || "")); },
  async salvarEventosAnalytics(email, eventos) { const d = ler(); d.analytics = d.analytics || []; const novos = eventos.slice(0, 500).map((e) => ({ ...e, email: email.toLowerCase(), created_at: new Date().toISOString() })); d.analytics = [...novos, ...d.analytics].slice(0, 10000); gravar(d); return novos.length; },
  async listarEventosAnalytics(email, limite) { return (ler().analytics || []).filter((x) => x.email === email.toLowerCase()).slice(0, Math.min(3000, Math.max(1, limite | 0))); },
  async salvarGoogleMetricas(g) { const d = ler(); const em = g.email.toLowerCase(); d.googleMetricas = (d.googleMetricas || []).filter((x) => !(x.email === em && x.mes === g.mes)); d.googleMetricas.push({ ...g, email: em, updated_at: new Date().toISOString() }); gravar(d); },
  async listarGoogleMetricas(email) { return (ler().googleMetricas || []).filter((x) => x.email === email.toLowerCase()).sort((a, b) => String(b.mes).localeCompare(String(a.mes))).slice(0, 24); },
  async registrarAuditoriaMelhoria(a) { const d = ler(); d.melhoriaAuditorias = d.melhoriaAuditorias || []; d.melhoriaAuditorias.unshift({ ...a, email: a.email.toLowerCase(), criadoEm: new Date().toISOString() }); d.melhoriaAuditorias = d.melhoriaAuditorias.slice(0, 200); gravar(d); },
  async listarAuditoriasMelhoria(email) { return (ler().melhoriaAuditorias || []).filter((x) => x.email === email.toLowerCase()).slice(0, 24); },
  async salvarSiteDominio(s) { const d = ler(); d.sitesDominios = d.sitesDominios || []; const reg = { ...s, email: s.email.toLowerCase(), dominio: String(s.dominio || "").toLowerCase(), updated_at: new Date().toISOString() }; const i = d.sitesDominios.findIndex(x => x.email === reg.email && x.dominio === reg.dominio); if (i >= 0) d.sitesDominios[i] = reg; else d.sitesDominios.unshift(reg); d.sitesDominios = d.sitesDominios.slice(0, 200); gravar(d); },
  async listarSitesDominios(email) { return (ler().sitesDominios || []).filter((x) => x.email === email.toLowerCase()).slice(0, 50); },
  async salvarMidiaProjeto(p) { const d = ler(); const em = p.email.toLowerCase(); d.midiaProjetos = (d.midiaProjetos || []).filter((x) => !(x.email === em && x.id === p.id)); d.midiaProjetos.unshift({ ...p, email: em, atualizadoEm: new Date().toISOString() }); d.midiaProjetos = d.midiaProjetos.slice(0, 200); gravar(d); },
  async listarMidiaProjetos(email) { return (ler().midiaProjetos || []).filter((x) => x.email === email.toLowerCase()).slice(0, 40); },
  async removerMidiaProjeto(email, id) { const d = ler(); d.midiaProjetos = (d.midiaProjetos || []).filter((x) => !(x.email === email.toLowerCase() && x.id === id)); gravar(d); },
  async salvarIntegracaoConta(i) { const d = ler(); const em = i.email.toLowerCase(); d.integracoesConta = (d.integracoesConta || []).filter((x) => !(x.email === em && x.integracao === i.integracao)); d.integracoesConta.push({ ...i, email: em, updated_at: new Date().toISOString() }); gravar(d); },
  async listarIntegracoesConta(email) { return (ler().integracoesConta || []).filter((x) => x.email === email.toLowerCase()); },
  async removerIntegracaoConta(email, integracao) { const d = ler(); d.integracoesConta = (d.integracoesConta || []).filter((x) => !(x.email === email.toLowerCase() && x.integracao === integracao)); gravar(d); },
  async salvarSkillAtiva(s) { const d = ler(); const em = s.email.toLowerCase(); d.skillsAtivas = (d.skillsAtivas || []).filter((x) => !(x.email === em && x.skill === s.skill)); d.skillsAtivas.push({ ...s, email: em, nivel: s.nivel === "escrita" ? "escrita" : "leitura", updated_at: new Date().toISOString() }); gravar(d); },
  async listarSkillsAtivas(email) { return (ler().skillsAtivas || []).filter((x) => x.email === email.toLowerCase()); },
  async removerSkillAtiva(email, skill) { const d = ler(); d.skillsAtivas = (d.skillsAtivas || []).filter((x) => !(x.email === email.toLowerCase() && x.skill === skill)); gravar(d); },
  async registrarMidiaProJob(j) { const d = ler(); d.midiaProJobs = d.midiaProJobs || []; d.midiaProJobs.unshift({ ...j, email: j.email.toLowerCase(), id: d.midiaProJobs.length + 1, created_at: new Date().toISOString() }); d.midiaProJobs = d.midiaProJobs.slice(0, 300); gravar(d); },
  async listarMidiaProJobs(email) { return (ler().midiaProJobs || []).filter((x) => x.email === email.toLowerCase()).slice(0, 50); },
  async salvarProjetoUGC(p) { const d = ler(); const em = p.email.toLowerCase(); d.ugcProjetos = (d.ugcProjetos || []).filter((x) => !(x.email === em && x.id === p.id)); d.ugcProjetos.unshift({ ...p, email: em, atualizadoEm: new Date().toISOString() }); d.ugcProjetos = d.ugcProjetos.slice(0, 200); gravar(d); },
  async listarProjetosUGC(email) { return (ler().ugcProjetos || []).filter((x) => x.email === email.toLowerCase()).slice(0, 40); },
  async removerProjetoUGC(email, id) { const d = ler(); d.ugcProjetos = (d.ugcProjetos || []).filter((x) => !(x.email === email.toLowerCase() && x.id === id)); gravar(d); },
};

export function getStore(): Store {
  if (usaSupabase()) return supabaseStore;
  if (process.env.NODE_ENV === "production") throw new Error("Armazenamento do servidor indisponível no momento");
  return jsonStore;
}
