// PR65 (5800): lapidacao passo 1 + correcao do codigo do cartao de
// integracao. Poda da home e das duplicidades (auditoria 2026-12-07):
// aprovacoes logo abaixo dos leads quentes, abas Resumo do dia e
// Pedidos fora da navegacao, sino unico, cabecalho limpo, Mais do
// seu dia com 5 blocos e fechamento visivel. O codigo da conta na
// Central de Integracoes nao fica mais preso em "buscando": cache
// por e-mail no aparelho, novas tentativas automaticas e config do
// servidor sem esperar a leitura dos eventos. Nenhum login, conta,
// venda ou dado e tocado; nenhum item sai do Em breve.
import { readFileSync, existsSync } from "node:fs";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
const handler = readFileSync("lib/server/handlers/leads-externo.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Versao e Novidades 73 ----------
ok(index.includes('content="2026.12.08.8400"'), "versao 5800 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8400"'), "cache do SW na versao 5800");
ok(existsSync("elite-app-8400.js") && existsSync("elite-estilos-8400.css"), "pacote 5800 compilado existe");
ok(index.includes("/elite-app-8400.js") && index.includes("/elite-estilos-8400.css"), "shell aponta para o pacote 5800");

const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
const maisRecente = NOVIDADES.slice().sort((a, b) => b.id - a.id)[0];
ok(maisRecente.id === 100 && maisRecente.v === "2026.12.08.8400", "novidade 93 e a mais recente, na versao 8300");
const nov74 = NOVIDADES.find((n) => n.id === 74);
ok(!/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov74.x), "novidade 74 em linguagem simples, sem jargao");

// ---------- Navegacao podada ----------
ok(fonte.includes('abas: [["hoje", "Conversa"], ["guia", "Guia & Tour"]]'), "grupo Hoje sem Resumo do dia e sem Pedidos");
ok(!fonte.includes('["motor", "Resumo do dia"], ["pedir", "Pedidos"]'), "abas duplicadas fora da navegacao");
ok(fonte.includes('{tab === "motor" && null}'), "Motor classico fora da superficie");

// ---------- Home: decisoes logo abaixo dos leads ----------
const posLeads = fonte.indexOf("<LeadsQuentesFrios d={d} irPara={irPara} />");
const posPainel = fonte.indexOf("<PainelHoje d={d} rec={rec} irPara={irPara} setD={setD} />", posLeads);
const posChat = fonte.indexOf("<ChatElite", posLeads);
ok(posLeads > 0 && posPainel > posLeads && posChat > posPainel, "ordem da home: leads, decisoes, conversa");
ok(fonte.includes("Precisa da sua decisão"), "bloco de decisoes com aprovacao em um toque presente");
const homeIni = fonte.indexOf('{tab === "hoje" && <>');
const homeFim = fonte.indexOf('{(tab === "motor" || tab === "pedir")', homeIni);
const home = fonte.slice(homeIni, homeFim);
ok(!home.includes("<FilaAcaoDia"), "Fila de Acao duplicada fora da home");
ok(!home.includes("<CartaoFuncionalidades"), "cartao de Funcionalidades duplicado fora da home");
ok(home.includes("<FechamentoDia"), "fechamento do dia visivel na home");
const maisIni = home.indexOf("Mais do seu dia");
const mais = home.slice(maisIni, home.indexOf("</details>", maisIni));
const blocosMais = (mais.match(/<[A-Z][A-Za-z]+ /g) || []).length;
ok(blocosMais <= 6, "Mais do seu dia enxuto (" + blocosMais + " blocos)");

// ---------- Cabecalho limpo e sino unico ----------
ok(!fonte.includes("Core de IA Ativo"), "selo de bastidor fora do cabecalho");
ok(fonte.includes("Sistema ativo"), "selo em linguagem de cliente");
ok(!fonte.includes(">Motor de Governança & Neurovendas<"), "subtitulo de bastidor fora das telas");
ok((fonte.match(/aria-label=\{demo \? "Avisos" : "Novidades e avisos"\}/g) || []).length === 1, "um sino so para novidades e avisos");
ok(!fonte.includes('aria-label="Notificações"'), "segundo sino removido");
ok(fonte.includes("Avisos do seu negócio"), "avisos do negocio dentro do sino unico");

// ---------- Codigo do cartao de integracao ----------
ok(fonte.includes("elite_cfg_leads_"), "codigo confirmado guardado no aparelho por e-mail");
ok(fonte.includes("buscar(vez + 1)"), "novas tentativas automaticas ao buscar o codigo");
ok(fonte.includes("20000"), "espera maior antes de desistir da confirmacao");
ok(handler.includes("Promise.race"), "config do servidor nao espera a leitura dos eventos");
ok(handler.includes("tokenConta(email, canal, segredo)"), "config continua devolvendo o codigo da conta");

// ---------- Tour atualizado ----------
ok(fonte.includes("Suas duas respostas no topo") && fonte.includes("aprovações esperando você"), "tour descreve a nova ordem da tela inicial");

console.log(falhas === 0 ? "\nPR65: TODOS OS TESTES PASSARAM" : "\nPR65: " + falhas + " FALHA(S)");
process.exit(falhas ? 1 : 0);
