/**
 * Voz única do sistema (7400): Kokoro aberto rodando no servidor, voz
 * brasileira masculina travada (pm_alex) para tudo que o sistema fala:
 * tour, leituras e respostas faladas. Gratuita e sem limite de uso:
 * nenhum provedor pago, nenhuma chave, nenhuma cota de IA consumida.
 * Os estilos mudam só o ritmo, nunca a voz. A fonemização em pt-BR é
 * feita pelo eSpeak-NG aberto embutido. Se o motor falhar, o chamador
 * cai para a voz do aparelho como emergência, nunca para o silêncio.
 */
import { limparTextoFaladoServidor, prepararTextoFalado } from "./voz-natural";

/** A voz travada do sistema: uma só, em todo caminho de fala. */
export const VOZ_SISTEMA = { id: "pm_alex", nome: "Voz do sistema", idioma: "pt-br" } as const;

const MODELO = "onnx-community/Kokoro-82M-v1.0-ONNX";
const URL_VOZ = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/" + VOZ_SISTEMA.id + ".bin";
const TAXA = 24000;

/** Pura, testável: ritmo por estilo (a voz nunca muda, só o ritmo). */
export function velocidadeEstilo(estiloId: unknown): number {
  const ritmos: Record<string, number> = { natural: 1.0, locutor: 0.98, animado: 1.08, calmo: 0.9, comercial: 1.02, narrador: 0.92, acolhedora: 0.96, animada: 1.1 };
  return ritmos[String(estiloId || "").trim().toLowerCase()] || 1.0;
}

/** Pura, testável: limpa a saída do fonemizador para o vocabulário do motor. */
export function limparFonemas(bruto: unknown): string {
  return String(bruto || "")
    .replace(/_/g, "")
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Pura, testável: parte o texto em frases curtas para gerar trecho a trecho. */
export function partirFrasesVoz(texto: unknown): string[] {
  const t = String(texto || "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  const frases = t.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) || [t];
  const trechos: string[] = [];
  let atual = "";
  const empurrar = () => { if (atual.trim()) trechos.push(atual.trim()); atual = ""; };
  for (const fraseBruta of frases) {
    let frase = fraseBruta.trim();
    while (frase.length > 340) {
      const corte = frase.lastIndexOf(",", 340);
      const pos = corte > 120 ? corte + 1 : 340;
      const parte = frase.slice(0, pos).trim();
      if (atual && (atual + " " + parte).length > 340) empurrar();
      atual = (atual + " " + parte).trim();
      empurrar();
      frase = frase.slice(pos).trim();
    }
    if (!frase) continue;
    if (atual && (atual + " " + frase).length > 340) empurrar();
    atual = (atual + " " + frase).trim();
    if (atual.length >= 140) empurrar();
  }
  empurrar();
  return trechos;
}

/** Pura, testável: codifica amostras mono em WAV 16 bits (base64). */
export function codificarWavBase64(amostras: Float32Array, taxa = TAXA): string {
  const n = amostras.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVEfmt ", 8, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(taxa, 24);
  buf.writeUInt32LE(taxa * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, amostras[i]));
    buf.writeInt16LE(Math.round(v < 0 ? v * 32768 : v * 32767), 44 + i * 2);
  }
  return buf.toString("base64");
}

interface MotorVoz {
  gerarTrecho(fonemas: string, velocidade: number): Promise<Float32Array>;
  fonemizar(texto: string): string;
}

let motorPromise: Promise<MotorVoz> | null = null;

async function carregarMotor(): Promise<MotorVoz> {
  const transformers: any = await import("@huggingface/transformers");
  const { StyleTextToSpeech2Model, AutoTokenizer, Tensor, env } = transformers;
  env.cacheDir = "/tmp/elite-voz-cache";
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  const [modelo, tokenizer] = await Promise.all([
    StyleTextToSpeech2Model.from_pretrained(MODELO, { dtype: "q8", device: "cpu" }),
    AutoTokenizer.from_pretrained(MODELO),
  ]);
  const respVoz = await fetch(URL_VOZ);
  if (!respVoz.ok) throw new Error("voz do sistema indisponível");
  const voz = new Float32Array(await respVoz.arrayBuffer());
  // O fonemizador é um módulo ES puro: o import dinâmico nativo é
  // necessário porque a compilação para CommonJS transformaria o
  // import() em require(), que não carrega módulo ES.
  const importarEsm = new Function("s", "return import(s)") as (s: string) => Promise<any>;
  const espeakMod: any = await importarEsm("@echogarden/espeak-ng-emscripten");
  const EspeakNg = espeakMod.default || espeakMod;
  const modulo = await EspeakNg();
  const trabalhador = new modulo.eSpeakNGWorker();
  trabalhador.set_voice(VOZ_SISTEMA.idioma);
  return {
    fonemizar(texto: string): string {
      const bruto = trabalhador.synthesize_and_get_phonemes(texto, () => false);
      return limparFonemas(bruto);
    },
    async gerarTrecho(fonemas: string, velocidade: number): Promise<Float32Array> {
      const { input_ids } = tokenizer(fonemas, { truncation: true });
      const len = Number(input_ids.dims[input_ids.dims.length - 1] || 0);
      const inicio = 256 * Math.min(Math.max(len - 2, 0), 509);
      const estilo = voz.slice(inicio, inicio + 256);
      const saida = await modelo({
        input_ids,
        style: new Tensor("float32", estilo, [1, 256]),
        speed: new Tensor("float32", [velocidade], [1]),
      });
      return saida.waveform.data as Float32Array;
    },
  };
}

function motor(): Promise<MotorVoz> {
  if (!motorPromise) {
    motorPromise = carregarMotor().catch((e) => { motorPromise = null; throw e; });
  }
  return motorPromise;
}

const cacheFala = new Map<string, { audioBase64: string; quando: number }>();

/**
 * Gera a fala com a voz travada do sistema. Devolve null em qualquer
 * falha (o chamador decide a emergência). Cache em memória por texto e
 * estilo: repetir o mesmo Ouvir não gera de novo.
 */
export async function gerarFalaSistema(textoBruto: unknown, estiloId: unknown): Promise<{ audioBase64: string; mime: string; caracteres: number } | null> {
  const estilo = String(estiloId || "natural").trim().toLowerCase() || "natural";
  const texto = prepararTextoFalado(limparTextoFaladoServidor(String(textoBruto || "")), { id: estilo, nome: estilo, desc: "", ritmo: velocidadeEstilo(estilo), calor: 0.6, estabilidade: 0.5, pausaMs: 260 } as any);
  if (texto.length < 2) return null;
  const chave = estilo + "|" + texto;
  const emCache = cacheFala.get(chave);
  if (emCache && Date.now() - emCache.quando < 6 * 60 * 60 * 1000) {
    return { audioBase64: emCache.audioBase64, mime: "audio/wav", caracteres: texto.length };
  }
  try {
    const m = await motor();
    const trechos = partirFrasesVoz(texto);
    if (!trechos.length) return null;
    const partes: Float32Array[] = [];
    const silencio = new Float32Array(Math.round(TAXA * 0.12));
    const velocidade = velocidadeEstilo(estilo);
    for (let i = 0; i < trechos.length; i++) {
      const fonemas = m.fonemizar(trechos[i]);
      if (!fonemas) continue;
      const onda = await m.gerarTrecho(fonemas, velocidade);
      if (onda && onda.length) {
        if (partes.length) partes.push(silencio);
        partes.push(onda);
      }
    }
    if (!partes.length) return null;
    const total = partes.reduce((s, p) => s + p.length, 0);
    const junto = new Float32Array(total);
    let pos = 0;
    for (const p of partes) { junto.set(p, pos); pos += p.length; }
    const audioBase64 = codificarWavBase64(junto);
    cacheFala.set(chave, { audioBase64, quando: Date.now() });
    if (cacheFala.size > 80) cacheFala.delete(cacheFala.keys().next().value as string);
    return { audioBase64, mime: "audio/wav", caracteres: texto.length };
  } catch (e) {
    console.error("[voz-sistema] falha ao gerar fala:", e instanceof Error ? e.message : String(e));
    return null;
  }
}
