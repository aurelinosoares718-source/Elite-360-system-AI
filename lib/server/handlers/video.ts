/**
 * POST /api/video: camada de provedores de vídeo (parte 3).
 * Principal: fal.ai (MiniMax H3, o mesmo da rota /api/fal, reaproveitado
 * aqui atrás da mesma interface). Secundário: Runway Dev, com a chave
 * centralizada RUNWAY_API_KEY. Higgsfield entra só no modo guiado (sem
 * caminho de chave no servidor confirmado, o sistema entrega o prompt
 * pronto e os passos, sem prometer geração).
 * Ações:
 * - "provedores": quais provedores estão ligados (só booleans e nomes).
 * - "gerar": { prompt, imageUrl, formato, duracao, provedor } envia o
 *   pedido e espera um pouco; se demorar, devolve pendente com o link de
 *   consulta (consultar não gera de novo, gerar de novo cobra outra vez).
 * - "status": { provedor, consulta } consulta o andamento.
 * Nada é publicado aqui: o vídeo volta como link para revisar e baixar.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { duracaoVideoFal, extrairStatusUrlFal, extrairVideoFal, montarCorpoVideoH3, resolverChaveFal } from "./fal";

const RUNWAY_URL = "https://api.dev.runwayml.com/v1";
const RUNWAY_VERSAO = "2024-11-06";
const LIMITE_ESPERA_MS = 50000;

/** Pura, testável: quais provedores de vídeo estão ligados no servidor. */
export function provedoresVideo(env: Record<string, string | undefined>): { fal: boolean; runway: boolean; higgsfield: boolean } {
  return {
    fal: !!String(env.FAL_KEY || "").trim(),
    runway: !!String(env.RUNWAY_API_KEY || "").trim(),
    higgsfield: false,
  };
}

/** Pura, testável: proporção do Runway por formato do post. */
export function proporcaoRunway(formato: string): string {
  return String(formato || "").trim().toLowerCase() === "stories" ? "720:1280" : "1280:720";
}

/**
 * Pura, testável: monta o pedido do Runway. Com imagem, anima a imagem
 * (image_to_video); sem imagem, gera do texto (text_to_video). O prompt
 * leva o nicho e a empresa do cliente, como no fal.ai.
 */
export function montarCorpoRunway(prompt: string, imageUrl: string, formato: string, duracao: unknown, nicho: string, empresa: string): { rota: string; corpo: Record<string, unknown> } {
  const p = String(prompt || "").trim();
  const img = String(imageUrl || "").trim();
  const n = String(nicho || "").trim();
  const e = String(empresa || "").trim();
  const texto = (n || e ? "Vídeo curto para " + (e ? "a empresa " + e : "uma empresa") + (n ? " do nicho " + n : "") + ": " : "") + p;
  const dur = duracaoVideoFal(duracao) === "10" ? 10 : 5;
  if (img) {
    return { rota: "/image_to_video", corpo: { model: "gen4_turbo", promptImage: img, promptText: texto, ratio: proporcaoRunway(formato), duration: dur } };
  }
  return { rota: "/text_to_video", corpo: { model: "gen4_turbo", promptText: texto, ratio: proporcaoRunway(formato), duration: dur } };
}

/** Pura, testável: id da tarefa do Runway. */
export function extrairTarefaRunway(j: any): string {
  return String(j?.id || "").trim();
}

/** Pura, testável: URL do vídeo pronto no Runway (status SUCCEEDED). */
export function extrairVideoRunway(j: any): string {
  if (String(j?.status || "").toUpperCase() !== "SUCCEEDED") return "";
  const saida = j?.output;
  if (Array.isArray(saida)) return String(saida[0] || "").trim();
  return String(saida || "").trim();
}

/** Pura, testável: estado da tarefa do Runway (pronto, pendente ou falhou). */
export function estadoRunway(j: any): "pronto" | "pendente" | "falhou" {
  const s = String(j?.status || "").toUpperCase();
  if (s === "SUCCEEDED") return "pronto";
  if (s === "FAILED" || s === "CANCELLED") return "falhou";
  return "pendente";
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
    const action = String(req.body?.action || "");
    const ligados = provedoresVideo(process.env);

    if (action === "provedores") {
      return res.status(200).json({
        ok: true,
        provedores: [
          { id: "fal", nome: "fal.ai (MiniMax H3)", papel: "principal", ligado: ligados.fal },
          { id: "runway", nome: "Runway", papel: "secundário", ligado: ligados.runway },
          { id: "higgsfield", nome: "Higgsfield", papel: "guiado", ligado: false },
        ],
      });
    }

    if (action === "status") {
      const provedor = String(req.body?.provedor || "fal").trim().toLowerCase();
      const consulta = String(req.body?.consulta || "").trim();
      if (provedor === "runway") {
        const chave = String(process.env.RUNWAY_API_KEY || "").trim();
        if (!chave) return res.status(400).json({ error: "a geração de vídeo está a caminho: o roteiro e o prompt já ficam prontos para gerar." });
        if (!/^[A-Za-z0-9-]{8,80}$/.test(consulta)) return res.status(400).json({ error: "consulta inválida" });
        const r = await esperarRunway(consulta, chave, 20000);
        if (r.pendente) return res.status(200).json({ ok: true, pendente: true, provedor, consulta });
        if (!r.url) return res.status(400).json({ error: "o vídeo não ficou pronto. Tente gerar de novo." });
        return res.status(200).json({ ok: true, pendente: false, url: r.url, provedor, modelo: "Runway Gen-4 Turbo" });
      }
      const r0 = resolverChaveFal(process.env.FAL_KEY);
      if (!r0.chave) return res.status(400).json({ error: "a geração de vídeo está a caminho: o roteiro e o prompt já ficam prontos para gerar." });
      if (!consulta.startsWith("https://queue.fal.run/")) return res.status(400).json({ error: "link de consulta inválido" });
      const r = await esperarFal(consulta, r0.chave, 20000);
      if (r.pendente) return res.status(200).json({ ok: true, pendente: true, provedor: "fal", consulta });
      if (!r.url) return res.status(400).json({ error: "o vídeo não ficou pronto. Tente gerar de novo." });
      return res.status(200).json({ ok: true, pendente: false, url: r.url, provedor: "fal", modelo: "MiniMax H3 (fal.ai)" });
    }

    if (action !== "gerar") return res.status(400).json({ error: "ação inválida" });
    const prompt = String(req.body?.prompt || "").trim();
    const imageUrl = String(req.body?.imageUrl || "").trim();
    const formato = String(req.body?.formato || "feed").trim().toLowerCase() === "stories" ? "stories" : "feed";
    const nicho = String(req.body?.nicho || "").trim();
    const empresa = String(req.body?.empresa || "").trim();
    if (prompt.length < 3) return res.status(400).json({ error: "descreva o vídeo que você quer gerar" });
    if (prompt.length > 1000) return res.status(400).json({ error: "pedido grande demais" });
    if (imageUrl && !/^https:\/\//.test(imageUrl)) return res.status(400).json({ error: "a imagem de início precisa ser um link válido" });

    const pedidoProvedor = String(req.body?.provedor || "").trim().toLowerCase();
    const usarRunway = pedidoProvedor === "runway" ? ligados.runway : !ligados.fal && ligados.runway;
    if (usarRunway) {
      const chave = String(process.env.RUNWAY_API_KEY || "").trim();
      const m = montarCorpoRunway(prompt, imageUrl, formato, req.body?.duracao, nicho, empresa);
      const r1 = await fetch(RUNWAY_URL + m.rota, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + chave, "X-Runway-Version": RUNWAY_VERSAO },
        body: JSON.stringify(m.corpo),
      });
      const j1: any = await r1.json().catch(() => ({}));
      if (!r1.ok) return res.status(400).json({ error: String(j1?.error || "").slice(0, 200) || "o gerador de vídeo não respondeu agora: tente de novo em instantes." });
      const tarefa = extrairTarefaRunway(j1);
      if (!tarefa) return res.status(400).json({ error: "o Runway não devolveu a tarefa do vídeo" });
      const r2 = await esperarRunway(tarefa, chave, LIMITE_ESPERA_MS);
      if (r2.pendente) return res.status(200).json({ ok: true, pendente: true, provedor: "runway", consulta: tarefa, modelo: "Runway Gen-4 Turbo", aviso: "O vídeo ainda está sendo gerado. Toque em Verificar vídeo em instantes, sem gerar de novo." });
      if (!r2.url) return res.status(400).json({ error: "o vídeo não ficou pronto a tempo. Tente de novo." });
      return res.status(200).json({ ok: true, pendente: false, url: r2.url, provedor: "runway", modelo: "Runway Gen-4 Turbo", formato });
    }

    const r0 = resolverChaveFal(process.env.FAL_KEY);
    if (!r0.chave) return res.status(400).json({ error: "a geração de vídeo está a caminho: o roteiro e o prompt já ficam prontos para gerar." });
    const v = montarCorpoVideoH3(prompt, imageUrl, formato, req.body?.duracao, nicho, empresa);
    const r1 = await fetch("https://queue.fal.run/" + v.modelo, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Key " + r0.chave },
      body: JSON.stringify(v.corpo),
    });
    const j1: any = await r1.json().catch(() => ({}));
    if (!r1.ok) return res.status(400).json({ error: String(j1?.detail || j1?.error || "").slice(0, 200) || "o gerador de vídeo não respondeu agora: tente de novo em instantes." });
    const statusUrl = extrairStatusUrlFal(j1);
    if (!statusUrl) return res.status(400).json({ error: "o fal.ai não devolveu o vídeo" });
    const r2 = await esperarFal(statusUrl, r0.chave, LIMITE_ESPERA_MS);
    if (r2.pendente) return res.status(200).json({ ok: true, pendente: true, provedor: "fal", consulta: statusUrl, modelo: "MiniMax H3 (fal.ai)", aviso: "O vídeo ainda está sendo gerado. Toque em Verificar vídeo em instantes, sem gerar de novo." });
    if (!r2.url) return res.status(400).json({ error: "o vídeo não ficou pronto a tempo. Tente de novo." });
    return res.status(200).json({ ok: true, pendente: false, url: r2.url, provedor: "fal", modelo: "MiniMax H3 (fal.ai)", formato });
  } catch {
    return res.status(500).json({ error: "falha ao gerar o vídeo" });
  }
}
