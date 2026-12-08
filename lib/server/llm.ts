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
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";
const CLAUDE_URL = "https://api.anthropic.com/v1/messages";
const MODELO_PADRAO = "gpt-4o-mini";

export type ProvedorIA = "openai" | "gemini" | "claude" | "groq";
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
    { id: "gemini", nome: "Gemini", modeloBarato: t(env.GEMINI_MODEL_BARATO, "gemini-3.5-flash"), modeloPadrao: t(env.GEMINI_MODEL, "gemini-3.5-flash"), modeloForte: t(env.GEMINI_MODEL_FORTE, "gemini-3.5-flash") },
    { id: "claude", nome: "Claude", modeloBarato: t(env.ANTHROPIC_MODEL_BARATO, "claude-3-5-haiku-latest"), modeloPadrao: t(env.ANTHROPIC_MODEL, "claude-3-5-haiku-latest"), modeloForte: t(env.ANTHROPIC_MODEL_FORTE, "claude-sonnet-4-5") },
    { id: "groq", nome: "Groq", modeloBarato: t(env.GROQ_MODEL_BARATO, "llama-3.1-8b-instant"), modeloPadrao: t(env.GROQ_MODEL, "llama-3.3-70b-versatile"), modeloForte: t(env.GROQ_MODEL_FORTE, "llama-3.3-70b-versatile") },
  ];
}

/** Pura, testável: a chave centralizada de cada provedor (só no servidor). */
export function chaveCentralizada(env: Record<string, string | undefined>, provedor: ProvedorIA): string {
  if (provedor === "openai") return String(env.OPENAI_API_KEY || "").trim();
  if (provedor === "gemini") return String(env.GEMINI_API_KEY || "").trim();
  if (provedor === "groq") return String(env.GROQ_API_KEY || "").trim();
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
 * Groq como reserva gratuita e rápida, depois OpenAI e Claude
 * quando as chaves existirem no servidor. Provedor sem chave
 * simplesmente não entra na cadeia, e o modo guiado continua
 * respondendo: nenhum cérebro fora do ar deixa a conversa muda.
 */
export const CADEIA_PROVEDORES: ProvedorIA[] = ["gemini", "groq", "openai", "claude"];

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
 * Pura, testável: cadeia de modelos Gemini. A prova ao vivo de
 * 2026-12-07 capturou o corpo do 404: a linha 2.5 responde "no
 * longer available to new users" para a classe de conta desta
 * chave, nas duas versões da API. Modelo 2.5 fora da cadeia de vez;
 * o gemini-3.5-flash (200 confirmado via v1beta) abre a fila, com
 * gemini-flash-latest e gemini-3.1-flash-lite como reservas vivas.
 */
export function modelosGemini(env: Record<string, string | undefined>, nivel: NivelIA): string[] {
  // Ordem adaptativa (4500): a prova ao vivo mostrou 429 de cota no
  // 3.5-flash e no flash-latest com o 3.1-flash-lite respondendo
  // 200. O que responde abre a fila; modelo com cota esgotada entra
  // em pausa (cooldown) e sai das próximas tentativas.
  const ordem = ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"];
  const info = catalogoProvedores(env).find((p) => p.id === "gemini");
  const primario = info ? modeloDoNivel(info, nivel) : "";
  const forcado = !!(env.GEMINI_MODEL || env.GEMINI_MODEL_BARATO || env.GEMINI_MODEL_FORTE);
  const cadeia = forcado && primario ? [primario, ...ordem] : ordem;
  return [...new Set(cadeia.map((m) => String(m || "").trim()).filter(Boolean).filter((m) => !/^gemini-2\.5/.test(m)))];
}

/** Pausa de cota por modelo (429): fora da fila por 30 minutos. */
export const COOLDOWN_COTA_MS = 30 * 60000;
export function registrarCooldownGemini(modelo: string): void {
  try {
    const mapa = (globalThis as any).__eliteGeminiCooldown || {};
    mapa[String(modelo || "").slice(0, 60)] = Date.now() + COOLDOWN_COTA_MS;
    (globalThis as any).__eliteGeminiCooldown = mapa;
  } catch {}
}
export function modeloGeminiEmCooldown(modelo: string): boolean {
  try {
    const mapa = (globalThis as any).__eliteGeminiCooldown || {};
    return Number(mapa[String(modelo || "")] || 0) > Date.now();
  } catch { return false; }
}
export function cooldownModelosGemini(): Record<string, string> {
  try {
    const mapa = (globalThis as any).__eliteGeminiCooldown || {};
    const saida: Record<string, string> = {};
    for (const [m, ate] of Object.entries(mapa)) if (Number(ate) > Date.now()) saida[m] = new Date(Number(ate)).toISOString();
    return saida;
  } catch { return {}; }
}

/** Diagnóstico interno: último status por modelo Gemini (só códigos). */
export function registrarStatusModeloGemini(modelo: string, status: number, motivo: string): void {
  try {
    const mapa = (globalThis as any).__eliteGeminiPorModelo || {};
    mapa[String(modelo || "").slice(0, 60)] = { status: Math.max(0, Number(status) || 0), motivo: String(motivo || "").slice(0, 60), quando: new Date().toISOString() };
    (globalThis as any).__eliteGeminiPorModelo = mapa;
  } catch {}
}
export function statusModelosGemini(): Record<string, { status: number; motivo: string; quando: string; cooldownAte?: string }> {
  try {
    const base = { ...((globalThis as any).__eliteGeminiPorModelo || {}) };
    for (const [m, ate] of Object.entries(cooldownModelosGemini())) base[m] = { ...(base[m] || { status: 429, motivo: "gemini_limite", quando: "" }), cooldownAte: ate };
    return base;
  } catch { return {}; }
}

/**
 * Diagnóstico do Gemini (4300): a prova ao vivo mostrou 404 nos dois
 * modelos 2.5 sem revelar o corpo do erro. Agora o erro fica saneado e
 * visível (status, código e mensagem truncada, nunca material de
 * chave), a lista de modelos da própria chave decide quais modelos
 * existem para ela, e a combinação versão+modelo que responde 200
 * fica guardada por alguns minutos. 404 novo invalida a combinação e
 * a verificação recomeça na mesma chamada.
 */
export interface ErroGeminiSanitizado { modelo: string; versao: string; status: number; codigo: string; mensagem: string; quando: string }

/** Pura, testável: mensagem de erro sem nenhum material de chave. */
export function sanitizarMensagemErroGemini(bruta: unknown): string {
  return String(bruta || "")
    .replace(/AIza[0-9A-Za-z_-]+/g, "[chave]")
    .replace(/AQ\.[0-9A-Za-z_-]+/g, "[chave]")
    .replace(/key=[^&\s"']+/gi, "key=[chave]")
    .replace(/x-goog-api-key[^,\s"']*/gi, "x-goog-api-key [chave]")
    .replace(/\s+/g, " ").trim().slice(0, 220);
}

/** Pura, testável: erro do provedor em campos seguros para diagnóstico. */
export function sanitizarErroGemini(status: number, j: any, modelo: string, versao: string): ErroGeminiSanitizado {
  const codigoBruto = String(j?.error?.status || "").toUpperCase();
  const codigo = /^[A-Z_ ]{1,40}$/.test(codigoBruto) ? codigoBruto.trim() : "";
  return { modelo: String(modelo || "").slice(0, 60), versao: String(versao || "").slice(0, 10), status: Math.max(0, Number(status) || 0), codigo, mensagem: sanitizarMensagemErroGemini(j?.error?.message || j?.error || ""), quando: new Date().toISOString() };
}

export function registrarErroGemini(erro: ErroGeminiSanitizado): void {
  try { (globalThis as any).__eliteGeminiUltimoErro = erro; } catch {}
}
export function ultimoErroGemini(): ErroGeminiSanitizado {
  try { const e = (globalThis as any).__eliteGeminiUltimoErro; if (e) return e; } catch {}
  return { modelo: "", versao: "", status: 0, codigo: "", mensagem: "", quando: "" };
}

/** Pura, testável: URL do Gemini aceitando o nome com ou sem o prefixo models/. */
export function urlGemini(versao: string, nomeModelo: string, acao: string): string {
  const v = versao === "v1" ? "v1" : "v1beta";
  const nome = String(nomeModelo || "").trim();
  const caminho = nome.startsWith("models/") ? nome : "models/" + nome;
  const seguro = caminho.split("/").map((s) => encodeURIComponent(s)).join("/");
  return "https://generativelanguage.googleapis.com/" + v + "/" + seguro + ":" + acao;
}

export interface ModeloGeminiInfo { nome: string; id: string; metodos: string[] }

/** Pura, testável: lê a lista de modelos que a chave enxerga. */
export function interpretarListaModelosGemini(j: any): ModeloGeminiInfo[] {
  const lista = Array.isArray(j?.models) ? j.models : [];
  return lista.map((m: any) => {
    const nome = String(m?.name || "").trim();
    const id = nome.replace(/^models\//, "");
    const metodos = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods.map((x: any) => String(x || "")) : [];
    return { nome, id, metodos };
  }).filter((m: ModeloGeminiInfo) => !!m.id);
}

/** Pura, testável: preferência entre modelos que a lista confirma. */
export function pontuarModeloGemini(id: string): number {
  const m = String(id || "").toLowerCase();
  if (/embedding|imagen|veo|tts|audio|live|aqa|image/.test(m)) return 999;
  // Linha 2.5 fora: 404 "no longer available to new users" para esta
  // chave, mesmo aparecendo na lista de modelos.
  if (/^gemini-2\.5/.test(m)) return 999;
  if (m === "gemini-3.1-flash-lite") return 10;
  if (m === "gemini-3.5-flash") return 20;
  if (m === "gemini-3.5-flash-lite") return 25;
  if (m === "gemini-flash-latest") return 30;
  if (/^gemini-3\.5-flash/.test(m) && !/preview|exp/.test(m)) return 35;
  if (/^gemini-3/.test(m) && /flash/.test(m) && !/preview|exp/.test(m)) return 40;
  if (/flash/.test(m) && !/preview|exp/.test(m)) return 60;
  if (/flash/.test(m)) return 70;
  if (/^gemini/.test(m)) return 90;
  if (/^gemma/.test(m)) return 95;
  return 99;
}

/**
 * Pura, testável: ordem de tentativa a partir da lista da chave.
 * Só entra modelo que a lista confirma com generateContent (lista sem
 * métodos entra por último). Sem lista utilizável, vale a cadeia fixa.
 */
export function ordenarModelosGeminiVerificados(modelos: ModeloGeminiInfo[], env: Record<string, string | undefined>, nivel: NivelIA): string[] {
  const candidatos = (modelos || []).filter((m) => pontuarModeloGemini(m.id) < 999 && (m.metodos.length === 0 || m.metodos.includes("generateContent")));
  if (!candidatos.length) return modelosGemini(env, nivel);
  const primario = modelosGemini(env, nivel)[0] || "";
  return candidatos
    .map((m) => ({ id: m.id, nota: pontuarModeloGemini(m.id) + (m.metodos.length === 0 ? 5 : 0) - (m.id === primario ? 100 : 0) }))
    .sort((a, b) => a.nota - b.nota || a.id.localeCompare(b.id))
    .map((x) => x.id)
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 6);
}

export interface ComboGeminiVerificado { modelo: string; versao: string; quando: string }

export function registrarComboGeminiVerificado(modelo: string, versao: string): void {
  try { (globalThis as any).__eliteGeminiCombo = { modelo: String(modelo || "").slice(0, 60), versao: versao === "v1" ? "v1" : "v1beta", quando: new Date().toISOString() }; } catch {}
}
export function comboGeminiVerificado(): ComboGeminiVerificado | null {
  try { const c = (globalThis as any).__eliteGeminiCombo; if (c && c.modelo) return c; } catch {}
  return null;
}
export function invalidarComboGemini(): void {
  try { (globalThis as any).__eliteGeminiCombo = null; } catch {}
}
function comboGeminiValido(): ComboGeminiVerificado | null {
  const c = comboGeminiVerificado();
  if (!c) return null;
  const idade = Date.now() - Date.parse(c.quando || "");
  return idade >= 0 && idade < 10 * 60000 ? c : null;
}

/** Impressão curta da chave para separar caches, sem guardar a chave. */
function impressaoChaveGemini(chave: string): string {
  let h = 5381;
  const s = String(chave || "");
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return "k" + h;
}

/**
 * Lista os modelos que a chave instalada enxerga (v1beta, depois v1),
 * com cache curto. É a fonte da verdade sobre quais modelos existem
 * para esta chave: modelo fora da lista não entra na frente da fila.
 */
export async function listarModelosGemini(chave: string, fetchImpl?: FetchImplIA): Promise<{ versao: string; modelos: ModeloGeminiInfo[]; erro: ErroGeminiSanitizado | null }> {
  const f = fetchImpl || fetch;
  const imp = impressaoChaveGemini(chave);
  try {
    const cache = (globalThis as any).__eliteGeminiLista;
    if (cache && cache.imp === imp && Date.now() - cache.quandoMs < 10 * 60000) return { versao: cache.versao, modelos: cache.modelos, erro: null };
  } catch {}
  let ultimoErro: ErroGeminiSanitizado | null = null;
  for (const versao of ["v1beta", "v1"]) {
    try {
      const r = await f("https://generativelanguage.googleapis.com/" + versao + "/models?pageSize=100", { method: "GET", headers: { "x-goog-api-key": chave } });
      const j: any = await r.json().catch(() => ({}));
      if (r.ok) {
        const modelos = interpretarListaModelosGemini(j);
        try { (globalThis as any).__eliteGeminiLista = { imp, versao, modelos, quandoMs: Date.now() }; } catch {}
        return { versao, modelos, erro: null };
      }
      ultimoErro = sanitizarErroGemini(r.status, j, "", versao);
      registrarErroGemini(ultimoErro);
      if (r.status === 401 || r.status === 403) break;
    } catch {
      ultimoErro = sanitizarErroGemini(0, {}, "", versao);
    }
  }
  return { versao: "", modelos: [], erro: ultimoErro };
}

/** Pura, testável: campo do pedido que o erro do provedor rejeitou. */
export function campoRejeitadoGemini(erro: ErroGeminiSanitizado): "raciocinio" | "sistema" | "" {
  const m = String(erro?.mensagem || "");
  if (/thinking/i.test(m)) return "raciocinio";
  if (/systemInstruction|system instruction/i.test(m)) return "sistema";
  return "";
}

export interface TentativaGemini { modelo: string; versao: string; status: number; codigo: string; mensagem: string }
interface ResultadoTentativaGemini { ok: boolean; status: number; j: any; resposta: any; modelo: string; versao: string; erro: ErroGeminiSanitizado | null; tentativas: TentativaGemini[] }

/**
 * Chamada ao Gemini com verificação: tenta a combinação guardada,
 * depois os modelos que a lista da chave confirma, nas duas versões
 * da API, e guarda a primeira que responde 200. Erro 400 que nomeia
 * um campo (thinkingConfig, systemInstruction) repete sem o campo.
 * 429 pula para o próximo modelo (cota é por modelo); 401/403 para
 * na hora, porque nenhuma combinação resolve chave recusada.
 */
async function tentarGemini(chave: string, pedido: { nivel: NivelIA; stream?: boolean; montarCorpo: (modelo: string, ajustes: { semRaciocinio?: boolean; semInstrucaoSistema?: boolean }) => any; preferir?: { modelo: string; versao: string } | null }, fetchImpl?: FetchImplIA, comTempoFn?: (url: string, init: any, ms?: number) => Promise<any>): Promise<ResultadoTentativaGemini> {
  const f = fetchImpl || fetch;
  const chamar = comTempoFn || (async (url: string, init: any) => f(url, init));
  const tentativas: TentativaGemini[] = [];
  const combos: { modelo: string; versao: string }[] = [];
  const add = (modelo: string, versao: string) => { if (modelo && !combos.some((c) => c.modelo === modelo && c.versao === versao)) combos.push({ modelo, versao }); };
  if (pedido.preferir) add(pedido.preferir.modelo, pedido.preferir.versao);
  const valido = comboGeminiValido();
  if (valido) add(valido.modelo, valido.versao);
  let modelosOrdenados = modelosGemini(process.env, pedido.nivel);
  // A lista da chave (cache de 10 minutos) sempre ordena as reservas:
  // se a combinação guardada cair com 404, a próxima tentativa já é
  // um modelo que a lista confirma, sem esperar a chamada seguinte.
  const lista = await listarModelosGemini(chave, fetchImpl).catch(() => ({ versao: "", modelos: [] as ModeloGeminiInfo[], erro: null }));
  if (lista.modelos.length) modelosOrdenados = ordenarModelosGeminiVerificados(lista.modelos, process.env, pedido.nivel);
  for (const modelo of modelosOrdenados.slice(0, 4)) { add(modelo, "v1beta"); add(modelo, "v1"); }
  let ultimo: ResultadoTentativaGemini = { ok: false, status: 0, j: {}, resposta: null, modelo: "", versao: "", erro: null, tentativas };
  const modelosSemCota = new Set<string>();
  // Modelo em pausa de cota sai da fila desta chamada; se todos
  // estiverem em pausa, tenta mesmo assim (pausa é memória, não lei).
  const combosAtivos = combos.filter((c) => !modeloGeminiEmCooldown(c.modelo));
  const combosFinais = combosAtivos.length ? combosAtivos : combos;
  let feitas = 0;
  for (const combo of combosFinais) {
    if (feitas >= 8) break;
    if (modelosSemCota.has(combo.modelo)) continue;
    const ajustes: { semRaciocinio?: boolean; semInstrucaoSistema?: boolean } = {};
    let retentou503 = false;
    for (let rodada = 0; rodada < 4; rodada++) {
      feitas++;
      const url = urlGemini(combo.versao, combo.modelo, pedido.stream ? "streamGenerateContent" : "generateContent") + (pedido.stream ? "?alt=sse" : "");
      let r: any;
      try {
        r = await chamar(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave }, body: JSON.stringify(pedido.montarCorpo(combo.modelo, ajustes)) });
      } catch {
        const erro = sanitizarErroGemini(0, {}, combo.modelo, combo.versao);
        registrarErroGemini(erro);
        registrarStatusModeloGemini(combo.modelo, 0, "gemini_rede");
        tentativas.push({ modelo: combo.modelo, versao: combo.versao, status: 0, codigo: "", mensagem: "" });
        ultimo = { ok: false, status: 0, j: {}, resposta: null, modelo: combo.modelo, versao: combo.versao, erro, tentativas };
        break;
      }
      const status = Number(r.status) || 0;
      if (r.ok && (!pedido.stream || r.body)) {
        registrarComboGeminiVerificado(combo.modelo, combo.versao);
        registrarStatusModeloGemini(combo.modelo, 200, "");
        registrarMotivoLLM("", 200);
        const j = pedido.stream ? {} : await r.json().catch(() => ({}));
        return { ok: true, status, j, resposta: r, modelo: combo.modelo, versao: combo.versao, erro: null, tentativas };
      }
      const j: any = r.json ? await r.json().catch(() => ({})) : {};
      const erro = sanitizarErroGemini(status, j, combo.modelo, combo.versao);
      registrarErroGemini(erro);
      registrarStatusModeloGemini(combo.modelo, status, classificarMotivoErroLLM(status, "gemini"));
      tentativas.push({ modelo: combo.modelo, versao: combo.versao, status, codigo: erro.codigo, mensagem: erro.mensagem });
      ultimo = { ok: false, status, j, resposta: r, modelo: combo.modelo, versao: combo.versao, erro, tentativas };
      const campo = status === 400 ? campoRejeitadoGemini(erro) : "";
      if (campo === "raciocinio" && !ajustes.semRaciocinio) { ajustes.semRaciocinio = true; continue; }
      if (campo === "sistema" && !ajustes.semInstrucaoSistema) { ajustes.semInstrucaoSistema = true; continue; }
      if (status === 404 && valido && valido.modelo === combo.modelo) invalidarComboGemini();
      if (status === 429) { modelosSemCota.add(combo.modelo); registrarCooldownGemini(combo.modelo); }
      // 503 é demanda alta passageira: uma nova tentativa no mesmo
      // modelo após pausa curta antes de descer a fila.
      if (status === 503 && !retentou503) { retentou503 = true; await new Promise((r2) => setTimeout(r2, 500)); continue; }
      break;
    }
    if (ultimo.status === 401 || ultimo.status === 403) break;
  }
  if (ultimo.status) registrarMotivoLLM(classificarMotivoErroLLM(ultimo.status, "gemini"), ultimo.status);
  return ultimo;
}

export interface DiagnosticoGemini { ligado: boolean; quando: string; versaoLista: string; modelosDisponiveis: string[]; tentativas: TentativaGemini[]; verificado: { modelo: string; versao: string } | null; erroLista: ErroGeminiSanitizado | null }

export function diagnosticoGeminiCache(): DiagnosticoGemini | null {
  try { return (globalThis as any).__eliteGeminiDiagnostico || null; } catch { return null; }
}

/**
 * Autodiagnóstico do cérebro: lista os modelos da chave e prova uma
 * geração mínima na combinação que funciona. Resultado em cache de
 * 60 segundos para o health nunca virar torneira de pedidos. Só
 * nomes de modelo e erros saneados saem daqui, nunca a chave.
 */
export async function autodiagnosticoGemini(env: Record<string, string | undefined>, fetchImpl?: FetchImplIA, opcoes?: { forcar?: boolean; chave?: string }): Promise<DiagnosticoGemini> {
  const chave = String(opcoes?.chave || chaveCentralizada(env, "gemini") || "").trim();
  const vazio: DiagnosticoGemini = { ligado: !!chave, quando: new Date().toISOString(), versaoLista: "", modelosDisponiveis: [], tentativas: [], verificado: null, erroLista: null };
  if (!chave) return vazio;
  const cache = diagnosticoGeminiCache();
  if (cache && !opcoes?.forcar && Date.now() - Date.parse(cache.quando || "") < 60000) return cache;
  const lista = await listarModelosGemini(chave, fetchImpl);
  const modelosDisponiveis = lista.modelos.filter((m) => m.metodos.length === 0 || m.metodos.includes("generateContent")).map((m) => m.id).slice(0, 40);
  const r = await tentarGemini(chave, { nivel: "barata", montarCorpo: (modelo, ajustes) => montarCorpoGemini("", "Responda apenas: ok", 100, modelo, ajustes) }, fetchImpl);
  const textoProva = r.ok ? extrairTextoGemini(r.j).trim() : "";
  if (r.ok && !textoProva) invalidarComboGemini();
  const diag: DiagnosticoGemini = { ligado: true, quando: new Date().toISOString(), versaoLista: lista.versao, modelosDisponiveis, tentativas: r.tentativas, verificado: r.ok && textoProva ? { modelo: r.modelo, versao: r.versao } : null, erroLista: lista.erro };
  try { (globalThis as any).__eliteGeminiDiagnostico = diag; } catch {}
  return diag;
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

/**
 * Pura, testável: monta o corpo da chamada ao Gemini (generateContent).
 * Ajustes nascem do erro do provedor: campo rejeitado sai do pedido
 * (semRaciocinio tira o thinkingConfig; semInstrucaoSistema funde a
 * instrução no texto do usuário, para versões que não a aceitam).
 */
export function montarCorpoGemini(sistema: string, usuario: string, maxTokens: number, modelo?: string, opcoes?: { semRaciocinio?: boolean; semInstrucaoSistema?: boolean }): {
  systemInstruction?: { parts: { text: string }[] };
  contents: { role: string; parts: { text: string }[] }[];
  generationConfig: { maxOutputTokens: number; temperature: number; thinkingConfig?: { thinkingBudget: number } };
} {
  const m = String(modelo || "").trim();
  // Modelos 2.5 gastam o teto de saída com raciocínio interno: sem
  // desligar, respostas curtas voltam vazias. Modelos 3.x usam outro
  // campo, então neles nenhum campo de raciocínio é enviado.
  const raciocinio = !opcoes?.semRaciocinio && /^gemini-2\.5/.test(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
  const sis = String(sistema || "").trim();
  const usr = String(usuario).trim();
  const config = { maxOutputTokens: Math.max(100, Math.min(4096, maxTokens | 0 || 800)), temperature: 0.7, ...raciocinio };
  if (opcoes?.semInstrucaoSistema && sis) {
    return { contents: [{ role: "user", parts: [{ text: sis + "\n\n" + usr }] }], generationConfig: config };
  }
  return {
    ...(sis ? { systemInstruction: { parts: [{ text: sis }] } } : {}),
    contents: [{ role: "user", parts: [{ text: usr }] }],
    generationConfig: config,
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

/** Pura, testável: tira o texto da resposta do Gemini.
 * Sem trim: no fluxo, cada pedaço chega como delta e aparar as
 * pontas colava as palavras ("quedade", "antesdo"). Quem monta o
 * texto final apara uma vez só, no fim. */
export function extrairTextoGemini(j: any): string {
  const partes = j?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(partes)) return "";
  return partes.map((p: any) => String(p?.text || "")).join("");
}


/**
 * Pura, testável: rede de segurança para espaço colado entre
 * pedaços do provedor ("quedade", "antesdo", "resultadoduradouro",
 * "de35"). Conservadora: palavra conhecida nunca é partida; só
 * separa quando o lado esquerdo é palavra de função ou substantivo
 * comum e o direito começa palavra conhecida (ou é resto longo
 * após substantivo comum).
 */
const FUNC_COLADAS = new Set(["de","do","da","dos","das","em","no","na","nos","nas","para","com","sem","uma","um","que","e","ou","ao","a","o","por","pelo","pela","se","mas","como","mais","antes","depois","entre","sobre","até","após","semana"]);
const CONTEUDO_COLADAS = new Set(["contato","resultado","plano","mensagem","tratamento","retenção","etapas","mordida","fechamento","agendamento","implante","paciente","clínica","venda","preço","valor","visita","proposta","página","anúncio","equipe","empresa","mercado","serviço","trabalho","duradouro","firme","sorrir","comer","hora","vez","dia","mês","ano","tempo","forma","parte","coisa","gente","pessoa","cliente","casa","caso","porta","início","começo"]);
const CONHECIDAS_COLADAS = new Set([...FUNC_COLADAS, ...CONTEUDO_COLADAS, "queda","porque","porquê","comum","parada","parado","comigo","consigo","nada","cada","todo","toda","dois","duas","três","novo","nova","bem","mal","menos","já","não","sim","só","aqui","ali","dentro","fora","cima","baixo","frente","lado","meio","fim","quando","onde","quem","qual","tudo","algo","outro","outra","mesmo","mesma","esse","essa","isso","este","esta","isto","aquele","aquela","aquilo","pode","poder","deve","dever","quer","querer","fazer","dizer","chegar","olhar","falar","ficar","passar","deixar","levar","trazer","saber","achar","pensar","sentir","ouvir","comer","beber","viver","morar","trabalhar","comprar","vender","pagar","receber","entrar","sair","voltar","começar","terminar","continuar","ajudar","mostrar","contar","perguntar","responder","durante","sempre","agora","hoje","ontem","amanhã","muito","pouco","quase","também","ainda","desde","contra","portanto","porém","depois","antes","semana","semanas","meses","anos","dias","horas","vezes","coisas","pessoas","clientes","pacientes","tratamentos","resultados","planos","mensagens","contatos","vendas","preços","visitas","propostas","páginas","equipes","empresas","mercados","serviços","trabalhos","formas","partes","tempos","casas","casos","portas","implantes","clínicas","valores","etapa","mordidas","fechamentos","agendamentos","anúncios","retenções","duradouros","duradoura","firme","firmes"]);
const SUBST_ESQ_COLADAS = new Set(["resultado","plano","queda","antes","mensagem","tratamento","implante","paciente","clínica","fechamento","agendamento","contato","retenção","mordida","venda","preço","valor","visita","proposta","página","anúncio","equipe","empresa","mercado","serviço","trabalho","forma","parte","tempo","coisa","gente","pessoa","cliente","casa","caso","porta","semana","hora","vez","dia","mês","ano","início","começo"]);
/**
 * Palavra válida nunca é partida (4600): a reprova da 4500 mostrou
 * "valoriza" virando "valor iza" porque "valor" é substantivo comum
 * e o resto tinha 3 letras. Agora o lado direito também precisa ser
 * palavra conhecida (função ou conteúdo), e formas verbais válidas
 * (-iza/-izar, advérbios em -mente) nunca são separadas.
 */
const VALIDAS_COLADAS = new Set(["valoriza","valorizar","valorizando","valorizada","valorizado","valorizou","organiza","organizar","organizando","realiza","realizar","realizando","utiliza","utilizar","utilizando","finaliza","finalizar","atualiza","atualizar","prioriza","priorizar","minimiza","maximiza","caracteriza","especializa","centraliza","normaliza","padroniza","digitaliza","automatiza","organização","organizações","realização","utilização","atualização","valorização","casamento","temporal","horário","horários","portal","formal","normal","finalmente","realmente","naturalmente","geralmente","principalmente","especialmente","totalmente","somente","novamente","certamente","provavelmente","diretamente","rapidamente","facilmente","dificilmente","exatamente","claramente","simplesmente","anteriormente","posteriormente","atualmente","recentemente","frequentemente","constante","importante","interessante","durante","seguinte","presente","ausente","recente","frequente","eficiente","suficiente","permanente","transparente","ambiente","paciente","cliente","urgente","evidente","competente","independente","correspondente","agente","agentes","triagem","aprovação","aprovações","responsável","responsáveis","governança","jornada","jornadas","avaliação","avaliações","tomografia","funil","funis","sorriso","sorrisos","mastigar","mastigação","dentadura","dentaduras","acompanhamento","atendimento","atendimentos","fechamentos","agendamentos","orçamento","orçamentos","procedimento","procedimentos","tratamentos","implantes","diagnóstico","diagnósticos","estratégia","estratégias","campanha","campanhas","conversão","conversões","qualificação","qualificações","automação","automações","integração","integrações","operação","operações","resultado","resultados","decisão","decisões","reunião","reuniões","prospecção","prospecções","conteúdo","conteúdos","legenda","legendas","hashtag","hashtags","público","públicos","objeção","objeções","recuperação","recuperações","indicação","indicações","recomendação","recomendações","experiência","experiências","confiança","segurança","qualidade","prioridade","prioridades","oportunidade","oportunidades","adia","adiar","adiando","adiou","adiam","agenda","agende","agendar","agendando","agendou","garante","garantir","garantindo","garantiu","avalia","avaliar","avaliando","acompanha","acompanhar","acompanhando","atrasa","atrasar","aumenta","aumentar","ajuda","ajudar","aprova","aprovar","aceita","aceitar","explica","explicar","mostra","mostrar","resolve","resolver","decide","decidir","começa","começar","retoma","retomar","recupera","recuperar","destrava","destravar","enxerto","enxertos","protocolo","protocolos","odontologia","odontológico","odontológica"]);
/**
 * Pura, testável: junta palavra partida por espaço indevido
 * ("o a gente responsável" -> "o agente responsável", "valor iza"
 * -> "valoriza"). Conservadora: só junta quando a forma junta é
 * palavra conhecida E um dos lados não é palavra solta conhecida
 * (fragmento), ou no contexto inequívoco de "agente" ("o a gente"
 * + responsável/da/do/de/que). Frase válida com os dois lados
 * soltos ("a gente faz") nunca é tocada.
 */
export function juntarPalavrasPartidas(texto: string): string {
  let t = String(texto || "");
  t = t.replace(/\b(o|do|no|ao|pelo|um)\s+a\s+gente\s+(responsável|responsavel|encarregado|designado|da|do|de|que)\b/gi, (_m, art: string, seg: string) => art + " agente " + seg);
  // Verbo partido depois de sujeito (5000): "Muita gente a dia o
  // tratamento" é "adia", não "a dia". "a" e "dia" são palavras
  // soltas, então a regra geral nunca juntava. Sujeito + "a" +
  // fragmento de verbo protegido + objeto = verbo inteiro. "dia a
  // dia" não tem sujeito antes e fica intacto.
  const FRAG_VERBO_A: Record<string, string> = { dia: "adia", genda: "agenda", gende: "agende", valia: "avalia", companha: "acompanha", trasa: "atrasa", umenta: "aumenta", juda: "ajuda", prova: "aprova", ceita: "aceita" };
  t = t.replace(/\b(gente|pessoa|pessoas|paciente|pacientes|cliente|clientes|ele|ela|quem|você|voce|maioria|público|publico)\s+a\s+(dia|genda|gende|valia|companha|trasa|umenta|juda|prova|ceita)\s+(o|a|um|uma|seu|sua|esse|essa|este|esta|isso|por|para|com|sem)\b/gi, (_m, suj: string, frag: string, seg: string) => suj + " " + FRAG_VERBO_A[String(frag).toLowerCase()] + " " + seg);
  const solta = (w: string) => FUNC_COLADAS.has(w) || CONTEUDO_COLADAS.has(w) || CONHECIDAS_COLADAS.has(w) || VALIDAS_COLADAS.has(w);
  const tokens: { w: string; start: number; end: number }[] = [];
  const re = /[A-Za-zÀ-ÿ]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) tokens.push({ w: m[0], start: m.index, end: m.index + m[0].length });
  let saida = "";
  let cursor = 0;
  for (let i = 0; i < tokens.length; i++) {
    const atual = tokens[i];
    const prox = tokens[i + 1];
    saida += t.slice(cursor, atual.end);
    cursor = atual.end;
    if (!prox) break;
    const entre = t.slice(atual.end, prox.start);
    if (!/^\s+$/.test(entre)) continue;
    const a = atual.w.toLowerCase();
    const b = prox.w.toLowerCase();
    const junta = a + b;
    const juntaConhecida = VALIDAS_COLADAS.has(junta) || CONHECIDAS_COLADAS.has(junta) || CONTEUDO_COLADAS.has(junta);
    // Sujeito + "a" + fragmento de verbo protegido junta mesmo com
    // os dois lados soltos ("gente a dia" -> "gente adia"); sem
    // sujeito antes ("dia a dia"), nada muda.
    const prev = tokens[i - 1];
    const SUJEITOS_VERBO_A = new Set(["gente","pessoa","pessoas","paciente","pacientes","cliente","clientes","ele","ela","quem","você","voce","maioria","público","publico"]);
    const contextoVerboA = a === "a" && VALIDAS_COLADAS.has(junta) && !!prev && SUJEITOS_VERBO_A.has(prev.w.toLowerCase());
    if (juntaConhecida && (!(solta(a) && solta(b)) || contextoVerboA)) {
      saida += prox.w.charAt(0).toLowerCase() + prox.w.slice(1);
      cursor = prox.end;
      i++;
    }
  }
  saida += t.slice(cursor);
  return saida;
}
export function repararEspacosColados(texto: string): string {
  let t = String(texto || "");
  t = t.replace(/(^|\s)(de|em|a|o|para|com|entre|até)(\d)/gi, "$1$2 $3");
  t = t.replace(/[A-Za-zÀ-ÿ]+/g, (token) => {
    const baixo = token.toLowerCase();
    if (baixo.length < 4 || CONHECIDAS_COLADAS.has(baixo) || VALIDAS_COLADAS.has(baixo)) return token;
    // Forma verbal válida em -iza/-izar e advérbio em -mente: a
    // palavra é inteira por construção, nunca separar.
    if (/(iza|izar|izou|izando|izada|izado|izam|izes|ize)$/.test(baixo) && baixo.length >= 6) return token;
    if (/mente$/.test(baixo) && baixo.length >= 8) return token;
    // Particípio válido nunca é partido (4800): "parados" não vira
    // "para dos", "ligado" não vira "liga do".
    if (/(ado|ada|ados|adas|ido|ida|idos|idas)$/.test(baixo) && baixo.length >= 6) return token;
    for (let i = baixo.length - 1; i >= 1; i--) {
      const esq = baixo.slice(0, i);
      const dir = baixo.slice(i);
      const dirConhecida = FUNC_COLADAS.has(dir) || CONTEUDO_COLADAS.has(dir) || CONHECIDAS_COLADAS.has(dir);
      const regraA = FUNC_COLADAS.has(esq) && dirConhecida;
      const regraB = SUBST_ESQ_COLADAS.has(esq) && dirConhecida;
      if (regraA || regraB) {
        const esqOriginal = token.slice(0, i);
        const dirOriginal = token.slice(i);
        return esqOriginal + " " + dirOriginal.charAt(0).toLowerCase() + dirOriginal.slice(1);
      }
    }
    return token;
  });
  // Última passada (4800): palavra partida por espaço indevido volta
  // a ser inteira ("o a gente responsável" -> "o agente
  // responsável"); frase válida ("a gente faz") fica intacta.
  return juntarPalavrasPartidas(t);
}

/**
 * Pura, testável: junta a continuação de uma geração cortada no teto
 * sem inventar espaço dentro de palavra ("valor" + "iza..." vira
 * "valoriza...", nunca "valor iza..."). Espaço só entra quando a
 * fronteira é de palavra: continuação com espaço/pontuação inicial,
 * texto anterior fechado com pontuação, ou junção que não forma
 * palavra válida conhecida.
 */
export function juntarContinuacao(texto: string, cont: string): string {
  const a = String(texto || "");
  const b = String(cont || "");
  if (!a) return b.trim();
  if (!b) return a.trim();
  if (/^\s/.test(b) || /^[.,;:!?…)\]}"'”’]/.test(b)) return (a.replace(/\s+$/, "") + b).trim();
  if (/\s$/.test(a) || /[.!?…:;,)\]}"'”’]$/.test(a)) return (a.replace(/\s+$/, "") + " " + b.trim()).trim();
  const ultimaA = (a.match(/[A-Za-zÀ-ÿ]+$/) || [""])[0].toLowerCase();
  const primeiraB = (b.match(/^[A-Za-zÀ-ÿ]+/) || [""])[0].toLowerCase();
  const junta = ultimaA + primeiraB;
  // Espaço só entra na fronteira quando os DOIS lados são palavras
  // soltas conhecidas e a forma junta não é palavra (4800):
  // "jornada" + "do" ganha espaço; "a" + "gente" (agente) e
  // "valor" + "iza" (valoriza) juntam sem espaço, e fragmento que
  // não é palavra solta nunca ganha espaço inventado.
  const dobrar = (w: string) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const conjuntosDob = [FUNC_COLADAS, CONTEUDO_COLADAS, CONHECIDAS_COLADAS, VALIDAS_COLADAS].map((s) => new Set([...s].map(dobrar)));
  const solta = (w: string) => conjuntosDob.some((s) => s.has(dobrar(w))) || (/(ando|endo|indo)$/.test(w) && w.length >= 6) || (/(ado|ada|ados|adas|ido|ida|idos|idas)$/.test(w) && w.length >= 6) || (/mente$/.test(w) && w.length >= 8);
  const juntaConhecida = VALIDAS_COLADAS.has(junta) || CONHECIDAS_COLADAS.has(junta) || CONTEUDO_COLADAS.has(junta) || conjuntosDob.some((s) => s.has(dobrar(junta))) || /(iza|izar|izou|izando|izada|izado|izam)$/.test(junta) || /mente$/.test(junta);
  // Fronteira de palavra de verdade: a continuação começa com
  // palavra solta (conhecida ou forma verbal inteira) e a forma
  // junta não é palavra: aí o espaço entra ("cenario chamando",
  // "jornada do"). Fragmento ("iza", "te", "mento") junta sem
  // espaço, e forma junta conhecida ("agente", "valoriza") também.
  const formaPalavra = !!ultimaA && !!primeiraB && (juntaConhecida || !solta(primeiraB));
  return formaPalavra ? (a + b).trim() : (a + " " + b).trim();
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
  "gemini-flash-latest": { entrada: 0.5, saida: 3 },
  "gemini-3.1-flash-lite": { entrada: 0.25, saida: 1.5 },
  "gemini-2.5-pro": { entrada: 1.25, saida: 10 },
  "claude-3-5-haiku-latest": { entrada: 0.8, saida: 4 },
  "claude-sonnet-4-5": { entrada: 3, saida: 15 },
  // Groq: tabela pública do nível pago como referência conservadora;
  // no nível gratuito o custo real é zero dentro da cota do provedor.
  "llama-3.1-8b-instant": { entrada: 0.05, saida: 0.08 },
  "llama-3.3-70b-versatile": { entrada: 0.59, saida: 0.79 },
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
      // A tentativa verificada decide versão e modelo a partir da
      // lista da própria chave, guarda a combinação que responde
      // 200 e registra o erro saneado de cada falha: um 404 nunca
      // mais fica sem causa visível no diagnóstico.
      const rt = await tentarGemini(chave, { nivel: pedido.nivel, montarCorpo: (modeloTentativa, ajustes) => montarCorpoGemini(pedido.sistema, pedido.usuario, pedido.maxTokens, modeloTentativa, ajustes) }, fetchImpl, comTempo);
      if (rt.ok) {
        let textoT = extrairTextoGemini(rt.j).trim();
        const usoT = extrairUsoIA("gemini", rt.j);
        if (textoT && parouPorTetoSaida("gemini", rt.j)) {
          // Cortou no teto de saída: continua de onde parou, uma vez,
          // na mesma combinação verificada.
          try {
            const textoParcial = textoT;
            const rc = await tentarGemini(chave, {
              nivel: pedido.nivel,
              preferir: { modelo: rt.modelo, versao: rt.versao },
              montarCorpo: (modeloCont, ajustes) => {
                const corpoCont = montarCorpoGemini(pedido.sistema, pedido.usuario, pedido.maxTokens, modeloCont, ajustes);
                corpoCont.contents = [
                  { role: "user", parts: [{ text: pedido.usuario }] },
                  { role: "model", parts: [{ text: textoParcial }] },
                  { role: "user", parts: [{ text: "Continue exatamente de onde o texto parou, sem repetir nada do que já foi escrito e sem comentar a continuação." }] },
                ];
                return corpoCont;
              },
            }, fetchImpl, comTempo);
            const cont = rc.ok ? extrairTextoGemini(rc.j) : "";
            if (cont) { textoT = juntarContinuacao(textoT, cont); const usoC = extrairUsoIA("gemini", rc.j); usoT.tokensEntrada += usoC.tokensEntrada; usoT.tokensSaida += usoC.tokensSaida; }
          } catch {}
          textoT = apararFraseCompleta(textoT);
        }
        if (textoT) {
          return { ...base, modelo: rt.modelo, ms: Date.now() - inicio, texto: repararEspacosColados(textoT).trim(), tokensEntrada: usoT.tokensEntrada, tokensSaida: usoT.tokensSaida, custoUSD: estimarCustoIA(rt.modelo, usoT.tokensEntrada, usoT.tokensSaida) };
        }
        registrarStatusModeloGemini(rt.modelo, rt.status, "gemini_vazio");
        return { ...base, modelo: rt.modelo, ms: Date.now() - inicio, erro: "o provedor de IA devolveu uma resposta vazia" };
      }
      const motivoT = classificarMotivoErroLLM(rt.status, info.id);
      registrarMotivoLLM(motivoT, rt.status);
      return { ...base, modelo: rt.modelo || modelo, ms: Date.now() - inicio, motivo: motivoT, erro: (rt.erro && rt.erro.mensagem) || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar." };
    } else if (info.id === "claude") {
      r = await comTempo(CLAUDE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(montarCorpoClaude(pedido.sistema, pedido.usuario, modelo, pedido.maxTokens)),
      });
    } else {
      // Groq fala o mesmo formato da OpenAI (chat/completions).
      r = await comTempo(info.id === "groq" ? GROQ_URL : OPENAI_URL, {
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
    texto = repararEspacosColados(texto);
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
      let j: any = null;
      if (info.id === "gemini") {
        // O agente usa a mesma tentativa verificada do caminho
        // simples: lista da chave, duas versões da API e erro
        // saneado, para um 404 nunca derrubar o agente sem causa.
        const rt = await tentarGemini(chave, {
          nivel: pedido.nivel,
          montarCorpo: (mt, ajustes) => ({
            ...(ajustes.semInstrucaoSistema ? {} : { systemInstruction: { parts: [{ text: sistema }] } }),
            contents: ajustes.semInstrucaoSistema ? [{ role: "user", parts: [{ text: sistema }] }, ...conteudosGemini] : conteudosGemini,
            tools: ferramentasGemini(),
            generationConfig: { maxOutputTokens: Math.max(100, Math.min(4096, pedido.maxTokens | 0 || 800)), temperature: 0.7, ...(!ajustes.semRaciocinio && /^gemini-2\.5/.test(mt) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
          }),
        }, fetchImpl);
        if (!rt.ok) return { ...base, ms: Date.now() - inicio, motivo: classificarMotivoErroLLM(rt.status, "gemini"), erro: (rt.erro && rt.erro.mensagem) || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar." };
        modeloGeminiAtivo = rt.modelo;
        base.modelo = rt.modelo;
        r = rt.resposta;
        j = rt.j;
      } else if (info.id === "claude") {
        r = await f(CLAUDE_URL, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: modelo, max_tokens: Math.max(100, Math.min(4096, pedido.maxTokens | 0 || 800)), system: sistema, messages: mensagensClaude, tools: ferramentasClaude() }) });
      } else {
        r = await f(info.id === "groq" ? GROQ_URL : OPENAI_URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave }, body: JSON.stringify({ model: modelo, messages: mensagensOpenAI, tools: ferramentasOpenAI(), max_tokens: Math.max(100, Math.min(4096, pedido.maxTokens | 0 || 800)), temperature: 0.7 }) });
      }
      if (j === null) j = await r.json().catch(() => ({}));
      if (!r.ok) return { ...base, ms: Date.now() - inicio, erro: String(j?.error?.message || j?.error || "o provedor de IA não respondeu agora: o modelo guiado segue pronto para revisar.").slice(0, 200) };
      const uso = extrairUsoIA(info.id, j);
      base.tokensEntrada += uso.tokensEntrada;
      base.tokensSaida += uso.tokensSaida;
      const chamadas = extrairChamadasFerramenta(info.id, j);
      if (!chamadas.length) {
        base.texto = repararEspacosColados(info.id === "gemini" ? extrairTextoGemini(j) : info.id === "claude" ? extrairTextoClaude(j) : extrairTextoLLM(j)).trim();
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
      if (info.id === "openai" || info.id === "groq") {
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
      // Fluxo usa a mesma tentativa verificada: combinação guardada,
      // modelos da lista da chave e as duas versões da API antes de
      // qualquer reserva guiada.
      const rt = await tentarGemini(chave, { nivel, stream: true, montarCorpo: (mt, ajustes) => montarCorpoGemini(pedido.sistema, pedido.usuario, maxTokens, mt, ajustes) }, fetchImpl);
      modeloStream = rt.modelo || modelo;
      r = rt.resposta || { ok: false, status: rt.status || 0, body: null, json: async () => ({}) };
    } else if (info.id === "claude") {
      r = await f(CLAUDE_URL, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ ...montarCorpoClaude(pedido.sistema, pedido.usuario, modelo, maxTokens), stream: true }) });
    } else {
      r = await f(info.id === "groq" ? GROQ_URL : OPENAI_URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave }, body: JSON.stringify({ ...montarCorpoLLM(pedido.sistema, pedido.usuario, modelo, maxTokens), stream: true, stream_options: { include_usage: true } }) });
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
    texto = repararEspacosColados(texto).trim();
    if (!texto) return { ...vazio, provedor: info.id, modelo, ms: Date.now() - inicio, erro: "o provedor de IA devolveu uma resposta vazia" };
    if (!uso.tokensEntrada && !uso.tokensSaida) uso = { tokensEntrada: estimarTokensTexto(pedido.sistema + " " + pedido.usuario), tokensSaida: estimarTokensTexto(texto) };
    return { texto, erro: "", provedor: info.id, modelo: modeloStream, nivel, tokensEntrada: uso.tokensEntrada, tokensSaida: uso.tokensSaida, custoUSD: estimarCustoIA(modeloStream, uso.tokensEntrada, uso.tokensSaida), ms: Date.now() - inicio };
  } catch {
    return { ...vazio, provedor: info.id, modelo, ms: Date.now() - inicio, erro: "não foi possível falar com o provedor de IA agora. Tente de novo." };
  }
}
