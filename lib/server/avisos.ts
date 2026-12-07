/**
 * Central de avisos: um lugar só decide como cada aviso chega ao cliente.
 * Canais: push no celular (tela inicial, com o sistema fechado), SMS para
 * os avisos de alto valor que o cliente ligou, e o WhatsApp do gestor
 * (notify.ts) para lead quente. Respeita as preferências da conta: tipos
 * ligados, horário de silêncio e teto mensal de SMS.
 *
 * Tipos de aviso: "lead-quente", "lead-novo", "avaliacao", "agendamento",
 * "aprovacao" (agente terminou e espera aprovação), "resumo-hoje",
 * "mensagem" e "teste".
 * Nada aqui envia marketing: são avisos operacionais da própria conta.
 * Sem VAPID ou sem provedor de SMS, o canal fica guiado: o aviso é
 * registrado e o painel mostra o benefício, sem quebrar nada.
 */
import { getStore, type AvisosPrefs } from "./store";
import { enviarPush, vapidConfigurado } from "./push";
import { enviarSms, smsConfigurado, textoSmsAviso } from "./sms";

export const TIPOS_AVISO = ["lead-quente", "lead-novo", "avaliacao", "agendamento", "aprovacao", "resumo-hoje", "mensagem", "teste"] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

/** Tipos que podem virar SMS (só alto valor, com o cliente tendo ligado). */
export const TIPOS_SMS: TipoAviso[] = ["lead-quente", "agendamento"];

/** Pura, testável: preferências padrão de uma conta nova. */
export function prefsPadrao(email: string): AvisosPrefs {
  return {
    email: String(email || "").toLowerCase(),
    push: true,
    sms: false,
    tipos: { "lead-quente": true, "lead-novo": true, avaliacao: true, agendamento: true, aprovacao: true, "resumo-hoje": true, mensagem: false, teste: true },
    silencioIni: "22:00",
    silencioFim: "07:00",
    resumoHora: "08:00",
    smsTelefone: "",
    smsCapMes: 50,
  };
}

const horaOk = (h: unknown, padrao: string): string => {
  const s = String(h || "").trim();
  return /^\d{2}:\d{2}$/.test(s) && Number(s.slice(0, 2)) < 24 && Number(s.slice(3)) < 60 ? s : padrao;
};

/** Pura, testável: normaliza preferências vindas do cliente ou do banco. */
export function normalizarPrefs(email: string, bruto: any): AvisosPrefs {
  const base = prefsPadrao(email);
  const b = bruto && typeof bruto === "object" ? bruto : {};
  const tipos: Record<string, boolean> = { ...base.tipos };
  if (b.tipos && typeof b.tipos === "object") {
    for (const t of TIPOS_AVISO) if (typeof b.tipos[t] === "boolean") tipos[t] = b.tipos[t];
  }
  return {
    email: base.email,
    push: b.push !== false,
    sms: b.sms === true,
    tipos,
    silencioIni: horaOk(b.silencioIni, base.silencioIni),
    silencioFim: horaOk(b.silencioFim, base.silencioFim),
    resumoHora: horaOk(b.resumoHora, base.resumoHora),
    smsTelefone: String(b.smsTelefone || "").replace(/\D/g, "").slice(0, 15),
    smsCapMes: Math.max(0, Math.min(500, Math.floor(Number(b.smsCapMes) || base.smsCapMes))),
  };
}

/** Pura, testável: a hora (HH:MM) cai no silêncio? Intervalo pode cruzar a meia-noite. */
export function dentroDoSilencio(ini: string, fim: string, hora: string): boolean {
  const i = horaOk(ini, "22:00"), f = horaOk(fim, "07:00"), h = horaOk(hora, "12:00");
  if (i === f) return false;
  if (i < f) return h >= i && h < f;
  return h >= i || h < f;
}

/** Pura, testável: hora local (America/Sao_Paulo) de um instante, em HH:MM. */
export function horaLocalBR(quando: Date): string {
  try {
    const partes = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(quando);
    const hh = partes.find((p) => p.type === "hour")?.value || "00";
    const mm = partes.find((p) => p.type === "minute")?.value || "00";
    return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
  } catch {
    return quando.toISOString().slice(11, 16);
  }
}

/** Pura, testável: o tipo pode avisar agora, dadas as preferências e a hora? */
export function tipoPermitido(prefs: AvisosPrefs, tipo: TipoAviso, hora: string): { push: boolean; sms: boolean } {
  const ligado = prefs.tipos[tipo] !== false;
  const silencio = dentroDoSilencio(prefs.silencioIni, prefs.silencioFim, hora);
  // Lead quente e agendamento furam o silêncio só no push se o cliente ligou o tipo;
  // o SMS respeita o silêncio sempre. Teste sempre passa (é o cliente testando).
  const push = prefs.push && ligado && (tipo === "teste" || !silencio || tipo === "lead-quente" || tipo === "agendamento");
  const sms = prefs.sms && ligado && TIPOS_SMS.includes(tipo) && !silencio && !!prefs.smsTelefone;
  return { push, sms };
}

export interface ResultadoAviso {
  pushEnviados: number;
  pushGuiado: boolean;
  smsEnviado: boolean;
  smsGuiado: boolean;
  smsCustoUSD: number;
}

const mesDe = (d: Date): string => d.toISOString().slice(0, 7);

/**
 * Avisa a conta (por e-mail de login) em todos os canais permitidos.
 * Nunca lança: aviso que falha não derruba o fluxo que o disparou.
 */
export async function avisar(email: string, tipo: TipoAviso, titulo: string, corpo: string, url = "/"): Promise<ResultadoAviso> {
  const resultado: ResultadoAviso = { pushEnviados: 0, pushGuiado: false, smsEnviado: false, smsGuiado: false, smsCustoUSD: 0 };
  const destino = String(email || "").toLowerCase();
  if (!destino) return resultado;
  const st = getStore();
  let prefs = prefsPadrao(destino);
  try {
    const salva = await st.obterAvisosPrefs(destino);
    if (salva) prefs = normalizarPrefs(destino, salva);
  } catch {}
  const agora = new Date();
  const permitido = tipoPermitido(prefs, tipo, horaLocalBR(agora));

  if (permitido.push) {
    if (!vapidConfigurado(process.env)) {
      resultado.pushGuiado = true;
    } else {
      try {
        const inscricoes = await st.listarPushPorEmail(destino);
        for (const insc of inscricoes) {
          const r = await enviarPush(process.env, { endpoint: insc.endpoint, p256dh: insc.p256dh, auth: insc.auth }, { titulo, corpo, url, tag: "elite-" + tipo }, { urgencia: tipo === "lead-quente" || tipo === "agendamento" ? "high" : "normal" });
          if (r.ok) resultado.pushEnviados++;
          if (r.remover) { try { await st.removerPushInscricao(destino, insc.endpoint); } catch {} }
        }
      } catch {}
    }
  }

  if (permitido.sms) {
    const mes = mesDe(agora);
    let usados = 0;
    try { usados = (await st.listarSms(destino, mes)).filter((s) => s.enviado).length; } catch {}
    if (usados < prefs.smsCapMes) {
      const texto = textoSmsAviso(tipo, titulo, corpo);
      const r = await enviarSms(process.env, prefs.smsTelefone, texto);
      resultado.smsEnviado = r.ok;
      resultado.smsGuiado = r.guiado;
      resultado.smsCustoUSD = r.custoUSD;
      try { await st.registrarSms({ email: destino, mes, tipo, destino: prefs.smsTelefone, texto, custoUSD: r.custoUSD, enviado: r.ok }); } catch {}
    }
  }
  return resultado;
}

/** Avisa pelo dono (webhooks): resolve o e-mail da conta e chama avisar. */
export async function avisarDono(owner: string, tipo: TipoAviso, titulo: string, corpo: string, url = "/"): Promise<ResultadoAviso> {
  try {
    const email = await getStore().emailDoDono(owner);
    if (!email) return { pushEnviados: 0, pushGuiado: false, smsEnviado: false, smsGuiado: false, smsCustoUSD: 0 };
    return avisar(email, tipo, titulo, corpo, url);
  } catch {
    return { pushEnviados: 0, pushGuiado: false, smsEnviado: false, smsGuiado: false, smsCustoUSD: 0 };
  }
}

/** Pura, testável: o resumo de hoje já pode sair (hora local atingida)? */
export function resumoDevido(prefs: AvisosPrefs, hora: string): boolean {
  return prefs.tipos["resumo-hoje"] !== false && horaOk(hora, "00:00") >= prefs.resumoHora;
}

/**
 * Resumo do dia por push (chamado pelo agendador): uma vez por dia por
 * conta, a partir da hora escolhida, com trava de repetição no store.
 */
export async function enviarResumosHoje(): Promise<number> {
  const st = getStore();
  const agora = new Date();
  const hoje = agora.toISOString().slice(0, 10);
  const hora = horaLocalBR(agora);
  let enviados = 0;
  let emails: string[] = [];
  try {
    const locais = await st.listarGoogleLocais().catch(() => []);
    emails = [...new Set(locais.map((l) => l.email))];
  } catch {}
  // Contas com aparelho inscrito também recebem, mesmo sem Google ligado.
  try {
    const donos = await st.donosConectados().catch(() => []);
    for (const o of donos) {
      const e = await st.emailDoDono(o).catch(() => "");
      if (e && !emails.includes(e)) emails.push(e);
    }
  } catch {}
  for (const email of emails) {
    try {
      const prefs = normalizarPrefs(email, await st.obterAvisosPrefs(email).catch(() => null));
      if (!resumoDevido(prefs, hora)) continue;
      const chave = "push:resumo:" + hoje;
      // A trava usa o dono quando existe; sem dono, usa o próprio e-mail como chave de conta.
      const inscricoes = await st.listarPushPorEmail(email).catch(() => []);
      if (!inscricoes.length) continue;
      const dono = inscricoes[0].owner || email;
      if (await st.jaAlertado(dono, chave).catch(() => false)) continue;
      const r = await avisar(email, "resumo-hoje", "Seu resumo de hoje está pronto", "Abra o painel Hoje: o mordomo já organizou prioridades, leads e agendamentos do dia.", "/");
      if (r.pushEnviados > 0 || r.pushGuiado) { await st.marcarAlerta(dono, chave).catch(() => {}); enviados++; }
    } catch {}
  }
  return enviados;
}

/** Estado dos canais para a tela de avisos (só booleans, sem segredos). */
export function estadoCanais(env: Record<string, string | undefined>): { push: boolean; sms: boolean } {
  return { push: vapidConfigurado(env), sms: smsConfigurado(env) };
}

/**
 * Vigia de avaliações novas do Google (chamada pelo agendador): para cada
 * conta com perfil escolhido e Google conectado, lê as avaliações e, se
 * houver uma nova, registra na caixa de leads e avisa no celular.
 * Sem aprovação da Business Profile API, a leitura falha em silêncio e o
 * modo de colar a avaliação segue valendo.
 */
export async function verificarAvaliacoesGoogle(): Promise<number> {
  const { resolverTokenGoogle } = await import("./google");
  const st = getStore();
  let novas = 0;
  let locais: Awaited<ReturnType<typeof st.listarGoogleLocais>> = [];
  try { locais = await st.listarGoogleLocais(); } catch { return 0; }
  for (const local of locais) {
    try {
      const token = await resolverTokenGoogle(local.email, "");
      if (!token) continue;
      const url = "https://mybusiness.googleapis.com/v4/accounts/" + encodeURIComponent(local.accountId) + "/locations/" + encodeURIComponent(local.locationId) + "/reviews?pageSize=10&orderBy=updateTime%20desc";
      const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) continue;
      const estrelas: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
      for (const a of j.reviews || []) {
        const reviewId = String(a.reviewId || a.name || "");
        if (!reviewId) continue;
        const chave = "greview:" + reviewId;
        const dono = local.email;
        if (await st.jaAlertado(dono, chave).catch(() => false)) continue;
        const nome = String(a.reviewer?.displayName || "Cliente do Google").slice(0, 80);
        const nota = estrelas[String(a.starRating || "")] || 0;
        const texto = String(a.comment || "").slice(0, 600);
        const ts = String(a.createTime || new Date().toISOString());
        await st.salvarEvento({ owner: dono, canal: "google", tipo: "avaliacao", direcao: "in", nome, contato: "google:" + reviewId.slice(0, 60), texto: (nota ? nota + " estrela(s). " : "") + texto, ts, extId: "greview:" + reviewId }).catch(() => {});
        await st.marcarAlerta(dono, chave).catch(() => {});
        await avisar(local.email, "avaliacao", "Avaliação nova no Google", nome + " avaliou com " + nota + " estrela(s)." + (texto ? " \"" + texto.slice(0, 120) + "\"" : ""), "/").catch(() => {});
        novas++;
      }
    } catch {}
  }
  return novas;
}
