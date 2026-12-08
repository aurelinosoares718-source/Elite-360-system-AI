// PR77 (7000): escrita confortavel. Campos longos crescem com o
// conteudo e ganham o botao Ampliar, que abre o editor grande com
// contador e confirmar/cancelar claros. Rotulos e botoes nunca
// quebram no meio da palavra; a conversa tem campo em largura cheia.
import assert from "node:assert";
import fs from "node:fs";
import { transformSync } from "@babel/core";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const bundle = fs.readFileSync(new URL("../elite-app-8100.js", import.meta.url), "utf8");

let falhas = 0;
function ok(cond, nome) {
  if (cond) console.log("  ok  " + nome);
  else { falhas++; console.log("FALHA " + nome); }
}

// 1) Cobertura: toda area de texto virou CampoLongo; o unico textarea
// cru restante e o do proprio editor ampliado.
const camposLongos = (fonte.match(/<CampoLongo/g) || []).length;
const camposTexto = (fonte.match(/<CampoTexto/g) || []).length;
const crus = (fonte.match(/<textarea/g) || []).length;
ok(camposLongos >= 57, "areas de texto convertidas para CampoLongo (" + camposLongos + ")");
ok(camposTexto >= 21, "campos longos de uma linha convertidos para CampoTexto (" + camposTexto + ")");
ok(crus === 2, "textareas crus so dentro dos componentes de escrita (campo e editor)");
ok(fonte.includes("function EditorAmpliado") && fonte.includes("function CampoLongo") && fonte.includes("function CampoTexto"), "componentes de escrita existem");
ok(fonte.includes("el.scrollHeight") && fonte.includes("Math.min(total, 280)"), "campo inline cresce com o conteudo ate 280px");
ok(fonte.includes("Usar este texto") && fonte.includes("Nada muda no campo até você confirmar"), "editor com confirmar e cancelar claros");
ok(fonte.includes("caracteres") && fonte.includes("palavra"), "editor com contador de caracteres e palavras");
ok(fonte.includes('e.key === "Escape"'), "Esc cancela o editor");

// 2) Rotulos sem quebra no meio da palavra (causa raiz no shell)
ok(!index.includes("label,td,th{overflow-wrap:anywhere}"), "shell sem overflow-wrap anywhere em rotulos");
ok(index.includes("label,button{overflow-wrap:break-word;word-break:normal;hyphens:none}"), "rotulo e botao quebram so entre palavras");
ok(index.includes("@media(max-width:640px){input,textarea,select{font-size:16px!important}}"), "celular sem zoom ao tocar no campo");
ok(index.includes("eliteEditorCaixa 220ms") && index.includes("prefers-reduced-motion:reduce){.elite-editor-fundo,.elite-editor-caixa{animation:none}}"), "editor entra em 220ms e respeita movimento reduzido");

// 3) Conversa: campo em largura cheia, Anexar/Foto sem encolher
ok(fonte.includes('tituloEditor="Sua mensagem para o sistema"'), "conversa usa o editor ampliado");
ok(/inline-flex min-h-\[44px\] shrink-0 cursor-pointer items-center whitespace-nowrap[^"]*" title="Anexar foto/.test(fonte), "botao Anexar unico nao encolhe nem quebra (7400)");
ok(!fonte.includes('title="Tirar foto com a câmera"'), "sem botao Foto separado: Anexar abre as opcoes do aparelho (7400)");
ok(fonte.includes("O campo cresce conforme você escreve"), "dica de escrita na conversa");

// 4) Render: comportamento do editor (confirmar preserva, cancelar nao altera)
const { code } = transformSync(fonte, { presets: ["@babel/preset-react"], filename: "app-fonte.jsx" });
const corte = code.indexOf("const RAIZ = document.getElementById");
const corpo = code.slice(0, corte > 0 ? corte : code.length);
function compilar() {
  const g = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 390, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, getElementsByTagName: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { style: {} }, documentElement: { style: {} }, title: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { hash: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("sem rede")), console };
  g.window = g;
  const React = {
    Fragment: "frag", createElement: (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos }),
    useState: (v) => { const slot = React.__slots[React.__i++]; return slot !== undefined ? slot : [typeof v === "function" ? v() : v, () => {}]; },
    useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useSyncExternalStore: () => null, createContext: () => ({ Provider: "provider", Consumer: "consumer" }), Component: class {}, PureComponent: class {}, Children: { map: () => [] }, isValidElement: () => false, cloneElement: (e) => e, memo: (f) => f, forwardRef: (f) => f, useContext: () => ({}), useReducer: (r, i) => [i, () => {}], useLayoutEffect: () => {}, useImperativeHandle: () => {}, useTransition: () => [false, (f) => f()], useId: () => "id", useDeferredValue: (v) => v, useDebugValue: () => {}, Suspense: "suspense", StrictMode: "strict", startTransition: (f) => f(),
    __slots: [], __i: 0,
  };
  new Function("window", "document", "localStorage", "sessionStorage", "navigator", "location", "React", "ReactDOM", corpo + `
    window.__t = { CampoLongo, CampoTexto, EditorAmpliado, tituloDoEditor, separarLayoutCampo, NOVIDADES };
  `)(g.window, g.document, g.localStorage, g.sessionStorage, g.navigator, g.location, React, { createRoot: () => ({ render() {} }) });
  return { React, t: g.__t };
}
function expandir(no, prof = 0) {
  if (!no || typeof no !== "object" || prof > 60) return no;
  if (Array.isArray(no)) return no.map(n => expandir(n, prof + 1));
  if (typeof no.tipo === "function") { try { return expandir(no.tipo({ ...(no.props || {}), children: no.filhos }), prof + 1); } catch (e) { return { tipo: "erro", props: {}, filhos: [String(e && e.stack || e)] }; } }
  return { ...no, filhos: (no.filhos || []).map(f => expandir(f, prof + 1)) };
}
function coletar(no, acc = []) {
  if (!no || typeof no !== "object") return acc;
  if (Array.isArray(no)) { no.forEach(n => coletar(n, acc)); return acc; }
  acc.push(no);
  (no.filhos || []).forEach(f => coletar(f, acc));
  return acc;
}
function textoDe(no) { if (typeof no === "string" || typeof no === "number") return String(no); if (Array.isArray(no)) return no.map(textoDe).join(" "); if (no && typeof no === "object") return (no.filhos || []).map(textoDe).join(" "); return ""; }
function botaoPorTexto(arvore, rotulo) {
  return coletar(arvore).find(n => n.tipo === "button" && textoDe(n).trim() === rotulo);
}
const { React, t } = compilar();
function renderizar(Comp, props, slots) { React.__slots = slots; React.__i = 0; return expandir(Comp(props)); }

// Campo fechado: valor preservado, botao Ampliar visivel, sem editor
{
  const arv = renderizar(t.CampoLongo, { value: "Mensagem de teste", onChange: () => {}, placeholder: "Escreva a mensagem", className: "w-full campo" }, [[false, () => {}]]);
  const nos = coletar(arv);
  ok(nos.some(n => n.tipo === "textarea" && n.props.value === "Mensagem de teste"), "campo fechado preserva o valor");
  ok(!!botaoPorTexto(arv, "Ampliar"), "botao Ampliar visivel no campo");
  ok(!textoDe(arv).includes("Usar este texto"), "editor fechado nao aparece");
  ok(nos.some(n => n.tipo === "textarea" && String(n.props.className || "").includes("pr-24")), "campo com respiro para o botao Ampliar");
}
// Editor aberto: confirmar devolve o texto editado ao campo
{
  let recebido = null;
  const arv = renderizar(t.CampoLongo, { value: "antes", onChange: (e) => { recebido = e.target.value; }, placeholder: "Mensagem para o cliente" }, [[true, () => {}], ["texto editado no editor", () => {}]]);
  ok(textoDe(arv).includes("Usar este texto") && textoDe(arv).includes("Cancelar"), "editor aberto com confirmar e cancelar");
  ok(textoDe(arv).includes("caracteres"), "editor mostra o contador");
  const confirmar = botaoPorTexto(arv, "Usar este texto");
  ok(!!confirmar, "botao de confirmar existe");
  confirmar.props.onClick();
  ok(recebido === "texto editado no editor", "confirmar devolve o texto ao campo sem perder nada");
}
// Editor aberto: cancelar nao altera o campo
{
  let chamadas = 0;
  const arv = renderizar(t.CampoLongo, { value: "original", onChange: () => { chamadas++; }, placeholder: "Mensagem" }, [[true, () => {}], ["rascunho descartado", () => {}]]);
  const cancelar = botaoPorTexto(arv, "Cancelar");
  ok(!!cancelar, "botao de cancelar existe");
  cancelar.props.onClick();
  ok(chamadas === 0, "cancelar nao altera o campo");
}
// CampoTexto: confirmar devolve o texto; titulo do editor sai do placeholder
{
  let recebido = null;
  const arv = renderizar(t.CampoTexto, { value: "curto", onChange: (e) => { recebido = e.target.value; }, placeholder: "Ex.: promessa da oferta" }, [[true, () => {}], ["promessa completa e revisada", () => {}]]);
  const confirmar = botaoPorTexto(arv, "Usar este texto");
  confirmar.props.onClick();
  ok(recebido === "promessa completa e revisada", "CampoTexto confirma e devolve o texto");
  ok(textoDe(arv).includes("promessa da oferta"), "titulo do editor vem do campo");
}
// Utilidades: layout e titulo
{
  const p = t.separarLayoutCampo("w-full mt-3 sm:col-span-2 flex-1 rounded-xl px-4");
  ok(p.layout.includes("mt-3") && p.layout.includes("sm:col-span-2") && p.layout.includes("flex-1"), "margem e coluna ficam no embrulho do campo");
  ok(p.campo.includes("w-full") && p.campo.includes("rounded-xl"), "visual fica no campo");
  ok(t.tituloDoEditor({ placeholder: "Ex.: cole a mensagem do cliente" }) === "cole a mensagem do cliente", "titulo limpa o prefixo de exemplo");
  ok(t.tituloDoEditor({}) === "Escrever com calma", "titulo padrao acolhedor");
  ok(t.tituloDoEditor({ tituloEditor: "Sua mensagem para o sistema", placeholder: "x" }) === "Sua mensagem para o sistema", "titulo explicito vence");
}

// 5) Versao e regressao de identidade
ok(index.includes('content="2026.12.08.8100"'), "versao 7000 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8100"'), "cache do SW na versao 7000");
ok(index.includes("/elite-app-8100.js") && index.includes("/elite-estilos-8100.css") && index.includes("/elite-react-8100.js"), "shell aponta para o pacote 7000");
const nov84 = t.NOVIDADES.find(n => n.id === 84);
ok(nov84 && nov84.v === "2026.12.08.7000" && nov84.t === "Escrever ficou confortável", "novidade 84 na versao 7000");
ok(!/token|webhook|api|cache|deploy|cabeçalho/i.test(nov84.x), "novidade 84 em linguagem simples");
ok(bundle.includes("Ampliar") && bundle.includes("Usar este texto"), "pacote 7000 com o editor ampliado");
ok(fonte.includes("Governança ativa"), "botao Governanca intacto");
ok(!fonte.includes("#39FF14"), "sem neon (regressao da passada de cor)");

if (falhas) { console.log(falhas + " falha(s)"); process.exit(1); }
console.log("Tudo verde");
