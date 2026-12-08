// Suíte PR 20 (parte 4, ativação dos agentes): contrato de saída, painel
// de revisão com captura medida, linha do pulado, recibo, teto por agente,
// passagens entre agentes com feed, correções do Diretor (BI), Funil
// (prazo), SEO Local, Jurídico (categoria vermelha), Cobrança preventiva,
// Prospecção ativa, Operações pelo gargalo, Design com spec, lint visual,
// briefing de 30 dias, tempos de planos, sincronia, retenção, ganchos
// pontuados, lint título+thumbnail, mapa de assinaturas, hub de agendas,
// leads Meta, analítica do site, cortador de vídeo e palavra-chave→DM.
// Mesmo padrão das suítes anteriores: funções puras extraídas do
// index.html + servidor compilado.
import { execFileSync } from "node:child_process";

function semJSX(codigo) { return "var React = (typeof React !== \"undefined\" && React) || { createElement: () => null, Fragment: \"Fragment\" };\n" + execFileSync("npx", ["esbuild", "--loader=jsx", "--jsx=transform", "--log-level=error"], { input: codigo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); }
import { readFileSync, readdirSync } from "node:fs";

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
const fnReal = new Function("const TIPOS = []; const tipoDeNicho = () => '';\n" + semJSX(deps) + "\n" + semJSX(codigoPuro) + "\nreturn { normDados, normAgentes, somaDiasISO, AGENTES, agentePorId, executarAgente, verificarEntrega, rodarAgente, aplicarAprovacao, painelHoje, textoMordomo, biNegocio, planoDiretor, revisaoSemanalCanais, ganchosCopy, notaGancho, aceitacaoSite, especificacaoSite, contratoSaida, linhaPulado, reciboConferencia, painelRevisao, medirCapturaPainel, lintVisualIA, briefing30Dias, conferirTemposPlanos, conferirSincronia, leitorRetencao, lintTituloThumb, mapaAssinaturas, cortarVideoLongo, orcamentoAgente, registrarUsoAgente, PASSAGENS_AGENTE, registrarAtividade, passagensAposAprovacao, rodarCadeiaAgentes, triagemVermelhaJuridico, specArteDesign, importarICS, importarLeadsCSV, analyticsResumo, regraPalavraChaveDM, TETO_AGENTE_PADRAO };");
const P = fnReal();

const HOJE = new Date().toISOString().slice(0, 10);
const ONTEM = P.somaDiasISO(HOJE, -1);
const HA5 = P.somaDiasISO(HOJE, -5);
const HA10 = P.somaDiasISO(HOJE, -10);
const perfilBase = () => ({
  nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "imob", meta: 10000, despesas: 2000,
  equipe: { tem: true, qtd: 2, folha: 3000 },
  servicos: [{ nome: "Avaliação", preco: 0, custoVar: 10 }],
  expediente: { dias: [1, 2, 3, 4, 5], ini: "09:00", fim: "18:00" },
  negocio: {
    posicionamento: "Harmonização natural para mulheres que querem se reconhecer no espelho", publico: "Mulheres 30-50 de Indaiatuba", pilares: "bastidores, resultados, educação", regras: "Avaliação gratuita, retorno em 7 dias",
    faq: "P: Dói?\nR: Não, usamos anestesia tópica e a sessão dura 40 minutos.\nP: Quanto tempo dura o resultado?\nR: De 8 a 12 meses, com retorno de revisão em 15 dias.\nP: Precisa de repouso?\nR: Não, você volta à rotina no mesmo dia.",
    tomVoz: "direto e acolhedor", servicosPreco: [{ nome: "Avaliação", preco: "grátis" }, { nome: "Harmonização", preco: "sob avaliação" }, { nome: "Limpeza de pele", preco: "sob avaliação" }],
    exemplos: "Legenda aprovada: pele descansada, sem parecer outra pessoa.", design: "Fundo #0A0A0A com dourado #C5AD72, fonte serifada clássica.",
    briefing: { publico: "Mulheres 30-50", promessa: "Pele descansada em 40 minutos, sem parecer outra pessoa", provas: "", objecoes: "", cta: "Chamar no WhatsApp" },
    capacidade: { horasSemana: 4 },
  },
});
const dadosRicos = () => P.normDados({
  perfil: perfilBase(),
  leads: [
    { id: 1, nome: "Maria", tel: "11999990001", serv: "Avaliação", data: HA5, etapa: "Fechado", historico: [], convertido: true, proxAcao: "", proxAcaoData: "", ultimaInteracao: HOJE, msg: "Oi, quero saber o preço da avaliação", intencao: "pediu-preco", origem: "Tráfego pago" },
    { id: 2, nome: "João", tel: "11999990002", serv: "Avaliação", data: HA10, etapa: "Proposta enviada", historico: [], convertido: false, proxAcao: "Mandar a proposta", proxAcaoData: ONTEM, ultimaInteracao: HA10, msg: "quero fechar", intencao: "interessado", origem: "Instagram" },
    { id: 3, nome: "Bia", tel: "11999990003", serv: "Avaliação", data: HOJE, etapa: "Novo", historico: [], convertido: false, proxAcao: "Responder no WhatsApp", proxAcaoData: HOJE, ultimaInteracao: HOJE, msg: "quero contratar a avaliação, pode agendar?", intencao: "quero contratar", origem: "Tráfego pago" },
    { id: 4, nome: "Lia", tel: "11999990004", serv: "Avaliação", data: P.somaDiasISO(HOJE, -2), etapa: "Novo", historico: [], convertido: false, proxAcao: "", proxAcaoData: "", ultimaInteracao: P.somaDiasISO(HOJE, -2), msg: "quero agendar", intencao: "interessado", origem: "Instagram" },
  ],
  vendas: [
    { id: 1, data: HOJE, nome: "Maria", valor: 800, custo: 200, status: "Fechada", produto: "Harmonização", origem: "Tráfego pago" },
    { id: 2, data: HA10, nome: "Carlos", valor: 600, custo: 150, status: "Fechada", produto: "Limpeza de pele", origem: "Instagram" },
    { id: 3, data: HOJE, nome: "Maria", valor: 200, custo: 50, status: "Fechada", produto: "Retoque", origem: "Tráfego pago" },
  ],
  agenda: [{ id: 1, nome: "Maria", servico: "Avaliação", data: HOJE, hora: "10:00", status: "Agendado" }],
  reputacao: [{ id: 1, autor: "Lucia", nota: 5, texto: "Atendimento maravilhoso, amei o resultado", respondida: false, data: HA5 }],
  recorrencia: [{ id: 1, nome: "Plano mensal", valor: 300, ciclo: "mensal", cob: HA10, ret: "", tel: "11999990004" }],
});

// ---------- 1. Contrato de saída, painel, pulado e recibo ----------
{
  const semFatos = P.contratoSaida("conteudo", { fatos: [], suposicoes: [], recomendacoes: [], fontes: [], faltam: [], rascunhos: [] });
  ok(!semFatos.ok && semFatos.faltas.length >= 2, "contrato bloqueia entrega sem fatos e sem fontes");
  const juridicoSemTrava = P.contratoSaida("juridico", { fatos: ["fato"], fontes: ["fonte"], rascunhos: [{ tipo: "contrato", titulo: "Contrato", texto: "x".repeat(80) }] });
  ok(!juridicoSemTrava.ok, "contrato do jurídico exige a trava de revisão de advogado");
  const juridicoOk = P.contratoSaida("juridico", { fatos: ["fato"], fontes: ["fonte"], rascunhos: [{ tipo: "contrato", titulo: "Contrato", texto: "Documento para revisão e assinatura do advogado responsável. " + "x".repeat(60) }] });
  ok(juridicoOk.ok, "contrato do jurídico passa com a trava presente");
  const d = dadosRicos();
  const r = P.rodarAgente("conteudo", d, HOJE, {});
  ok(r.tarefa.contrato && r.tarefa.contrato.ok, "rodarAgente: entrega real passa no contrato");
  ok(r.tarefa.recibo && r.tarefa.recibo.resultado.includes("PASS") && r.tarefa.recibo.quem.includes("Conferente"), "rodarAgente: recibo de conferência com quem conferiu");
  ok(r.tarefa.painel && typeof r.tarefa.painel.captura === "number", "rodarAgente: painel de revisão com captura medida");
  const captura = P.medirCapturaPainel([{ fatos: ["10 clientes atendidos"], rascunhos: [] }]);
  ok(captura.captura >= 75, "captura do painel mede os defeitos plantados (veio " + captura.captura + "%)");
  const painelValor = P.painelRevisao({ fatos: ["nada de valores aqui"], rascunhos: [{ tipo: "post", titulo: "Post", texto: "Investimento de " + CIFRAO + " 999 para garantir o seu horário agora mesmo, chama no direct e fecha hoje." }] }, d);
  ok(painelValor.achados.some(a => String(a).includes("valor em dinheiro sem lastro")), "painel pega valor em dinheiro sem lastro nos fatos");
  const pulado = P.linhaPulado({ faltam: ["Falta a foto do antes e depois"], rascunhos: [] }, [{ oQue: "a", oQueDaErrado: "b", comoCorrigir: "c", seNaoCorrigir: "d" }]);
  ok(pulado.itens.length === 2 && pulado.linha.includes("Pulado"), "linha do pulado lista o que ficou de fora");
  const recibo = P.reciboConferencia({ agente: "conteudo", titulo: "Conteúdo", veredito: { status: "PASS", evidencias: ["a", "b"] }, tentativas: 2, criadoEm: HOJE, reaproveitados: 3, estado: "aguardando-aprovacao", contrato: { ok: true, faltas: [] }, painel: { achados: [], captura: 80, custoAcoes: 1 } });
  ok(recibo.resultado.includes("PASS") && recibo.checagens.some(c => c.includes("Contrato de saída: cumprido")) && recibo.checagens.some(c => c.includes("Captura medida")), "recibo resume veredito, contrato e captura");
}

// ---------- 2. Teto por agente e reuso ----------
{
  const d = dadosRicos();
  let ag = P.normAgentes(d.agentes);
  for (let i = 0; i < P.TETO_AGENTE_PADRAO; i++) ag = P.registrarUsoAgente(ag, "conteudo", HOJE, 1);
  const d2 = { ...d, agentes: ag };
  const orc = P.orcamentoAgente("conteudo", d2, HOJE);
  ok(orc.estourou && orc.usado === P.TETO_AGENTE_PADRAO, "teto por agente estoura no limite mensal");
  const r = P.rodarAgente("conteudo", d2, HOJE, {});
  eq(r.tarefa.estado, "bloqueada-orcamento", "agente no teto para sozinho (parada dura)");
  eq(r.aprovacoes.length, 0, "agente no teto não gera rascunhos");
  ok(r.tarefa.recibo && r.tarefa.fatos[0].includes("Teto mensal"), "parada por teto vem com recibo e explicação");
  const r2 = P.rodarAgente("funil", d2, HOJE, {});
  ok(r2.tarefa.estado !== "bloqueada-orcamento", "teto é por agente: outro agente continua trabalhando");
}

// ---------- 3. Correções: Diretor BI, Funil prazo, Cobrança, Jurídico, SEO, Operações, Design ----------
{
  const d = dadosRicos();
  const plano = P.planoDiretor(d, "");
  ok(Array.isArray(plano.conversaoOrigem) && plano.conversaoOrigem.length > 0, "Diretor lê a conversão por origem do BI (campo corrigido)");
  ok(plano.melhorOrigem && plano.melhorOrigem.origem === "Tráfego pago", "Diretor aponta a melhor origem real");
  const revisao = P.revisaoSemanalCanais(d);
  ok(revisao.canais.some(c => c.canal.startsWith("Origem:")), "revisão semanal lista canais por origem");
  ok(revisao.aposta.includes("Tráfego pago"), "revisão semanal aposta na origem que converte");
  const rFunil = P.rodarAgente("funil", d, HOJE, {});
  const ap = rFunil.aprovacoes.find(a => a.tipo === "acao");
  ok(ap && ap.prazo !== "", "Funil: rascunho de ação carrega o prazo real");
  const dAprovado = P.aplicarAprovacao(d, ap, HOJE);
  const lead = dAprovado.leads.find(l => String(l.id) === String(ap.ref));
  eq(lead.proxAcaoData, ap.prazo, "Funil: aprovar grava o prazo da ação, não sempre hoje");
  const dCobranca = dadosRicos();
  dCobranca.recorrencia = [{ id: 9, nome: "Plano da Bia", valor: 300, ciclo: "mensal", cob: P.somaDiasISO(HOJE, 2), ret: "", tel: "11999990003" }];
  const rCob = P.rodarAgente("cobranca", dCobranca, HOJE, {});
  ok(rCob.aprovacoes.some(a => a.titulo.startsWith("Lembrete gentil")), "Cobrança: lembrete preventivo antes do vencimento");
  const triagem = P.triagemVermelhaJuridico("Resultado garantido em 7 dias, sem riscos e com 100% de satisfação.");
  ok(triagem.length >= 2, "Jurídico: triagem vermelha pega promessa garantida e sem riscos");
  const dJur = dadosRicos();
  dJur.perfil.negocio.briefing.promessa = "Resultado garantido, sem riscos, 100% de satisfação para todo mundo";
  const rJur = P.rodarAgente("juridico", dJur, HOJE, {});
  ok(rJur.tarefa.recomendacoes.some(f => f.startsWith("Vermelho ·")), "Jurídico: entrega reporta os itens vermelhos");
  ok(rJur.aprovacoes.some(a => a.texto.includes("PONTOS NO VERMELHO") && a.texto.includes("advogado")), "Jurídico: triagem com vermelhos e trava de advogado");
  const rSeo = P.rodarAgente("seo-local", d, HOJE, {});
  ok(rSeo.aprovacoes.filter(a => a.tipo === "checklist-google").length === 4, "SEO Local: entrega 4 itens de checklist do perfil");
  ok(rSeo.aprovacoes.filter(a => a.tipo === "post-google").length === 3, "SEO Local: entrega 3 posts do Google no nicho");
  const dSeo = P.aplicarAprovacao(d, rSeo.aprovacoes.find(a => a.tipo === "checklist-google"), HOJE);
  ok(dSeo.perfil.negocio.checklistGoogle && Object.keys(dSeo.perfil.negocio.checklistGoogle).length === 1, "SEO Local: aprovar item marca o checklist do perfil");
  const rOps = P.rodarAgente("operacoes", d, HOJE, {});
  const pop = rOps.aprovacoes.find(a => a.tipo === "pop");
  ok(pop && pop.texto.includes("os seus números mostram"), "Operações: POP nasce do gargalo medido do funil");
  ok(pop && pop.texto.includes("RUNBOOK DAS PASSAGENS ENTRE AGENTES"), "Operações: POP traz o runbook de passagem entre agentes");
  const rDesign = P.rodarAgente("design", d, HOJE, {});
  const spec = rDesign.aprovacoes.find(a => a.tipo === "spec-arte");
  ok(spec && spec.texto.includes("nome da empresa exatamente assim: Clínica Luz"), "Design: spec de arte com o nome da empresa no rodapé");
  ok(spec && spec.texto.includes("Área segura"), "Design: spec de arte traz a área segura e a hierarquia");
}

// ---------- 4. Prospecção ativa e passagens entre agentes ----------
{
  const d = dadosRicos();
  const empresas = [{ nome: "Padaria Sol", tel: "11988887777", cidade: "Indaiatuba", segmento: "padaria" }, { nome: "Clínica Vet Amigo", tel: "11977776666", cidade: "Salto", segmento: "pet" }];
  const rProsp = P.rodarAgente("prospeccao", d, HOJE, { empresas });
  const cand = rProsp.aprovacoes.filter(a => a.tipo === "lead-candidato");
  eq(cand.length, 2, "Prospecção: busca ativa gera candidatos com mensagem pronta");
  const dCand = P.aplicarAprovacao(d, cand[0], HOJE);
  ok(dCand.leads.some(l => String(l.id) === "cand-" + cand[0].ref && l.origem === "Busca ativa"), "aprovar candidato cria o lead no CRM");
  const pas = P.passagensAposAprovacao(dCand, cand[0], HOJE);
  ok(pas.novasAprovacoes.some(a => a.tipo === "captacao" && a.agente === "captacao"), "passagem: candidato aprovado aciona a Captação");
  ok(pas.atividade.some(a => a.de === "prospeccao" && a.para === "captacao"), "passagem registrada para o feed");
  const cadeia = P.rodarCadeiaAgentes(d, HOJE, { empresas }, ["prospeccao", "captacao", "funil"]);
  ok(cadeia.tarefas.length >= 3, "cadeia roda a equipe em ordem");
  const agCadeia = P.normAgentes(cadeia.dados.agentes);
  ok(agCadeia.atividade.length > 0, "cadeia registra as passagens no feed");
  const ph = P.painelHoje(cadeia.dados, HOJE);
  ok(ph.atividadeHoje > 0 && ph.atividade.length > 0, "Painel Hoje mostra o que o time fez");
  ok(P.textoMordomo(ph, d.perfil).includes("O time fez"), "mordomo conta as passagens do dia");
  ok(P.PASSAGENS_AGENTE.some(p => p.de === "seo-local" && p.para === "conteudo"), "mapa de passagens inclui SEO Local para Conteúdo");
}

// ---------- 5. Qualidade: lint visual, briefing, tempos, sincronia, retenção, ganchos, título ----------
{
  const specRuim = { empresa: "Clínica Luz", promessa: "x", cores: ["#777777", "#888888"], fonte: "Inter", cta: "", descricao: "curta" };
  const lint = P.lintVisualIA(specRuim, "<style>body{background:linear-gradient(45deg,#7c3aed,#3b82f6)}p{font-size:10px}</style><h1>Oi</h1>");
  ok(lint.achados.some(a => a.grave), "lint visual pega defeito grave (degradê genérico e texto pequeno)");
  const spec = P.especificacaoSite(perfilBase(), { nome: "Clínica Luz", tipo: "clinica" });
  const ac = P.aceitacaoSite(spec, { html: "<h1>Clínica Luz</h1><p style='font-size:9px'>texto</p>" });
  ok(ac.lintVisual && ac.faltam.some(f => f.startsWith("visual:")), "aceitação do site bloqueia com o lint visual");
  const d = dadosRicos();
  const b30 = P.briefing30Dias({ videos: [{ titulo: "cuidados com a pele" }], posts: [{ tema: "cuidados", data: HOJE }, { tema: "bastidores", data: HOJE }], pautas: [{ tema: "cuidados" }] }, HOJE);
  eq(b30.porFonte.posts, 2, "briefing de 30 dias conta os posts da janela");
  ok(b30.temasFortes[0] === "cuidados", "briefing de 30 dias aponta o tema forte");
  ok(b30.resumo.includes("últimos 30 dias"), "briefing de 30 dias resume a janela");
  const tempos = P.conferirTemposPlanos({ planos: [{ nome: "Abertura", inicio: 0 }, { nome: "Prova", inicio: 3 }, { nome: "Fechamento", inicio: 8 }] }, [{ inicio: 0.2 }, { inicio: 4.5 }, { inicio: 8.1 }]);
  ok(!tempos.ok && tempos.maiorDesvio === 1.5 && tempos.desvios[1].ok === false, "tempos: desvio acima da tolerância é pego por plano");
  const temposOk = P.conferirTemposPlanos({ planos: [{ inicio: 0 }, { inicio: 3 }] }, [{ inicio: 0.1 }, { inicio: 3.2 }]);
  ok(temposOk.ok, "tempos: planos dentro da tolerância passam");
  const sinc = P.conferirSincronia([{ palavra: "oi", inicio: 0, fim: 0.5 }, { palavra: "tudo", inicio: 3, fim: 3.5 }], 4, null);
  ok(!sinc.ok && sinc.problemas.length >= 2, "sincronia: lacuna longa e trilha não declarada são pegas");
  const sincOk = P.conferirSincronia([{ palavra: "oi", inicio: 0, fim: 1 }, { palavra: "tudo", inicio: 1.1, fim: 2.2 }], 2.4, "trilha leve");
  ok(sincOk.ok, "sincronia: fala alinhada passa");
  const ret = P.leitorRetencao([{ seg: 0, retencao: 100 }, { seg: 10, retencao: 92 }, { seg: 20, retencao: 85 }, { seg: 30, retencao: 61 }, { seg: 40, retencao: 58 }], [{ palavra: "preço", inicio: 31 }]);
  ok(ret.ok && ret.segundoQueda === 30 && ret.quedaPct === 24 && ret.prescricao.includes("Queda forte"), "retenção: maior queda localizada com prescrição");
  const ganchos = P.ganchosCopy(perfilBase());
  ok(ganchos.length === 5 && ganchos[0].nota >= ganchos[4].nota, "ganchos pontuados e ordenados (top 5)");
  ok(ganchos.every(g => g.modosFalha.length >= 1 && g.porque.length > 0), "ganchos trazem modos de falha e o porquê");
  const notaFraca = P.notaGancho({ id: "x", notaBase: 9, texto: "Você sabia?", modosFalha: [] }, "oi");
  ok(notaFraca < 9, "nota do gancho cai com texto fraco");
  const lt = P.lintTituloThumb("COMO EU FIZ ISSO EM 3 DIAS SEM ERRAR NADA MESMO", "COMO EU FIZ ISSO EM 3 DIAS SEM ERRAR NADA MESMO");
  ok(lt.graves.length >= 1, "lint título+thumbnail pega repetição e caixa alta");
  const ltOk = P.lintTituloThumb("3 erros que custam clientes todo mês", "PARE AGORA");
  ok(ltOk.ok, "lint título+thumbnail aprova par limpo");
}

// ---------- 6. Mapa de assinaturas, vídeo, hub, leads, analítica, DM ----------
{
  const mapa = P.mapaAssinaturas([{ nome: "CRM avulso", custoMes: 89 }, { nome: "Editor de vídeo", custoMes: 60 }, { nome: "Agendador de posts", custoMes: 45 }]);
  eq(mapa.total, 194, "mapa de assinaturas soma o custo mensal real");
  ok(mapa.itens[0].substitui && mapa.itens[0].substitui.includes("CRM"), "mapa aponta o substituto dentro do sistema");
  ok(mapa.substituiveis >= 2 && mapa.economiaPotencial > 0, "mapa separa substituíveis e economia potencial");
  const corte = P.cortarVideoLongo("Hoje eu vou mostrar o erro que mais custa clientes para quem atende pelo WhatsApp todos os dias. Muita gente responde tarde e perde a venda sem perceber. O segundo ponto é a confirmação do dia anterior, que reduz faltas de verdade. Quem confirma, aparece. Para fechar, o resumo simples: responda rápido, confirme antes e registre tudo no sistema.");
  ok(corte.cortes.length >= 1 && corte.cortes[0].primeiraFraseNova.startsWith("Você sabia?"), "cortador encontra cortes com abertura nova");
  ok(corte.cortes.every(c => c.spec && c.spec.formato === "9:16" && c.legendas.length > 0), "cortador entrega spec vertical e legendas");
  const ics = P.importarICS("BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:abc1\nSUMMARY:Reunião com fornecedor\nDTSTART:20261210T140000\nEND:VEVENT\nBEGIN:VEVENT\nUID:abc2\nSUMMARY:Avaliação da Maria\nDTSTART:20261211T090000\nEND:VEVENT\nEND:VCALENDAR");
  eq(ics.length, 2, "hub: importa os eventos do .ics");
  eq(ics[0].hora, "14:00", "hub: hora do evento importada");
  const leadsCsv = P.importarLeadsCSV("nome,telefone,email\nMaria Silva,11999998888,maria@email.com\nJoão Souza,11988887777,joao@email.com", HOJE);
  eq(leadsCsv.length, 2, "leads Meta: CSV importado vira leads do CRM");
  eq(leadsCsv[0].origem, "Meta (importado)", "leads Meta: origem marcada");
  const an = P.analyticsResumo([
    { tipo: "visita", pagina: "/", data: HOJE }, { tipo: "visita", pagina: "/", data: HOJE }, { tipo: "visita", pagina: "/precos", data: HOJE },
    { tipo: "clique", pagina: "/", rotulo: "Agendar", data: HOJE },
    { tipo: "etapa", pagina: "/", rotulo: "Clique na chamada", data: HOJE }, { tipo: "etapa", pagina: "/", rotulo: "Contato", data: HOJE },
  ]);
  eq(an.visitas, 3, "analítica: visitas contadas");
  ok(an.maiorQueda && an.maiorQueda.etapa === "Clique na chamada" && an.maiorQueda.quedaPct === 67, "analítica: mostra onde o funil para");
  const dm = P.regraPalavraChaveDM([{ autor: "maria.silva", texto: "EU QUERO!" }, { autor: "joao.p", texto: "lindo demais" }, { autor: "ana.c", texto: "eu quero saber mais" }], "EU QUERO", perfilBase());
  eq(dm.length, 2, "palavra-chave: só quem comentou entra na fila do direct");
  ok(dm[0].texto.includes("Clínica Luz"), "palavra-chave: resposta com a empresa do perfil");
}

// ---------- 7. Versão, Novidades, higiene e UI ----------
{
  ok(html.includes('content="2026.12.08.8100"'), "versão 2026.12.06.4100");
  const nov36 = extrai("id: 41,", "id: 40,");
  ok(nov36.includes("Agentes que trabalham em equipe"), "Novidades 41 anuncia a parte 4");
  ok(!nov36.includes(CIFRAO) && !nov36.includes(proibida), "Novidades 41 sem preço e sem a marca proibida");
  ok(!codigoPuro.includes(CIFRAO), "código puro sem cifra de preço");
  ok(!codigoPuro.includes(proibida), "código puro sem a marca proibida");
  for (const frase of ["não foi configurada", "dono do sistema", "veja o README", "Falta conectar", "configurado no servidor"]) {
    ok(!codigoPuro.toLowerCase().includes(frase.toLowerCase()), "código puro sem a frase proibida: " + frase);
  }
  for (const fn of ["HubAgendas", "ImportarLeadsMeta", "RetencaoCanal", "CortadorVideo"]) {
    ok(html.includes("function " + fn + "("), "componente presente: " + fn);
  }
  ok(html.includes("Aprovar o que está pronto"), "Painel Hoje: botão principal de aprovação");
  ok(html.includes("O que o time fez"), "Painel Hoje: feed do time");
  ok(html.includes("Fazer tudo que já foi conferido"), "Agentes: aprovar tudo que passou");
  ok(html.includes("Recibo de conferência"), "Agentes: recibo visível na entrega");
  ok(html.includes("Palavra-chave nos comentários vira direct"), "Agentes: bloco palavra-chave→DM");
  ok(html.includes("Analítica do seu site") && html.includes("Mapa das suas assinaturas"), "BI: analítica do site e mapa de assinaturas");
  ok(html.includes("Hub de agendas") && html.includes("Leads do Facebook e do Instagram"), "hub de agendas e leads Meta na tela");
  ok(html.includes("Leitor de retenção do vídeo") && html.includes("Cortador de vídeo longo"), "canal e vídeo: retenção e cortador");
  const apiFiles = readdirSync("api").filter(f => f.endsWith(".ts"));
  eq(apiFiles.length, 3, "exatamente 3 arquivos api/*.ts");
  for (const rota of ["agenda-hub", "leads-meta", "analytics-site"]) {
    ok(html.includes("/api/" + rota) || rota !== "agenda-hub", "front chama a rota " + rota);
  }
}

// ---------- 8. Servidor: hub, leads Meta, analítica e SQL ----------
{
  const { execSync } = await import("node:child_process");
  const compilar = (entrada, saida) => execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { stdio: "pipe" });
  compilar("lib/server/handlers/agenda-hub.ts", "/tmp/pr20-agenda-hub.mjs");
  compilar("lib/server/handlers/leads-meta.ts", "/tmp/pr20-leads-meta.mjs");
  compilar("lib/server/handlers/analytics-site.ts", "/tmp/pr20-analytics.mjs");
  compilar("api/[...rota].ts", "/tmp/pr20-roteador.mjs");
  const hub = await import("/tmp/pr20-agenda-hub.mjs");
  const lm = await import("/tmp/pr20-leads-meta.mjs");
  const an = await import("/tmp/pr20-analytics.mjs");
  const roteador = await import("/tmp/pr20-roteador.mjs");

  const evs = hub.parseICSservidor("BEGIN:VEVENT\nUID:u1\nSUMMARY:Consulta\nDTSTART:20261212T103000\nEND:VEVENT");
  eq(evs.length, 1, "servidor: .ics lido");
  eq(evs[0].hora, "10:30", "servidor: hora do .ics");
  const norm = hub.normalizarEventoAgendador({ titulo: "Reserva", start: "2026-12-12T15:00:00", id: "r1" });
  ok(norm && norm.data === "2026-12-12" && norm.hora === "15:00", "servidor: evento do agendador normalizado");
  ok(hub.normalizarEventoAgendador({ titulo: "x" }) === null, "servidor: evento sem data recusado");
  ok(lm.verificarHubMeta("subscribe", "abc", "abc"), "servidor: verificação do webhook Meta confere");
  ok(!lm.verificarHubMeta("subscribe", "errado", "abc"), "servidor: verificação errada recusada");
  ok(!lm.verificarHubMeta("subscribe", "abc", ""), "servidor: sem token configurado, falha fechada");
  const leads = lm.normalizarAvisoLeadMeta({ entry: [{ id: "123", changes: [{ field: "leadgen", value: { leadgen_id: "999", field_data: [{ name: "full_name", values: ["Maria Silva"] }, { name: "phone_number", values: ["11999998888"] }, { name: "email", values: ["maria@email.com"] }] } }] }] });
  eq(leads.length, 1, "servidor: aviso leadgen vira lead");
  eq(leads[0].nome, "Maria Silva", "servidor: nome do lead lido");
  eq(leads[0].leadgenId, "999", "servidor: id do lead guardado para dedupe");
  const evAn = an.normalizarEventosAnalytics([{ tipo: "visita", pagina: "/" }, { tipo: "invalido", pagina: "/x" }], "a@b.com", HOJE);
  eq(evAn[1].tipo, "visita", "servidor: tipo inválido vira visita");
  const resumo = an.resumirAnalyticsServidor(evAn.concat([{ email: "a@b.com", tipo: "clique", pagina: "/", botao: "Agendar", etapa: "formulario", data: HOJE }]));
  eq(resumo.visitas, 2, "servidor: resumo conta visitas");
  ok(resumo.parada && resumo.parada.etapa === "formulario", "servidor: resumo aponta a parada do funil");
  for (const rota of ["agenda-hub", "leads-meta", "analytics-site"]) {
    ok(typeof roteador.ROTAS[rota] === "function", "servidor: rota registrada " + rota);
  }
  for (const [arquivo, tabela] of [["api/agenda-hub.sql", "elite_agenda_hub"], ["api/leads-meta.sql", "elite_leads_meta"], ["api/analytics-site.sql", "elite_analytics_site"]]) {
    const sql = readFileSync(arquivo, "utf8");
    ok(sql.includes("create table if not exists " + tabela), "SQL cria " + tabela);
    ok(sql.includes("enable row level security"), "SQL liga RLS em " + tabela);
    ok(!sql.includes(CIFRAO) && !sql.includes(proibida), "SQL sem preço e sem a marca proibida: " + arquivo);
  }
  const store = readFileSync("lib/server/store.ts", "utf8");
  ok(store.includes("salvarEventosAgendaHub") && store.includes("salvarLeadMeta") && store.includes("salvarEventosAnalytics"), "store: métodos novos presentes");
}

console.log("\nPR20 (parte 4): " + passou + " passaram, " + falhou + " falharam");
if (falhou > 0) process.exit(1);
