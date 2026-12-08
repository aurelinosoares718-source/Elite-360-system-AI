/**
 * POST /api/llm: escrita com IA (o cérebro do sistema), parte 3:
 * vários provedores com chaves centralizadas, cota por plano, painel de
 * custo e batalha de modelos com evidência.
 * Ações:
 * - "complete": { sistema, usuario, maxTokens, tarefa, provedor, rotaPreferida }
 *   gera de verdade e devolve texto + provedor + tokens + custo realizado.
 * - "estimar": declara o custo estimado ANTES de gerar (sem chamar o provedor).
 * - "batalha": roda a mesma tarefa em todos os provedores disponíveis.
 * - "uso": resumo do mês (ações, cota, custo por provedor e por tarefa).
 * - "provedores": quais provedores estão ligados (só booleans e nomes).
 * - "chave-salvar" / "chave-status" / "chave-remover": chave própria do
 *   cliente, guardada só no servidor e nunca devolvida ao navegador.
 * Sem chave centralizada, responde com a mensagem honesta e o front usa o
 * modelo guiado (marcado como modelo). A cota conta ações no mês; quem usa
 * a própria chave não consome a cota centralizada. Nada é enviado,
 * publicado, agendado ou assinado aqui.
 */
import { emitirTokenLocalServidor, segredoSessaoLocalPresente, usuarioDaSessao } from "../auth";
import { batalhaModelos, chamarAgenteIA, chamarLLM, chamarLLMStream, catalogoProvedores, chaveCentralizada, custoEstimadoGeracao, escolherProvedor, modeloDoNivel, nivelDaTarefa, validarPedidoLLM, type ProvedorIA } from "../llm";
import { getStore } from "../store";
import { avaliarCotaIA, mesUsoIA, resumoUsoIA, usoQueContaCota, validarChavePropria } from "../uso-ia";
import { cors, type Req, type Res } from "../http";

async function chavePropriaDoCliente(email: string): Promise<{ provedor: ProvedorIA; chave: string } | null> {
  try {
    const c = await getStore().obterChaveIA(email);
    if (!c || !c.chave) return null;
    const p = String(c.provedor || "").trim().toLowerCase();
    if (p !== "openai" && p !== "gemini" && p !== "claude" && p !== "groq") return null;
    return { provedor: p as ProvedorIA, chave: c.chave };
  } catch {
    return null;
  }
}

async function contextoCota(email: string, chavePropria: boolean) {
  const mes = mesUsoIA(new Date().toISOString());
  let plano = "sem_registro";
  let registros: Awaited<ReturnType<ReturnType<typeof getStore>["listarUsoIA"]>> = [];
  try {
    const assinatura = await getStore().obterAssinatura(email);
    if (assinatura) plano = assinatura.plano;
  } catch {}
  try {
    registros = await getStore().listarUsoIA(email, mes);
  } catch {}
  const cota = avaliarCotaIA(plano, usoQueContaCota(registros), chavePropria);
  return { mes, registros, cota };
}

// Governança de custo (3600): teto por minuto por identidade e cache
// curto de respostas idênticas. A cota mensal por plano continua valendo.
const janelaIA = new Map<string, number[]>();
const cacheIA = new Map<string, { quando: number; corpo: Record<string, unknown> }>();
function dentroDoRitmoIA(email: string): boolean {
  const agora = Date.now();
  const lista = (janelaIA.get(email) || []).filter((t) => agora - t < 60000);
  if (lista.length >= 20) { janelaIA.set(email, lista); return false; }
  lista.push(agora); janelaIA.set(email, lista);
  return true;
}
const emissoesSessaoLocal = new Map<string, number[]>();
function dentroDoLimiteSessaoLocal(chave: string): boolean {
  const agora = Date.now();
  const lista = (emissoesSessaoLocal.get(chave) || []).filter((t) => agora - t < 3600000);
  if (lista.length >= 6) { emissoesSessaoLocal.set(chave, lista); return false; }
  lista.push(agora); emissoesSessaoLocal.set(chave, lista);
  return true;
}
function chaveCacheIA(sistema: string, usuario: string, tarefa: string): string {
  let h = 0; const txt = sistema + "\n" + usuario + "\n" + tarefa;
  for (let i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) >>> 0;
  return "c" + h;
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    // Sessão local do aparelho: emite o token HMAC da conta local para a
    // inteligência funcionar mesmo sem sessão da nuvem. Limite de emissão
    // por e-mail e aparelho; o token vale 12h e a cota é a do plano.
    if (String(req.body?.action || "") === "sessaoLocal") {
      const emailLocal = String(req.body?.email || "").trim().toLowerCase();
      const dispositivo = String(req.body?.dispositivo || "").trim().slice(0, 64);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLocal) || !dispositivo) return res.status(400).json({ error: "informe o e-mail da conta e o aparelho", motivo: "sessao_local_invalida" });
      if (!segredoSessaoLocalPresente()) return res.status(400).json({ error: "a sessão local está a caminho no servidor", motivo: "sessao_local_sem_segredo" });
      if (!dentroDoLimiteSessaoLocal(emailLocal + "|" + dispositivo)) return res.status(429).json({ error: "muitas sessões pedidas em sequência: aguarde alguns minutos", motivo: "sessao_local_limite" });
      const emitido = emitirTokenLocalServidor(emailLocal, dispositivo);
      if (!emitido) return res.status(400).json({ error: "não foi possível emitir a sessão local", motivo: "sessao_local_invalida" });
      return res.status(200).json({ ok: true, token: emitido.token, expiraEm: emitido.expiraEm });
    }
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida", motivo: "sessao" });
    const action = String(req.body?.action || "");
    const email = String(u.email || "").toLowerCase();

    if (action === "provedores") {
      const lista = catalogoProvedores(process.env).map((p) => ({ id: p.id, nome: p.nome, ligado: !!chaveCentralizada(process.env, p.id) }));
      return res.status(200).json({ ok: true, provedores: lista });
    }

    if (action === "chave-status") {
      const c = await chavePropriaDoCliente(email);
      return res.status(200).json({ ok: true, configurada: !!c, provedor: c ? c.provedor : "" });
    }
    if (action === "chave-salvar") {
      const provedor = String(req.body?.provedor || "").trim().toLowerCase();
      const chave = String(req.body?.chave || "").trim();
      const v = validarChavePropria(provedor, chave);
      if (!v.ok) return res.status(400).json({ error: v.erro });
      await getStore().salvarChaveIA({ email, provedor, chave });
      return res.status(200).json({ ok: true, configurada: true, provedor });
    }
    if (action === "chave-remover") {
      await getStore().removerChaveIA(email);
      return res.status(200).json({ ok: true, configurada: false, provedor: "" });
    }

    if (action === "uso") {
      const propria = await chavePropriaDoCliente(email);
      const { mes, registros, cota } = await contextoCota(email, !!propria);
      const resumo = resumoUsoIA(registros, mes);
      return res.status(200).json({ ok: true, mes, plano: cota.plano, limite: cota.limite, usado: cota.usado, restante: cota.restante, chavePropria: !!propria, provedorProprio: propria ? propria.provedor : "", resumo });
    }

    const sistema = String(req.body?.sistema || req.body?.sistemaFinal || "");
    const usuario = String(req.body?.usuario || "");
    const maxTokens = parseInt(req.body?.maxTokens, 10) || 800;
    const tarefa = String(req.body?.tarefa || "escrita").slice(0, 40);
    const propria = await chavePropriaDoCliente(email);

    if (action === "estimar") {
      const v = validarPedidoLLM(sistema, usuario);
      if (!v.ok) return res.status(400).json({ error: v.erro });
      const nivel = nivelDaTarefa(tarefa);
      const info = escolherProvedor(process.env, { provedor: req.body?.provedor, rotaPreferida: req.body?.rotaPreferida, chavePropriaProvedor: propria ? propria.provedor : "" });
      const { cota } = await contextoCota(email, !!propria);
      if (!info) return res.status(200).json({ ok: true, ligado: false, nivel, custoEstimadoUSD: 0, cota, aviso: "A escrita com IA está a caminho: vale o modelo guiado, pronto para revisar." });
      const modelo = modeloDoNivel(info, nivel);
      const est = custoEstimadoGeracao(modelo, sistema, usuario, maxTokens);
      return res.status(200).json({ ok: true, ligado: true, provedor: info.id, nomeProvedor: info.nome, modelo, nivel, tokensEstimados: est.tokensEntrada + est.tokensSaida, custoEstimadoUSD: est.custoUSD, chavePropria: !!propria, cota });
    }

    if (action === "complete" || action === "batalha") {
      const { mes, cota } = await contextoCota(email, !!propria);
      if (!cota.permitido) {
        return res.status(400).json({ error: "Você já usou as ações de IA deste mês do seu plano. O modelo guiado continua funcionando, e você pode usar a sua própria chave em Peça ao sistema para seguir gerando.", motivo: "cota", guiado: true, cotaEsgotada: true, cota });
      }
      const registrar = async (r: { provedor: string; modelo: string; tokensEntrada: number; tokensSaida: number; custoUSD: number }) => {
        if (!r.provedor) return;
        try {
          await getStore().registrarUsoIA({ email, mes, provedor: r.provedor, modelo: r.modelo, tarefa, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUSD: r.custoUSD, chavePropria: !!propria });
        } catch {}
      };
      if (action === "batalha") {
        const resultados = await batalhaModelos(process.env, { sistema, usuario, maxTokens, tarefa, chavePropria: propria });
        for (const r of resultados) if (r.texto) await registrar(r);
        const comTexto = resultados.filter((r) => r.texto);
        if (!comTexto.length) return res.status(400).json({ error: resultados[0]?.erro || "a escrita com IA está a caminho: vale o modelo guiado, pronto para revisar.", guiado: true });
        const depois = await contextoCota(email, !!propria);
        return res.status(200).json({ ok: true, resultados: resultados.map((r) => ({ provedor: r.provedor, modelo: r.modelo, texto: r.texto, erro: r.erro, ms: r.ms, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUSD: r.custoUSD, nivel: r.nivel })), cota: depois.cota });
      }
      if (!dentroDoRitmoIA(email)) return res.status(429).json({ error: "Muitos pedidos de IA em sequência. Aguarde um minuto: o modelo guiado continua respondendo.", guiado: true });
      const usaCache = tarefa !== "conversa" && tarefa !== "diagnostico";
      const chaveCache = chaveCacheIA(sistema, usuario, tarefa);
      const emCache = usaCache ? cacheIA.get(chaveCache) : undefined;
      if (emCache && Date.now() - emCache.quando < 60000) return res.status(200).json({ ...emCache.corpo, cache: true });
      const r = await chamarLLM(process.env, { sistema, usuario, maxTokens: Math.min(maxTokens || 800, 4096), tarefa, provedor: String(req.body?.provedor || ""), rotaPreferida: String(req.body?.rotaPreferida || ""), chavePropria: propria });
      if (r.erro) return res.status(400).json({ error: r.erro, motivo: r.motivo || "provedor", guiado: true });
      await registrar(r);
      const depois = await contextoCota(email, !!propria);
      const corpoResposta = { ok: true, texto: r.texto, origem: "ia", provedor: r.provedor, modelo: r.modelo, nivel: r.nivel, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUSD: r.custoUSD, ms: r.ms, chavePropria: !!propria, cota: depois.cota };
      if (usaCache) cacheIA.set(chaveCache, { quando: Date.now(), corpo: corpoResposta });
      if (cacheIA.size > 100) cacheIA.delete(cacheIA.keys().next().value as string);
      return res.status(200).json(corpoResposta);
    }

    if (action === "agente") {
      const { mes, cota } = await contextoCota(email, !!propria);
      if (!cota.permitido) {
        return res.status(400).json({ error: "Você já usou as ações de IA deste mês do seu plano. O modelo guiado continua funcionando, e você pode usar a sua própria chave em Peça ao sistema para seguir gerando.", guiado: true, cotaEsgotada: true, cota });
      }
      const r = await chamarAgenteIA(process.env, { sistema, usuario, maxTokens, tarefa, provedor: String(req.body?.provedor || ""), rotaPreferida: String(req.body?.rotaPreferida || ""), chavePropria: propria, contexto: req.body?.contexto || {} });
      if (r.erro) return res.status(400).json({ error: r.erro, guiado: true });
      try { await getStore().registrarUsoIA({ email, mes, provedor: r.provedor, modelo: r.modelo, tarefa, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUSD: r.custoUSD, chavePropria: !!propria }); } catch {}
      const depois = await contextoCota(email, !!propria);
      return res.status(200).json({ ok: true, texto: r.texto, origem: "ia", provedor: r.provedor, modelo: r.modelo, nivel: r.nivel, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUSD: r.custoUSD, ms: r.ms, ferramentasUsadas: r.ferramentasUsadas, rodadas: r.rodadas, chavePropria: !!propria, cota: depois.cota });
    }

    if (action === "stream") {
      const { mes, cota } = await contextoCota(email, !!propria);
      if (!cota.permitido) {
        return res.status(400).json({ error: "Você já usou as ações de IA deste mês do seu plano. O modelo guiado continua funcionando, e você pode usar a sua própria chave em Peça ao sistema para seguir gerando.", guiado: true, cotaEsgotada: true, cota });
      }
      res.status(200);
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      if (res.flushHeaders) res.flushHeaders();
      const linha = (o: unknown) => { if (res.write) res.write(JSON.stringify(o) + "\n"); };
      const r = await chamarLLMStream(process.env, { sistema, usuario, maxTokens, tarefa, provedor: String(req.body?.provedor || ""), rotaPreferida: String(req.body?.rotaPreferida || ""), chavePropria: propria }, (delta) => linha({ delta }));
      if (r.erro) {
        linha({ erro: r.erro, motivo: r.motivo || "provedor", guiado: true });
        return res.end();
      }
      try { await getStore().registrarUsoIA({ email, mes, provedor: r.provedor, modelo: r.modelo, tarefa, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUSD: r.custoUSD, chavePropria: !!propria }); } catch {}
      const depois = await contextoCota(email, !!propria);
      linha({ fim: true, texto: r.texto, origem: "ia", provedor: r.provedor, modelo: r.modelo, nivel: r.nivel, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUSD: r.custoUSD, ms: r.ms, chavePropria: !!propria, cota: depois.cota });
      return res.end();
    }

    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao escrever com IA" });
  }
}
