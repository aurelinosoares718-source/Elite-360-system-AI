/**
 * Web Push de verdade (aviso na tela do celular com o sistema fechado),
 * sem dependências: VAPID (RFC 8292, JWT ES256) e criptografia da carga
 * (RFC 8291, aes128gcm) com o node:crypto.
 *
 * As chaves vivem só no servidor: VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY
 * (base64url; a privada é o escalar cru de 32 bytes, formato padrão das
 * bibliotecas Web Push). Sem as chaves, nada quebra: o sistema segue no
 * modo guiado e a tela de avisos mostra o benefício em breve.
 * VAPID_SUBJECT (opcional): "mailto:..." ou URL de contato do JWT.
 * Nenhuma chave aparece em resposta alguma, exceto a pública (que é
 * pública por natureza) e o par recém-gerado no fluxo de configuração,
 * devolvido uma única vez para o dono colar nas variáveis do servidor.
 */
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";

export interface InscricaoPush {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface CargaPush {
  titulo: string;
  corpo: string;
  url?: string;
  tag?: string;
}

type Env = Record<string, string | undefined>;
type FetchImpl = (url: string, init: any) => Promise<any>;

const b64url = (b: Buffer): string => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
const deB64url = (s: string): Buffer => Buffer.from(String(s || "").replace(/-/g, "+").replace(/_/g, "/"), "base64");

/** Pura, testável: o par VAPID está configurado e bem formado? */
export function vapidConfigurado(env: Env): boolean {
  const pub = deB64url(String(env.VAPID_PUBLIC_KEY || ""));
  const priv = deB64url(String(env.VAPID_PRIVATE_KEY || ""));
  return pub.length === 65 && pub[0] === 4 && priv.length === 32;
}

/** Pura, testável: a chave pública para o navegador assinar (ou ""). */
export function chavePublicaVapid(env: Env): string {
  return vapidConfigurado(env) ? String(env.VAPID_PUBLIC_KEY || "").trim() : "";
}

/**
 * Gera um par VAPID novo (P-256). Usado uma única vez na configuração do servidor
 * para colar nas variáveis do servidor; nada é guardado aqui.
 */
export function gerarParVapid(): { publicKey: string; privateKey: string } {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64url(ecdh.getPublicKey()), privateKey: b64url(ecdh.getPrivateKey()) };
}

/** Pura, testável: valida o formato de uma inscrição vinda do navegador. */
export function inscricaoValida(x: any): InscricaoPush | null {
  const endpoint = String(x?.endpoint || "").trim();
  const p256dh = String(x?.keys?.p256dh || x?.p256dh || "").trim();
  const auth = String(x?.keys?.auth || x?.auth || "").trim();
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 2000) return null;
  if (deB64url(p256dh).length !== 65 || deB64url(auth).length < 16) return null;
  return { endpoint, p256dh, auth };
}

function hmac(chave: Buffer, dados: Buffer): Buffer {
  return createHmac("sha256", chave).update(dados).digest();
}

/** HKDF-Expand (RFC 5869) com SHA-256, uma rodada basta para os tamanhos daqui. */
function expandir(prk: Buffer, info: Buffer, tamanho: number): Buffer {
  const blocos: Buffer[] = [];
  let t: Buffer = Buffer.alloc(0);
  let i = 1;
  while (Buffer.concat(blocos).length < tamanho) {
    t = hmac(prk, Buffer.concat([t, info, Buffer.from([i])]));
    blocos.push(t);
    i++;
  }
  return Buffer.concat(blocos).slice(0, tamanho);
}

/**
 * Criptografa a carga no formato aes128gcm (RFC 8291 + RFC 8188):
 * salt(16) + rs(4) + idlen(1) + chave pública efêmera(65) + texto cifrado.
 * Exportada para teste (decifra com a chave do aparelho simulado).
 */
export function criptografarCargaPush(inscricao: InscricaoPush, texto: string): Buffer {
  const uaPublica = deB64url(inscricao.p256dh);
  const authSecret = deB64url(inscricao.auth);
  const efemero = createECDH("prime256v1");
  efemero.generateKeys();
  const asPublica = efemero.getPublicKey();
  const segredo = efemero.computeSecret(uaPublica);
  // PRK_key = HKDF-Extract(salt=auth_secret, IKM=segredo ECDH)
  const prkKey = hmac(authSecret, segredo);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublica, asPublica]);
  const ikm = expandir(prkKey, keyInfo, 32);
  const salt = randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = expandir(prk, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16);
  const nonce = expandir(prk, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12);
  const claro = Buffer.concat([Buffer.from(texto, "utf8"), Buffer.from([2])]);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const cifrado = Buffer.concat([cipher.update(claro), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, rs, Buffer.from([asPublica.length]), asPublica, cifrado]);
}

/** Pura, testável: JWT VAPID (ES256) para a origem do endpoint. */
export function montarJwtVapid(env: Env, endpoint: string, agoraSegundos?: number): string {
  const aud = new URL(endpoint).origin;
  const agora = agoraSegundos || Math.floor(Date.now() / 1000);
  const cab = b64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" }), "utf8"));
  const corpo = b64url(Buffer.from(JSON.stringify({
    aud,
    exp: agora + 12 * 3600,
    sub: String(env.VAPID_SUBJECT || "mailto:suporte@elite360system.com.br").trim(),
  }), "utf8"));
  const dados = cab + "." + corpo;
  const priv = deB64url(String(env.VAPID_PRIVATE_KEY || ""));
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(priv);
  const publica = ecdh.getPublicKey();
  const jwk = {
    kty: "EC",
    crv: "P-256",
    d: b64url(priv),
    x: b64url(publica.slice(1, 33)),
    y: b64url(publica.slice(33, 65)),
  };
  const chave = createPrivateKey({ key: jwk as any, format: "jwk" });
  const assinatura = sign("sha256", Buffer.from(dados, "utf8"), { key: chave, dsaEncoding: "ieee-p1363" });
  return dados + "." + b64url(assinatura);
}

export interface ResultadoPush {
  ok: boolean;
  status: number;
  remover: boolean;
  guiado: boolean;
}

/**
 * Envia um push para um aparelho. Sem VAPID configurado, devolve guiado
 * (nada é enviado e nada quebra). 404/410 marcam a inscrição para remoção.
 */
export async function enviarPush(env: Env, inscricao: InscricaoPush, carga: CargaPush, opcoes?: { ttlSegundos?: number; urgencia?: string; fetchImpl?: FetchImpl }): Promise<ResultadoPush> {
  if (!vapidConfigurado(env)) return { ok: false, status: 0, remover: false, guiado: true };
  const valida = inscricaoValida({ endpoint: inscricao.endpoint, keys: { p256dh: inscricao.p256dh, auth: inscricao.auth } });
  if (!valida) return { ok: false, status: 0, remover: true, guiado: false };
  const corpo = criptografarCargaPush(valida, JSON.stringify({
    titulo: String(carga.titulo || "Elite 360 System AI").slice(0, 120),
    corpo: String(carga.corpo || "").slice(0, 300),
    url: String(carga.url || "/").slice(0, 300),
    tag: String(carga.tag || "elite-360").slice(0, 64),
  }));
  const jwt = montarJwtVapid(env, valida.endpoint);
  const f = opcoes?.fetchImpl || fetch;
  try {
    const r = await f(valida.endpoint, {
      method: "POST",
      headers: {
        Authorization: "vapid t=" + jwt + ", k=" + chavePublicaVapid(env),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(Math.max(60, Math.min(86400, opcoes?.ttlSegundos || 3600))),
        Urgency: opcoes?.urgencia || "normal",
      },
      body: corpo,
    });
    const status = Number(r?.status) || 0;
    return { ok: status >= 200 && status < 300, status, remover: status === 404 || status === 410, guiado: false };
  } catch {
    return { ok: false, status: 0, remover: false, guiado: false };
  }
}
