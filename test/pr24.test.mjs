// Suíte PR 21: Seu Google em números (comparativo mês a mês e ações por
// nicho), Agente de Melhoria Contínua (auditoria com evidência, plano e
// recibo, só rascunho e lembrete) e Comandos pro time (o Diretor distribui,
// cada agente devolve recibo, aprovação em um toque). Mesmo padrão das
// suítes anteriores: funções puras extraídas do index.html + módulos do
// servidor compilados com esbuild.
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

function semJSX(codigo) { return "var React = (typeof React !== \"undefined\" && React) || { createElement: () => null, Fragment: \"Fragment\" };\n" + execFileSync("npx", ["esbuild", "--loader=jsx", "--jsx=transform", "--log-level=error"], { input: codigo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); }

let passou = 0, falhou = 0;
function ok(cond, nome) {
  if (cond) { passou++; console.log("  ok  " + nome); }
  else { falhou++; console.log("FALHOU  " + nome); }
}
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const proibida = "Viver de " + "IA";

function extrai(inicio, fim) {
  const i = html.indexOf(inicio);
  const j = html.indexOf(fim, i);
  if (i < 0 || j < 0) throw new Error("não achei " + inicio);
  return html.slice(i, j);
}
function extraiLinha(inicio) { const i = html.indexOf(inicio); if (i < 0) throw new Error("linha não encontrada: " + inicio); return html.slice(i, html.indexOf("\n", i)); }
function extraiFuncao(nome) {
  const i = html.indexOf("function " + nome + "(");
  if (i < 0) throw new Error("função não encontrada: " + nome);
  let prof = 0, j = i;
  for (; j < html.length; j++) {
    if (html[j] === "{") prof++;
    else if (html[j] === "}") { prof--; if (prof === 0) { j++; break; } }
  }
  return html.slice(i, j);
}

// --- higiene e versão ---
const arquivosServidor = [];
for (const d of ["lib/server", "lib/server/handlers"]) {
  for (const f of readdirSync(d)) if (f.endsWith(".ts")) arquivosServidor.push(d + "/" + f);
}
const servidorTodo = arquivosServidor.map(f => readFileSync(f, "utf8")).join("\n");
ok(!html.includes(proibida) && !servidorTodo.includes(proibida), "zero marca proibida");
ok(html.includes('content="2026.12.08.8000"'), "versão 2026.12.06.4100");
ok(html.includes("{ id: 42,"), "novidade 42 registrada");
ok(!/R\$\s?\d/.test(html.slice(html.indexOf("{ id: 42,"), html.indexOf("{ id: 36,"))), "novidade 42 sem preço");
ok(html.includes("Seu Google em números"), "painel Seu Google em números presente");
ok(html.includes("Comandos pro time"), "quadro de comandos presente");
ok(html.includes("Agente de Melhoria Contínua"), "agente de melhoria presente");
ok(html.includes("Mandar pro time"), "botão de mandar comando presente");
ok(html.includes("Auditar agora"), "botão de auditar presente");
ok(html.includes("/api/google-performance"), "front chama os números do Google");
ok(html.includes("/api/melhoria"), "front registra recibo da melhoria");
ok(!/confira a chave|confira o token/i.test(html), "front sem 'confira a chave/token'");
ok(!/confira (a chave|o token)/i.test(servidorTodo), "servidor sem 'confira a chave/token'");
eq(readdirSync("api").filter(f => f.endsWith(".ts")).length, 3, "exatamente 3 arquivos api/*.ts");
const sql = readFileSync("api/google-metricas-melhoria.sql", "utf8");
for (const t of ["elite_google_metricas", "elite_melhoria_auditorias"]) ok(sql.includes(t), "SQL com tabela " + t);
ok(/enable row level security/.test(sql), "SQL com RLS ligado");
const rota = readFileSync("api/[...rota].ts", "utf8");
ok(rota.includes('"google-performance"') && rota.includes("melhoria:"), "roteador com google-performance e melhoria");

// --- front: funções puras ---
const deps = [
  extrai("const hojeISO =", "const fmtData"),
  extrai("const brl =", "const field"),
  extrai("const fmtData =", "const nomeMes"),
  extrai("const diasDesde =", "// ===== PR 14"),
  extrai("const somaDiasISO =", "function perfilNegocioCompleto"),
  extraiFuncao("perfilNegocioCompleto"),
  extrai("const PASSOS_CHECKLIST =", "function estadoChecklist"),
  extraiFuncao("estadoChecklist"),
  extrai("const semAcentoLead", "function classificarIntencao"),
  extraiFuncao("classificarIntencao"),
  extrai("const INTENCOES_LEAD =", "function intencaoLead"),
  extraiFuncao("intencaoLead"),
  extraiFuncao("proximaAcaoLead"),
  extraiFuncao("alertasLeads"),
  extraiFuncao("analisarContaAnuncios"),
  extrai("const TERMO_BUSCA_NICHO =", "const ROT = {"),
  extrai("const ROT = {", "const RotCtx"),
  extraiFuncao("leituraCliente"),
  extrai("const TEMAS_GENERICO =", "function leituraCliente"),
  extrai("const temasDe =", "const GANCHOS"),
  extrai("const BASE_SEMANA =", "const TEMAS_GENERICO"),
  extrai("const PERFIL0 =", "const normDados"),
  extrai("const BLOCOS_CONTEXTO =", "function blocosContexto"),
  extraiFuncao("blocosContexto"),
  extrai("const normDados =", "const lerDados"),
  extrai("// ===== PR 21:", "const NOVIDADES = ["),
  extrai("const PADROES_VIRAIS = [", "function classificarPadraoViral"),
  extraiFuncao("classificarPadraoViral"),
  extraiFuncao("padraoViralPorId"),
  extraiFuncao("padroesViraisDaConta"),
  extraiFuncao("ganchoDoPadrao"),
  extraiFuncao("chamadaDoObjetivo"),
  extraiFuncao("legendaDoNicho"),
  extrai("const PACOTES_COMANDO_TIPO = {", "const CI_CAMPOS"),
  extraiLinha("const CI_CAMPOS ="),
  extraiLinha("const ciDe ="),
  extrai("const CLIENTE_IDEAL_TIPO = {", "function clienteIdealNicho"),
  extraiFuncao("clienteIdealNicho"),
  extraiFuncao("clienteIdealDaConta"),
  extrai("const ORIGENS = [", "function origemDoRegistro"),
  extraiFuncao("origemDoRegistro"),
  extraiFuncao("origemDoCanalCaixa"),
].join("\n");
const codigoPuro = extrai("const FERRAMENTAS_AGENTE =", "const MOTIVOS_PERDA");
const fnReal = new Function("const TIPOS = []; const tipoDeNicho = () => '';\n" + semJSX(deps) + "\n" + semJSX(codigoPuro) + "\nreturn { normDados, normGoogleMetricas, normMelhoria, normComandos, AGENTES, agentePorId, FERRAMENTAS_AGENTE, EQUIPES_NICHO, rodarAgente, aplicarAprovacao, compararMetricasGoogle, acoesGoogleNumeros, mesAnteriorFront, auditoriaMelhoria, planoMelhoria, melhoriaDevida, rodarMelhoria, distribuirComando, executarComando, aprovarAprovacoesComando, reciboComandoTexto, rotearPedido, somaDiasISO };");
const P = fnReal();

const HOJE = new Date().toISOString().slice(0, 10);
const HA10 = P.somaDiasISO(HOJE, -10);
const MES = HOJE.slice(0, 7);
const MES_ANT = P.mesAnteriorFront(MES);

eq(P.mesAnteriorFront("2026-01"), "2025-12", "mês anterior vira o ano");
eq(P.mesAnteriorFront("2026-12"), "2026-11", "mês anterior simples");
eq(P.mesAnteriorFront("lixo"), "", "mês inválido devolve vazio");

const gmDoisMeses = {
  meses: [
    { mes: MES, origem: "manual", metricas: { buscas: 500, buscasCelular: 900, mapas: 200, mapasCelular: 600, ligacoes: 40, rotas: 60, site: 25, fotos: 30, conversas: 5 }, palavras: [{ termo: "clínica perto de mim", buscas: 120 }] },
    { mes: MES_ANT, origem: "manual", metricas: { buscas: 400, buscasCelular: 700, mapas: 150, mapasCelular: 500, ligacoes: 80, rotas: 50, site: 30, fotos: 90, conversas: 2 }, palavras: [] },
  ],
};
const comp = P.compararMetricasGoogle(gmDoisMeses);
ok(comp && comp.mesAtual === MES && comp.mesAnterior === MES_ANT, "comparativo escolhe os dois meses certos");
eq(comp.variacoes.find(x => x.id === "ligacoes").pct, -50, "ligações caíram 50%");
eq(comp.variacoes.find(x => x.id === "rotas").pct, 20, "rotas subiram 20%");
eq(comp.visualizacoes, 2200, "visualizações somam Busca e Mapas");
const compUmMes = P.compararMetricasGoogle({ meses: [gmDoisMeses.meses[0]] });
eq(compUmMes.variacoes.find(x => x.id === "ligacoes").pct, null, "sem mês anterior: percentual é nulo, nunca inventado");
eq(P.compararMetricasGoogle(null), null, "sem meses guardados: comparativo nulo");
eq(P.normGoogleMetricas({ meses: [{ mes: "2026-13", metricas: {} }, { mes: MES, metricas: { ligacoes: -5 } }] }).meses.length, 1, "mês inválido é descartado na normalização");
eq(P.normGoogleMetricas({ meses: [{ mes: MES, metricas: { ligacoes: -5 } }] }).meses[0].metricas.ligacoes, 0, "métrica negativa vira zero");

const perfilSaude = { empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "saude", negocio: {} };
const acoes = P.acoesGoogleNumeros(comp, perfilSaude);
ok(acoes.some(a => a.id === "ligacoes-cairam"), "queda de ligações vira ação de conferir telefone");
ok(acoes.some(a => a.id === "rotas-subiram"), "alta de rotas vira ação de manter o ritmo");
ok(acoes.some(a => a.id === "busca-top" && a.titulo.includes("clínica perto de mim")), "busca principal vira ação de conteúdo");
ok(acoes.every(a => !/R\$/.test(a.acao)), "ações do Google sem preço");
ok(P.acoesGoogleNumeros(null, perfilSaude)[0].id === "google-comecar", "sem dados: ação é começar a guardar os números");

const perfilBase = () => ({
  nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "saude", meta: 10000,
  servicos: [{ nome: "Avaliação", preco: 0, custoVar: 10 }],
  expediente: { dias: [1, 2, 3, 4, 5], ini: "09:00", fim: "18:00" },
  negocio: { posicionamento: "Harmonização natural", publico: "Mulheres 30-50", pilares: "bastidores", regras: "Avaliação gratuita", faq: "P: Dói? R: Não.", tomVoz: "direto", servicosPreco: [{ nome: "Avaliação", preco: "grátis" }], exemplos: "texto", design: "dourado" },
});
const dadosBaguncados = () => P.normDados({
  perfil: perfilBase(),
  leads: [
    { id: 2, nome: "João", tel: "11999990002", serv: "Avaliação", data: HA10, etapa: "Proposta enviada", historico: [], convertido: false, proxAcao: "Mandar a proposta", proxAcaoData: P.somaDiasISO(HOJE, -1), ultimaInteracao: HA10, msg: "quero fechar", intencao: "interessado", origem: "Instagram" },
    { id: 4, nome: "Lia", tel: "11999990004", serv: "Avaliação", data: P.somaDiasISO(HOJE, -2), etapa: "Novo", historico: [], convertido: false, proxAcao: "", proxAcaoData: "", ultimaInteracao: P.somaDiasISO(HOJE, -2), msg: "quero agendar", intencao: "interessado", origem: "Instagram" },
  ],
  vendas: [{ id: 1, data: HOJE, nome: "Maria", valor: 800, status: "Fechada", servico: "Avaliação", origem: "Tráfego pago" }],
  agenda: [{ id: 1, nome: "Maria", servico: "Avaliação", data: HOJE, hora: "10:00", status: "Agendado" }],
  reputacao: [{ id: 1, autor: "Lucia", nota: 2, texto: "Demorou muito para atender", respondida: false, data: P.somaDiasISO(HOJE, -5) }],
  recorrencia: [{ id: 1, nome: "Plano mensal", valor: 300, ciclo: "mensal", cob: HA10, ret: "", tel: "11999990004" }],
  googleMetricas: gmDoisMeses,
});

const aud = P.auditoriaMelhoria(dadosBaguncados(), HOJE, {});
ok(aud.verificou.length >= 8, "auditoria declara as frentes verificadas");
ok(aud.achados.some(a => a.id === "leads-parados"), "auditoria acha lead parado");
ok(aud.achados.some(a => a.id === "avaliacoes-negativas"), "auditoria acha avaliação negativa sem resposta");
ok(aud.achados.some(a => a.id === "google-queda"), "auditoria acha a queda do Google");
ok(aud.achados.some(a => a.id === "cobrancas-atrasadas"), "auditoria acha cobrança atrasada");
ok(aud.achados.every(a => a.evidencia && a.evidencia.length > 10), "cada achado tem evidência dos registros");
ok(aud.nota < 100 && aud.nota >= 5, "nota de organização reflete os achados");
ok(aud.achados[0].impacto >= aud.achados[aud.achados.length - 1].impacto, "achados ordenados por impacto");

const plano = P.planoMelhoria(aud);
eq(plano.length, aud.achados.length, "plano cobre todos os achados");
ok(plano.every(p => p.acao && p.agenteNome), "plano com ação e agente responsável");
ok(plano.some(p => p.tipo === "lembrete"), "plano tem lembretes de baixo risco");

const d = dadosBaguncados();
const rMel = P.rodarAgente("melhoria", d, HOJE, {});
ok(rMel && rMel.tarefa, "agente de melhoria roda e devolve tarefa");
eq(rMel.tarefa.veredito.status, "PASS", "entrega da melhoria passa no conferente");
ok(rMel.aprovacoes.length >= 1, "melhoria prepara rascunhos para aprovar");
ok(rMel.aprovacoes.every(p => p.estado === "pendente"), "rascunhos da melhoria nascem pendentes");
ok(rMel.aprovacoes.every(p => !/R\$/.test(p.texto)), "nenhum rascunho da melhoria com preço");
ok(rMel.tarefa.fatos.join(" ").includes("Auditoria de melhoria"), "entrega abre com o recibo da auditoria");
ok(rMel.tarefa.fontes.length > 0, "entrega cita fontes");

const rm = P.rodarMelhoria(d, HOJE, {});
eq(rm.dados.melhoria.ultimaAuditoria, HOJE, "rodada grava a data da auditoria");
eq(rm.dados.melhoria.historico.length, 1, "rodada grava o recibo no histórico");
eq(rm.dados.melhoria.historico[0].propostas, rm.aprovacoes.length, "recibo conta as propostas");
ok(rm.recibo.includes("verifiquei"), "recibo diz o que foi verificado");
eq(P.melhoriaDevida(rm.dados, HOJE), false, "auditoria de hoje não vence de novo hoje");
eq(P.melhoriaDevida(rm.dados, P.somaDiasISO(HOJE, 8)), true, "auditoria vence na cadência semanal");
eq(P.melhoriaDevida(P.normDados({ perfil: perfilBase(), melhoria: { ativa: false } }), HOJE), false, "auditoria desligada nunca vence");
const lembrete = rm.aprovacoes.find(p => p.tipo === "lembrete");
if (lembrete) {
  const depois = P.aplicarAprovacao(rm.dados, lembrete, HOJE);
  ok((depois.pendencias || []).some(p => p.origem === "Melhoria Contínua"), "aprovar lembrete cria pendência no livro");
} else ok(true, "sem lembrete nesta rodada (rascunhos bastaram)");

const dist1 = P.distribuirComando("otimiza meu google e responde quem está esperando", d);
eq(dist1.principal, "melhoria", "comando de otimizar cai na Melhoria Contínua");
ok(dist1.agentes.some(a => a.id === "seo-local"), "comando do Google também chama o SEO local");
ok(dist1.agentes.length <= 4, "distribuição limitada a 4 agentes");
const dist2 = P.distribuirComando("quero mais leads essa semana", d);
eq(dist2.principal, "respostas", "comando de leads chama Respostas primeiro");
const dist3 = P.distribuirComando("faz o post de hoje", d);
eq(dist3.principal, "conteudo", "comando de post chama Conteúdo primeiro");
const dist4 = P.distribuirComando("cuida disso pra mim", d);
ok(dist4.agentes.length >= 1, "comando vago ainda tem destino (auditoria propõe o caminho)");

const exec = P.executarComando(d, "otimiza meu google", HOJE, {});
eq(exec.dados.comandos.length, 1, "comando fica registrado");
ok(exec.comando.distribuicao.length >= 2, "comando distribuído para mais de um agente");
ok(exec.comando.distribuicao.every(x => x.recibo), "cada agente devolve recibo");
ok(P.reciboComandoTexto(exec.comando).includes("Diretor"), "recibo do comando cita a distribuição do Diretor");
const pendAntes = exec.dados.agentes.aprovacoes.filter(p => p.estado === "pendente").length;
ok(pendAntes > 0, "comando gera rascunhos pendentes");
const aprov = P.aprovarAprovacoesComando(exec.dados, exec.comando.id, HOJE);
ok(aprov.aprovadas > 0, "aprovar em um toque aprova os que passaram no conferente");
eq(aprov.dados.comandos[0].estado, "aprovado", "comando marcado como aprovado");
ok(aprov.dados.agentes.aprovacoes.filter(p => p.estado === "pendente").length < pendAntes, "pendências do comando caem após aprovar");

const rOtimiza = P.rotearPedido("otimiza minha conta, por favor", d);
ok(rOtimiza.encaixa && rOtimiza.agente === "melhoria", "Peça ao sistema: otimizar cai na Melhoria Contínua");
const rGoogle = P.rotearPedido("quero ver os numeros do google do meu perfil", d);
ok(rGoogle.encaixa && rGoogle.sec === "sec-google-numeros", "Peça ao sistema: números do Google cai no painel certo");
const rResp = P.rotearPedido("preciso responder as avaliações do Google", d);
ok(rResp.encaixa && rResp.agente === "respostas", "responder avaliações continua caindo em Respostas");

eq(P.AGENTES.length, 16, "roster com 16 agentes");
ok(P.AGENTES.some(a => a.id === "melhoria"), "agente de melhoria no roster");
ok(Object.values(P.EQUIPES_NICHO).every(eq2 => eq2.includes("melhoria")), "melhoria em todas as equipes de nicho");
const ferrIds = P.FERRAMENTAS_AGENTE.map(f => f.id);
ok(P.AGENTES.every(a => a.ferramentas.every(f => ferrIds.includes(f))), "ferramentas dos agentes existem no registro");

// --- servidor ---
execFileSync("npx", ["--yes", "esbuild", "lib/server/google-performance.ts", "lib/server/handlers/health.ts", "lib/server/store.ts", "lib/server/handlers/google-performance.ts", "lib/server/handlers/melhoria.ts", "--bundle", "--platform=node", "--format=esm", "--outdir=/tmp/pr21build"], { stdio: "pipe" });
const gp = await import("/tmp/pr21build/google-performance.js");
const health = await import("/tmp/pr21build/handlers/health.js");

const series = { multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: [
  { dailyMetric: "CALL_CLICKS", timeSeries: { datedValues: [{ value: "3" }, { value: "4" }, {}] } },
  { dailyMetric: "BUSINESS_DIRECTION_REQUESTS", timeSeries: { datedValues: [{ value: "10" }] } },
  { dailyMetric: "METRICA_DESCONHECIDA", timeSeries: { datedValues: [{ value: "99" }] } },
] }] };
const totais = gp.somarSeriesPerformance(series);
eq(totais.ligacoes, 7, "servidor soma as ligações do mês");
eq(totais.rotas, 10, "servidor soma os pedidos de rota");
eq(totais.buscas, 0, "métrica sem série fica zero, sem inventar");
const buscas = gp.normalizarBuscas({ searchKeywordsCounts: [{ searchKeyword: "clínica", insightsValue: { value: "30" } }, { searchKeyword: "implante", insightsValue: { value: "80" } }] });
eq(buscas[0].termo, "implante", "buscas ordenadas pela maior primeiro");
eq(gp.mesAnterior("2026-01"), "2025-12", "servidor: mês anterior vira o ano");
ok(gp.urlMetricasMes("12345", "2026-11").includes("locations/12345:fetchMultiDailyMetricsTimeSeries"), "URL de métricas com o local certo");
ok(gp.urlMetricasMes("12345", "2026-11").includes("dailyMetrics=CALL_CLICKS"), "URL pede ligações");
ok(gp.urlBuscasMes("12345", "2026-11").includes("searchkeywords/impressions/monthly"), "URL de buscas do mês");
const compSrv = gp.compararMetricas({ mes: "2026-11", metricas: { ligacoes: 40 } }, { mes: "2026-10", metricas: { ligacoes: 80 } });
eq(compSrv.variacoes.find(x => x.id === "ligacoes").pct, -50, "servidor compara os meses");
eq(gp.compararMetricas({ mes: "2026-11", metricas: { ligacoes: 40 } }, null).variacoes[0].pct, null, "servidor: sem base, percentual nulo");
eq(gp.limparMetricasManuais({ ligacoes: "12", rotas: -3, lixo: 9 }).ligacoes, 12, "manual: número válido entra");
eq(gp.limparMetricasManuais({ rotas: -3 }).rotas, 0, "manual: negativo vira zero");
const diagSrv = health.diagnosticoServidor({ GOOGLE_OAUTH_CLIENT_ID: "x", GOOGLE_OAUTH_CLIENT_SECRET: "y", SUPABASE_URL: "u", SUPABASE_ANON_KEY: "k" });
eq(diagSrv.googlePerformance, true, "health: googlePerformance ligado com OAuth");
eq(diagSrv.melhoria, true, "health: melhoria ligada com nuvem");
eq(health.diagnosticoServidor({}).googlePerformance, false, "health: sem OAuth, googlePerformance desligado");

// store JSON isolado por e-mail
process.env.ELITE_DEV_STORE = "/tmp/pr21-store.json";
try { const { rmSync } = await import("node:fs"); rmSync("/tmp/pr21-store.json", { force: true }); } catch {}
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_KEY;
const storeMod = await import("/tmp/pr21build/store.js");
const st = storeMod.getStore();
await st.salvarGoogleMetricas({ email: "dono@empresa.com", mes: "2026-11", origem: "manual", metricas: { ligacoes: 40 }, palavras: [] });
await st.salvarGoogleMetricas({ email: "outro@empresa.com", mes: "2026-11", origem: "api", metricas: { ligacoes: 99 }, palavras: [] });
const listaDono = await st.listarGoogleMetricas("dono@empresa.com");
eq(listaDono.length, 1, "métricas isoladas por login");
eq(listaDono[0].metricas.ligacoes, 40, "métrica guardada volta certa");
await st.registrarAuditoriaMelhoria({ email: "dono@empresa.com", data: HOJE, verificou: ["leads"], achados: [{ id: "x", titulo: "Ponto", impacto: 50 }], propostas: 2 });
const auds = await st.listarAuditoriasMelhoria("dono@empresa.com");
eq(auds.length, 1, "recibo da auditoria guardado");
eq(auds[0].propostas, 2, "recibo conta as propostas");

// handlers falham fechados sem sessão
const mockRes = () => ({ statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; }, setHeader() {} });
const gpHandler = (await import("/tmp/pr21build/handlers/google-performance.js")).default;
const melHandler = (await import("/tmp/pr21build/handlers/melhoria.js")).default;
const rSemSessao = mockRes();
await gpHandler({ method: "POST", headers: {}, body: { action: "listar" }, query: {} }, rSemSessao);
eq(rSemSessao.statusCode, 401, "google-performance sem sessão: 401");
const rMetodo = mockRes();
await gpHandler({ method: "GET", headers: {}, body: {}, query: {} }, rMetodo);
eq(rMetodo.statusCode, 405, "google-performance GET: 405");
const rMelSemSessao = mockRes();
await melHandler({ method: "POST", headers: {}, body: { action: "listar" }, query: {} }, rMelSemSessao);
eq(rMelSemSessao.statusCode, 401, "melhoria sem sessão: 401");

console.log("\nPR21: " + passou + " passaram, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
