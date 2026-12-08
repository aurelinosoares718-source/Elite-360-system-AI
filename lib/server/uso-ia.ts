/**
 * Uso de IA por cliente: medição, cota por plano e resumo de custo.
 * A cota conta AÇÕES de IA no mês (cada geração completa vale 1 ação; a
 * batalha de modelos vale 1 ação por provedor chamado). Quem usa a
 * própria chave não consome a cota centralizada. O nome do plano aparece
 * para o cliente; nenhum valor de plano entra no sistema.
 * Tudo aqui é puro e testável; a gravação mora no store (tabela
 * elite_uso_ia), isolada por e-mail de login.
 */

export type PlanoIA = "vitalicio" | "mensal" | "trial" | "sem_registro";

/** Ações de IA por mês em cada plano (ajuste aqui quando o plano mudar). */
export const COTAS_PLANO: Record<PlanoIA, number> = {
  vitalicio: 600,
  mensal: 150,
  trial: 40,
  sem_registro: 40,
};

export interface RegistroUsoIA {
  email: string;
  mes: string;
  provedor: string;
  modelo: string;
  tarefa: string;
  tokensEntrada: number;
  tokensSaida: number;
  custoUSD: number;
  chavePropria: boolean;
  criadoEm?: string;
}

/** Pura, testável: o plano vale para a cota (sem registro conta como teste). */
export function planoParaCota(plano: unknown): PlanoIA {
  const p = String(plano || "").trim().toLowerCase();
  if (p === "vitalicio" || p === "mensal" || p === "trial") return p;
  return "sem_registro";
}

/** Pura, testável: mês do uso no formato AAAA-MM. */
export function mesUsoIA(dataISO: unknown): string {
  const s = String(dataISO || "").slice(0, 7);
  return /^\d{4}-\d{2}$/.test(s) ? s : new Date().toISOString().slice(0, 7);
}

/** Pura, testável: a cota permite mais uma ação? Chave própria nunca bloqueia. */
export function avaliarCotaIA(plano: unknown, usoMes: number, chavePropria: boolean): { permitido: boolean; limite: number; usado: number; restante: number; plano: PlanoIA } {
  const p = planoParaCota(plano);
  const limite = COTAS_PLANO[p];
  const usado = Math.max(0, Math.floor(Number(usoMes) || 0));
  if (chavePropria) return { permitido: true, limite, usado, restante: Math.max(0, limite - usado), plano: p };
  return { permitido: usado < limite, limite, usado, restante: Math.max(0, limite - usado), plano: p };
}

/** Pura, testável: só o uso da chave centralizada conta para a cota. */
export function usoQueContaCota(registros: RegistroUsoIA[]): number {
  return (registros || []).filter((r) => r && !r.chavePropria).length;
}

export interface ResumoUsoIA {
  mes: string;
  acoes: number;
  acoesCota: number;
  tokensEntrada: number;
  tokensSaida: number;
  custoUSD: number;
  porProvedor: { provedor: string; acoes: number; custoUSD: number }[];
  porTarefa: { tarefa: string; acoes: number; custoUSD: number }[];
  ultimas: RegistroUsoIA[];
}

/** Pura, testável: resumo do mês para o painel de custo. */
export function resumoUsoIA(registros: RegistroUsoIA[], mes: string): ResumoUsoIA {
  const lista = (registros || []).filter((r) => r && r.mes === mes);
  const soma = (f: (r: RegistroUsoIA) => number) => lista.reduce((x, r) => x + (Number(f(r)) || 0), 0);
  const agrupar = (chave: (r: RegistroUsoIA) => string) => {
    const m = new Map<string, { acoes: number; custoUSD: number }>();
    lista.forEach((r) => {
      const k = chave(r) || "geral";
      const atual = m.get(k) || { acoes: 0, custoUSD: 0 };
      atual.acoes += 1;
      atual.custoUSD = Math.round((atual.custoUSD + (Number(r.custoUSD) || 0)) * 1000000) / 1000000;
      m.set(k, atual);
    });
    return [...m.entries()].map(([k, v]) => ({ chave: k, ...v })).sort((a, b) => b.acoes - a.acoes);
  };
  return {
    mes,
    acoes: lista.length,
    acoesCota: usoQueContaCota(lista),
    tokensEntrada: soma((r) => r.tokensEntrada),
    tokensSaida: soma((r) => r.tokensSaida),
    custoUSD: Math.round(soma((r) => r.custoUSD) * 1000000) / 1000000,
    porProvedor: agrupar((r) => r.provedor).map((x) => ({ provedor: x.chave, acoes: x.acoes, custoUSD: x.custoUSD })),
    porTarefa: agrupar((r) => r.tarefa).map((x) => ({ tarefa: x.chave, acoes: x.acoes, custoUSD: x.custoUSD })),
    ultimas: lista.slice(0, 12),
  };
}

/** Pura, testável: formato mínimo de uma chave própria (sem guardar nada aqui). */
export function validarChavePropria(provedor: unknown, chave: unknown): { ok: boolean; erro: string } {
  const p = String(provedor || "").trim().toLowerCase();
  const c = String(chave || "").trim();
  if (!["openai", "gemini", "claude", "groq"].includes(p)) return { ok: false, erro: "escolha o provedor da sua chave" };
  if (c.length < 12) return { ok: false, erro: "a chave parece incompleta: confira e cole de novo" };
  if (c.length > 300) return { ok: false, erro: "a chave parece grande demais: confira o que foi colado" };
  if (/\s/.test(c)) return { ok: false, erro: "a chave não pode ter espaços: cole só a chave" };
  return { ok: true, erro: "" };
}
