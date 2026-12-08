// Suíte PR 18 (linguagem por nicho, 2026-12-06): cada nicho escolhido no
// onboarding fala a sua língua em todo o sistema. Prova que dois nichos
// diferentes produzem textos diferentes e corretos, sem vazamento de um
// nicho para o outro. Mesmo padrão das suítes anteriores.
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
function extrai(inicio, fim) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error("marcador não encontrado: " + inicio);
  const j = html.indexOf(fim, i);
  if (j < 0) throw new Error("marcador final não encontrado: " + fim);
  return html.slice(i, j);
}
function extraiLinha(inicio) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error("linha não encontrada: " + inicio);
  return html.slice(i, html.indexOf("\n", i));
}

const deps = [
  extraiLinha("const hojeISO ="),
  extraiLinha("const diasDesde ="),
  extraiLinha("const primeiroNome ="),
  extraiLinha("const INTENCOES_LEAD ="),
  extraiFuncao("classificarIntencao"),
  extraiFuncao("intencaoLead"),
  extrai("const tipoDeNicho", "const RotCtx"),
  extrai("const TEMAS_GENERICO", "const GANCHOS = ["),
  extraiFuncao("leituraCliente"),
  extraiLinha("const hashtagsNicho ="),
  extrai("const DOR_NICHO = {", "function modelarOferta"),
  extraiFuncao("modelarOferta"),
  extraiFuncao("rascunhoRespostaLead"),
  extraiFuncao("rascunhoAvaliacao"),
  extraiFuncao("gerarOpcoesRespostaAvaliacao"),
  extrai("const PADROES_GANCHO = [", "function notaGancho"),
  extraiFuncao("notaGancho"),
  extraiFuncao("ganchosCopy"),
  extraiFuncao("numPos"),
  extraiFuncao("montarOferta"),
  extraiFuncao("testeCompradorSimulado"),
  extraiFuncao("perfilNegocioCompleto"),
  extrai("const ROTAS_PEDIDO = [", "function recomendacoesConfiguracao"),
  extrai("const NICHOS = {", "const SIT = ["),
  extraiFuncao("nichoMotorDoPerfil"),
  extrai("const PADROES_VIRAIS = [", "function classificarPadraoViral"),
  extraiFuncao("classificarPadraoViral"),
  extraiFuncao("padraoViralPorId"),
  extraiLinha("const sementeDia ="),
  extraiLinha("const normConteudoEvidencias ="),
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
].join("\n");

const P = new Function(semJSX(deps) + "\nreturn { vocabNicho, instrucaoNicho, temasDe, hashtagsNicho, rascunhoRespostaLead, rascunhoAvaliacao, gerarOpcoesRespostaAvaliacao, ganchosCopy, modelarOferta, montarOferta, testeCompradorSimulado, rotearPedido, nichoMotorDoPerfil, NICHOS, TEMAS };")();

const imob = { empresa: "Imóveis DMS", nicho: "Imobiliária / Construção Civil", nichoTipo: "imob" };
const dentista = { empresa: "Clínica Sorriso", nicho: "Odontologia", nichoTipo: "saude" };
const harmoniza = { empresa: "Clínica Luz", nicho: "Clínica de Harmonização Facial", nichoTipo: "saude" };
const restaurante = { empresa: "Sabor da Casa", nicho: "Restaurante", nichoTipo: "produto" };
const advocacia = { empresa: "Escritório Prado", nicho: "Advocacia", nichoTipo: "servicos" };
const curso = { empresa: "Escola Foco", nicho: "Curso de Idiomas", nichoTipo: "info" };
const salao = { empresa: "Studio Bela", nicho: "Estética / Beleza", nichoTipo: "saude" };

// --- vocabulário resolve tipo e subnicho ---
const vImob = P.vocabNicho(imob);
eq(vImob.tipo, "imob", "imob: tipo");
eq(vImob.cliente, "Comprador", "imob: cliente é comprador");
eq(vImob.agendar, "agendar sua visita", "imob: agendamento é visita");
eq(vImob.ctaSite, "Agendar uma visita", "imob: chamada do site é visita");
eq(vImob.temas, "Imobiliária", "imob: temas de imobiliária");
ok(vImob.hashtags.includes("#imobiliaria"), "imob: hashtag de imobiliária");
ok(vImob.prospeccao.alvos.some(a => /construtora/.test(a)), "imob: prospecção mira construtoras");
eq(vImob.subnicho, "", "rótulo do tipo não vira subnicho de construção");

const vDent = P.vocabNicho(dentista);
eq(vDent.subnicho, "dentista", "odontologia: subnicho dentista");
eq(vDent.cliente, "Paciente", "odontologia: cliente é paciente");
eq(vDent.temas, "Odontologia", "odontologia: temas próprios");
ok(vDent.hashtags.includes("#odontologia"), "odontologia: hashtag própria");
ok(!vDent.hashtags.includes("#harmonizacaofacial"), "odontologia sem hashtag de harmonização");

const vHarm = P.vocabNicho(harmoniza);
eq(vHarm.subnicho, "harmonizacao", "harmonização: subnicho próprio");
eq(vHarm.temas, "Clínica Estética", "harmonização: temas de clínica estética");
ok(vHarm.hashtags.includes("#harmonizacaofacial"), "harmonização: hashtag própria");
ok(!vHarm.hashtags.includes("#odontologia"), "harmonização sem hashtag de odontologia");

const vRest = P.vocabNicho(restaurante);
eq(vRest.agendar, "fazer seu pedido", "restaurante: agendamento é pedido");
eq(vRest.expCtx, "a refeição", "restaurante: experiência é a refeição");
eq(vRest.temas, "Restaurante / Delivery", "restaurante: temas próprios");

const vAdv = P.vocabNicho(advocacia);
eq(vAdv.agendar, "agendar sua consulta de triagem", "advocacia: agendamento é consulta de triagem");
eq(vAdv.temas, "Advocacia", "advocacia: temas próprios");
ok(vAdv.hashtags.includes("#advocacia"), "advocacia: hashtag própria");

const vCurso = P.vocabNicho(curso);
eq(vCurso.agendar, "agendar sua aula experimental", "escola: agendamento é aula experimental");
eq(vCurso.ctaSite, "Garantir minha vaga", "escola: chamada do site é vaga");
eq(vCurso.temas, "Escola / Idiomas", "escola: temas próprios");

const vSalao = P.vocabNicho(salao);
eq(vSalao.subnicho, "salao", "estética/beleza: subnicho salão");
eq(vSalao.temas, "Salão de Beleza & Barbearia", "salão: temas próprios, não de clínica");
eq(vSalao.agendar, "agendar seu horário", "salão: agendamento é horário");
eq(vSalao.ctaSite, "Agendar meu horário", "salão: chamada do site é horário, não avaliação");

// --- instrução de nicho para a IA ---
const instImob = P.instrucaoNicho(imob);
ok(/visita/.test(instImob) && /Nunca use termos de outro nicho/.test(instImob), "instrução imob manda falar em visita");
eq(P.instrucaoNicho({}), "", "sem nicho, sem instrução");

// --- temas e hashtags por nicho ---
ok(P.temasDe(dentista).some(t => /clareamento/i.test(t)), "temas do dentista falam de clareamento");
ok(P.temasDe(imob).some(t => /imóvel/i.test(t)), "temas do imob falam de imóvel");
ok(P.temasDe(dentista) !== P.temasDe(imob), "temas de nichos diferentes são diferentes");
eq(P.hashtagsNicho(imob).length, 5, "imob: 5 hashtags");
ok(!P.hashtagsNicho(imob).some(h => /harmoniza|odontologia/.test(h)), "hashtags do imob sem vazamento de saúde");

// --- mensagens para leads ---
const lead = { nome: "Maria Silva", data: "2026-12-06", intencao: "interessado", serv: "" };
const msgImob = P.rascunhoRespostaLead(lead, imob);
const msgDent = P.rascunhoRespostaLead(lead, dentista);
ok(msgImob.includes("agendar sua visita"), "lead imob: convida para a visita");
ok(!/avaliação/.test(msgImob), "lead imob: sem palavra de clínica");
ok(msgDent.includes("agendar sua avaliação"), "lead dentista: convida para a avaliação");
ok(msgImob !== msgDent, "mensagens de nichos diferentes são diferentes");

// --- respostas de avaliações ---
const av1 = { autor: "João", estrelas: 1, texto: "Demorou demais" };
const respImob = P.gerarOpcoesRespostaAvaliacao(av1, imob);
ok(respImob[0].texto.includes("visita ao imóvel"), "avaliação imob: fala da visita ao imóvel");
ok(!respImob[0].texto.includes("na loja"), "avaliação imob: sem 'na loja'");
const respRest = P.gerarOpcoesRespostaAvaliacao(av1, restaurante);
ok(respRest[0].texto.includes("a refeição"), "avaliação restaurante: fala da refeição");
const respSemPerfil = P.gerarOpcoesRespostaAvaliacao(av1);
eq(respSemPerfil.length, 3, "avaliação sem perfil continua entregando 3 opções");
ok(P.rascunhoAvaliacao({ autor: "Ana", nota: 5 }, imob).includes("visita ao imóvel"), "rascunho de avaliação imob fala da visita");

// --- modelar oferta: chamada por nicho ---
const estAgendar = { angulo: "oferta-direta", oferta: "sem valor no anúncio", cta: "agendar", destino: "pagina" };
eq(P.modelarOferta(estAgendar, imob).cta, "Agende sua visita", "modelar imob: chamada de visita");
eq(P.modelarOferta(estAgendar, dentista).cta, "Agende sua avaliação", "modelar saúde: chamada de avaliação");
eq(P.modelarOferta(estAgendar, curso).cta, "Garanta a sua vaga", "modelar curso: chamada de vaga");
ok(P.modelarOferta(estAgendar, imob).oferta.includes("visita sem compromisso"), "modelar imob: entrada é visita sem compromisso");
ok(!P.modelarOferta(estAgendar, imob).oferta.includes("avaliação de entrada"), "modelar imob: sem entrada de clínica");

// --- ganchos de conteúdo ---
ok(P.ganchosCopy(imob).some(g => /visita/.test(g.texto)), "gancho imob fala da visita");
ok(P.ganchosCopy(dentista).some(g => /dentadura|medo|sorriso|implante/i.test(g.texto)), "gancho dentista fala a lingua do nicho");
eq(P.ganchosCopy(imob).length, 5, "ganchos seguem em 5");

// --- oferta e comprador simulado ---
const ofertaImob = P.montarOferta(imob, { nome: "Plano de Venda", promessa: "vender com processo claro", inclui: ["avaliação do imóvel"], precoTxt: "sob consulta" });
ok(ofertaImob.texto.includes("Para começar: agendar sua visita"), "oferta imob fecha com a visita");
eq(ofertaImob.cta, "Agendar uma visita", "oferta imob traz a chamada do nicho");
const simImob = P.testeCompradorSimulado(ofertaImob, imob);
ok(simImob.objecoes.some(o => /comprou o imóvel/.test(o.objecao)), "comprador simulado imob pergunta quem comprou o imóvel");

// --- roteador entende a palavra do nicho ---
const rotaVisita = P.rotearPedido("quero marcar uma visita amanhã", { perfil: imob });
ok(rotaVisita.encaixa && rotaVisita.tab === "agenda", "roteador imob: visita cai na agenda");
const rotaAval = P.rotearPedido("quero marcar uma avaliação", { perfil: dentista });
ok(rotaAval.encaixa && rotaAval.tab === "agenda", "roteador saúde: avaliação cai na agenda");
const rotaSite = P.rotearPedido("quero um site novo para a empresa", { perfil: imob });
ok(rotaSite.encaixa && rotaSite.tab === "crescer", "roteador: site continua no construtor de site");

// --- gerador de mensagens abre no nicho do perfil ---
eq(P.nichoMotorDoPerfil(imob), "imob", "motor: imobiliária abre em imobiliária");
eq(P.nichoMotorDoPerfil(restaurante), "comercio", "motor: restaurante abre em comércio");
eq(P.nichoMotorDoPerfil(salao), "salao", "motor: salão abre em salão");
eq(P.nichoMotorDoPerfil(curso), "info", "motor: curso abre em infoprodutos");
ok(P.NICHOS.imob && P.NICHOS.info, "motor: nichos imob e info existem");

// --- superfícies ligadas no HTML ---
ok(html.includes('content="2026.12.08.8000"'), "versão 2026.12.06.4100");
ok(html.includes("{ id: 35,"), "novidade 35 registrada");
ok(html.includes('"Confirmar " + v.agendamento'), "página pública confirma com a palavra do nicho");
ok(html.includes("{pagina.empresa} · Agendamento online"), "página pública mantém a marca da empresa");
ok(html.includes('vocabNicho(d.perfil).sessoes + " hoje"'), "painel Hoje usa as sessões do nicho");
ok(html.includes("vocabNicho(perfil).prospeccao.alvos"), "prospecção mostra os alvos do nicho");
ok(html.includes("vocabNicho(perfil).agendarBtn"), "agenda usa o botão do nicho");
ok(html.includes("instrucaoNicho(perfil)"), "escrita com IA recebe a instrução do nicho");
ok(html.includes("termos: instrucaoNicho(perfil)"), "tribunal recebe os termos do nicho");
ok(html.includes("vocabNicho(pf).ctaSite"), "site usa a chamada do nicho");
ok(!html.includes(proibida), "zero marca proibida");

const tribunal = readFileSync("lib/server/handlers/tribunal.ts", "utf8");
ok(tribunal.includes("termos?: string"), "servidor do tribunal aceita os termos do nicho");

const tsFiles = readdirSync("api").filter(f => f.endsWith(".ts"));
eq(tsFiles.length, 3, "exatamente 3 arquivos api/*.ts");

console.log("\nPR18: " + passou + " passaram, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
