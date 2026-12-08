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

// lib/server/llm.ts
var MODELO_PADRAO = "gpt-4o-mini";
function catalogoProvedores(env) {
  const t = (v, padrao) => String(v || "").trim() || padrao;
  return [
    { id: "openai", nome: "OpenAI", modeloBarato: t(env.OPENAI_MODEL_BARATO, "gpt-4o-mini"), modeloPadrao: t(env.OPENAI_MODEL, MODELO_PADRAO), modeloForte: t(env.OPENAI_MODEL_FORTE, "gpt-4o") },
    { id: "gemini", nome: "Gemini", modeloBarato: t(env.GEMINI_MODEL_BARATO, "gemini-3.5-flash"), modeloPadrao: t(env.GEMINI_MODEL, "gemini-3.5-flash"), modeloForte: t(env.GEMINI_MODEL_FORTE, "gemini-3.5-flash") },
    { id: "claude", nome: "Claude", modeloBarato: t(env.ANTHROPIC_MODEL_BARATO, "claude-3-5-haiku-latest"), modeloPadrao: t(env.ANTHROPIC_MODEL, "claude-3-5-haiku-latest"), modeloForte: t(env.ANTHROPIC_MODEL_FORTE, "claude-sonnet-4-5") },
    { id: "groq", nome: "Groq", modeloBarato: t(env.GROQ_MODEL_BARATO, "llama-3.1-8b-instant"), modeloPadrao: t(env.GROQ_MODEL, "llama-3.3-70b-versatile"), modeloForte: t(env.GROQ_MODEL_FORTE, "llama-3.3-70b-versatile") }
  ];
}
function chaveCentralizada(env, provedor) {
  if (provedor === "openai") return String(env.OPENAI_API_KEY || "").trim();
  if (provedor === "gemini") return String(env.GEMINI_API_KEY || "").trim();
  if (provedor === "groq") return String(env.GROQ_API_KEY || "").trim();
  return String(env.ANTHROPIC_API_KEY || "").trim();
}
function modeloDoNivel(info, nivel) {
  if (nivel === "barata") return info.modeloBarato;
  if (nivel === "forte") return info.modeloForte;
  return info.modeloPadrao;
}
function classificarMotivoErroLLM(status, provedor) {
  const p = String(provedor || "provedor").toLowerCase() || "provedor";
  if (status === 429) return p + "_limite";
  if (status === 401 || status === 403) return p + "_acesso";
  if (status === 400 || status === 404 || status === 422) return p + "_pedido";
  if (status >= 500) return p + "_servidor";
  if (status === 0) return p + "_rede";
  return p + "_erro";
}
function registrarMotivoLLM(motivo, status) {
  try {
    const m = String(motivo || "").slice(0, 60);
    const st = Math.max(0, Number(status) || 0);
    const quando = (/* @__PURE__ */ new Date()).toISOString();
    globalThis.__eliteLlmUltimoMotivo = { motivo: m, status: st, quando };
    const provedor = m.split("_")[0];
    if (["gemini", "openai", "claude"].includes(provedor)) {
      const mapa = globalThis.__eliteLlmPorProvedor || {};
      mapa[provedor] = { motivo: m, status: st, quando };
      globalThis.__eliteLlmPorProvedor = mapa;
    }
  } catch {
  }
}
function statusPorProvedorLLM() {
  try {
    return globalThis.__eliteLlmPorProvedor || {};
  } catch {
    return {};
  }
}
function ultimoMotivoLLM() {
  try {
    const m = globalThis.__eliteLlmUltimoMotivo;
    if (m && (m.motivo || m.status)) return { motivo: String(m.motivo || ""), status: Math.max(0, Number(m.status) || 0), quando: String(m.quando || "") };
  } catch {
  }
  return { motivo: "", status: 0, quando: "" };
}
function modelosGemini(env, nivel) {
  const ordem = ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"];
  const info = catalogoProvedores(env).find((p) => p.id === "gemini");
  const primario = info ? modeloDoNivel(info, nivel) : "";
  const forcado = !!(env.GEMINI_MODEL || env.GEMINI_MODEL_BARATO || env.GEMINI_MODEL_FORTE);
  const cadeia = forcado && primario ? [primario, ...ordem] : ordem;
  return [...new Set(cadeia.map((m) => String(m || "").trim()).filter(Boolean).filter((m) => !/^gemini-2\.5/.test(m)))];
}
var COOLDOWN_COTA_MS = 30 * 6e4;
function registrarCooldownGemini(modelo) {
  try {
    const mapa = globalThis.__eliteGeminiCooldown || {};
    mapa[String(modelo || "").slice(0, 60)] = Date.now() + COOLDOWN_COTA_MS;
    globalThis.__eliteGeminiCooldown = mapa;
  } catch {
  }
}
function modeloGeminiEmCooldown(modelo) {
  try {
    const mapa = globalThis.__eliteGeminiCooldown || {};
    return Number(mapa[String(modelo || "")] || 0) > Date.now();
  } catch {
    return false;
  }
}
function cooldownModelosGemini() {
  try {
    const mapa = globalThis.__eliteGeminiCooldown || {};
    const saida = {};
    for (const [m, ate] of Object.entries(mapa)) if (Number(ate) > Date.now()) saida[m] = new Date(Number(ate)).toISOString();
    return saida;
  } catch {
    return {};
  }
}
function registrarStatusModeloGemini(modelo, status, motivo) {
  try {
    const mapa = globalThis.__eliteGeminiPorModelo || {};
    mapa[String(modelo || "").slice(0, 60)] = { status: Math.max(0, Number(status) || 0), motivo: String(motivo || "").slice(0, 60), quando: (/* @__PURE__ */ new Date()).toISOString() };
    globalThis.__eliteGeminiPorModelo = mapa;
  } catch {
  }
}
function statusModelosGemini() {
  try {
    const base = { ...globalThis.__eliteGeminiPorModelo || {} };
    for (const [m, ate] of Object.entries(cooldownModelosGemini())) base[m] = { ...base[m] || { status: 429, motivo: "gemini_limite", quando: "" }, cooldownAte: ate };
    return base;
  } catch {
    return {};
  }
}
function sanitizarMensagemErroGemini(bruta) {
  return String(bruta || "").replace(/AIza[0-9A-Za-z_-]+/g, "[chave]").replace(/AQ\.[0-9A-Za-z_-]+/g, "[chave]").replace(/key=[^&\s"']+/gi, "key=[chave]").replace(/x-goog-api-key[^,\s"']*/gi, "x-goog-api-key [chave]").replace(/\s+/g, " ").trim().slice(0, 220);
}
function sanitizarErroGemini(status, j, modelo, versao) {
  const codigoBruto = String(j?.error?.status || "").toUpperCase();
  const codigo = /^[A-Z_ ]{1,40}$/.test(codigoBruto) ? codigoBruto.trim() : "";
  return { modelo: String(modelo || "").slice(0, 60), versao: String(versao || "").slice(0, 10), status: Math.max(0, Number(status) || 0), codigo, mensagem: sanitizarMensagemErroGemini(j?.error?.message || j?.error || ""), quando: (/* @__PURE__ */ new Date()).toISOString() };
}
function registrarErroGemini(erro) {
  try {
    globalThis.__eliteGeminiUltimoErro = erro;
  } catch {
  }
}
function ultimoErroGemini() {
  try {
    const e = globalThis.__eliteGeminiUltimoErro;
    if (e) return e;
  } catch {
  }
  return { modelo: "", versao: "", status: 0, codigo: "", mensagem: "", quando: "" };
}
function urlGemini(versao, nomeModelo, acao) {
  const v = versao === "v1" ? "v1" : "v1beta";
  const nome = String(nomeModelo || "").trim();
  const caminho = nome.startsWith("models/") ? nome : "models/" + nome;
  const seguro = caminho.split("/").map((s) => encodeURIComponent(s)).join("/");
  return "https://generativelanguage.googleapis.com/" + v + "/" + seguro + ":" + acao;
}
function interpretarListaModelosGemini(j) {
  const lista = Array.isArray(j?.models) ? j.models : [];
  return lista.map((m) => {
    const nome = String(m?.name || "").trim();
    const id = nome.replace(/^models\//, "");
    const metodos = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods.map((x) => String(x || "")) : [];
    return { nome, id, metodos };
  }).filter((m) => !!m.id);
}
function pontuarModeloGemini(id) {
  const m = String(id || "").toLowerCase();
  if (/embedding|imagen|veo|tts|audio|live|aqa|image/.test(m)) return 999;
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
function ordenarModelosGeminiVerificados(modelos, env, nivel) {
  const candidatos = (modelos || []).filter((m) => pontuarModeloGemini(m.id) < 999 && (m.metodos.length === 0 || m.metodos.includes("generateContent")));
  if (!candidatos.length) return modelosGemini(env, nivel);
  const primario = modelosGemini(env, nivel)[0] || "";
  return candidatos.map((m) => ({ id: m.id, nota: pontuarModeloGemini(m.id) + (m.metodos.length === 0 ? 5 : 0) - (m.id === primario ? 100 : 0) })).sort((a, b) => a.nota - b.nota || a.id.localeCompare(b.id)).map((x) => x.id).filter((v, i, a) => a.indexOf(v) === i).slice(0, 6);
}
function registrarComboGeminiVerificado(modelo, versao) {
  try {
    globalThis.__eliteGeminiCombo = { modelo: String(modelo || "").slice(0, 60), versao: versao === "v1" ? "v1" : "v1beta", quando: (/* @__PURE__ */ new Date()).toISOString() };
  } catch {
  }
}
function comboGeminiVerificado() {
  try {
    const c = globalThis.__eliteGeminiCombo;
    if (c && c.modelo) return c;
  } catch {
  }
  return null;
}
function invalidarComboGemini() {
  try {
    globalThis.__eliteGeminiCombo = null;
  } catch {
  }
}
function comboGeminiValido() {
  const c = comboGeminiVerificado();
  if (!c) return null;
  const idade = Date.now() - Date.parse(c.quando || "");
  return idade >= 0 && idade < 10 * 6e4 ? c : null;
}
function impressaoChaveGemini(chave) {
  let h = 5381;
  const s = String(chave || "");
  for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
  return "k" + h;
}
async function listarModelosGemini(chave, fetchImpl) {
  const f = fetchImpl || fetch;
  const imp = impressaoChaveGemini(chave);
  try {
    const cache = globalThis.__eliteGeminiLista;
    if (cache && cache.imp === imp && Date.now() - cache.quandoMs < 10 * 6e4) return { versao: cache.versao, modelos: cache.modelos, erro: null };
  } catch {
  }
  let ultimoErro = null;
  for (const versao of ["v1beta", "v1"]) {
    try {
      const r = await f("https://generativelanguage.googleapis.com/" + versao + "/models?pageSize=100", { method: "GET", headers: { "x-goog-api-key": chave } });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const modelos = interpretarListaModelosGemini(j);
        try {
          globalThis.__eliteGeminiLista = { imp, versao, modelos, quandoMs: Date.now() };
        } catch {
        }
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
function campoRejeitadoGemini(erro) {
  const m = String(erro?.mensagem || "");
  if (/thinking/i.test(m)) return "raciocinio";
  if (/systemInstruction|system instruction/i.test(m)) return "sistema";
  return "";
}
async function tentarGemini(chave, pedido, fetchImpl, comTempoFn) {
  const f = fetchImpl || fetch;
  const chamar = comTempoFn || (async (url, init) => f(url, init));
  const tentativas = [];
  const combos = [];
  const add = (modelo, versao) => {
    if (modelo && !combos.some((c) => c.modelo === modelo && c.versao === versao)) combos.push({ modelo, versao });
  };
  if (pedido.preferir) add(pedido.preferir.modelo, pedido.preferir.versao);
  const valido = comboGeminiValido();
  if (valido) add(valido.modelo, valido.versao);
  let modelosOrdenados = modelosGemini(process.env, pedido.nivel);
  const lista = await listarModelosGemini(chave, fetchImpl).catch(() => ({ versao: "", modelos: [], erro: null }));
  if (lista.modelos.length) modelosOrdenados = ordenarModelosGeminiVerificados(lista.modelos, process.env, pedido.nivel);
  for (const modelo of modelosOrdenados.slice(0, 4)) {
    add(modelo, "v1beta");
    add(modelo, "v1");
  }
  let ultimo = { ok: false, status: 0, j: {}, resposta: null, modelo: "", versao: "", erro: null, tentativas };
  const modelosSemCota = /* @__PURE__ */ new Set();
  const combosAtivos = combos.filter((c) => !modeloGeminiEmCooldown(c.modelo));
  const combosFinais = combosAtivos.length ? combosAtivos : combos;
  let feitas = 0;
  for (const combo of combosFinais) {
    if (feitas >= 8) break;
    if (modelosSemCota.has(combo.modelo)) continue;
    const ajustes = {};
    let retentou503 = false;
    for (let rodada = 0; rodada < 4; rodada++) {
      feitas++;
      const url = urlGemini(combo.versao, combo.modelo, pedido.stream ? "streamGenerateContent" : "generateContent") + (pedido.stream ? "?alt=sse" : "");
      let r;
      try {
        r = await chamar(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave }, body: JSON.stringify(pedido.montarCorpo(combo.modelo, ajustes)) });
      } catch {
        const erro2 = sanitizarErroGemini(0, {}, combo.modelo, combo.versao);
        registrarErroGemini(erro2);
        registrarStatusModeloGemini(combo.modelo, 0, "gemini_rede");
        tentativas.push({ modelo: combo.modelo, versao: combo.versao, status: 0, codigo: "", mensagem: "" });
        ultimo = { ok: false, status: 0, j: {}, resposta: null, modelo: combo.modelo, versao: combo.versao, erro: erro2, tentativas };
        break;
      }
      const status = Number(r.status) || 0;
      if (r.ok && (!pedido.stream || r.body)) {
        registrarComboGeminiVerificado(combo.modelo, combo.versao);
        registrarStatusModeloGemini(combo.modelo, 200, "");
        registrarMotivoLLM("", 200);
        const j2 = pedido.stream ? {} : await r.json().catch(() => ({}));
        return { ok: true, status, j: j2, resposta: r, modelo: combo.modelo, versao: combo.versao, erro: null, tentativas };
      }
      const j = r.json ? await r.json().catch(() => ({})) : {};
      const erro = sanitizarErroGemini(status, j, combo.modelo, combo.versao);
      registrarErroGemini(erro);
      registrarStatusModeloGemini(combo.modelo, status, classificarMotivoErroLLM(status, "gemini"));
      tentativas.push({ modelo: combo.modelo, versao: combo.versao, status, codigo: erro.codigo, mensagem: erro.mensagem });
      ultimo = { ok: false, status, j, resposta: r, modelo: combo.modelo, versao: combo.versao, erro, tentativas };
      const campo = status === 400 ? campoRejeitadoGemini(erro) : "";
      if (campo === "raciocinio" && !ajustes.semRaciocinio) {
        ajustes.semRaciocinio = true;
        continue;
      }
      if (campo === "sistema" && !ajustes.semInstrucaoSistema) {
        ajustes.semInstrucaoSistema = true;
        continue;
      }
      if (status === 404 && valido && valido.modelo === combo.modelo) invalidarComboGemini();
      if (status === 429) {
        modelosSemCota.add(combo.modelo);
        registrarCooldownGemini(combo.modelo);
      }
      if (status === 503 && !retentou503) {
        retentou503 = true;
        await new Promise((r2) => setTimeout(r2, 500));
        continue;
      }
      break;
    }
    if (ultimo.status === 401 || ultimo.status === 403) break;
  }
  if (ultimo.status) registrarMotivoLLM(classificarMotivoErroLLM(ultimo.status, "gemini"), ultimo.status);
  return ultimo;
}
function diagnosticoGeminiCache() {
  try {
    return globalThis.__eliteGeminiDiagnostico || null;
  } catch {
    return null;
  }
}
async function autodiagnosticoGemini(env, fetchImpl, opcoes) {
  const chave = String(opcoes?.chave || chaveCentralizada(env, "gemini") || "").trim();
  const vazio = { ligado: !!chave, quando: (/* @__PURE__ */ new Date()).toISOString(), versaoLista: "", modelosDisponiveis: [], tentativas: [], verificado: null, erroLista: null };
  if (!chave) return vazio;
  const cache = diagnosticoGeminiCache();
  if (cache && !opcoes?.forcar && Date.now() - Date.parse(cache.quando || "") < 6e4) return cache;
  const lista = await listarModelosGemini(chave, fetchImpl);
  const modelosDisponiveis = lista.modelos.filter((m) => m.metodos.length === 0 || m.metodos.includes("generateContent")).map((m) => m.id).slice(0, 40);
  const r = await tentarGemini(chave, { nivel: "barata", montarCorpo: (modelo, ajustes) => montarCorpoGemini("", "Responda apenas: ok", 100, modelo, ajustes) }, fetchImpl);
  const textoProva = r.ok ? extrairTextoGemini(r.j).trim() : "";
  if (r.ok && !textoProva) invalidarComboGemini();
  const diag = { ligado: true, quando: (/* @__PURE__ */ new Date()).toISOString(), versaoLista: lista.versao, modelosDisponiveis, tentativas: r.tentativas, verificado: r.ok && textoProva ? { modelo: r.modelo, versao: r.versao } : null, erroLista: lista.erro };
  try {
    globalThis.__eliteGeminiDiagnostico = diag;
  } catch {
  }
  return diag;
}
function montarCorpoGemini(sistema, usuario, maxTokens, modelo, opcoes) {
  const m = String(modelo || "").trim();
  const raciocinio = !opcoes?.semRaciocinio && /^gemini-2\.5/.test(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
  const sis = String(sistema || "").trim();
  const usr = String(usuario).trim();
  const config = { maxOutputTokens: Math.max(100, Math.min(4096, maxTokens | 0 || 800)), temperature: 0.7, ...raciocinio };
  if (opcoes?.semInstrucaoSistema && sis) {
    return { contents: [{ role: "user", parts: [{ text: sis + "\n\n" + usr }] }], generationConfig: config };
  }
  return {
    ...sis ? { systemInstruction: { parts: [{ text: sis }] } } : {},
    contents: [{ role: "user", parts: [{ text: usr }] }],
    generationConfig: config
  };
}
function extrairTextoGemini(j) {
  const partes = j?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(partes)) return "";
  return partes.map((p) => String(p?.text || "")).join("");
}
var FUNC_COLADAS = /* @__PURE__ */ new Set(["de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas", "para", "com", "sem", "uma", "um", "que", "e", "ou", "ao", "a", "o", "por", "pelo", "pela", "se", "mas", "como", "mais", "antes", "depois", "entre", "sobre", "at\xE9", "ap\xF3s", "semana"]);
var CONTEUDO_COLADAS = /* @__PURE__ */ new Set(["contato", "resultado", "plano", "mensagem", "tratamento", "reten\xE7\xE3o", "etapas", "mordida", "fechamento", "agendamento", "implante", "paciente", "cl\xEDnica", "venda", "pre\xE7o", "valor", "visita", "proposta", "p\xE1gina", "an\xFAncio", "equipe", "empresa", "mercado", "servi\xE7o", "trabalho", "duradouro", "firme", "sorrir", "comer", "hora", "vez", "dia", "m\xEAs", "ano", "tempo", "forma", "parte", "coisa", "gente", "pessoa", "cliente", "casa", "caso", "porta", "in\xEDcio", "come\xE7o"]);
var CONHECIDAS_COLADAS = /* @__PURE__ */ new Set([...FUNC_COLADAS, ...CONTEUDO_COLADAS, "queda", "porque", "porqu\xEA", "comum", "parada", "parado", "comigo", "consigo", "nada", "cada", "todo", "toda", "dois", "duas", "tr\xEAs", "novo", "nova", "bem", "mal", "menos", "j\xE1", "n\xE3o", "sim", "s\xF3", "aqui", "ali", "dentro", "fora", "cima", "baixo", "frente", "lado", "meio", "fim", "quando", "onde", "quem", "qual", "tudo", "algo", "outro", "outra", "mesmo", "mesma", "esse", "essa", "isso", "este", "esta", "isto", "aquele", "aquela", "aquilo", "pode", "poder", "deve", "dever", "quer", "querer", "fazer", "dizer", "chegar", "olhar", "falar", "ficar", "passar", "deixar", "levar", "trazer", "saber", "achar", "pensar", "sentir", "ouvir", "comer", "beber", "viver", "morar", "trabalhar", "comprar", "vender", "pagar", "receber", "entrar", "sair", "voltar", "come\xE7ar", "terminar", "continuar", "ajudar", "mostrar", "contar", "perguntar", "responder", "durante", "sempre", "agora", "hoje", "ontem", "amanh\xE3", "muito", "pouco", "quase", "tamb\xE9m", "ainda", "desde", "contra", "portanto", "por\xE9m", "depois", "antes", "semana", "semanas", "meses", "anos", "dias", "horas", "vezes", "coisas", "pessoas", "clientes", "pacientes", "tratamentos", "resultados", "planos", "mensagens", "contatos", "vendas", "pre\xE7os", "visitas", "propostas", "p\xE1ginas", "equipes", "empresas", "mercados", "servi\xE7os", "trabalhos", "formas", "partes", "tempos", "casas", "casos", "portas", "implantes", "cl\xEDnicas", "valores", "etapa", "mordidas", "fechamentos", "agendamentos", "an\xFAncios", "reten\xE7\xF5es", "duradouros", "duradoura", "firme", "firmes"]);

// lib/server/tts.ts
var VOZ_UNICA = { elevenlabs: "EXAVITQu4vr4xnSDxMaL", openai: "nova", gemini: "Aoede", qwen: "Cherry" };
var ESTILOS_VOZ = [
  { id: "natural", nome: "Natural", desc: "Conversa do dia a dia, como uma pessoa falando com voc\xEA", tom: 1, ritmo: 1, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "locutor", nome: "Locutor", desc: "Voz de r\xE1dio e an\xFAncio, firme e presente", tom: 0.85, ritmo: 0.98, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "animado", nome: "Animado", desc: "Energia alta para ofertas e chamadas", tom: 1.15, ritmo: 1.08, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "calmo", nome: "Calmo", desc: "Suave e acolhedor, para cuidar e explicar", tom: 0.95, ritmo: 0.9, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "comercial", nome: "Comercial", desc: "Direto e confiante, feito para vender", tom: 1.05, ritmo: 1.02, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen },
  { id: "narrador", nome: "Narrador", desc: "Tom de document\xE1rio para contar hist\xF3rias", tom: 0.8, ritmo: 0.92, elevenlabs: VOZ_UNICA.elevenlabs, openai: VOZ_UNICA.openai, gemini: VOZ_UNICA.gemini, qwen: VOZ_UNICA.qwen }
];
function orcamentoVozAtual() {
  try {
    const o = globalThis.__eliteVozOrcamento;
    if (o && o.estado === "limite") return "limite";
  } catch {
  }
  return "ok";
}

// lib/server/handlers/health.ts
function diagnosticoServidor(env) {
  const nuvemServidor = !!(env.SUPABASE_URL && env.SUPABASE_KEY);
  return {
    supabase: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    nuvemServidor,
    metaToken: !!env.META_AD_LIBRARY_TOKEN,
    youtube: !!env.YOUTUBE_API_KEY,
    metaAds: !!(env.META_ADS_APP_ID && env.META_ADS_APP_SECRET),
    googleOAuth: !!(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET),
    llm: !!(env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.ANTHROPIC_API_KEY || env.GROQ_API_KEY),
    gemini: !!env.GEMINI_API_KEY,
    claude: !!env.ANTHROPIC_API_KEY,
    groq: !!env.GROQ_API_KEY,
    transcricao: !!env.DEEPGRAM_API_KEY,
    fal: !!env.FAL_KEY,
    runway: !!env.RUNWAY_API_KEY,
    stock: !!(env.UNSPLASH_ACCESS_KEY || env.PIXABAY_API_KEY),
    canva: !!(env.CANVA_CLIENT_ID && env.CANVA_CLIENT_SECRET),
    // Voz premium (5400): "voz" é a voz do servidor que fala no tour e
    // nos botões Ouvir. Antes lia só a chave Qwen (DASHSCOPE) e vinha
    // falsa com a ElevenLabs ligada: o front fechava a porta da voz
    // premium e caía na voz robótica do aparelho. Voz ligada é
    // qualquer provedor premium da escada.
    voz: true,
    // 7500: voz do sistema embutida (motor aberto no servidor), sem chave
    whatsapp: !!(env.WA_API_URL && env.WA_API_KEY || env.EVOLUTION_API_URL && env.EVOLUTION_API_KEY),
    push: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    sms: !!(env.SMS_API_URL && env.SMS_API_KEY),
    metaLeads: !!env.META_APP_SECRET,
    evolution: !!(env.EVOLUTION_API_URL && env.EVOLUTION_API_KEY || env.WA_API_URL && env.WA_API_KEY),
    googlePerformance: !!(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET),
    // melhoria: o agente roda na conta do usuário (local-first) com a nuvem do
    // login pronta; melhoriaNuvem: as auditorias também persistem no servidor.
    melhoria: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    melhoriaNuvem: nuvemServidor,
    // Avisos automáticos: o agendador (cron) só dispara com o segredo presente;
    // sem ele a rota de varredura responde 401 e nada é enviado.
    avisosAutomaticos: !!env.CRON_SECRET,
    dominios: true,
    compraDominio: !!(env.HOSTINGER_API_TOKEN || env.VERCEL_TOKEN),
    publicacao: !!env.VERCEL_TOKEN,
    vozIA: true,
    // 7500: idem voz
    estudioVoz: !!env.DEEPGRAM_API_KEY,
    midiaProjetos: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    integracoes: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    skills: !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    photoshop: !!(env.ADOBE_CLIENT_ID && env.ADOBE_CLIENT_SECRET && env.ADOBE_ORG_ID),
    photopea: true,
    editoresPro: true,
    vozNatural: !!(env.ELEVENLABS_API_KEY || env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.DASHSCOPE_API_KEY),
    elevenlabs: !!env.ELEVENLABS_API_KEY,
    // Construtor de UGC: o construtor (prompt, gancho, portão) trabalha sem
    // chave; a geração do vídeo depende das rotas de vídeo ligadas.
    ugc: true,
    ugcGeracao: !!(String(env.FAL_KEY || "").trim() || String(env.RUNWAY_API_KEY || "").trim())
  };
}
async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "GET") return res.status(405).json({ error: "m\xE9todo n\xE3o permitido" });
  const motivo = ultimoMotivoLLM();
  const querDiag = String(req.query?.diag || "") === "ia" || String(req.url || "").includes("diag=ia");
  const diagGemini = querDiag ? await autodiagnosticoGemini(process.env).catch(() => diagnosticoGeminiCache()) : diagnosticoGeminiCache();
  return res.status(200).json({ ok: true, ...diagnosticoServidor(process.env), transcricaoReserva: !!process.env.GEMINI_API_KEY, llmMotivo: motivo.motivo, llmStatus: ultimoMotivoLLM().status, provedoresIA: { gemini: { ligado: !!process.env.GEMINI_API_KEY, status: (statusPorProvedorLLM().gemini || {}).status || 0, motivo: (statusPorProvedorLLM().gemini || {}).motivo || "" }, openai: { ligado: !!process.env.OPENAI_API_KEY, status: (statusPorProvedorLLM().openai || {}).status || 0, motivo: (statusPorProvedorLLM().openai || {}).motivo || "" }, claude: { ligado: !!process.env.ANTHROPIC_API_KEY, status: (statusPorProvedorLLM().claude || {}).status || 0, motivo: (statusPorProvedorLLM().claude || {}).motivo || "" }, groq: { ligado: !!process.env.GROQ_API_KEY, status: (statusPorProvedorLLM().groq || {}).status || 0, motivo: (statusPorProvedorLLM().groq || {}).motivo || "" } }, llmMotivoQuando: motivo.quando, modelosGemini: statusModelosGemini(), llmUltimoErro: ultimoErroGemini(), geminiComboVerificado: comboGeminiVerificado(), geminiDiagnostico: diagGemini, vozOrcamento: orcamentoVozAtual() });
}
export {
  handler as default,
  diagnosticoServidor
};
