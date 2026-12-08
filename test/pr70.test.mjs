// PR70 (6300): origem dos leads e das vendas no painel.
// Uma lista só de origens em linguagem simples, usada no cadastro
// do lead, no registro da venda e no painel "De onde vieram".
// Origem nunca é inventada: sem informação, o registro fica sem
// origem registrada até a pessoa classificar. Lead de integração
// nasce classificado pelo canal real. Registro antigo só ganha
// origem quando a pessoa classifica.
import { readFileSync } from "node:fs";
const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Versão e Novidade 78 ----------
ok(index.includes('content="2026.12.08.8300"'), "versão 6300 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8300"'), "cache do SW na versão 6300");
ok(index.includes("/elite-app-8300.js") && index.includes("/elite-estilos-8300.css") && index.includes("/elite-react-8300.js"), "shell aponta para o pacote 6300");
const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
const nov78 = NOVIDADES.find((n) => n.id === 78);
ok(nov78 && nov78.v === "2026.12.08.6300", "novidade 78 na versão 6300");
ok(nov78 && !/token|webhook|\bapi\b|cache|deploy|servidor|backend/i.test(nov78.x), "novidade 78 em linguagem simples, sem jargão");
ok(nov78 && nov78.x.includes("De onde vieram") && nov78.x.includes("um toque"), "novidade 78 anuncia o painel e o toque para classificar");
ok(fonte.includes("De onde vieram seus clientes") && fonte.includes("Cada origem do mês"), "tour atualizado com o painel de origens");
ok(fonte.includes('aria-label="Acesso de governança"') && fonte.includes("Governança ativa"), "botão Governança intacto no topo");

// ---------- Taxonomia e funções puras ----------
const iniOrig = fonte.indexOf("const ORIGENS = [");
const fimOrig = fonte.indexOf("// Escolha de origem em um toque");
const H = eval(fonte.slice(iniOrig, fimOrig) + "; ({ ORIGENS, SEM_ORIGEM, origemDoRegistro, origemDoCanalCaixa, origensDoMes })");
ok(JSON.stringify(H.ORIGENS) === JSON.stringify(["Instagram", "Anúncio no Instagram/Facebook", "Google", "Anúncio no Google", "TikTok", "Anúncio no TikTok", "WhatsApp", "Indicação", "Passante", "Site", "CRM", "Outro"]), "taxonomia única com as 12 origens em linguagem simples");
ok(H.SEM_ORIGEM === "Sem origem registrada", "rótulo de sem origem registrada");

const casos = [
  ["", ""], ["   ", ""], ["Indicação", "Indicação"], ["indicação de cliente", "Indicação"],
  ["whatsapp", "WhatsApp"], ["WhatsApp", "WhatsApp"], ["instagram", "Instagram"],
  ["Anúncio Meta", "Anúncio no Instagram/Facebook"], ["Meta (importado)", "Anúncio no Instagram/Facebook"],
  ["Anúncio no Google", "Anúncio no Google"], ["anúncio tiktok", "Anúncio no TikTok"],
  ["google", "Google"], ["Avaliação do Google", "Google"],
  ["Agendamento público", "Site"], ["Página de agendamento", "Site"],
  ["bolten", "CRM"], ["CRM (WhatsApp)", "WhatsApp"], ["facebook", "Facebook"],
  ["passante", "Passante"], ["tiktok", "TikTok"],
  ["Tráfego pago", "Tráfego pago"], ["Busca ativa", "Busca ativa"], ["Demonstração", "Demonstração"],
];
casos.forEach(([entrada, esperado]) => ok(H.origemDoRegistro(entrada) === esperado, "origemDoRegistro(" + JSON.stringify(entrada) + ") = " + JSON.stringify(esperado)));

ok(H.origemDoCanalCaixa("meta") === "Anúncio no Instagram/Facebook", "canal meta nasce anúncio");
ok(H.origemDoCanalCaixa("instagram") === "Instagram", "canal instagram nasce Instagram");
ok(H.origemDoCanalCaixa("whatsapp") === "WhatsApp", "canal whatsapp nasce WhatsApp");
ok(H.origemDoCanalCaixa("google") === "Google", "canal google nasce Google");
ok(H.origemDoCanalCaixa("agendamento") === "Site", "agendamento nasce Site");
ok(H.origemDoCanalCaixa("bolten", "Quero orçamento") === "CRM", "CRM sem conversa indicada nasce CRM");
ok(H.origemDoCanalCaixa("bolten", "Veio de: whatsapp") === "WhatsApp", "CRM com conversa de WhatsApp indicada nasce WhatsApp");
ok(H.origemDoCanalCaixa("desconhecido") === "", "canal desconhecido nasce sem origem, sem inventar");

// ---------- Números por origem conferidos ----------
const dados = {
  leads: [
    { id: 1, nome: "L1", data: "2026-12-02", origem: "Indicação" },
    { id: 2, nome: "L2", data: "2026-12-03", origem: "Indicação" },
    { id: 3, nome: "L3", data: "2026-12-04", origem: "indicação" },
    { id: 4, nome: "L4", data: "2026-12-02", origem: "Anúncio no Google" },
    { id: 5, nome: "L5", data: "2026-12-05", origem: "Anúncio no Google" },
    { id: 6, nome: "L6", data: "2026-12-06", origem: "" },
    { id: 7, nome: "L7", data: "2026-11-20", origem: "Instagram" },
  ],
  vendas: [
    { id: 1, nome: "V1", data: "2026-12-03", valor: 1000, status: "Fechada", origem: "Indicação" },
    { id: 2, nome: "V2", data: "2026-12-04", valor: 500, status: "Fechada", origem: "Anúncio no Google" },
    { id: 3, nome: "V3", data: "2026-12-05", valor: 700, status: "Fechada", origem: "Anúncio no Google" },
    { id: 4, nome: "V4", data: "2026-12-06", valor: 300, status: "Fechada", origem: "" },
    { id: 5, nome: "V5", data: "2026-12-07", valor: 900, status: "Perdida", origem: "Indicação" },
    { id: 6, nome: "V6", data: "2026-11-15", valor: 400, status: "Fechada", origem: "Instagram" },
  ],
};
const r = H.origensDoMes(dados, "2026-12-08");
const porOrigem = Object.fromEntries(r.grupos.map(g => [g.origem, g]));
ok(r.grupos.length === 3, "só aparecem origens com lead ou venda no mês (3 grupos)");
ok(!porOrigem["Instagram"] && !porOrigem["TikTok"] && !porOrigem["WhatsApp"], "origem zerada no mês não aparece");
ok(porOrigem["Indicação"] && porOrigem["Indicação"].leads === 3 && porOrigem["Indicação"].vendas === 1 && porOrigem["Indicação"].valor === 1000 && porOrigem["Indicação"].conversao === 33, "Indicação: 3 leads, 1 venda, R$ 1.000, conversão 33%");
ok(porOrigem["Anúncio no Google"] && porOrigem["Anúncio no Google"].leads === 2 && porOrigem["Anúncio no Google"].vendas === 2 && porOrigem["Anúncio no Google"].valor === 1200 && porOrigem["Anúncio no Google"].conversao === 100, "Anúncio no Google: 2 leads, 2 vendas, R$ 1.200, conversão 100%");
ok(porOrigem["Sem origem registrada"] && porOrigem["Sem origem registrada"].leads === 1 && porOrigem["Sem origem registrada"].vendas === 1 && porOrigem["Sem origem registrada"].valor === 300, "sem origem registrada agrupa quem falta classificar");
ok(r.grupos[0].origem === "Anúncio no Google" && r.grupos[r.grupos.length - 1].origem === "Sem origem registrada", "ordem: quem vende mais primeiro, sem origem por último");
ok(r.temClassificado === true && r.temMovimento === true, "com classificação, o painel mostra os quadradinhos");

const nova = H.origensDoMes({ leads: [], vendas: [] }, "2026-12-08");
ok(nova.grupos.length === 0 && nova.temClassificado === false && nova.temMovimento === false, "conta nova: nenhum grupo, painel guiado");
const soSem = H.origensDoMes({ leads: [{ id: 1, data: "2026-12-02", origem: "" }], vendas: [] }, "2026-12-08");
ok(soSem.temClassificado === false && soSem.temMovimento === true && soSem.grupos.length === 1, "só sem origem: movimento existe, falta classificar");
const cap = H.origensDoMes({ leads: [{ id: 1, data: "2026-12-02", origem: "Site" }], vendas: [{ id: 1, data: "2026-12-03", valor: 100, status: "Fechada", origem: "Site" }, { id: 2, data: "2026-12-04", valor: 100, status: "Fechada", origem: "Site" }] }, "2026-12-08");
ok(cap.grupos[0].conversao === 100, "conversão nunca passa de 100%");
const semLead = H.origensDoMes({ leads: [], vendas: [{ id: 1, data: "2026-12-03", valor: 100, status: "Fechada", origem: "Passante" }] }, "2026-12-08");
ok(semLead.grupos[0].conversao === null && semLead.grupos[0].vendas === 1, "venda sem lead: conversão não é inventada");

// ---------- Ligações na tela ----------
ok(fonte.includes("function OrigensDoMes(") && fonte.includes('id="sec-origens-mes"'), "seção De onde vieram existe");
ok((fonte.match(/<OrigensDoMes /g) || []).length === 2, "painel de origens nas duas telas iniciais");
ok(fonte.includes("aoAbrirOrigem={(o) => { setOrigemFiltro(o); irPara(\"leads\"); }}"), "toque no quadradinho abre os leads da origem");
ok(fonte.includes("origemFiltro={origemFiltro}"), "Leads recebe o filtro de origem");
ok(fonte.includes("<EscolhaOrigem valor={f.origem} onEscolher={(o) => setF({ ...f, origem: o })} />"), "cadastro de lead com botões de origem");
ok(fonte.includes("origem: f.origem || \"\""), "lead novo guarda a origem escolhida");
ok(fonte.includes("function ClassificarOrigemLead(") && fonte.includes("Sem origem registrada"), "cartão do lead classifica com um toque");
ok(fonte.includes('useState({ nome: "", serv: "", valor: "", origem: "", pag: PAGTOS[0], data: "" })'), "venda nasce sem origem inventada");
ok(fonte.includes("<EscolhaOrigem valor={f.origem} onEscolher={(o) => setF({ ...f, origem: o })} />"), "registro de venda com botões de origem");
ok(fonte.includes("origem: convOrigem || origemDoRegistro(conv.origem) || \"\""), "venda convertida carrega a origem do lead");
ok(fonte.includes("origemDoCanalCaixa(it.canal, it.texto)"), "lead de integração nasce classificado pelo canal");
ok(fonte.includes("ocultar ? \"valores ocultos\""), "valor por origem respeita o olho de ocultar");
ok(fonte.includes("origemDoRegistro(v.origem) || SEM_ORIGEM"), "números por origem leem a origem sem alterar registros");

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTudo verde");
process.exit(falhas ? 1 : 0);
