// PR84 (8100): lead quente por intencao da mensagem. Oracao diaria vira
// contato social sem sugestao de venda; preco vira quente; "como funciona"
// vira morno; sem mensagem nasce novo. Front e servidor com a mesma regra.
import { readFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";

let falhas = 0;
const ok = (c, m) => { if (!c) { falhas++; console.log("FALHOU:", m); } else console.log("ok:", m); };

// ---------- Front ----------
const fonte = readFileSync("app-fonte.jsx", "utf8");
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
new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + "\nwindow.__t = { temperaturaDoLead, analisarIntencaoMensagem, classificarLead, statusLead, alertasLeads, proximaAcaoLead, classificarLeadsHome, NOVIDADES, LeadsTemperatura };")(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
const api = g.__t;

const HOJE = new Date(); const iso = (d) => { const x = new Date(HOJE.getFullYear(), HOJE.getMonth(), HOJE.getDate() - d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
const hojeISO = iso(0);

// 1. Oracao diaria: social, sem venda
const oracao = { id: 1, nome: "Dona Rosa", data: hojeISO, msg: "Bom dia! Que Deus abençoe o seu dia. Amém. Quero te desejar uma semana abençoada e cheia de paz.", convertido: false };
const tOracao = api.temperaturaDoLead(oracao, []);
ok(tOracao.temp === "Social", "oracao diaria vira contato social, nao quente: " + tOracao.temp);
ok(/social|oração|cortesia/i.test(tOracao.motivo), "motivo explica a temperatura: " + tOracao.motivo);
ok(!/próximo passo|horário|agendar|valor|proposta|conversar/i.test(tOracao.msg), "resposta social sem oferta de venda: " + tOracao.msg);
ok(api.statusLead(oracao).txt.includes("Contato social"), "cartao mostra Contato social");
const paOracao = api.proximaAcaoLead(oracao, hojeISO);
ok(/cordialidade/i.test(paOracao.acao) && paOracao.vencida === false, "proxima acao social: cordialidade, sem cobranca");
const al = api.alertasLeads([oracao], hojeISO);
ok(al.quentesSemResposta.length === 0 && al.parados.length === 0, "social fora dos alertas de venda");

// 2. Preco: quente
const preco = { id: 2, nome: "Carlos", data: hojeISO, msg: "Oi, quanto custa o servico de voces?", convertido: false };
const tPreco = api.temperaturaDoLead(preco, []);
ok(tPreco.temp === "Quente" && /preço/i.test(tPreco.motivo) && /quanto custa/i.test(tPreco.trecho), "quanto custa vira quente com motivo e trecho");
ok(api.alertasLeads([preco], hojeISO).quentesSemResposta.length === 1, "quente sem resposta entra no alerta");

// 3. Como funciona: morno
const duvida = { id: 3, nome: "Ana", data: hojeISO, msg: "Oi, como funciona o atendimento de voces?", convertido: false };
ok(api.temperaturaDoLead(duvida, []).temp === "Morno", "como funciona vira morno");

// 4. Sem mensagem: novo, nunca quente
const semMsg = { id: 4, nome: "Pedro", data: hojeISO, msg: "", convertido: false };
ok(api.temperaturaDoLead(semMsg, []).temp === "Novo", "lead sem mensagem nasce novo");
ok(api.statusLead(semMsg).txt.includes("Novo"), "cartao do lead sem mensagem: Novo");

// 5. So saudacao: social
ok(api.temperaturaDoLead({ id: 5, nome: "Lu", data: hojeISO, msg: "Oi", convertido: false }, []).temp === "Social", "so um oi vira social");

// 6. Preco antigo esfria
ok(api.temperaturaDoLead({ id: 6, nome: "Velho", data: iso(5), msg: "quanto custa?", convertido: false }, []).temp === "Morno", "preco de 5 dias atras esfria para morno");

// 7. Etapa manual quente continua quente
ok(api.temperaturaDoLead({ id: 7, nome: "Manual", data: iso(20), etapa: "Quente", msg: "", convertido: false }, []).temp === "Quente", "etapa quente marcada pela pessoa continua quente");

// 8. Classificacao completa e home
const clsOracao = api.classificarLead(oracao, []);
ok(clsOracao.temp === "Social" && /social/i.test(clsOracao.diag), "diagnostico do lead social em linguagem simples");
const home = api.classificarLeadsHome([oracao, preco, semMsg], [], Date.now());
ok(home.quentes.map(x => x.nome).join() === "Carlos" && !home.frios.some(x => x.nome === "Dona Rosa"), "home: quente so quem quer comprar; social fora das filas");

// 9. Analisador de intencao
ok(api.analisarIntencaoMensagem("quero agendar uma visita").nivel === "compra", "agendar e sinal de compra");
ok(api.analisarIntencaoMensagem("Parabens pelo trabalho!").nivel === "social", "parabens e social");
ok(api.analisarIntencaoMensagem("").nivel === "", "sem texto, sem sinal");

// 10. Novidade da versao, linguagem simples
const n92 = api.NOVIDADES.find(n => n.id === 92);
ok(n92 && n92.v === "2026.12.08.7800", "novidade 92 da 7800 registrada");
ok(!/\b(token|webhook|api|cache|deploy)\b/i.test(n92.t + " " + n92.x), "novidade sem jargao tecnico");

// 11. Render: painel de temperatura com a cliente das oracoes
const txtDe = (n) => typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(txtDe).join(" ") : n && typeof n === "object" ? txtDe(n.filhos || []) : "";
const render = txtDe(api.LeadsTemperatura({ leads: [oracao, preco], inbox: [] }));
ok(/Contato social:\s+responda com cordialidade/.test(render), "render: social com orientacao cordial");
ok(render.includes("Resposta cordial (sem oferta)"), "render: mensagem social rotulada sem oferta");
ok(render.includes("quente é quem perguntou preço"), "render: regra nova explicada na tela");

// ---------- Servidor ----------
mkdirSync("/tmp/pr84build", { recursive: true });
execSync("npx tsc lib/governance-engine.ts lib/server/leads-externos.ts lib/server/leads.ts --module commonjs --target es2022 --outDir /tmp/pr84build --skipLibCheck --esModuleInterop", { stdio: "pipe" });
const gov = await import("/tmp/pr84build/governance-engine.js");
const ext = await import("/tmp/pr84build/server/leads-externos.js");
const leadsSrv = await import("/tmp/pr84build/server/leads.js");
const agora = new Date().toISOString();
const hist = (texto) => [{ direcao: "in", texto, ts: agora }];

const rOracao = gov.classificarPorRegras({ historico: hist("Bom dia! Que Deus abençoe o seu dia. Amém. Quero te desejar uma semana abençoada."), agora });
ok(rOracao.temperatura === "SOCIAL", "servidor: oracao vira SOCIAL");
ok(!/próximo passo|horário|agendar|valor|proposta/i.test(rOracao.mensagem), "servidor: mensagem social sem oferta");
ok(gov.classificarPorRegras({ historico: hist("que hoje seja um dia abençoado para você"), agora }).temperatura === "SOCIAL", "servidor: hoje sozinho nao esquenta oracao");
ok(gov.classificarPorRegras({ historico: hist("quanto custa?"), agora }).temperatura === "QUENTE", "servidor: preco vira QUENTE");
ok(gov.classificarPorRegras({ historico: hist("como funciona?"), agora }).temperatura === "MORNO", "servidor: como funciona vira MORNO");
ok(gov.classificarPorRegras({ historico: [], agora }).temperatura === "NOVO", "servidor: sem mensagem vira NOVO");
ok(ext.temperaturaLeadExterno({ texto: "Que Deus abençoe, amém", interesse: "" }) === "SOCIAL", "externo: oracao vira SOCIAL");
ok(ext.temperaturaLeadExterno({ texto: "quero agendar uma visita", interesse: "" }) === "QUENTE", "externo: agendar vira QUENTE");
ok(ext.temperaturaLeadExterno({ texto: "quero detalhes", interesse: "" }) === "MORNO", "externo: detalhes vira MORNO, nao quente");
ok(leadsSrv.proximaAcaoLead("whatsapp", "mensagem", "SOCIAL") === "responder-cordial", "caixa: social pede resposta cordial");
const itemVelho = leadsSrv.montarItemCaixa({ seq: 1, canal: "whatsapp", tipo: "mensagem", nome: "Dona Rosa", contato: "5511", texto: "Bom dia, que Deus abençoe o seu dia. Amém!", ts: agora, temperatura: "QUENTE" }, false);
ok(itemVelho.temperatura === "SOCIAL" && itemVelho.proximaAcao === "responder-cordial", "caixa recalcula evento antigo: oracao sai de quente");

console.log(falhas === 0 ? "PR84: tudo verde" : "PR84: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
