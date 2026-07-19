// Dev-mode only: signs a payload with a throwaway in-browser P-256 keypair
// so the "simulate phone" buttons exercise the *real* verify path (DER
// signature, SPKI export, hash check) instead of faking a "verified" result.
// A real device would do this in the Secure Enclave (spec §3); the crypto
// primitives here are identical, just software-backed.

function bytesToBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin);
}

export async function devSignPayload(payload: string) {
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );

  const spki = await crypto.subtle.exportKey("spki", keyPair.publicKey);
  const pubkey_spki_b64 = bytesToBase64(spki);

  const digest = await crypto.subtle.digest("SHA-256", spki);
  const pubkey_hash = bytesToBase64(digest);

  const sigRaw = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    keyPair.privateKey,
    new TextEncoder().encode(payload)
  );
  const signature = bytesToBase64(rawToDer(new Uint8Array(sigRaw)));

  return { signature, pubkey_spki_b64, pubkey_hash, signed_payload: payload };
}

/** Raw (r || s), 32 bytes each for P-256, -> minimal DER SEQUENCE(INTEGER,INTEGER). */
function rawToDer(raw: Uint8Array): Uint8Array {
  const r = trimAndPad(raw.slice(0, 32));
  const s = trimAndPad(raw.slice(32, 64));
  const body = [...encodeInt(r), ...encodeInt(s)];
  return new Uint8Array([0x30, body.length, ...body]);
}

function trimAndPad(bytes: Uint8Array): Uint8Array {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  return bytes.slice(i);
}

function encodeInt(bytes: Uint8Array): number[] {
  const needsPad = bytes[0] & 0x80;
  const body = needsPad ? [0, ...bytes] : [...bytes];
  return [0x02, body.length, ...body];
}
