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
import { executarFerramentaIA, extrairChamadasFerramenta, ferramentasClaude, ferramentasGemini, ferramentasOpenAI, normalizarContexto, type ContextoNegocio } from "./ferramentas-ia";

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
    { id: "gemini", nome: "Gemini", modeloBarato: t(env.GEMINI_MODEL_BARATO, "gemini-2.5-flash-lite"), modeloPadrao: t(env.GEMINI_MODEL, "gemini-2.5-flash"), modeloForte: t(env.GEMINI_MODEL_FORTE, "gemini-2.5-flash") },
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
  if (s.length > 6000) return { ok: false, erro: "instrução grande demais" };
  if (u.length < 1) return { ok: false, erro: "informe o texto para trabalhar" };
  if (u.length > 9000) return { ok: false, erro: "texto grande demais" };
  return { ok: true, erro: "" };
}

/** Pura, testável: nível econômico por tipo de tarefa (economia de tokens). */
export function nivelDaTarefa(tarefa: unknown): NivelIA {
  const t = String(tarefa || "").trim().toLowerCase();
  if (["classificacao", "classificar", "triagem", "etiqueta", "etiquetar", "resumo-curto", "intencao", "extrair"].includes(t)) return "barata";
  if (["estrategia", "analise", "roteiro-longo", "site", "oferta", "auditoria", "pesquisa", "diagnostico"].includes(t)) return "forte";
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
  const naCadeia = CADEIA_PROVEDORES.map((id) => disponiveis.find((p) => p.id === id)).find(Boolean);
  return naCadeia || disponiveis[0] || null;
}

/**
 * Pura, testável: ordem de tentativa dos provedores. O escolhido vem
 * primeiro; os demais disponíveis entram como reserva, para uma falha
 * (limite, queda) nunca deixar a escrita muda quando há outro cérebro.
 */
/**
 * Cadeia de cérebros do sistema: Gemini primeiro (nível gratuito),
 * depois OpenAI e Claude quando as chaves existirem no servidor.
 * Provedor sem chave simplesmente não entra na cadeia, e o modo
 * guiado continua respondendo: nenhum cérebro fora do ar deixa a
 * conversa muda.
 */
export const CADEIA_PROVEDORES: ProvedorIA[] = ["gemini", "openai", "claude"];

export function ordemProvedoresLLM(env: Record<string, string | undefined>, pedido: { provedor?: unknown; rotaPreferida?: unknown; chavePropriaProvedor?: unknown }): ProvedorInfo[] {
  const disponiveis = provedoresDisponiveis(env);
  const naCadeia = CADEIA_PROVEDORES.map((id) => disponiveis.find((p) => p.id === id)).filter(Boolean) as ProvedorInfo[];
  const resto = disponiveis.filter((p) => !CADEIA_PROVEDORES.includes(p.id));
  const ordenados = [...naCadeia, ...resto];
  const explicito = String(pedido.chavePropriaProvedor || pedido.provedor || "").trim();
  if (explicito) {
    const achado = ordenados.find((p) => p.id === explicito);
    if (achado) return [achado, ...ordenados.filter((p) => p.id !== achado.id)];
  }
  return ordenados;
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
    max_tokens: Math.max(100, Math.min(4096, maxTokens | 0 || 800)),
    temperature: 0.7,
  };
}

/** Pura, testável: motivo curto e seguro do erro do provedor (sem segredo). */
export function classificarMotivoErroLLM(status: number, provedor: string): string {
  const p = String(provedor || "provedor").toLowerCase() || "provedor";
  if (status === 429) return p + "_limite";
  if (status === 401 || status === 403) return p + "_acesso";
  if (status === 400 || status === 404 || status === 422) return p + "_pedido";
  if (status >= 500) return p + "_servidor";
  if (status === 0) return p + "_rede";
  return p + "_erro";
}
/** Diagnóstico interno: último motivo de falha da IA (só o código, nunca segredo). */
export function registrarMotivoLLM(motivo: string, status?: number): void {
  try {
    const m = String(motivo || "").slice(0, 60);
    const st = Math.max(0, Number(status) || 0);
    const quando = new Date().toISOString();
    (globalThis as any).__eliteLlmUltimoMotivo = { motivo: m, status: st, quando };
    const provedor = m.split("_")[0];
    if (["gemini", "openai", "claude"].includes(provedor)) {
      const mapa = (globalThis as any).__eliteLlmPorProvedor || {};
      mapa[provedor] = { motivo: m, status: st, quando };
      (globalThis as any).__eliteLlmPorProvedor = mapa;
    }
  } catch {}
}

/** Diagnóstico interno: último status por provedor (só códigos, nunca segredo). */
export function statusPorProvedorLLM(): Record<string, { motivo: string; status: number; quando: string }> {
  try { return (globalThis as any).__eliteLlmPorProvedor || {}; } catch { return {}; }
}
export function ultimoMotivoLLM(): { motivo: string; status: number; quando: string } {
  try { const m = (globalThis as any).__eliteLlmUltimoMotivo; if (m && (m.motivo || m.status)) return { motivo: String(m.motivo || ""), status: Math.max(0, Number(m.status) || 0), quando: String(m.quando || "") }; } catch {}
  return { motivo: "", status: 0, quando: "" };
}

/**
 * Pura, testável: cadeia de modelos Gemini. O gemini-2.0-flash foi
 * aposentado pelo provedor (404 em modelo aposentado), então o padrão
 * é a geração 2.5, com reservas vivas para a aposentadoria de um
 * modelo nunca derrubar o cérebro inteiro.
 */
export function modelosGemini(env: Record<string, string | undefined>, nivel: NivelIA): string[] {
  const info = catalogoProvedores(env).find((p) => p.id === "gemini");
  const primario = info ? modeloDoNivel(info, nivel) : "gemini-2.5-flash";
  // Só modelos vivos e conferidos na API atual: gemini-3.5-flash não
  // existe para esta chave (404 garantido) e envenenava o diagnóstico.
  const cadeia = [primario, "gemini-2.5-flash", "gemini-2.5-flash-lite"];
  return [...new Set(cadeia.map((m) => String(m || "").trim()).filter(Boolean))];
}

/** Diagnóstico interno: último status por modelo Gemini (só códigos). */
export function registrarStatusModeloGemini(modelo: string, status: number, motivo: string): void {
  try {
    const mapa = (globalThis as any).__eliteGeminiPorModelo || {};
    mapa[String(modelo || "").slice(0, 60)] = { status: Math.max(0, Number(status) || 0), motivo: String(motivo || "").slice(0, 60), quando: new Date().toISOString() };
    (globalThis as any).__eliteGeminiPorModelo = mapa;
  } catch {}
}
export function statusModelosGemini(): Record<string, { status: number; motivo: string; quando: string }> {
  try { return (globalThis as any).__eliteGeminiPorModelo || {}; } catch { return {}; }
}

/** Pura, testável: motivo de parada que a resposta do provedor declarou. */
export function motivoParadaIA(provedor: ProvedorIA, j: any): string {
  if (provedor === "gemini") return String(j?.candidates?.[0]?.finishReason || "").toUpperCase();
  if (provedor === "claude") return String(j?.stop_reason || "").toUpperCase();
  return String(j?.choices?.[0]?.finish_reason || "").toUpperCase();
}

/** Pura, testável: a geração parou por teto de saída (texto cortado)? */
export function parouPorTetoSaida(provedor: ProvedorIA, j: any): boolean {
  const m = motivoParadaIA(provedor, j);
  return m === "MAX_TOKENS" || m === "LENGTH" || m === "MAX_OUTPUT_TOKENS";
}

/**
 * Pura, testável: apara um texto cortado no meio da frase até a última
 * frase completa. Sem frase completa, devolve o texto como veio (quem
 * chama decide continuar a geração antes de aparar).
 */
export function apararFraseCompleta(texto: string): string {
  const t = String(texto || "").trim();
  if (!t) return t;
  if (/[.!?…]["'”’)]?\s*$/.test(t)) return t;
  const m = t.match(/^[\s\S]*[.!?…]["'”’)]?(?=\s|$)/);
  if (m && m[0].trim().length >= 20) return m[0].trim();
  return t;
}

/** Pura, testável: monta o corpo da chamada ao Gemini (generateContent). */
export function montarCorpoGemini(sistema: string, usuario: string, maxTokens: number, modelo?: string): {
  systemInstruction?: { parts: { text: string }[] };
  contents: { role: string; parts: { text: string }[] }[];
  generationConfig: { maxOutputTokens: number; temperature: number; thinkingConfig?: { thinkingBudget: number } };
} {
  const m = String(modelo || "").trim();
  // Modelos 2.5 gastam o teto de saída com raciocínio interno: sem
  // desligar, respostas curtas voltam vazias. Modelos 3.x usam outro
  // campo, então neles nenhum campo de raciocínio é enviado.
  const raciocinio = /^gemini-2\.5/.test(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
  return {
    ...(String(sistema || "").trim() ? { systemInstruction: { parts: [{ text: String(sistema).trim() }] } } : {}),
    contents: [{ role: "user", parts: [{ text: String(usuario).trim() }] }],
    generationConfig: { maxOutputTokens: Math.max(100, Math.min(4096, maxTokens | 0 || 800)), temperature: 0.7, ...raciocinio },
  };
}

/** Pura, testável: monta o corpo da chamada ao Claude (messages). */
export function montarCorpoClaude(sistema: string, usuario: string, modelo: string, maxTokens: number): {
  model: string; max_tokens: number; system: string; messages: { role: string; content: string }[];
} {
  return {
    model: String(modelo || "claude-3-5-haiku-latest").trim() || "claude-3-5-haiku-latest",
    max_tokens: Math.max(100, Math.min(4096, maxTokens | 0 || 800)),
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
  "gemini-2.5-flash": { entrada: 0.3, saida: 2.5 },
  "gemini-2.5-flash-lite": { entrada: 0.1, saida: 0.4 },
  "gemini-3.5-flash": { entrada: 0.5, saida: 3 },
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
  const tokensSaida = Math.max(100, Math.min(4096, maxTokens | 0 || 800));
  return { tokensEntrada, tokensSaida, custoUSD: estimarCustoIA(modelo, tokensEntrada, tokensSaida) };
}

export interface ResultadoIA {
  texto: string;
  erro: string;
  motivo?: string;
  provedor: ProvedorIA | "";
  modelo: string;
  nivel: NivelIA;
  tokensEntrada: number;
  tokensSaida: number;
  custoUSD: number;
  ms: number;
}

type FetchImplIA = (url: string, init: any) => Promise<any>;

async function chamarProvedorIA(info: ProvedorInfo, chave: string, pedido: { sistema: string; usuario: string; maxTokens: number; nivel: NivelIA }, fetchImpl?: FetchImplIA): Promise<ResultadoIA> {
  const modelo = modeloDoNivel(info, pedido.nivel);
  const inicio = Date.now();
  const base: ResultadoIA = { texto: "", erro: "", provedor: info.id, modelo, nivel: pedido.nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  const f = fetchImpl || fetch;
  // Tempo por tentativa: geração longa (post, mercado) pode levar
  // 60-120s no provedor. Cada tentativa tem o seu próprio relógio:
  // um relógio único compartilhado abortava a cadeia inteira quando
  // o primeiro modelo demorava.
  const comTempo = async (url: string, init: any, ms = 75000) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try { return await f(url, { ...init, signal: ctrl.signal }); }
    finally { clearTimeout(timer); }
  };
  try {
    let r: Response;
    if (info.id === "gemini") {
      // Modelo aposentado ou inexistente responde 404; cota do dia é
      // por modelo (429 num modelo não significa 429 no outro). A
      // cadeia tenta o próximo modelo vivo em qualquer falha, e o
      // diagnóstico registra o status por modelo: uma reserva que
      // falha não envenena o provedor quando outra responde.
      let ultimoErro: ResultadoIA | null = null;
      for (const modeloTentativa of modelosGemini(process.env, pedido.nivel)) {
        const rt = await comTempo(GEMINI_URL + encodeURIComponent(modeloTentativa) + ":generateContent", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
          body: JSON.stringify(montarCorpoGemini(pedido.sistema, pedido.usuario, pedido.maxTokens, modeloTentativa)),
        });
        const jt: any = await rt.json().catch(() => ({}));
        if (rt.ok) {
          let textoT = extrairTextoGemini(jt);
          const usoT = extrairUsoIA("gemini", jt);
          if (textoT && parouPorTetoSaida("gemini", jt)) {
            // Cortou no teto de saída: continua de onde parou, uma vez.
            try {
              const corpoCont = montarCorpoGemini(pedido.sistema, pedido.usuario, pedido.maxTokens, modeloTentativa);
              corpoCont.contents = [
                { role: "user", parts: [{ text: pedido.usuario }] },
                { role: "model", parts: [{ text: textoT }] },
                { role: "user", parts: [{ text: "Continue exatamente de onde o texto parou, sem repetir nada do que já foi escrito e sem comentar a continuação." }] },
              ];
              const rc = await comTempo(GEMINI_URL + encodeURIComponent(modeloTentativa) + ":generateContent", {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
                body: JSON.stringify(corpoCont),
              });
              const jc: any = await rc.json().catch(() => ({}));
              const cont = rc.ok ? extrairTextoGemini(jc) : "";
              if (cont) { textoT = (textoT + " " + cont).trim(); const usoC = extrairUsoIA("gemini", jc); usoT.tokensEntrada += usoC.tokensEntrada; usoT.tokensSaida += usoC.tokensSaida; }
            } catch {}
            textoT = apararFraseCompleta(textoT);
          }
          if (textoT) {
            registrarStatusModeloGemini(modeloTentativa, 200, "");
            registrarMotivoLLM("", 200);
            return { ...base, modelo: modeloTentativa, ms: Date.now() - inicio, texto: textoT, tokensEntrada: usoT.tokensEntrada, tokensSaida: usoT.tokensSaida, custoUSD: estimarCustoIA(modeloTentativa, usoT.tokensEntrada, usoT.tokensSaida) };
          }
          registrarStatusModeloGemini(modeloTentativa, rt.status, "gemini_vazio");
          ultimoErro = { ...base, modelo: modeloTentativa, ms: Date.now() - inicio, erro: "o provedor de IA devolveu uma resposta vazia" };
          continue;
        }
        const motivoT = classificarMotivoErroLLM(rt.status, info.id);
        registrarStatusModeloGemini(modeloTentativa, rt.status, motivoT);
        ultimoErro = { ...base, modelo: modeloTentativa, ms: Date.now() - inicio, motivo: motivoT, erro: String(jt?.error?.message || jt?.error || "").slice(0, 200) || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar." };
        continue;
      }
      if (ultimoErro && ultimoErro.motivo) registrarMotivoLLM(ultimoErro.motivo, Number((statusModelosGemini()[ultimoErro.modelo] || {}).status) || 0);
      return ultimoErro || { ...base, ms: Date.now() - inicio, erro: "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar." };
    } else if (info.id === "claude") {
      r = await comTempo(CLAUDE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(montarCorpoClaude(pedido.sistema, pedido.usuario, modelo, pedido.maxTokens)),
      });
    } else {
      r = await comTempo(OPENAI_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave },
        body: JSON.stringify(montarCorpoLLM(pedido.sistema, pedido.usuario, modelo, pedido.maxTokens)),
      });
    }
    const j: any = await r.json().catch(() => ({}));
    base.ms = Date.now() - inicio;
    if (!r.ok) {
      const detalhe = String(j?.error?.message || j?.error || "").slice(0, 200);
      const motivo = classificarMotivoErroLLM(r.status, info.id); registrarMotivoLLM(motivo, r.status); return { ...base, motivo, erro: detalhe || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar." };
    }
    let texto = info.id === "claude" ? extrairTextoClaude(j) : extrairTextoLLM(j);
    if (texto && parouPorTetoSaida(info.id, j)) texto = apararFraseCompleta(texto);
    const uso = extrairUsoIA(info.id, j);
    base.tokensEntrada = uso.tokensEntrada;
    base.tokensSaida = uso.tokensSaida;
    base.custoUSD = estimarCustoIA(modelo, uso.tokensEntrada, uso.tokensSaida);
    if (!texto) return { ...base, erro: "o provedor de IA devolveu uma resposta vazia" };
    registrarMotivoLLM("", 200);
    return { ...base, texto };
  } catch {
    return { ...base, ms: Date.now() - inicio, erro: "não foi possível falar com o provedor de IA agora. Tente de novo." };
  }
}

/**
 * Chama o LLM com a chave centralizada (ou a chave própria do cliente,
 * quando ele configurou uma). Retorna texto + uso + custo realizado.
 * Sem chave, retorna erro honesto (o chamador usa o modelo guiado).
 */
export async function chamarLLM(env: Record<string, string | undefined>, pedido: { sistema: string; usuario: string; maxTokens?: number; tarefa?: string; provedor?: string; rotaPreferida?: string; chavePropria?: { provedor: ProvedorIA; chave: string } | null }, fetchImpl?: FetchImplIA): Promise<ResultadoIA> {
  const nivel = nivelDaTarefa(pedido.tarefa);
  const info = escolherProvedor(env, { provedor: pedido.provedor, rotaPreferida: pedido.rotaPreferida, chavePropriaProvedor: pedido.chavePropria ? pedido.chavePropria.provedor : "" });
  if (!info) {
    return { texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: "", modelo: "", nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  }
  const v = validarPedidoLLM(pedido.sistema, pedido.usuario);
  if (!v.ok) { registrarMotivoLLM("pedido_invalido"); return { texto: "", erro: v.erro, motivo: "pedido_invalido", provedor: info.id, modelo: modeloDoNivel(info, nivel), nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 }; }
  const chave = pedido.chavePropria && pedido.chavePropria.provedor === info.id ? String(pedido.chavePropria.chave || "").trim() : chaveCentralizada(env, info.id);
  if (!chave) {
    return { texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: info.id, modelo: modeloDoNivel(info, nivel), nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  }
  // Reserva entre cérebros: se o escolhido falhar, tenta os outros
  // disponíveis antes de devolver o modelo guiado.
  let ultimo: ResultadoIA | null = null;
  for (const alvo of ordemProvedoresLLM(env, { provedor: pedido.provedor, rotaPreferida: pedido.rotaPreferida, chavePropriaProvedor: pedido.chavePropria ? pedido.chavePropria.provedor : "" })) {
    const chaveAlvo = pedido.chavePropria && pedido.chavePropria.provedor === alvo.id ? String(pedido.chavePropria.chave || "").trim() : chaveCentralizada(env, alvo.id);
    if (!chaveAlvo) continue;
    const r = await chamarProvedorIA(alvo, chaveAlvo, { sistema: pedido.sistema, usuario: pedido.usuario, maxTokens: pedido.maxTokens || 800, nivel }, fetchImpl);
    if (r.texto) return r;
    ultimo = r;
  }
  return ultimo || { texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: info.id, modelo: modeloDoNivel(info, nivel), nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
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

/**
 * Agente com ferramentas governadas: o modelo pode LER o retrato do
 * negócio (ferramentas-ia.ts) em até 3 rodadas; nenhuma ferramenta
 * escreve ou envia nada. A entrega volta com o recibo das leituras
 * (ferramentasUsadas) e o custo somado de todas as rodadas.
 */
export interface ResultadoAgenteIA extends ResultadoIA {
  ferramentasUsadas: string[];
  rodadas: number;
}

async function chamarComFerramentas(info: ProvedorInfo, chave: string, pedido: { sistema: string; usuario: string; maxTokens: number; nivel: NivelIA; contexto: ContextoNegocio }, fetchImpl?: FetchImplIA): Promise<ResultadoAgenteIA> {
  const modelo = modeloDoNivel(info, pedido.nivel);
  const inicio = Date.now();
  const base: ResultadoAgenteIA = { texto: "", erro: "", provedor: info.id, modelo, nivel: pedido.nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0, ferramentasUsadas: [], rodadas: 0 };
  const f = fetchImpl || fetch;
  const contexto = normalizarContexto(pedido.contexto);
  const sistema = pedido.sistema + "\nVocê pode usar as ferramentas de leitura para consultar os dados reais do negócio antes de responder. Use somente o que as ferramentas devolverem; não invente números, nomes ou resultados. Você nunca envia, publica, agenda ou paga nada: sua entrega é um rascunho para o dono aprovar.";
  let mensagensOpenAI: any[] = [{ role: "system", content: sistema }, { role: "user", content: pedido.usuario }];
  let mensagensClaude: any[] = [{ role: "user", content: pedido.usuario }];
  let conteudosGemini: any[] = [{ role: "user", parts: [{ text: pedido.usuario }] }];
  // O agente usa a mesma cadeia de modelos vivos do caminho simples:
  // um modelo aposentado (404) não derruba o agente inteiro.
  let modeloGeminiAtivo = modelo;
  try {
    for (let rodada = 0; rodada < 3; rodada++) {
      base.rodadas = rodada + 1;
      let r: any;
      if (info.id === "gemini") {
        let ultimoStatus = 0;
        for (const mt of modelosGemini(process.env, pedido.nivel)) {
          r = await f(GEMINI_URL + encodeURIComponent(mt) + ":generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: conteudosGemini, tools: ferramentasGemini(), generationConfig: { maxOutputTokens: Math.max(100, Math.min(4096, pedido.maxTokens | 0 || 800)), temperature: 0.7, ...(/^gemini-2\.5/.test(mt) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) } }) });
          ultimoStatus = Number(r.status) || 0;
          if (r.ok) { modeloGeminiAtivo = mt; base.modelo = mt; registrarStatusModeloGemini(mt, 200, ""); break; }
          registrarStatusModeloGemini(mt, ultimoStatus, classificarMotivoErroLLM(ultimoStatus, "gemini"));
        }
        if (!r || !r.ok) return { ...base, ms: Date.now() - inicio, motivo: classificarMotivoErroLLM(ultimoStatus, "gemini"), erro: "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar." };
      } else if (info.id === "claude") {
        r = await f(CLAUDE_URL, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: modelo, max_tokens: Math.max(100, Math.min(4096, pedido.maxTokens | 0 || 800)), system: sistema, messages: mensagensClaude, tools: ferramentasClaude() }) });
      } else {
        r = await f(OPENAI_URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave }, body: JSON.stringify({ model: modelo, messages: mensagensOpenAI, tools: ferramentasOpenAI(), max_tokens: Math.max(100, Math.min(4096, pedido.maxTokens | 0 || 800)), temperature: 0.7 }) });
      }
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return { ...base, ms: Date.now() - inicio, erro: String(j?.error?.message || j?.error || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar.").slice(0, 200) };
      const uso = extrairUsoIA(info.id, j);
      base.tokensEntrada += uso.tokensEntrada;
      base.tokensSaida += uso.tokensSaida;
      const chamadas = extrairChamadasFerramenta(info.id, j);
      if (!chamadas.length) {
        base.texto = info.id === "gemini" ? extrairTextoGemini(j) : info.id === "claude" ? extrairTextoClaude(j) : extrairTextoLLM(j);
        if (base.texto && parouPorTetoSaida(info.id, j)) base.texto = apararFraseCompleta(base.texto);
        base.ms = Date.now() - inicio;
        base.custoUSD = estimarCustoIA(modelo, base.tokensEntrada, base.tokensSaida);
        if (!base.texto) return { ...base, erro: "o provedor de IA devolveu uma resposta vazia" };
        return base;
      }
      const resultados = chamadas.map((c) => {
        base.ferramentasUsadas.push(c.nome);
        return { chamada: c, saida: executarFerramentaIA(c.nome, contexto) };
      });
      if (info.id === "openai") {
        mensagensOpenAI.push(j.choices[0].message);
        for (const { chamada, saida } of resultados) mensagensOpenAI.push({ role: "tool", tool_call_id: chamada.id, content: JSON.stringify(saida.resultado) });
      } else if (info.id === "claude") {
        mensagensClaude.push({ role: "assistant", content: j.content });
        mensagensClaude.push({ role: "user", content: resultados.map(({ chamada, saida }) => ({ type: "tool_result", tool_use_id: chamada.id, content: JSON.stringify(saida.resultado) })) });
      } else {
        conteudosGemini.push(j.candidates[0].content);
        conteudosGemini.push({ role: "user", parts: resultados.map(({ chamada, saida }) => ({ functionResponse: { name: chamada.nome, response: { resultado: saida.resultado } } })) });
      }
    }
    return { ...base, ms: Date.now() - inicio, custoUSD: estimarCustoIA(modelo, base.tokensEntrada, base.tokensSaida), erro: "o agente leu os dados, mas não fechou a resposta: vale o modelo guiado, pronto para revisar." };
  } catch {
    return { ...base, ms: Date.now() - inicio, erro: "não foi possível falar com o provedor de IA agora. Tente de novo." };
  }
}

/** Agente governado com ferramentas de leitura (mesmas travas do chamarLLM). */
export async function chamarAgenteIA(env: Record<string, string | undefined>, pedido: { sistema: string; usuario: string; maxTokens?: number; tarefa?: string; provedor?: string; rotaPreferida?: string; chavePropria?: { provedor: ProvedorIA; chave: string } | null; contexto?: ContextoNegocio }, fetchImpl?: FetchImplIA): Promise<ResultadoAgenteIA> {
  const nivel = nivelDaTarefa(pedido.tarefa);
  const info = escolherProvedor(env, { provedor: pedido.provedor, rotaPreferida: pedido.rotaPreferida, chavePropriaProvedor: pedido.chavePropria ? pedido.chavePropria.provedor : "" });
  const vazio: ResultadoAgenteIA = { texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: "", modelo: "", nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0, ferramentasUsadas: [], rodadas: 0 };
  if (!info) return vazio;
  const v = validarPedidoLLM(pedido.sistema, pedido.usuario);
  if (!v.ok) { registrarMotivoLLM("pedido_invalido"); return { ...vazio, erro: v.erro, motivo: "pedido_invalido", provedor: info.id, modelo: modeloDoNivel(info, nivel) }; }
  let ultimoAgente: ResultadoAgenteIA | null = null;
  for (const alvo of ordemProvedoresLLM(env, { provedor: pedido.provedor, rotaPreferida: pedido.rotaPreferida, chavePropriaProvedor: pedido.chavePropria ? pedido.chavePropria.provedor : "" })) {
    const chaveAlvo = pedido.chavePropria && pedido.chavePropria.provedor === alvo.id ? String(pedido.chavePropria.chave || "").trim() : chaveCentralizada(env, alvo.id);
    if (!chaveAlvo) continue;
    const r = await chamarComFerramentas(alvo, chaveAlvo, { sistema: pedido.sistema, usuario: pedido.usuario, maxTokens: pedido.maxTokens || 800, nivel, contexto: pedido.contexto || {} }, fetchImpl);
    if (r.texto) return r;
    ultimoAgente = r;
  }
  return ultimoAgente || { ...vazio, provedor: info.id, modelo: modeloDoNivel(info, nivel) };
}

/** Pura, testável: delta de texto de uma linha SSE da OpenAI. */
export function deltaStreamOpenAI(linha: string): { texto: string; uso?: { tokensEntrada: number; tokensSaida: number } } {
  const l = String(linha || "").trim();
  if (!l.startsWith("data:")) return { texto: "" };
  const dados = l.slice(5).trim();
  if (!dados || dados === "[DONE]") return { texto: "" };
  try {
    const j = JSON.parse(dados);
    const texto = String(j?.choices?.[0]?.delta?.content || "");
    const uso = j?.usage ? { tokensEntrada: Math.max(0, Number(j.usage.prompt_tokens) || 0), tokensSaida: Math.max(0, Number(j.usage.completion_tokens) || 0) } : undefined;
    return { texto, uso };
  } catch { return { texto: "" }; }
}

/** Pura, testável: delta de texto de um evento SSE do Claude. */
export function deltaStreamClaude(linha: string): { texto: string; uso?: { tokensEntrada: number; tokensSaida: number } } {
  const l = String(linha || "").trim();
  if (!l.startsWith("data:")) return { texto: "" };
  try {
    const j = JSON.parse(l.slice(5).trim());
    if (j?.type === "content_block_delta") return { texto: String(j?.delta?.text || "") };
    if (j?.type === "message_start" && j?.message?.usage) return { texto: "", uso: { tokensEntrada: Math.max(0, Number(j.message.usage.input_tokens) || 0), tokensSaida: Math.max(0, Number(j.message.usage.output_tokens) || 0) } };
    if (j?.type === "message_delta" && j?.usage) return { texto: "", uso: { tokensEntrada: 0, tokensSaida: Math.max(0, Number(j.usage.output_tokens) || 0) } };
    return { texto: "" };
  } catch { return { texto: "" }; }
}

/** Pura, testável: delta de texto de um trecho SSE do Gemini. */
export function deltaStreamGemini(linha: string): { texto: string; uso?: { tokensEntrada: number; tokensSaida: number } } {
  const l = String(linha || "").trim();
  if (!l.startsWith("data:")) return { texto: "" };
  try {
    const j = JSON.parse(l.slice(5).trim());
    const uso = j?.usageMetadata ? { tokensEntrada: Math.max(0, Number(j.usageMetadata.promptTokenCount) || 0), tokensSaida: Math.max(0, Number(j.usageMetadata.candidatesTokenCount) || 0) } : undefined;
    return { texto: extrairTextoGemini(j), uso };
  } catch { return { texto: "" }; }
}

/**
 * Geração em fluxo: chama onDelta a cada pedaço de texto e devolve o
 * resultado completo (texto, uso e custo) no fim. Sem provedor ligado,
 * devolve o erro honesto e o chamador usa o modelo guiado.
 */
export async function chamarLLMStream(env: Record<string, string | undefined>, pedido: { sistema: string; usuario: string; maxTokens?: number; tarefa?: string; provedor?: string; rotaPreferida?: string; chavePropria?: { provedor: ProvedorIA; chave: string } | null }, onDelta: (texto: string) => void, fetchImpl?: FetchImplIA): Promise<ResultadoIA> {
  const nivel = nivelDaTarefa(pedido.tarefa);
  const info = escolherProvedor(env, { provedor: pedido.provedor, rotaPreferida: pedido.rotaPreferida, chavePropriaProvedor: pedido.chavePropria ? pedido.chavePropria.provedor : "" });
  const vazio: ResultadoIA = { texto: "", erro: "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", provedor: "", modelo: "", nivel, tokensEntrada: 0, tokensSaida: 0, custoUSD: 0, ms: 0 };
  if (!info) return vazio;
  const v = validarPedidoLLM(pedido.sistema, pedido.usuario);
  if (!v.ok) return { ...vazio, erro: v.erro, provedor: info.id, modelo: modeloDoNivel(info, nivel) };
  const chave = pedido.chavePropria && pedido.chavePropria.provedor === info.id ? String(pedido.chavePropria.chave || "").trim() : chaveCentralizada(env, info.id);
  if (!chave) return { ...vazio, provedor: info.id, modelo: modeloDoNivel(info, nivel) };
  const modelo = modeloDoNivel(info, nivel);
  const inicio = Date.now();
  const f = fetchImpl || fetch;
  const maxTokens = Math.max(100, Math.min(4096, pedido.maxTokens | 0 || 800));
  try {
    let r: any;
    let modeloStream = modelo;
    if (info.id === "gemini") {
      // Fluxo também caminha a cadeia de modelos vivos: 404 ou 429 num
      // modelo tenta o próximo antes de qualquer reserva guiada.
      for (const mt of modelosGemini(process.env, nivel)) {
        r = await f(GEMINI_URL + encodeURIComponent(mt) + ":streamGenerateContent?alt=sse", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave }, body: JSON.stringify(montarCorpoGemini(pedido.sistema, pedido.usuario, maxTokens, mt)) });
        if (r.ok && r.body) { modeloStream = mt; registrarStatusModeloGemini(mt, 200, ""); break; }
        registrarStatusModeloGemini(mt, Number(r.status) || 0, classificarMotivoErroLLM(Number(r.status) || 0, "gemini"));
      }
    } else if (info.id === "claude") {
      r = await f(CLAUDE_URL, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ ...montarCorpoClaude(pedido.sistema, pedido.usuario, modelo, maxTokens), stream: true }) });
    } else {
      r = await f(OPENAI_URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave }, body: JSON.stringify({ ...montarCorpoLLM(pedido.sistema, pedido.usuario, modelo, maxTokens), stream: true, stream_options: { include_usage: true } }) });
    }
    if (!r.ok || !r.body) {
      const j: any = r.json ? await r.json().catch(() => ({})) : {};
      const motivoS = classificarMotivoErroLLM(Number(r.status) || 0, info.id);
      registrarMotivoLLM(motivoS, Number(r.status) || 0);
      // O fluxo falhou neste cérebro: a cadeia tenta os outros e
      // entrega o texto inteiro como um pedaço só, sem travar a tela.
      const reserva = await chamarLLM(env, { sistema: pedido.sistema, usuario: pedido.usuario, maxTokens: pedido.maxTokens, tarefa: pedido.tarefa, chavePropria: pedido.chavePropria }, fetchImpl);
      if (reserva.texto) { onDelta(reserva.texto); return reserva; }
      return { ...vazio, provedor: info.id, modelo, ms: Date.now() - inicio, motivo: motivoS, erro: String(j?.error?.message || j?.error || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar.").slice(0, 200) };
    }
    const leitor = r.body.getReader();
    const decodificador = new TextDecoder();
    let resto = "";
    let texto = "";
    let uso = { tokensEntrada: 0, tokensSaida: 0 };
    const processar = (linha: string) => {
      const d = info.id === "gemini" ? deltaStreamGemini(linha) : info.id === "claude" ? deltaStreamClaude(linha) : deltaStreamOpenAI(linha);
      if (d.texto) { texto += d.texto; onDelta(d.texto); }
      if (d.uso) uso = { tokensEntrada: Math.max(uso.tokensEntrada, d.uso.tokensEntrada), tokensSaida: Math.max(uso.tokensSaida, d.uso.tokensSaida) };
    };
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      resto += decodificador.decode(value, { stream: true });
      const linhas = resto.split("\n");
      resto = linhas.pop() || "";
      for (const linha of linhas) processar(linha);
    }
    if (resto.trim()) processar(resto);
    texto = texto.trim();
    if (!texto) return { ...vazio, provedor: info.id, modelo, ms: Date.now() - inicio, erro: "o provedor de IA devolveu uma resposta vazia" };
    if (!uso.tokensEntrada && !uso.tokensSaida) uso = { tokensEntrada: estimarTokensTexto(pedido.sistema + " " + pedido.usuario), tokensSaida: estimarTokensTexto(texto) };
    return { texto, erro: "", provedor: info.id, modelo: modeloStream, nivel, tokensEntrada: uso.tokensEntrada, tokensSaida: uso.tokensSaida, custoUSD: estimarCustoIA(modeloStream, uso.tokensEntrada, uso.tokensSaida), ms: Date.now() - inicio };
  } catch {
    return { ...vazio, provedor: info.id, modelo, ms: Date.now() - inicio, erro: "não foi possível falar com o provedor de IA agora. Tente de novo." };
  }
}
