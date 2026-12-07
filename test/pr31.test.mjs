// PR 31: Construtor de UGC (lote 43, itens 532 a 540).
// Prompt caseiro montado a partir do nicho e da oferta, gancho falado com
// até 18 palavras ancorado em evidência, portão de autenticidade que barra
// vídeo com cara de anúncio, governança contra depoimento fabricado e rota
// de fala honesta com custo declarado.
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
let pass = 0, fail = 0;
function ok(cond, nome) { if (cond) { pass++; console.log("  ok  " + nome); } else { fail++; console.log("FALHOU  " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + (JSON.stringify(a) === JSON.stringify(b) ? "" : " (veio " + JSON.stringify(a) + ", esperado " + JSON.stringify(b) + ")")); }
function extrai(inicio, fim) { const a = html.indexOf(inicio); const b = html.indexOf(fim, a); if (a < 0 || b < 0) throw new Error("extrai falhou: " + inicio); return html.slice(a, b); }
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
  extraiFuncao("classificarIntencao"),
  extrai("const INTENCOES_LEAD =", "function intencaoLead"),
  extraiFuncao("intencaoLead"),
  extraiFuncao("proximaAcaoLead"),
  extraiFuncao("alertasLeads"),
  extraiFuncao("analisarContaAnuncios"),
  extrai("const TERMO_BUSCA_NICHO =", "const ROT = {"),
  extrai("const tipoDeNicho = (t) => {", "function nichoDoUsuario"),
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
  extraiFuncao("semAcento"),
  extraiFuncao("vocabNicho"),
  extraiFuncao("numPos"),
  extraiFuncao("testeCompradorSimulado"),
  extraiFuncao("montarOferta"),
  extraiFuncao("rotearPedido"),
].join("\n");
const fabrica = new Function("const TIPOS = ['saude','imob','info','servicos','produto','outros'];\n" + deps + "\nreturn { normDados, normUGC, personasUGC, gerarGanchosUGC, montarPromptUGC, portaoAutenticidadeUGC, governancaUGC, rotaFalaUGCFront, contarPalavrasUGC, tempoFalaUGC, ofertaParaUGC, contextoOfertaUGC, intencaoChat, sugestoesChat, rotearPedido, ESTILOS_UGC, RESTRICOES_CANAL_UGC };");
const F = fabrica();

// ---- fixtures por nicho ----
const dSaude = F.normDados({
  perfil: { empresa: "Clínica Luz", nicho: "Estética / Beleza", nome: "Ana", negocio: { oferta: "Avaliação completa", publico: "mulheres da região", briefing: { provas: "" } } },
  ofertas: [{ nome: "Avaliação com plano de tratamento", promessa: "Plano claro na primeira visita", inclui: ["Avaliação completa", "Plano por escrito"], provas: "" }],
  conteudoEvidencias: [{ fonte: "youtube", titulo: "Rotina real de skincare", prova: "412 mil visualizações em 20 dias", views: 412000, dias: 20 }],
});
const dImob = F.normDados({
  perfil: { empresa: "Imob Prime", nicho: "Imobiliária", nome: "Carlos", negocio: { oferta: "Visita guiada", publico: "famílias da cidade", briefing: { provas: "120 famílias atendidas" } } },
  ofertas: [{ nome: "Visita guiada ao imóvel", promessa: "Você visita só imóvel dentro do seu perfil", inclui: ["Visita acompanhada", "Simulação na hora"], provas: "120 famílias atendidas" }],
});
const dRest = F.normDados({
  perfil: { empresa: "Sabor de Casa", nicho: "Restaurante / Delivery", nome: "João", negocio: { oferta: "Almoço executivo", publico: "quem trabalha no bairro", briefing: { provas: "" } } },
  ofertas: [{ nome: "Almoço executivo do dia", promessa: "", inclui: ["Prato do dia", "Entrega rápida no bairro"], provas: "" }],
});

// ---- personas por nicho (536-lite) ----
const pSaude = F.personasUGC(dSaude.perfil);
ok(pSaude.length >= 2 && pSaude[0].pessoa.includes("brasileira"), "personas de saúde com pessoa comum brasileira");
const pRest = F.personasUGC(dRest.perfil);
ok(pRest.some(p => p.id.startsWith("rest-")), "subnicho restaurante ganha personas próprias");
ok(F.personasUGC(dImob.perfil)[0].cenario.toLowerCase().includes("apartamento") || F.personasUGC(dImob.perfil)[0].cenario.toLowerCase().includes("prédio"), "persona imobiliária em cenário de visita");

// ---- gancho falado (533) ----
const g = F.gerarGanchosUGC(dSaude);
eq(g.length, 3, "três variantes de gancho");
eq(g.map(x => x.estilo), ["indicacao", "reacao", "mostrando"], "uma variante por estilo");
ok(g.every(x => x.palavras <= 18 && x.palavras > 0), "toda frase com até 18 palavras");
ok(g.every(x => x.tempoSeg > 0 && x.tempoSeg <= 9), "tempo de fala estimado dentro do vídeo curto");
ok(g[0].evidencia && g[0].evidencia.prova.includes("412 mil"), "gancho cita a evidência do radar");
ok(!/perdi|emagreci|garantido/i.test(g.map(x => x.frase).join(" ")), "sem resultado fabricado nos ganchos");
const gImob = F.gerarGanchosUGC(dImob);
ok(gImob[0].angulo.includes("prova"), "com prova registrada, a promessa entra no gancho");
const longa = "gente eu preciso contar para vocês que esse produto mudou completamente a minha rotina de todos os dias aqui em casa de verdade mesmo";
ok(F.contarPalavrasUGC(longa) > 18, "contador reconhece frase longa demais");

// ---- contexto de oferta governado (535) ----
const ctxSem = F.contextoOfertaUGC(F.ofertaParaUGC(dSaude), dSaude.perfil);
eq(ctxSem.temProva, false, "sem prova registrada, temProva falso");
eq(ctxSem.promessaComProva, "", "sem prova, a promessa não vira fala");
const ctxCom = F.contextoOfertaUGC(F.ofertaParaUGC(dImob), dImob.perfil);
eq(ctxCom.temProva, true, "com prova registrada, temProva verdadeiro");
ok(ctxCom.promessaComProva.length > 0, "com prova, a promessa pode entrar");

// ---- prompt montado (532 + 538) ----
const persona = pSaude[0];
const montado = F.montarPromptUGC({ persona, estilo: "indicacao", frase: g[0].frase, canal: "reels-organico", oferta: F.ofertaParaUGC(dSaude), perfil: dSaude.perfil });
for (const trecho of ["9:16", "caseiro", "selfie", "peito para cima", "leve tremor", "sem cortes", "luz natural", "OFERTA (só contexto)", "NÃO INCLUIR", "sem música", "português do Brasil"]) {
  ok(montado.prompt.toLowerCase().includes(trecho.toLowerCase()), "prompt contém: " + trecho);
}
ok(montado.prompt.includes(g[0].frase), "prompt carrega a fala escolhida");
ok(montado.naoIncluir.includes("filtro de beleza") && montado.naoIncluir.includes("legendas queimadas"), "restrições do canal incluem filtro e legenda");
const montadoAds = F.montarPromptUGC({ persona, estilo: "mostrando", frase: g[2].frase, canal: "anuncio", oferta: F.ofertaParaUGC(dSaude), perfil: dSaude.perfil });
ok(montadoAds.naoIncluir.includes("promessa de resultado na tela"), "canal anúncio barra promessa na tela");
ok(montado.roteiro.includes("palavras"), "roteiro declara palavras e tempo da fala");

// ---- portão de autenticidade (534) ----
const portao = F.portaoAutenticidadeUGC(montado.prompt, g[0].frase);
eq(portao.ok, true, "prompt caseiro passa no portão");
eq(portao.nota, 100, "prompt completo nota 100");
const promptAnuncio = "Vídeo 16:9 de estúdio com luz de estúdio, apresentador de terno, legendas queimadas e logo grande. Compre agora, oferta imperdível!";
const portaoRuim = F.portaoAutenticidadeUGC(promptAnuncio, "Compre agora essa oferta imperdível e clique no link para garantir o seu desconto hoje mesmo sem pensar duas vezes");
eq(portaoRuim.ok, false, "prompt com cara de anúncio é barrado");
ok(portaoRuim.itens.some(i => !i.ok && i.critico && i.correcao.length > 10), "barrado com correção em palavras simples");
const portaoLongo = F.portaoAutenticidadeUGC(montado.prompt, longa);
eq(portaoLongo.ok, false, "fala acima de 18 palavras é barrada");

// ---- governança (539) ----
const govFab = F.governancaUGC("Perdi 8 kg em um mês usando isso aqui, gente.", F.ofertaParaUGC(dSaude), dSaude.perfil);
eq(govFab.ok, false, "resultado sem prova é barrado pela governança");
ok(govFab.bloqueios[0].includes("prova"), "bloqueio explica a prova que falta");
const govOk = F.governancaUGC(g[0].frase, F.ofertaParaUGC(dSaude), dSaude.perfil);
eq(govOk.ok, true, "fala de experiência passa na governança");
ok(govOk.divulgacao.includes("IA"), "divulgação de conteúdo de IA acompanha a exportação");
const govGarantia = F.governancaUGC("Resultado garantido para todo mundo que entrar.", F.ofertaParaUGC(dImob), dImob.perfil);
eq(govGarantia.ok, false, "garantia de resultado nunca entra, mesmo com prova");

// ---- rota de fala honesta (540-lite) ----
const rotaGuiado = F.rotaFalaUGCFront({});
eq(rotaGuiado.rota, "guiado", "sem geração ligada, rota guiada");
eq(rotaGuiado.custoUSD, 0, "rota guiada sem custo aqui");
const rotaFal = F.rotaFalaUGCFront({ ugcGeracao: true, fal: true });
eq(rotaFal.rota, "fal-nativo", "com áudio nativo ligado, rota fal");
ok(rotaFal.custoUSD > 0 && rotaFal.limite.includes("conferência"), "custo declarado e limite de sincronia dito");
const rotaRun = F.rotaFalaUGCFront({ ugcGeracao: true, fal: false });
eq(rotaRun.rota, "runway-voz", "sem áudio nativo, rota Runway + voz");
ok(rotaRun.limite.includes("sincronia"), "risco de sincronia declarado na rota Runway");

// ---- normUGC e persistência local ----
const norm = F.normUGC({ personaId: "saude-1", estilo: "reacao", canal: "tiktok", frase: "oi", projetos: [{ id: "ugc-1", titulo: "T", videoUrl: "https://x.test/v.mp4" }, { id: "ugc-2", videoUrl: "javascript:alert(1)" }] });
eq(norm.estilo, "reacao", "normUGC guarda o estilo");
eq(norm.projetos[0].videoUrl, "https://x.test/v.mp4", "projeto guarda o vídeo https");
eq(norm.projetos[1].videoUrl, "", "URL perigosa é descartada");
eq(F.normUGC(null).canal, "reels-organico", "normUGC tolera vazio");
ok(F.normDados({}).ugc && Array.isArray(F.normDados({}).ugc.projetos), "normDados carrega o bloco ugc");

// ---- chat primeiro ----
eq(F.intencaoChat("faz um UGC do meu produto"), "criar-ugc", "chat entende pedido de UGC");
eq(F.intencaoChat("cria um video caseiro de cliente"), "criar-ugc", "chat entende vídeo caseiro como UGC");
eq(F.intencaoChat("cria um video do produto"), "criar-video", "vídeo comum continua no Estúdio");
ok(F.sugestoesChat(dSaude.perfil, dSaude).some(s => s.includes("UGC")), "sugestão de UGC na conversa");
const rotaPedido = F.rotearPedido("quero um ugc para divulgar", dSaude);
ok(rotaPedido && rotaPedido.sec === "sec-ugc", "roteador de pedidos leva ao Construtor de UGC");

// ---- presença na interface ----
ok(html.includes('id="sec-ugc"'), "seção sec-ugc na aba Conteúdo");
ok(html.includes("function ConstrutorUGC("), "componente ConstrutorUGC presente");
ok(html.includes("Construtor de UGC"), "nome do construtor na interface");
ok(html.includes("Portão de autenticidade"), "portão visível na tela");
ok(html.includes("custo estimado"), "custo declarado na tela");
ok(html.includes("Conferi: aprovar e levar ao Planejador"), "aprovação do dono antes de publicar");
ok(html.includes('content="2026.12.06.3300"'), "versão 2026.12.06.3300");
ok(html.includes("id: 48"), "novidade 48 registrada");
ok(html.includes('["Construtor de UGC", "conteudo", "sec-ugc", null]'), "catálogo de funcionalidades aponta para sec-ugc");
ok(html.includes("UGC falado gerado direto no sistema"), "Em breve com benefício da fala gerada");
ok(!html.includes("lip sync provado") && !html.includes("sincronia garantida"), "nenhuma promessa de sincronia provada");
ok(existsSync(new URL("../api/ugc.sql", import.meta.url)), "SQL aditivo do UGC presente");
const sql = readFileSync(new URL("../api/ugc.sql", import.meta.url), "utf8");
ok(sql.includes("enable row level security") && sql.includes("elite_ugc_projetos"), "SQL com RLS e tabela própria");

// ---- servidor: módulo puro e handler ----
execSync("npx esbuild lib/server/ugc.ts lib/server/handlers/ugc.ts lib/server/handlers/health.ts --bundle --platform=node --format=esm --outdir=test/_tmp_pr31", { stdio: "pipe" });
const U = await import("./_tmp_pr31/ugc.js");
const handler = (await import("./_tmp_pr31/handlers/ugc.js")).default;
const health = await import("./_tmp_pr31/handlers/health.js");

const gSrv = U.gerarGanchosUGC({ perfil: { nicho: "Estética / Beleza", vocabUGC: { dores: ["manchas na pele"], servico: "tratamento", agendar: "agendar sua avaliação" } }, vocab: { dores: ["manchas na pele"], servico: "tratamento", agendar: "agendar sua avaliação" }, oferta: { nome: "Avaliação com plano", inclui: ["Avaliação completa"], provas: "" }, evidencias: [{ prova: "412 mil visualizações em 20 dias", titulo: "Rotina real" }] });
ok(gSrv.every(x => x.palavras <= 18), "servidor: ganchos até 18 palavras");
const mSrv = U.montarPromptUGC({ persona: U.personasUGC("saude", "")[0], estilo: "indicacao", frase: gSrv[0].frase, canal: "reels-organico", oferta: { nome: "Avaliação com plano", inclui: ["Avaliação completa"], provas: "" }, perfil: {} });
eq(U.portaoAutenticidadeUGC(mSrv.prompt, gSrv[0].frase).ok, true, "servidor: portão libera o prompt caseiro");
eq(U.governancaUGC("Emagreci 10 kg com isso.", { provas: "" }, {}).ok, false, "servidor: governança barra resultado fabricado");
eq(U.rotaFalaUGC({}).rota, "guiado", "servidor: sem chaves, rota guiada");
eq(U.rotaFalaUGC({ FAL_KEY: "x" }).rota, "fal-nativo", "servidor: com fal, rota nativa");
eq(U.rotaFalaUGC({ RUNWAY_API_KEY: "x" }).rota, "runway-voz", "servidor: com Runway, rota com voz");
ok(U.rotaFalaUGC({ FAL_KEY: "x" }).prontoParaPublicar === false, "servidor: nenhum vídeo nasce pronto para publicar");
const limpo = U.limparProjetoUGC({ id: "ugc-9", titulo: "T", estilo: "x", canal: "y", estado: "z", videoUrl: "http://inseguro.test/v.mp4", notaPortao: 250 }, "Dono@Exemplo.com");
eq(limpo.estilo, "indicacao", "limpeza: estilo inválido volta ao padrão");
eq(limpo.videoUrl, "", "limpeza: vídeo sem https é descartado");
eq(limpo.notaPortao, 100, "limpeza: nota limitada a 100");
eq(limpo.email, "dono@exemplo.com", "limpeza: e-mail normalizado");
eq(U.limparProjetoUGC({ titulo: "sem id" }, "a@b.c"), null, "limpeza: sem id, sem projeto");

function fakeRes() { return { statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(o) { this.body = o; return this; }, setHeader() {} }; }
const reqSemSessao = { method: "POST", headers: {}, body: { action: "montar" } };
const res401 = fakeRes();
await handler(reqSemSessao, res401);
eq(res401.statusCode, 401, "sem sessão, 401");

// Com sessão simulada via token de desenvolvimento do store local não é
// possível aqui; o handler é exercitado pela montagem pura acima e pelo
// 401. A rota fail-closed aparece na rota guiada sem chaves.
const flags = health.diagnosticoServidor({});
eq(flags.ugc, true, "health: construtor de UGC ligado sem chave");
eq(flags.ugcGeracao, false, "health: geração desligada sem chaves de vídeo");
eq(health.diagnosticoServidor({ FAL_KEY: "x" }).ugcGeracao, true, "health: geração liga com a rota de vídeo");

console.log("\nPR31: " + pass + " passaram, " + fail + " falharam");
if (fail) process.exit(1);
