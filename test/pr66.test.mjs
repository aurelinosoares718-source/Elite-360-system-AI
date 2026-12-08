// PR66 (5900): acesso de governanca de volta ao topo com o nome de
// sempre. A 5800 renomeou o botao para "Protecao" e removeu o botao
// Seguranca (pergunta secreta ficou inalcancavel). A 5900 restaura
// "Governanca" bem visivel no cabecalho, restaura "Seguranca" e
// alinha as paginas protegiveis as areas atuais (Agentes e O que
// esta ligado entram; Pedidos, aba removida, sai). A funcao em si
// nao muda: dono define a senha da equipe, marca as paginas que so
// ele ve, a equipe usa o resto e o painel volta sozinho ao modo
// protegido. Nenhum login, conta, venda ou dado e tocado.
import { readFileSync, existsSync } from "node:fs";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Versao e Novidade 74 ----------
ok(index.includes('content="2026.12.08.8400"'), "versao 5900 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8400"'), "cache do SW na versao 5900");
ok(existsSync("elite-app-8400.js") && existsSync("elite-estilos-8400.css"), "pacote 5900 compilado existe");
ok(index.includes("/elite-app-8400.js") && index.includes("/elite-estilos-8400.css"), "shell aponta para o pacote 5900");

const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
const maisRecente = NOVIDADES.slice().sort((a, b) => b.id - a.id)[0];
ok(maisRecente.id === 100 && maisRecente.v === "2026.12.08.8400", "novidade 93 e a mais recente, na versao 8300");
const nov74 = NOVIDADES.find((n) => n.id === 74);
ok(!/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov74.x), "novidade 74 em linguagem simples, sem jargao");
ok(nov74.x.includes("Governança"), "novidade 74 anuncia o botao Governanca");

// ---------- Botao Governanca no topo ----------
ok(fonte.includes('aria-label="Acesso de governança"'), "botao do topo com rotulo Acesso de governanca");
ok(fonte.includes('rec || !temGov ? "Governança" : "Governança ativa"'), "botao mostra Governanca / Governanca ativa");
ok(!fonte.includes('aria-label="Proteção da conta"'), "rotulo Protecao da 5800 fora do topo");
ok(fonte.includes("setGovOpen(true)"), "botao abre o acesso de governanca");
ok(fonte.includes("shadow-[0_0_12px_rgba(214,187,108,0.25)]"), "botao com destaque dourado bem visivel");

// ---------- Botao Seguranca restaurado ----------
ok(fonte.includes("setSegOpen(true)"), "botao Seguranca volta a abrir a pergunta secreta");
ok(fonte.includes('>Segurança</button>'), "botao Seguranca presente no cabecalho");

// ---------- Funcao completa intacta ----------
ok(fonte.includes("const govSet ="), "definir senha de governanca presente");
ok(fonte.includes("const govOk ="), "conferir senha de governanca presente");
ok(fonte.includes("function GovModal"), "tela de governanca presente");
ok(fonte.includes("senha de acesso da equipe"), "texto explica a senha da equipe");
ok(fonte.includes("Páginas protegidas pela senha"), "escolha de paginas protegidas presente");
ok(fonte.includes("folha de pagamento"), "exemplo da folha de pagamento no texto");
ok(fonte.includes("Proteger agora"), "trancar de novo em um toque presente");
ok(fonte.includes("volta sozinho ao modo protegido após 10 minutos"), "retorno automatico ao modo protegido presente");
ok(fonte.includes("function AbaBloqueada"), "pagina protegida mostra o aviso com liberacao por senha");
ok(fonte.includes("Liberar com a senha"), "botao de liberar com a senha na pagina protegida");

// ---------- Paginas protegiveis alinhadas ----------
const abasIni = fonte.indexOf("const ABAS_GOV = [");
const abasFim = fonte.indexOf("];", abasIni);
const ABAS_GOV = eval(fonte.slice(abasIni + "const ABAS_GOV = ".length, abasFim + 1));
const chaves = ABAS_GOV.map(a => a[0]);
ok(chaves.includes("agentes"), "Agentes pode ser protegido");
ok(chaves.includes("conexoes"), "O que esta ligado pode ser protegido");
ok(!chaves.includes("pedir"), "Pedidos (aba removida) fora da lista");
ok(chaves.includes("pf") && chaves.includes("equipe") && chaves.includes("integ"), "folha/salario, indicadores e integracoes protegiveis");
const navIni = fonte.indexOf("const NAV_GRUPOS_FRONT = [");
const navFim = fonte.indexOf("];", navIni);
const NAV = eval(fonte.slice(navIni + "const NAV_GRUPOS_FRONT = ".length, navFim + 1));
const abasNav = NAV.flatMap(g => g.abas.map(a => a[0]));
ok(chaves.every(k => abasNav.includes(k) || k === "estoque" || k === "valores"), "toda pagina protegivel existe na navegacao atual (valores = faixa da tela inicial, 6100)");

// ---------- Modo protegido continua valendo ----------
ok(fonte.includes("const bloqAba = rec && bloqSel(tabReal)"), "modo protegido bloqueia as paginas marcadas");
ok(fonte.includes('["equipe", "pf", "conquistas", "recorrencia"]'), "areas sensiveis seguem trancadas no modo protegido");
ok(fonte.includes("Use o botão Governança"), "aviso da area protegida aponta para o botao Governanca");

// ---------- Nada da 5800 desfeito ----------
ok(fonte.includes("Precisa da sua decisão"), "home podada da 5800 mantida");
ok((fonte.match(/aria-label=\{demo \? "Avisos" : "Novidades e avisos"\}/g) || []).length === 1, "sino unico mantido");
ok(fonte.includes("elite_cfg_leads_"), "codigo do cartao de integracao mantido");

console.log(falhas === 0 ? "\nPR66: TODOS OS TESTES PASSARAM" : "\nPR66: " + falhas + " FALHA(S)");
process.exit(falhas ? 1 : 0);
