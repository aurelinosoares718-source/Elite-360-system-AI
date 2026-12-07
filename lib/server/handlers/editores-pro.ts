/**
 * POST /api/editores-pro — Editores Pro grátis (PR 27).
 * Foto: Photopea no navegador (principal, sem chave); Adobe Photoshop
 * API opcional quando as credenciais centrais existirem. Vídeo: edição
 * automática no sistema (silêncios, cortes, efeitos, legendas, música)
 * por comando de voz/texto + handoff honesto para CapCut/Edits (sem
 * API pública: pacote pronto + importar de volta com conferência).
 * Ações: { action: "catalogo" | "photoshop" | "validar-video" |
 * "comando-edicao" | "handoff" | "conferir-importado" | "registrar" }.
 */
import { usuarioDaSessao } from "../auth";
import { getStore } from "../store";
import { cors, type Req, type Res } from "../http";
import {
  OPS_PHOTOSHOP, montarPedidoPhotoshop, corpoTokenAdobe, lerJobAdobe, opPhotoshopPorId,
  TEMPLATES_VIDEO_PRO, validarSpecVideoPro, planoRenderVideo, urlPhotopea, EXPORTS_FOTO,
  detectarSilencios, planoCortesAutomaticos, EFEITOS_VIDEO, interpretarComandoEdicao,
  pacoteHandoffEditor, conferirVideoImportado, type SpecVideoPro, type TrechoFala,
} from "../editores-pro";
import { diagnosticoServidor } from "./health";

let tokenAdobeCache: { token: string; expira: number } = { token: "", expira: 0 };

async function tokenAdobe(): Promise<string> {
  const clientId = String(process.env.ADOBE_CLIENT_ID || ""), clientSecret = String(process.env.ADOBE_CLIENT_SECRET || ""), orgId = String(process.env.ADOBE_ORG_ID || "");
  if (!clientId || !clientSecret || !orgId) return "";
  if (tokenAdobeCache.token && tokenAdobeCache.expira > Date.now()) return tokenAdobeCache.token;
  const r = await fetch("https://ims-na1.adobelogin.com/ims/token/v3", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(corpoTokenAdobe(clientId, clientSecret, orgId)),
  });
  const j: any = await r.json().catch(() => ({}));
  const token = String(j.access_token || "");
  if (token) tokenAdobeCache = { token, expira: Date.now() + Math.max(60, Number(j.expires_in) || 3600) * 1000 - 60000 };
  return token;
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = u.email.toLowerCase();
    const store = getStore();
    const action = String(req.body?.action || "");
    const diag = diagnosticoServidor(process.env);

    if (action === "catalogo") {
      return res.status(200).json({
        ok: true,
        foto: { principal: "photopea", photopeaUrl: urlPhotopea(String(req.body?.imagemUrl || "")), exports: EXPORTS_FOTO, photoshopLigado: diag.photoshop, opsPhotoshop: OPS_PHOTOSHOP.map(o => ({ id: o.id, nome: o.nome, beneficio: o.beneficio })) },
        video: { templates: TEMPLATES_VIDEO_PRO, efeitos: EFEITOS_VIDEO, handoff: ["CapCut", "Edits"] },
      });
    }

    if (action === "photoshop") {
      const op = opPhotoshopPorId(String(req.body?.op || ""));
      if (!op) return res.status(400).json({ error: "operação desconhecida" });
      const pedido = montarPedidoPhotoshop(op.id, { href: String(req.body?.imagemUrl || ""), formato: String(req.body?.formato || ""), largura: Number(req.body?.largura) || 0, altura: Number(req.body?.altura) || 0, texto: String(req.body?.texto || "") });
      if (!pedido) return res.status(400).json({ error: "informe o endereço https da foto" });
      if (!diag.photoshop) {
        await store.registrarMidiaProJob({ email, tipo: "foto", acao: op.id, estado: "preparado", detalhe: "Photopea" }).catch(() => {});
        return res.status(200).json({ ok: true, caminho: "photopea", photopeaUrl: urlPhotopea(String(req.body?.imagemUrl || "")), aviso: "abri o editor profissional gratuito com a sua foto: o arquivo fica no seu aparelho até exportar" });
      }
      const token = await tokenAdobe();
      if (!token) return res.status(502).json({ error: "o serviço de imagem não respondeu agora: o editor gratuito continua disponível" });
      const r = await fetch(pedido.url, { method: "POST", headers: { Authorization: "Bearer " + token, "x-api-key": String(process.env.ADOBE_CLIENT_ID || ""), "Content-Type": "application/json" }, body: JSON.stringify(pedido.corpo) });
      const j: any = await r.json().catch(() => ({}));
      const job = lerJobAdobe(j);
      await store.registrarMidiaProJob({ email, tipo: "foto", acao: op.id, estado: r.ok ? "concluido" : "erro", detalhe: job.status }).catch(() => {});
      if (!r.ok) return res.status(502).json({ error: "a operação não passou agora: tente pelo editor gratuito" });
      return res.status(200).json({ ok: true, caminho: "photoshop", status: job.status, saida: job.saida });
    }

    if (action === "validar-video") {
      const spec = (req.body?.spec || {}) as SpecVideoPro;
      const v = validarSpecVideoPro(spec);
      const plano = v.ok ? planoRenderVideo(spec, { fal: diag.fal, runway: diag.runway, webcodecs: req.body?.webcodecs === true }) : null;
      return res.status(200).json({ ok: true, valida: v.ok, erros: v.erros, avisos: v.avisos, plano });
    }

    if (action === "comando-edicao") {
      const cmd = interpretarComandoEdicao(String(req.body?.texto || ""));
      const trechos = (Array.isArray(req.body?.trechos) ? req.body.trechos : []) as TrechoFala[];
      const dur = Number(req.body?.duracaoSeg) || 0;
      let extra: Record<string, unknown> = {};
      if (cmd.acao === "tirar-silencios") extra = { silencios: detectarSilencios(trechos, dur) };
      if (cmd.acao === "cortes-automaticos") extra = { plano: planoCortesAutomaticos(trechos, dur) };
      await store.registrarMidiaProJob({ email, tipo: "video", acao: cmd.acao || "comando", estado: cmd.reconhecido ? "preparado" : "erro", detalhe: cmd.detalhe }).catch(() => {});
      return res.status(200).json({ ok: true, ...cmd, ...extra });
    }

    if (action === "handoff") {
      const spec = (req.body?.spec || {}) as SpecVideoPro;
      const trechos = (Array.isArray(req.body?.trechos) ? req.body.trechos : []) as TrechoFala[];
      const pacote = pacoteHandoffEditor(spec, trechos);
      await store.registrarMidiaProJob({ email, tipo: "video", acao: "handoff-capcut", estado: "preparado", detalhe: "pacote gerado" }).catch(() => {});
      return res.status(200).json({ ok: true, pacote });
    }

    if (action === "conferir-importado") {
      const conf = conferirVideoImportado({ duracaoSeg: Number(req.body?.duracaoSeg) || 0, largura: Number(req.body?.largura) || 0, altura: Number(req.body?.altura) || 0, temLegenda: req.body?.temLegenda === true });
      await store.registrarMidiaProJob({ email, tipo: "video", acao: "importado", estado: conf.ok ? "concluido" : "erro", detalhe: conf.problemas.join("; ") || "conferido" }).catch(() => {});
      return res.status(200).json({ ok: true, ...conf });
    }

    if (action === "registrar") {
      await store.registrarMidiaProJob({ email, tipo: req.body?.tipo === "video" ? "video" : "foto", acao: String(req.body?.acao || "edicao").slice(0, 60), estado: "concluido", detalhe: String(req.body?.detalhe || "").slice(0, 200) });
      const jobs = await store.listarMidiaProJobs(email);
      return res.status(200).json({ ok: true, jobs: jobs.slice(0, 10) });
    }

    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(500).json({ error: "não foi possível concluir agora: tente novamente" });
  }
}
