// PR68 (6100): numeros de vendas com valor na tela inicial.
// Vendas do mes (quantidade), valor vendido, margem do mes (valor e
// percentual, so das vendas com custo ou lucro registrado) e ticket
// medio lado a lado no topo, com comparacao simples com o mes
// anterior. Olho de ocultar guarda a escolha na conta; no modo
// protegido da Governanca os valores ficam ocultos automaticamente
// e "Valores de vendas" entra na lista de paginas protegiveis.
import { readFileSync, existsSync } from "node:fs";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

// ---------- Versao e Novidade 76 ----------
ok(index.includes('content="2026.12.08.8400"'), "versao 6100 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8400"'), "cache do SW na versao 6100");
ok(index.includes("/elite-app-8400.js") && index.includes("/elite-estilos-8400.css") && index.includes("/elite-react-8400.js"), "shell aponta para o pacote 6100");
ok(existsSync("elite-app-8400.js") && existsSync("elite-estilos-8400.css"), "pacote 6100 compilado existe");
const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
const maisRecente = NOVIDADES.slice().sort((a, b) => b.id - a.id)[0];
ok(maisRecente.id === 100 && maisRecente.v === "2026.12.08.8400", "novidade 93 e a mais recente, na versao 8300");
const nov76 = NOVIDADES.find((n) => n.id === 76);
ok(!/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov76.x), "novidade 76 em linguagem simples, sem jargao");
ok(nov76.x.includes("valor vendido") && nov76.x.includes("Ocultar valores") && nov76.x.includes("Valores de vendas"), "novidade 76 anuncia valor, olho e governanca dos valores");

// ---------- Faixa de vendas e olho ----------
ok(fonte.includes("Vendas do mês em números"), "faixa de vendas do mes na tela inicial");
ok(fonte.includes('"Valor vendido"') && fonte.includes('"Margem do mês"') && fonte.includes('"Ticket médio"'), "valor, margem e ticket lado a lado");
ok(fonte.includes('aria-label={ocultar ? "Mostrar valores" : "Ocultar valores"}'), "olho de ocultar com rotulo acessivel");
ok(fonte.includes("ocultarValores: !x.ocultarValores"), "olho guarda a escolha na conta");
ok(fonte.includes("R$ ••••"), "valor oculto vira mascara, quantidade continua");
ok(fonte.includes("Valores protegidos pela Governança"), "modo protegido anuncia valores protegidos");
ok(fonte.includes("valoresProtegidos={valoresProtegidos}"), "tela inicial recebe o estado protegido dos valores");
ok(fonte.includes("registre a margem do serviço para ver"), "sem margem registrada, o cartao diz o que registrar");
ok(fonte.includes("Registre a primeira venda do mês"), "conta sem venda ve o caminho guiado");
ok(fonte.includes("Ocultar valores esconde os valores na hora"), "tour atualizado com o olho de ocultar");

// ---------- Governanca dos valores ----------
ok(fonte.includes('["valores", "Valores de vendas"]'), "Valores de vendas na lista de paginas protegiveis");
ok(fonte.includes('const GOV_PADRAO = ["pf", "integ", "equipe", "conquistas", "valores"]'), "valores protegidos por padrao em governanca nova");
ok(fonte.includes("elite_gov_valores_") && fonte.includes("gravarValoresGov"), "escolha do dono gravada para nao voltar sozinha");
ok(fonte.includes('rec && ((abasBloq || []).includes("valores") || !valoresLiberado(email))'), "modo protegido oculta valores automaticamente");
ok(fonte.includes('aria-label="Acesso de governança"'), "Governanca visivel no topo mantida");

// ---------- Comportamento: numeros das vendas ----------
function trecho(a, b) { const i = fonte.indexOf(a); const j = fonte.indexOf(b, i); if (i < 0 || j < 0) throw new Error("trecho nao encontrado: " + a); return fonte.slice(i, j); }
const chunk = trecho("function numerosDoDia", "function ambienteMicAtual");
const api = new Function(chunk + "\nreturn { numerosDoDia };")();
const hoje = "2026-12-08";
const dados = {
  leads: [], reputacao: [], agenda: [], agentes: { aprovacoes: [] },
  vendas: [
    { id: 1, data: "2026-12-02", nome: "A", valor: 1000, status: "Fechada", custo: 400 },
    { id: 2, data: "2026-12-05", nome: "B", valor: 500, status: "Fechada", lucro: 150 },
    { id: 3, data: "2026-12-06", nome: "C", valor: 300, status: "Fechada" },
    { id: 4, data: "2026-12-07", nome: "D", valor: 900, status: "Perdida" },
    { id: 5, data: "2026-11-15", nome: "E", valor: 1200, status: "Fechada", custo: 600 },
  ],
};
const n = api.numerosDoDia(dados, hoje);
eq(n.vendas.qtd, 3, "quantidade: so fechadas do mes (Perdida fora)");
eq(n.vendas.valor, 1800, "valor vendido: soma manual 1000+500+300");
eq(n.vendas.margem, 750, "margem: (1000-400) + lucro 150, venda sem custo fora");
eq(n.vendas.margemConhecidas, 2, "margem calculada em 2 de 3 vendas");
eq(n.vendas.margemPct, 50, "margem percentual sobre a base conhecida (750/1500)");
eq(n.vendas.ticket, 600, "ticket medio: 1800/3");
eq(n.vendas.comparacao, "mais 50% que novembro", "comparacao com o mes anterior");
eq(n.receitaMes, 1800, "receita do mes segue batendo com o valor vendido");

const semMargem = api.numerosDoDia({ leads: [], reputacao: [], agenda: [], agentes: { aprovacoes: [] }, vendas: [{ id: 1, data: "2026-12-03", valor: 200, status: "Fechada" }] }, hoje);
eq(semMargem.vendas.margemPct, null, "sem custo nem lucro: margem nao inventada");
eq(semMargem.vendas.comparacao, null, "sem mes anterior com venda: sem comparacao inventada");

const nova = api.numerosDoDia({}, hoje);
eq(nova.vendas.qtd, 0, "conta nova: quantidade zero sem quebrar");
eq(nova.vendas.valor, 0, "conta nova: valor zero sem quebrar");
eq(nova.vendas.margemPct, null, "conta nova: margem aguardando registro");
ok(nova.cartoes.length === 6, "seis cartoes de dados mantidos (compatibilidade)");

console.log(falhas === 0 ? "PR68: tudo verde" : "PR68: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
