// Suíte PR 14 (parte 1): bloco de governança — checklist guiado com perfil
// permanente do negócio, próxima ação obrigatória + alertas + intenção,
// índice de saúde, relatório mensal (PDF + resumo falado) e a revisão de
// mensagens (benefício primeiro, nada de "dono do sistema"/"não foi
// configurada"). Mesmo padrão das suítes anteriores: funções puras extraídas
// do index.html, renderização com stubs e handlers compilados com esbuild.
import { execFileSync } from "node:child_process";

function semJSX(codigo) { return "var React = (typeof React !== \"undefined\" && React) || { createElement: () => null, Fragment: \"Fragment\" };\n" + execFileSync("npx", ["esbuild", "--loader=jsx", "--jsx=transform", "--log-level=error"], { input: codigo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); }
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";

let passou = 0, falhou = 0;
function ok(cond, nome) {
  if (cond) { passou++; console.log("  ok  " + nome); }
  else { falhou++; console.log("FALHOU  " + nome); }
}
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const CIFRAO = "R" + "$";
const proibida = "Viver de " + "IA";

// extrai um trecho do script inline entre dois marcadores
function extrai(inicio, fim) {
  const i = html.indexOf(inicio);
  const j = html.indexOf(fim, i);
  if (i < 0 || j < 0) throw new Error("não achei " + inicio);
  return html.slice(i, j);
}
// extrai uma função por nome, com balanceamento de chaves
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

// sandbox de funções puras
const sandbox = { localStorage: { getItem: () => null, setItem: () => {} } };
const codigoPuro = [
  extrai("const somaDiasISO =", "function perfilNegocioCompleto"),
  extraiFuncao("perfilNegocioCompleto"),
  extrai("const PASSOS_CHECKLIST =", "function estadoChecklist"),
  extraiFuncao("estadoChecklist"),
  extrai("const FOCOS_CHECKLIST =", "function classificarIntencao"),
  extraiFuncao("classificarIntencao"),
  extrai("const INTENCOES_LEAD =", "function intencaoLead"),
  extraiFuncao("intencaoLead"),
  extraiFuncao("proximaAcaoLead"),
  extraiFuncao("alertasLeads"),
  extraiFuncao("indiceSaude"),
  extraiFuncao("mesAnteriorISO"),
  extraiFuncao("numerosDoMes"),
  extraiFuncao("relatorioMensal"),
  extrai("const MESES_PT =", "function nomeMesPT"),
  extraiFuncao("nomeMesPT"),
  extraiFuncao("textoResumoRelatorio"),
  extraiFuncao("janelaSemana"),
  extraiFuncao("numerosDaSemana"),
  extraiFuncao("resumoSemanal"),
  extraiFuncao("pendenciasVencidas"),
  extraiFuncao("textoResumoSemanal"),
].join("\n");
// dependências: hojeISO, diasDesde, normNegocio, PERFIL0, normDados
const deps = [
  extrai("const hojeISO =", "const fmtData"),
  extrai("const diasDesde =", "// ===== PR 14"),
  extrai("const PERFIL0 =", "const normDados"),
  extrai("const normDados =", "const lerDados"),
  extrai("// ===== PR 27: Estúdio de Voz e Vídeo com IA", "const NOVIDADES = ["),
].join("\n").replace(/const ICONES_AGENTE = \{[\s\S]*?\n\};/, "const ICONES_AGENTE = {};");
const fnReal = new Function("const TIPOS = []; const tipoDeNicho = () => '';\n" + semJSX(deps) + "\n" + semJSX(codigoPuro) + "\nreturn { somaDiasISO, perfilNegocioCompleto, PASSOS_CHECKLIST, estadoChecklist, FOCOS_CHECKLIST, focoChecklist, passosPriorizados, BLOCOS_CONTEXTO, conteudoBloco, blocosContexto, revisarBlocos, classificarIntencao, INTENCOES_LEAD, intencaoLead, proximaAcaoLead, alertasLeads, indiceSaude, mesAnteriorISO, numerosDoMes, relatorioMensal, nomeMesPT, textoResumoRelatorio, janelaSemana, numerosDaSemana, resumoSemanal, textoResumoSemanal, normNegocio, normDados };");
const P = fnReal();

const HOJE = "2026-12-06";
const perfilBase = () => ({
  nome: "Ana", empresa: "Clínica Luz", nicho: "Estética / Beleza", meta: 10000,
  servicos: [{ nome: "Avaliação", preco: 0, custoVar: 10 }],
  expediente: { dias: [1, 2, 3, 4, 5], ini: "09:00", fim: "18:00" },
  negocio: { posicionamento: "Harmonização natural para mulheres", publico: "Mulheres 30-50", pilares: "bastidores, resultados", regras: "Avaliação gratuita", faq: "P: Dói? R: Não.", tomVoz: "direto e acolhedor", servicosPreco: [{ nome: "Avaliação", preco: "grátis" }], exemplos: "Legenda aprovada: pele descansada, sem parecer outra pessoa.", design: "Fundo claro com dourado nos detalhes." },
});

// ---------- checklist + perfil permanente ----------
{
  const pn = P.perfilNegocioCompleto(perfilBase());
  eq(pn.pct, 100, "perfil completo = 100%");
  ok(pn.nucleo === true, "núcleo do perfil completo");
  eq(pn.faltantes.length, 0, "perfil completo sem faltantes");
  const pn2 = P.perfilNegocioCompleto({ empresa: "", nicho: "", negocio: {} });
  ok(pn2.pct < 100 && pn2.faltantes.length >= 8, "perfil vazio lista o que falta preencher");
  ok(pn2.nucleo === false, "perfil vazio não fecha o núcleo");

  eq(P.PASSOS_CHECKLIST.length, 10, "checklist tem 10 passos");
  const ids = P.PASSOS_CHECKLIST.map(p => p.id);
  for (const id of ["perfil", "meta", "servicos", "whatsapp", "metaads", "googleads", "funil", "leads", "automacoes", "vitoria"]) ok(ids.includes(id), "passo presente: " + id);
  ok(P.PASSOS_CHECKLIST.filter(p => p.breve).every(p => !p.acao || p.acao === ""), "passos em breve não têm botão de ação");
  ok(!/falta integração|configurad|dono do sistema/i.test(JSON.stringify(P.PASSOS_CHECKLIST)), "passos sem linguagem de falta");

  const d0 = P.normDados({});
  const e0 = P.estadoChecklist(d0);
  ok(e0.pct < 100, "conta nova começa com checklist incompleto");
  ok(e0.proximo && e0.proximo.id === "perfil", "primeiro passo é o perfil do negócio");
  eq(e0.vitoria, false, "sem venda nem atendimento, sem vitória");

  const d1 = P.normDados({ perfil: perfilBase(), leads: [{ id: 1, nome: "Maria", data: HOJE, etapa: "Novo" }], vendas: [{ id: 1, data: HOJE, nome: "Maria", valor: 500, status: "Fechada" }], agenda: [], checklist: { feitos: { metaads: true } } });
  const e1 = P.estadoChecklist(d1);
  ok(e1.passos.find(p => p.id === "perfil").feito, "perfil feito com o núcleo preenchido");
  ok(e1.passos.find(p => p.id === "meta").feito, "meta feita");
  ok(e1.passos.find(p => p.id === "servicos").feito, "serviços feitos");
  ok(e1.passos.find(p => p.id === "funil").feito, "funil feito com lead em etapa");
  ok(e1.passos.find(p => p.id === "leads").feito, "leads feitos");
  ok(e1.passos.find(p => p.id === "metaads").feito, "metaads feito pela marca manual");
  ok(e1.passos.find(p => p.id === "vitoria").feito && e1.vitoria, "primeira vitória com venda fechada");
  ok(!e1.passos.find(p => p.id === "whatsapp").feito, "whatsapp pendente (em breve)");
  ok(e1.pct >= 70, "percentual acompanha os passos feitos");
  ok(e1.proximo && e1.proximo.id === "automacoes" && !e1.proximo.breve, "próximo passo pendente é automações (agora acionável, com botão)");

  // normDados preserva e normaliza o perfil permanente e o checklist
  const d2 = P.normDados({ perfil: { negocio: { posicionamento: "X".repeat(500), servicosPreco: [{ nome: "A", preco: "10" }, "lixo", null] } }, checklist: { feitos: { funil: true }, vitoriaEm: HOJE } });
  eq(d2.perfil.negocio.posicionamento.length, 300, "posicionamento limitado");
  eq(d2.perfil.negocio.servicosPreco.length, 1, "serviços inválidos removidos");
  ok(d2.checklist.feitos.funil === true && d2.checklist.vitoriaEm === HOJE, "checklist preservado");
  const d3 = P.normDados({});
  ok(d3.perfil.negocio && Array.isArray(d3.perfil.negocio.servicosPreco), "conta antiga ganha perfil do negócio vazio");
  ok(d3.checklist && d3.checklist.feitos, "conta antiga ganha checklist vazio");

  // "comece por uma só" (item 101 do levantamento 6)
  eq(P.FOCOS_CHECKLIST.length, 5, "cinco tarefas para escolher");
  const fids = P.FOCOS_CHECKLIST.map(f => f.id);
  for (const id of ["leads", "conteudo", "anuncios", "organizacao", "cobranca"]) ok(fids.includes(id), "foco presente: " + id);
  ok(P.FOCOS_CHECKLIST.every(f => ids.includes(f.passo)), "todo foco aponta para um passo do checklist");
  ok(P.FOCOS_CHECKLIST.every(f => f.funcao && f.tab && /uma semana/.test(f.semana)), "todo foco tem função, destino e teste de uma semana");
  ok(!/falta integração|configurad|dono do sistema/i.test(JSON.stringify(P.FOCOS_CHECKLIST)), "focos sem linguagem de falta");
  eq(P.focoChecklist("leads").funcao, "CRM de Leads", "foco leads destaca o CRM");
  eq(P.focoChecklist("cobranca").funcao, "Recorrência", "foco cobrança destaca a Recorrência");
  eq(P.focoChecklist("inexistente"), null, "foco inválido volta nulo");
  eq(P.focoChecklist(""), null, "sem foco, nulo");
  const ord1 = P.passosPriorizados(e0.passos, "anuncios");
  eq(ord1[0].id, "metaads", "passo do foco sobe para o topo");
  eq(ord1.length, e0.passos.length, "reordenar não perde passo");
  eq(P.passosPriorizados(e0.passos, "")[0].id, "perfil", "sem foco, ordem original");
  eq(P.passosPriorizados(e0.passos, "conteudo")[0].id, "perfil", "foco conteúdo prioriza o perfil (pilares)");
  const dFoco = P.normDados({ checklist: { feitos: {}, foco: "leads" } });
  eq(dFoco.checklist.foco, "leads", "foco preservado no normDados");
  eq(P.normDados({}).checklist.foco, "", "conta antiga ganha foco vazio");
}

// ---------- próxima ação + intenção + alertas ----------
{
  eq(P.classificarIntencao("quanto custa o tratamento?"), "preco", "intenção preço");
  eq(P.classificarIntencao("vou pensar e te falo depois"), "depois", "intenção depois");
  eq(P.classificarIntencao("não quero, obrigada"), "nao", "intenção não");
  eq(P.classificarIntencao("quero agendar para quinta"), "interessado", "intenção interessado");
  eq(P.classificarIntencao("oi, tudo bem?"), "", "sem sinal, sem intenção");
  eq(P.intencaoLead({ intencao: "depois", msg: "quanto custa?" }), "depois", "intenção manual manda");
  eq(P.intencaoLead({ msg: "quanto custa?" }), "preco", "intenção automática da mensagem");

  eq(P.proximaAcaoLead({ convertido: true }, HOJE), null, "lead convertido não tem próxima ação");
  const novo = P.proximaAcaoLead({ data: HOJE, msg: "" }, HOJE);
  ok(/boas-vindas/i.test(novo.acao) && novo.data === HOJE && !novo.vencida, "lead de hoje: boas-vindas hoje");
  const quente = P.proximaAcaoLead({ data: "2026-12-04", msg: "quanto custa?" }, HOJE);
  ok(/responder agora/i.test(quente.acao) && quente.vencida, "pediu preco ha 2 dias sem resposta: responder agora, vencido");
  const preco = P.proximaAcaoLead({ data: HOJE, msg: "quanto custa?" }, HOJE);
  ok(/responder agora/i.test(preco.acao) && /intenção de compra/i.test(preco.acao), "pediu preço: responder agora, intenção de compra");
  const depois = P.proximaAcaoLead({ data: HOJE, msg: "vou pensar" }, HOJE);
  ok(depois.data > HOJE && !depois.vencida, "depois: retomada com prazo futuro");
  const nao = P.proximaAcaoLead({ data: HOJE, msg: "não quero" }, HOJE);
  ok(/encerrar/i.test(nao.acao), "não quer: encerrar com educação");
  const manual = P.proximaAcaoLead({ data: HOJE, proxAcao: "Ligar para a Maria", proxAcaoData: "2026-12-01" }, HOJE);
  ok(manual.manual && manual.vencida && manual.acao === "Ligar para a Maria", "ação manual vencida detectada");
  const pensar = P.proximaAcaoLead({ data: "2026-12-01", pensarEm: "2026-12-02", msg: "vou pensar" }, HOJE);
  ok(pensar.vencida && /follow-up/i.test(pensar.acao), "pensando há 3+ dias: follow-up devido");
  const frio = P.proximaAcaoLead({ data: "2026-11-20", msg: "vi o anuncio de voces" }, HOJE);
  ok(/reativar/i.test(frio.acao) && frio.vencida, "lead frio: reativar");

  const leads = [
    { id: 1, nome: "Quente", data: "2026-12-05", msg: "quanto custa?" },
    { id: 2, nome: "Parado", data: "2026-11-30", msg: "vi o anuncio de voces" },
    { id: 3, nome: "Ok", data: HOJE, msg: "oi", ultimaInteracao: HOJE + "T10:00:00" },
    { id: 4, nome: "Conv", data: HOJE, convertido: true },
  ];
  const al = P.alertasLeads(leads, HOJE);
  ok(al.quentesSemResposta.some(l => l.id === 1), "alerta: quente sem resposta");
  ok(al.parados.some(l => l.id === 2), "alerta: parado há 4+ dias");
  ok(al.vencidas.length >= 1 && al.vencidas.some(l => l.id === 2), "alerta: próxima ação vencida do lead parado");
  ok(!al.quentesSemResposta.some(l => l.id === 3), "respondido hoje não alerta");
  eq(al.abertos, 3, "convertido fora dos abertos");
}

// ---------- índice de saúde ----------
{
  const dVazio = P.normDados({});
  const s0 = P.indiceSaude(dVazio, HOJE);
  ok(s0.nota >= 0 && s0.nota <= 100, "saúde da conta vazia dentro da faixa");
  eq(s0.componentes.length, 4, "4 componentes");
  eq(s0.componentes.reduce((x, c) => x + c.max, 0), 100, "componentes somam 100");
  ok(s0.componentes.every(c => c.dica && c.dica.length > 10), "todo componente tem dica");
  ok(!/falta|configurad/i.test(JSON.stringify(s0.componentes)), "dicas sem linguagem de falta");

  const dBom = P.normDados({
    perfil: perfilBase(),
    leads: [{ id: 1, nome: "A", data: HOJE, ultimaInteracao: HOJE + "T09:00:00" }],
    vendas: [{ id: 1, data: HOJE, valor: 10000, status: "Fechada" }],
    agenda: [{ id: 1, data: HOJE, status: "Concluído" }, { id: 2, data: "2026-12-05", status: "Concluído" }, { id: 3, data: "2026-12-04", status: "Concluído" }, { id: 4, data: "2026-12-03", status: "Concluído" }, { id: 5, data: "2026-12-02", status: "Concluído" }, { id: 6, data: "2026-12-01", status: "Concluído" }, { id: 7, data: "2026-11-30", status: "Concluído" }],
  });
  const s1 = P.indiceSaude(dBom, HOJE);
  ok(s1.nota >= 90, "conta redonda tem nota alta (" + s1.nota + ")");
  eq(s1.faixa, "Saudável", "faixa saudável");
  eq(s1.componentes.find(c => c.nome === "Progresso da meta").pontos, 30, "meta batida = 30");

  const dRuim = P.normDados({ perfil: { meta: 10000 }, leads: [{ id: 1, nome: "A", data: "2026-11-01" }, { id: 2, nome: "B", data: "2026-11-02" }], vendas: [], agenda: [] });
  const s2 = P.indiceSaude(dRuim, HOJE);
  ok(s2.nota < 50 && s2.faixa === "Precisa de cuidado", "conta parada cai na faixa de cuidado (" + s2.nota + ")");
  const dMeta = P.normDados({ perfil: { meta: 10000 }, vendas: [{ id: 1, data: HOJE, valor: 5000, status: "Fechada" }], leads: [], agenda: [] });
  eq(P.indiceSaude(dMeta, HOJE).componentes[0].pontos, 15, "metade da meta = 15 pontos");
  const dSemMeta = P.normDados({ perfil: { meta: 0 }, leads: [], vendas: [], agenda: [] });
  eq(P.indiceSaude(dSemMeta, HOJE).componentes[0].pontos, 0, "sem meta, componente zerado com dica");
}

// ---------- relatório mensal ----------
{
  eq(P.mesAnteriorISO("2026-12"), "2026-11", "mês anterior");
  eq(P.mesAnteriorISO("2026-01"), "2025-12", "mês anterior virando o ano");
  eq(P.nomeMesPT("2026-12"), "dezembro de 2026", "nome do mês em pt-BR");
  const d = P.normDados({
    perfil: perfilBase(),
    leads: [{ id: 1, data: "2026-12-02" }, { id: 2, data: "2026-12-03" }, { id: 3, data: "2026-11-10" }],
    agenda: [{ id: 1, data: "2026-12-04", status: "Concluído" }, { id: 2, data: "2026-12-05", status: "Faltou" }, { id: 3, data: "2026-11-11", status: "Concluído" }],
    vendas: [{ id: 1, data: "2026-12-05", valor: 1000, status: "Fechada" }, { id: 2, data: "2026-11-12", valor: 500, status: "Fechada" }, { id: 3, data: "2026-12-06", valor: 999, status: "Aberta" }],
  });
  const rel = P.relatorioMensal(d, "2026-12");
  eq(rel.atual.leads, 2, "leads do mês");
  eq(rel.atual.agendamentos, 2, "agendamentos do mês");
  eq(rel.atual.concluidos, 1, "concluídos do mês");
  eq(rel.atual.faltas, 1, "faltas do mês");
  eq(rel.atual.vendas, 1, "vendas fechadas do mês");
  eq(rel.atual.receita, 1000, "receita do mês (só fechadas)");
  eq(rel.atual.conversao, 50, "conversão do mês");
  eq(rel.anterior.receita, 500, "receita do mês anterior");
  eq(rel.variacoes.receita, 100, "variação de receita +100%");
  eq(rel.variacoes.leads, 100, "variação de leads +100%");
  const relVazio = P.relatorioMensal(P.normDados({}), "2026-12");
  eq(relVazio.atual.conversao, 0, "mês vazio sem divisão por zero");
  const texto = P.textoResumoRelatorio(rel, d.perfil);
  ok(texto.length <= 600, "resumo falado dentro do limite da voz");
  ok(texto.includes("dezembro de 2026") && texto.includes("reais"), "resumo falado com mês e receita em palavras");
  ok(!texto.includes(CIFRAO), "resumo falado sem símbolo de moeda");
  ok(/subiu 100 por cento/.test(texto), "resumo falado lê a variação");
}

// ---------- resumo semanal de governança ----------
{
  const jan = P.janelaSemana(HOJE);
  eq(jan.fim, HOJE, "semana termina hoje");
  eq(jan.inicio, "2026-11-30", "semana cobre 7 dias");
  eq(jan.fimAnterior, "2026-11-29", "semana anterior encosta na atual");
  const d = P.normDados({
    perfil: perfilBase(),
    leads: [
      { id: 1, nome: "Novo", data: HOJE, msg: "oi", historico: [{ data: HOJE, texto: "Próxima ação feita: Dar as boas-vindas" }] },
      { id: 2, nome: "Parado", data: "2026-11-25", msg: "vi o anuncio de voces" },
      { id: 3, nome: "Antigo", data: "2026-11-20", msg: "vi o anuncio de voces" },
    ],
    agenda: [
      { id: 1, data: HOJE, status: "Concluído" }, { id: 2, data: "2026-12-04", status: "Faltou" },
      { id: 3, data: "2026-12-03", status: "Faltou" }, { id: 4, data: "2026-12-02", status: "Agendado" },
    ],
    vendas: [
      { id: 1, data: HOJE, valor: 1000, status: "Fechada" },
      { id: 2, data: "2026-11-25", valor: 2000, status: "Fechada" },
    ],
  });
  const sem = P.resumoSemanal(d, HOJE);
  eq(sem.atual.leads, 1, "semana: leads novos");
  eq(sem.atual.concluidos, 1, "semana: atendimentos concluídos");
  eq(sem.atual.faltas, 2, "semana: faltas");
  eq(sem.atual.vendas, 1, "semana: vendas");
  eq(sem.atual.receita, 1000, "semana: receita");
  eq(sem.atual.acoesFeitas, 1, "semana: próximas ações feitas pelo histórico");
  eq(sem.anterior.receita, 2000, "semana anterior: receita");
  ok(sem.executivo.includes("reais") && !sem.executivo.includes(CIFRAO), "executivo sem símbolo de moeda");
  ok(sem.bloqueios.some(b => /parado/.test(b)), "bloqueio: lead parado");
  ok(sem.bloqueios.some(b => /falta/.test(b)), "bloqueio: faltas da semana");
  ok(sem.proximasAcoes.length >= 1 && sem.proximasAcoes[0].vencida, "próximas ações com vencida primeiro");
  ok(sem.meta.definida && sem.meta.pctMeta === 10, "meta: 10% alcançada");
  eq(sem.meta.pctMes, 19, "meta: 19% do mês decorrido");
  ok(sem.meta.ritmo === "abaixo do ritmo do mês", "meta: ritmo abaixo");
  ok(sem.riscos.some(r => /Faltas altas/.test(r)), "risco: faltas altas");
  ok(sem.riscos.some(r => /abaixo da anterior/.test(r)), "risco: receita abaixo da anterior");
  ok(sem.riscos.some(r => /Meta do mês abaixo do ritmo/.test(r)), "risco: meta abaixo do ritmo");
  eq(sem.faltam.length, 0, "com dados completos, nada falta");
  const textoSem = P.textoResumoSemanal(sem, d.perfil);
  ok(textoSem.length <= 600 && textoSem.includes("Resumo da semana"), "texto semanal dentro do limite");
  ok(!textoSem.includes(CIFRAO), "texto semanal sem símbolo de moeda");

  const semVazio = P.resumoSemanal(P.normDados({}), HOJE);
  eq(semVazio.faltam.length, 4, "conta vazia sinaliza os 4 dados faltantes");
  ok(semVazio.faltam.some(f => /Meta do mês não definida/.test(f)), "faltante: meta");
  ok(semVazio.faltam.some(f => /Nenhum lead/.test(f)), "faltante: leads");
  ok(semVazio.faltam.some(f => /Nenhuma venda/.test(f)), "faltante: vendas");
  eq(semVazio.riscos.length, 0, "sem dados, nenhum risco inventado");
  eq(semVazio.bloqueios.length, 0, "sem dados, nenhum bloqueio inventado");
  eq(semVazio.meta.definida, false, "sem meta, comparação desligada");
  ok(!/falta integração|configurad|dono do sistema/i.test(JSON.stringify(semVazio)), "resumo vazio sem linguagem de falta");
}

// ---------- biblioteca de contexto ----------
{
  eq(P.BLOCOS_CONTEXTO.length, 9, "nove blocos de contexto (parte 2 soma POPs, produção e briefing)");
  const bids = P.BLOCOS_CONTEXTO.map(b => b.id);
  for (const id of ["voz", "publico", "metas", "exemplos", "design", "numeros", "pops", "producao", "briefing"]) ok(bids.includes(id), "bloco presente: " + id);
  const perfilCompleto = { ...perfilBase(), negocio: { ...perfilBase().negocio, pops: [{ titulo: "POP de atendimento", texto: "Responder em até 1 hora." }], capacidade: { frequenciaSemana: 3, minutosDia: 30, equipe: 1, materiais: "celular" }, briefing: { publico: "Mulheres 30-50", promessa: "Pele descansada", provas: "Bastidor real", objecoes: "Preço", cta: "Chama no direct" } } };
  const blocos = P.blocosContexto(perfilCompleto);
  ok(blocos.every(b => b.preenchido), "perfil completo preenche todos os blocos");
  ok(blocos.every(b => b.fonte && b.fonte.length > 3), "todo bloco tem fonte");
  ok(blocos.find(b => b.id === "voz").resumo.includes("Harmonização natural"), "bloco voz resume posicionamento");
  ok(blocos.find(b => b.id === "numeros").resumo.includes("Avaliação"), "bloco números resume serviços");
  const blocosVazios = P.blocosContexto({});
  ok(blocosVazios.every(b => !b.preenchido && b.revisao === ""), "perfil vazio: blocos aguardando, sem revisão");
  eq(blocosVazios.find(b => b.id === "metas").fonte, "Meta definida no seu perfil", "fonte padrão do bloco metas");

  const antes = P.normDados({ perfil: perfilBase() }).perfil;
  const depois = P.normDados({ perfil: { ...perfilBase(), negocio: { ...perfilBase().negocio, tomVoz: "provocativo e direto" } } }).perfil;
  const rev = P.revisarBlocos(antes, depois, HOJE);
  eq(rev.voz.revisao, HOJE, "bloco alterado ganha revisão de hoje");
  eq(rev.publico.revisao, "", "bloco intacto mantém a revisão");
  const salvo = { ...depois, negocio: { ...depois.negocio, blocos: rev } };
  const rev2 = P.revisarBlocos(salvo, salvo, "2026-12-07");
  eq(rev2.voz.revisao, HOJE, "salvar sem mudar não mexe na revisão");
  const depoisFonte = { ...depois, negocio: { ...depois.negocio, blocos: { ...rev, design: { fonte: "Manual da marca", revisao: "" } } } };
  eq(P.revisarBlocos({ ...depois, negocio: { ...depois.negocio, blocos: rev } }, depoisFonte, "2026-12-08").design.revisao, "2026-12-08", "trocar a fonte também revisa o bloco");

  const dBlocos = P.normDados({ perfil: { negocio: { exemplos: "x".repeat(3000), design: "dourado", blocos: { voz: { fonte: "Site da empresa", revisao: HOJE }, lixo: 1 } } } });
  eq(dBlocos.perfil.negocio.exemplos.length, 2000, "exemplos limitados");
  eq(dBlocos.perfil.negocio.blocos.voz.fonte, "Site da empresa", "fonte preservada");
  eq(dBlocos.perfil.negocio.blocos.voz.revisao, HOJE, "revisão preservada");
  eq(dBlocos.perfil.negocio.blocos.metas.fonte, "Meta definida no seu perfil", "fonte padrão aplicada");
  ok(!("lixo" in dBlocos.perfil.negocio.blocos), "bloco desconhecido descartado");
  const dAntiga = P.normDados({});
  ok(dAntiga.perfil.negocio.blocos && dAntiga.perfil.negocio.blocos.voz, "conta antiga ganha os blocos");
}

// ---------- mensagens: benefício primeiro ----------
{
  ok(!/dono do sistema/i.test(html), "front sem 'dono do sistema'");
  ok(!/não foi configurad/i.test(html) && !/nao foi configurad/i.test(html), "front sem 'não foi configurada'");
  ok(!/falta integração/i.test(html), "front sem 'falta integração'");
  ok(html.includes("está a caminho"), "front usa a voz 'está a caminho'");
  ok(html.includes("Cole o texto da reunião") && html.includes("Organizar tarefas do texto"), "transcrição tem modo manual (colar texto)");
  ok(html.includes("Adaptar títulos ao meu nicho"), "vídeos virais tem modo manual");
  ok(html.includes("Não consegui confirmar a sua conta na nuvem agora"), "mensagem de sessão reescrita");
  ok(html.includes("cole a avaliação aqui embaixo e o sistema escreve 3 opções de resposta"), "avaliações com caminho manual claro");
  const handlers = readdirSync("lib/server/handlers").filter(f => f.endsWith(".ts"));
  for (const f of handlers) {
    const t = readFileSync("lib/server/handlers/" + f, "utf8");
    ok(!/dono do sistema/i.test(t), f + " sem 'dono do sistema'");
    ok(!/não foi configurad/i.test(t), f + " sem 'não foi configurada'");
    ok(!/precisa criar a chave/i.test(t), f + " sem 'precisa criar a chave'");
  }
  for (const f of ["lib/server/llm.ts", "lib/server/store.ts", "lib/server/wa.ts"]) {
    const t = readFileSync(f, "utf8");
    ok(!/dono do sistema/i.test(t) && !/não foi configurad/i.test(t), f + " limpo");
  }
  ok(readFileSync("lib/server/llm.ts", "utf8").includes("a escrita com IA está a caminho"), "llm com mensagem nova");
  ok(readFileSync("lib/server/handlers/ad-library.ts", "utf8").includes("a busca ao vivo está a caminho"), "biblioteca com mensagem nova");
  ok(readFileSync("lib/server/handlers/voz.ts", "utf8").includes("a narração com IA está a caminho"), "voz com mensagem nova");
  ok(readFileSync("lib/server/handlers/transcribe.ts", "utf8").includes("cole o texto da reunião"), "transcrição do servidor aponta o modo manual");
}

// ---------- renderização dos componentes novos ----------
const inicio = html.indexOf("function ChecklistGuiado");
const fim = html.indexOf("function AvisoConquistas");
ok(inicio > 0 && fim > inicio, "componentes novos presentes");
const bloco = html.slice(inicio, fim);
{
  ok(bloco.includes('id="sec-checklist"'), "seção do checklist com âncora");
  ok(bloco.includes('id="sec-saude"'), "seção do índice de saúde com âncora");
  ok(bloco.includes('id="sec-relatorio"'), "seção do relatório com âncora");
  ok(bloco.includes("Checklist de configuração"), "título do checklist");
  ok(bloco.includes("Perfil permanente do negócio"), "perfil permanente no checklist");
  ok(bloco.includes("Primeira vitória alcançada"), "momento da primeira vitória");
  ok(bloco.includes("Comece por uma só"), "abertura 'comece por uma só'");
  ok(bloco.includes("Qual tarefa mais toma o seu tempo hoje?"), "pergunta da tarefa que mais toma tempo");
  ok(bloco.includes("Teste de uma semana"), "selo do teste de uma semana");
  ok(bloco.includes("Comece por aqui"), "selo no passo priorizado");
  ok(bloco.includes("Trocar a resposta"), "trocar a resposta do foco");
  ok(bloco.includes("passosPriorizados"), "passos reordenados pelo foco");
  ok(bloco.includes("Configuração em andamento"), "alerta de configuração incompleta");
  ok(bloco.includes("Índice de saúde do negócio"), "título do índice de saúde");
  ok(bloco.includes("Relatório de governança"), "título do relatório de governança");
  ok(bloco.includes("Resumo da semana"), "visão semanal presente");
  ok(bloco.includes("Concluído na semana"), "seção concluído na semana");
  ok(bloco.includes("Bloqueios"), "seção de bloqueios");
  ok(bloco.includes("Comparação com as metas"), "seção de comparação com as metas");
  ok(bloco.includes("Riscos"), "seção de riscos");
  ok(bloco.includes("Para o resumo ficar completo"), "dados faltantes sinalizados");
  ok(bloco.includes("biblioteca de contexto"), "biblioteca de contexto no perfil");
  ok(bloco.includes("Última revisão"), "última revisão por bloco");
  ok(bloco.includes("Fonte de cada bloco"), "fonte editável por bloco");
  ok(bloco.includes("Exemplos aprovados"), "campo de exemplos aprovados");
  ok(bloco.includes("Baixar relatório (PDF)"), "botão de PDF");
  ok(bloco.includes("Ouvir o resumo"), "botão de resumo falado");
  ok(bloco.includes("falarUnificado"), "resumo falado usa o motor de voz único");
  ok(bloco.includes("Salvar como PDF"), "instrução de salvar o PDF");
  ok(bloco.includes("Serviços e preços (os seus preços"), "preços são os do cliente, digitados por ele");
  ok(!bloco.includes(CIFRAO), "componentes novos sem símbolo de moeda");
  ok(!bloco.includes(proibida), "componentes novos sem a marca proibida");
  ok(!/dono do sistema|não foi configurad|falta integração/i.test(bloco), "componentes novos sem linguagem de falta");
}
{
  const crm = html.slice(html.indexOf("function BlocoProximaAcao"), html.indexOf("function nomeOrigem"));
  ok(crm.includes("Próxima ação"), "cartão do lead mostra a próxima ação");
  ok(crm.includes("Editar próxima ação"), "próxima ação editável");
  ok(crm.includes("Vencida"), "prazo vencido destacado");
  ok(crm.includes("Intenção automática"), "intenção editável");
  ok(crm.includes("Alertas do funil"), "alertas no topo do CRM");
  ok(crm.includes("lead(s) quente(s) sem resposta"), "alerta de quente sem resposta");
  const blocoAcao = html.slice(html.indexOf("function BlocoProximaAcao"), html.indexOf("function Leads("));
  ok(!blocoAcao.includes(CIFRAO), "bloco da próxima ação sem símbolo de moeda");
  ok(html.includes("<BlocoProximaAcao"), "bloco da próxima ação renderizado no cartão");
  ok(html.includes("Próximas ações vencidas"), "fila do dia inclui próximas ações vencidas");
  ok(html.includes("Leads quentes sem resposta hoje"), "fila do dia inclui quentes sem resposta");
}

// ---------- versão, menu, novidades, rotas ----------
{
  ok(html.includes('content="2026.12.08.7800"'), "versão 2026.12.06.4100");
  ok(!html.includes('content="2026.12.06.1000"'), "versão antiga fora");
  const novi = html.slice(html.indexOf("const NOVIDADES"), html.indexOf("const DICAS"));
  ok(/id:\s*31/.test(novi), "Novidades id 31");
  const entrada31 = novi.slice(novi.indexOf("id: 31"), novi.indexOf("id: 30"));
  ok(entrada31.includes("Checklist de configuração") && entrada31.includes("Índice de saúde") && entrada31.includes("Relatório mensal"), "Novidades 31 descreve o bloco de governança");
  ok(!entrada31.includes(CIFRAO) && !entrada31.includes(proibida), "Novidades 31 sem preço nem marca proibida");
  ok(html.includes('"Checklist de configuração", "motor", "sec-checklist"'), "menu tem o checklist");
  ok(html.includes('"Índice de saúde do negócio", "motor", "sec-saude"'), "menu tem o índice de saúde");
  ok(html.includes('"Relatório mensal em PDF", "motor", "sec-relatorio"'), "menu tem o relatório mensal");
  ok(html.includes('"Próximas ações e alertas", "leads"'), "menu tem as próximas ações");
  ok(html.includes("<ChecklistGuiado"), "checklist renderizado no painel");
  ok(html.includes("<IndiceSaude"), "índice de saúde renderizado");
  ok(html.includes("<RelatorioMensal"), "relatório renderizado");
  ok(!html.includes("<ProgressoInicial"), "progresso antigo substituído");

  const apiFiles = readdirSync("api").filter(f => f.endsWith(".ts")).sort();
  eq(JSON.stringify(apiFiles), JSON.stringify(["[...rota].ts", "instagram.ts", "voz-fala.ts"]), "api/ continua com 2 arquivos");
  const router = readFileSync("api/[...rota].ts", "utf8");
  const blocoRotas = router.slice(router.indexOf("export const ROTAS"), router.indexOf("};", router.indexOf("export const ROTAS")));
  const rotas = blocoRotas.match(/^\s+"?[a-z-]+"?:\s*\w+Handler,/gm) || [];
  eq(rotas.length, 40, "roteador com 40 rotas (parte 4 soma push, leads, meta-leads, icone, hub de agendas, leads Meta e analítica; Site Pro soma sitepro; Estúdio soma voz-estudio e midia-projetos)");
  eq(rotas.length, 40, "rotas: 40 rotas de um só segmento (parte 4 soma push, leads, meta-leads, icone, hub de agendas, leads Meta e analítica; Site Pro soma sitepro; integrações soma integracoes, skills e editores-pro)");
  ok(existsSync("lib/server/handlers/voz.ts"), "voz do PR 13 reaproveitada, sem endpoint novo");
}

// ---------- regras absolutas no arquivo inteiro ----------
{
  ok(!html.includes(proibida), "zero marca proibida no front");
  const blocoPuro = html.slice(html.indexOf("// ===== PR 14"), html.indexOf("const MOTIVOS_PERDA"));
  ok(!blocoPuro.includes(CIFRAO), "funções puras novas sem símbolo de moeda");
  ok(!blocoPuro.includes(proibida), "funções puras novas sem marca proibida");
  ok(!/dono do sistema|não foi configurad|falta integração/i.test(blocoPuro), "funções puras novas sem linguagem de falta");
}

console.log("\nPR14 (parte 1): " + passou + " passaram, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
