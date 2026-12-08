// PR85 — Demonstração blindada e guiada: SegModal no nível certo,
// dados de exemplo coerentes, guardas de escrita, entrada direta e
// oferta alinhada.
// Roda com: node test/pr85-demo-blindada.test.mjs
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);

let falhas = 0, total = 0;
function ok(cond, nome) { total++; console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
g.window = g;
const React = {
  Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
  useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
  useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
  __slots: [], __i: 0,
};
new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
  window.__t = { dadosDemo, normDados, temperaturaDoLead, calculadoraGovernancaFinanceira, SegModal, DemoGuia, NOVIDADES, hojeISO, normAgentes, classificarLeadsHome, textoAssinatura, TOUR };
`)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
const t = g.__t;
const H = t.hojeISO();

// ---- SegModal acessível (a causa do "Algo travou") ----
eq(typeof t.SegModal, "function", "SegModal existe no nível certo (não derruba a tela)");
eq(typeof t.DemoGuia, "function", "DemoGuia existe (porta guiada da demonstração)");

// ---- dados de exemplo coerentes ----
const dd = t.normDados(t.dadosDemo(H));
const fin = t.calculadoraGovernancaFinanceira(dd, H);
eq(fin.vendasMes, 2, "Painel de Vendas conta 2 vendas fechadas");
eq(fin.receita, 570, "Painel de Vendas soma R$ 570 (igual ao Hoje)");
eq(fin.meta, 8000, "meta de exemplo presente");
ok(fin.margem > 0, "margem calculável das vendas de exemplo");
const mes = H.slice(0, 7);
ok(dd.vendas.every(v => v.status === "Fechada" && String(v.data).slice(0, 7) === mes), "vendas de exemplo fechadas e no mês atual");
const mariana = dd.leads.find(l => l.id === "demo-l1");
eq(t.temperaturaDoLead(mariana, dd.inbox, H).temp, "Quente", "Mariana é lead quente (perguntou preço e horário)");
const fernanda = dd.leads.find(l => l.id === "demo-l3");
ok(t.temperaturaDoLead(fernanda, dd.inbox, H).temp !== "Quente", "Fernanda sem mensagem não é quente");
const pend = t.normAgentes(dd.agentes).aprovacoes.filter(p => p.estado === "pendente");
eq(pend.length, 2, "duas aprovações de exemplo esperando decisão");
const aprovada = t.normAgentes({ aprovacoes: pend.map((p, i) => i === 0 ? { ...p, estado: "aprovada" } : p) }).aprovacoes.filter(p => p.estado === "pendente");
eq(aprovada.length, 1, "contador de aprovações diminui ao aprovar");

// ---- guardas e oferta (fonte) ----
ok(fonte.includes("Crie sua conta para salvar e usar de verdade"), "convite claro ao tentar escrever na demonstração");
ok(fonte.includes('document.dispatchEvent(new CustomEvent("elite-convite"))'), "exportação bloqueada na demonstração");
ok(fonte.includes('get("explorar") === "1"'), "entrada direta por ?explorar=1");
ok(fonte.includes('get("trial") === "convite"'), "trial só por convite");
ok(!fonte.includes("Quero testar 30 dias grátis"), "sem oferta pública de 30 dias grátis competindo");
ok(fonte.includes("assinatura mensal com garantia de 7 dias"), "oferta única alinhada no cadastro");
ok(fonte.includes("O que você liga na sua conta"), "Conexões da demonstração só com benefício");
ok(fonte.includes("const nv = demo ? [] : NOVIDADES.slice(0, 3)"), "demonstração sem Novidades (visitante conhece o sistema, não o histórico)");
ok(fonte.includes('useState(demo ? "explorar" : "hoje")'), "demonstração abre na visita guiada");
ok(!fonte.includes("19,90"), "nenhum preço dentro das telas do sistema");
eq(t.NOVIDADES[0].id, 100, "Novidade 100 registrada");
ok(fonte.includes(">Instalar app</a>") && fonte.includes("href={LINK_RENOVACAO}"), "na demonstração, Instalar app (rótulo simples) vai ao checkout");
ok(fonte.includes("Já sou assinante, entrar"), "caminho discreto para quem já assinou");
ok(fonte.includes("elite_instalacao_vista_"), "passo a passo de instalação no primeiro acesso do assinante");
ok(fonte.includes("Ver o passo a passo completo"), "passo a passo permanente no Guia");
ok(fonte.includes("Visita rápida: ouça cada passo"), "tour da demonstração curto, com voz aceita pelo dono");
ok(t.TOUR.every(p => p.x.length <= 320), "cada passo do tour cabe em poucos segundos de leitura");
ok(fonte.includes("Assinar e guardar meus dados"), "backup na demonstração vira vitrine, sem baixar dados de exemplo");

// ---- lead novo nunca é frio na home ----
const home = t.classificarLeadsHome(dd.leads, dd.inbox, Date.now());
eq(home.totalNovos, 1, "Fernanda aparece como lead novo na home");
ok(!home.frios.some(x => x.id === "demo-l3"), "Fernanda não aparece como fria na home");
eq(home.totalQuentes, 1, "Mariana aparece como quente na home");

// ---- trava do cadastro público ----
eq(t.textoAssinatura({ sem_registro: true }).titulo, "Assinatura pendente", "conta sem registro é pendente, nunca liberada");
ok(fonte.includes('plano: "pendente", status: "sem_assinatura"'), "sem registro e sem teste ativo trava na ativação");
ok(fonte.includes("Falta ativar a sua assinatura"), "tela de ativação clara para conta nova sem pagamento");

console.log("\n" + (total - falhas) + "/" + total + " testes passaram");
process.exit(falhas ? 1 : 0);
