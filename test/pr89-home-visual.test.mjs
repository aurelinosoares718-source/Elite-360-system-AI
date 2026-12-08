// PR89 (8300): home legivel no celular. As duas respostas do dono em
// tamanho contido, rolagem sem repintura duplicada e cartao de aviso
// do rodape com fechar, sem esconder numeros nem botoes.
import { readFileSync } from "node:fs";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const html = readFileSync("index.html", "utf8");
let falhas = 0;
const ok = (cond, nome) => { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; };

ok(fonte.includes('text-[26px] font-extrabold leading-tight text-gray-50 sm:text-3xl">{r.falta > 0 ? moeda(r.falta) : "Meta batida"}'), "resposta da meta em tamanho contido (26px)");
ok(fonte.includes('text-[26px] font-extrabold leading-tight text-gray-50 sm:text-3xl">{r.qtdEsperando === 0 ? "Ninguém esperando"'), "resposta de retorno em tamanho contido (26px)");
ok(!fonte.includes("text-3xl font-extrabold leading-none text-gray-50 sm:text-4xl"), "sem titulo gigante nas respostas do topo");
ok(fonte.includes('elite-titulo-secao text-sm sm:text-base'), "titulo da secao de numeros contido");
ok(fonte.includes('text-lg font-extrabold leading-tight text-gray-50 sm:text-xl">{valor}'), "valores dos cartoes de venda contidos");
ok(fonte.includes('text-xl font-extrabold leading-tight text-gray-50">{c.valor}'), "valores dos cartoes do dia contidos");
ok(fonte.includes("onClick={() => irPara(\"motor\")} aria-label=\"Ver as vendas por trás da meta\""), "resposta da meta continua clicavel");
ok(fonte.includes("r.fraseProjecao"), "projecao do mes continua na resposta");
ok(!fonte.includes('bg-[#000000]/90 sticky top-0 z-10 backdrop-blur'), "topo fixo sem desfoque (sem repintura duplicada)");
ok(!fonte.includes('bg-[#121212]/95 shadow-lg backdrop-blur'), "cartao do rodape sem desfoque");
ok(fonte.includes('aria-label="Fechar aviso"'), "cartao do rodape tem botao Fechar");
ok(fonte.includes("if (fechado) return null;"), "fechar some com o cartao");
ok(fonte.includes("pb-36"), "espaco reservado no fim para nada ficar atras do cartao");
ok(!html.includes("will-change:transform"), "sem camada forcada no letreiro");
ok(fonte.includes('{ id: 99, v: "2026.12.08.8300", t: "Tela inicial mais limpa e fácil de ler"'), "novidade 99 registrada");

console.log(falhas === 0 ? "\nPR89 home visual: tudo verde" : "\nPR89 home visual: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
