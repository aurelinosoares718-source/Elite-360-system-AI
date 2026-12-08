// PR 30: chat primeiro, time com nome e prova de trabalho, conteúdo com
// evidência, aprovações claras, voz única e navegação limpa.
import { execFileSync } from "node:child_process";

function semJSX(codigo) { return "var React = (typeof React !== \"undefined\" && React) || { createElement: () => null, Fragment: \"Fragment\" };\n" + execFileSync("npx", ["esbuild", "--loader=jsx", "--jsx=transform", "--log-level=error"], { input: codigo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); }
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8") + "\n" + readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8"); // 5500: fonte do app fora do index
let pass = 0, fail = 0;
function ok(cond, nome) { if (cond) { pass++; console.log("  ok  " + nome); } else { fail++; console.log("FALHOU  " + nome); } }
function extrai(inicio, fim) { const a = html.indexOf(inicio); const b = html.indexOf(fim, a); if (a < 0 || b < 0) throw new Error("extrai falhou: " + inicio); return html.slice(a, b); }
function extraiLinha(inicio) { const i = html.indexOf(inicio); if (i < 0) throw new Error("linha não encontrada: " + inicio); return html.slice(i, html.indexOf("\n", i)); }
function extraiFuncao(nome) {
  const i = html.indexOf("function " + nome + "(");
  if (i < 0) throw new Error("função não encontrada: " + nome);
  let prof = 0, j = i;
  for (; j < html.length; j++) { if (html[j] === "{") prof++; else if (html[j] === "}") { prof--; if (prof === 0) { j++; break; } } }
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
  extrai("const FERRAMENTAS_AGENTE =", "const MOTIVOS_PERDA"),
  extrai("// ===== PR 21:", "const NOVIDADES = ["),
  // Motor de nicho (6500): o codigo puro usa cliente ideal e padroes virais.
  extraiFuncao("vocabNicho"),
  extrai("const PACOTES_COMANDO_TIPO =", "const CI_CAMPOS ="),
  extrai("const CI_CAMPOS =", "const CLIENTE_IDEAL_TIPO ="),
  extrai("const CLIENTE_IDEAL_TIPO =", "const PADROES_VIRAIS ="),
  extrai("const PADROES_VIRAIS =", "function classificarPadraoViral"),
  extraiFuncao("clienteIdealDaConta"),
  extraiFuncao("clienteIdealNicho"),
  extraiFuncao("pacoteComandoNicho"),
  extraiFuncao("classificarPadraoViral"),
  extraiFuncao("padraoViralPorId"),
  extraiFuncao("padroesViraisDaConta"),
  extraiFuncao("ganchoDoPadrao"),
  extraiFuncao("chamadaDoObjetivo"),
  extraiFuncao("legendaDoNicho"),
  extraiFuncao("semAcento"),
  extraiFuncao("radarPautas"),
  extraiFuncao("calendarioSemana"),
  extraiFuncao("vocabNicho"),
].join("\n");
const fabrica = new Function("const TIPOS = []; const tipoDeNicho = () => '';\n" + semJSX(deps) + "\nreturn { AGENTES, pessoaDoAgente, DIRETOR_TIME, NAV_GRUPOS_FRONT, grupoDaAba, abasDoGrupo, proximaVarreduraAgente, varredurasDevidas, feedTrabalhoTime, classificarAprovacao, agruparAprovacoes, autoAprovarInternas, normalizarEvidencias, portaoConteudo, gerarPautasComEvidencia, calendarioComEvidencia, planoFala, escolherVozNatural, classificarAnexo, resumoExtrativo, intencaoChat, sugestoesChat, normChatElite, normDados, rodarCadeiaAgentes, radarPautas, normAgentes };");
const F = fabrica();
const hoje = "2026-12-07";
const perfil = { empresa: "Clínica Luz", nicho: "Estética / Beleza", nichoTipo: "saude", nome: "Ana", negocio: { oferta: "Avaliação completa com plano de tratamento", servicosPreco: [{ nome: "Avaliação", preco: 0 }] } };
const d0 = F.normDados({ perfil });

// ---- agentes nomeados ----
ok(F.AGENTES.length === 16, "16 agentes no elenco");
ok(F.AGENTES.every(a => a.pessoa && a.inicial && a.personalidade), "todo agente tem nome, inicial e personalidade");
const pessoas = F.AGENTES.map(a => a.pessoa);
ok(new Set(pessoas).size === 16, "nomes únicos");
ok(F.pessoaDoAgente("conteudo").pessoa === "Marina" && F.pessoaDoAgente("juridico").pessoa === "Helena", "Marina no conteúdo, Helena no jurídico");
ok(F.DIRETOR_TIME.pessoa === "Rafael", "Diretor Rafael");

// ---- navegação ----
ok(F.NAV_GRUPOS_FRONT.map(g => g.nome).join(",") === "Hoje,Conteúdo,Vendas,Clientes,Time,Conexões", "6 áreas na ordem");
ok(F.grupoDaAba("leads") === "vendas" && F.grupoDaAba("agentes") === "time" && F.grupoDaAba("conexoes") === "conexoes" && F.grupoDaAba("hoje") === "hoje", "abas mapeadas aos grupos");
ok(F.abasDoGrupo("vendas", "produto").some(a => a[0] === "estoque") && F.abasDoGrupo("vendas", "saude").some(a => a[0] === "recorrencia"), "vendas adapta estoque/recorrência ao nicho");
const todasAbas = F.NAV_GRUPOS_FRONT.flatMap(g => g.abas.map(a => a[0]));
ok(["crescer", "calc", "leads", "agentes", "agenda", "criativos", "notas", "pf", "conteudo", "integ", "conexoes", "mercado", "conquistas", "reputacao", "equipe", "feedback", "guia", "hoje"].every(t => todasAbas.includes(t)), "abas vigentes presentes na navegação (5800 podou motor e pedir)");

// ---- prova de trabalho ----
const r1 = F.rodarCadeiaAgentes(d0, hoje);
const feed = F.feedTrabalhoTime(r1.dados, hoje);
ok(feed.length > 0, "feed nasce da varredura real");
ok(feed.every(f => f.pessoa && f.verificou && f.achou && f.propos && f.proxima), "cada entrada diz quem verificou, achou e propôs");
ok(F.proximaVarreduraAgente("respostas", r1.dados, hoje).data === "2026-12-08", "Lia varre todo dia");
ok(F.varredurasDevidas(d0, hoje).length === 16, "sem histórico, todas as varreduras estão devidas");

// ---- aprovações claras ----
const pend = F.normAgentes(r1.dados.agentes).aprovacoes.filter(p => p.estado === "pendente");
ok(pend.length > 0, "varredura gera decisões para o dono");
const cResposta = F.classificarAprovacao({ tipo: "resposta", titulo: "Responder avaliação", texto: "Obrigado pela avaliação!", agente: "suporte" }, perfil);
ok(cResposta.consequencial === true && /sair do sistema/.test(cResposta.oQueAcontece) && cResposta.previa.includes("Obrigado"), "cartão consequencial explica e mostra a prévia exata");
const cInterno = F.classificarAprovacao({ tipo: "lembrete", titulo: "Completar perfil", texto: "Faltam pilares", agente: "operacoes" }, perfil);
ok(cInterno.consequencial === false, "trabalho interno não é consequencial");
const grupos = F.agruparAprovacoes([{ id: "1", agente: "conteudo", tipo: "post" }, { id: "2", agente: "conteudo", tipo: "post" }, { id: "3", agente: "funil", tipo: "resposta" }]);
ok(grupos.length === 2 && grupos[0].itens.length === 2, "aprovações do mesmo agente e tipo agrupadas");
const auto = F.autoAprovarInternas(r1.dados, hoje);
const pendDepois = F.normAgentes(auto.dados.agentes).aprovacoes.filter(p => p.estado === "pendente");
ok(pendDepois.every(p => F.classificarAprovacao(p, perfil).consequencial || !(F.normAgentes(auto.dados.agentes).tarefas.find(t => t.id === p.tarefaId) || {}).veredito || (F.normAgentes(auto.dados.agentes).tarefas.find(t => t.id === p.tarefaId).veredito.status !== "PASS")), "internas conferidas andam sozinhas; sobra só o que precisa de decisão");

// ---- conteúdo com evidência ----
const evBrutas = [
  { titulo: "Rotina de skincare que ninguém te conta", canal: "Beleza Real", views: 2400000, nota: 12.4, url: "https://exemplo.test/v1" },
  { titulo: "3 erros que envelhecem a pele", canal: "Pele Viva", views: 900000, nota: 6.1, url: "https://exemplo.test/v2" },
];
const evs = F.normalizarEvidencias(evBrutas, "youtube");
ok(evs[0].prova.includes("12,4x a média do canal"), "prova cita o múltiplo do canal");
const evAds = F.normalizarEvidencias([{ titulo: "Avaliação gratuita", dias: 60, copias: 12 }], "anuncio");
ok(evAds[0].prova.includes("60 dias") && evAds[0].prova.includes("12 cópias"), "prova de anúncio cita dias e cópias");
const pautas = F.gerarPautasComEvidencia(perfil, evBrutas, hoje);
ok(pautas[0].evidencia && pautas[0].portao.ok && /Evidência da pesquisa/.test(pautas[0].porque), "pauta nasce com evidência citada");
const generica = F.portaoConteudo({ tema: "Dica rápida do seu mercado", gancho: "Você sabia?", objetivo: "atrair", cta: "Comenta aqui" }, { negocio: {} });
ok(generica.ok === false, "portão rejeita pauta genérica sem evidência e sem oferta");
const comOferta = F.portaoConteudo({ tema: "Convite para avaliação", gancho: "Quer saber como funciona a avaliação?", objetivo: "converter", cta: "Me chama no direct" }, perfil);
ok(comOferta.ok === true, "portão aceita ângulo de oferta claro");
const cal = F.calendarioComEvidencia(perfil, hoje, evBrutas);
ok(cal.comEvidencia >= 2 && cal.texto.includes("Evidência:"), "calendário preenche da pesquisa com evidência citada");
const pautasRadar = F.radarPautas(perfil, hoje, [], evs);
ok(pautasRadar[0].evidencia && pautasRadar[0].portao.ok, "radar aceita evidências e marca o portão");

// ---- voz única ----
const plano = F.planoFala("Olá! Tudo bem? Hoje o time conferiu a sua conta inteira e achou três pontos importantes para melhorar. A Lia respondeu as avaliações pendentes, o Caio organizou os leads quentes e a Marina preparou pautas com evidência do seu nicho. Quer que eu mostre cada item com calma?", "natural");
ok(plano.trechos.length >= 2 && plano.ritmo > 0 && plano.pausaMs >= 0, "plano de fala quebra em trechos com ritmo humano");
const vozEscolhida = F.escolherVozNatural([{ name: "Microsoft Maria - Portuguese (Brazil)", lang: "pt-BR", localService: true }, { name: "Google português do Brasil", lang: "pt-BR", localService: false }, { name: "English Voice", lang: "en-US", localService: true }]);
ok(vozEscolhida && vozEscolhida.lang === "pt-BR", "motor escolhe voz pt-BR");
const e0 = html.indexOf("// ===== PR 30: motor de voz único =====");
const e1 = html.indexOf("// ===== PR 27: Estúdio de Voz e Vídeo (componentes)");
const foraMotor = [...html.matchAll(/speechSynthesis/g)].filter(m => !(m.index >= e0 && m.index < e1));
ok(foraMotor.length === 0, "nenhuma superfície chama a voz do navegador fora do motor");
ok(html.includes("falarUnificado") && html.includes("pararFalaUnificada") && html.includes("pausarFalaUnificada"), "motor com falar, pausar e parar");
ok(!html.includes("u.rate = 1; u.pitch = 1"), "guia robótico removido");

// ---- chat e anexos ----
ok(F.classificarAnexo({ tipo: "image/png", nome: "foto.png" }).classe === "foto", "anexo foto classificado");
ok(F.classificarAnexo({ tipo: "video/mp4", nome: "v.mp4" }).ofertas.some(o => /Transcrever/.test(o)), "vídeo oferece transcrição");
ok(F.classificarAnexo({ tipo: "application/pdf", nome: "doc.pdf" }).ofertas.some(o => /Resumir/.test(o)), "documento oferece resumo");
const res = F.resumoExtrativo("A clínica atende toda a região metropolitana com equipe completa. O atendimento humanizado é o maior diferencial da clínica para os pacientes. A agenda abre de segunda a sábado com horários flexíveis. Pacientes relatam que o atendimento humanizado muda a experiência. O plano de tratamento é explicado antes de qualquer procedimento.", 2);
ok(res.resumo.length > 40 && res.totalFrases >= 4, "resumo extrativo funciona");
ok(F.intencaoChat("o que está bombando no meu nicho?") === "pesquisar-conteudo", "intenção de pesquisa de conteúdo");
ok(F.intencaoChat("cria uma arte para divulgar") === "criar-foto", "intenção de criar arte");
ok(F.intencaoChat("olha esse site https://exemplo.test") === "link", "intenção de link");
ok(F.sugestoesChat(perfil, d0).length >= 3, "sugestões de conversa prontas");
const chatNorm = F.normChatElite({ mensagens: [{ de: "eu", texto: "oi" }, { de: "sistema", texto: "olá", cartao: { titulo: "Abrir", tab: "agentes" } }] });
ok(chatNorm.mensagens.length === 2 && chatNorm.mensagens[1].cartao.tab === "agentes", "histórico da conversa normalizado com cartão");

// ---- botões mortos e destinos ----
const botoes = [...html.matchAll(/<button[^>]*>/g)].map(m => m[0]);
ok(botoes.every(b => /onClick=|type="submit"|\{\.\.\.props/.test(b)), "todo botão visível tem ação (" + botoes.length + " botões)");
ok(!html.includes('href="#"'), "nenhum link morto");
const ids = new Set([...html.matchAll(/id="(sec-[a-z0-9-]+)"/g)].map(m => m[1]));
const alvos = new Set([...html.matchAll(/sec: "(sec-[a-z0-9-]+)"/g)].map(m => m[1]));
ok([...alvos].every(t => ids.has(t)), "todo destino de seção existe (" + alvos.size + " destinos)");
ok(html.includes('useState("hoje")'), "sistema abre na conversa");
ok(html.includes("data-grupo="), "navegação por áreas presente");
ok(html.includes("ChatElite") && html.includes("SalaDoTime") && html.includes("AprovacoesClaras"), "conversa, sala do time e aprovações claras no sistema");
ok(html.includes("Precisa da sua decisão"), "cartões dizem que precisam da sua decisão");
ok(html.includes(">Fazer</button>") && html.includes("Ajustar"), "botões Fazer e Ajustar presentes");
ok(html.includes("Pesquisar o que está provando no nicho"), "conteúdo começa pela pesquisa");
ok(html.includes('accept="image/*,video/*') && html.includes("tirar foto ou gravar vídeo"), "câmera disponível na conversa pelo Anexar");
const tourBloco = extrai("const TOUR = [", "];");
ok((tourBloco.match(/\{ t:/g) || []).length === 11, "tour de primeira vez com 11 passos curtos");
ok(html.includes('content="2026.12.08.8400"'), "versão 2026.12.06.4100");
ok(html.includes("id: 47"), "novidade 47 registrada");
ok(!/speechSynthesis/.test(html.slice(html.indexOf("function Guia("), html.indexOf("function Guia(") + 3000)), "Guia fala pelo motor único");

console.log("\nPR30: " + pass + " passaram, " + fail + " falharam");
process.exit(fail ? 1 : 0);
