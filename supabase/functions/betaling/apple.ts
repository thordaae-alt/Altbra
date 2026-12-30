// Kontrollerer at noe virkelig er signert av App Store: hele sertifikatkjeden opp til Apples egen rot.
import * as x509 from "npm:@peculiar/x509@1.12.3";

// Apple Root CA - G3, publisert av Apple på support.apple.com/105116
export const APPLE_ROOT_G3 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179";
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s)));
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function verify(jws: string, root = APPLE_ROOT_G3): Promise<any> {
  if (typeof jws !== "string" || jws.length > 30000) throw new Error("ugyldig");
  const [h, p, s] = jws.split("."); const head = json(h);
  if (head.alg !== "ES256" || head.x5c?.length !== 3) throw new Error("ugyldig hode");
  const [leaf, mid, top] = head.x5c.map((c: string) => new x509.X509Certificate(c));
  if (hex(await crypto.subtle.digest("SHA-256", top.rawData)) !== root) throw new Error("feil rot");
  const body = json(p); const date = new Date(body.signedDate ?? NaN);
  if (isNaN(+date) || +date > Date.now() + 300000) throw new Error("feil dato");
  if (!await mid.verify({ publicKey: top.publicKey, date }) || !await leaf.verify({ publicKey: mid.publicKey, date })) throw new Error("feil kjede");
  // Apples egne merker for App Store-signering. Uten dem kunne et annet Apple-sertifikat blitt brukt.
  if (!leaf.getExtension("1.2.840.113635.100.6.11.1") || !mid.getExtension("1.2.840.113635.100.6.2.1")) throw new Error("feil sertifikat");
  const key = await leaf.publicKey.export({ name: "ECDSA", namedCurve: "P-256" }, ["verify"]);
  if (!await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, bytes(s), new TextEncoder().encode(`${h}.${p}`))) throw new Error("feil signatur");
  return body;
}

export const BUNDLE = "no.altbra.app";
export const PRODUCTS = ["no.altbra.maaned", "no.altbra.aar", "no.altbra.flere"];
const iso = (ms?: number) => ms ? new Date(ms).toISOString() : null;
const uuid = (t?: string) => t && /^[0-9a-f-]{36}$/i.test(t) ? t : null;
export function purchase(tx: any, renewal?: any) {
  if (tx.bundleId !== BUNDLE || !PRODUCTS.includes(tx.productId)) throw new Error("feil app");
  if (renewal && renewal.originalTransactionId !== tx.originalTransactionId) throw new Error("ulike kjøp");
  return { id: String(tx.originalTransactionId), product: tx.productId, env: tx.environment, expires: iso(tx.expiresDate), revoked: iso(tx.revocationDate), signed: iso(tx.signedDate),
    trial: tx.offerType === 1 && (tx.offerDiscountType === "FREE_TRIAL" || tx.price === 0), grace: iso(renewal?.gracePeriodExpiresDate),
    autoRenew: renewal ? renewal.autoRenewStatus === 1 : null, token: uuid(tx.appAccountToken) };
}
