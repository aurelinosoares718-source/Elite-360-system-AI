/**
 * POST /api/tribunal — Tribunal de IAs: julga uma ideia ou oferta.
 * Corpo: { action: "julgar", ideia, nicho, empresa }.
 * O usuário cola a ideia ou a oferta e recebe o veredito de um tribunal de
 * quatro vozes: o que acredita, o cético, o investidor e o juiz. O veredito
 * é construir, corrigir ou desistir, sempre com 3 próximos passos. Nada é
 * enviado, publicado ou agendado aqui: é só um julgamento para revisar.
 * Com a chave de LLM ligada, o julgamento é escrito de verdade. Sem ela, o
 * servidor responde 400 com guiado: true e o front usa o modelo guiado
 * (marcado como modelo). A resposta nunca inventa preço, prazo, garantia,
 * cliente ou resultado: julga só o que o usuário escreveu.
 */
import { usuarioDaSessao } from "../auth";
import { chamarLLM } from "../llm";
import { cors, type Req, type Res } from "../http";

export type Veredito = "CONSTRUIR" | "CORRIGIR" | "DESISTIR";

/** Pura, testável: valida a ideia antes de julgar. */
export function validarIdeia(ideia: unknown): { ok: boolean; erro: string } {
  const t = String(ideia || "").trim();
  if (t.length < 10) return { ok: false, erro: "descreva a sua ideia ou oferta com mais detalhe" };
  if (t.length > 3000) return { ok: false, erro: "ideia grande demais: resuma em poucas linhas" };
  return { ok: true, erro: "" };
}

/**
 * Pura, testável: monta a instrução do tribunal. Os quatro papéis e o
 * formato de saída são fixos para o julgamento sair sempre estruturado.
 */
export function montarSistemaTribunal(nicho: string, empresa: string, termos?: string): string {
  const n = String(nicho || "").trim();
  const e = String(empresa || "").trim();
  const t = String(termos || "").trim().slice(0, 400);
  return "Você é um tribunal de quatro vozes que julga uma ideia ou oferta de negócio, em português. "
    + "As vozes são: o que acredita (defende o melhor da ideia), o cético (aponta os riscos e o que pode dar errado), o investidor (pensa em retorno, esforço e tempo) e o juiz (dá o veredito final). "
    + "Responda SEMPRE neste formato exato, uma linha por campo:\n"
    + "VEREDITO: CONSTRUIR ou CORRIGIR ou DESISTIR\n"
    + "O QUE ACREDITA: uma frase defendendo o melhor da ideia\n"
    + "O CÉTICO: uma frase com o maior risco\n"
    + "O INVESTIDOR: uma frase sobre esforço e retorno\n"
    + "O JUIZ: uma frase com a razão do veredito\n"
    + "PRÓXIMO PASSO 1: uma ação concreta\n"
    + "PRÓXIMO PASSO 2: uma ação concreta\n"
    + "PRÓXIMO PASSO 3: uma ação concreta\n"
    + "Use só os fatos informados. Nunca invente preço, prazo, garantia, cliente ou resultado. "
    + "Se a ideia não tem público, problema ou oferta claros, o veredito é CORRIGIR ou DESISTIR, nunca CONSTRUIR."
    + (n ? " Nicho do negócio: " + n + "." : "")
    + (t ? " " + t : "")
    + (e ? " Empresa: " + e + "." : "");
}

/** Pura, testável: lê um campo marcado no julgamento (ex.: "O JUIZ: ..."). */
export function lerCampoJulgamento(texto: string, rotulo: string): string {
  const linhas = String(texto || "").split("\n");
  for (const l of linhas) {
    const m = l.match(new RegExp("^\\s*" + rotulo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*:\\s*(.+)$", "i"));
    if (m) return String(m[1]).trim();
  }
  return "";
}

/** Pura, testável: lê o veredito do julgamento. */
export function lerVeredito(texto: string): Veredito {
  const v = lerCampoJulgamento(texto, "VEREDITO").toUpperCase();
  if (v.includes("CONSTRUIR")) return "CONSTRUIR";
  if (v.includes("DESISTIR")) return "DESISTIR";
  return "CORRIGIR";
}

/** Pura, testável: transforma o texto do julgamento em estrutura. */
export function parsearJulgamento(texto: string): {
  veredito: Veredito; acredita: string; cetico: string; investidor: string; juiz: string; proximosPassos: string[];
} {
  const t = String(texto || "");
  const passos = [lerCampoJulgamento(t, "PRÓXIMO PASSO 1"), lerCampoJulgamento(t, "PRÓXIMO PASSO 2"), lerCampoJulgamento(t, "PRÓXIMO PASSO 3")].filter(Boolean);
  const juiz = lerCampoJulgamento(t, "O JUIZ");
  return {
    veredito: lerVeredito(t),
    acredita: lerCampoJulgamento(t, "O QUE ACREDITA"),
    cetico: lerCampoJulgamento(t, "O CÉTICO"),
    investidor: lerCampoJulgamento(t, "O INVESTIDOR"),
    juiz: juiz || t.trim().slice(0, 300),
    proximosPassos: passos,
  };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action !== "julgar") return res.status(400).json({ error: "ação inválida" });
    const ideia = String(req.body?.ideia || "");
    const nicho = String(req.body?.nicho || "").trim();
    const empresa = String(req.body?.empresa || "").trim();
    const termos = String(req.body?.termos || "").trim().slice(0, 400);
    const v = validarIdeia(ideia);
    if (!v.ok) return res.status(400).json({ error: v.erro });
    const r = await chamarLLM(process.env, { sistema: montarSistemaTribunal(nicho, empresa, termos), usuario: "Ideia ou oferta para julgar:\n" + ideia.trim(), maxTokens: 800 });
    if (r.erro) return res.status(400).json({ error: r.erro, guiado: true });
    const j = parsearJulgamento(r.texto);
    if (!j.acredita && !j.cetico && !j.investidor) return res.status(200).json({ ok: true, origem: "ia", ...j, texto: r.texto });
    return res.status(200).json({ ok: true, origem: "ia", ...j });
  } catch {
    return res.status(500).json({ error: "falha ao julgar a ideia" });
  }
}
