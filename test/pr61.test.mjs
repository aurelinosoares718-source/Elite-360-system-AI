// PR61 (5500): performance e estabilidade apos tela preta no celular.
// Diagnostico: o index.html tinha 2,2 MB com 2,14 MB de JSX
// transpilados no aparelho a cada abertura (babel-standalone de
// ~3 MB) e o Tailwind Play gerando CSS em tempo de execucao com
// MutationObserver. No iPhone isso estoura tempo e memoria da aba:
// abertura lenta, travamento e tela preta. Correcao: JSX
// pre-compilado e minificado no servidor (elite-app-8400.js),
// Tailwind estatico (elite-estilos-8400.css), React servido do
// proprio dominio, tudo versionado com cache imutavel e precache
// no service worker. Splash e vigia do 5300 intactos.
import { readFileSync, existsSync, statSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { gzipSync } from "node:zlib";

const index = readFileSync("index.html", "utf8");
const fonte = readFileSync("app-fonte.jsx", "utf8");
const sw = readFileSync("sw.js", "utf8");
const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico: boot sem transpilacao no aparelho ----------
ok(index.includes('content="2026.12.08.8400"') && fonte.includes('{ id: 71, v: "2026.12.06.5600"') && fonte.includes('{ id: 70, v: "2026.12.06.5500"'), "versao 5600, novidade 71 e historico da 5500");
ok(!index.includes("babel-standalone") && !index.includes("text/babel") && !index.includes("cdn.tailwindcss.com") && !index.includes("jsdelivr") && !index.includes("cdnjs"), "sem Babel/Tailwind/React de CDN: nada transpila nem gera CSS no celular");
ok(index.includes('src="/elite-app-8400.js"') && index.includes('href="/elite-estilos-8400.css"') && index.includes('src="/elite-react-8400.js"') && index.includes('src="/elite-react-dom-8400.js"'), "pacote local versionado ligado no shell");
const iRoot = index.indexOf('<div id="root">');
const iBoot = index.indexOf('id="elite-boot"');
const iApp = index.indexOf('<script src="/elite-app-8400.js"');
ok(iRoot > 0 && iBoot > iRoot && iBoot < iApp, "splash estatico dentro do #root antes do app (5300 intacto)");
ok(index.includes("window.__eliteMontou") && index.includes("Recarregar limpando os arquivos guardados") && index.includes("Abrir mesmo assim") && index.includes("elite-recuperacao-"), "vigia de abertura com recuperacao visivel e saida manual");
ok(fonte.includes("class LimiteErro") || fonte.includes("LimiteErro"), "limite de erro por area presente na fonte");
ok(existsSync("elite-app-8400.js") && existsSync("elite-estilos-8400.css") && existsSync("elite-react-8400.js") && existsSync("elite-react-dom-8400.js"), "arquivos do pacote 5500 existem");
ok(existsSync("scripts/compilar-app.mjs"), "script de compilacao versionado (fonte app-fonte.jsx)");

// ---------- Peso: antes 2,22 MB de HTML (669 KB gzip) + CDN ----------
const gz = (p) => gzipSync(readFileSync(p)).length;
const indexGz = gz("index.html");
const totalGz = indexGz + gz("elite-app-8400.js") + gz("elite-estilos-8400.css") + gz("elite-react-8400.js") + gz("elite-react-dom-8400.js");
console.log("  peso: index " + indexGz + " B gzip; primeira abertura total " + totalGz + " B gzip");
ok(indexGz < 60000, "index.html leve: " + indexGz + " B gzip (antes 668667)");
ok(totalGz < 750000, "primeira abertura completa abaixo de 750 KB gzip, sem os ~3 MB do Babel");
ok(statSync("elite-estilos-8400.css").size < 60000, "CSS estatico enxuto");
const css = readFileSync("elite-estilos-8400.css", "utf8");
ok(css.includes(".flex") && css.includes(".grid") && css.includes("bg-\\[\\#050505\\]") || css.includes(".bg-\\[\\#050505\\]"), "CSS estatico com utilitarios e valores arbitrarios do app");

// ---------- Service worker e cache ----------
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8400"') && sw.includes("PRECACHE_8400") && sw.includes('"/elite-app-8400.js"'), "SW precacheia o pacote 5500");
ok(sw.includes('event.request.mode === "navigate"') && sw.includes('caches.match("/")'), "navegacao: rede primeiro, copia guardada de reserva");
ok(sw.includes("VERSIONADOS_8400"), "arquivos versionados servidos do aparelho primeiro");
const fontes = (vercel.headers || []);
ok(fontes.some((h) => h.source === "/elite-app-8400.js" && JSON.stringify(h).includes("immutable")), "cache imutavel para o app versionado");
ok(fontes.some((h) => h.source === "/index.html" && JSON.stringify(h).includes("must-revalidate")), "HTML segue revalidado: versao nova aparece");

// ---------- Comportamento: app compilado executa ate montar ----------
execSync("node --check elite-app-8400.js", { stdio: "pipe" });
ok(true, "elite-app-8400.js sintaticamente valido");
const stub = `
const React = { createElement:(t,p,...f)=>({tipo:typeof t==="function"?(t.name||"fn"):t,props:p||{},filhos:f.flat(9)}), Fragment:"Fragment", useState:(v)=>[typeof v==="function"?v():v,()=>{}], useEffect:()=>{}, useRef:(v)=>({current:v}), useMemo:(f)=>f(), useCallback:(f)=>f, createContext:(v)=>({Provider:"Provider",Consumer:"Consumer",_valor:v}), useContext:(c)=>(c&&c._valor)||null, Component:class{constructor(p){this.props=p||{};}setState(s){this.state={...(this.state||{}),...s};}} };
const ReactDOM = { createRoot:()=>({ render:()=>{} }) };
const localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}}; const sessionStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
const window={open:()=>null,addEventListener:()=>{},removeEventListener:()=>{},location:{hash:"",href:"",search:"",origin:"https://exemplo.test",pathname:"/"},matchMedia:()=>({matches:false}),speechSynthesis:{cancel:()=>{},speak:()=>{},getVoices:()=>[]},isSecureContext:true,__eliteMontou:()=>{}};
const document={getElementById:()=>({style:{},appendChild:()=>{}}),querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({style:{},click:()=>{},getContext:()=>({drawImage:()=>{}}),toDataURL:()=>"data:image/jpeg;base64,QUJD"}),body:{appendChild:()=>{},removeChild:()=>{}},documentElement:{style:{}}};
const navigator={clipboard:{writeText:async()=>{}},userAgent:"Mozilla/5.0 (iPhone) Safari",mediaDevices:null,serviceWorker:undefined};
const location=window.location; const Notification={permission:"default",requestPermission:async()=>"default"};
const fetch=async()=>({ok:false,status:404,json:async()=>({}),text:async()=>""});
class Audio{constructor(){this.src="";}play(){return Promise.resolve();}pause(){}setAttribute(){}}
class Image{constructor(){this.naturalWidth=800;this.naturalHeight=600;}set src(v){if(this.onload)this.onload();}}
class FileReader{readAsDataURL(){this.result="data:image/png;base64,QUJD";if(this.onload)this.onload();}}
class SpeechSynthesisUtterance{constructor(t){this.text=t;}}
`;
const app = readFileSync("elite-app-8400.js", "utf8");
writeFileSync("/tmp/pr61-run.mjs", stub + "\n" + app + "\nconsole.log('APP 5600 EXECUTOU ATE A MONTAGEM');\n");
try {
  const saida = execSync("node /tmp/pr61-run.mjs", { stdio: "pipe", timeout: 60000 }).toString();
  ok(saida.includes("APP 5600 EXECUTOU ATE A MONTAGEM"), "app compilado executa sem erro ate a montagem (stub iPhone)");
} catch (e) {
  ok(false, "app compilado executa sem erro: " + String(e.stdout || e.message).slice(0, 300));
}

console.log(falhas === 0 ? "PR61: tudo verde" : "PR61: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
