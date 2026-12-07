/**
 * POST /api/voz — narração com IA (Qwen3-TTS, Alibaba Model Studio).
 * Corpo: { action: "speak", texto, voz, vozPersonalizada }.
 * A "Voz com IA para o mascote e a VSL" do Em breve vira função de verdade:
 * o texto vira áudio em português, com a voz escolhida, e volta o link do
 * áudio para ouvir e baixar. O link do áudio vale por 24 horas (regra do
 * fornecedor): baixe o áudio se for usar depois. Sem inventar áudio: sem a
 * chave, nada é gerado e o front mostra a mensagem honesta.
 * Chave: o servidor usa SÓ UMA chave centralizada (variável de ambiente
 * DASHSCOPE_API_KEY no Vercel), criada uma única vez na configuração do servidor.
 * A chave nunca vai para o código do cliente e nunca aparece na resposta.
 * Endpoint oficial (não streaming): POST
 * https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation
 * com { model: "qwen3-tts-flash", input: { text, voice, language_type } }.
 * Limite do modelo: no máximo 600 caracteres por pedido. Vozes do sistema
 * confirmadas na documentação oficial (todas falam português): Cherry,
 * Serena, Ethan, Kai, Maia e Ryan. A voz personalizada é o id de uma voz
 * clonada criada na configuração do servidor no console do Model Studio (a partir
 * de um áudio curto de referência): o usuário só cola o id, nunca a chave.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";
import { escolherProvedorVoz, presetVozPorId, montarPedidoEleven, montarPedidoOpenAI, montarPedidoGemini, prepararTextoFalado, validarCloneVoz, PRESETS_VOZ, VOZES_ELEVEN } from "../voz-natural";

const DASHSCOPE_URL = "https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";
const MODELO_VOZ = "qwen3-tts-flash";
const LIMITE_TEXTO = 600;

/** Vozes do sistema confirmadas na documentação oficial (falam português). Pura, testável. */
export const VOZES_QWEN: { id: string; nome: string; desc: string }[] = [
  { id: "Cherry", nome: "Cherry", desc: "Jovem, alegre e natural" },
  { id: "Serena", nome: "Serena", desc: "Jovem, suave e calma" },
  { id: "Ethan", nome: "Ethan", desc: "Jovem, caloroso e animado" },
  { id: "Kai", nome: "Kai", desc: "Calmo e suave" },
  { id: "Maia", nome: "Maia", desc: "Inteligente e gentil" },
  { id: "Ryan", nome: "Ryan", desc: "Ritmado e teatral" },
];

/** Só a chave centralizada do servidor: o usuário nunca cola chave. Pura, testável. */
export function resolverChaveVoz(chaveServidor: string | undefined | null): { chave: string; origem: "centralizada" | "nenhuma" } {
  const central = String(chaveServidor || "").trim();
  if (central) return { chave: central, origem: "centralizada" };
  return { chave: "", origem: "nenhuma" };
}

/** Pura, testável: valida o pedido antes de chamar o serviço de voz. */
export function validarPedidoVoz(texto: unknown, voz: unknown, vozPersonalizada: unknown): { ok: boolean; erro: string } {
  const t = String(texto || "").trim();
  if (t.length < 3) return { ok: false, erro: "escreva o texto que você quer ouvir" };
  if (t.length > LIMITE_TEXTO) return { ok: false, erro: "texto grande demais: o limite é " + LIMITE_TEXTO + " caracteres por narração" };
  const v = String(voz || "").trim();
  const vp = String(vozPersonalizada || "").trim();
  if (!v && !vp) return { ok: false, erro: "escolha uma voz" };
  if (v && !VOZES_QWEN.some(x => x.id === v)) return { ok: false, erro: "voz desconhecida" };
  if (vp && vp.length > 120) return { ok: false, erro: "id da voz personalizada grande demais" };
  return { ok: true, erro: "" };
}

/** Pura, testável: escolhe a voz efetiva (a personalizada vence a do sistema). */
export function escolherVoz(voz: string, vozPersonalizada: string): string {
  const vp = String(vozPersonalizada || "").trim();
  if (vp) return vp;
  const v = String(voz || "").trim();
  return VOZES_QWEN.some(x => x.id === v) ? v : "Cherry";
}

/** Pura, testável: monta o corpo da chamada ao Model Studio. */
export function montarCorpoVoz(texto: string, voz: string): { model: string; input: { text: string; voice: string; language_type: string } } {
  return {
    model: MODELO_VOZ,
    input: { text: String(texto).trim(), voice: voz, language_type: "Portuguese" },
  };
}

/** Pura, testável: tira a URL do áudio da resposta do Model Studio. */
export function extrairAudioVoz(j: any): { url: string; expiraEm: number } {
  const audio = j?.output?.audio || {};
  return {
    url: String(audio.url || "").trim(),
    expiraEm: Number(audio.expires_at || 0) || 0,
  };
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    if (action === "catalogo-natural") {
      const esc = escolherProvedorVoz(process.env);
      return res.status(200).json({ ok: true, provedor: esc.provedor, natural: esc.natural, motivo: esc.motivo, presets: PRESETS_VOZ, vozesEleven: VOZES_ELEVEN, vozesQwen: VOZES_QWEN });
    }
    if (action === "validar-clone") {
      const vc = validarCloneVoz({ consentimento: req.body?.consentimento, nome: req.body?.nome, amostraSeg: req.body?.amostraSeg });
      return res.status(vc.ok ? 200 : 400).json(vc.ok ? { ok: true, aviso: "clone autorizado: a voz nasce só com o seu aceite e fica ligada à sua conta" } : { error: vc.erro });
    }
    const speakSemVoz = action === "speak" && !String(req.body?.voz || "").trim() && !String(req.body?.vozPersonalizada || "").trim();
    if (action === "falar-natural" || speakSemVoz) {
      const textoBruto = String(req.body?.texto || "");
      if (textoBruto.trim().length < 3) return res.status(400).json({ error: "escreva o texto que você quer ouvir" });
      const preset = presetVozPorId(String(req.body?.preset || req.body?.estilo || "natural"));
      const texto = prepararTextoFalado(textoBruto, preset);
      const esc = escolherProvedorVoz(process.env);
      if (esc.provedor === "navegador") {
        return res.status(200).json({ ok: true, caminho: "navegador", preset, texto, aviso: "a voz premium está a caminho: por enquanto o sistema fala com a voz mais natural do seu aparelho" });
      }
      if (esc.provedor === "elevenlabs") {
        const p = montarPedidoEleven(texto, String(req.body?.vozEleven || ""), preset);
        const r = await fetch(p.url, { method: "POST", headers: { "xi-api-key": String(process.env.ELEVENLABS_API_KEY || ""), "Content-Type": "application/json", Accept: "audio/mpeg" }, body: JSON.stringify(p.corpo) });
        if (!r.ok) return res.status(200).json({ ok: true, caminho: "navegador", navegador: true, preset, texto, aviso: "A voz premium não respondeu agora: quem fala é a voz mais natural do seu aparelho." });
        const buf = Buffer.from(await r.arrayBuffer());
        return res.status(200).json({ ok: true, caminho: "elevenlabs", preset: preset.id, audioBase64: buf.toString("base64"), formato: "mp3" });
      }
      if (esc.provedor === "openai") {
        const p = montarPedidoOpenAI(texto, preset);
        const r = await fetch(p.url, { method: "POST", headers: { Authorization: "Bearer " + String(process.env.OPENAI_API_KEY || ""), "Content-Type": "application/json" }, body: JSON.stringify(p.corpo) });
        if (!r.ok) return res.status(200).json({ ok: true, caminho: "navegador", navegador: true, preset, texto, aviso: "A voz premium não respondeu agora: quem fala é a voz mais natural do seu aparelho." });
        const buf = Buffer.from(await r.arrayBuffer());
        return res.status(200).json({ ok: true, caminho: "openai", preset: preset.id, audioBase64: buf.toString("base64"), formato: "mp3" });
      }
      if (esc.provedor === "gemini") {
        const p = montarPedidoGemini(texto, preset);
        const r = await fetch(p.url + "?key=" + encodeURIComponent(String(process.env.GEMINI_API_KEY || "")), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p.corpo) });
        const j: any = await r.json().catch(() => ({}));
        const dados = j?.candidates?.[0]?.content?.parts?.find((x: any) => x?.inlineData?.data)?.inlineData?.data || "";
        if (!r.ok || !dados) return res.status(200).json({ ok: true, caminho: "navegador", navegador: true, preset, texto, aviso: "A voz premium não respondeu agora: quem fala é a voz mais natural do seu aparelho." });
        return res.status(200).json({ ok: true, caminho: "gemini", preset: preset.id, audioBase64: dados, formato: "pcm" });
      }
      // qwen: cai no fluxo speak abaixo
    }
    if (action !== "speak" && action !== "falar-natural") return res.status(400).json({ error: "ação inválida" });
    const texto = String(req.body?.texto || "");
    const voz = String(req.body?.voz || "");
    const vozPersonalizada = String(req.body?.vozPersonalizada || "");
    const v = validarPedidoVoz(texto, voz, vozPersonalizada);
    if (!v.ok) return res.status(400).json({ error: v.erro });
    const r0 = resolverChaveVoz(process.env.DASHSCOPE_API_KEY);
    if (!r0.chave) return res.status(400).json({ error: "a narração com IA está a caminho: enquanto isso, grave a sua voz ou use o texto pronto para narrar." });
    const vozEfetiva = escolherVoz(voz, vozPersonalizada);
    const r = await fetch(DASHSCOPE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + r0.chave },
      body: JSON.stringify(montarCorpoVoz(texto, vozEfetiva)),
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(400).json({ error: (j?.message || j?.code) || "a narração não respondeu agora: tente de novo em instantes." });
    const a = extrairAudioVoz(j);
    if (!a.url) return res.status(400).json({ error: "o Model Studio não devolveu o áudio" });
    return res.status(200).json({ ok: true, audioUrl: a.url, voz: vozEfetiva, modelo: "Qwen3-TTS (Model Studio)", expiraEm: a.expiraEm, aviso: "O link do áudio vale por 24 horas: baixe o áudio se for usar depois." });
  } catch {
    return res.status(500).json({ error: "falha ao gerar a narração" });
  }
}
