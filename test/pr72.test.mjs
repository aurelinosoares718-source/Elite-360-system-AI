// PR72 (6500): motor de conteúdo viral por nicho.
// Prova: cliente ideal por nicho sem vazamento, padrão viral
// extraído da pesquisa, banco honesto sem pesquisa, conferência
// antogenérico recusando o genérico e aprovando o adaptado, e os
// três nichos (implantes, imóveis de alto padrão, estética)
// gerando saídas claramente diferentes.
import assert from "node:assert";
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);
const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede no teste")), console };
g.window = g;
new Function("window", "document", "localStorage", "navigator", "location", "React", "ReactDOM", corpo + `
  window.__t = { clienteIdealNicho, textoClienteIdeal, classificarPadraoViral, padroesViraisDaConta, textoPadroesVirais, ganchoDoPadrao, legendaDoNicho, chamadaDoObjetivo, instrucaoAgenteNicho, portaoQualidade, radarPautas, legendaDaPauta, gerarPautasComEvidencia, emailReativacaoTexto, emailBoasVindasTexto, emailNutricaoTexto, anuncioNovoTexto, ganchosCopy, postGuiadoEspecifico, comandoMestre, hojeISO, NOVIDADES, TOUR, gerarTextoIA };
`)(g.window, g.document, g.localStorage, g.navigator, g.location, { createElement: () => null, Fragment: "frag", useState: (v) => [v, () => {}], useEffect: () => {}, useRef: () => ({}), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f() }, { createRoot: () => ({ render() {} }) });
const t = g.__t;

const PF_IMPLANTES = { nicho: "dentista", empresa: "Clínica Sorriso Prime", cliente: "quem perdeu dente e quer voltar a mastigar", negocio: { publico: "adultos acima dos 40 anos", servico: "implantes dentários", oferta: "avaliação gratuita" } };
const PF_IMOB = { nicho: "imóveis de alto padrão", empresa: "Maison Imóveis", cliente: "família que já tem imóvel e quer subir de padrão", negocio: { publico: "compradores de imóveis acima de 1 milhão", servico: "imóveis de alto padrão", oferta: "visita exclusiva" } };
const PF_ESTETICA = { nicho: "harmonizacao facial", empresa: "Studio Aura", cliente: "mulheres que querem cuidar da pele sem exagero", negocio: { publico: "mulheres de 30 a 50 anos", servico: "harmonização facial", oferta: "avaliação" } };

// 1) Cliente ideal por nicho, específico e sem vazamento
const ciD = t.clienteIdealNicho(PF_IMPLANTES);
assert.match(ciD.quem, /sorriso|mastigar|dente/i, "cliente ideal dentista fala de mastigar/sorrir");
assert.ok(ciD.situacoes.some(sx => /foto|comer|família|espelho/i.test(sx)), "situações concretas do dentista");
assert.ok(ciD.palavras.length >= 2 && ciD.compraQuando && ciD.fogeQuando, "perfil vivo completo");
const ciI = t.clienteIdealNicho(PF_IMOB);
assert.match(ciI.quem + ciI.situacoes.join(" "), /imóvel|patrimônio|privacidade|visita/i, "cliente ideal imob fala de patrimônio/privacidade");
assert.ok(!/mastigar|dentadura|implante/i.test(JSON.stringify(ciI)), "sem vazamento dentista -> imob");
const ciE = t.clienteIdealNicho(PF_ESTETICA);
assert.match(ciE.quem + ciE.situacoes.join(" "), /espelho|foto|pele|natural/i, "cliente ideal estética fala de espelho/naturalidade");
assert.ok(!/mastigar|patrimônio/i.test(JSON.stringify(ciE)), "sem vazamento cruzado na estética");

// 2) Padrão viral extraído da pesquisa
assert.equal(t.classificarPadraoViral("5 erros que destroem o seu implante"), "erro");
assert.equal(t.classificarPadraoViral("3 sinais de que o implante não vai durar"), "numero");
assert.equal(t.classificarPadraoViral("Mito ou verdade: implante dói?"), "mito");
assert.equal(t.classificarPadraoViral("Bastidores de uma cirurgia de implante"), "bastidor");
const evs = [
  { titulo: "5 erros que destroem o seu implante", canal: "Canal X", views: 900000, dias: 3, url: "https://youtube.com/watch?v=1", fonte: "youtube", prova: "900 mil visualizações em 3 dias no YouTube" },
  { titulo: "Antes e depois: protocolo completo", canal: "Canal Y", views: 500000, dias: 5, url: "https://youtube.com/watch?v=2", fonte: "youtube", prova: "500 mil visualizações em 5 dias no YouTube" },
];
const pvPesq = t.padroesViraisDaConta({ perfil: PF_IMPLANTES, conteudoEvidencias: evs });
assert.equal(pvPesq.fonte, "pesquisa");
assert.equal(pvPesq.padroes[0].id, "erro", "padrão nasce do título que provou");
assert.ok(pvPesq.padroes[0].evidencia.includes("900 mil"), "padrão carrega a evidência");
const pvBanco = t.padroesViraisDaConta({ perfil: PF_IMPLANTES });
assert.equal(pvBanco.fonte, "banco", "sem pesquisa, banco de padrões");
assert.match(pvBanco.rotulo, /Padrões do seu nicho/);
assert.ok(!/pesquisa/i.test(pvBanco.rotulo), "banco nunca se anuncia como pesquisa");

// 3) Geração adaptada: três nichos, três saídas claramente diferentes
const legD = t.legendaDoNicho(PF_IMPLANTES, "implantes", "converter", 0);
const legI = t.legendaDoNicho(PF_IMOB, "imóveis de alto padrão", "converter", 0);
const legE = t.legendaDoNicho(PF_ESTETICA, "harmonização facial", "converter", 0);
assert.match(legD, /mastigar|dente|sorriso|dentadura|implante/i, "legenda dentista fala com o cliente dele");
assert.match(legI, /imóvel|patrimônio|privacidade|visita|bairro/i, "legenda imob fala com o cliente dele");
assert.match(legE, /espelho|foto|pele|natural|harmonização/i, "legenda estética fala com a cliente dela");
assert.notEqual(legD.split("\n")[0], legI.split("\n")[0], "ganchos diferentes entre nichos");
assert.notEqual(legD.split("\n")[0], legE.split("\n")[0], "ganchos diferentes entre nichos");
assert.ok(!/mastigar/i.test(legI) && !/patrimônio/i.test(legD), "sem vazamento nas legendas");

// 4) Conferência antogenérico: o genérico é recusado, o adaptado passa
const generico = "Você sabia que cuidar da saúde é muito importante? Parece simples, mas muita gente não sabe. Nosso serviço é de qualidade e atendemos com carinho. Entre em contato e saiba mais!";
const portaoGen = t.portaoQualidade(generico, "crie um post", PF_IMPLANTES, { antigenerico: true, conteudo: true, objetivo: "converter" });
assert.equal(portaoGen.ok, false, "texto genérico é recusado");
assert.ok(portaoGen.motivos.length >= 2, "motivos explicam a recusa: " + portaoGen.motivos.join("; "));
const portaoD = t.portaoQualidade(legD, "crie um post", PF_IMPLANTES, { antigenerico: true, conteudo: true, objetivo: "converter" });
assert.equal(portaoD.ok, true, "legenda adaptada passa: " + portaoD.motivos.join("; "));
const portaoI = t.portaoQualidade(legI, "crie um post", PF_IMOB, { antigenerico: true, conteudo: true, objetivo: "converter" });
assert.equal(portaoI.ok, true, "legenda imob passa: " + portaoI.motivos.join("; "));
const portaoE = t.portaoQualidade(legE, "crie um post", PF_ESTETICA, { antigenerico: true, conteudo: true, objetivo: "converter" });
assert.equal(portaoE.ok, true, "legenda estética passa: " + portaoE.motivos.join("; "));
const portaoCruzado = t.portaoQualidade(legD, "crie um post", PF_IMOB, { antigenerico: true, conteudo: true, objetivo: "converter" });
assert.equal(portaoCruzado.ok, false, "legenda de outro nicho não passa no nicho errado");

// 5) Pautas: com pesquisa nasce do padrão que provou; sem, banco honesto
const pautasPesq = t.gerarPautasComEvidencia(PF_IMPLANTES, evs, "2026-12-08");
assert.equal(pautasPesq[0].padrao, "Erro comum");
assert.match(pautasPesq[0].porque, /Evidência da pesquisa/);
assert.match(pautasPesq[0].gancho, /erro/i, "gancho segue o padrão do vídeo que provou");
assert.match(pautasPesq[0].gancho, /mastigar|dente|sorriso|implante|medo|vergonha|dentadura|comer/i, "gancho fala com o cliente ideal");
const pautasBanco = t.radarPautas(PF_IMOB, "2026-12-08", [], []);
assert.ok(pautasBanco.every(p => p.fonte === "banco" && p.padrao), "sem pesquisa, pauta do banco do nicho");
assert.match(pautasBanco[0].porque, /Padrão do banco do seu nicho/, "fonte declarada com honestidade");
assert.ok(pautasBanco.every(p => p.portao.ok), "pauta do banco passa no portão de pauta");

// 6) E-mail, anúncio, ganchos e post guiado falam com o cliente ideal
const emailD = t.emailReativacaoTexto(PF_IMPLANTES);
assert.match(emailD, /mastigar|sorrir|dente|dentadura|medo|vergonha/i, "e-mail nomeia a dor");
assert.match(emailD, /responder pedindo para sair/, "e-mail com saída fácil");
assert.equal(t.portaoQualidade(emailD, "email de reativação", PF_IMPLANTES, { antigenerico: true, conteudo: true }).ok, true, "e-mail adaptado passa");
const anuncioI = t.anuncioNovoTexto(PF_IMOB);
assert.match(anuncioI, /imóvel|patrimônio|privacidade|visita/i, "anúncio imob específico");
const ganchosE = t.ganchosCopy(PF_ESTETICA);
assert.ok(ganchosE.length >= 3 && ganchosE.every(gx => /espelho|foto|pele|harmonização|natural|reunião|aniversário|artificial|rosto|exagero|procedimento/i.test(gx.texto)), "ganchos de estética falam com a cliente dela");
const postD = t.postGuiadoEspecifico("crie um post de implante", { perfil: PF_IMPLANTES });
assert.match(postD, /GANCHO:.*(erro|mastigar|dente|sorriso|medo|vergonha|dentadura|implante)/i, "post guiado nasce do padrão e da dor");
assert.match(postD, /LEGENDA:/);
const postI = t.postGuiadoEspecifico("crie um post de imóveis de alto padrão", { perfil: PF_IMOB });
assert.match(postI, /imóvel|patrimônio|privacidade/i, "post imob específico");
assert.ok(!/mastigar|dentadura/i.test(postI), "post imob sem vazamento");

// 7) Instruções dos agentes: cliente ideal + padrão + antogenérico
const instConteudo = t.instrucaoAgenteNicho("conteudo", PF_IMPLANTES, { perfil: PF_IMPLANTES, conteudoEvidencias: evs });
assert.match(instConteudo, /CLIENTE IDEAL/);
assert.match(instConteudo, /PADRÃO QUE PROVOU NO SEU NICHO/);
assert.match(instConteudo, /Nunca copie texto/);
const instEmail = t.instrucaoAgenteNicho("email", PF_IMOB, { perfil: PF_IMOB });
assert.match(instEmail, /CLIENTE IDEAL/);
assert.match(instEmail, /saída fácil/, "e-mail com saída fácil na instrução");
const instProsp = t.instrucaoAgenteNicho("prospeccao", PF_ESTETICA, { perfil: PF_ESTETICA });
assert.match(instProsp, /dor do mercado de quem você aborda/);
const instResp = t.instrucaoAgenteNicho("respostas", PF_IMPLANTES, { perfil: PF_IMPLANTES });
assert.match(instResp, /objeção provável/i);
const mestre = t.comandoMestre(PF_IMPLANTES, null, pvPesq);
assert.match(mestre, /CLIENTE IDEAL/);
assert.match(mestre, /Conferência anti-?genérico/);

// 8) gerarTextoIA recusa o genérico da IA e entrega o guiado adaptado
// Sessão local válida + provedor de teste respondendo via /api/llm.
let textoDoProvedor = "";
globalThis.sessionStorage = { getItem: (k) => k === "elite_token_local" ? JSON.stringify({ token: "token-de-teste", expiraEm: Date.now() + 3600000 }) : null, setItem() {}, removeItem() {} };
globalThis.fetch = async (url) => {
  if (String(url).includes("/api/llm")) {
    const linha = JSON.stringify({ fim: true, texto: textoDoProvedor, provedor: "teste", modelo: "teste", custoUSD: 0 }) + "\n";
    const bytes = new TextEncoder().encode(linha);
    let enviado = false;
    return { ok: true, status: 200, json: async () => ({ texto: textoDoProvedor }), body: { getReader: () => ({ read: async () => { if (enviado) return { done: true }; enviado = true; return { done: false, value: bytes }; } }) } };
  }
  return { ok: false, status: 404, json: async () => ({}), body: null };
};
const guiada = t.legendaDoNicho(PF_IMPLANTES, "implantes", "converter", 1);
textoDoProvedor = generico;
const rGen = await t.gerarTextoIA({ sistema: "teste", usuario: "crie um post de implante", fallback: guiada, tarefa: "conteudo", perfil: PF_IMPLANTES, pedido: "crie um post de implante", objetivo: "converter" });
assert.notEqual(rGen.texto, generico, "a versão genérica da IA nunca aparece");
assert.equal(rGen.texto, guiada, "vale o modelo guiado do nicho que passou na conferência");
const boa = t.legendaDoNicho(PF_IMPLANTES, "implantes", "converter", 2);
textoDoProvedor = boa;
const rBoa = await t.gerarTextoIA({ sistema: "teste", usuario: "crie um post de implante", fallback: guiada, tarefa: "conteudo", perfil: PF_IMPLANTES, pedido: "crie um post de implante", objetivo: "converter" });
assert.equal(rBoa.texto, boa, "texto adaptado da IA passa direto");

// 9) Novidade e tour
const n80 = t.NOVIDADES.find(n => n.id === 80);
assert.ok(n80 && n80.v.endsWith(".6500"), "Novidade 80 na versão 6500");
assert.ok(!/token|webhook|api|cache|deploy|cabeçalho/i.test(n80.t + " " + n80.x), "Novidade sem jargão");
assert.ok(t.TOUR.some(passo => /Conteúdo do seu nicho/.test(passo.t)), "tour com o passo do conteúdo do nicho");

// 10) Versão publicada e Governança intacta
const idx = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
assert.match(idx, /2026\.12\.08\.8000/);
assert.match(idx, /elite-app-8000\.js/);
const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
assert.match(sw, /elite360-app-8000/);
const app = fs.readFileSync(new URL("../elite-app-8000.js", import.meta.url), "utf8");
assert.ok(app.includes("CLIENTE IDEAL"), "motor no pacote");
assert.ok(app.includes("Conferência antogenérico") || app.includes("antogen"), "conferência no pacote");
assert.ok(fonte.includes("Governança ativa"), "botão Governança intacto");
assert.ok(!/Viver de IA/i.test(fonte), "nunca menciona a plataforma proibida");

console.log("PR72 OK: cliente ideal por nicho, padrão viral da pesquisa e do banco, conferência antogenérico, três nichos diferentes, versão 6500.");
