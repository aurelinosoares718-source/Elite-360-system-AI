/**
 * Camada de execução por LLM (o cérebro do sistema).
 * Sem a chave centralizada OPENAI_API_KEY no Vercel, os módulos de modelo
 * guiado seguem como modelo guiado (marcado como modelo). Com a chave, o
 * mesmo pedido vai para o LLM e volta escrito de verdade. A chave nunca vai
 * para o código do cliente e nunca aparece em nenhuma resposta.
 * Nada aqui inventa preço, prazo, garantia, cliente ou resultado: o sistema
 * é o prompt que o usuário escreveu, e a resposta é sempre para revisar
 * antes de usar. O servidor nunca envia, publica, agenda ou assina nada.
 */
const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const MODELO_PADRAO = "gpt-4o-mini";

/** Pura, testável: há chave de LLM configurada no servidor? */
export function llmDisponivel(env: Record<string, string | undefined>): boolean {
  return !!String(env.OPENAI_API_KEY || "").trim();
}

/** Pura, testável: valida o pedido antes de chamar o LLM. */
export function validarPedidoLLM(sistema: unknown, usuario: unknown): { ok: boolean; erro: string } {
  const s = String(sistema || "").trim();
  const u = String(usuario || "").trim();
  if (s.length < 1) return { ok: false, erro: "informe a instrução" };
  if (s.length > 2000) return { ok: false, erro: "instrução grande demais" };
  if (u.length < 1) return { ok: false, erro: "informe o texto para trabalhar" };
  if (u.length > 6000) return { ok: false, erro: "texto grande demais" };
  return { ok: true, erro: "" };
}

/** Pura, testável: monta o corpo da chamada ao LLM. */
export function montarCorpoLLM(sistema: string, usuario: string, modelo: string, maxTokens: number): {
  model: string; messages: { role: string; content: string }[]; max_tokens: number; temperature: number;
} {
  return {
    model: String(modelo || MODELO_PADRAO).trim() || MODELO_PADRAO,
    messages: [
      { role: "system", content: String(sistema).trim() },
      { role: "user", content: String(usuario).trim() },
    ],
    max_tokens: Math.max(100, Math.min(1500, maxTokens | 0 || 800)),
    temperature: 0.7,
  };
}

/** Pura, testável: tira o texto da resposta do LLM. */
export function extrairTextoLLM(j: any): string {
  const t = String(j?.choices?.[0]?.message?.content || "").trim();
  return t;
}

/**
 * Chama o LLM com a chave centralizada. Retorna { texto } ou { erro }.
 * Sem chave, retorna erro honesto (o chamador usa o modelo guiado).
 */
export async function chamarLLM(env: Record<string, string | undefined>, pedido: { sistema: string; usuario: string; maxTokens?: number }): Promise<{ texto: string; erro: string }> {
  const chave = String(env.OPENAI_API_KEY || "").trim();
  if (!chave) return { texto: "", erro: "a escrita com IA ainda não foi configurada: o dono do sistema precisa criar a chave da OpenAI e configurar OPENAI_API_KEY no Vercel. Enquanto isso, vale o modelo guiado." };
  const v = validarPedidoLLM(pedido.sistema, pedido.usuario);
  if (!v.ok) return { texto: "", erro: v.erro };
  const modelo = String(env.OPENAI_MODEL || MODELO_PADRAO).trim() || MODELO_PADRAO;
  const corpo = montarCorpoLLM(pedido.sistema, pedido.usuario, modelo, pedido.maxTokens || 800);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(OPENAI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
      body: JSON.stringify(corpo),
      signal: ctrl.signal,
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) return { texto: "", erro: (j?.error?.message) || "a OpenAI recusou a escrita — confira a chave e o saldo" };
    const texto = extrairTextoLLM(j);
    if (!texto) return { texto: "", erro: "a OpenAI devolveu uma resposta vazia" };
    return { texto, erro: "" };
  } catch {
    return { texto: "", erro: "não foi possível falar com a OpenAI agora. Tente de novo." };
  } finally {
    clearTimeout(timer);
  }
}
