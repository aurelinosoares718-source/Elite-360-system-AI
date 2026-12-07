// Suíte PR 27: Site Builder Pro — Modelar Referência (estrutura sem cópia),
// estilos curados por nicho, gerador premium com portão anti-amador, busca de
// domínios com preço real, portão de compra (nunca sem aprovação explícita),
// publicação com DNS e registros por conta. Mesmo padrão das suítes
// anteriores: funções puras extraídas do index.html + módulos do servidor
// compilados com esbuild. Nenhuma rede real nos testes: respostas dos
// registradores entram como fixtures no formato verificado ao vivo.
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

let passou = 0, falhou = 0;
function ok(cond, nome) {
  if (cond) { passou++; console.log("  ok  " + nome); }
  else { falhou++; console.log("FALHOU  " + nome); }
}
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = readFileSync("index.html", "utf8");
const proibida = "Viver de " + "IA";
const CIFRAO = "R" + "$";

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
function extraiConst(nome) {
  const i = html.indexOf("const " + nome + " = ");
  if (i < 0) throw new Error("const não encontrada: " + nome);
  const abre = html.indexOf("[", i);
  const abreObj = html.indexOf("{", i);
  const inicio = abre >= 0 && (abreObj < 0 || abre < abreObj) ? abre : abreObj;
  const fecha = html[inicio] === "[" ? "]" : "}";
  let prof = 0, j = inicio;
  for (; j < html.length; j++) {
    if (html[j] === html[inicio]) prof++;
    else if (html[j] === fecha) { prof--; if (prof === 0) { j++; break; } }
  }
  return html.slice(i, j) + ";";
}

// --- higiene e versão ---
const arquivosServidor = [];
for (const d of ["lib/server", "lib/server/handlers"]) {
  for (const f of readdirSync(d)) if (f.endsWith(".ts")) arquivosServidor.push(d + "/" + f);
}
const servidorTodo = arquivosServidor.map(f => readFileSync(f, "utf8")).join("\n");
ok(!html.includes(proibida) && !servidorTodo.includes(proibida), "zero marca proibida");
ok(html.includes('content="2026.12.06.2700"'), "versão 2026.12.06.2700");
ok(html.includes("{ id: 43,"), "novidade 43 registrada");
const blocoNovi43 = html.slice(html.indexOf("{ id: 43,"), html.indexOf("{ id: 42,"));
ok(!/R\$\s?\d/.test(blocoNovi43), "novidade 43 sem preço do plano");
ok(html.includes("Modelar uma referência"), "bloco de modelar referência presente");
ok(html.includes("Portão anti-amador"), "portão anti-amador presente");
ok(html.includes("Domínio do seu site"), "bloco de domínio presente");
ok(html.includes("Publicar o site agora"), "botão de publicar presente");
ok(html.includes("Aprovar e comprar o domínio"), "aprovação de compra presente");
ok(html.includes("/api/sitepro"), "front chama o Site Pro");
ok(!/confira a chave|confira o token/i.test(html), "front sem 'confira a chave/token'");
ok(!/confira (a chave|o token)/i.test(servidorTodo), "servidor sem 'confira a chave/token'");
eq(readdirSync("api").filter(f => f.endsWith(".ts")).length, 2, "exatamente 2 arquivos api/*.ts");
const sql = readFileSync("api/sites-dominios.sql", "utf8");
ok(sql.includes("elite_sites_dominios"), "SQL com tabela elite_sites_dominios");
ok(/enable row level security/.test(sql), "SQL com RLS ligado");
const rota = readFileSync("api/[...rota].ts", "utf8");
ok(rota.includes("sitepro: siteproHandler"), "rota /api/sitepro registrada");

// --- front puro: estilos, gerador premium e portão anti-amador ---
const vocabStub = `function vocabNicho(perfil) { return { ctaSite: "Agendar minha avaliação", servicos: "Serviços", temas: "Clínica Estética", agendarBtn: "Agendar avaliação", agendamentoConf: "Avaliação confirmada" }; }`;
const codigoFront = [
  vocabStub,
  extraiFuncao("escaparHTML"),
  extraiConst("ESTILOS_REFERENCIA"),
  extraiFuncao("estiloReferenciaPorId"),
  extraiFuncao("estilosReferenciaDoNicho"),
  extraiFuncao("luminanciaRelativa"),
  extraiFuncao("contrasteEntre"),
  extraiFuncao("textoSobre"),
  extraiFuncao("escurecer"),
  extraiFuncao("corComContraste"),
  extraiConst("ROTULOS_SECAO_PRO"),
  extraiFuncao("gerarSiteProHTML"),
  extraiFuncao("avaliarAntiAmador"),
].join("\n");
const F = new Function(codigoFront + "\nreturn { ESTILOS_REFERENCIA, estiloReferenciaPorId, estilosReferenciaDoNicho, contrasteEntre, corComContraste, gerarSiteProHTML, avaliarAntiAmador };")();

eq(F.ESTILOS_REFERENCIA.length, 8, "oito estilos de referência curados");
ok(F.ESTILOS_REFERENCIA.every(e => e.receita[0] === "topo" && e.receita.includes("contato")), "toda receita começa no topo e fecha no contato");
eq(F.estilosReferenciaDoNicho({ nichoTipo: "imob" })[0].id, "luxo-imobiliario", "nicho imobiliário recebe o estilo de luxo");
ok(F.estilosReferenciaDoNicho({ nichoTipo: "saude" }).some(e => e.id === "clinica-premium"), "nicho saúde recebe clínica premium");
eq(F.estiloReferenciaPorId("inexistente").id, "servico-local", "estilo desconhecido cai no serviço local");
eq(F.contrasteEntre("#000000", "#ffffff"), 21, "contraste preto/branco é 21:1");
ok(F.contrasteEntre(F.corComContraste("#D4AF37", "#ffffff", 4.5), "#ffffff") >= 4.5, "cor da marca é ajustada até passar no AA");

const spec = {
  empresa: "Clínica Luz", nicho: "Estética facial", cidade: "Indaiatuba",
  titulo: "Clínica Luz | Estética facial em Indaiatuba",
  descricao: "Harmonização natural com avaliação gratuita e retorno em 15 dias na Clínica Luz de Indaiatuba.",
  promessa: "Pele descansada sem cara de procedimento",
  publico: "mulheres de 30 a 50 anos",
  servicos: ["Harmonização facial", "Bioestimulador", "Limpeza de pele"],
  faq: [
    { p: "A avaliação é gratuita?", r: "Sim, a primeira avaliação dura 40 minutos e não tem custo." },
    { p: "Quanto tempo dura o resultado?", r: "O retorno de revisão acontece em 15 dias para conferir o resultado." },
    { p: "Precisa de repouso?", r: "Não: você volta à rotina no mesmo dia, com os cuidados explicados." },
  ],
  cores: ["#134E4A", "#C5AD72"],
  chamada: "Agendar minha avaliação",
  rotuloServicos: "Serviços",
};
const perfil = { empresa: "Clínica Luz", nichoTipo: "saude", negocio: { whatsapp: "19999998888", briefing: { provas: "Atendi 40 clientes no primeiro mês com retorno em 15 dias." } } };
const sitePro = F.gerarSiteProHTML(spec, { perfil, estiloRefId: "clinica-premium" });
eq((sitePro.match(/<h1\b/gi) || []).length, 1, "site Pro tem um único H1");
ok(sitePro.includes("Clínica Luz"), "site Pro traz a empresa do cliente");
ok(!sitePro.includes("Elite 360"), "site Pro não carrega a marca do sistema");
ok(!sitePro.includes(CIFRAO), "site Pro não expõe preços por padrão");
ok(sitePro.includes("wa.me/5519999998888"), "chamada liga no WhatsApp da empresa");
ok(sitePro.includes("Atendi 40 clientes"), "prova real do perfil entra na página");
ok(sitePro.includes("application/ld+json"), "site Pro traz dados estruturados");
ok(sitePro.includes("--respiro:80px"), "sistema de design com respiro do estilo");
const gate = F.avaliarAntiAmador(spec, sitePro);
ok(gate.liberado, "portão anti-amador libera o site Pro completo (nota " + gate.nota + ")");
eq(gate.criticos.length, 0, "site Pro sem defeito crítico");
const gateRuim = F.avaliarAntiAmador({ empresa: "", chamada: "", titulo: "Oi", descricao: "curta", cores: ["#777777"] }, "<html><body><h1>Oi</h1><h1>De novo</h1><p>texto</p></body></html>");
ok(!gateRuim.liberado && gateRuim.criticos.length > 0, "portão anti-amador barra site amador");
ok(gateRuim.correcoes.length > 0, "portão entrega correções acionáveis");
const siteModelado = F.gerarSiteProHTML(spec, { perfil, estiloRefId: "clinica-premium", receita: ["topo", "precos", "faq", "contato"] });
ok(siteModelado.includes("Investimento sem surpresa"), "receita modelada aplica a seção de investimento");
ok(!siteModelado.includes(CIFRAO), "seção de investimento sem valores inventados");

// --- servidor puro: estrutura, domínios, portão de compra, DNS ---
execFileSync("npx", ["--yes", "esbuild", "lib/server/sitepro.ts", "lib/server/handlers/sitepro.ts", "lib/server/handlers/health.ts", "lib/server/store.ts", "--bundle", "--platform=node", "--format=esm", "--outdir=/tmp/pr27build"], { stdio: "pipe" });
const SP = await import("/tmp/pr27build/sitepro.js");
const health = await import("/tmp/pr27build/handlers/health.js");

const fixtureRef = `<!DOCTYPE html><html lang="pt-BR"><head><title>Referência</title><style>
body{font-family:'Playfair Display',serif;color:#222} .hero{background:#101418;color:#fff;position:sticky} .btn{background:#C5AD72} h2{color:#101418} .card{border-color:#C5AD72}
</style></head><body>
<header class="hero"><h1>Promessa da referência que não pode ser copiada</h1><a class="btn" href="/agendar">Agendar visita</a></header>
<section class="servicos"><h2>Nossos serviços</h2><p>Texto da referência.</p></section>
<section class="depoimentos"><h2>O que dizem os clientes</h2><p>Depoimento alheio.</p></section>
<section class="precos"><h2>Planos</h2><p>R$ 999</p></section>
<section class="faq"><h2>Perguntas frequentes</h2><details><summary>Dúvida</summary><p>Resposta</p></details></section>
<footer><a href="/contato">Fale conosco</a></footer>
</body></html>`;
const estrutura = SP.extrairEstruturaReferencia(fixtureRef);
eq(estrutura.hierarquia.h1, 1, "estrutura conta um H1");
ok(estrutura.secoes[0].tipo === "topo", "primeira seção é o topo");
ok(estrutura.secoes.some(s => s.tipo === "servicos"), "seção de serviços reconhecida");
ok(estrutura.secoes.some(s => s.tipo === "depoimentos"), "seção de depoimentos reconhecida");
ok(estrutura.secoes.some(s => s.tipo === "precos"), "seção de preços reconhecida");
ok(estrutura.secoes.some(s => s.tipo === "faq"), "seção de FAQ reconhecida");
ok(estrutura.ctas.topo && estrutura.ctas.final, "chamadas no topo e no final detectadas");
ok(estrutura.paleta.includes("#c5ad72"), "paleta extrai a cor de destaque do CSS");
ok(estrutura.fontes.some(f => f.includes("Playfair")), "fonte da referência identificada");
ok(estrutura.sinais.temPrecos && estrutura.sinais.temFaq, "sinais de preços e FAQ detectados");
const brief = SP.briefEstrutura(estrutura);
ok(brief.receita[0] === "topo" && brief.receita.includes("contato"), "brief fecha a receita com contato");
ok(!JSON.stringify(brief).includes("Promessa da referência"), "brief não copia o texto da referência");
ok(!JSON.stringify(estrutura).includes("Depoimento alheio"), "estrutura não guarda texto alheio");

const candidatos = SP.candidatosDominio("Clínica Luz Estética");
ok(candidatos.includes("clinicaluzestetica.com.br"), "candidato .com.br gerado do nome");
ok(candidatos.includes("clinicaluzestetica.com"), "candidato .com gerado do nome");
ok(candidatos.length <= 15, "candidatos limitados a 15");
eq(SP.slugDominio("Elite Estratégia LTDA"), "eliteestrategialtda", "slug remove acento e espaços");
ok(SP.candidatosDominio("Elite Estratégia LTDA").includes("eliteestrategia.com.br"), "sufixo societário gera variante limpa");

const buscaVercel = SP.normalizarBuscaVercel({ results: [
  { domain: "clinicaluz.com.br", available: false },
  { domain: "clinicaluz.com", available: true, years: 1, price: 11.9, renewalPrice: 11.9, premium: false },
  { domain: "clinicaluz.store", available: true, years: 1, price: 1.49, renewalPrice: 44, premium: false },
] });
eq(buscaVercel.length, 3, "busca Vercel normaliza os resultados");
eq(buscaVercel[1].preco, 11.9, "preço do primeiro ano lido");
eq(buscaVercel[2].renovacao, 44, "preço de renovação lido");
eq(buscaVercel[0].disponivel, false, "indisponível marcado");
const buscaHostinger = SP.normalizarDisponibilidadeHostinger([
  { domain: "clinicaluz.com.br", available: true, item_id: "hostingerbr-domain-com-br-1y", price: { price: 3999, renewalPrice: 4999, currency: "BRL" } },
]);
eq(buscaHostinger[0].itemId, "hostingerbr-domain-com-br-1y", "item de compra da Hostinger preservado");
eq(buscaHostinger[0].preco, 39.99, "preço em centavos convertido");
eq(buscaHostinger[0].moeda, "BRL", "moeda da Hostinger preservada");

const oferta = { dominio: "clinicaluz.com", disponivel: true, preco: 11.9, renovacao: 11.9, moeda: "USD", anos: 1, premium: false, fonte: "vercel" };
ok(!SP.compraPermitida(oferta, {}).ok, "compra sem aprovação é barrada");
ok(!SP.compraPermitida(oferta, { explicita: true, dominio: "outro.com", preco: 11.9 }).ok, "aprovação de outro domínio é barrada");
ok(!SP.compraPermitida(oferta, { explicita: true, dominio: "clinicaluz.com", preco: 9.9 }).ok, "preço divergente do cotado é barrado");
ok(SP.compraPermitida(oferta, { explicita: true, dominio: "clinicaluz.com", preco: 11.9, anos: 2 }).ok, "aprovação exata libera a compra");
ok(!SP.compraPermitida({ ...oferta, disponivel: false }, { explicita: true, dominio: "clinicaluz.com", preco: 11.9 }).ok, "domínio indisponível nunca compra");

const dns = SP.registrosDnsPublicacao("clinicaluz.com.br");
eq(dns.length, 2, "dois registros de DNS para publicar");
eq(dns[0].valor, "76.76.21.21", "registro A aponta para a publicação");
eq(dns[1].nome, "www", "registro www presente");
eq(SP.nomeProjetoSeguro("Clínica Luz Estética!"), "clinica-luz-estetica", "nome de projeto seguro");
ok(SP.dominioCompraValido("clinicaluz.com.br"), "domínio válido aceito");
ok(!SP.dominioCompraValido("https://clinicaluz.com.br/"), "URL com esquema não é domínio de compra");

// health: busca de domínios é pública; compra e publicação dependem de ligação
eq(health.diagnosticoServidor({}).dominios, true, "health: busca de domínios ligada sem chave");
eq(health.diagnosticoServidor({}).compraDominio, false, "health: compra automática desligada sem ligação");
eq(health.diagnosticoServidor({ HOSTINGER_API_TOKEN: "x" }).compraDominio, true, "health: Hostinger liga a compra automática");
eq(health.diagnosticoServidor({ VERCEL_TOKEN: "x" }).publicacao, true, "health: Vercel liga a publicação automática");
eq(health.diagnosticoServidor({}).publicacao, false, "health: publicação desligada sem ligação");

// store: sites e domínios isolados por login (fallback JSON em dev)
process.env.ELITE_DEV_STORE = "/tmp/pr27-store.json";
const storeMod = await import("/tmp/pr27build/store.js");
const st = storeMod.getStore();
await st.salvarSiteDominio({ email: "dono@empresa.com", dominio: "clinicaluz.com.br", status: "comprado", registrador: "hostinger", preco: 39.99, moeda: "BRL", expiraEm: "2027-12-07", projetoVercel: "", urlPublicada: "", referenciaUrl: "", estiloId: "clinica-premium", notaAntiAmador: 9 });
await st.salvarSiteDominio({ email: "outro@empresa.com", dominio: "outro.com", status: "publicado", registrador: "vercel", preco: null, moeda: "", expiraEm: "", projetoVercel: "p1", urlPublicada: "https://outro.vercel.app", referenciaUrl: "", estiloId: "", notaAntiAmador: 8 });
const meus = await st.listarSitesDominios("dono@empresa.com");
eq(meus.length, 1, "sites e domínios isolados por login");
eq(meus[0].dominio, "clinicaluz.com.br", "domínio guardado volta certo");

// handler falha fechado sem sessão e sem método
const mockRes = () => ({ statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; }, setHeader() {} });
const siteproHandler = (await import("/tmp/pr27build/handlers/sitepro.js")).default;
const rSemSessao = mockRes();
await siteproHandler({ method: "POST", headers: {}, body: { action: "listar" }, query: {} }, rSemSessao);
eq(rSemSessao.statusCode, 401, "sitepro sem sessão: 401");
const rMetodo = mockRes();
await siteproHandler({ method: "GET", headers: {}, body: {}, query: {} }, rMetodo);
eq(rMetodo.statusCode, 405, "sitepro GET: 405");

console.log("\nPR27: " + passou + " passaram, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
