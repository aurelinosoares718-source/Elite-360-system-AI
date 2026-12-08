// Suíte PR 14 (parte 3): cérebro multi-provedor com cota e custo, Peça ao
// sistema, construtor de site, oferta e finanças, pesquisa com fontes,
// estúdio de vídeo e de canal, Leads Pro, auditor de automações, regras
// de anúncios, preset Time de Marketing e marca. Mesmo padrão das suítes
// anteriores: funções puras extraídas do index.html + servidor compilado.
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
  extrai("// ===== PR 27: Estúdio de Voz e Vídeo com IA", "const NOVIDADES = ["),
].join("\n");
const codigoPuro = extrai("const FERRAMENTAS_AGENTE =", "const MOTIVOS_PERDA");
const fnReal = new Function("const TIPOS = []; const tipoDeNicho = () => '';\n" + semJSX(deps) + "\n" + semJSX(codigoPuro) + "\nreturn { normDados, normNegocio, EQUIPES_NICHO, PRESETS_SEQUENCIA, qualidadeTexto, somaDiasISO, slugEmpresa, PROVEDORES_IA_FRONT, nivelDaTarefa, estimarTokensTexto, fmtUSD, custoEstimadoFront, faixaCustoGeracao, estadoCotaIA, pontuarBatalhaModelos, rotaEvidencia, novaBatalha, ROTAS_PEDIDO, rotearPedido, recomendacoesConfiguracao, BLOCOS_SITE, escaparHTML, faqDoPerfil, especificacaoSite, gerarSiteHTML, auditoriaSEO, auditoriaBuscaIA, gerarLlmsTxt, auditoriaCRO, verificarAntiIA, analisarSiteLido, paginasLocais, aceitacaoSite, roteiroFlyoverSite, calculadoraPisoPreco, montarOferta, testeCompradorSimulado, calculadoraGovernancaFinanceira, checklistPsicologiaHonesta, planoPesquisa, avaliarFonte, grafoNegocio, resumoGrafo, auditoriaNegocioRanqueada, documentoDoSistema, planilhaDoSistema, PROVEDORES_VIDEO, fluxoVideoEstado, previzVideo, templateWrapped, templateFlyoverSite, templateQuadroBranco, templatePorDentro, templateRotaMapa, templateGraficoNumero, templateESe, templatePalitos, templatePassosOrbita, animacaoFotoProduto, dossieCanal, pesquisaNichoCanal, outliersRelativos, thumbnailLab, planoProducaoSemAparecer, fluxoLeadsPro, pontuarLeadPro, auditarAutomacoes, regrasDecisaoAds, presetTimeMarketing, aplicarPresetTimeMarketing, desfazerPresetTimeMarketing, extrairMarca, logoSVG, CONECTORES_CATALOGO, escadaPermissoes, alternarPermissao, catalogoFerramentas, EVENTOS_PONTE, pontePronta, resumoDisparoPonte, dominioValido, passosDominioProprio, ESTILOS_SITE, estiloSitePorId, temaDaMarca, cabecalhoTemaDocumento, propostaSlides, gerarPropostaHTML, specVideoEditavel, aplicarEdicaoSpec, promptDaSpec };");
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

// ---------- 1. IA: níveis, custo, cota, batalha e rota ----------
{
  eq(P.nivelDaTarefa("classificacao"), "barata", "classificação usa o modelo econômico");
  eq(P.nivelDaTarefa("triagem"), "barata", "triagem usa o modelo econômico");
  eq(P.nivelDaTarefa("estrategia"), "forte", "estratégia usa o modelo forte");
  eq(P.nivelDaTarefa("roteiro-longo"), "forte", "roteiro longo usa o modelo forte");
  eq(P.nivelDaTarefa("escrita"), "padrao", "escrita usa o modelo padrão");
  eq(P.fmtUSD(0.002), "US$ 0,0020", "custo formatado em dólar com vírgula");
  ok(P.custoEstimadoFront("estrategia", "sistema", "pedido").custoUSD > P.custoEstimadoFront("classificacao", "sistema", "pedido").custoUSD, "tarefa forte custa mais que tarefa econômica");
  ok(P.faixaCustoGeracao({ tarefa: "escrita", sistema: "s", usuario: "u", reaproveitou: true }).includes("custo estimado até"), "faixa declara o custo antes de gerar");
  ok(P.faixaCustoGeracao({ tarefa: "escrita", sistema: "s", usuario: "u", reaproveitou: true }).includes("reaproveitado"), "faixa declara o reuso de contexto");
  const cota = P.estadoCotaIA({ acoes: 150 }, "mensal");
  ok(cota.esgotada && cota.restante === 0, "cota mensal esgota em 150 ações");
  ok(!P.estadoCotaIA({ acoes: 10 }, "vitalicio").esgotada, "cota vitalícia folgada com 10 ações");
  const bom = "Você sabia que 3 de cada 10 clientes desistem por falta de retorno? Aqui na Clínica Luz a gente responde em até 1 hora, com avaliação gratuita.";
  const ruim = "Resultados garantidos com 100% de satisfação e milagre na sua pele para sempre, aproveite já esta solução completa e revolucionária para transformar a sua vida de uma vez por todas sem esforço algum.";
  const pont = P.pontuarBatalhaModelos([{ provedor: "openai", texto: ruim, custoUSD: 0.001, ms: 900 }, { provedor: "claude", texto: bom, custoUSD: 0.004, ms: 1500 }], "");
  eq(pont.vencedor, "claude", "batalha sem escolha premia a melhor qualidade");
  const pontEscolha = P.pontuarBatalhaModelos([{ provedor: "openai", texto: ruim, custoUSD: 0.001, ms: 900 }, { provedor: "claude", texto: bom, custoUSD: 0.004, ms: 1500 }], "openai");
  eq(pontEscolha.vencedor, "openai", "batalha respeita a escolha do cliente");
  const rota = P.rotaEvidencia([{ tarefa: "escrita", vencedor: "gemini" }, { tarefa: "escrita", vencedor: "openai" }, { tarefa: "oferta", vencedor: "claude" }]);
  eq(rota.escrita, "gemini", "rota de evidência usa a batalha mais recente");
  eq(rota.oferta, "claude", "rota de evidência guarda cada tarefa");
  const nb = P.novaBatalha("escrita", [{ provedor: "gemini", custoUSD: 0.002, ms: 800 }], "gemini", HOJE);
  eq(nb.vencedor, "gemini", "nova batalha guarda o vencedor");
  eq(nb.resultados.length, 1, "nova batalha guarda o resumo dos resultados");
  const d0 = P.normDados(null);
  eq(d0.iaUso.acoes, 0, "normDados: uso de IA nasce zerado");
  eq(d0.ofertas.length, 0, "normDados: ofertas nascem vazias");
  eq(d0.site.cidades.length, 0, "normDados: site nasce vazio");
  eq(d0.videoProjetos.length, 0, "normDados: projetos de vídeo nascem vazios");
}

// ---------- 2. Peça ao sistema: roteador honesto e recomendações ----------
{
  const d = dadosRicos();
  const rSite = P.rotearPedido("quero um site novo para a empresa", d);
  ok(rSite.encaixa && rSite.skill === "Site e páginas" && rSite.tab === "crescer", "roteador manda site para o construtor");
  ok(rSite.departamento.length > 0 && rSite.motivo.length > 0, "roteador declara departamento e motivo");
  const rResp = P.rotearPedido("preciso responder as avaliações do Google", d);
  ok(rResp.encaixa && rResp.skill === "Respostas e avaliações", "roteador manda avaliações para respostas");
  const rFora = P.rotearPedido("quero viajar para a praia no feriado", d);
  ok(!rFora.encaixa && rFora.alternativa.length > 20, "roteador diz quando o pedido não cabe e sugere o caminho");
  const recs = P.recomendacoesConfiguracao(d);
  ok(recs.length >= 2, "recomendações saem dos dados reais");
  ok(recs.every((r, i) => i === 0 || recs[i - 1].impacto >= r.impacto), "recomendações ordenadas por impacto");
  ok(recs.some(r => r.id === "proxacao"), "recomendação aponta leads sem próxima ação");
  const recsVazio = P.recomendacoesConfiguracao(P.normDados(null));
  ok(recsVazio.some(r => r.id === "perfil"), "sem dados, a primeira recomendação é o perfil");
}

// ---------- 3. Site: especificação, arquivo único, auditorias e aceitação ----------
{
  const perfil = perfilBase();
  const spec = P.especificacaoSite(perfil, { cidade: "Indaiatuba" });
  ok(spec.titulo.includes("Clínica Luz") && spec.titulo.includes("Indaiatuba"), "título do site junta empresa, nicho e cidade");
  eq(spec.faltam.length, 0, "perfil completo não deixa faltar nada no site");
  eq(spec.faq.length, 3, "FAQ do perfil vira 3 perguntas com resposta");
  const htmlSite = P.gerarSiteHTML(spec);
  eq((htmlSite.match(/<h1\b/gi) || []).length, 1, "site gerado tem um único H1");
  ok(htmlSite.includes("application/ld+json"), "site gerado traz dados estruturados");
  ok(htmlSite.includes("Clínica Luz"), "rodapé do site traz a empresa do cliente");
  ok(!htmlSite.includes("Elite 360"), "site gerado não carrega a marca do sistema");
  ok(!htmlSite.includes(CIFRAO), "site gerado não expõe preços por padrão");
  const seo = P.auditoriaSEO(spec, htmlSite);
  ok(seo.checks.find(c => c.id === "h1").ok, "auditoria de busca aprova o H1 único");
  ok(seo.checks.find(c => c.id === "viewport").ok, "auditoria de busca aprova o celular");
  const buscaIA = P.auditoriaBuscaIA(spec);
  ok(buscaIA.ok, "auditoria de busca por IA aprova com cidade e FAQ real");
  const cro = P.auditoriaCRO(spec);
  ok(cro.ok, "auditoria de conversão aprova a chamada única");
  const aceit = P.aceitacaoSite(spec, { seo, html: htmlSite });
  ok(aceit.liberado, "portão de aceitação libera o site completo");
  const aceitRuim = P.aceitacaoSite(P.especificacaoSite({}, {}), {});
  ok(!aceitRuim.liberado && aceitRuim.faltam.length > 0, "portão de aceitação barra o site vazio");
  const antiRuim = P.verificarAntiIA("Revolucione o seu negócio e potencialize resultados incríveis com a nossa solução completa para transformar sua vida.");
  ok(antiRuim.nota < 6 && antiRuim.problemas.length > 0, "verificador aponta texto com cara de automático");
  const antiBom = P.verificarAntiIA("Na Clínica Luz, a avaliação dura 40 minutos e o retorno de revisão acontece em 15 dias, sem repouso.");
  ok(antiBom.nota >= 6, "verificador aprova texto concreto com números reais");
  const analise = P.analisarSiteLido({ titulo: "Clínica Luz Estética em Indaiatuba", descricao: "Harmonização natural com avaliação gratuita e retorno em 15 dias na Clínica Luz de Indaiatuba.", h1: ["Pele descansada"], temViewport: true, idioma: "pt-BR", temDadosEstruturados: true, imagens: [{ temAlt: false }], palavras: 300, botoes: ["Chamar no WhatsApp"], temFormulario: true, camposFormulario: 6, paragrafos: ["A Clínica Luz atende Indaiatuba com harmonização natural e avaliação gratuita em 40 minutos."] });
  ok(analise.problemas.some(p => p.includes("texto alternativo")), "leitor de site aponta imagem sem texto alternativo");
  ok(analise.problemas.some(p => p.includes("formulário")), "leitor de site aponta formulário longo");
  const locais = P.paginasLocais(perfil, ["Indaiatuba", "Campinas"]);
  eq(locais.length, 2, "páginas locais nascem por cidade");
  ok(locais[0].intro !== locais[1].intro && locais[0].intro.includes("Indaiatuba"), "página local tem introdução própria da cidade");
  ok(P.gerarLlmsTxt(spec).includes("Clínica Luz"), "resumo para IAs traz a empresa");
  const fly = P.roteiroFlyoverSite(spec);
  eq(fly.cenas.length, 4, "sobrevoo do site tem 4 cenas");
  ok(fly.promptBase.includes("flyover"), "sobrevoo traz o prompt guiado");
}

// ---------- 4. Oferta e finanças ----------
{
  const piso = P.calculadoraPisoPreco({ custoDireto: 100, horas: 2, custoHora: 50, margemPct: 30, impostosPct: 10, taxaPct: 3 });
  ok(piso.ok, "piso de preço calcula com dados válidos");
  eq(piso.piso, 350.88, "piso de preço: custo 200 com divisor 0,57");
  ok(!P.calculadoraPisoPreco({ custoDireto: 100, margemPct: 90, impostosPct: 10, taxaPct: 5 }).ok, "piso recusa percentuais que somam 100% ou mais");
  ok(!P.calculadoraPisoPreco({}).ok, "piso recusa cálculo sem custo");
  const perfil = perfilBase();
  const oferta = P.montarOferta(perfil, { nome: "Avaliação completa", promessa: "Pele descansada em 40 minutos", inclui: ["Avaliação", "Plano de tratamento"], bonus: ["Retorno de revisão em 15 dias"], garantia: "Revisão gratuita se não se adaptar", provas: "Depoimento real da Lucia", precoTxt: "sob avaliação" });
  eq(oferta.faltam.length, 0, "oferta completa não deixa faltar nada");
  ok(oferta.texto.includes("AVALIAÇÃO COMPLETA"), "oferta monta o texto final");
  const ofertaVazia = P.montarOferta(perfil, {});
  ok(ofertaVazia.faltam.length >= 3, "oferta vazia lista o que falta");
  const teste = P.testeCompradorSimulado(oferta, perfil);
  ok(teste.pronta, "comprador simulado aprova a oferta completa");
  const testeRuim = P.testeCompradorSimulado(ofertaVazia, perfil);
  ok(!testeRuim.pronta && testeRuim.ajustes.length > 0, "comprador simulado aponta os ajustes da oferta vazia");
  const psico = P.checklistPsicologiaHonesta({ prazoTxt: "só hoje", prazoReal: false });
  ok(!psico.ok && !psico.itens.find(i => i.id === "urgencia").ok, "psicologia honesta barra urgência sem prazo real");
  ok(P.checklistPsicologiaHonesta({}).ok, "psicologia honesta aprova oferta sem truques");
  const d = dadosRicos();
  const fin = P.calculadoraGovernancaFinanceira(d, HOJE);
  const receitaEsperada = d.vendas.filter(v => v.status === "Fechada" && String(v.data).slice(0, 7) === HOJE.slice(0, 7)).reduce((x, v) => x + v.valor, 0);
  eq(fin.receita, receitaEsperada, "finanças: receita do mês sai das vendas fechadas");
  eq(fin.fixos, 5000, "finanças: custos fixos somam despesas e folha");
  ok(fin.pontoEquilibrio > 0, "finanças: ponto de equilíbrio calculado");
  ok(fin.ritmoDia > 0, "finanças: ritmo por dia para a meta calculado");
}

// ---------- 5. Pesquisa, grafo, auditoria e documentos ----------
{
  const plano = P.planoPesquisa("preço de mercado", perfilBase());
  eq(plano.perguntas.length, 4, "plano de pesquisa traz 4 perguntas");
  ok(plano.criterioProva.includes("fonte citada"), "plano de pesquisa exige fonte citada");
  ok(P.avaliarFonte({ url: "https://www.ibge.gov.br/dados", titulo: "Dados oficiais do setor", data: HOJE, primaria: true }).confiavel, "fonte oficial com data é confiável");
  ok(!P.avaliarFonte({ url: "blog-sem-data", titulo: "x" }).confiavel, "fonte sem endereço e sem data não é confiável");
  const d = dadosRicos();
  const grafo = P.grafoNegocio(d);
  ok(grafo.nos.some(n => n.tipo === "empresa"), "grafo traz a empresa");
  ok(grafo.nos.some(n => n.tipo === "serviço"), "grafo traz os serviços");
  ok(grafo.nos.some(n => n.tipo === "origem" && n.qtd >= 1), "grafo traz as origens com contagem real");
  ok(P.resumoGrafo(grafo).includes("mapa"), "resumo do grafo descreve o mapa");
  const aud = P.auditoriaNegocioRanqueada(d, HOJE);
  ok(aud.length >= 3, "auditoria encontra gargalos nos dados reais");
  ok(aud.every((a, i) => i === 0 || aud[i - 1].impacto >= a.impacto), "auditoria ordenada por impacto");
  ok(aud.some(a => a.titulo.includes("vencidas")), "auditoria aponta as próximas ações vencidas");
  const doc = P.documentoDoSistema("relatorio", d, HOJE);
  ok(doc.texto.includes("RELATÓRIO"), "documento de relatório gerado dos dados");
  ok(doc.texto.includes("CLÍNICA LUZ"), "relatório traz a empresa real");
  const plan = P.planilhaDoSistema("vendas", d);
  ok(plan.csv.startsWith("cliente;produto;valor"), "planilha de vendas tem cabeçalho");
  ok(plan.csv.includes("Maria"), "planilha de vendas traz as vendas reais");
}

// ---------- 6. Vídeo: portões, prévia e modelos ----------
{
  eq(P.fluxoVideoEstado({}).etapa, "roteiro", "fluxo de vídeo começa no roteiro");
  ok(!P.fluxoVideoEstado({ roteiroAprovado: true }).liberadoFinal, "fluxo não libera o final sem os portões");
  const completo = P.fluxoVideoEstado({ roteiroAprovado: true, fatosOk: true, previzAprovado: true, stillAprovado: true, cenasAprovadas: [1, 2] });
  ok(completo.liberadoFinal && completo.etapa === "final", "fluxo libera o final com todos os portões aprovados");
  const previz = P.previzVideo(perfilBase(), "Abertura\nO problema\nA solução");
  eq(previz.cenas.length, 3, "prévia monta uma cena por linha do roteiro");
  ok(previz.cenas[0].camera.length > 0 && previz.cenas[0].tempo.includes("0s"), "prévia declara câmera e tempo");
  const d = dadosRicos();
  const wrapped = P.templateWrapped(d, HOJE);
  ok(wrapped.cenas.some(c => c.textoTela.includes("1.600")), "Wrapped usa a receita real do ano");
  ok(wrapped.dadosUsados.includes("vendas fechadas do ano"), "Wrapped declara os dados usados");
  const grafico = P.templateGraficoNumero(d, HOJE);
  ok(grafico.cenas.some(c => c.textoTela.includes("1.600")), "gráfico de número grande soma a receita real");
  const rotaMapa = P.templateRotaMapa(perfilBase(), "Clínica Luz", "Indaiatuba");
  ok(rotaMapa.cenas.some(c => c.textoTela.includes("[preencha o tempo real")), "rota no mapa pede o tempo real, sem inventar");
  const palitos = P.templatePalitos(perfilBase(), "como funciona a avaliação");
  eq(palitos.somCodigo.notas.length, 6, "palitos traz a trilha gerada por código");
  ok(P.templateQuadroBranco(perfilBase(), "avaliação").promptBase.includes("Whiteboard"), "quadro branco traz o prompt guiado");
  ok(P.templatePorDentro(perfilBase(), "harmonização").promptBase.includes("Exploded"), "por dentro traz a vista explodida");
  ok(P.templateESe(perfilBase(), "a agenda lotasse").cenas[0].textoTela.includes("E se"), "e se? abre com a pergunta");
  ok(P.templatePassosOrbita(perfilBase(), "Você chama\nA gente avalia\nVocê aprova").cenas.length === 3, "passos em órbita usa os passos informados");
  ok(P.templateFlyoverSite(perfilBase(), {}).id === "flyover", "sobrevoo do site entra como modelo de vídeo");
  ok(P.animacaoFotoProduto(perfilBase(), "frasco âmbar").prompt.includes("no text"), "animação de foto proíbe texto e preserva o produto");
  eq(P.PROVEDORES_VIDEO.map(p => p.id).join(","), "fal,runway,higgsfield", "provedores de vídeo: fal principal, Runway secundário, Higgsfield guiado");
}

// ---------- 7. Canal sem aparecer ----------
{
  const dossie = P.dossieCanal(perfilBase(), {});
  ok(dossie.nomeCanal.includes("Clínica Luz"), "dossiê nomeia o canal a partir da empresa");
  ok(dossie.pilares.length >= 2, "dossiê traz os pilares do perfil");
  const pesquisa = P.pesquisaNichoCanal(["precificação"], perfilBase());
  ok(pesquisa.queries[0].includes("precificação"), "pesquisa do nicho monta a busca verificável");
  const out = P.outliersRelativos([{ titulo: "Estouro", views: 5000, canal: "Canal X" }, { titulo: "Normal", views: 400, canal: "Canal X" }], [1000, 1200, 900, 1500]);
  eq(out.mediana, 1200, "outliers usam a mediana do próprio canal");
  eq(out.outliers.length, 1, "outlier relativo é quem passa de 3x a mediana");
  eq(out.outliers[0].titulo, "Estouro", "outlier certo identificado");
  const thumb = P.thumbnailLab("5 erros que travam suas vendas hoje", perfilBase());
  ok(thumb.textoSobreposto.split(" ").length <= 4, "thumbnail limita o texto a 4 palavras");
  ok(thumb.fundoPrompt.includes("no text"), "fundo da thumbnail nasce sem texto");
  const planoProd = P.planoProducaoSemAparecer(dossie);
  eq(planoProd.passos.length, 6, "plano de produção tem 6 passos");
  ok(planoProd.passos.every(p => p.portao.length > 0), "cada passo de produção tem um portão");
}

// ---------- 8. Leads Pro, auditor, regras de anúncios e preset ----------
{
  const fluxo = P.fluxoLeadsPro(perfilBase(), {});
  eq(fluxo.pagina.campos.length, 3, "página de captura do Leads Pro tem 3 campos");
  ok(fluxo.isca.titulo.length > 0, "Leads Pro monta a isca");
  const quente = P.pontuarLeadPro({ nome: "Bia", tel: "11999990003", serv: "Avaliação", data: HOJE, intencao: "quero contratar", msg: "quero contratar a avaliação, pode agendar?" }, [], HOJE);
  ok(quente.nota >= 70 && quente.faixa === "chamar hoje", "lead quente pontua para chamar hoje");
  const frio = P.pontuarLeadPro({ nome: "Sem contato", tel: "", serv: "", data: HA10, intencao: "", msg: "" }, [], HOJE);
  ok(frio.nota < 40, "lead frio pontua baixo");
  const d = dadosRicos();
  const propostas = P.auditarAutomacoes(d, HOJE);
  ok(propostas.some(p => p.id === "prox-acao"), "auditor propõe próxima ação automática");
  ok(propostas.every((p, i) => i === 0 || propostas[i - 1].minutosSemana >= p.minutosSemana), "auditor ordena pelo tempo economizado");
  const decisoes = P.regrasDecisaoAds([
    { nome: "Sem resultado", gasto: 80, resultados: 0, custoPorResultado: 0, ctr: 0.5, frequencia: 1.2 },
    { nome: "Campeão", gasto: 100, resultados: 10, custoPorResultado: 5, ctr: 2.5, frequencia: 1.5 },
    { nome: "Cansado", gasto: 90, resultados: 4, custoPorResultado: 20, ctr: 1, frequencia: 3.5 },
    { nome: "Estável", gasto: 70, resultados: 6, custoPorResultado: 12, ctr: 2, frequencia: 2 },
  ]);
  eq(decisoes.find(r => r.nome === "Sem resultado").decisao, "pausar", "regra de anúncios: gasto sem resultado pausa");
  eq(decisoes.find(r => r.nome === "Campeão").decisao, "escalar", "regra de anúncios: custo baixo com fôlego escala");
  eq(decisoes.find(r => r.nome === "Cansado").decisao, "renovar", "regra de anúncios: frequência alta renova");
  eq(decisoes.find(r => r.nome === "Estável").decisao, "manter", "regra de anúncios: dentro do padrão mantém");
  ok(decisoes.every(r => r.evidencia.length > 0), "cada decisão de anúncio mostra a evidência");
  const preset = P.presetTimeMarketing("imob");
  eq(preset.agentes.join(","), P.EQUIPES_NICHO.imob.join(","), "preset traz os agentes do nicho");
  const aplicado = P.aplicarPresetTimeMarketing(d, HOJE);
  ok(aplicado.aplicadasIds.length > 0, "preset cria as automações das sequências");
  const desfeito = P.desfazerPresetTimeMarketing(aplicado.dados);
  eq(desfeito.automacoes.length, (d.automacoes || []).length, "desfazer o preset remove só o que ele criou");
}

// ---------- 9. Marca e logo ----------
{
  const marca = P.extrairMarca(perfilBase(), "");
  eq(marca.cores.join(","), "#0A0A0A,#C5AD72", "extração de marca lê as cores do design");
  eq(marca.iniciais, "CL", "extração de marca monta as iniciais");
  const logos = P.logoSVG("Clínica Luz", marca.cores, marca.fonte);
  eq(logos.length, 3, "kit de logo traz 3 versões");
  ok(logos[0].svg.includes("Clínica Luz") && logos[0].svg.includes("<svg"), "logo horizontal traz o nome da empresa");
  ok(logos[1].svg.includes("CL"), "símbolo do logo traz as iniciais");
  ok(!logos.some(l => l.svg.includes("Elite 360")), "logo não carrega a marca do sistema");
}

// ---------- 10. Regras absolutas ----------
{
  ok(html.includes('content="2026.12.08.7800"'), "versão 2026.12.06.4100");
  ok(html.indexOf("id: 33") > 0 && html.indexOf("id: 33") < html.indexOf("id: 32"), "Novidades id 33 antes do 32");
  const nov33 = extrai("id: 33", "id: 32");
  ok(!nov33.includes(CIFRAO) && !nov33.includes(proibida), "Novidades 33 sem preço e sem a marca proibida");
  ok(!nov33.includes("—"), "Novidades 33 sem travessão");
  const tsApi = readdirSync("api").filter(f => f.endsWith(".ts"));
  eq(tsApi.length, 3, "api continua com exatamente 3 arquivos .ts");
  const rota = readFileSync("api/[...rota].ts", "utf8");
  const blocoRotas = rota.slice(rota.indexOf("const ROTAS"), rota.indexOf("};", rota.indexOf("const ROTAS")));
  const rotas = blocoRotas.match(/^\s+"?[a-z-]+"?:\s*\w+Handler,/gm) || [];
  eq(rotas.length, 40, "roteador com 40 rotas");
  eq(rotas.length, 40, "rotas: 40 rotas de um só segmento (parte 4 soma push, leads, meta-leads, icone, hub de agendas, leads Meta e analítica; Site Pro soma sitepro; integrações soma integracoes, skills e editores-pro)");
  const emBreve = extrai("ITENS_EM_BREVE", "];");
  ok(!emBreve.includes("analista"), "Em breve sem o analista (virou Peça ao sistema)");
  ok(html.includes('tb("pedir"'), "aba Peça ao sistema no menu");
  ok(html.includes('tb("crescer"'), "aba Crescimento no menu");
  ok(html.includes('"sec-site"'), "ITENS_FUNC conhece o construtor de site");
  ok(html.includes('tb("pedir", "Pedidos"'), "menu conhece a aba Pedidos (nome claro da antiga Peça ao sistema)");
  ok(html.includes("pedir: { apelido:"), "guia conhece Peça ao sistema");
  for (const fn of ["PecaAoSistema", "PainelIA", "ConstrutorSite", "OfertaFinancas", "PesquisaBI", "EstudioCanal", "LeadsPro", "AuditorAutomacoes", "RegrasAds", "PresetTimeMarketing", "MarcaKit", "VideoEstudio"]) {
    ok(html.includes("function " + fn + "("), "componente presente: " + fn);
  }
  ok(!codigoPuro.includes(CIFRAO), "código puro sem cifra de preço");
  ok(!codigoPuro.includes(proibida), "código puro sem a marca proibida");
  for (const frase of ["não foi configurada", "dono do sistema", "veja o README", "Falta conectar", "configurado no servidor"]) {
    ok(!codigoPuro.toLowerCase().includes(frase.toLowerCase()), "código puro sem a frase proibida: " + frase);
  }
  ok(!html.includes(proibida), "HTML inteiro sem a marca proibida");
  ok(!/dono do sistema/i.test(html) && !/não foi configurad/i.test(html) && !/falta integração/i.test(html), "HTML sem as frases proibidas das partes anteriores");
}

// ---------- 11. Servidor: cérebro multi-provedor, vídeo, pesquisa e SQL ----------
{
  const { execSync } = await import("node:child_process");
  const compilar = (entrada, saida) => execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { stdio: "pipe" });
  compilar("lib/server/llm.ts", "/tmp/pr16-llm.mjs");
  compilar("lib/server/uso-ia.ts", "/tmp/pr16-uso.mjs");
  compilar("lib/server/handlers/video.ts", "/tmp/pr16-video.mjs");
  compilar("lib/server/handlers/pesquisa.ts", "/tmp/pr16-pesquisa.mjs");
  compilar("lib/server/handlers/health.ts", "/tmp/pr16-health.mjs");
  compilar("api/[...rota].ts", "/tmp/pr16-roteador.mjs");
  const llm = await import("/tmp/pr16-llm.mjs");
  const uso = await import("/tmp/pr16-uso.mjs");
  const vid = await import("/tmp/pr16-video.mjs");
  const pesq = await import("/tmp/pr16-pesquisa.mjs");
  const health = await import("/tmp/pr16-health.mjs");

  eq(llm.nivelDaTarefa("classificacao"), "barata", "servidor: classificação no modelo econômico");
  eq(llm.nivelDaTarefa("site"), "forte", "servidor: site no modelo forte");
  const corpoGem = llm.montarCorpoGemini("sistema", "pedido", 500);
  ok(!!corpoGem.systemInstruction && corpoGem.contents[0].parts[0].text === "pedido", "servidor: corpo do Gemini montado");
  const corpoClaude = llm.montarCorpoClaude("sistema", "pedido", "claude-3-5-haiku-latest", 500);
  ok(corpoClaude.system === "sistema" && corpoClaude.messages[0].content === "pedido", "servidor: corpo do Claude montado");
  eq(llm.extrairTextoGemini({ candidates: [{ content: { parts: [{ text: "olá" }] } }] }), "olá", "servidor: texto do Gemini extraído");
  eq(llm.extrairTextoClaude({ content: [{ type: "text", text: "oi" }] }), "oi", "servidor: texto do Claude extraído");
  eq(llm.extrairUsoIA("openai", { usage: { prompt_tokens: 10, completion_tokens: 5 } }).tokensEntrada, 10, "servidor: uso da OpenAI lido");
  eq(llm.extrairUsoIA("gemini", { usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3 } }).tokensSaida, 3, "servidor: uso do Gemini lido");
  eq(llm.extrairUsoIA("claude", { usage: { input_tokens: 9, output_tokens: 4 } }).tokensEntrada, 9, "servidor: uso do Claude lido");
  eq(llm.estimarCustoIA("gpt-4o-mini", 1000000, 1000000), 0.75, "servidor: custo por milhão de tokens calculado");
  eq(llm.escolherProvedor({ GEMINI_API_KEY: "x" }, {}).id, "gemini", "servidor: escolhe o provedor com chave");
  eq(llm.escolherProvedor({ OPENAI_API_KEY: "x", GEMINI_API_KEY: "x" }, { rotaPreferida: "gemini" }).id, "gemini", "servidor: rota de evidência vence a ordem padrão");
  ok(llm.llmDisponivel({}) === false && llm.llmDisponivel({ ANTHROPIC_API_KEY: "x" }) === true, "servidor: disponibilidade reflete as chaves");
  ok(llm.validarPedidoLLM("s", "u").ok && !llm.validarPedidoLLM("x".repeat(6001), "u").ok, "servidor: validação de tamanho do pedido");
  const semChave = await llm.chamarLLM({}, { sistema: "s", usuario: "u" });
  ok(semChave.erro.includes("a escrita com IA está a caminho"), "servidor: sem chave, a mensagem honesta do modelo guiado");

  ok(!uso.avaliarCotaIA("mensal", 150, false).permitido, "cota: mensal esgotada bloqueia");
  ok(uso.avaliarCotaIA("mensal", 150, true).permitido, "cota: chave própria não consome a cota");
  eq(uso.mesUsoIA("2026-12-06T10:00:00Z"), "2026-12", "cota: mês do uso extraído");
  const resumo = uso.resumoUsoIA([{ email: "a@b.c", mes: "2026-12", provedor: "openai", modelo: "gpt-4o-mini", tarefa: "escrita", tokensEntrada: 100, tokensSaida: 50, custoUSD: 0.01, chavePropria: false }, { email: "a@b.c", mes: "2026-12", provedor: "gemini", modelo: "gemini-2.0-flash", tarefa: "escrita", tokensEntrada: 80, tokensSaida: 40, custoUSD: 0.005, chavePropria: true }], "2026-12");
  eq(resumo.acoes, 2, "resumo de uso conta as ações");
  eq(resumo.acoesCota, 1, "resumo de uso separa o que conta para a cota");
  ok(uso.validarChavePropria("openai", "sk-teste123456").ok, "chave própria válida aceita");
  ok(!uso.validarChavePropria("openai", "com espaço aqui").ok, "chave própria com espaço recusada");
  ok(!uso.validarChavePropria("outro", "sk-teste123456").ok, "provedor desconhecido recusado");

  const corpoRunway = vid.montarCorpoRunway("anima a foto", "https://exemplo.com/foto.jpg", "stories", 5, "Estética", "Clínica Luz");
  eq(corpoRunway.rota, "/image_to_video", "vídeo: com imagem, Runway anima a imagem");
  eq(corpoRunway.corpo.ratio, "720:1280", "vídeo: stories usa a proporção vertical");
  eq(vid.montarCorpoRunway("um vídeo", "", "feed", 10, "", "").rota, "/text_to_video", "vídeo: sem imagem, Runway gera do texto");
  eq(vid.extrairVideoRunway({ status: "SUCCEEDED", output: ["https://exemplo.com/v.mp4"] }), "https://exemplo.com/v.mp4", "vídeo: URL do Runway extraída");
  ok(vid.provedoresVideo({ FAL_KEY: "x" }).fal && !vid.provedoresVideo({ FAL_KEY: "x" }).runway, "vídeo: provedores ligados refletem as chaves");
  ok(vid.provedoresVideo({}).higgsfield === false, "vídeo: Higgsfield nunca finge estar ligado");

  ok(pesq.urlSegura("https://exemplo.com.br/pagina").ok, "pesquisa: endereço público aceito");
  ok(!pesq.urlSegura("http://localhost:3000").ok, "pesquisa: localhost recusado");
  ok(!pesq.urlSegura("http://127.0.0.1/admin").ok, "pesquisa: IP de loopback recusado");
  ok(!pesq.urlSegura("http://192.168.0.10/").ok, "pesquisa: IP privado recusado");
  ok(!pesq.urlSegura("http://169.254.169.254/latest/meta-data").ok, "pesquisa: endereço de metadados recusado");
  ok(!pesq.urlSegura("ftp://exemplo.com").ok, "pesquisa: protocolo fora de http/https recusado");
  const estrutura = pesq.extrairEstruturaHTML('<html lang="pt-BR"><head><title>Clínica Luz Estética em Indaiatuba</title><meta name="description" content="Harmonização natural com avaliação gratuita."><meta name="viewport" content="width=device-width"></head><body><h1>Pele descansada</h1><p>A Clínica Luz atende Indaiatuba com harmonização natural e avaliação gratuita em 40 minutos.</p><img src="a.jpg"><a href="/agendar">Agendar avaliação</a><script type="application/ld+json">{}</script></body></html>');
  eq(estrutura.titulo, "Clínica Luz Estética em Indaiatuba", "pesquisa: título extraído da página");
  eq(estrutura.h1.length, 1, "pesquisa: H1 extraído");
  ok(estrutura.temViewport && estrutura.temDadosEstruturados, "pesquisa: viewport e dados estruturados detectados");
  ok(estrutura.imagens[0].temAlt === false, "pesquisa: imagem sem texto alternativo detectada");
  ok(estrutura.botoes.includes("Agendar avaliação"), "pesquisa: chamada de ação detectada");

  const diagGem = health.diagnosticoServidor({ GEMINI_API_KEY: "x" });
  ok(diagGem.llm && diagGem.gemini && !diagGem.claude, "health: Gemini sozinho liga o cérebro");
  ok(health.diagnosticoServidor({ RUNWAY_API_KEY: "x" }).runway, "health: Runway aparece no diagnóstico");

  const rota = readFileSync("api/[...rota].ts", "utf8");
  ok(rota.includes("video: videoHandler") && rota.includes("pesquisa: pesquisaHandler"), "roteador conhece vídeo e pesquisa");
  const handlerLlm = readFileSync("lib/server/handlers/llm.ts", "utf8");
  ok(handlerLlm.includes("cotaEsgotada") && handlerLlm.includes('"batalha"') && handlerLlm.includes('"estimar"'), "handler de IA traz cota, batalha e estimativa");
  const store = readFileSync("lib/server/store.ts", "utf8");
  ok(store.includes("elite_uso_ia") && store.includes("elite_chaves_ia"), "store grava uso e chave própria");
  const sqlUso = readFileSync("api/uso-ia.sql", "utf8");
  const sqlChaves = readFileSync("api/chaves-ia.sql", "utf8");
  ok(sqlUso.includes("elite_uso_ia") && sqlChaves.includes("elite_chaves_ia"), "SQL da parte 3 presente");
  ok(!sqlUso.includes(CIFRAO) && !sqlUso.includes(proibida) && !sqlChaves.includes(CIFRAO) && !sqlChaves.includes(proibida), "SQL sem preço e sem a marca proibida");
  const llmTs = readFileSync("lib/server/llm.ts", "utf8");
  ok(llmTs.includes("a escrita com IA está a caminho"), "llm.ts mantém a mensagem honesta do modelo guiado");
  ok(!/dono do sistema/i.test(llmTs) && !/não foi configurad/i.test(llmTs), "llm.ts sem as frases proibidas");
  for (const f of ["lib/server/handlers/llm.ts", "lib/server/handlers/video.ts", "lib/server/handlers/pesquisa.ts", "lib/server/uso-ia.ts"]) {
    const conteudo = readFileSync(f, "utf8");
    ok(!/dono do sistema/i.test(conteudo) && !/não foi configurad/i.test(conteudo) && !/precisa criar a chave/i.test(conteudo), f + " sem as frases proibidas");
  }
}

// ---------- 12. Lote 23: escada de permissões, catálogo, ponte, domínio, estilos, tema, slides e vídeo editável ----------
{
  const diag = { supabase: true, llm: true, gemini: false, claude: false, fal: true, runway: false, voz: false, transcricao: true, youtube: true, metaToken: false, metaAds: false, googleOAuth: false, canva: false };
  const d = dadosRicos();
  const escada = P.escadaPermissoes(diag, {}, d);
  ok(escada.every(i => i.nivel === "somente-leitura"), "escada: tudo começa somente leitura");
  ok(escada.find(i => i.id === "cerebro").ligado, "escada: cérebro ligado pelo diagnóstico");
  ok(!escada.find(i => i.id === "canva").ligado, "escada: Canva em breve sem conexão");
  const escadaEscrita = P.escadaPermissoes(diag, { google: "escrita", cerebro: "escrita" }, d);
  eq(escadaEscrita.find(i => i.id === "google").nivel, "somente-leitura", "escada: escrita não libera conector desligado");
  const escadaGoogle = P.escadaPermissoes({ ...diag, googleOAuth: true }, { google: "escrita" }, d);
  ok(escadaGoogle.find(i => i.id === "google").podeEscrever, "escada: escrita liberada pelo cliente permite escrever com aprovação");
  eq(escadaGoogle.find(i => i.id === "cerebro").nivel, "somente-leitura", "escada: cérebro é somente leitura por natureza");
  const perms = P.alternarPermissao({}, "google", "escrita");
  eq(perms.google, "escrita", "escada: alternar libera a escrita");
  eq(P.alternarPermissao(perms, "google", "leitura").google, undefined, "escada: alternar volta para somente leitura");
  const catalogo = P.catalogoFerramentas(diag, {}, d);
  eq(catalogo.total, P.CONECTORES_CATALOGO.length, "catálogo lista todas as ferramentas");
  ok(catalogo.ligados > 0 && catalogo.emBreve > 0, "catálogo separa ligadas e em breve");
  eq(catalogo.somenteLeitura, catalogo.total, "catálogo: sem liberação, tudo somente leitura");
  ok(!P.pontePronta({ url: "", ativo: false, eventos: [] }).pronta, "ponte: sem endereço e sem eventos não está pronta");
  ok(P.pontePronta({ url: "https://fluxo.exemplo.com/hook", ativo: true, eventos: ["lead-novo"] }).pronta, "ponte: pronta com endereço, evento e ligada");
  eq(P.resumoDisparoPonte([{ ok: true }, { ok: false }, { ok: true }]).ok, 2, "ponte: resumo conta os disparos entregues");
  ok(P.dominioValido("clinica-luz.com.br"), "domínio válido aceito");
  ok(!P.dominioValido("https://clinica.com.br/x"), "domínio com protocolo recusado");
  ok(!P.dominioValido("sem-ponto"), "domínio sem ponto recusado");
  const passos = P.passosDominioProprio("clinica-luz.com.br");
  eq(passos.length, 6, "domínio próprio tem 6 passos guiados");
  ok(passos[2].detalhe.includes("clinica-luz.com.br"), "passo de DNS cita o domínio do cliente");
  eq(P.ESTILOS_SITE.length, 6, "biblioteca de estilos traz 6 estilos");
  eq(P.estiloSitePorId("premium-escuro").nome, "Premium escuro", "estilo por id encontrado");
  eq(P.estiloSitePorId("inexistente").id, "classico", "estilo desconhecido cai no clássico");
  const perfil = perfilBase();
  const specEstilo = P.especificacaoSite(perfil, { cidade: "Indaiatuba", estiloId: "premium-escuro" });
  eq(specEstilo.estilo.id, "premium-escuro", "site compõe a partir do estilo escolhido");
  ok(P.gerarSiteHTML(specEstilo).includes("Georgia"), "site usa a fonte do estilo");
  ok(P.gerarSiteHTML(specEstilo).includes("#0A0A0A"), "site usa as cores da marca sobre o estilo");
  const tema = P.temaDaMarca(perfil, { cores: ["#0A0A0A", "#C5AD72"], fonte: "serifada clássica", estiloSite: "premium-escuro" });
  eq(tema.cores.join(","), "#0A0A0A,#C5AD72", "tema único carrega as cores da marca");
  ok(tema.aplicaEm.includes("site") && tema.aplicaEm.includes("documentos"), "tema único declara onde se aplica");
  ok(P.cabecalhoTemaDocumento(tema)[1].includes("Tema da marca"), "cabeçalho de documento traz o tema");
  const docTema = P.documentoDoSistema("relatorio", d, HOJE);
  ok(docTema.texto.includes("Tema da marca"), "relatório sai com o tema único da marca");
  const oferta = P.montarOferta(perfil, { nome: "Avaliação completa", promessa: "Pele descansada em 40 minutos", inclui: ["Avaliação", "Plano de tratamento"], bonus: ["Retorno em 15 dias"], garantia: "Revisão gratuita", provas: "Depoimento real", precoTxt: "sob avaliação" });
  const proposta = P.propostaSlides(perfil, oferta, tema);
  eq(proposta.slides.length, 6, "proposta em slides tem 6 lâminas");
  eq(proposta.slides[0].titulo, "Clínica Luz", "proposta abre com a empresa do cliente");
  ok(proposta.slides.find(s => s.id === "investimento").linhas[0].includes("sob avaliação"), "proposta traz o preço decidido pelo cliente");
  const htmlProposta = P.gerarPropostaHTML(proposta);
  ok(htmlProposta.includes("<section>") && htmlProposta.includes("Clínica Luz"), "proposta em slides vira um arquivo só");
  ok(!htmlProposta.includes("Elite 360"), "proposta não carrega a marca do sistema");
  const tpl = P.templateWrapped(d, HOJE);
  const spec = P.specVideoEditavel(tpl, null);
  eq(spec.cenas.length, tpl.cenas.length, "spec editável espelha as cenas do modelo");
  const specEditada = P.aplicarEdicaoSpec(spec, 1, "textoTela", "Nosso ano em números reais");
  eq(specEditada.cenas[0].textoTela, "Nosso ano em números reais", "spec editável aceita a edição da cena");
  eq(spec.cenas[0].textoTela, tpl.cenas[0].textoTela, "edição da spec não altera a original");
  const specRelida = P.specVideoEditavel(tpl, { spec: { cenas: specEditada.cenas } });
  eq(specRelida.cenas[0].textoTela, "Nosso ano em números reais", "spec guardada no projeto volta na releitura");
  ok(P.promptDaSpec(specEditada).includes("Nosso ano em números reais"), "prompt de renderização usa a spec editada");
  const dNorm = P.normDados({ videoProjetos: [{ template: "wrapped", spec: { cenas: [{ n: 1, tempo: "0s a 3s", textoTela: "Oi", prompt: "p" }] } }], ponteAutomacao: { url: "https://x.exemplo.com", ativo: true, eventos: ["lead-novo", "invalido"], log: [{ evento: "teste", ok: true }] }, permissoesConectores: { google: "escrita", cerebro: "outra" }, site: { dominio: "clinica.com.br", dominioStatus: "verificado" }, marca: { estiloSite: "natural" } });
  eq(dNorm.videoProjetos[0].spec.cenas[0].textoTela, "Oi", "normDados guarda a spec editável do vídeo");
  eq(dNorm.ponteAutomacao.eventos.join(","), "lead-novo", "normDados filtra eventos inválidos da ponte");
  eq(dNorm.permissoesConectores.google, "escrita", "normDados guarda a permissão liberada");
  eq(dNorm.permissoesConectores.cerebro, undefined, "normDados descarta permissão inválida");
  eq(dNorm.site.dominioStatus, "verificado", "normDados guarda o status do domínio");
  eq(dNorm.marca.estiloSite, "natural", "normDados guarda o estilo do site");
  const rPonte = P.rotearPedido("quero ligar meu n8n quando entrar lead novo", d);
  ok(rPonte.encaixa && rPonte.skill === "Ponte de automação", "roteador manda webhook para a ponte");
  ok(html.includes('function PonteAutomacao('), "componente da ponte presente");
  ok(html.includes("Catálogo governado de ferramentas"), "catálogo governado na tela O que está ligado");
  ok(html.includes("Biblioteca de estilos"), "biblioteca de estilos no construtor de site");
  ok(html.includes("Domínio do seu site") && html.includes("Publicar o site agora"), "fluxo de domínio e publicação no construtor");
  ok(html.includes("Proposta comercial em slides"), "proposta em slides na oferta");
  ok(html.includes("Baixar a spec editável"), "spec editável no estúdio de vídeo");
  ok(html.includes("Tema único da marca"), "tema único no kit de marca");
}

// ---------- 13. Servidor da ponte de automação ----------
{
  const { execSync } = await import("node:child_process");
  execSync("npx esbuild lib/server/handlers/ponte-automacao.ts --bundle --platform=node --format=esm --outfile=/tmp/pr16-ponte.mjs --log-level=error", { stdio: "pipe" });
  const ponte = await import("/tmp/pr16-ponte.mjs");
  ok(ponte.eventoPonteValido("lead-novo") && ponte.eventoPonteValido("venda-fechada") && ponte.eventoPonteValido("teste"), "ponte: eventos declarados aceitos");
  ok(!ponte.eventoPonteValido("apagar-tudo"), "ponte: evento não declarado recusado");
  const payload = ponte.montarPayloadPonte("venda-fechada", { cliente: "Maria", valor: 800, extra: { aninhado: true }, longo: "x".repeat(500) }, "Clínica Luz", "2026-12-06T20:00:00Z");
  eq(payload.evento, "venda-fechada", "ponte: pacote traz o evento");
  eq(payload.dados.cliente, "Maria", "ponte: pacote traz os dados do evento");
  eq(payload.dados.extra, undefined, "ponte: pacote descarta objetos aninhados");
  eq(payload.dados.longo.length, 300, "ponte: pacote corta textos longos");
  eq(payload.origem, "Elite 360 System AI", "ponte: pacote declara a origem");
  const rota = readFileSync("api/[...rota].ts", "utf8");
  ok(rota.includes('"ponte-automacao": ponteHandler'), "roteador conhece a ponte de automação");
  const handlerPonte = readFileSync("lib/server/handlers/ponte-automacao.ts", "utf8");
  ok(!/dono do sistema/i.test(handlerPonte) && !/não foi configurad/i.test(handlerPonte) && !/precisa criar a chave/i.test(handlerPonte), "handler da ponte sem as frases proibidas");
  const readme = readFileSync("api/README.md", "utf8");
  ok(readme.includes("ponte-automacao"), "README documenta a ponte de automação");
}

console.log("\nPR14 (parte 3): " + passou + " passaram, " + falhou + " falharam");
if (falhou) process.exit(1);
