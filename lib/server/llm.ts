/**
 * Camada de execução por LLM (o cérebro do sistema), parte 3: vários
 * provedores com chaves centralizadas do servidor (OpenAI, Gemini e
 * Claude). Sem nenhuma chave no Vercel, os módulos de modelo guiado seguem
 * como modelo guiado (marcado como modelo). Com chave, o mesmo pedido vai
 * para o provedor certo e volta escrito de verdade. As chaves nunca vão
 * para o código do cliente e nunca aparecem em nenhuma resposta.
 * Nada aqui inventa preço, prazo, garantia, cliente ou resultado: o sistema
 * é o prompt que o usuário escreveu, e a resposta é sempre para revisar
 * antes de usar. O servidor nunca envia, publica, agenda ou assina nada.
 *
 * Economia de tokens: tarefas de classificação, etiqueta e triagem rodam
 * no nível econômico; escrita comum no nível padrão; estratégia e textos
 * longos no nível forte. O custo de cada geração é estimado antes (pela
 * tabela de referência do provedor) e realizado depois (pelos tokens que
 * o provedor devolve), para o painel de custo mostrar números reais.
 */
const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";
const CLAUDE_URL = "https://api.anthropic.com/v1/messages";
const MODELO_PADRAO = "gpt-4o-mini";

export type ProvedorIA = "openai" | "gemini" | "claude";
export type NivelIA = "barata" | "padrao" | "forte";

export interface ProvedorInfo {
  id: ProvedorIA;
  nome: string;
  modeloBarato: string;
  modeloPadrao: string;
  modeloForte: string;
}

/** Pura, testável: catálogo de provedores (modelos trocáveis por variável de ambiente). */
export function catalogoProvedores(env: Record<string, string | undefined>): ProvedorInfo[] {
  const t = (v: string | undefined, padrao: string) => String(v || "").trim() || padrao;
  return [
    { id: "openai", nome: "OpenAI", modeloBarato: t(env.OPENAI_MODEL_BARATO, "gpt-4o-mini"), modeloPadrao: t(env.OPENAI_MODEL, MODELO_PADRAO), modeloForte: t(env.OPENAI_MODEL_FORTE, "gpt-4o") },
    { id: "gemini", nome: "Gemini", modeloBarato: t(env.GEMINI_MODEL_BARATO, "gemini-2.0-flash"), modeloPadrao: t(env.GEMINI_MODEL, "gemini-2.0-flash"), modeloForte: t(env.GEMINI_MODEL_FORTE, "gemini-2.5-pro") },
    { id: "claude", nome: "Claude", modeloBarato: t(env.ANTHROPIC_MODEL_BARATO, "claude-3-5-haiku-latest"), modeloPadrao: t(env.ANTHROPIC_MODEL, "claude-3-5-haiku-latest"), modeloForte: t(env.ANTHROPIC_MODEL_FORTE, "claude-sonnet-4-5") },
  ];
}

/** Pura, testável: a chave centralizada de cada provedor (só no servidor). */
export function chaveCentralizada(env: Record<string, string | undefined>, provedor: ProvedorIA): string {
  if (provedor === "openai") return String(env.OPENAI_API_KEY || "").trim();
  if (provedor === "gemini") return String(env.GEMINI_API_KEY || "").trim();
  return String(env.ANTHROPIC_API_KEY || "").trim();
}

/** Pura, testável: provedores com chave centralizada presente. */
export function provedoresDisponiveis(env: Record<string, string | undefined>): ProvedorInfo[] {
  return catalogoProvedores(env).filter((p) => !!chaveCentralizada(env, p.id));
}

/** Pura, testável: há alguma chave de LLM configurada no servidor? */
export function llmDisponivel(env: Record<string, string | undefined>): boolean {
  return provedoresDisponiveis(env).length > 0;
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

/** Pura, testável: nível econômico por tipo de tarefa (economia de tokens). */
export function nivelDaTarefa(tarefa: unknown): NivelIA {
  const t = String(tarefa || "").trim().toLowerCase();
  if (["classificacao", "classificar", "triagem", "etiqueta", "etiquetar", "resumo-curto", "intencao", "extrair"].includes(t)) return "barata";
  if (["estrategia", "analise", "roteiro-longo", "site", "oferta", "auditoria", "pesquisa"].includes(t)) return "forte";
  return "padrao";
}

/** Pura, testável: modelo do provedor para o nível pedido. */
export function modeloDoNivel(info: ProvedorInfo, nivel: NivelIA): string {
  if (nivel === "barata") return info.modeloBarato;
  if (nivel === "forte") return info.modeloForte;
  return info.modeloPadrao;
}

/**
 * Pura, testável: escolhe o provedor. Ordem: pedido explícito disponível,
 * rota com evidência (batalha de modelos do cliente), primeiro disponível.
 */
export function escolherProvedor(env: Record<string, string | undefined>, pedido: { provedor?: unknown; rotaPreferida?: unknown; chavePropriaProvedor?: unknown }): ProvedorInfo | null {
  const catalogo = catalogoProvedores(env);
  const disponiveis = catalogo.filter((p) => !!chaveCentralizada(env, p.id));
  const propria = String(pedido.chavePropriaProvedor || "").trim();
  if (propria) {
    const achado = catalogo.find((p) => p.id === propria);
    if (achado) return achado;
  }
  const explicito = String(pedido.provedor || "").trim();
  if (explicito) {
    const achado = disponiveis.find((p) => p.id === explicito);
    if (achado) return achado;
  }
  const rota = String(pedido.rotaPreferida || "").trim();
  if (rota) {
    const achado = disponiveis.find((p) => p.id === rota);
    if (achado) return achado;
  }
  return disponiveis[0] || null;
}

/** Pura, testável: monta o corpo da chamada à OpenAI (chat/completions). */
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

/** Pura, testável: monta o corpo da chamada ao Gemini (generateContent). */
export function montarCorpoGemini(sistema: string, usuario: string, maxTokens: number): {
  systemInstruction: { parts: { text: string }[] };
  contents: { role: string; parts: { text: string }[] }[];
  generationConfig: { maxOutputTokens: number; temperature: number };
} {
  return {
    systemInstruction: { parts: [{ text: String(sistema).trim() }] },
    contents: [{ role: "user", parts: [{ text: String(usuario).trim() }] }],
    generationConfig: { maxOutputTokens: Math.max(100, Math.min(1500, maxTokens | 0 || 800)), temperature: 0.7 },
  };
}

/** Pura, testável: monta o corpo da chamada ao Claude (messages). */
export function montarCorpoClaude(sistema: string, usuario: string, modelo: string, maxTokens: number): {
  model: string; max_tokens: number; system: string; messages: { role: string; content: string }[];
} {
  return {
    model: String(modelo || "claude-3-5-haiku-latest").trim() || "claude-3-5-haiku-latest",
    max_tokens: Math.max(100, Math.min(1500, maxTokens | 0 || 800)),
    system: String(sistema).trim(),
    messages: [{ role: "user", content: String(usuario).trim() }],
  };
}

/** Pura, testável: tira o texto da resposta da OpenAI. */
export function extrairTextoLLM(j: any): string {
  const t = String(j?.choices?.[0]?.message?.content || "").trim();
  return t;
}

/** Pura, testável: tira o texto da resposta do Gemini. */
export function extrairTextoGemini(j: any): string {
  const partes = j?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(partes)) return "";
  return partes.map((p: any) => String(p?.text || "")).join("").trim();
}

/** Pura, testável: tira o texto da resposta do Claude. */
export function extrairTextoClaude(j: any): string {
  const blocos = j?.content;
  if (!Array.isArray(blocos)) return "";
  return blocos.filter((b: any) => b?.type === "text").map((b: any) => String(b?.text || "")).join("").trim();
}

/** Pura, testável: tokens de entrada e saída que o provedor devolveu. */
export function extrairUsoIA(provedor: ProvedorIA, j: any): { tokensEntrada: number; tokensSaida: number } {
  const n = (v: unknown) => Math.max(0, Number(v) || 0);
  if (provedor === "gemini") return { tokensEntrada: n(j?.usageMetadata?.promptTokenCount), tokensSaida: n(j?.usageMetadata?.candidatesTokenCount) };
  if (provedor === "claude") return { tokensEntrada: n(j?.usage?.input_tokens), tokensSaida: n(j?.usage?.output_tokens) };
  return { tokensEntrada: n(j?.usage?.prompt_tokens), tokensSaida: n(j?.usage?.completion_tokens) };
}

/**
 * Tabela de referência de custo do provedor (dólar por milhão de tokens,
 * entrada e saída). São os custos operacionais da geração, usados só para
 * declarar o custo antes e mostrar o realizado depois. Ajuste aqui quando
 * o provedor mudar a tabela.
 */
export const CUSTOS_IA: Record<string, { entrada: number; saida: number }> = {
  "gpt-4o-mini": { entrada: 0.15, saida: 0.6 },
  "gpt-4o": { entrada: 2.5, saida: 10 },
  "gemini-2.0-flash": { entrada: 0.1, saida: 0.4 },
  "gemini-2.5-pro": { entrada: 1.25, saida: 10 },
  "claude-3-5-haiku-latest": { entrada: 0.8, saida: 4 },
  "claude-sonnet-4-5": { entrada: 3, saida: 15 },
};
const CUSTO_PADRAO = { entrada: 0.5, saida: 2 };

/** Pura, testável: custo realizado de uma geração, em dólar (6 casas). */
export function estimarCustoIA(modelo: string, tokensEntrada: number, tokensSaida: number): number {
  const c = CUSTOS_IA[String(modelo || "").trim()] || CUSTO_PADRAO;
  const total = (Math.max(0, tokensEntrada) * c.entrada + Math.max(0, tokensSaida) * c.saida) / 1000000;
  return Math.round(total * 1000000) / 1000000;
}

/** Pura, testável: estimativa grosseira de tokens de um texto (4 caracteres por token). */
export function estimarTokensTexto(texto: string): number {
  return Math.max(1, Math.ceil(String(texto || "").length / 4));
}

/**
 * Pura, testável: custo estimado ANTES de gerar (declarado ao usuário).
 * Saída estimada pelo teto pedido; o realizado vem dos tokens reais.
 */
export function custoEstimadoGeracao(modelo: string, sistema: string, usuario: string, maxTokens: number): { tokensEntrada: number; tokensSaida: number; custoUSD: number } {
  const tokensEntrada = estimarTokensTexto(String(sistema || "") + " " + String(usuario || ""));
  const tokensSaida = Math.max(100, Math.min(1500, maxTokens | 0 || 800));
  return { tokensEntrada, tokensSaida, custoUSD: estimarCustoIA(modelo, tokensEntrada, tokensSaida) };
}

export interface ResultadoIA {
  texto: string;
  erro: string;
  provedor: ProvedorIA | "";
  modelo: string;
  nivel: NivelIA;
  tokensEntrada: number;
  tokensSaida: number;
  custoUSD: number;
  ms: number;
}

async function chamarProvedorIA(info: ProvedorInfo, chave: string, pedido: { sistema: string; usuario: string; maxTokens: number; nivel: NivelIA }): Promise<ResultadoIA> {
  const modelo = modeloDoNivel(info, pedido.nivel);
  const inicio = Date.now();
  const base: ResultadoIA = { texto: "", erro: "", provedor: info.id, modelo, nivel: pedido.nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    let r: Response;
    if (info.id === "gemini") {
      r = await fetch(GEMINI_URL + encodeURIComponent(modelo) + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
        body: JSON.stringify(montarCorpoGemini(pedido.sistema, pedido.usuario, pedido.maxTokens)),
        signal: ctrl.signal,
      });
    } else if (info.id === "claude") {
      r = await fetch(CLAUDE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(montarCorpoClaude(pedido.sistema, pedido.usuario, modelo, pedido.maxTokens)),
        signal: ctrl.signal,
      });
    } else {
      r = await fetch(OPENAI_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
        body: JSON.stringify(montarCorpoLLM(pedido.sistema, pedido.usuario, modelo, pedido.maxTokens)),
        signal: ctrl.signal,
      });
    }
    const j: any = await r.json().catch(() => ({}));
    base.ms = Date.now() - inicio;
    if (!r.ok) {
      const detalhe = String(j?.error?.message || j?.error || "").slice(0, 200);
      return { ...base, erro: detalhe || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar." };
    }
    const texto = info.id === "gemini" ? extrairTextoGemini(j) : info.id === "claude" ? extrairTextoClaude(j) : extrairTextoLLM(j);
    const uso = extrairUsoIA(info.id, j);
    base.tokensEntrada = uso.tokensEntrada;
    base.tokensSaida = uso.tokensSaida;
    base.custoUSD = estimarCustoIA(modelo, uso.tokensEntrada, uso.tokensSaida);
    if (!texto) return { ...base, erro: "o provedor de IA devolveu uma resposta vazia" };
    return { ...base, texto };
  } catch {
    return { ...base, ms: Date.now() - inicio, erro: "não foi possível falar com o provedor de IA agora. Tente de novo." };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Chama o LLM com a chave centralizada (ou a chave própria do cliente,
 * quando ele configurou uma). Retorna texto + uso + custo realizado.
 * Sem chave, retorna erro honesto (o chamador usa o modelo guiado).
 */
export async function chamarLLM(env: Record<string, string | undefined>, pedido: { sistema: string; usuario: string; maxTokens?: number; tarefa?: string; provedor?: string; rotaPreferida?: string; chavePropria?: { provedor: ProvedorIA; chave: string } | null }): Promise<ResultadoIA> {
  const nivel = nivelDaTarefa(pedido.tarefa);
  const info = escolherProvedor(env, { provedor: pedido.provedor, rotaPreferida: pedido.rotaPreferida, chavePropriaProvedor: pedido.chavePropria ? pedido.chavePropria.provedor : "" });
  if (!info) {
    return { texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: "", modelo: "", nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  }
  const v = validarPedidoLLM(pedido.sistema, pedido.usuario);
  if (!v.ok) return { texto: "", erro: v.erro, provedor: info.id, modelo: modeloDoNivel(info, nivel), nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  const chave = pedido.chavePropria && pedido.chavePropria.provedor === info.id ? String(pedido.chavePropria.chave || "").trim() : chaveCentralizada(env, info.id);
  if (!chave) {
    return { texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: info.id, modelo: modeloDoNivel(info, nivel), nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  }
  return chamarProvedorIA(info, chave, { sistema: pedido.sistema, usuario: pedido.usuario, maxTokens: pedido.maxTokens || 800, nivel });
}

/**
 * Batalha de modelos: roda a mesma tarefa em todos os provedores
 * disponíveis e devolve resultado, tempo e custo de cada um, para a rota
 * futura nascer de evidência (a tarefa real do cliente), não de achismo.
 */
export async function batalhaModelos(env: Record<string, string | undefined>, pedido: { sistema: string; usuario: string; maxTokens?: number; tarefa?: string; chavePropria?: { provedor: ProvedorIA; chave: string } | null }): Promise<ResultadoIA[]> {
  const nivel = nivelDaTarefa(pedido.tarefa);
  const v = validarPedidoLLM(pedido.sistema, pedido.usuario);
  if (!v.ok) return [{ texto: "", erro: v.erro, provedor: "", modelo: "", nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 }];
  const catalogo = catalogoProvedores(env);
  const alvos = catalogo.filter((p) => !!chaveCentralizada(env, p.id) || (pedido.chavePropria && pedido.chavePropria.provedor === p.id));
  if (!alvos.length) return [{ texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: "", modelo: "", nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 }];
  const resultados: ResultadoIA[] = [];
  for (const info of alvos) {
    const chave = pedido.chavePropria && pedido.chavePropria.provedor === info.id ? String(pedido.chavePropria.chave || "").trim() : chaveCentralizada(env, info.id);
    resultados.push(await chamarProvedorIA(info, chave, { sistema: pedido.sistema, usuario: pedido.usuario, maxTokens: pedido.maxTokens || 800, nivel }));
  }
  return resultados;
}
