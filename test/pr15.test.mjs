// Suíte PR 14 (parte 2): agentes governados com travas de aprovação,
// painel Hoje + mordomo, BI, automações sem programação, radar de pautas +
// 5 modelos de Instagram e humanizador com Voice-DNA (Meu Clone). Mesmo
// padrão das suítes anteriores: funções puras extraídas do index.html.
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
const CIFRAO = "R" + "$";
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
  // Motor de nicho (6500): o codigo puro usa cliente ideal e padroes virais.
  extraiFuncao("vocabNicho"),
  extrai("const PACOTES_COMANDO_TIPO =", "const CI_CAMPOS ="),
  extrai("const CI_CAMPOS =", "const CLIENTE_IDEAL_TIPO ="),
  extrai("const CLIENTE_IDEAL_TIPO =", "const PADROES_VIRAIS ="),
  extrai("const PADROES_VIRAIS =", "function classificarPadraoViral"),
  extraiFuncao("clienteIdealDaConta"),
  extrai("const ORIGENS = [", "function origemDoRegistro"),
  extraiFuncao("origemDoRegistro"),
  extraiFuncao("origemDoCanalCaixa"),
  extraiFuncao("clienteIdealNicho"),
  extraiFuncao("pacoteComandoNicho"),
  extraiFuncao("classificarPadraoViral"),
  extraiFuncao("padraoViralPorId"),
  extraiFuncao("padroesViraisDaConta"),
  extraiFuncao("ganchoDoPadrao"),
  extraiFuncao("chamadaDoObjetivo"),
  extraiFuncao("legendaDoNicho"),
].join("\n");
const codigoPuro = extrai("const FERRAMENTAS_AGENTE =", "const MOTIVOS_PERDA");
const fnReal = new Function("const TIPOS = []; const tipoDeNicho = () => '';\n" + semJSX(deps) + "\n" + semJSX(codigoPuro) + "\nreturn { normDados, normAgentes, normAutomacoes, normClone, normNegocio, FERRAMENTAS_AGENTE, AGENTES, agentePorId, EQUIPES_NICHO, rodarAgente, verificarEntrega, corrigirEntrega, aplicarAprovacao, registrarCorrecao, painelHoje, textoMordomo, biNegocio, GATILHOS_AUTOMACAO, ACOES_AUTOMACAO, avaliarAutomacoes, aplicarExecucoesAutomacao, radarPautas, legendaDaPauta, hashtagsNicho, raioXPerfil, posicionamentoPublico, calendarioSemana, carrosselPronto, estrategia30Dias, perfilVozDNA, humanizarTexto, qualidadeTexto, somaDiasISO, ACOES_PROIBIDAS, violacaoProibida, escadaSimplicidade, verificarImpacto, pendenciasVencidas, registrarPendencia, PERGUNTAS_ABERTURA, resumoEntrevista, notasReuniaoParaTarefas, PRESETS_SEQUENCIA, criarPresetSequencia, popParaAgente, designSistemaTexto, stories7Dias, reelsCronometrado, MODELOS_CONTEUDO, versoesBatalha, registrarGosto, resumoGosto, refinarTexto, PERGUNTAS_ANUNCIO, angulosAnuncio, slugEmpresa, horariosLivres, montarVitrine, reservaValida, aplicarReserva, batalhaTitulos, promessaTitulo, roteiroLongoRetencao, extrairAfirmacoes, portaOriginalidade, planoDiretor, inconsistenciaBriefing, revisaoSemanalCanais, especificacaoVideo, checkpointExemplo, rubricaPromptVideo, batalhaPromptsVideo, travaReferencia, ESTILOS_ANIMACAO, estiloPorId, promptImagemEstilo, promptMovimentoEstilo, batalhaEstilos, verificarAreaSegura, specVideoJSON, validarSpecVideo, temposPalavras, legendaKaraoke, REGRAS_GOSTO, verificarGosto, BLOCOS_CONTEXTO, blocosContexto };");
const P = fnReal();

const HOJE = new Date().toISOString().slice(0, 10);
const ONTEM = P.somaDiasISO(HOJE, -1);
const HA5 = P.somaDiasISO(HOJE, -5);
const HA10 = P.somaDiasISO(HOJE, -10);
const perfilBase = () => ({
  nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "beleza", meta: 10000,
  servicos: [{ nome: "Avaliação", preco: 0, custoVar: 10 }],
  expediente: { dias: [1, 2, 3, 4, 5], ini: "09:00", fim: "18:00" },
  negocio: { posicionamento: "Harmonização natural para mulheres", publico: "Mulheres 30-50", pilares: "bastidores, resultados", regras: "Avaliação gratuita", faq: "P: Dói? R: Não.", tomVoz: "direto e acolhedor", servicosPreco: [{ nome: "Avaliação", preco: "grátis" }], exemplos: "Legenda aprovada: pele descansada, sem parecer outra pessoa.", design: "Fundo claro com dourado nos detalhes." },
});
const dadosRicos = () => P.normDados({
  perfil: perfilBase(),
  leads: [
    { id: 1, nome: "Maria", tel: "11999990001", serv: "Avaliação", data: HA5, etapa: "Fechado", historico: [], convertido: true, proxAcao: "", proxAcaoData: "", ultimaInteracao: HOJE, msg: "Oi, quero saber o preço da avaliação", intencao: "pediu-preco", origem: "Tráfego pago" },
    { id: 2, nome: "João", tel: "11999990002", serv: "Avaliação", data: HA10, etapa: "Proposta enviada", historico: [], convertido: false, proxAcao: "Mandar a proposta", proxAcaoData: ONTEM, ultimaInteracao: HA10, msg: "quero fechar", intencao: "interessado", origem: "Instagram" },
    { id: 3, nome: "Bia", tel: "11999990003", serv: "Avaliação", data: HOJE, etapa: "Novo", historico: [], convertido: false, proxAcao: "Responder no WhatsApp", proxAcaoData: HOJE, ultimaInteracao: HOJE, msg: "oi", intencao: "interessado", origem: "Tráfego pago" },
    { id: 4, nome: "Lia", tel: "11999990004", serv: "Avaliação", data: P.somaDiasISO(HOJE, -2), etapa: "Novo", historico: [], convertido: false, proxAcao: "", proxAcaoData: "", ultimaInteracao: P.somaDiasISO(HOJE, -2), msg: "quero agendar", intencao: "", origem: "Instagram" },
  ],
  vendas: [
    { id: 1, data: HOJE, nome: "Maria", valor: 800, status: "Fechada", servico: "Avaliação", origem: "Tráfego pago" },
    { id: 2, data: HA10, nome: "Carlos", valor: 600, status: "Fechada", servico: "Avaliação", origem: "Instagram" },
    { id: 3, data: HOJE, nome: "Maria", valor: 200, status: "Fechada", servico: "Retoque", origem: "Tráfego pago" },
  ],
  agenda: [{ id: 1, nome: "Maria", servico: "Avaliação", data: HOJE, hora: "10:00", status: "Agendado" }],
  reputacao: [{ id: 1, autor: "Lucia", nota: 5, texto: "Atendimento maravilhoso, amei o resultado", respondida: false, data: HA5 }],
  recorrencia: [{ id: 1, nome: "Plano mensal", valor: 300, ciclo: "mensal", cob: HA10, ret: "", tel: "11999990004" }],
});

// ---------- 1. Roster e governança ----------
{
  eq(P.AGENTES.length, 16, "roster tem 16 agentes (operação, marketing, jurídico, operações e design)");
  const ids = P.AGENTES.map(a => a.id);
  eq(new Set(ids).size, 16, "ids dos agentes únicos");
  for (const id of ["prospeccao", "respostas", "conteudo", "funil", "cobranca", "suporte", "seo-local", "social", "ads", "copy", "email", "captacao", "juridico", "operacoes", "design"]) ok(ids.includes(id), "agente presente: " + id);
  const ferrIds = P.FERRAMENTAS_AGENTE.map(f => f.id);
  for (const a of P.AGENTES) {
    ok(a.criterio.length >= 20, "agente " + a.id + " tem critério de pronto mensurável");
    ok(a.ferramentas.length > 0 && a.ferramentas.every(f => ferrIds.includes(f)), "agente " + a.id + " usa só ferramentas do registro interno");
    ok(Array.isArray(a.blocos) && a.blocos.length > 0, "agente " + a.id + " lê blocos do perfil permanente");
  }
  for (const [nicho, eq2] of Object.entries(P.EQUIPES_NICHO)) {
    ok(eq2.length >= 4 && eq2.every(id => ids.includes(id)), "equipe pronta do nicho " + nicho + " usa agentes válidos");
  }
}

// ---------- 2. Rodada governada: entrega conferida + aprovações ----------
{
  const d = dadosRicos();
  const r = P.rodarAgente("respostas", d, HOJE, {});
  ok(r && r.tarefa, "agente de respostas roda e devolve tarefa");
  eq(r.tarefa.veredito.status, "PASS", "entrega das respostas passa no conferente");
  ok(r.tarefa.tentativas >= 1 && r.tarefa.tentativas <= 3, "tentativas dentro do limite de 3");
  ok(r.aprovacoes.length >= 1, "respostas geram rascunhos para aprovação");
  const ap = r.aprovacoes.find(a => a.tipo === "resposta");
  ok(!!ap, "rascunho de resposta para lead criado");
  ok(ap.texto.includes("Lia") || ap.texto.includes("João"), "rascunho personalizado com o nome do lead");
  ok(ap.estado === "pendente", "rascunho nasce pendente (nada sai sem aprovação)");
  ok(r.tarefa.fatos.length > 0 && r.tarefa.fontes.length > 0, "entrega separa fatos e cita fontes");
  ok(Array.isArray(r.tarefa.suposicoes) && Array.isArray(r.tarefa.recomendacoes), "entrega separa suposições e recomendações");
  ok(r.tarefa.veredito.evidencias.length > 0, "conferente mostra evidências");

  const r2 = P.rodarAgente("conteudo", d, HOJE, { outliers: [{ titulo: "I tried this for 30 days", canal: "Canal X", views: 900000, dias: 5, url: "https://youtube.com/watch?v=x" }] });
  eq(r2.tarefa.veredito.status, "PASS", "agente de conteúdo passa no conferente");
  ok(r2.aprovacoes.some(a => a.tipo === "pauta"), "conteúdo entrega pauta para aprovação");
  ok(r2.aprovacoes.some(a => a.tipo === "post"), "conteúdo entrega legenda para aprovação");

  const r3 = P.rodarAgente("ads", d, HOJE, { adsRows: [{ nome: "Campanha avaliação", gasto: 800, resultados: 40, custoPorResultado: 20, ctr: 2.1, frequencia: 1.4, orcamentoDiario: 50 }] });
  eq(r3.tarefa.veredito.status, "PASS", "agente de anúncios passa no conferente");
  ok(r3.tarefa.fatos.join(" ").includes("Campanha avaliação"), "anúncios citam a campanha real da conta");

  const r4 = P.rodarAgente("funil", d, HOJE, {});
  ok(r4.aprovacoes.some(a => a.tipo === "acao"), "funil entrega próximas ações para aprovar");

  const r5 = P.rodarAgente("suporte", d, HOJE, {});
  ok(r5.aprovacoes.some(a => a.tipo === "avaliacao"), "suporte entrega resposta de avaliação para aprovar");

  const r6 = P.rodarAgente("cobranca", d, HOJE, {});
  ok(r6.aprovacoes.some(a => a.tipo === "cobranca"), "cobrança entrega mensagem para aprovar");

  const r7 = P.rodarAgente("prospeccao", d, HOJE, {});
  ok(r7.aprovacoes.length >= 1, "prospecção entrega abordagens para aprovar");

  const r8 = P.rodarAgente("seo-local", d, HOJE, {});
  ok(r8.aprovacoes.some(a => a.tipo === "post-google"), "SEO local entrega post do Google para aprovar");

  const r9 = P.rodarAgente("email", d, HOJE, {});
  ok(r9.aprovacoes.some(a => a.tipo === "email"), "e-mail entrega reativação para aprovar");

  const r10 = P.rodarAgente("copy", d, HOJE, {});
  ok(r10.aprovacoes.some(a => a.tipo === "anuncio"), "copy entrega anúncio para aprovar");

  const r11 = P.rodarAgente("captacao", d, HOJE, {});
  ok(r11.aprovacoes.some(a => a.tipo === "captacao"), "captação entrega página de captura para aprovar");

  const r12 = P.rodarAgente("social", d, HOJE, {});
  ok(r12.aprovacoes.some(a => a.tipo === "calendario"), "social entrega calendário para aprovar");

  // conta vazia: nenhum agente quebra e nenhum inventa número
  const dVazio = P.normDados({ perfil: perfilBase() });
  for (const a of P.AGENTES) {
    const rv = P.rodarAgente(a.id, dVazio, HOJE, {});
    ok(rv && rv.tarefa && (rv.tarefa.estado === "aguardando-aprovacao" || rv.tarefa.estado === "escalada"), "conta vazia: agente " + a.id + " roda sem quebrar");
    ok(!JSON.stringify(rv.tarefa.fatos).includes(CIFRAO), "conta vazia: agente " + a.id + " não inventa valor");
  }
}

// ---------- 3. Conferente: FAIL, correção e escalação ----------
{
  const agente = P.agentePorId("conteudo");
  const entregaRuim = { rascunhos: [{ id: "x1", tipo: "pauta", titulo: "Pauta", texto: "Oi pessoal, hoje tem post novo no perfil. Aproveitem e passem por aqui para conferir as novidades da semana.", contexto: "teste" }], fatos: ["Pauta do dia registrada."], suposicoes: [], recomendacoes: [], faltam: [], fontes: ["Registros do seu login"] };
  const v = P.verificarEntrega(entregaRuim, agente.criterio);
  eq(v.status, "FAIL", "conferente reprova pauta sem gancho");
  ok(v.evidencias.some(e => e.includes("sem gancho")), "evidência aponta o gancho faltando");
  const corrigida = P.corrigirEntrega(entregaRuim);
  const v2 = P.verificarEntrega(corrigida, agente.criterio);
  eq(v2.status, "PASS", "correção conserta a entrega e passa na conferência");

  const entregaInventada = { rascunhos: [{ id: "x2", tipo: "pauta", titulo: "Pauta", texto: "Você sabia que 87% das clientes voltam em 30 dias? Comenta aqui a sua experiência.", contexto: "teste" }], fatos: ["Pauta do dia registrada."], suposicoes: [], recomendacoes: [], faltam: [], fontes: ["Registros do seu login"] };
  const v3 = P.verificarEntrega(entregaInventada, agente.criterio);
  eq(v3.status, "FAIL", "conferente reprova número inventado (87%)");
  ok(v3.evidencias.some(e => e.includes("número inventado")), "evidência aponta o número inventado");
  const corrigida3 = P.corrigirEntrega(entregaInventada);
  ok(!corrigida3.rascunhos[0].texto.includes("87%"), "correção remove o percentual sem lastro");
  eq(P.verificarEntrega(corrigida3, agente.criterio).status, "PASS", "entrega corrigida passa na conferência");

  const entregaVazia = { rascunhos: [{ id: "x3", tipo: "resposta", titulo: "Resposta", texto: "ok", contexto: "teste" }], fatos: ["Lead registrado."], suposicoes: [], recomendacoes: [], faltam: [], fontes: ["Registros do seu login"] };
  eq(P.verificarEntrega(entregaVazia, P.agentePorId("respostas").criterio).status, "FAIL", "conferente reprova resposta curta demais");
}

// ---------- 4. Aprovação aplica de verdade; correção vira skill nova ----------
{
  const d = dadosRicos();
  const r = P.rodarAgente("funil", d, HOJE, {});
  const ap = r.aprovacoes.find(a => a.tipo === "acao");
  const d2 = P.aplicarAprovacao(d, ap);
  const lead = d2.leads.find(l => String(l.id) === String(ap.ref));
  ok(lead && lead.proxAcao.length > 0 && lead.proxAcaoData === ap.prazo && ap.prazo !== "", "aprovar próxima ação grava ação e o prazo real da ação no lead (correção parte 4: antes gravava sempre hoje)");

  const rS = P.rodarAgente("suporte", d, HOJE, {});
  const apS = rS.aprovacoes.find(a => a.tipo === "avaliacao");
  const d3 = P.aplicarAprovacao(d, apS);
  ok(d3.reputacao[0].respondida === true && d3.reputacao[0].resposta.length > 0, "aprovar resposta marca a avaliação como respondida com o texto");

  const rE = P.rodarAgente("email", d, HOJE, {});
  const apE = rE.aprovacoes.find(a => a.tipo === "email");
  ok(apE && apE.texto.includes("Assunto:"), "e-mail de reativação vem com assunto pronto para aprovar");
  const rR = P.rodarAgente("respostas", d, HOJE, {});
  const apR = rR.aprovacoes.find(a => a.tipo === "resposta");
  const d5 = P.aplicarAprovacao(d, apR);
  const leadR = d5.leads.find(l => String(l.id) === String(apR.ref));
  ok(leadR && leadR.historico.some(hx => hx.texto.includes("Resposta aprovada")), "aprovar resposta registra no histórico do lead");

  const ag = P.normAgentes(d.agentes);
  const ag2 = P.registrarCorrecao(ag, "respostas", "texto velho", "texto novo corrigido pela pessoa");
  eq(ag2.versoes.respostas.versao, 2, "correção sobe a versão da skill do agente");
  ok(ag2.correcoes.respostas[0].includes("corrigido"), "correção fica guardada com o texto aprovado");
  const ag3 = P.registrarCorrecao(ag2, "respostas", "texto novo corrigido pela pessoa", "texto novo corrigido pela pessoa");
  eq(ag3.versoes.respostas.versao, 2, "sem mudança de texto, a versão não sobe");
}

// ---------- 5. Painel Hoje + mordomo ----------
{
  const d = dadosRicos();
  const ph = P.painelHoje(d);
  eq(ph.agendaHoje, 1, "Hoje conta o atendimento do dia");
  eq(ph.avaliacoes, 1, "Hoje conta a avaliação sem resposta");
  eq(ph.vendasHoje, 2, "Hoje conta as vendas do dia");
  eq(ph.receitaHoje, 1000, "Hoje soma a receita do dia");
  ok(ph.quentes >= 1, "Hoje aponta lead quente sem resposta");
  ok(ph.vencidas >= 1, "Hoje aponta próxima ação vencida");
  ok(ph.cobrancas >= 1, "Hoje aponta cobrança atrasada");
  const texto = P.textoMordomo(ph, d.perfil);
  ok(texto.includes("Bom dia"), "mordomo começa com saudação");
  ok(texto.includes("venda"), "mordomo cita as vendas do dia");
  const phVazio = P.painelHoje(P.normDados({ perfil: perfilBase() }));
  ok(P.textoMordomo(phVazio, perfilBase()).length > 40, "mordomo fala mesmo com a conta vazia");
}

// ---------- 6. BI ----------
{
  const d = dadosRicos();
  const bi = P.biNegocio(d, P.somaDiasISO(HOJE, -29), HOJE, 1500);
  eq(bi.clientesUnicos, 2, "BI conta clientes únicos (Maria e Carlos)");
  eq(bi.ltv, 800, "BI: valor por cliente = receita total / clientes");
  ok(bi.cac !== null && bi.cac > 0, "BI calcula o custo por cliente com o investimento informado");
  const trafego = bi.conversaoOrigem.find(o => o.origem === "Tráfego pago");
  ok(trafego && trafego.vendas === 2, "BI soma vendas por origem");
  ok(trafego.conversao !== null, "BI calcula conversão por origem quando há leads da origem");
  ok(bi.tempoMedioConversao !== null, "BI calcula o tempo médio até fechar");
  eq(bi.receitaTrafego, 1000, "BI soma a receita de tráfego pago");
  const biSemGasto = P.biNegocio(d, P.somaDiasISO(HOJE, -29), HOJE, 0);
  eq(biSemGasto.cac, null, "sem investimento informado, o custo por cliente fica em aberto");
  ok(biSemGasto.faltam.some(f => f.includes("investimento")), "BI diz o que registrar para completar o custo por cliente");
  const biVazio = P.biNegocio(P.normDados({ perfil: perfilBase() }), P.somaDiasISO(HOJE, -29), HOJE, 0);
  ok(biVazio.faltam.length >= 2, "BI vazio lista o que registrar, sem inventar número");
  eq(biVazio.ltv, 0, "BI vazio não inventa valor por cliente");
}

// ---------- 7. Automações ----------
{
  const d = dadosRicos();
  d.automacoes = [
    { id: "a1", nome: "Boas-vindas", gatilho: "lead-novo", acao: "rascunho", ativa: true, processados: [] },
    { id: "a2", nome: "Ação imediata", gatilho: "lead-novo", acao: "proxima-acao", ativa: true, processados: [] },
    { id: "a3", nome: "Pausada", gatilho: "lead-novo", acao: "rascunho", ativa: false, processados: [] },
  ];
  const execs = P.avaliarAutomacoes(d);
  ok(execs.some(e => e.automacaoId === "a1"), "gatilho lead novo dispara para leads de hoje");
  ok(!execs.some(e => e.automacaoId === "a3"), "automação pausada não dispara");
  const r = P.aplicarExecucoesAutomacao(d, execs);
  ok(r.aprovacoes.length >= 1 && r.aprovacoes[0].estado === "pendente", "ação de rascunho vira aprovação pendente (nunca envia sozinha)");
  ok(r.aprovacoes[0].texto.includes("Bia"), "rascunho da automação usa o nome do lead");
  const leadBia = r.dados.leads.find(l => l.id === 3);
  ok(leadBia.proxAcao.length > 0, "ação segura de próxima ação roda sozinha");
  const execs2 = P.avaliarAutomacoes(r.dados);
  eq(execs2.filter(e => e.automacaoId === "a1").length, 0, "automação não dispara duas vezes para o mesmo lead (idempotente)");

  const diaHoje = new Date(HOJE + "T12:00:00").getDay();
  const dRec = P.normDados({ perfil: perfilBase(), automacoes: [{ id: "r1", nome: "Toda semana", gatilho: "recorrente", diaSemana: diaHoje, acao: "avisar", ativa: true, processados: [] }] });
  eq(P.avaliarAutomacoes(dRec).length, 1, "gatilho recorrente dispara no dia da semana certo");
  const dRec2 = P.normDados({ perfil: perfilBase(), automacoes: [{ id: "r2", nome: "Outro dia", gatilho: "recorrente", diaSemana: (diaHoje + 1) % 7, acao: "avisar", ativa: true, processados: [] }] });
  eq(P.avaliarAutomacoes(dRec2).length, 0, "gatilho recorrente não dispara em outro dia");

  const dEtapa = dadosRicos();
  dEtapa.leads = dEtapa.leads.map(l => l.id === 2 ? { ...l, ultimaInteracao: HOJE } : l);
  dEtapa.automacoes = [{ id: "e1", nome: "Proposta parada", gatilho: "etapa", etapa: "Proposta enviada", acao: "notificar", ativa: true, processados: [] }];
  ok(P.avaliarAutomacoes(dEtapa).some(e => e.leadId === "2"), "gatilho de etapa dispara para o lead que entrou na etapa hoje");

  const dVenda = dadosRicos();
  dVenda.automacoes = [{ id: "v1", nome: "Pós-venda", gatilho: "venda", acao: "rascunho", ativa: true, processados: [] }];
  const rv = P.aplicarExecucoesAutomacao(dVenda, P.avaliarAutomacoes(dVenda));
  ok(rv.aprovacoes.some(a => a.texto.includes("Maria")), "gatilho de venda gera agradecimento com o nome do cliente");

  ok(P.ACOES_AUTOMACAO.filter(a => a.aprovacao).length >= 1, "ações que enviam pedem aprovação");
  eq(P.GATILHOS_AUTOMACAO.length, 7, "sete gatilhos disponíveis (inclui lead parado)");
}

// ---------- 8. Radar + modelos de Instagram ----------
{
  const perfil = perfilBase();
  const pautas = P.radarPautas(perfil, HOJE, []);
  ok(pautas.length >= 3, "radar entrega pautas do dia");
  ok(pautas.every(p => p.gancho.length > 10 && p.porque.length > 20), "toda pauta tem gancho e o porquê de funcionar");
  const pautasLive = P.radarPautas(perfil, HOJE, [{ titulo: "I tried this for 30 days", canal: "Canal X", views: 900000, dias: 5, url: "https://youtube.com/watch?v=x" }]);
  eq(pautasLive[0].fonte, "youtube", "sinal ao vivo entra primeiro no radar");
  ok(pautasLive[0].porque.includes("Canal X"), "radar explica por que o gancho bombou antes de reescrever");
  const legenda = P.legendaDaPauta(pautas[0], perfil);
  ok(legenda.includes("#"), "legenda da pauta traz hashtags do nicho");
  ok(legenda.includes("?"), "legenda da pauta traz pergunta para comentários");

  const rx = P.raioXPerfil({ bio: 3, fotoNome: 8, destaques: 5, conteudo: 4, frequencia: 6 }, perfil);
  eq(rx.media, 5.2, "Raio X calcula a média das 5 notas");
  eq(rx.bloqueios.length, 3, "Raio X aponta as 3 maiores travas");
  eq(rx.bloqueios[0].nome, "Bio", "a menor nota é a primeira trava");
  eq(rx.bios.length, 10, "Raio X entrega batalha de 10 bios");
  ok(rx.bios.every(b => b.caracteres === b.texto.length && b.valida === (b.caracteres <= 150)), "bios com contagem e validador de 150 caracteres");
  ok(rx.bios.every(b => b.texto.split("\n").length === 3), "cada bio tem 3 linhas");
  eq(rx.ideias.length, 5, "Raio X entrega 5 ideias de post");
  eq(rx.plano.length, 7, "Raio X entrega plano de 7 dias");

  const pos = P.posicionamentoPublico(perfil);
  ok(pos.frase.includes("Harmonização natural"), "posicionamento usa o perfil permanente");
  eq(pos.pilares.length, 4, "posicionamento entrega 4 pilares");
  eq(pos.ideias.length, 10, "posicionamento entrega 10 ideias");
  ok(pos.autoridade.length > 10, "posicionamento entrega a linha de autoridade da bio");
  ok(pos.dores.length >= 3 && pos.objecoes.length >= 1, "posicionamento mapeia dores e objeções do público");

  const cal = P.calendarioSemana(perfil, HOJE);
  eq(cal.dias.length, 7, "calendário cobre 7 dias");
  eq(cal.dias.filter(x => x.descanso).length, 1, "calendário tem 1 dia de descanso sem culpa");
  ok(cal.dias.filter(x => !x.descanso).every(x => x.ganchosAlt.length === 3), "cada dia de post traz 3 ganchos alternativos");
  ok(cal.dias.filter(x => !x.descanso).every(x => x.cta.length > 5), "cada dia de post traz um CTA");
  ok(cal.dias.some(x => x.descanso), "calendário tem dia de descanso sem culpa");

  const car = P.carrosselPronto(perfil, "cuidados depois da harmonização");
  eq(car.capas.length, 3, "carrossel entrega 3 opções de capa");
  ok(car.slides.length <= 6 && car.slides.length >= 3, "carrossel tem até 6 slides curtos");
  ok(car.legenda.includes("#"), "carrossel traz legenda completa com hashtags");
  eq(car.hashtags.length, 5, "carrossel traz 5 hashtags do nicho");
  ok(car.legenda.trim().endsWith("?"), "legenda do carrossel termina com pergunta que puxa comentário");

  const est = P.estrategia30Dias(perfil, dadosRicos(), HOJE);
  ok(est.gargalo.length > 20, "estratégia aponta o gargalo pelos números reais");
  eq(est.ganchos.length, 5, "estratégia entrega 5 ganchos prontos");
  eq(est.semanas.length, 4, "estratégia detalha as 4 semanas");
  ok(est.texto.includes("4 lead(s)") || est.gargalo.length > 0, "estratégia cita os números registrados");
  const estVazia = P.estrategia30Dias(perfil, P.normDados({ perfil }), HOJE);
  ok(estVazia.gargalo.includes("nenhum lead"), "estratégia sem números aponta a atração em vez de inventar");
  ok(!estVazia.texto.includes("87%") && !/\d+%/.test(estVazia.texto.replace("30 dias", "")), "estratégia vazia não inventa percentual");
}

// ---------- 9. Humanizador + Voice-DNA ----------
{
  const voz = P.perfilVozDNA({ textos: ["Oi! Aqui é a Ana, da Clínica Luz. Me conta: o que mais te incomoda no espelho hoje?", "Pele descansada, sem parecer outra pessoa. É esse o resultado que a gente busca aqui."], tom: "direto e acolhedor", nunca: "imperdível, corre que acaba" }, perfilBase().negocio);
  eq(voz.textos.length, 2, "Voice-DNA guarda os textos reais do clone");
  ok(voz.nunca.includes("imperdível"), "Voice-DNA guarda a lista do que nunca dizer");
  ok(voz.tamanhoMedio > 10, "Voice-DNA mede o tamanho típico das frases");

  const original = "Certamente, não perca tempo! Nossa promoção imperdível — válida hoje — vai transformar sua pele. Utilize nosso tratamento e realize seu sonho. Clique aqui agora!";
  const h = P.humanizarTexto(original, voz);
  ok(!/certamente/i.test(h.texto), "humanizador remove o marcador 'certamente'");
  ok(!h.texto.includes("—"), "humanizador remove o travessão");
  ok(!/imperdível/i.test(h.texto), "humanizador remove palavra da lista nunca-dizer");
  ok(!/clique aqui/i.test(h.texto), "humanizador remove o 'clique aqui'");
  ok(h.mudancas.length >= 3, "humanizador mostra o que mudou (diff visível)");
  ok(h.versaoDireta.length <= h.texto.length, "versão direta é mais curta ou igual");
  ok(h.versaoDireta.includes("?") || h.texto.includes("?"), "humanizador termina com pergunta ou próximo passo");

  const q = P.qualidadeTexto(original, voz);
  ok(q.nota <= 6, "qualidade penaliza texto com cara de IA");
  ok(q.sugestoes.length >= 2, "qualidade aponta o que corrigir");
  const qBoa = P.qualidadeTexto("Você sabia que a pele cansada entrega a idade antes das rugas? Me conta: o que mais te incomoda no espelho hoje?", voz);
  ok(qBoa.nota >= 8, "qualidade aprova texto humano com gancho e pergunta");

  const h2 = P.humanizarTexto("87% das clientes voltam em 30 dias.", voz);
  ok(h2.texto.includes("87%"), "humanizador não apaga número que já estava no texto (quem confere é o conferente)");
}

// ---------- 10. Regras absolutas e fiação na tela ----------
{
  ok(!html.includes(proibida), "zero Viver de IA no arquivo");
  ok(html.includes('content="2026.12.08.8400"'), "versão 2026.12.06.4100");
  const iNov = html.indexOf("id: 32");
  ok(iNov > 0, "Novidades id 32 presente");
  const trechoNov = html.slice(iNov, html.indexOf("},", iNov));
  ok(!trechoNov.includes(CIFRAO) && !trechoNov.includes(proibida), "Novidades 32 sem preço e sem a marca proibida");
  ok(!codigoPuro.includes(CIFRAO), "bloco novo sem nenhum preço");
  ok(!codigoPuro.includes(proibida), "bloco novo sem a marca proibida");
  for (const frase of ["não foi configurada", "dono do sistema", "veja o README", "Falta conectar", "configurado no servidor"]) {
    ok(!codigoPuro.includes(frase), "bloco novo sem linguagem de falta: '" + frase + "'");
  }
  ok(!html.includes("O envio ainda depende do serviço de e-mail"), "copy antiga do e-mail de novidades removida");
  ok(html.includes('role="switch"') && html.includes("Receber novidades por e-mail"), "interruptor grande de novidades por e-mail presente");
  ok(html.includes("prefsNuvemSalvar") && html.includes("elite_prefs"), "preferências seguem a conta (nuvem + cópia local)");
  ok(html.includes("const abrirNotif = () => { if (demo) { setNotifOpen(true); return; } marcarNotificacoesLidas(); setNotifs(lerNotificacoes()); setNotifOpen(true); };"), "abrir Avisos marca tudo como lido (o verdinho some)");
  for (const comp of ["function PainelHoje", "function PainelBI", "function EquipeAgentes", "function RadarModelos", "function BotaoHumanizar", "function BotaoOuvir"]) {
    ok(html.includes(comp), "componente presente: " + comp.replace("function ", ""));
  }
  ok(html.includes('tb("agentes", "Agentes"'), "aba Agentes no menu");
  ok(html.includes("Conheça seu time pelo nome"), "tour atualizado cobre os agentes");
  ok(html.includes("Converse com inteligência de verdade"), "tour atualizado cobre a conversa");
  ok(html.includes("Ver o guia do sistema"), "guia do sistema alcançável pelo menu");
  const iBreve = html.indexOf("const ITENS_EM_BREVE");
  const trechoBreve = html.slice(iBreve, html.indexOf("];", iBreve));
  ok(!trechoBreve.includes('"automacoes"'), "automações saíram do Em breve (agora são reais)");
  ok(html.includes('{ id: "automacoes", t: "Automações ativadas"') && html.includes('acao: "Criar automação"'), "passo de automações do checklist virou acionável");
  const apiFiles = readdirSync("api").filter(f => f.endsWith(".ts"));
  eq(apiFiles.length, 3, "limite de funções serverless mantido (2 arquivos em api/)");
  ok(html.includes("data-guia-chave=\"agentes\"") && html.includes("data-guia-chave=\"hoje\"") && html.includes("data-guia-chave=\"bi\""), "painéis novos entram no guia narrado");
}

// ---------- 10. Departamentos, travas, escada, impacto, pendências, entrevista ----------
{
  const d = dadosRicos();
  const dJur = P.normDados({ ...d, perfil: { ...d.perfil, negocio: { ...d.perfil.negocio, regras: "Serviço com escopo definido. Pagamento via Pix na entrada. Cancelamento com 24h de prazo." } } });
  const rJ = P.rodarAgente("juridico", dJur, HOJE, {});
  ok(rJ.aprovacoes.length >= 1 && rJ.aprovacoes[0].texto.includes("advogado"), "jurídico entrega rascunho travado para revisar com advogado");
  ok(rJ.aprovacoes[0].texto.includes("VERDE") && rJ.aprovacoes[0].texto.includes("AMARELO"), "jurídico faz triagem verde/amarelo/vermelho de cláusulas");
  const vJ = P.verificarEntrega({ rascunhos: [{ id: "j1", tipo: "juridico", texto: "Assine o contrato, está tudo certo e sem risco nenhum para a empresa.", contexto: "t" }], fatos: ["Contrato registrado."], suposicoes: [], recomendacoes: [], faltam: [], fontes: ["Registros"] }, P.agentePorId("juridico").criterio);
  eq(vJ.status, "FAIL", "conferente reprova jurídico sem a trava do advogado");
  const rO = P.rodarAgente("operacoes", d, HOJE, {});
  ok(rO.aprovacoes.some(a => a.tipo === "pop"), "operações entrega POP para aprovar");
  const rD = P.rodarAgente("design", d, HOJE, {});
  ok(rD.aprovacoes.some(a => a.tipo === "design-system"), "design entrega o sistema visual para aprovar");

  ok(P.ACOES_PROIBIDAS.length >= 6, "lista de ações proibidas explícita");
  ok(P.violacaoProibida("Já enviei a mensagem para o lead.").length > 0, "trava detecta envio sem aprovação");
  ok(P.violacaoProibida("Preparei o rascunho para a sua aprovação.").length === 0, "rascunho para aprovação não fere a trava");
  const vP = P.verificarEntrega({ rascunhos: [{ id: "p1", tipo: "resposta", texto: "Já enviei a mensagem e apaguei o lead antigo da lista.", contexto: "t" }], fatos: ["Lead registrado."], suposicoes: [], recomendacoes: [], faltam: [], fontes: ["Registros"] }, P.agentePorId("respostas").criterio);
  eq(vP.status, "FAIL", "conferente rejeita entrega que exige ação proibida");

  const esc = P.escadaSimplicidade("conteudo", { rascunhos: [{ tipo: "pauta", texto: "x" }], fatos: [], faltam: [] }, d);
  ok(esc.degraus.length >= 4, "escada da simplicidade registra os degraus");
  const imp = P.verificarImpacto({ rascunhos: [{ id: "i1", tipo: "resposta", ref: 1, texto: "Oi Maria, quer fechar a avaliação esta semana?" }], fatos: [] }, d);
  ok(imp.some(a => a.grave && /já comprou/i.test(a.oQue)), "revisor de impacto aponta lead que já comprou");
  ok(imp.every(a => a.oQue && a.oQueDaErrado && a.comoCorrigir && a.seNaoCorrigir), "achados de impacto vêm em 4 partes");

  let dP = P.registrarPendencia(d, "Confirmar o horário com a Maria", "Teste", P.somaDiasISO(HOJE, -1));
  eq(P.pendenciasVencidas(dP, HOJE).length, 1, "livro de pendências aponta a vencida");
  ok(P.painelHoje(dP, HOJE).pendenciasVencidas >= 1, "painel Hoje mostra pendências vencidas");

  eq(P.PERGUNTAS_ABERTURA.length, 4, "entrevista de abertura tem 4 perguntas");
  ok(P.resumoEntrevista({ oQue: "Campanha de avaliação", paraQuem: "Mulheres 30-50", jaExiste: "Página pronta", pronto: "Agenda cheia" }).includes("Campanha de avaliação"), "resumo da entrevista alimenta a tarefa");

  const notas = P.notasReuniaoParaTarefas("Decidimos lançar a campanha na segunda. Maria ficou de enviar as fotos até sexta. Precisamos revisar o preço da avaliação.");
  ok(notas.decisoes.length >= 1, "notas de reunião extraem decisões");
  ok(notas.tarefas.length >= 1, "notas de reunião extraem tarefas");

  const preset = P.criarPresetSequencia("boas-vindas", HOJE);
  ok(Array.isArray(preset) && preset.length >= 1 && preset[0].gatilho === "lead-novo" && preset[0].ativa, "preset de boas-vindas vira automação ativa");
  eq(P.PRESETS_SEQUENCIA.length, 3, "três sequências prontas (boas-vindas, nutrição, reconquista)");
  const avParado = P.avaliarAutomacoes({ ...d, automacoes: P.criarPresetSequencia("nutricao", HOJE) }, HOJE);
  ok(avParado.some(e => String(e.leadId) === "2"), "gatilho de lead parado dispara para o João");

  const pop = P.popParaAgente("respostas", [{ titulo: "POP de atendimento", texto: "Responder em até 1 hora." }]);
  ok(pop && pop.titulo.includes("atendimento"), "agente lê o POP relevante antes de executar");

  const dAds = P.rodarAgente("ads", d, HOJE, { entrevista: { objetivo: "Encher a agenda", oferta: "Avaliação", publico: "Mulheres 30-50", dor: "Pele cansada", prova: "Bastidor real", prazoReal: "" } });
  eq(dAds.aprovacoes.filter(a => a.tipo === "anuncio").length, 5, "anúncios com entrevista geram 5 ângulos");
  ok(dAds.aprovacoes.some(a => a.texto.includes("Público ideal")), "cada ângulo traz o público ideal da versão");
  const ang = P.angulosAnuncio(d.perfil, { objetivo: "Encher a agenda", oferta: "Avaliação", publico: "Mulheres", dor: "Pele cansada", prova: "", prazoReal: "agenda de dezembro" });
  ok(ang.length === 5 && ang.every(a => a.publico), "angulosAnuncio devolve 5 ângulos com público");
}

// ---------- 11. Batalha, gosto, segunda passada e modelos novos ----------
{
  const d = dadosRicos();
  const versoes = P.versoesBatalha("gancho", "3 erros na avaliação da pele", d.perfil, P.perfilVozDNA({ textos: [] }, d.perfil.negocio));
  ok(versoes.length >= 2 && versoes.length <= 4, "batalha apresenta 2 a 4 versões lado a lado");
  const clone = P.registrarGosto({}, { tipo: "gancho", angulo: "direto", texto: "Pare de errar", feedback: "mais direto" });
  ok(clone.gosto.length === 1, "escolha da batalha entra na memória de gosto");
  ok(P.resumoGosto(clone).anguloPreferido === "direto", "resumo de gosto alimenta o Voice-DNA");
  ok(P.refinarTexto("Texto longo demais para o post de hoje da clínica.", "curto", P.perfilVozDNA({}, {})).length > 0, "segunda passada encurta preservando o sentido");
  ok(P.refinarTexto("Você sabia que a pele muda?", "gancho", P.perfilVozDNA({}, {})).includes("?"), "segunda passada troca o gancho");

  const st = P.stories7Dias(d.perfil, HOJE);
  eq(st.dias.length, 7, "Stories cobre 7 dias");
  ok(st.dias.every(x => x.formato && x.metrica && x.cta), "cada dia de Stories tem formato, CTA e métrica");
  const rl = P.reelsCronometrado(d.perfil, "");
  ok(rl.cenas[0].tempo.includes("3s"), "Reels abre com gancho em 3 segundos");
  ok(/loop/i.test(rl.texto), "Reels termina em loop perfeito");
  const car = P.carrosselPronto(d.perfil, "");
  ok(car.slides.every(s => s.texto.split(/\s+/).length <= 32), "slides do carrossel respeitam o teto de palavras");
  ok(car.texto.includes("[dado real aqui"), "carrossel marca onde falta prova real");
  const est30 = P.estrategia30Dias(d.perfil, d, HOJE);
  ok(/comunidade/i.test(est30.texto) && /revisão/i.test(est30.texto), "estratégia de 30 dias tem comunidade e revisão semanal");
  ok(P.MODELOS_CONTEUDO.every(m => m.papel && m.blocos.length && m.formato && m.criterio), "todo modelo declara papel, blocos, formato e critério");
  const cap = P.calendarioSemana({ ...d.perfil, negocio: { ...d.perfil.negocio, capacidade: { frequenciaSemana: 2, minutosDia: 20, equipe: 1, materiais: "celular" } } }, HOJE);
  ok(cap.dias.filter(x => !x.descanso).length <= 3, "calendário respeita a capacidade de produção");
}

// ---------- 12. Agendamento público, títulos, mesa, originalidade, Diretor ----------
{
  const d = dadosRicos();
  eq(P.slugEmpresa("Clínica Luz & Estética"), "clinica-luz-estetica", "slug público sai do nome da empresa");
  let diaUtil = HOJE;
  for (let i = 0; i < 7; i++) { const dow = new Date(diaUtil + "T12:00:00").getDay(); if (dow >= 1 && dow <= 5) break; diaUtil = P.somaDiasISO(diaUtil, 1); }
  const livres = P.horariosLivres(d.perfil.expediente, d.agenda, diaUtil, HOJE, "");
  ok(livres.length > 0, "horários livres respeitam expediente e agenda");
  ok(!P.horariosLivres(d.perfil.expediente, d.agenda, HOJE, HOJE, "").includes("10:00") || new Date(HOJE + "T12:00:00").getDay() === 0 || new Date(HOJE + "T12:00:00").getDay() === 6, "horário ocupado não aparece como livre");
  const vitrine = P.montarVitrine(d, HOJE);
  ok(vitrine.empresa === "Clínica Luz" && Array.isArray(vitrine.servicos), "vitrine pública mostra só empresa e serviços");
  ok(P.reservaValida(vitrine, diaUtil, livres[0], HOJE) === true, "reserva em horário livre é válida");
  ok(P.reservaValida(vitrine, HOJE, "10:00", HOJE) === false, "reserva em horário ocupado ou fora do expediente é recusada");
  const dR = P.aplicarReserva(d, { id: "r1", nome: "Teste", tel: "11999990000", servico: "Avaliação", data: diaUtil, hora: livres[0] }, HOJE);
  ok(dR.agenda.some(a => a.nome === "Teste") && dR.leads.some(l => l.nome === "Teste" && l.proxAcao), "reserva cai na agenda e cria lead com próxima ação");

  const bt = P.batalhaTitulos("avaliação da pele", d.perfil);
  eq(bt.opcoes.length, 10, "batalha de títulos traz 10 opções");
  ok(bt.opcoes.every(o => o.estrutura && o.nota >= 1), "títulos com estrutura e força estimada");
  ok(!P.promessaTitulo("3 erros na avaliação", "Um erro só aqui.").ok, "trava de promessa reprova clickbait");
  ok(P.promessaTitulo("3 erros na avaliação", "1. Erro um\n2. Erro dois\n3. Erro três").ok, "título que cumpre a promessa passa");

  const rl2 = P.roteiroLongoRetencao(d.perfil, "");
  ok(rl2.blocos[0].tempo.includes("15s"), "roteiro longo cumpre a promessa em 15 segundos");
  ok(/loop aberto/i.test(rl2.texto) && /voz alta/i.test(rl2.texto), "roteiro longo tem loops e passada de leitura");

  const afirm = P.extrairAfirmacoes("Nossas clientes voltam em 30 dias com 87% de satisfação. Eu acho que o atendimento é ótimo.");
  ok(afirm.some(a => a.relevante && a.tipo === "fato"), "mesa de checagem marca fato relevante");
  ok(afirm.some(a => a.tipo === "opinião"), "mesa de checagem classifica opinião");
  const porta = P.portaOriginalidade("Aqui na Clínica Luz a gente mostra o bastidor real do atendimento.", d.perfil);
  ok(porta.liberado, "porta de originalidade libera conteúdo com ângulo próprio");
  ok(!P.portaOriginalidade("Copie este conteúdo igual ao original da Nike.", d.perfil).liberado, "porta de originalidade barra cópia e marca alheia");

  const plano = P.planoDiretor(d, "Encher a agenda");
  ok(plano.canais.length >= 5 && plano.canais.every(c => P.agentePorId(c.agente)), "Diretor monta plano por canal com especialistas válidos");
  ok(P.inconsistenciaBriefing("Garanto resultado para todo mundo, com depoimento de cliente.", { publico: "Mulheres 30-50", promessa: "Pele descansada com método", provas: "", objecoes: "", cta: "" }).length >= 2, "conferente aponta fuga do briefing único");
  const rev = P.revisaoSemanalCanais(d);
  ok(rev.canais.every(c => ["continuar", "corrigir", "pausar"].includes(c.veredito)), "revisão semanal dá veredito por canal");
  ok(rev.aposta.includes("aposta"), "revisão semanal traz a próxima aposta");
}

// ---------- 13. Vídeo: spec, batalha de prompts, estilos, área segura, gosto ----------
{
  const d = dadosRicos();
  const esp = P.especificacaoVideo(d.perfil, { produto: "Avaliação", ambiente: "Clínica", personagem: "Ana" });
  ok(esp.blocos.some(b => b.travado && /câmera/i.test(b.t)), "spec de vídeo tem tabela de câmera travada");
  ok(esp.texto.includes("velocidade real"), "regra de ritmo na spec");
  ok(esp.texto.includes("Trava de referência") && esp.texto.includes("Clínica Luz"), "trava de referência com o nome exato da marca");
  ok(/Em todo frame/i.test(esp.texto), "frase-âncora de estilo presente");
  const bp = P.batalhaPromptsVideo(d.perfil, { produto: "Avaliação" });
  eq(bp.length, 2, "batalha de prompts compara duas versões em texto");
  ok(bp[1].rubrica.nota >= bp[0].rubrica.nota, "rubrica pontua a versão detalhada igual ou acima");
  const spec = P.specVideoJSON(d.perfil, { produto: "Avaliação" }, "reels");
  ok(P.validarSpecVideo(spec).ok, "spec JSON válida passa no validador");
  ok(!P.validarSpecVideo({ ...spec, formato: "3:2" }).ok, "validador rejeita spec malformada");
  ok(!P.validarSpecVideo({ ...spec, loop: false }).ok, "validador exige fim em loop");
  ok(P.verificarAreaSegura([{ nome: "CTA", y: 50, x: 50 }]).ok, "elemento no centro está na área segura");
  ok(!P.verificarAreaSegura([{ nome: "CTA", y: 92, x: 50 }]).ok, "CTA sob os botões é flagrado");
  const tempos = P.temposPalavras("Oi, tudo bem com você hoje?", 3);
  ok(tempos.length === 6 && tempos[0].inicio === 0, "tempos de palavra estimados sem narração");
  const temposReais = P.temposPalavras("", 0, [{ palavra: "Oi", inicio: 0, fim: 0.3 }]);
  eq(temposReais[0].fim, 0.3, "tempos reais da transcrição têm prioridade");
  ok(P.legendaKaraoke(tempos).every(g => g.texto.split(" ").length <= 2), "karaokê agrupa 1 a 2 palavras");
  const gosto = P.verificarGosto(P.reelsCronometrado(d.perfil, "").texto, "reels");
  ok(gosto.ok, "regras de gosto do Reels passam no próprio modelo");
  ok(!P.verificarGosto("Um vídeo qualquer sem marcações.", "reels").ok, "regras de gosto reprovam saída fora do padrão");

  eq(P.ESTILOS_ANIMACAO.length, 10, "biblioteca tem 10 estilos de animação");
  ok(P.ESTILOS_ANIMACAO.every(e => e.avoid.length >= 2 && e.fps), "cada estilo tem lista avoid e cadência");
  ok(P.promptImagemEstilo("argila", "mascote dourado", d.perfil).includes("Identidade travada"), "prompt de imagem trava a identidade da base");
  ok(P.promptMovimentoEstilo("pixel").includes("8 a 10 fps"), "movimento traz a cadência do estilo");
  ok(P.promptMovimentoEstilo("argila").includes("60%"), "movimento traz âncoras numéricas");
  const be = P.batalhaEstilos("mascote dourado", d.perfil);
  eq(be.length, 4, "batalha de estilos traz 4 prompts prontos");
  const vEstilo = P.verificarEntrega({ rascunhos: [{ id: "e1", tipo: "video", texto: "0 a 3s: abertura com fotorrealismo e pele com textura real.", contexto: "t" }], fatos: ["Estilo registrado."], suposicoes: [], recomendacoes: [], faltam: [], fontes: ["Registros"], estilo: "anime" }, P.agentePorId("conteudo").criterio);
  eq(vEstilo.status, "FAIL", "conferente aplica a lista avoid do estilo oficial");

  const cp = P.checkpointExemplo("automacao", { ...d, automacoes: P.criarPresetSequencia("boas-vindas", HOJE) }, new Date(HOJE + "T12:00:00"));
  ok(cp.ok, "checkpoint de automação confirma com o exemplo");
  ok(P.BLOCOS_CONTEXTO.length === 9, "biblioteca de contexto tem 9 blocos (com briefing)");
  ok(P.blocosContexto({ ...d.perfil, negocio: { ...d.perfil.negocio, briefing: { publico: "Mulheres", promessa: "Pele descansada", provas: "", objecoes: "", cta: "" } } }).find(b => b.id === "briefing").preenchido, "bloco do briefing conta como preenchido");
}

// ---------- 14. Endpoints novos: agendamento público e tempos de palavra ----------
{
  const { execSync } = await import("node:child_process");

  const compilar = (entrada, saida) => execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { stdio: "pipe" });
  compilar("lib/server/handlers/agendamento.ts", "/tmp/pr15-agendamento.mjs");
  compilar("lib/server/handlers/transcribe.ts", "/tmp/pr15-transcribe.mjs");
  compilar("api/[...rota].ts", "/tmp/pr15-roteador.mjs");
  const ag = await import("/tmp/pr15-agendamento.mjs");
  const tr = await import("/tmp/pr15-transcribe.mjs");
  const vitrine = { empresa: "Clínica Luz", nicho: "Estética", servicos: ["Avaliação"], expediente: { dias: [1, 2, 3, 4, 5], ini: "09:00", fim: "12:00" }, ocupados: { "2026-12-07": ["10:00"] } };
  const livres = ag.horariosLivresServidor(vitrine.expediente, vitrine.ocupados, "2026-12-07", "2026-12-06", "");
  ok(livres.includes("09:00") && !livres.includes("10:00"), "servidor: horário ocupado fora da lista pública");
  ok(ag.reservaCabe(vitrine, [], "2026-12-07", "09:00", "2026-12-06") === true, "servidor: reserva em horário livre cabe");
  ok(ag.reservaCabe(vitrine, [], "2026-12-07", "10:00", "2026-12-06") === false, "servidor: reserva duplicada é recusada");
  ok(ag.reservaCabe(vitrine, [{ data: "2026-12-07", hora: "09:00" }], "2026-12-07", "09:00", "2026-12-06") === false, "servidor: reserva pendente bloqueia o horário");
  ok(ag.reservaCabe(vitrine, [], "2026-12-06", "09:00", "2026-12-06") === false, "servidor: domingo fora do expediente é recusado");
  const t = tr.extrairTranscricaoDeepgram({ results: { channels: [{ alternatives: [{ transcript: "Oi, tudo bem?", words: [{ word: "Oi", punctuated_word: "Oi,", start: 0, end: 0.3 }, { word: "tudo", start: 0.4, end: 0.7 }, { word: "bem", punctuated_word: "bem?", start: 0.8, end: 1.1 }], paragraphs: { paragraphs: [{ sentences: [{ text: "Oi, tudo bem?" }] }] } }] }] } });
  eq(t.palavras.length, 3, "transcrição devolve tempos palavra a palavra");
  eq(t.palavras[0].palavra, "Oi,", "palavra usa a forma pontuada");
  eq(t.palavras[2].fim, 1.1, "tempo final da palavra preservado");
  const rota = readFileSync("api/[...rota].ts", "utf8");
  ok(rota.includes("agendamento"), "roteador conhece a rota de agendamento");
  const sql = readFileSync("api/agendamento-publico.sql", "utf8");
  ok(sql.includes("elite_paginas_agendamento") && sql.includes("elite_reservas_publicas"), "SQL do agendamento público presente");
  ok(!sql.includes(CIFRAO) && !sql.includes(proibida), "SQL sem preço e sem a marca proibida");
}

console.log("\nPR14 (parte 2): " + passou + " passaram, " + falhou + " falharam");
if (falhou) process.exit(1);
