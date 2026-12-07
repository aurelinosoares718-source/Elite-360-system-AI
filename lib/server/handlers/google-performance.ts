/**
 * POST /api/google-performance — "Seu Google em números" (sessão).
 * Ações:
 * - { action: "resumo", mes?, locationId?, token? } — tenta ler o mês e o
 *   mês anterior direto da Business Profile Performance API com a conta
 *   Google conectada por OAuth (a mesma das avaliações; o token fica só no
 *   servidor). Sem conexão, sem perfil escolhido ou sem liberação da API
 *   pelo Google, devolve o modo guiado com os meses já guardados e o
 *   caminho para lançar os números do painel do Google. Nunca inventa
 *   número: sem leitura, o retorno diz que não leu.
 * - { action: "salvar-manual", mes, metricas, palavras } — guarda os
 *   números que a pessoa copiou do painel do Google, isolados por login.
 * - { action: "listar" } — meses guardados + comparativo dos dois últimos.
 * Só leitura no Google: este endpoint nunca escreve no perfil da empresa.
 */
import { usuarioDaSessao } from "../auth";
import { resolverTokenGoogle } from "../google";
import { compararMetricas, limparBuscasManuais, limparMetricasManuais, mesAnterior, mesValido, normalizarBuscas, somarSeriesPerformance, urlBuscasMes, urlMetricasMes } from "../google-performance";
import type { Req, Res } from "../http";
import { getStore, type GoogleMetricasMes } from "../store";

const mesDeHoje = () => new Date().toISOString().slice(0, 7);

function comparativoDosSalvos(salvos: GoogleMetricasMes[]) {
  if (!salvos.length) return null;
  const atual = salvos[0];
  const anterior = salvos.find((s) => s.mes === mesAnterior(atual.mes)) || salvos[1] || null;
  return compararMetricas({ mes: atual.mes, metricas: atual.metricas }, anterior ? { mes: anterior.mes, metricas: anterior.metricas } : null);
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = String(u.email || "").toLowerCase();
    const st = getStore();
    const action = String(req.body?.action || "");

    if (action === "listar") {
      const salvos = await st.listarGoogleMetricas(email).catch(() => [] as GoogleMetricasMes[]);
      return res.status(200).json({ ok: true, salvos, comparativo: comparativoDosSalvos(salvos) });
    }

    if (action === "salvar-manual") {
      const mes = String(req.body?.mes || "").trim();
      if (!mesValido(mes)) return res.status(400).json({ error: "informe o mês dos números (ex.: 2026-11)" });
      if (mes > mesDeHoje()) return res.status(400).json({ error: "esse mês ainda não aconteceu: lance os números de um mês já fechado ou do mês atual" });
      const registro: GoogleMetricasMes = { email, mes, origem: "manual", metricas: limparMetricasManuais(req.body?.metricas), palavras: limparBuscasManuais(req.body?.palavras) };
      await st.salvarGoogleMetricas(registro);
      const salvos = await st.listarGoogleMetricas(email).catch(() => [registro]);
      return res.status(200).json({ ok: true, salvos, comparativo: comparativoDosSalvos(salvos), mensagem: "Números de " + mes + " guardados. O sistema já compara com o mês anterior e diz o que fazer com eles." });
    }

    if (action === "resumo") {
      const mes = mesValido(String(req.body?.mes || "")) ? String(req.body.mes) : mesDeHoje();
      const salvosAntes = await st.listarGoogleMetricas(email).catch(() => [] as GoogleMetricasMes[]);
      const guiado = (motivo: string) => res.status(200).json({ ok: true, modo: "guiado", motivo, salvos: salvosAntes, comparativo: comparativoDosSalvos(salvosAntes) });
      const token = await resolverTokenGoogle(email, req.body?.token).catch(() => null);
      if (!token) return guiado("Conecte a conta Google (botão Conectar Google, sem senha e sem chave para colar) para o sistema ler os números direto do seu perfil. Enquanto isso, lance abaixo os números do painel do Google: a comparação entre os meses funciona do mesmo jeito.");
      let locationId = String(req.body?.locationId || "").trim();
      if (!locationId) {
        const local = await st.obterGoogleLocal(email).catch(() => null);
        locationId = local ? local.locationId : "";
      }
      if (!locationId) return guiado("Escolha o perfil da empresa (Conectar Google, depois Procurar meus perfis) para o sistema saber de qual perfil ler os números. Enquanto isso, lance os números do painel do Google aqui embaixo.");
      const lerMes = async (m: string) => {
        const r = await fetch(urlMetricasMes(locationId, m), { headers: { Authorization: "Bearer " + token } });
        const j: any = await r.json().catch(() => ({}));
        if (!r.ok) return { ok: false, erro: String((j.error && j.error.message) || "") };
        const rb = await fetch(urlBuscasMes(locationId, m), { headers: { Authorization: "Bearer " + token } });
        const jb: any = await rb.json().catch(() => ({}));
        return { ok: true, metricas: somarSeriesPerformance(j), palavras: rb.ok ? normalizarBuscas(jb) : [] as { termo: string; buscas: number }[] };
      };
      const atual = await lerMes(mes);
      if (!atual.ok) return guiado("O Google ainda não liberou a leitura dos números para esta conexão. Nada foi inventado: lance abaixo os números do painel do Google e a comparação funciona do mesmo jeito. Quando a liberação sair, a leitura passa a ser automática.");
      const antMes = mesAnterior(mes);
      const anterior = antMes ? await lerMes(antMes) : { ok: false };
      await st.salvarGoogleMetricas({ email, mes, origem: "api", metricas: atual.metricas || {}, palavras: atual.palavras || [] }).catch(() => {});
      if (anterior.ok && antMes) await st.salvarGoogleMetricas({ email, mes: antMes, origem: "api", metricas: (anterior as any).metricas || {}, palavras: (anterior as any).palavras || [] }).catch(() => {});
      const salvos = await st.listarGoogleMetricas(email).catch(() => salvosAntes);
      return res.status(200).json({ ok: true, modo: "api", salvos, comparativo: comparativoDosSalvos(salvos), mensagem: "Números lidos direto do seu perfil no Google." });
    }

    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(503).json({ error: "google_numeros_indisponivel" });
  }
}
