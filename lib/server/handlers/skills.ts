/**
 * POST /api/skills — Skills e plugins autoativos (PR 27).
 * Ações: { action: "listar" | "ativar" | "desativar" | "nivel" | "sugerir" }.
 * Ativar torna as ferramentas do pacote disponíveis na hora para os
 * agentes, com recibo guardado por conta. Escrita exige liberação.
 */
import { usuarioDaSessao } from "../auth";
import { getStore } from "../store";
import { cors, type Req, type Res } from "../http";
import { PACOTES_SKILLS, pacotePorId, ativarPacote, desativarPacote, nivelPacote, sugerirPacotes, type SkillAtiva } from "../skills";

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = u.email.toLowerCase();
    const store = getStore();
    const action = String(req.body?.action || "");
    const agora = new Date().toISOString();
    const rows = await store.listarSkillsAtivas(email);
    const ativas: SkillAtiva[] = rows.map(r => ({ id: r.skill, nivel: r.nivel, ativadaEm: r.ativadaEm || "", recibo: r.recibo || "" }));

    if (action === "listar") {
      const itens = PACOTES_SKILLS.map(p => {
        const a = ativas.find(x => x.id === p.id);
        return { id: p.id, nome: p.nome, beneficio: p.beneficio, agentes: p.agentes, ferramentas: p.ferramentas, escrita: p.escrita, ativa: !!a, nivel: a ? a.nivel : "leitura", recibo: a ? a.recibo : "" };
      });
      return res.status(200).json({ ok: true, itens, ativas: ativas.length });
    }
    if (action === "sugerir") {
      const sugestoes = sugerirPacotes(String(req.body?.nichoTipo || ""), Array.isArray(req.body?.usoRecente) ? req.body.usoRecente.map(String) : [], ativas);
      return res.status(200).json({ ok: true, sugestoes });
    }
    const pacote = pacotePorId(String(req.body?.skill || ""));
    if (!pacote) return res.status(400).json({ error: "pacote desconhecido" });
    if (action === "ativar") {
      const r = ativarPacote(ativas, pacote.id, agora);
      if (!r.jaEstava) await store.salvarSkillAtiva({ email, skill: pacote.id, nivel: "leitura", ativadaEm: agora, recibo: r.recibo });
      return res.status(200).json({ ok: true, ativa: true, jaEstava: r.jaEstava, recibo: r.recibo, agentes: pacote.agentes, ferramentas: pacote.ferramentas });
    }
    if (action === "desativar") {
      await store.removerSkillAtiva(email, pacote.id);
      return res.status(200).json({ ok: true, ativa: false, aviso: "pacote desligado: os agentes voltam ao conjunto base" });
    }
    if (action === "nivel") {
      const nivel = req.body?.nivel === "escrita" ? "escrita" : "leitura";
      const novas = nivelPacote(ativas, pacote.id, nivel);
      const alvo = novas.find(a => a.id === pacote.id);
      if (!alvo) return res.status(400).json({ error: "ative o pacote antes de liberar a escrita" });
      await store.salvarSkillAtiva({ email, skill: pacote.id, nivel, ativadaEm: alvo.ativadaEm || agora, recibo: alvo.recibo });
      return res.status(200).json({ ok: true, nivel, aviso: nivel === "escrita" ? "escrita liberada: cada ação continua pedindo a sua aprovação" : "voltou para somente leitura" });
    }
    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(500).json({ error: "não foi possível concluir agora: tente novamente" });
  }
}
