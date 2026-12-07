/**
 * POST /api/ponte-automacao: ponte de automação (parte 3, lote 23).
 * Envia um evento do sistema para o fluxo externo do próprio cliente
 * (n8n, Make, Zapier ou qualquer endereço https que ele declarar).
 * Ações:
 * - "testar": { url } dispara um evento de teste para o cliente conferir
 *   o fluxo dele. É o clique de aprovação da ponte.
 * - "disparar": { url, evento, dados } dispara um evento declarado
 *   (lead-novo, venda-fechada). O front só chama para eventos que o
 *   cliente declarou e com a ponte ligada; cada disparo fica no
 *   histórico visível do painel. Nada sai em silêncio.
 * Só endereços públicos https (a mesma trava da leitura de sites):
 * endereços internos, locais e de metadados são recusados. A resposta
 * devolve só o status HTTP do destino, nunca o corpo da resposta.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { urlSegura } from "./pesquisa";

export const EVENTOS_PONTE_SERVIDOR = ["lead-novo", "venda-fechada", "teste"];

/** Pura, testável: o evento pode ser disparado pela ponte? */
export function eventoPonteValido(evento: unknown): boolean {
  return EVENTOS_PONTE_SERVIDOR.includes(String(evento || "").trim().toLowerCase());
}

/** Pura, testável: monta o pacote que viaja para o fluxo do cliente. */
export function montarPayloadPonte(evento: string, dados: unknown, empresa: string, enviadoEm: string): Record<string, unknown> {
  const limpo: Record<string, unknown> = {};
  if (dados && typeof dados === "object" && !Array.isArray(dados)) {
    Object.keys(dados as Record<string, unknown>).slice(0, 12).forEach((k) => {
      const v = (dados as Record<string, unknown>)[k];
      if (typeof v === "string") limpo[k.slice(0, 40)] = v.slice(0, 300);
      else if (typeof v === "number" && isFinite(v)) limpo[k.slice(0, 40)] = v;
      else if (typeof v === "boolean") limpo[k.slice(0, 40)] = v;
    });
  }
  return {
    evento: String(evento || "").trim().toLowerCase(),
    dados: limpo,
    empresa: String(empresa || "").slice(0, 120),
    enviadoEm: String(enviadoEm || "").slice(0, 30),
    origem: "Elite 360 System AI",
  };
}

async function enviarParaFluxo(url: string, payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; erro: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(url, {
      method: "POST",
      redirect: "manual",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", "User-Agent": "Elite360SystemAI/1.0 (ponte de automação do cliente)" },
      body: JSON.stringify(payload),
    });
    return { ok: r.status >= 200 && r.status < 300, status: r.status, erro: r.status >= 200 && r.status < 300 ? "" : "o seu fluxo respondeu " + r.status };
  } catch {
    return { ok: false, status: 0, erro: "não foi possível falar com o seu fluxo agora: confira o endereço" };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action !== "testar" && action !== "disparar") return res.status(400).json({ error: "ação inválida" });
    const segura = urlSegura(String(req.body?.url || ""));
    if (!segura.ok) return res.status(400).json({ error: segura.erro });
    if (!segura.url.startsWith("https://")) return res.status(400).json({ error: "a ponte exige um endereço https" });
    const evento = action === "testar" ? "teste" : String(req.body?.evento || "").trim().toLowerCase();
    if (!eventoPonteValido(evento)) return res.status(400).json({ error: "evento não declarado para a ponte" });
    const dados = action === "testar" ? { mensagem: "Teste da ponte de automação do Elite 360 System AI" } : req.body?.dados;
    const payload = montarPayloadPonte(evento, dados, String(req.body?.empresa || ""), new Date().toISOString());
    const envio = await enviarParaFluxo(segura.url, payload);
    if (!envio.ok) return res.status(400).json({ error: envio.erro, status: envio.status, evento });
    return res.status(200).json({ ok: true, evento, status: envio.status, enviadoEm: payload.enviadoEm });
  } catch {
    return res.status(500).json({ error: "falha ao disparar a ponte de automação" });
  }
}
