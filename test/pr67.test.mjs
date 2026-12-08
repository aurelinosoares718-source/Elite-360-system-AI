// PR67 (6000): sistema visual do Elite 360 aplicado.
// DESIGN.md no repo com tokens, componentes e regras de movimento.
// Indice de rotina em Conteudo e Crescimento (achar a funcao pelo
// nome do trabalho), Leads guiado por etapa com sinal em uma frase
// no cartao, microinteracoes originais leves (confirmacao, estado
// vazio, carregamento) com reserva estatica e movimento reduzido,
// rolagem suave com destaque de secao. Nada de funcionalidade boa
// removida: numeros no topo, aprovacao em um toque e Governanca
// visivel continuam.
import { readFileSync, existsSync } from "node:fs";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Versao e Novidade 75 ----------
ok(index.includes('content="2026.12.08.8400"'), "versao 6000 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8400"'), "cache do SW na versao 6000");
ok(index.includes("/elite-app-8400.js") && index.includes("/elite-estilos-8400.css") && index.includes("/elite-react-8400.js"), "shell aponta para o pacote 6000");
const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
const maisRecente = NOVIDADES.slice().sort((a, b) => b.id - a.id)[0];
ok(maisRecente.id === 100 && maisRecente.v === "2026.12.08.8400", "novidade 93 e a mais recente, na versao 8300");
const nov75 = NOVIDADES.find((n) => n.id === 75);
ok(!/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov75.x), "novidade 75 em linguagem simples, sem jargao");
ok(nov75.x.includes("nome do trabalho") && nov75.x.includes("respondeu há 2h"), "novidade 75 anuncia indice de rotina e sinal do lead");

// ---------- DESIGN.md ----------
ok(existsSync("DESIGN.md"), "DESIGN.md existe no repo");
const design = readFileSync("DESIGN.md", "utf8");
ok(design.includes("#D6BB6C") && design.includes("--elite-bg") && design.includes("--elite-gold"), "DESIGN.md com tokens preto e dourado");
ok(design.includes("prefers-reduced-motion") && design.includes("movimento reduzido"), "DESIGN.md com regra de movimento reduzido");
ok(design.includes("Estado vazio") && design.includes("Confirmação") && design.includes("Carregamento"), "DESIGN.md com estados vazio, confirmacao e carregamento");
ok(design.includes("Índice de rotina") && design.includes("Trilha de etapa"), "DESIGN.md com indice de rotina e trilha de etapa");
ok(design.includes("Não faça") && design.includes("Governança fica visível no topo"), "DESIGN.md com do/don't e Governanca no topo");
ok(design.includes("44px"), "DESIGN.md com toque minimo de 44px");

// ---------- CSS do sistema visual ----------
ok(index.includes("--elite-gold:#D6BB6C") && index.includes(".elite-sinal") && index.includes(".confirmacao-ok"), "CSS com tokens e sinal do cartao");
ok(index.includes("@keyframes eliteCheck") && index.includes("@keyframes elitePonto") && index.includes("@keyframes eliteOrbita"), "microinteracoes originais em CSS");
ok(index.includes(".confirmacao-ok .marca{stroke-dashoffset:0}") && index.includes("prefers-reduced-motion:reduce"), "reserva estatica com movimento reduzido");
ok(index.includes(".secao-destacada") && index.includes(".trilha-etapa"), "destaque de secao e trilha de etapa no CSS");

// ---------- Indice de rotina ----------
ok(fonte.includes("function IndiceRotina") && fonte.includes("ROTINA_CONTEUDO") && fonte.includes("ROTINA_CRESCIMENTO"), "indice de rotina definido para as duas abas");
ok(fonte.includes('grupos={ROTINA_CONTEUDO}') && fonte.includes('grupos={ROTINA_CRESCIMENTO}'), "indice aplicado em Conteudo e Crescimento");
ok(fonte.includes("Buscar pelo nome do trabalho") && fonte.includes("O que você quer fazer?"), "busca pelo nome do trabalho");
ok(fonte.includes("function rolarParaSecaoElite") && fonte.includes("secao-destacada"), "rolagem com destaque da secao");
ok(fonte.includes('matchMedia("(prefers-reduced-motion: reduce)")'), "rolagem respeita movimento reduzido");
const idsRotina = [...fonte.matchAll(/\["(sec-[a-z0-9-]+)", "/g)].map(m => m[1]);
const idsUnicos = [...new Set(idsRotina)];
ok(idsUnicos.length >= 30, "indice cobre 30+ ferramentas (" + idsUnicos.length + ")");
const faltando = idsUnicos.filter(id => !fonte.includes('id="' + id + '"'));
ok(faltando.length === 0, "toda ferramenta do indice existe na tela" + (faltando.length ? " (faltando: " + faltando.join(", ") + ")" : ""));

// ---------- Leads guiado por etapa ----------
ok(fonte.includes("ETAPAS_GUIADAS_LEAD") && fonte.includes("function etapaGuiadaLead") && fonte.includes("function sinalLead"), "etapa guiada e sinal do lead definidos");
ok(fonte.includes("Seu funil por etapa") && fonte.includes("filtroEtapa"), "funil por etapa com filtro em um toque");
ok(fonte.includes("function TrilhaEtapaLead") && fonte.includes("Para avançar:"), "trilha com o que falta para avancar");
ok(fonte.includes('className="elite-sinal" data-tom={sinal.tom}'), "sinal em uma frase no cartao do lead");
ok(fonte.includes("sinalLead(it.lead, d && d.inbox)"), "sinal tambem nos leads da tela inicial");

// ---------- Microinteracoes aplicadas ----------
ok(fonte.includes("function ConfirmacaoOk") && fonte.includes("<ConfirmacaoOk texto=\"Feito\" />"), "confirmacao visual na aprovacao");
ok(fonte.includes("function EstadoVazioElite") && fonte.includes("Tudo decidido") && fonte.includes("Nenhum lead ainda"), "estados vazios com caminho");
ok(fonte.includes("function CarregandoElite") && fonte.includes("Escrevendo..."), "carregamento com texto do que acontece");

// ---------- Nada de bom removido ----------
ok(fonte.includes('aria-label="Acesso de governança"') && fonte.includes('rec || !temGov ? "Governança" : "Governança ativa"'), "Governanca visivel no topo mantida");
ok(fonte.includes("Precisa da sua decisão"), "home podada mantida");
ok((fonte.match(/aria-label=\{demo \? "Avisos" : "Novidades e avisos"\}/g) || []).length === 1, "sino unico mantido");
ok(fonte.includes("Ache pelo trabalho, não pela aba"), "tour atualizado com o indice de rotina");
ok(fonte.includes("passoNovidadeTour()"), "tour com passo vivo da novidade mantido");

// ---------- Comportamento: etapa e sinal ----------
function trecho(a, b) { const i = fonte.indexOf(a); const j = fonte.indexOf(b, i); if (i < 0 || j < 0) throw new Error("trecho nao encontrado: " + a); return fonte.slice(i, j); }
const chunk = trecho("const diasDesde", "function indiceSaude");
const api = new Function("const hojeISO = () => '2026-12-08';\n" + chunk + "\nreturn { etapaGuiadaLead, sinalLead, tempoCurtoDesde };")();
const AGORA = new Date("2026-12-08T15:00:00").getTime();
const s1 = api.sinalLead({ id: 1, nome: "Maria", data: "2026-12-08", msg: "" }, [{ id: 9, leadId: 1, quando: new Date(AGORA - 2 * 3600000).toISOString(), lido: false }], AGORA);
ok(s1.txt === "respondeu há 2h" && s1.tom === "atencao", "sinal: respondeu ha 2h pede atendimento");
const s2 = api.sinalLead({ id: 2, nome: "Joao", data: "2026-12-02", msg: "" }, [], AGORA);
ok(s2.txt.includes("esfriando"), "sinal: 6 dias sem contato esfria");
const s3 = api.sinalLead({ id: 3, nome: "Ana", data: "2026-12-07", msg: "", proxAcao: "Ligar", proxAcaoData: "2026-12-05" }, [], AGORA);
ok(s3.txt === "aguardando você" && s3.tom === "alerta", "sinal: prazo vencido aguarda voce");
const s4 = api.sinalLead({ id: 4, nome: "Pedro", data: "2026-12-08", msg: "", etapa: "Aguardando Pix" }, [], AGORA);
ok(s4.txt === "aguardando pagamento", "sinal: aguardando pagamento");
ok(api.etapaGuiadaLead({ data: "2026-12-08", msg: "" }, "2026-12-08").id === "novo", "etapa: contato de hoje e Novo");
ok(api.etapaGuiadaLead({ data: "2026-12-07", msg: "quanto custa?" }, "2026-12-08").id === "proposta", "etapa: pediu preco vai para Proposta");
ok(api.etapaGuiadaLead({ data: "2026-12-06", msg: "", pensarEm: "2026-12-06" }, "2026-12-08").id === "decisao", "etapa: pediu para pensar vai para Decisao");
ok(api.etapaGuiadaLead({ data: "2026-12-01", convertido: true }, "2026-12-08").id === "fechado", "etapa: convertido e Fechado");
ok(api.etapaGuiadaLead({ data: "2026-12-08", etapaGuiada: "proposta" }, "2026-12-08").id === "proposta", "etapa: avanco manual de um toque vale");

console.log(falhas === 0 ? "\nPR67: TODOS OS TESTES PASSARAM" : "\nPR67: " + falhas + " FALHA(S)");
process.exit(falhas ? 1 : 0);
