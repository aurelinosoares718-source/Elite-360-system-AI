// PR37 (4000): lote 47 top 3 (572 auditoria anti cara de IA, 573
// contexto único de marketing, 574 resposta ação primeiro) + prospecção
// Brasil inteiro pelo termo, cidade só quando visível no anúncio.
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
let falhas = 0;
const ok = (cond, nome) => { if (!cond) { falhas++; console.log("FALHOU ", nome); } else console.log("ok     ", nome); };

ok(html.includes('content="2026.12.08.8000"') && html.includes('{ id: 55, v: "2026.12.06.4000"'), "versao 4000 e novidade 55");
ok(html.includes("function auditarCaraDeIA") && html.includes("function corrigirCaraDeIA"), "auditoria anti cara de IA existe");
ok(html.includes('add("cara-de-ia"'), "portao anti-amador usa a auditoria");
ok(html.includes("Auditoria anti cara de IA") && html.includes("Corrigir em etapas"), "tela da auditoria existe");
ok(html.includes("function contextoMarketingConta") && html.includes("function textoContextoMarketing"), "contexto unico de marketing existe");
ok(html.includes("CONTEXTO DE MARKETING DA CONTA"), "contexto rotulado para os agentes");
ok(html.includes("contextoMarketing: textoContextoMarketing(dados)") && html.includes("contextoMarketing: textoContextoMarketing(d)"), "chat e reescrita leem o contexto");
ok(html.includes("Contexto de marketing da sua conta") && html.includes("Salvar o contexto"), "tela do contexto existe");
ok(html.includes("function formatarAcaoPrimeiro") && html.includes("REGRA_ACAO_PRIMEIRO"), "acao primeiro existe");
ok(html.includes("Estilo de resposta ação primeiro"), "regra de acao primeiro no sistema do chat");
ok(html.includes("function cidadeVisivelDoAnuncio"), "cidade visivel do anuncio existe");
ok(html.includes('q: n, country: "BR"'), "busca automatica pelo termo, Brasil inteiro");
ok(!html.includes("Digite a região (cidade)"), "regiao nao e mais obrigatoria");
ok(html.includes("sem filtro de cidade"), "tela explica a busca sem filtro de cidade");
ok(!html.includes("Vi seu anúncio rodando aqui na região") && html.includes('"Vi seu anúncio rodando"'), "DM nao presume regiao");

// Comportamento no front compilado.
// 5500: fonte JSX em app-fonte.jsx (sem script text/babel no index).
const fonte37 = readFileSync("app-fonte.jsx", "utf8");
ok(fonte37.length > 100000, "script do front encontrado");
const src = fonte37.replace(/ReactDOM\.createRoot[\s\S]*$/, "");
const fs = await import("node:fs");
fs.writeFileSync("/tmp/pr37-src.js", src);
execSync("npx esbuild --loader:.js=jsx --outfile=/tmp/pr37-front.js /tmp/pr37-src.js", { stdio: "pipe" });
const compilado = fs.readFileSync("/tmp/pr37-front.js", "utf8");
const extrai = (ini, fim) => {
  const a = compilado.indexOf(ini); if (a < 0) throw new Error("nao achei " + ini);
  const b = compilado.indexOf(fim, a); if (b < 0) throw new Error("nao achei " + fim);
  return compilado.slice(a, b);
};
const nomes = ["semAcento", "vocabBloco", "vocabNicho", "tipoDeNicho", "clienteIdealDaConta", "numPos", "montarOferta", "ofertaParaUGC", "contextoOfertaUGC", "contextoMarketingConta", "textoContextoMarketing", "formatarAcaoPrimeiro", "cidadeVisivelDoAnuncio", "classificarFocoCompra", "sinaisTicketMargem", "diasNoArProsp", "pontuarPotencialCompra", "lintVisualIA", "auditarCaraDeIA", "corrigirCaraDeIA", "avaliarAntiAmador", "luminanciaRelativa", "contrasteEntre", "corComContraste", "textoSobre"];
const codigo = nomes.map(n => {
  if (n === "semAcento") return extrai("function semAcento", "function rotearPedido");
  if (n === "vocabBloco") return extrai("const ROT = {", "function vocabNicho");
  if (n === "vocabNicho") return extrai("function vocabNicho", "function instrucaoNicho");
  if (n === "tipoDeNicho") return extrai("const tipoDeNicho =", "function nichoDoUsuario");
  if (n === "clienteIdealDaConta") return extrai("function clienteIdealDaConta", "function contextoContaIA");
  if (n === "numPos") return extrai("function numPos", "function calculadoraPisoPreco");
  if (n === "montarOferta") return extrai("function montarOferta", "function testeCompradorSimulado");
  if (n === "ofertaParaUGC") return extrai("const ofertaParaUGC =", "const contextoOfertaUGC =");
  if (n === "contextoOfertaUGC") return extrai("const contextoOfertaUGC =", "const gerarGanchosUGC");
  if (n === "contextoMarketingConta") return extrai("function contextoMarketingConta", "const PERSONA_AGENTES");
  if (n === "formatarAcaoPrimeiro") return extrai("function formatarAcaoPrimeiro", "function honrarFormatoPedido");
  if (n === "cidadeVisivelDoAnuncio") return extrai("function cidadeVisivelDoAnuncio", "function anuncioParaProspecto");
  if (n === "classificarFocoCompra") return extrai("function classificarFocoCompra", "function diasNoArProsp");
  if (n === "sinaisTicketMargem") return extrai("function sinaisTicketMargem", "function diasNoArProsp");
  if (n === "diasNoArProsp") return extrai("function diasNoArProsp", "function pontuarPotencialCompra");
  if (n === "pontuarPotencialCompra") return extrai("function pontuarPotencialCompra", "function ordenarPorPotencial");
  if (n === "lintVisualIA") return extrai("function lintVisualIA", "function auditarCaraDeIA");
  if (n === "auditarCaraDeIA") return extrai("function auditarCaraDeIA", "function corrigirCaraDeIA");
  if (n === "corrigirCaraDeIA") return extrai("function corrigirCaraDeIA", "function briefing30Dias");
  if (n === "avaliarAntiAmador") return extrai("function avaliarAntiAmador", "function numPos");
  if (n === "luminanciaRelativa") return extrai("function luminanciaRelativa", "function contrasteEntre");
  if (n === "contrasteEntre") return extrai("function contrasteEntre", "function textoSobre");
  if (n === "textoSobre") return extrai("function textoSobre", "function corComContraste");
  if (n === "corComContraste") return extrai("function corComContraste", "function avaliarAntiAmador");
  return "";
}).join("\n");
const F = new Function(codigo + "\nreturn { semAcento, contextoMarketingConta, textoContextoMarketing, formatarAcaoPrimeiro, cidadeVisivelDoAnuncio, classificarFocoCompra, sinaisTicketMargem, pontuarPotencialCompra, auditarCaraDeIA, corrigirCaraDeIA, avaliarAntiAmador };")();

// 572: auditoria sinaliza pagina generica e a correcao melhora a nota.
const generica = '<style>body{background:linear-gradient(45deg,#7c3aed,#3b82f6)}</style><h1>Bem-vindo ao nosso site 🚀✨💡🔥</h1><p style="margin:7px;padding:13px;gap:5px">Soluções inovadoras para você! Clique aqui! Não perca essa oportunidade! Impulsione seu negócio! Alcance novos patamares!</p>';
const audit = F.auditarCaraDeIA(generica, { corMarca: "#111111" });
ok(audit.problemas.length >= 3, "572: auditoria sinaliza pagina generica (" + audit.problemas.map(x => x.id).join(",") + ")");
ok(audit.problemas.some(x => x.id === "degrade-generico") && audit.problemas.some(x => x.id === "copy-generica"), "572: degrade e copy generica sinalizados");
ok(audit.direcao.includes("Direção proposta"), "572: auditoria propoe direcao antes de mexer");
ok(audit.ok === false, "572: pagina generica nao passa");
const corrigida = F.corrigirCaraDeIA(generica, { corMarca: "#111111" });
ok(corrigida.aplicadas.length >= 2, "572: correcao aplica etapas (" + corrigida.aplicadas.join(",") + ")");
ok(corrigida.depois === undefined && F.auditarCaraDeIA(corrigida.texto, { corMarca: "#111111" }).nota > audit.nota, "572: nota melhora depois da correcao");
ok(!/[\u{1F300}-\u{1FAFF}]/u.test(corrigida.texto), "572: emojis removidos na correcao");
const siteLimpo = '<meta name="viewport" content="width=device-width"><style>body{font-size:16px}section{padding:64px}</style><h1>Implante com acompanhamento completo</h1><h2>Etapas</h2><h2>Prova</h2><h2>Contato</h2><a class="cta">Agendar avaliacao</a><a class="cta">Agendar avaliacao</a>Clinica Sorriso';
const gate = F.avaliarAntiAmador({ empresa: "Clinica Sorriso", titulo: "Implante dentario com acompanhamento completo", descricao: "Avaliacao com exame, etapas explicadas e acompanhamento pos-operatorio para voltar a mastigar sem medo, com retorno programado.", chamada: "Agendar avaliacao", cores: ["#111111"] }, siteLimpo);
ok(gate.checks.some(c => c.id === "cara-de-ia" && c.ok), "572: portao anti-amador inclui cara-de-ia limpa");
const gateRuim = F.avaliarAntiAmador({ empresa: "Clinica Sorriso", titulo: "Implante dentario com acompanhamento completo", descricao: "Avaliacao com exame, etapas explicadas e acompanhamento pos-operatorio para voltar a mastigar sem medo, com retorno programado.", chamada: "Agendar avaliacao", cores: ["#111111"] }, generica + "Clinica Sorriso");
ok(gateRuim.checks.some(c => c.id === "cara-de-ia" && !c.ok) && gateRuim.liberado === false, "572: portao barra site com cara de IA");

// 573: contexto unico reflete posicionamento e prova.
const dTeste = { perfil: { empresa: "Clinica Sorriso", nicho: "Clínica odontológica", cliente: "adultos com dentadura solta", negocio: { posicionamento: "implante com acompanhamento completo, sem surpresa no valor", briefing: { promessa: "voltar a mastigar sem medo", provas: "800 implantes acompanhados", publico: "adultos 45+", objecoes: "", cta: "" } } }, ofertas: [{ nome: "Implante dentário", promessa: "voltar a mastigar sem medo", entrega: "avaliação, cirurgia e prótese acompanhadas" }], conteudoEvidencias: [] };
const ctxM = F.contextoMarketingConta(dTeste);
ok(ctxM.posicionamento.includes("sem surpresa no valor"), "573: posicionamento no contexto");
ok(ctxM.prova.includes("800 implantes"), "573: prova no contexto");
const txtCtx = F.textoContextoMarketing(dTeste);
ok(txtCtx.includes("Posicionamento: implante com acompanhamento completo") && txtCtx.includes("Público:"), "573: texto do contexto rotulado");
const ctxVazio = F.textoContextoMarketing({ perfil: {}, ofertas: [] });
ok(ctxVazio.includes("não registrado ainda"), "573: campo vazio declarado, nao inventado");

// 574: acao primeiro.
const bruto = "Claro! Ótima pergunta. Aqui vai o plano:\n- ligar para os leads quentes\n- responder as avaliações\n- publicar o post de hoje\n- revisar o funil\n- cobrar os vencidos\n- organizar a agenda\nPróximo passo: ligar para os 3 leads quentes agora.\nPróximo passo: publicar o post.";
const formatado = F.formatarAcaoPrimeiro(bruto);
ok(!/^(claro|ótima pergunta)/i.test(formatado), "574: sem elogio de enchimento na abertura");
ok(formatado.includes("1. ligar para os leads quentes") && formatado.includes("5. cobrar os vencidos"), "574: passos numerados");
ok(!formatado.includes("organizar a agenda"), "574: lista limitada a 5 itens");
ok((formatado.match(/Próximo passo:/g) || []).length === 1, "574: um unico proximo passo");
ok(formatado.trim().endsWith("Próximo passo: publicar o post."), "574: termina com o proximo passo");
const semPasso = F.formatarAcaoPrimeiro("O funil está travado na resposta lenta. Os leads quentes esperam horas.");
ok((semPasso.match(/Próximo passo:/g) || []).length === 1, "574: proximo passo garantido quando falta");

// Prospeccao Brasil inteiro: cidade so quando visivel.
ok(F.cidadeVisivelDoAnuncio({ texto: "Atendemos em Indaiatuba/SP e região" }) === "Indaiatuba/SP", "cidade visivel registrada");
ok(F.cidadeVisivelDoAnuncio({ texto: "Agende sua avaliação pelo WhatsApp" }) === "", "sem cidade visivel, campo vazio");
ok(F.cidadeVisivelDoAnuncio({ texto: "Clínica em São Paulo - SP" }) === "São Paulo/SP", "cidade com hifen registrada");

// Criterio ampliado (2026-12-07 08:35): o portao e o fechamento.
// Sinais de ticket e margem pesam mais que o rotulo do nicho; nichos
// novos sao descobertos pela caca; barato fica fora.
ok(F.classificarFocoCompra("loja de bijuteria").foco === "baixo", "criterio: bijuteria fora do foco");
ok(F.classificarFocoCompra("moveis planejados").foco === "medio", "criterio: nicho aberto comeca medio");
const descoberta = F.pontuarPotencialCompra({ nicho: "moveis planejados", nome: "Planejados Prime", texto: "Projeto de moveis planejados a partir de R$ 4.500, 3 unidades para atender voce", copias: 5, rotulo: "forte", dias: 45, tipo: "empresa", temEquipe: true, leitura: "turbinado", destino: "whatsapp", ativoConfirmado: true });
ok(descoberta.nota >= 65 && descoberta.faixa === "Prioridade alta", "criterio: nicho descoberto sobe pelos sinais (" + descoberta.nota + ")");
ok(descoberta.descoberta === true && descoberta.motivos.some(m => m.includes("descoberto pela caça")), "criterio: descoberta marcada com motivo");
const bijuteria = F.pontuarPotencialCompra({ nicho: "bijuteria", nome: "Bijus da Ana", texto: "Tudo por R$ 19,90, pecas lindas", copias: 3, rotulo: "médio", dias: 20, tipo: "empresa", destino: "direct" });
ok(bijuteria.despriorizado === true && bijuteria.nota < 20, "criterio: bijuteria barata despriorizada (" + bijuteria.nota + ")");
const rotuloSemSinal = F.pontuarPotencialCompra({ nicho: "clinica medica", copias: 1, rotulo: "fraco", dias: 3, tipo: "empresa", destino: "pagina" });
ok(descoberta.nota > rotuloSemSinal.nota, "criterio: sinais de ticket pesam mais que o rotulo do nicho (" + descoberta.nota + " x " + rotuloSemSinal.nota + ")");
const clinica = F.pontuarPotencialCompra({ nicho: "harmonizacao facial", texto: "Botox e preenchimento com avaliacao", copias: 5, rotulo: "forte", dias: 40, tipo: "empresa", temEquipe: true, leitura: "turbinado", destino: "whatsapp", ativoConfirmado: true });
ok(clinica.nota >= 65 && clinica.faixa === "Prioridade alta", "criterio: clinica classica segue prioridade alta (" + clinica.nota + ")");
ok(!JSON.stringify([descoberta, bijuteria, clinica]).includes("1.500") && !JSON.stringify([descoberta, bijuteria, clinica]).includes("3.500"), "criterio: nenhum valor de setup dentro da pontuacao");
ok(html.includes("function sinaisTicketMargem") && html.includes("descoberta"), "criterio: sinais e descoberta no codigo");
ok(html.includes("potencial de fechamento: ticket alto, margem e caixa"), "criterio: tela explica o portao de fechamento");

console.log(falhas === 0 ? "PR37: tudo verde" : "PR37: " + falhas + " FALHA(S)");
process.exit(falhas ? 1 : 0);
