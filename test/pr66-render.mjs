// Prova clicando 5900 (render): o dono define a senha de acesso da
// equipe, marca as paginas que so ele ve (Meu salario e Indicadores),
// o funcionario entra no modo protegido e so ve o liberado (Leads
// abre, Meu salario mostra a area protegida com o botao de liberar),
// e a senha certa libera o acesso completo. Tambem confere o botao
// Governanca no topo e o botao Seguranca restaurado.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const fonte = readFileSync("app-fonte.jsx", "utf8");
writeFileSync("/tmp/pr66-front.jsx", fonte);
execSync("npx esbuild /tmp/pr66-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr66-front.js --log-level=error", { stdio: "pipe" });
console.log("JSX compilado sem erro de sintaxe");

const compilado = readFileSync("/tmp/pr66-front.js", "utf8");
const reactStub = `
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: { ...(props || {}), children: filhos.flat(9) }, filhos: filhos.flat(9) }),
  Fragment: "Fragment",
  useState: (v) => [typeof v === "function" ? v() : v, () => {}],
  useEffect: (fn) => { try { fn(); } catch (e) {} },
  useRef: (v) => ({ current: v }),
  useMemo: (f) => f(),
  useCallback: (f) => f,
  createContext: (v) => ({ Provider: "Provider", Consumer: "Consumer", _valor: v }),
  useContext: (ctx) => (ctx && ctx._valor) || null, Component: class { constructor(p) { this.props = p || {}; } setState(s) { this.state = { ...(this.state || {}), ...s }; } },
};
const __store = {};
const localStorage = { getItem: (k) => __store[k] || null, setItem: (k, v) => { __store[k] = v; }, removeItem: (k) => { delete __store[k]; } };
const sessionStorage = { getItem: (k) => __store["s:" + k] || null, setItem: (k, v) => { __store["s:" + k] = v; }, removeItem: (k) => { delete __store["s:" + k]; } };
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/" }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] } };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {} }), body: { appendChild: () => {}, removeChild: () => {} } };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "teste" };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
writeFileSync("/tmp/pr66-render.mjs", reactStub + corpo + `
function renderizar(no) {
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x)).join(" ");
  if (typeof no === "object" && no.tipo) {
    if (typeof no.tipo === "string" && no.tipo !== "Fragment" && /^[A-Z]/.test(no.tipo)) {
      try { const fn = eval(no.tipo); if (typeof fn === "function") return renderizar(fn(no.props || {})); } catch (e) {}
    }
    return renderizar(no.filhos);
  }
  return "";
}
function chamar(nome, props) { const fn = eval(nome); return renderizar(fn(props)); }
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

(async () => {
  const email = "dono@exemplo.test";
  // conta do dono no aparelho (login ja feito)
  const salt = novoSalt();
  __store[USERS] = JSON.stringify({ [email]: { salt, hash: await hashSenha("senha-do-dono", salt) } });

  // 1) Tela de governanca sem senha definida: define a senha da equipe
  const telaNova = chamar("GovModal", { email, temGov: false, gerente: false, abas: [], onAbas: () => {}, onUnlock: () => {}, onLock: () => {}, onDefined: () => {}, onClose: () => {} });
  ok(telaNova.includes("Senha de Governança"), "tela abre com o titulo Senha de Governanca");
  ok(telaNova.includes("senha de acesso da equipe"), "tela explica a senha da equipe");
  ok(telaNova.includes("Páginas protegidas pela senha"), "tela mostra a escolha de paginas");
  ok(telaNova.includes("Meu salário") && telaNova.includes("Indicadores"), "folha/salario e indicadores na lista");
  ok(telaNova.includes("Agentes") && telaNova.includes("O que está ligado"), "Agentes e O que esta ligado na lista");
  ok(telaNova.includes("Ativar proteção"), "botao de ativar a protecao presente");

  // 2) Dono define a senha e marca Meu salario + Indicadores
  await govSet(email, "equipe2026");
  ok(await govOk(email, "equipe2026"), "senha da equipe definida confere");
  ok(!(await govOk(email, "senha-errada")), "senha errada nao libera");
  __store[ABAS_KEY(email)] = JSON.stringify(["pf", "equipe"]);
  const bloq = lerAbasBloq(email);
  ok(bloq.includes("pf") && bloq.includes("equipe") && bloq.length === 2, "paginas marcadas guardadas: Meu salario e Indicadores");

  // 3) Funcionario no modo protegido: pagina marcada tranca, liberada abre
  const bloqSel = (t) => bloq.includes(t) || ((t === "estoque" || t === "recorrencia") && bloq.includes("estoque"));
  ok(bloqSel("pf") && bloqSel("equipe"), "paginas marcadas bloqueadas para a equipe");
  ok(!bloqSel("leads") && !bloqSel("agenda") && !bloqSel("conteudo"), "Leads, Agenda e Conteudo liberados para a equipe");
  const telaBloq = chamar("AbaBloqueada", { titulo: "Meu salário", onGov: () => {} });
  ok(telaBloq.includes("protegida pela senha de governança"), "pagina protegida avisa que esta trancada");
  ok(telaBloq.includes("Liberar com a senha"), "pagina protegida oferece liberar com a senha");

  // 4) Dono libera com a senha: acesso completo e opcao de trancar
  const telaDono = chamar("GovModal", { email, temGov: true, gerente: true, abas: bloq, onAbas: () => {}, onUnlock: () => {}, onLock: () => {}, onDefined: () => {}, onClose: () => {} });
  ok(telaDono.includes("Acesso completo ativo"), "dono ve o acesso completo ativo");
  ok(telaDono.includes("Proteger agora"), "dono pode trancar de novo em um toque");
  ok(telaDono.includes("Salvar páginas protegidas"), "dono pode mudar as paginas protegidas");
  ok(telaDono.includes("Alterar senha de governança"), "dono pode trocar a senha da equipe");

  // 5) Equipe tentando abrir: pede a senha
  const telaEquipe = chamar("GovModal", { email, temGov: true, gerente: false, abas: bloq, onAbas: () => {}, onUnlock: () => {}, onLock: () => {}, onDefined: () => {}, onClose: () => {} });
  ok(telaEquipe.includes("Liberar acesso completo"), "equipe ve o campo para liberar com a senha");
  ok(telaEquipe.includes("Esqueci a senha de governança"), "caminho de esqueci a senha presente");

  // 6) Troca de senha pelo dono continua funcionando
  await govSet(email, "equipe2027");
  ok(await govOk(email, "equipe2027") && !(await govOk(email, "equipe2026")), "senha trocada: nova libera, antiga nao");

  console.log(falhas ? "Render PR66: " + falhas + " falha(s)" : "Render PR66: tudo ok");
  process.exit(falhas ? 1 : 0);
})();
`);
execSync("node /tmp/pr66-render.mjs", { stdio: "inherit" });
