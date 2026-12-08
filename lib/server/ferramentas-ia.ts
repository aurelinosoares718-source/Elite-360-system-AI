/**
 * Ferramentas governadas dos agentes de IA (uso de ferramentas dos
 * provedores: OpenAI tools, Claude tools e Gemini functionDeclarations).
 *
 * Regra de governança: o modelo só pode LER o retrato do negócio que o
 * próprio cliente mandou na requisição (contagens, leads quentes, agenda
 * de hoje, avaliações pendentes, números do mês). Nenhuma ferramenta
 * escreve, envia, publica, agenda, paga ou apaga: ações viram rascunhos
 * que o cliente aprova no painel. Cada chamada de ferramenta fica
 * registrada na entrega, para a aprovação ter recibo do que foi lido.
 *
 * O retrato (contexto) é montado no aparelho do cliente a partir dos
 * registros dele e enviado junto do pedido; o servidor não guarda nada.
 */

export interface ContextoNegocio {
  empresa?: string;
  nicho?: string;
  leadsQuentes?: { nome: string; origem?: string; diasSemResposta?: number }[];
  leadsParados?: { nome: string; dias?: number }[];
  agendaHoje?: { hora: string; nome: string; servico?: string }[];
  avaliacoesPendentes?: { nome: string; estrelas: number; trecho?: string }[];
  numerosMes?: { receita?: number; vendas?: number; leadsNovos?: number; conversao?: number };
  servicos?: string[];
}

export interface FerramentaIA {
  nome: string;
  descricao: string;
  parametros: Record<string, unknown>;
}

export const FERRAMENTAS_IA: FerramentaIA[] = [
  { nome: "resumo_do_negocio", descricao: "Lê o retrato geral do negócio: empresa, nicho, serviços e números do mês.", parametros: { type: "object", properties: {}, additionalProperties: false } },
  { nome: "leads_quentes", descricao: "Lista os leads quentes aguardando resposta, com origem e dias sem resposta.", parametros: { type: "object", properties: {}, additionalProperties: false } },
  { nome: "leads_parados", descricao: "Lista os leads parados há dias, para priorizar retomadas.", parametros: { type: "object", properties: {}, additionalProperties: false } },
  { nome: "agenda_de_hoje", descricao: "Lista os atendimentos de hoje com horário, nome e serviço.", parametros: { type: "object", properties: {}, additionalProperties: false } },
  { nome: "avaliacoes_pendentes", descricao: "Lista as avaliações do Google ainda sem resposta, com estrelas e trecho.", parametros: { type: "object", properties: {}, additionalProperties: false } },
  { nome: "numeros_do_mes", descricao: "Lê receita, vendas, leads novos e conversão do mês.", parametros: { type: "object", properties: {}, additionalProperties: false } },
];

/** Pura, testável: valida e limita o retrato vindo do aparelho do cliente. */
export function normalizarContexto(bruto: any): ContextoNegocio {
  const b = bruto && typeof bruto === "object" ? bruto : {};
  const lista = (x: any, max: number) => (Array.isArray(x) ? x.slice(0, max) : []);
  const txt = (x: any, max: number) => String(x || "").slice(0, max);
  const num = (x: any) => Math.max(0, Number(x) || 0);
  return {
    empresa: txt(b.empresa, 80),
    nicho: txt(b.nicho, 60),
    leadsQuentes: lista(b.leadsQuentes, 12).map((l: any) => ({ nome: txt(l?.nome, 60), origem: txt(l?.origem, 30), diasSemResposta: num(l?.diasSemResposta) })),
    leadsParados: lista(b.leadsParados, 12).map((l: any) => ({ nome: txt(l?.nome, 60), dias: num(l?.dias) })),
    agendaHoje: lista(b.agendaHoje, 20).map((a: any) => ({ hora: txt(a?.hora, 5), nome: txt(a?.nome, 60), servico: txt(a?.servico, 60) })),
    avaliacoesPendentes: lista(b.avaliacoesPendentes, 10).map((a: any) => ({ nome: txt(a?.nome, 60), estrelas: Math.max(0, Math.min(5, Math.floor(Number(a?.estrelas) || 0))), trecho: txt(a?.trecho, 160) })),
    numerosMes: { receita: num(b.numerosMes?.receita), vendas: num(b.numerosMes?.vendas), leadsNovos: num(b.numerosMes?.leadsNovos), conversao: num(b.numerosMes?.conversao) },
    servicos: lista(b.servicos, 20).map((s: any) => txt(s, 60)),
  };
}

/** Pura, testável: executa uma ferramenta de leitura sobre o retrato. */
export function executarFerramentaIA(nome: string, contexto: ContextoNegocio): { ok: boolean; resultado: unknown } {
  const c = normalizarContexto(contexto);
  switch (String(nome || "")) {
    case "resumo_do_negocio":
      return { ok: true, resultado: { empresa: c.empresa, nicho: c.nicho, servicos: c.servicos, numerosMes: c.numerosMes, leadsQuentes: (c.leadsQuentes || []).length, avaliacoesPendentes: (c.avaliacoesPendentes || []).length } };
    case "leads_quentes":
      return { ok: true, resultado: { leads: c.leadsQuentes } };
    case "leads_parados":
      return { ok: true, resultado: { leads: c.leadsParados } };
    case "agenda_de_hoje":
      return { ok: true, resultado: { atendimentos: c.agendaHoje } };
    case "avaliacoes_pendentes":
      return { ok: true, resultado: { avaliacoes: c.avaliacoesPendentes } };
    case "numeros_do_mes":
      return { ok: true, resultado: c.numerosMes };
    default:
      return { ok: false, resultado: { erro: "ferramenta desconhecida" } };
  }
}

/** Pura, testável: ferramentas no formato da OpenAI (tools). */
export function ferramentasOpenAI(): unknown[] {
  return FERRAMENTAS_IA.map((f) => ({ type: "function", function: { name: f.nome, description: f.descricao, parameters: f.parametros } }));
}

/** Pura, testável: ferramentas no formato do Claude (tools). */
export function ferramentasClaude(): unknown[] {
  return FERRAMENTAS_IA.map((f) => ({ name: f.nome, description: f.descricao, input_schema: f.parametros }));
}

/** Pura, testável: ferramentas no formato do Gemini (functionDeclarations). */
export function ferramentasGemini(): unknown[] {
  return [{ functionDeclarations: FERRAMENTAS_IA.map((f) => ({ name: f.nome, description: f.descricao, parameters: f.parametros })) }];
}

export interface ChamadaFerramenta {
  id: string;
  nome: string;
  argumentos: Record<string, unknown>;
}

/** Pura, testável: extrai as chamadas de ferramenta da resposta de cada provedor. */
export function extrairChamadasFerramenta(provedor: string, j: any): ChamadaFerramenta[] {
  const saida: ChamadaFerramenta[] = [];
  if (provedor === "openai" || provedor === "groq") {
    for (const tc of j?.choices?.[0]?.message?.tool_calls || []) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(String(tc?.function?.arguments || "{}")); } catch {}
      saida.push({ id: String(tc?.id || ""), nome: String(tc?.function?.name || ""), argumentos: args });
    }
  } else if (provedor === "claude") {
    for (const b of j?.content || []) {
      if (b?.type === "tool_use") saida.push({ id: String(b.id || ""), nome: String(b.name || ""), argumentos: (b.input && typeof b.input === "object" ? b.input : {}) as Record<string, unknown> });
    }
  } else if (provedor === "gemini") {
    for (const p of j?.candidates?.[0]?.content?.parts || []) {
      if (p?.functionCall) saida.push({ id: "", nome: String(p.functionCall.name || ""), argumentos: (p.functionCall.args && typeof p.functionCall.args === "object" ? p.functionCall.args : {}) as Record<string, unknown> });
    }
  }
  return saida.filter((c) => c.nome);
}
