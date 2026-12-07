/**
 * Skills e plugins autoativos (PR 27).
 * Registro de pacotes de habilidade: ativar um pacote torna as ferramentas
 * dele disponíveis na hora para os agentes e para o estúdio, com recibo.
 * Escada de permissão: pacote nasce em leitura; escrita exige liberação
 * do dono e cada ação continua pedindo aprovação. Tudo puro e testável.
 */

export interface PacoteSkill {
  id: string;
  nome: string;
  beneficio: string;
  agentes: string[]; // agentes que ganham as ferramentas
  ferramentas: string[]; // ids de FERRAMENTAS_AGENTE liberados
  escrita: boolean; // true = tem ação que altera algo fora (exige liberação)
  nichos: string[]; // nichoTipo onde rende mais (sugestão)
  sinaisUso: string[]; // chaves de uso que disparam a sugestão
}

export const PACOTES_SKILLS: PacoteSkill[] = [
  { id: "editor-video-pro", nome: "Editor de vídeo profissional", beneficio: "vídeos com abertura, legendas estilizadas, transições, cor de cinema e cortes no ritmo", agentes: ["conteudo", "social", "design"], ferramentas: ["editar-video-pro", "gerar-legenda"], escrita: true, nichos: ["saude", "imob", "info", "servicos", "produto"], sinaisUso: ["video", "reels", "conteudo"] },
  { id: "editor-foto-pro", nome: "Editor de foto profissional", beneficio: "fotos tratadas em padrão de estúdio: fundo limpo, recorte inteligente e exportação em lote", agentes: ["design", "conteudo"], ferramentas: ["editar-foto-pro", "gerar-arte"], escrita: true, nichos: ["saude", "imob", "produto", "servicos"], sinaisUso: ["arte", "foto", "produto"] },
  { id: "animacao-identidade", nome: "Animação com identidade travada", beneficio: "animações nos 10 estilos da biblioteca mantendo a cara da sua marca", agentes: ["conteudo", "design"], ferramentas: ["editar-video-pro"], escrita: true, nichos: ["info", "produto", "saude"], sinaisUso: ["animacao", "video"] },
  { id: "voz-natural", nome: "Voz natural para narrar", beneficio: "narrações e resumos falados com voz humana, sem som de robô", agentes: ["conteudo", "respostas", "suporte"], ferramentas: ["narrar-voz-natural"], escrita: false, nichos: ["info", "saude", "servicos", "imob", "produto"], sinaisUso: ["voz", "audio", "narrar"] },
  { id: "integracoes-auto", nome: "Integrações automáticas", beneficio: "pedir para conectar Google, Instagram ou WhatsApp e o sistema faz o caminho inteiro", agentes: ["operacoes", "melhoria"], ferramentas: ["integrar-conta"], escrita: true, nichos: ["saude", "imob", "info", "servicos", "produto"], sinaisUso: ["integrar", "conectar"] },
  { id: "marketing-completo", nome: "Marketing completo", beneficio: "pauta, legenda, gancho e calendário trabalhando juntos no seu nicho", agentes: ["conteudo", "social", "copy", "ads"], ferramentas: ["gerar-legenda", "ler-numeros"], escrita: true, nichos: ["produto", "info", "saude"], sinaisUso: ["conteudo", "post", "anuncio"] },
  { id: "vendas-funil", nome: "Vendas e funil", beneficio: "captação, qualificação e próxima ação de cada lead sem deixar ninguém esfriar", agentes: ["captacao", "funil", "respostas", "prospeccao"], ferramentas: ["ler-leads", "criar-proxima-acao", "rascunhar-resposta"], escrita: true, nichos: ["servicos", "imob", "saude", "info"], sinaisUso: ["lead", "funil", "vendas"] },
  { id: "reputacao-google", nome: "Reputação no Google", beneficio: "avaliações respondidas com um clique e números do perfil com o que fazer", agentes: ["suporte", "seo-local"], ferramentas: ["ler-avaliacoes", "rascunhar-avaliacao", "ler-google"], escrita: true, nichos: ["saude", "servicos", "produto", "imob"], sinaisUso: ["avaliacao", "google", "reputacao"] },
  { id: "cobranca-recorrencia", nome: "Cobrança e recorrência", beneficio: "vencimentos vigiados e cobrança educada preparada antes do atraso", agentes: ["cobranca", "funil"], ferramentas: ["ler-agenda", "rascunhar-cobranca"], escrita: true, nichos: ["saude", "servicos", "info"], sinaisUso: ["cobranca", "recorrencia", "assinatura"] },
  { id: "governanca-total", nome: "Governança total", beneficio: "auditoria contínua, recibos de conferência e plano de melhoria com evidência", agentes: ["melhoria", "operacoes", "juridico"], ferramentas: ["auditar-conta", "criar-lembrete", "notificar"], escrita: false, nichos: ["saude", "imob", "info", "servicos", "produto"], sinaisUso: ["auditoria", "organizar", "melhoria"] },
];

export function pacotePorId(id: string): PacoteSkill | null {
  return PACOTES_SKILLS.find(p => p.id === String(id || "").trim()) || null;
}

export interface SkillAtiva { id: string; nivel: "leitura" | "escrita"; ativadaEm: string; recibo: string }

/** Pura: ativa um pacote (idempotente) devolvendo a nova lista e o recibo. */
export function ativarPacote(ativas: SkillAtiva[], id: string, agoraISO: string): { ativas: SkillAtiva[]; recibo: string; jaEstava: boolean } {
  const pacote = pacotePorId(id);
  if (!pacote) return { ativas: ativas || [], recibo: "", jaEstava: false };
  const lista = Array.isArray(ativas) ? ativas : [];
  if (lista.some(a => a.id === id)) return { ativas: lista, recibo: "pacote já ativo: " + pacote.nome, jaEstava: true };
  const recibo = "Ativado: " + pacote.nome + ". Agentes que ganham as ferramentas agora: " + pacote.agentes.join(", ") + ". Ferramentas liberadas: " + pacote.ferramentas.join(", ") + ". Nível inicial: somente leitura" + (pacote.escrita ? "; a escrita entra se você liberar, e cada ação continua pedindo a sua aprovação." : ".");
  return { ativas: [...lista, { id, nivel: "leitura", ativadaEm: agoraISO, recibo }], recibo, jaEstava: false };
}

/** Pura: desativa um pacote. */
export function desativarPacote(ativas: SkillAtiva[], id: string): SkillAtiva[] {
  return (Array.isArray(ativas) ? ativas : []).filter(a => a.id !== id);
}

/** Pura: libera ou recolhe a escrita de um pacote ativo. */
export function nivelPacote(ativas: SkillAtiva[], id: string, nivel: "leitura" | "escrita"): SkillAtiva[] {
  return (Array.isArray(ativas) ? ativas : []).map(a => a.id === id ? { ...a, nivel } : a);
}

/** Pura: ferramentas efetivas de um agente com os pacotes ativos. */
export function ferramentasDoAgente(agenteId: string, ferramentasBase: string[], ativas: SkillAtiva[]): string[] {
  const set = new Set<string>(ferramentasBase || []);
  for (const a of ativas || []) {
    const p = pacotePorId(a.id);
    if (p && p.agentes.includes(agenteId)) p.ferramentas.forEach(f => set.add(f));
  }
  return [...set];
}

/** Pura: um agente pode usar a ferramenta agora? Escrita exige pacote liberado. */
export function podeUsarFerramenta(agenteId: string, ferramenta: string, ferramentasBase: string[], ativas: SkillAtiva[], ferramentasEscrita: string[]): { pode: boolean; motivo: string } {
  const efetivas = ferramentasDoAgente(agenteId, ferramentasBase, ativas);
  if (!efetivas.includes(ferramenta)) return { pode: false, motivo: "ferramenta fora do alcance deste agente: ative o pacote correspondente" };
  if ((ferramentasEscrita || []).includes(ferramenta)) {
    const viaPacote = (ativas || []).some(a => { const p = pacotePorId(a.id); return p && p.ferramentas.includes(ferramenta) && a.nivel === "escrita"; });
    const viaBase = (ferramentasBase || []).includes(ferramenta);
    if (!viaPacote && !viaBase) return { pode: false, motivo: "escrita ainda não liberada neste pacote: libere na Central de Skills e cada ação pede a sua aprovação" };
  }
  return { pode: true, motivo: "ferramenta disponível" };
}

/** Pura: sugestões por nicho + uso recente, sem repetir o que já está ativo. */
export function sugerirPacotes(nichoTipo: string, usoRecente: string[], ativas: SkillAtiva[]): { id: string; nome: string; beneficio: string; motivo: string; nota: number }[] {
  const ativos = new Set((ativas || []).map(a => a.id));
  const uso = (usoRecente || []).map(u => String(u || "").toLowerCase());
  return PACOTES_SKILLS
    .filter(p => !ativos.has(p.id))
    .map(p => {
      let nota = 0; const motivos: string[] = [];
      if (p.nichos.includes(nichoTipo)) { nota += 3; motivos.push("rende muito no seu nicho"); }
      const sinais = p.sinaisUso.filter(s => uso.some(u => u.includes(s)));
      if (sinais.length) { nota += sinais.length * 2; motivos.push("combina com o que você já usa (" + sinais.join(", ") + ")"); }
      return { id: p.id, nome: p.nome, beneficio: p.beneficio, motivo: motivos.join("; ") || "pode acelerar o seu time", nota };
    })
    .sort((a, b) => b.nota - a.nota)
    .slice(0, 4);
}
