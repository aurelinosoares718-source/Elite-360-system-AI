/**
 * Números do Perfil da Empresa no Google (Business Profile Performance API).
 * Leitura somente: visualizações do perfil (Busca e Mapas), ligações,
 * pedidos de rota, cliques no site, visualizações de fotos e as buscas que
 * trouxeram a pessoa até o perfil. A conexão é a mesma do Google já usada
 * nas avaliações (OAuth, sem senha e sem chave para o usuário colar); o
 * token fica só no servidor. Sem conexão ou sem liberação da API pelo
 * Google, o sistema trabalha no modo guiado: a pessoa lança os números do
 * painel do Google e o sistema compara os meses do mesmo jeito. Nada aqui
 * inventa número: sem dado, o retorno diz que não há dado.
 */

export interface MetricaGoogle { id: string; rotulo: string; api: string }
export const METRICAS_GOOGLE: MetricaGoogle[] = [
  { id: "buscas", rotulo: "Visualizações na Busca", api: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH" },
  { id: "buscasCelular", rotulo: "Visualizações na Busca (celular)", api: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH" },
  { id: "mapas", rotulo: "Visualizações no Mapas", api: "BUSINESS_IMPRESSIONS_DESKTOP_MAPS" },
  { id: "mapasCelular", rotulo: "Visualizações no Mapas (celular)", api: "BUSINESS_IMPRESSIONS_MOBILE_MAPS" },
  { id: "ligacoes", rotulo: "Ligações", api: "CALL_CLICKS" },
  { id: "rotas", rotulo: "Pedidos de rota", api: "BUSINESS_DIRECTION_REQUESTS" },
  { id: "site", rotulo: "Cliques no site", api: "WEBSITE_CLICKS" },
  { id: "fotos", rotulo: "Visualizações de fotos", api: "BUSINESS_PHOTOS_VIEWS" },
  { id: "conversas", rotulo: "Conversas iniciadas", api: "BUSINESS_CONVERSATIONS" },
];

export const IDS_METRICAS = METRICAS_GOOGLE.map((m) => m.id);

/** Mês válido no formato AAAA-MM. Pura, testável. */
export function mesValido(mes: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes || ""));
}

/** Último dia do mês (AAAA-MM-DD) para o intervalo da API. Pura, testável. */
export function fimDoMes(mes: string): string {
  if (!mesValido(mes)) return "";
  const [ano, m] = mes.split("-").map(Number);
  const dia = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return mes + "-" + String(dia).padStart(2, "0");
}

/** Mês anterior (AAAA-MM). Pura, testável. */
export function mesAnterior(mes: string): string {
  if (!mesValido(mes)) return "";
  const [ano, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(ano, m - 2, 1));
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}

/** URL da série diária de métricas do mês. Pura, testável. */
export function urlMetricasMes(locationId: string, mes: string): string {
  const loc = encodeURIComponent(String(locationId || "").trim());
  const ini = mes + "-01";
  const fim = fimDoMes(mes);
  const params = METRICAS_GOOGLE.map((m) => "dailyMetrics=" + m.api).join("&");
  const [ai, mi] = ini.split("-").map(Number);
  const [af, mf, df] = fim.split("-").map(Number);
  return "https://businessprofileperformance.googleapis.com/v1/locations/" + loc + ":fetchMultiDailyMetricsTimeSeries?" + params +
    "&dailyRange.startDate.year=" + ai + "&dailyRange.startDate.month=" + mi + "&dailyRange.startDate.day=1" +
    "&dailyRange.endDate.year=" + af + "&dailyRange.endDate.month=" + mf + "&dailyRange.endDate.day=" + df;
}

/** URL das buscas que trouxeram a pessoa ao perfil no mês. Pura, testável. */
export function urlBuscasMes(locationId: string, mes: string): string {
  const loc = encodeURIComponent(String(locationId || "").trim());
  const [ano, m] = mes.split("-").map(Number);
  return "https://businessprofileperformance.googleapis.com/v1/locations/" + loc + "/searchkeywords/impressions/monthly" +
    "?monthlyRange.startMonth.year=" + ano + "&monthlyRange.startMonth.month=" + m +
    "&monthlyRange.endMonth.year=" + ano + "&monthlyRange.endMonth.month=" + m;
}

/**
 * Soma a série diária devolvida pela API em totais do mês, por métrica do
 * sistema. Dias sem valor contam zero. Pura, testável.
 */
export function somarSeriesPerformance(json: any): Record<string, number> {
  const totais: Record<string, number> = {};
  for (const m of METRICAS_GOOGLE) totais[m.id] = 0;
  const series = json && Array.isArray(json.multiDailyMetricTimeSeries) ? json.multiDailyMetricTimeSeries : [];
  for (const s of series) {
    const lista = s && Array.isArray(s.dailyMetricTimeSeries) ? s.dailyMetricTimeSeries : [];
    for (const item of lista) {
      const metrica = METRICAS_GOOGLE.find((m) => m.api === String(item && item.dailyMetric || ""));
      if (!metrica) continue;
      const dias = item && item.timeSeries && Array.isArray(item.timeSeries.datedValues) ? item.timeSeries.datedValues : [];
      let soma = 0;
      for (const d of dias) soma += Math.max(0, Number(d && d.value) || 0);
      totais[metrica.id] = soma;
    }
  }
  return totais;
}

/** Buscas do mês normalizadas: termo + impressões, maiores primeiro. Pura, testável. */
export function normalizarBuscas(json: any): { termo: string; buscas: number }[] {
  const lista = json && Array.isArray(json.searchKeywordsCounts) ? json.searchKeywordsCounts : [];
  return lista
    .map((x: any) => ({ termo: String((x && x.searchKeyword) || "").trim().slice(0, 80), buscas: Math.max(0, Math.floor(Number(x && x.insightsValue && x.insightsValue.value) || 0)) }))
    .filter((x: { termo: string; buscas: number }) => x.termo)
    .sort((a: { buscas: number }, b: { buscas: number }) => b.buscas - a.buscas)
    .slice(0, 12);
}

/** Limpa métricas lançadas à mão: só ids conhecidos, inteiros não negativos. Pura, testável. */
export function limparMetricasManuais(bruto: any): Record<string, number> {
  const o = bruto && typeof bruto === "object" && !Array.isArray(bruto) ? bruto : {};
  const limpo: Record<string, number> = {};
  for (const id of IDS_METRICAS) limpo[id] = Math.min(100000000, Math.max(0, Math.floor(Number(o[id]) || 0)));
  return limpo;
}

/** Limpa buscas lançadas à mão. Pura, testável. */
export function limparBuscasManuais(bruto: any): { termo: string; buscas: number }[] {
  const lista = Array.isArray(bruto) ? bruto : [];
  return lista
    .filter((x: any) => x && typeof x === "object")
    .map((x: any) => ({ termo: String(x.termo || "").trim().slice(0, 80), buscas: Math.min(100000000, Math.max(0, Math.floor(Number(x.buscas) || 0))) }))
    .filter((x: { termo: string }) => x.termo)
    .slice(0, 12);
}

export interface ComparativoGoogle {
  mesAtual: string;
  mesAnterior: string;
  variacoes: { id: string; rotulo: string; atual: number; anterior: number; pct: number | null }[];
  totalAtual: number;
  totalAnterior: number;
}

/**
 * Compara dois meses de métricas. Percentual só existe quando o mês
 * anterior tem base maior que zero: sem base, o sistema diz "novo", nunca
 * inventa uma variação. Pura, testável.
 */
export function compararMetricas(atual: { mes: string; metricas: Record<string, number> }, anterior: { mes: string; metricas: Record<string, number> } | null): ComparativoGoogle {
  const variacoes = METRICAS_GOOGLE.map((m) => {
    const a = Math.max(0, Number(atual.metricas[m.id]) || 0);
    const b = anterior ? Math.max(0, Number(anterior.metricas[m.id]) || 0) : 0;
    const pct = anterior && b > 0 ? Math.round(((a - b) / b) * 100) : null;
    return { id: m.id, rotulo: m.rotulo, atual: a, anterior: b, pct };
  });
  const total = (v: { atual: number; anterior: number }[], campo: "atual" | "anterior") => v.reduce((x, y) => x + y[campo], 0);
  return {
    mesAtual: atual.mes,
    mesAnterior: anterior ? anterior.mes : "",
    variacoes,
    totalAtual: total(variacoes, "atual"),
    totalAnterior: total(variacoes, "anterior"),
  };
}
