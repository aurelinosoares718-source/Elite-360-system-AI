// PR86 (8300): identidade dourado rico #D6BB6C com gradiente metalico
// + as duas respostas do dono gigantes na home (quanto falta vender com
// projecao, quem precisa de retorno com tempo de espera), todo numero
// abrindo a lista por tras dele e painel do time com custo do mes por
// agente e resumo de movimento. Base: pesquisa de conversao de
// 2026-12-08 (RD, Kommo, Clint). Estrutura e visual apenas.
import { readFileSync } from "node:fs";

let falhas = 0;
const ok = (c, m) => { if (!c) { falhas++; console.log("FALHOU:", m); } else console.log("ok:", m); };

const fonte = readFileSync("app-fonte.jsx", "utf8");
const html = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
const design = readFileSync("DESIGN.md", "utf8");

// ---------- Identidade: tokens ----------
ok(html.includes("--elite-gold:#D6BB6C") && html.includes("--elite-gold-2:#DAC16D") && html.includes("--elite-gold-deep:#C9A959"), "tokens do dourado rico no shell");
ok(html.includes("--elite-bg:#000000") && html.includes('name="theme-color" content="#000000"'), "preto puro no fundo e no tema");
ok(html.includes("--elite-grad-ouro:linear-gradient(135deg,#DAC16D 0%,#D6BB6C 45%,#C9A959 100%)"), "gradiente metalico definido");
for (const cls of [".elite-ouro-texto", ".elite-regua-ouro", ".elite-titulo-secao", ".elite-moldura-ouro"]) ok(html.includes(cls), "classe da identidade: " + cls);
ok(!fonte.includes("#D4AF37"), "dourado antigo fora da fonte");
const c5 = (fonte.match(/#C5AD72/g) || []).length;
ok(c5 === 2 && fonte.includes('paleta: ["#101418", "#C5AD72"]') && fonte.includes('paleta: ["#134E4A", "#C5AD72"]'), "C5AD72 aposentado (so resta nas paletas de site do cliente)");
ok(fonte.includes("from-[#DAC16D] to-[#C9A959]"), "botoes principais com gradiente metalico");
ok(design.includes("#D6BB6C") && design.includes("aposentado"), "DESIGN.md registra o dourado rico e a aposentadoria do antigo");
ok(html.includes('content="2026.12.08.8400"') && sw.includes('const CACHE_ATUAL = "elite360-app-8400"'), "versao 8300 no shell e no cache");

// ---------- Harness ----------
const { transformSync } = await import("@babel/core");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);
const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
g.window = g;
const React = {
  Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
  useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
  useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
  __slots: [], __i: 0,
};
new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + "\nwindow.__t = { respostasDoDono, custoMovimentoAgente, movimentoDoTime, NumerosDoDia, SalaDoTime, Secao, Bloco, dadosDemo, NOVIDADES, TOUR };")(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
const api = g.__t;

// Coleta textos e classes de uma arvore renderizada
function coletar(no, acc = { textos: [], classes: [], rotulos: [] }) {
  if (no === null || no === undefined || no === false) return acc;
  if (typeof no === "string" || typeof no === "number") { acc.textos.push(String(no)); return acc; }
  if (Array.isArray(no)) { no.forEach(x => coletar(x, acc)); return acc; }
  if (typeof no === "object") {
    if (no.props && no.props.className) acc.classes.push(String(no.props.className));
    if (no.props && no.props["aria-label"]) acc.rotulos.push(String(no.props["aria-label"]));
    coletar(no.filhos || [], acc);
  }
  return acc;
}
const render = (el) => coletar(el);

// ---------- respostasDoDono: matematica ----------
const HOJE = new Date();
const iso = (d) => { const x = new Date(HOJE.getFullYear(), HOJE.getMonth(), HOJE.getDate() - d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
const hojeISO = iso(0);
const diaMes = Number(hojeISO.slice(8, 10));
const diasNoMes = new Date(HOJE.getFullYear(), HOJE.getMonth() + 1, 0).getDate();

const dados = {
  perfil: { meta: 10000 },
  vendas: [
    { id: 1, status: "Fechada", data: hojeISO, valor: 1000 },
    { id: 2, status: "Fechada", data: hojeISO, valor: 500 },
    { id: 3, status: "Perdida", data: hojeISO, valor: 9999 },
  ],
  leads: [
    { id: 11, nome: "Antigo", data: iso(4), msg: "quanto custa?", convertido: false },
    { id: 12, nome: "Novo", data: hojeISO, msg: "quero agendar uma avaliacao", convertido: false },
    { id: 13, nome: "Oracao", data: iso(6), msg: "Bom dia! Que Deus abençoe o seu dia. Amém.", convertido: false },
    { id: 14, nome: "Fechado", data: iso(9), msg: "quanto custa?", convertido: true },
  ],
  inbox: [],
};
const r = api.respostasDoDono(dados, hojeISO, Date.now());
ok(r.receita === 1500, "receita do mes so das fechadas: " + r.receita);
ok(r.falta === 8500, "quanto falta vender: " + r.falta);
const projEsp = Math.round((1500 / Math.max(1, diaMes)) * diasNoMes * 100) / 100;
ok(r.projecao === projEsp, "projecao no ritmo de hoje: " + r.projecao + " (esperado " + projEsp + ")");
const porDiaEsp = Math.round((8500 / Math.max(1, diasNoMes - diaMes + 1)) * 100) / 100;
ok(r.porDia === porDiaEsp, "falta por dia: " + r.porDia);
ok(r.fraseProjecao.includes("No ritmo de hoje, você fecha o mês em") && r.fraseProjecao.includes("por dia para bater a meta"), "frase de projecao em linguagem de dono: " + r.fraseProjecao);
ok(r.qtdEsperando === 2 && r.esperando[0].nome === "Antigo", "fila de retorno: social e convertido fora, mais antiga primeiro");
ok(/há 4 dias/.test(r.esperaTxt), "relogio de espera da mais antiga: " + r.esperaTxt);

const semMeta = api.respostasDoDono({ perfil: {}, vendas: [], leads: [], inbox: [] }, hojeISO, Date.now());
ok(semMeta.meta === 0 && semMeta.fraseProjecao === "" && semMeta.qtdEsperando === 0, "sem meta e sem fila: sem numero inventado");
const metaBatida = api.respostasDoDono({ perfil: { meta: 1000 }, vendas: [{ id: 1, status: "Fechada", data: hojeISO, valor: 1500 }], leads: [], inbox: [] }, hojeISO, Date.now());
ok(metaBatida.falta === 0 && /Meta do mês batida/.test(metaBatida.fraseProjecao), "meta batida reconhecida");

// ---------- custo e movimento do time ----------
const dadosTime = {
  agentes: {
    orcamento: { conteudo: { teto: 120, usado: 7, mes: hojeISO.slice(0, 7) } },
    aprovacoes: [
      { id: "a1", agente: "conteudo", estado: "pendente", criadoEm: hojeISO, custoUSD: 0.02 },
      { id: "a2", agente: "conteudo", estado: "aprovada", criadoEm: hojeISO, custoUSD: 0.03 },
      { id: "a3", agente: "leads", estado: "pendente", criadoEm: hojeISO },
    ],
    tarefas: [{ id: "t1", agente: "conteudo", criadoEm: hojeISO, estado: "concluida", fontes: ["registros"], fatos: ["x"] }],
  },
};
const cm = api.custoMovimentoAgente(dadosTime, "conteudo", hojeISO);
ok(cm.acoesUsadas === 7 && cm.acoesTeto === 120 && cm.preparadas === 2 && cm.pendentes === 1 && Math.abs(cm.custoUSD - 0.05) < 1e-9, "custo do mes por agente: " + JSON.stringify(cm));
const mv = api.movimentoDoTime(dadosTime, hojeISO);
ok(mv.pendentes === 2 && /Nada saiu sem você aprovar/.test(mv.frase), "resumo de movimento com aprovacao: " + mv.frase);

// ---------- Render: home com as duas respostas ----------
const destinos = [];
const home = render(api.NumerosDoDia({ d: dados, rec: false, irPara: (t) => destinos.push(t), setD: () => {}, valoresProtegidos: false }));
const txtHome = home.textos.join(" | ");
ok(txtHome.includes("Quanto falta vender") && txtHome.includes("Quem precisa de retorno"), "duas respostas gigantes na home");
ok(txtHome.includes("No ritmo de hoje, você fecha o mês em"), "linha de projecao na home");
ok(txtHome.includes("Antigo") && /espera há 4 dias/.test(txtHome), "lista de espera clicavel com relogio");
ok(home.classes.some(c => c.includes("elite-moldura-ouro")) && home.classes.some(c => c.includes("elite-titulo-secao")), "moldura e traco dourado na home");
ok(home.rotulos.includes("Ver as vendas por trás da meta") && home.rotulos.includes("Ver quem precisa de retorno"), "numeros gigantes abrem a lista");
ok(home.rotulos.some(x => x.startsWith("Ver a lista:")), "cartoes de numero abrem a lista por tras deles");

// ---------- Render: visita de demonstracao (prova de visitante) ----------
const demo = api.dadosDemo(hojeISO);
const homeDemo = render(api.NumerosDoDia({ d: demo, rec: false, irPara: () => {}, setD: () => {}, valoresProtegidos: false }));
const txtDemo = homeDemo.textos.join(" | ");
ok(txtDemo.includes("Quanto falta vender") && txtDemo.includes("No ritmo de hoje"), "demonstracao mostra as duas respostas com os dados de exemplo");

// ---------- Render: sala do time ----------
React.__i = 0; React.__slots = [];
const sala = render(api.SalaDoTime({ d: dadosTime, setD: () => {}, irPara: () => {}, compacto: false }));
const txtSala = sala.textos.join(" | ");
ok(txtSala.includes("Movimento de hoje:") && txtSala.includes("Neste mês: preparou"), "sala do time com movimento e custo por agente");
ok(sala.classes.some(c => c.includes("elite-moldura-ouro")), "moldura dourada na sala do time");

// ---------- Secao e Bloco ----------
const sec = render(api.Secao({ titulo: "Teste", editando: false, onEdit: () => {}, onSave: () => {}, onCancel: () => {}, view: null, children: null }));
ok(sec.classes.some(c => c.includes("elite-titulo-secao")) && sec.classes.some(c => c.includes("elite-moldura-ouro")), "Secao com traco e moldura");
const blo = render(api.Bloco({ titulo: "Teste", texto: "", extra: "", children: null }));
ok(blo.classes.some(c => c.includes("elite-titulo-secao")) && blo.classes.some(c => c.includes("elite-moldura-ouro")), "Bloco com traco e moldura");

// ---------- Novidade e tour ----------
const nov94 = api.NOVIDADES.find(n => n.id === 94);
ok(nov94 && nov94.v === "2026.12.08.8000" && !/token|webhook|api|cache|deploy|—/i.test(nov94.x), "novidade 94 em linguagem simples, sem jargao nem travessao");
ok(api.TOUR[0].x.includes("quanto falta vender"), "tour atualizado com as duas respostas");

console.log(falhas === 0 ? "\nPR86 OK" : "\nPR86 FALHAS: " + falhas);
process.exit(falhas ? 1 : 0);
