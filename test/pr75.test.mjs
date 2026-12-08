// PR75 (7000): passada de cor semantica. Sai o neon #39FF14, entra o
// verde fechado #34d399 para ligado/ativo/confirmacao e o vermelho
// fechado #f87171 para desligado/alerta. Numeros em branco com dourado.
import { readFileSync } from "node:fs";

const fonte = readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const bundle = readFileSync(new URL("../elite-app-8300.js", import.meta.url), "utf8");
const estilos = readFileSync(new URL("../elite-estilos-8300.css", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const design = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8");

let falhas = 0;
function ok(cond, nome) {
  if (cond) console.log("  ok  " + nome);
  else { falhas++; console.log("FALHA " + nome); }
}

ok(!fonte.includes("#39FF14"), "fonte sem neon #39FF14");
ok(!bundle.includes("#39FF14"), "pacote 7000 sem neon #39FF14");
ok(!estilos.includes("#39FF14"), "estilos 7000 sem neon #39FF14");
ok(!fonte.includes("NEON"), "constante NEON renomeada");
ok(fonte.includes('const VERDE_OK = "#34d399"'), "VERDE_OK e o verde fechado do padrao");
ok(bundle.includes("#34d399"), "pacote usa o verde fechado");

ok(fonte.includes('border-[#f87171]/50 bg-[#f87171]/15'), "interruptor desligado em vermelho fechado");
ok(fonte.includes('background: cfg[campo] ? VERDE_OK : "#f87171"'), "botao do interruptor: verde ligado, vermelho desligado");
ok(fonte.includes('background: noviEmail ? VERDE_OK : "#f87171"'), "interruptor de e-mail: verde ligado, vermelho desligado");
ok(fonte.includes('bg-[#f87171]/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#f87171]">Desligado'), "selo Desligado em vermelho fechado");
ok(fonte.includes('border-[#f87171]/60 text-[#f87171]"') && fonte.includes("Follow-up devido"), "follow-up devido como alerta em vermelho fechado");
ok(fonte.includes('bg-emerald-400/15') && fonte.includes(">Ligado</span>"), "selo Ligado em verde fechado");

ok(fonte.includes('text-2xl font-extrabold leading-tight text-[#f4f4f5]">📅'), "numero da agenda em branco");
ok(fonte.includes('text-sm font-bold text-[#DAC16D]">{agHoje === 1'), "rotulo da agenda em dourado claro");

ok(fonte.includes("Governança ativa"), "botao Governanca intacto");
ok(index.includes('content="2026.12.08.8300"'), "versao 7000 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8300"'), "cache do SW na versao 7000");
ok(index.includes("/elite-app-8300.js") && index.includes("/elite-estilos-8300.css") && index.includes("/elite-react-8300.js"), "shell aponta para o pacote 7000");

ok(design.includes("ligado/ativo"), "DESIGN.md registra verde para ligado/ativo");
ok(design.includes("desligado, vencido, erro"), "DESIGN.md registra vermelho para desligado");

if (falhas) { console.log(falhas + " falha(s)"); process.exit(1); }
console.log("Tudo verde");
