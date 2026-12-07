/**
 * POST /api/midia-projetos — projetos do Estúdio de Voz e Vídeo.
 * Guarda a RECEITA do projeto (título, duração, estilo de legenda, cortes
 * aplicados, trilha escolhida, formato de exportação e a transcrição com
 * tempos), nunca o arquivo de vídeo: o vídeo fica no aparelho do cliente
 * (local-first) e a nuvem guarda só o projeto, isolado por login.
 * Ações: "salvar", "listar", "remover". Sem a tabela criada no banco, o
 * sistema continua funcionando no aparelho e avisa com honestidade.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { getStore, type MidiaProjeto } from "../store";

/** Pura, testável: limpa e limita o projeto recebido. */
export function limparProjetoMidia(p: any, email: string): MidiaProjeto | null {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const txt = (v: unknown, max: number) => String(v || "").slice(0, max);
  const num = (v: unknown, max: number) => Math.min(max, Math.max(0, Number(v) || 0));
  const id = txt(p.id, 60).trim();
  if (!id) return null;
  const cortes = (Array.isArray(p.cortes) ? p.cortes : []).filter((c: any) => c && typeof c === "object").slice(0, 120).map((c: any) => ({
    inicio: num(c.inicio, 86400),
    fim: num(c.fim, 86400),
    motivo: txt(c.motivo, 80),
  })).filter((c: any) => c.fim > c.inicio);
  const palavras = (Array.isArray(p.palavras) ? p.palavras : []).filter((w: any) => w && typeof w === "object").slice(0, 4000).map((w: any) => ({
    palavra: txt(w.palavra, 60),
    inicio: num(w.inicio, 86400),
    fim: num(w.fim, 86400),
  })).filter((w: any) => w.palavra);
  const musica = p.musica && typeof p.musica === "object" && !Array.isArray(p.musica) ? p.musica : {};
  return {
    id,
    email: String(email || "").toLowerCase(),
    titulo: txt(p.titulo, 160) || "Vídeo sem título",
    duracaoSeg: num(p.duracaoSeg, 86400),
    formato: ["9:16", "1:1", "4:5", "16:9"].includes(String(p.formato || "")) ? String(p.formato) : "9:16",
    estiloLegenda: ["classica", "grande", "palavra", "caixa"].includes(String(p.estiloLegenda || "")) ? String(p.estiloLegenda) : "classica",
    cortes,
    musica: { titulo: txt(musica.titulo, 160), autor: txt(musica.autor, 120), url: txt(musica.url, 500), volume: Math.min(1, Math.max(0, Number(musica.volume) || 0.25)) },
    transcricao: txt(p.transcricao, 20000),
    palavras,
    capaSeg: num(p.capaSeg, 86400),
    atualizadoEm: new Date().toISOString(),
  };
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

    if (action === "listar") {
      try {
        const projetos = await store.listarMidiaProjetos(email);
        return res.status(200).json({ ok: true, projetos, nuvem: true });
      } catch {
        return res.status(200).json({ ok: true, projetos: [], nuvem: false, aviso: "Os projetos ficam guardados neste aparelho por enquanto." });
      }
    }

    if (action === "salvar") {
      const projeto = limparProjetoMidia(req.body?.projeto, email);
      if (!projeto) return res.status(400).json({ error: "projeto inválido" });
      try {
        await store.salvarMidiaProjeto(projeto);
        return res.status(200).json({ ok: true, nuvem: true, projeto });
      } catch {
        return res.status(200).json({ ok: true, nuvem: false, projeto, aviso: "Projeto guardado neste aparelho. A cópia na nuvem entra quando o banco estiver liberado." });
      }
    }

    if (action === "remover") {
      const id = String(req.body?.id || "").slice(0, 60).trim();
      if (!id) return res.status(400).json({ error: "informe o projeto" });
      try { await store.removerMidiaProjeto(email, id); } catch {}
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao guardar o projeto" });
  }
}
