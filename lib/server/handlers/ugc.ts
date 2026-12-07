/**
 * POST /api/ugc — Construtor de UGC (lote 43).
 * Ações:
 * - "montar": { perfil, oferta, evidencias, personaId, estilo, canal, frase }
 *   devolve prompt montado, ganchos, portão de autenticidade, governança,
 *   rota de fala e custo declarado. Não gera nada.
 * - "gerar": reexecuta portão e governança no servidor; barrado, devolve os
 *   ajustes. Liberado, gera pela rota honesta (fal com áudio nativo ou
 *   Runway) ou devolve o pacote guiado quando a geração não está ligada.
 *   Nada é publicado: o vídeo volta para o dono conferir e aprovar.
 * - "status": consulta a geração pendente (consultar não gera de novo).
 * - "salvar" | "listar" | "remover": projetos com recibo (prompt, persona,
 *   gancho e evidência que geraram cada vídeo), isolados por login.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore } from "../store";
import { duracaoVideoFal, extrairStatusUrlFal, extrairVideoFal, montarCorpoVideoH3, resolverChaveFal } from "./fal";
import { extrairTarefaRunway, extrairVideoRunway, estadoRunway, montarCorpoRunway } from "./video";
import {
  contarPalavras, contextoOfertaUGC, gerarGanchosUGC, governancaUGC, limparProjetoUGC,
  montarPromptUGC, personasUGC, portaoAutenticidadeUGC, rotaFalaUGC, type PersonaUGC,
} from "../ugc";

const RUNWAY_URL = "https://api.dev.runwayml.com/v1";
const RUNWAY_VERSAO = "2024-11-06";
const LIMITE_ESPERA_MS = 50000;

function vocabMinimo(perfil: any) {
  // O servidor não carrega o vocabulário completo do front; o gancho usa as
  // dores e palavras que o front envia junto, com reserva neutra.
  const v = (perfil && perfil.vocabUGC) || {};
  return {
    dores: Array.isArray(v.dores) ? v.dores.slice(0, 3).map((x: any) => String(x || "").slice(0, 80)) : [],
    servico: String(v.servico || "serviço").slice(0, 40),
    agendar: String(v.agendar || "agendar seu horário").slice(0, 60),
  };
}

function resolverPersona(perfil: any, personaId: string, personaCustom: any): PersonaUGC {
  const tipo = String((perfil && perfil.nichoTipo) || "outros");
  const sub = String((perfil && perfil.subnichoUGC) || "");
  const lista = personasUGC(tipo, sub);
  const achada = lista.find((p) => p.id === personaId);
  if (achada) return achada;
  if (personaCustom && typeof personaCustom === "object") {
    const txt = (v: unknown, max: number) => String(v || "").slice(0, max).trim();
    const pessoa = txt(personaCustom.pessoa, 200);
    if (pessoa) return { id: "custom", rotulo: txt(personaCustom.rotulo, 80) || "Persona ajustada por você", pessoa, cenario: txt(personaCustom.cenario, 200) || lista[0].cenario, acao: txt(personaCustom.acao, 200) || lista[0].acao };
  }
  return lista[0];
}

function montarTudo(body: any) {
  const perfil = body?.perfil && typeof body.perfil === "object" ? body.perfil : {};
  const oferta = body?.oferta && typeof body.oferta === "object" ? body.oferta : null;
  const evidencias = (Array.isArray(body?.evidencias) ? body.evidencias : []).slice(0, 5).map((e: any) => ({ prova: String(e?.prova || "").slice(0, 200), titulo: String(e?.titulo || "").slice(0, 160) })).filter((e: any) => e.prova);
  const persona = resolverPersona(perfil, String(body?.personaId || ""), body?.personaCustom);
  const estilo = String(body?.estilo || "indicacao");
  const canal = String(body?.canal || "reels-organico");
  const ganchos = gerarGanchosUGC({ perfil, vocab: vocabMinimo(perfil), oferta, evidencias });
  const frase = String(body?.frase || (ganchos.find((g) => g.estilo === estilo) || ganchos[0]).frase).slice(0, 300);
  const montado = montarPromptUGC({ persona, estilo, acao: String(body?.acao || "").slice(0, 200), frase, canal, oferta, perfil });
  const portao = portaoAutenticidadeUGC(montado.prompt, frase);
  const gov = governancaUGC(frase, oferta, perfil);
  const rota = rotaFalaUGC(process.env);
  return { perfil, oferta, evidencias, persona, estilo, canal, frase, ganchos, montado, portao, gov, rota, ctx: contextoOfertaUGC(oferta, perfil) };
}

async function esperarFal(statusUrl: string, chave: string, msMax: number): Promise<{ url: string; pendente: boolean }> {
  const inicio = Date.now();
  while (Date.now() - inicio < msMax) {
    const r = await fetch(statusUrl, { headers: { Authorization: "Key " + chave } });
    const j: any = await r.json().catch(() => ({}));
    if (j?.status === "COMPLETED") return { url: extrairVideoFal(j), pendente: false };
    if (j?.status === "FAILED") return { url: "", pendente: false };
    if (r.ok && extrairVideoFal(j)) return { url: extrairVideoFal(j), pendente: false };
    await new Promise((res) => setTimeout(res, 3000));
  }
  return { url: "", pendente: true };
}

async function esperarRunway(tarefaId: string, chave: string, msMax: number): Promise<{ url: string; pendente: boolean }> {
  const inicio = Date.now();
  while (Date.now() - inicio < msMax) {
    const r = await fetch(RUNWAY_URL + "/tasks/" + encodeURIComponent(tarefaId), { headers: { Authorization: "Bearer " + chave, "X-Runway-Version": RUNWAY_VERSAO } });
    const j: any = await r.json().catch(() => ({}));
    const estado = estadoRunway(j);
    if (estado === "pronto") return { url: extrairVideoRunway(j), pendente: false };
    if (estado === "falhou") return { url: "", pendente: false };
    await new Promise((res) => setTimeout(res, 3000));
  }
  return { url: "", pendente: true };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = String((u as any).email || "").toLowerCase();
    const action = String(req.body?.action || "");
    const store = getStore();

    if (action === "montar") {
      const m = montarTudo(req.body);
      return res.status(200).json({
        ok: true, persona: m.persona, frase: m.frase, palavras: contarPalavras(m.frase),
        ganchos: m.ganchos, prompt: m.montado.prompt, roteiro: m.montado.roteiro,
        portao: m.portao, governanca: m.gov, rota: m.rota, oferta: m.ctx,
      });
    }

    if (action === "status") {
      const provedor = String(req.body?.provedor || "").trim().toLowerCase();
      const consulta = String(req.body?.consulta || "").trim();
      if (provedor === "runway") {
        const chave = String(process.env.RUNWAY_API_KEY || "").trim();
        if (!chave) return res.status(400).json({ error: "a geração está a caminho: o prompt e o roteiro já ficam prontos para gerar." });
        if (!/^[A-Za-z0-9-]{8,80}$/.test(consulta)) return res.status(400).json({ error: "consulta inválida" });
        const r = await esperarRunway(consulta, chave, 20000);
        if (r.pendente) return res.status(200).json({ ok: true, pendente: true, provedor, consulta });
        if (!r.url) return res.status(400).json({ error: "o vídeo não ficou pronto. Tente gerar de novo." });
        return res.status(200).json({ ok: true, pendente: false, url: r.url, provedor, modelo: "Runway Gen-4 Turbo", aviso: "Confira a boca e a fala antes de publicar: esta rota nasce sem fala e a voz entra pelo Estúdio." });
      }
      const r0 = resolverChaveFal(process.env.FAL_KEY);
      if (!r0.chave) return res.status(400).json({ error: "a geração está a caminho: o prompt e o roteiro já ficam prontos para gerar." });
      if (!consulta.startsWith("https://queue.fal.run/")) return res.status(400).json({ error: "link de consulta inválido" });
      const r = await esperarFal(consulta, r0.chave, 20000);
      if (r.pendente) return res.status(200).json({ ok: true, pendente: true, provedor: "fal", consulta });
      if (!r.url) return res.status(400).json({ error: "o vídeo não ficou pronto. Tente gerar de novo." });
      return res.status(200).json({ ok: true, pendente: false, url: r.url, provedor: "fal", modelo: "MiniMax H3 (fal.ai)", aviso: "Assista e confira a fala e a sincronia antes de publicar." });
    }

    if (action === "gerar") {
      const m = montarTudo(req.body);
      if (!m.portao.ok) {
        return res.status(400).json({ error: "o portão de autenticidade barrou este UGC", portao: m.portao, ajustes: m.portao.itens.filter((i) => !i.ok).map((i) => i.correcao) });
      }
      if (!m.gov.ok) {
        return res.status(400).json({ error: "a governança barrou esta fala", bloqueios: m.gov.bloqueios });
      }
      const base = { ok: true, prompt: m.montado.prompt, roteiro: m.montado.roteiro, frase: m.frase, portao: m.portao, governanca: m.gov, rota: m.rota };
      if (m.rota.rota === "guiado") {
        return res.status(200).json({ ...base, guiado: true, passos: ["Copie o prompt pronto abaixo.", "Gere o vídeo no seu gerador com áudio nativo.", "Traga o vídeo de volta aqui para conferir autenticidade e fala antes de publicar."] });
      }
      const nicho = String(m.perfil.nicho || "").slice(0, 60);
      const empresa = String(m.perfil.empresa || "").slice(0, 80);
      if (m.rota.rota === "runway-voz") {
        const chave = String(process.env.RUNWAY_API_KEY || "").trim();
        const corpo = montarCorpoRunway(m.montado.prompt, "", "stories", duracaoVideoFal(8), nicho, empresa);
        const r1 = await fetch(RUNWAY_URL + corpo.rota, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave, "X-Runway-Version": RUNWAY_VERSAO }, body: JSON.stringify(corpo.corpo) });
        const j1: any = await r1.json().catch(() => ({}));
        if (!r1.ok) return res.status(400).json({ error: String(j1?.error || "").slice(0, 200) || "o gerador de vídeo não respondeu agora: tente de novo em instantes." });
        const tarefa = extrairTarefaRunway(j1);
        if (!tarefa) return res.status(400).json({ error: "o Runway não devolveu a tarefa do vídeo" });
        const r2 = await esperarRunway(tarefa, chave, LIMITE_ESPERA_MS);
        if (r2.pendente) return res.status(200).json({ ...base, pendente: true, provedor: "runway", consulta: tarefa, modelo: "Runway Gen-4 Turbo", aviso: "O vídeo ainda está sendo gerado. Toque em Verificar vídeo em instantes, sem gerar de novo." });
        if (!r2.url) return res.status(400).json({ error: "o vídeo não ficou pronto a tempo. Tente de novo." });
        return res.status(200).json({ ...base, pendente: false, url: r2.url, provedor: "runway", modelo: "Runway Gen-4 Turbo", aviso: "Confira a boca e a fala antes de publicar: esta rota nasce sem fala e a voz entra pelo Estúdio." });
      }
      const r0 = resolverChaveFal(process.env.FAL_KEY);
      if (!r0.chave) return res.status(400).json({ error: "a geração está a caminho: o prompt e o roteiro já ficam prontos para gerar." });
      const v = montarCorpoVideoH3(m.montado.prompt, "", "stories", 8, nicho, empresa);
      const r1 = await fetch("https://queue.fal.run/" + v.modelo, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Key " + r0.chave }, body: JSON.stringify(v.corpo) });
      const j1: any = await r1.json().catch(() => ({}));
      if (!r1.ok) return res.status(400).json({ error: String(j1?.detail || j1?.error || "").slice(0, 200) || "o gerador de vídeo não respondeu agora: tente de novo em instantes." });
      const statusUrl = extrairStatusUrlFal(j1);
      if (!statusUrl) return res.status(400).json({ error: "o fal.ai não devolveu o vídeo" });
      const r2 = await esperarFal(statusUrl, r0.chave, LIMITE_ESPERA_MS);
      if (r2.pendente) return res.status(200).json({ ...base, pendente: true, provedor: "fal", consulta: statusUrl, modelo: "MiniMax H3 (fal.ai)", aviso: "O vídeo ainda está sendo gerado. Toque em Verificar vídeo em instantes, sem gerar de novo." });
      if (!r2.url) return res.status(400).json({ error: "o vídeo não ficou pronto a tempo. Tente de novo." });
      return res.status(200).json({ ...base, pendente: false, url: r2.url, provedor: "fal", modelo: "MiniMax H3 (fal.ai)", aviso: "Assista e confira a fala e a sincronia antes de publicar." });
    }

    if (action === "listar") {
      try {
        const projetos = await store.listarProjetosUGC(email);
        return res.status(200).json({ ok: true, projetos, nuvem: true });
      } catch {
        return res.status(200).json({ ok: true, projetos: [], nuvem: false, aviso: "Os projetos UGC ficam guardados neste aparelho por enquanto." });
      }
    }

    if (action === "salvar") {
      const projeto = limparProjetoUGC(req.body?.projeto, email);
      if (!projeto) return res.status(400).json({ error: "projeto inválido" });
      try {
        await store.salvarProjetoUGC(projeto);
        return res.status(200).json({ ok: true, nuvem: true, projeto });
      } catch {
        return res.status(200).json({ ok: true, nuvem: false, projeto, aviso: "Projeto guardado neste aparelho. A cópia na nuvem entra quando o banco estiver liberado." });
      }
    }

    if (action === "remover") {
      const id = String(req.body?.id || "").slice(0, 60).trim();
      if (!id) return res.status(400).json({ error: "informe o projeto" });
      try { await store.removerProjetoUGC(email, id); } catch {}
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha no construtor de UGC" });
  }
}
