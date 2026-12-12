import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify as cryptoVerify } from 'node:crypto';
import { ApiError } from './http-utils.mjs';

export function toBase64Url(buf) {
  return Buffer.from(buf).toString('base64url');
}

export function fromBase64Url(str) {
  const s = String(str || '').trim();
  if (!s) return Buffer.alloc(0);
  return Buffer.from(s, 'base64url');
}

export function generateChallenge() {
  return randomBytes(32).toString('base64url');
}

function sha256Buf(data) {
  return createHash('sha256').update(data).digest();
}

function safeEqualBuf(a, b) {
  if (!Buffer.isBuffer(a) || !Buffer.isBuffer(b) || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Minimal RFC 8949 CBOR decoder supporting WebAuthn attestationObject & COSE keys.
 * Returns { value, offset } so callers can parse COSE keys embedded inside authenticatorData.
 */
export function decodeCborAt(buf, startOffset = 0) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  let pos = startOffset;

  function readUint(addl) {
    if (addl < 24) return addl;
    if (addl === 24) {
      const v = b.readUInt8(pos);
      pos += 1;
      return v;
    }
    if (addl === 25) {
      const v = b.readUInt16BE(pos);
      pos += 2;
      return v;
    }
    if (addl === 26) {
      const v = b.readUInt32BE(pos);
      pos += 4;
      return v;
    }
    if (addl === 27) {
      const hi = b.readUInt32BE(pos);
      const lo = b.readUInt32BE(pos + 4);
      pos += 8;
      return hi * 0x100000000 + lo;
    }
    throw new Error('Unsupported CBOR additional info');
  }

  function decodeItem() {
    if (pos >= b.length) throw new Error('Unexpected end of CBOR');
    const head = b[pos++];
    const major = head >> 5;
    const addl = head & 0x1f;

    if (major === 0) return readUint(addl);
    if (major === 1) return -1 - readUint(addl);
    if (major === 2) {
      const len = readUint(addl);
      const slice = b.subarray(pos, pos + len);
      pos += len;
      return Buffer.from(slice);
    }
    if (major === 3) {
      const len = readUint(addl);
      const str = b.subarray(pos, pos + len).toString('utf8');
      pos += len;
      return str;
    }
    if (major === 4) {
      const len = readUint(addl);
      const arr = [];
      for (let i = 0; i < len; i++) arr.push(decodeItem());
      return arr;
    }
    if (major === 5) {
      const len = readUint(addl);
      const map = new Map();
      for (let i = 0; i < len; i++) {
        const k = decodeItem();
        const v = decodeItem();
        map.set(k, v);
      }
      return map;
    }
    if (major === 6) {
      readUint(addl); // skip semantic tag
      return decodeItem();
    }
    if (major === 7) {
      if (addl === 20) return false;
      if (addl === 21) return true;
      if (addl === 22) return null;
      if (addl === 23) return undefined;
      if (addl === 25) {
        pos += 2;
        return 0;
      }
      if (addl === 26) {
        const v = b.readFloatBE(pos);
        pos += 4;
        return v;
      }
      if (addl === 27) {
        const v = b.readDoubleBE(pos);
        pos += 8;
        return v;
      }
      return null;
    }
    throw new Error('Invalid CBOR major type');
  }

  const value = decodeItem();
  return { value, offset: pos };
}

function normalizeEcCoord(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0 || buf.length > 33) return null;
  if (buf.length === 32) return buf;
  if (buf.length === 33 && buf[0] === 0) return buf.subarray(1);
  if (buf.length < 32) {
    const out = Buffer.alloc(32, 0);
    buf.copy(out, 32 - buf.length);
    return out;
  }
  return null;
}

/**
 * Converts a COSE Key Map (ES256 / P-256, Ed25519 / EdDSA, or RS256) into an SPKI PEM string using Node native crypto.
 */
export function coseKeyToSpkiPem(coseMap) {
  if (!(coseMap instanceof Map)) {
    throw new ApiError(400, 'passkey_invalid_cose_key');
  }
  const kty = coseMap.get(1);
  const alg = coseMap.get(3);

  // EC2 (kty = 2), ES256 (alg = -7), P-256 (crv = 1)
  if (kty === 2 && alg === -7) {
    const crv = coseMap.get(-1);
    const x = normalizeEcCoord(coseMap.get(-2));
    const y = normalizeEcCoord(coseMap.get(-3));
    if (crv !== 1 || !x || !y) {
      throw new ApiError(400, 'passkey_unsupported_ec_curve');
    }
    const pubKey = createPublicKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: x.toString('base64url'),
        y: y.toString('base64url'),
      },
      format: 'jwk',
    });
    return {
      algorithm: -7,
      publicKeySpki: pubKey.export({ type: 'spki', format: 'pem' }).toString(),
    };
  }

  // OKP (kty = 1), EdDSA (alg = -8), Ed25519 (crv = 6)
  if (kty === 1 && alg === -8) {
    const crv = coseMap.get(-1);
    const x = coseMap.get(-2);
    if (crv !== 6 || !Buffer.isBuffer(x) || x.length !== 32) {
      throw new ApiError(400, 'passkey_unsupported_okp_curve');
    }
    const pubKey = createPublicKey({
      key: {
        kty: 'OKP',
        crv: 'Ed25519',
        x: x.toString('base64url'),
      },
      format: 'jwk',
    });
    return {
      algorithm: -8,
      publicKeySpki: pubKey.export({ type: 'spki', format: 'pem' }).toString(),
    };
  }

  // RSA (kty = 3), RS256 (alg = -257)
  if (kty === 3 && alg === -257) {
    const n = coseMap.get(-1);
    const e = coseMap.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e) || n.length < 128) {
      throw new ApiError(400, 'passkey_invalid_rsa_key');
    }
    const pubKey = createPublicKey({
      key: {
        kty: 'RSA',
        n: n.toString('base64url'),
        e: e.toString('base64url'),
      },
      format: 'jwk',
    });
    return {
      algorithm: -257,
      publicKeySpki: pubKey.export({ type: 'spki', format: 'pem' }).toString(),
    };
  }

  throw new ApiError(400, 'passkey_unsupported_algorithm');
}

export function isIpLiteralHost(hostname) {
  const h = String(hostname || '').trim().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) return true;
  if (h.includes(':')) return true;
  return false;
}

export function assertValidWebAuthnRpId(rpId) {
  if (isIpLiteralHost(rpId)) {
    throw new ApiError(400, 'passkey_ip_origin_unsupported');
  }
  return rpId;
}

function parseHostnameFromHeaderHost(rawHost) {
  const s = String(rawHost || '').split(',')[0].trim();
  if (!s) return '';
  try {
    return new URL(`http://${s}`).hostname.toLowerCase();
  } catch {
    return s.split(':')[0].toLowerCase();
  }
}

export function resolveRpIdFromRequest(req, siteUrl = '') {
  const origin = String(req?.headers?.origin || '').trim();
  if (origin) {
    try {
      return new URL(origin).hostname.toLowerCase();
    } catch {
      /* fallback */
    }
  }
  const fwdHost = parseHostnameFromHeaderHost(req?.headers?.['x-forwarded-host']);
  if (fwdHost) return fwdHost;
  const referer = String(req?.headers?.referer || '').trim();
  if (referer) {
    try {
      return new URL(referer).hostname.toLowerCase();
    } catch {
      /* fallback */
    }
  }
  const host = parseHostnameFromHeaderHost(req?.headers?.host);
  if (host) return host;
  try {
    return new URL(siteUrl || 'https://example.com').hostname.toLowerCase();
  } catch {
    return 'localhost';
  }
}

export function resolveAllowedWebAuthnOrigins(req, siteUrl = '') {
  const origins = new Set();
  const add = (raw) => {
    if (!raw) return;
    try {
      origins.add(new URL(raw).origin);
    } catch {
      /* ignore */
    }
  };
  add(siteUrl);
  if (req?.headers?.origin) add(String(req.headers.origin));
  if (req?.headers?.referer) add(String(req.headers.referer));
  const fwdHost = String(req?.headers?.['x-forwarded-host'] || '').split(',')[0].trim();
  const fwdProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  if (fwdHost) {
    if (fwdProto === 'http' || fwdProto === 'https') add(`${fwdProto}://${fwdHost}`);
    add(`https://${fwdHost}`);
    add(`http://${fwdHost}`);
  }
  const host = String(req?.headers?.host || '').trim();
  if (host) {
    add(`https://${host}`);
    add(`http://${host}`);
  }
  return origins;
}

const KNOWN_AAGUID_PROVIDERS = new Map([
  ['fbfc3007-154e-4ecc-8c0b-6e020557d7bd', 'iCloud Keychain'],
  ['dd4ec289-e01d-41c9-bb89-70fa845d4bf2', 'iCloud Keychain'],
  ['adce0002-35bc-c60a-648b-0b25f1f05503', 'Chrome on Mac (Touch ID)'],
  ['08987058-cadc-4b81-b6e1-30de50dcbe96', 'Windows Hello'],
  ['9ddd1817-af5a-4672-a2b9-3e3dd95000a9', 'Windows Hello'],
  ['6028b017-b1d4-4c02-b4b3-afcdafc96bb2', 'Windows Hello'],
  ['ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4', 'Google Password Manager'],
  ['bada5566-a7aa-401f-bd96-45619a55120d', '1Password'],
  ['d548826e-79b4-db40-a3d8-11116f7e8349', 'Bitwarden'],
  ['531126d6-e717-415c-9320-3d9aa6981239', 'Dashlane'],
  ['f3809540-7f14-49c1-a8b3-8f813b225541', 'KeePassXC'],
  ['2fc0579f-8113-47ea-b116-bb5a8db9202a', 'YubiKey 5 Series'],
  ['fa2b99dc-9e39-4257-8f92-4a30d23c4118', 'YubiKey 5 NFC'],
  ['f8a011f3-8c0a-4d15-8006-17111f9edc7d', 'YubiKey Bio'],
  ['cb69481e-8ff7-4039-93ec-0a2729a154a8', 'YubiKey 5 FIPS'],
  ['ee882879-721c-4913-9775-3dfcce97072a', 'YubiKey 5C'],
  ['0bb43545-fd2c-4185-87dd-feb0b2916ace', 'Android Keystore'],
  ['b93fd961-f2e6-462f-b122-82002247de78', 'Chrome on Android'],
]);

function formatAaguidUuid(buf) {
  if (!Buffer.isBuffer(buf) || buf.length !== 16) return '';
  const hex = buf.toString('hex').toLowerCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function resolvePasskeyProviderName(aaguid) {
  const key = String(aaguid || '').trim().toLowerCase();
  if (!key || key === '00000000-0000-0000-0000-000000000000') return '';
  return KNOWN_AAGUID_PROVIDERS.get(key) || '';
}

/**
 * Verifies a WebAuthn registration response (navigator.credentials.create).
 */
export function verifyPasskeyRegistration({
  clientDataJSON,
  attestationObject,
  expectedChallenge,
  expectedRpId,
  expectedOrigins,
}) {
  const clientDataBuf = fromBase64Url(clientDataJSON);
  if (clientDataBuf.length === 0) throw new ApiError(400, 'passkey_invalid_client_data');

  let clientData;
  try {
    clientData = JSON.parse(clientDataBuf.toString('utf8'));
  } catch {
    throw new ApiError(400, 'passkey_invalid_client_data');
  }

  if (clientData.type !== 'webauthn.create') {
    throw new ApiError(400, 'passkey_invalid_type');
  }
  if (!safeEqualBuf(Buffer.from(String(clientData.challenge || '')), Buffer.from(String(expectedChallenge || '')))) {
    throw new ApiError(400, 'passkey_challenge_mismatch');
  }
  if (!expectedOrigins.has(String(clientData.origin || ''))) {
    throw new ApiError(400, 'passkey_origin_mismatch');
  }

  const attBuf = fromBase64Url(attestationObject);
  if (attBuf.length < 16) throw new ApiError(400, 'passkey_invalid_attestation');

  let attMap;
  try {
    attMap = decodeCborAt(attBuf, 0).value;
  } catch {
    throw new ApiError(400, 'passkey_invalid_attestation');
  }
  if (!(attMap instanceof Map)) throw new ApiError(400, 'passkey_invalid_attestation');

  const authData = attMap.get('authData');
  if (!Buffer.isBuffer(authData) || authData.length < 55) {
    throw new ApiError(400, 'passkey_invalid_auth_data');
  }

  const rpIdHash = authData.subarray(0, 32);
  const expectedRpIdHash = sha256Buf(Buffer.from(expectedRpId, 'utf8'));
  if (!safeEqualBuf(rpIdHash, expectedRpIdHash)) {
    throw new ApiError(400, 'passkey_rpid_mismatch');
  }

  const flags = authData[32];
  const userPresent = Boolean(flags & 0x01);
  const hasAttestedCred = Boolean(flags & 0x40);
  if (!userPresent || !hasAttestedCred) {
    throw new ApiError(400, 'passkey_flags_invalid');
  }

  const counter = authData.readUInt32BE(33);
  // Bytes 37..52 = 16-byte AAGUID; bytes 53..54 = credIdLen
  const aaguid = formatAaguidUuid(authData.subarray(37, 53));
  const providerName = resolvePasskeyProviderName(aaguid);
  const credIdLen = authData.readUInt16BE(53);
  if (credIdLen <= 0 || 55 + credIdLen >= authData.length) {
    throw new ApiError(400, 'passkey_invalid_cred_id');
  }
  const credIdBuf = authData.subarray(55, 55 + credIdLen);
  const coseOffset = 55 + credIdLen;

  let coseMap;
  try {
    coseMap = decodeCborAt(authData, coseOffset).value;
  } catch {
    throw new ApiError(400, 'passkey_invalid_cose_key');
  }

  const { algorithm, publicKeySpki } = coseKeyToSpkiPem(coseMap);
  return {
    credentialId: toBase64Url(credIdBuf),
    publicKeySpki,
    algorithm,
    counter,
    aaguid,
    providerName,
  };
}

/**
 * Verifies a WebAuthn authentication assertion (navigator.credentials.get).
 */
export function verifyPasskeyAuthentication({
  clientDataJSON,
  authenticatorData,
  signature,
  publicKeySpki,
  storedCounter = 0,
  expectedChallenge,
  expectedRpId,
  expectedOrigins,
}) {
  const clientDataBuf = fromBase64Url(clientDataJSON);
  if (clientDataBuf.length === 0) throw new ApiError(400, 'passkey_invalid_client_data');

  let clientData;
  try {
    clientData = JSON.parse(clientDataBuf.toString('utf8'));
  } catch {
    throw new ApiError(400, 'passkey_invalid_client_data');
  }

  if (clientData.type !== 'webauthn.get') {
    throw new ApiError(400, 'passkey_invalid_type');
  }
  if (!safeEqualBuf(Buffer.from(String(clientData.challenge || '')), Buffer.from(String(expectedChallenge || '')))) {
    throw new ApiError(400, 'passkey_challenge_mismatch');
  }
  if (!expectedOrigins.has(String(clientData.origin || ''))) {
    throw new ApiError(400, 'passkey_origin_mismatch');
  }

  const authDataBuf = fromBase64Url(authenticatorData);
  const sigBuf = fromBase64Url(signature);
  if (authDataBuf.length < 37 || sigBuf.length < 16) {
    throw new ApiError(400, 'passkey_invalid_assertion');
  }

  const rpIdHash = authDataBuf.subarray(0, 32);
  const expectedRpIdHash = sha256Buf(Buffer.from(expectedRpId, 'utf8'));
  if (!safeEqualBuf(rpIdHash, expectedRpIdHash)) {
    throw new ApiError(400, 'passkey_rpid_mismatch');
  }

  const flags = authDataBuf[32];
  if (!(flags & 0x01)) {
    throw new ApiError(400, 'passkey_user_not_present');
  }

  const newCounter = authDataBuf.readUInt32BE(33);
  if (storedCounter > 0 && newCounter > 0 && newCounter <= storedCounter) {
    throw new ApiError(401, 'passkey_counter_rollback');
  }

  const signedPayload = Buffer.concat([authDataBuf, sha256Buf(clientDataBuf)]);
  let verified = false;
  try {
    const keyObj = createPublicKey(publicKeySpki);
    const hashAlg = keyObj.asymmetricKeyType === 'ed25519' ? null : 'sha256';
    verified = cryptoVerify(hashAlg, signedPayload, keyObj, sigBuf);
  } catch {
    verified = false;
  }

  if (!verified) {
    throw new ApiError(401, 'passkey_signature_invalid');
  }

  return {
    verified: true,
    counter: Math.max(storedCounter, newCounter),
  };
}
