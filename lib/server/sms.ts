/**
 * SMS de aviso, agnóstico de provedor: um POST JSON para a URL do
 * provedor escolhido, com o custo declarado antes e o teto mensal do
 * cliente respeitado por quem chama (avisos.ts).
 *
 * Variáveis do servidor:
 * - SMS_API_URL: endpoint de envio do provedor (POST JSON {to, text, from}).
 * - SMS_API_KEY: chave do provedor (cabeçalho Authorization: Bearer).
 * - SMS_FROM: remetente (número ou nome curto aprovado no provedor).
 * - SMS_CUSTO_SEGMENTO_USD: custo de referência por segmento (padrão 0,05),
 *   usado só para declarar o custo; ajuste para a tabela do provedor.
 * Sem as variáveis, o modo é guiado: nada é enviado, o custo declarado
 * continua calculado e o registro guarda o que seria enviado.
 * SMS só sai para avisos de alto valor que o cliente ligou (lead quente
 * e agendamento), nunca para marketing em massa.
 */

type Env = Record<string, string | undefined>;
type FetchImpl = (url: string, init: any) => Promise<any>;

/** Pura, testável: o envio de SMS está configurado no servidor? */
export function smsConfigurado(env: Env): boolean {
  return !!(String(env.SMS_API_URL || "").trim() && String(env.SMS_API_KEY || "").trim());
}

/** Pura, testável: normaliza telefone brasileiro para +55DDDNUMERO. */
export function normalizarTelefoneSms(telefone: unknown): string {
  let d = String(telefone || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = "55" + d;
  if (!/^55\d{10,11}$/.test(d)) return "";
  return "+" + d;
}

/** Pura, testável: segmentos do SMS (GSM 160/153; com acento fora do GSM, 70/67). */
export function segmentosSms(texto: string): number {
  const t = String(texto || "");
  if (!t.length) return 0;
  const gsm = /^[\x00-\x7F]*$/.test(t) && !/[^\x20-\x7E\n\r]/.test(t.replace(/[éèêàáâíóôõúçÉÈÊÀÁÂÍÓÔÕÚÇ]/g, "a"));
  if (gsm) return t.length <= 160 ? 1 : Math.ceil(t.length / 153);
  return t.length <= 70 ? 1 : Math.ceil(t.length / 67);
}

/** Pura, testável: custo declarado do SMS (segmentos x custo de referência). */
export function custoSmsUSD(env: Env, texto: string): number {
  const porSegmento = Math.max(0, Number(env.SMS_CUSTO_SEGMENTO_USD) || 0.05);
  return Math.round(segmentosSms(texto) * porSegmento * 1000000) / 1000000;
}

/** Pura, testável: texto do SMS de aviso, curto e com a próxima ação. */
export function textoSmsAviso(tipo: string, titulo: string, corpo: string): string {
  const base = (String(titulo || "").trim() + ": " + String(corpo || "").trim()).replace(/\s+/g, " ").trim();
  const corte = base.length > 300 ? base.slice(0, 297).trim() + "..." : base;
  return "Elite 360: " + corte + " Abra o sistema para agir.";
}

export interface ResultadoSms {
  ok: boolean;
  guiado: boolean;
  custoUSD: number;
  segmentos: number;
  erro: string;
}

/**
 * Envia (ou, no modo guiado, apenas declara) um SMS de aviso.
 * O registro do que foi ou seria enviado é responsabilidade de avisos.ts.
 */
export async function enviarSms(env: Env, para: string, texto: string, fetchImpl?: FetchImpl): Promise<ResultadoSms> {
  const destino = normalizarTelefoneSms(para);
  const custoUSD = custoSmsUSD(env, texto);
  const segmentos = segmentosSms(texto);
  if (!destino) return { ok: false, guiado: false, custoUSD, segmentos, erro: "telefone de aviso inválido" };
  if (!smsConfigurado(env)) return { ok: false, guiado: true, custoUSD, segmentos, erro: "" };
  const f = fetchImpl || fetch;
  try {
    const r = await f(String(env.SMS_API_URL || "").trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + String(env.SMS_API_KEY || "").trim() },
      body: JSON.stringify({ to: destino, text: String(texto || "").slice(0, 480), from: String(env.SMS_FROM || "").trim() || undefined }),
    });
    const ok = Number(r?.status) >= 200 && Number(r?.status) < 300;
    return { ok, guiado: false, custoUSD, segmentos, erro: ok ? "" : "o provedor de SMS não aceitou o envio agora" };
  } catch {
    return { ok: false, guiado: false, custoUSD, segmentos, erro: "não foi possível falar com o provedor de SMS agora" };
  }
}
