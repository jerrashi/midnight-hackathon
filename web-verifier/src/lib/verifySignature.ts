// ECDSA P-256 verification (spec §6: "matches Secure Enclave's native curve").
//
// Secure Enclave signatures are DER-encoded ASN.1; Web Crypto's `verify`
// wants raw (r || s) fixed-width concatenation, so we convert.

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Converts a DER ECDSA signature to raw (r || s), each 32 bytes for P-256. */
function derToRaw(der: Uint8Array): Uint8Array {
  // SEQUENCE(len) INTEGER(len) r INTEGER(len) s
  let offset = 2; // skip SEQUENCE tag + length byte
  if (der[1] & 0x80) offset += der[1] & 0x7f; // long-form length

  function readInt(): Uint8Array {
    offset += 1; // INTEGER tag
    let len = der[offset];
    offset += 1;
    let bytes = der.slice(offset, offset + len);
    offset += len;
    // strip leading zero padding, then left-pad to 32 bytes
    while (bytes.length > 32 && bytes[0] === 0) bytes = bytes.slice(1);
    if (bytes.length < 32) {
      const padded = new Uint8Array(32);
      padded.set(bytes, 32 - bytes.length);
      bytes = padded;
    }
    return bytes;
  }

  const r = readInt();
  const s = readInt();
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

/**
 * Verifies an ECDSA P-256 signature over `payload` using the given raw
 * SubjectPublicKeyInfo (DER, base64-encoded) — see types.ts `pubkey_spki_b64`
 * for why the raw key (not just its hash) has to travel with the response.
 */
export async function verifyEcdsaP256(
  payload: string,
  signatureB64: string,
  pubkeySpkiB64: string
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    "spki",
    base64ToBytes(pubkeySpkiB64) as BufferSource,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  );

  const sigDer = base64ToBytes(signatureB64);
  const sigRaw = derToRaw(sigDer);

  return crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    sigRaw as BufferSource,
    new TextEncoder().encode(payload)
  );
}

/**
 * SHA-256 of raw SPKI bytes, as "0x" + lowercase hex — must match Agent B's
 * pubkey_hash (Swift's SecureEnclaveKeyManager.publicKeyHash() produces plain
 * hex; the "0x" prefix here matches Agent A's HANDOFF.md wire convention for
 * Bytes<32> values, so this same string is also what gets passed to
 * checkCommitment()). NOT base64 — an earlier version of this function used
 * base64, which silently never matches Swift's hex output even when the
 * underlying key bytes are identical.
 */
export async function sha256Hex(spkiB64: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", base64ToBytes(spkiB64) as BufferSource);
  const bytes = new Uint8Array(digest);
  return "0x" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
