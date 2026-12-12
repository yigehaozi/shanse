/**
 * Shanse · Zero-Dependency Self-Hosted Proof-of-Work (SHA-256) Solver
 * Runs a compact, allocation-free pure-JS SHA-256 inner loop inside a pool of
 * inline Blob Web Workers (with graceful chunked main-thread fallback) so it works
 * at native-like speed across HTTP/HTTPS origins without WASM or external CDNs.
 */

export type PowScope =
  | 'register'
  | 'forgot_password'
  | 'comment'
  | 'guestbook'
  | 'friend_link'
  | 'domain_inquiry'

export type PowDifficulty = 'low' | 'medium' | 'high'

export interface PowCaptchaSettings {
  enabled: boolean
  difficulty: PowDifficulty
  scopes: Record<PowScope, boolean>
  bypassSignedIn: boolean
}

export interface PowChallenge {
  id: string
  salt: string
  scope: PowScope
  count: number
  bits: number
  exp: number
  sig: string
}

export interface PowChallengeResponse {
  enabled: boolean
  required: boolean
  difficulty: PowDifficulty
  challenge: PowChallenge | null
}

export interface PowRedeemResponse {
  token: string
  expiresAt: number
  scope: PowScope
}

export const DEFAULT_POW_CAPTCHA_SETTINGS: PowCaptchaSettings = {
  enabled: true,
  difficulty: 'medium',
  scopes: {
    register: true,
    forgot_password: false,
    comment: false,
    guestbook: false,
    friend_link: false,
    domain_inquiry: false,
  },
  bypassSignedIn: true,
}

export function isPowScopeRequired(
  settings: PowCaptchaSettings | null | undefined,
  scope: PowScope,
  isSignedIn: boolean,
): boolean {
  const cfg = settings || DEFAULT_POW_CAPTCHA_SETTINGS
  if (!cfg.enabled) return false
  if (!cfg.scopes?.[scope]) return false
  if (cfg.bypassSignedIn && isSignedIn && (scope === 'comment' || scope === 'guestbook')) {
    return false
  }
  return true
}

export class PowApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

export async function requestPowChallenge(
  scope: PowScope,
  signal?: AbortSignal,
): Promise<PowChallengeResponse> {
  const res = await fetch('/api/pow/challenge', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope }),
    signal,
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    throw new PowApiError(res.status, typeof data.error === 'string' ? data.error : `http_${res.status}`)
  }
  return data as unknown as PowChallengeResponse
}

export async function redeemPowSolutions(
  challenge: PowChallenge,
  solutions: number[],
  signal?: AbortSignal,
): Promise<PowRedeemResponse> {
  const res = await fetch('/api/pow/redeem', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challenge, solutions }),
    signal,
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    throw new PowApiError(res.status, typeof data.error === 'string' ? data.error : `http_${res.status}`)
  }
  return data as unknown as PowRedeemResponse
}

/**
 * Pure-JS FIPS 180-4 SHA-256 for short ASCII inputs (`salt:index:nonce`, < 55 bytes → single 64-byte block).
 * Falls back cleanly to multi-block if prefix+nonce ever exceeds 55 bytes.
 * Returns true if the SHA-256 digest starts with `bits` leading zero bits (`1 <= bits <= 31`).
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function sha256HasLeadingZeroBits(msg: string, bits: number, W: Uint32Array): boolean {
  const len = msg.length
  const totalBlocks = ((len + 9 + 63) >> 6)
  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19

  for (let blk = 0; blk < totalBlocks; blk++) {
    const base = blk << 6
    for (let i = 0; i < 16; i++) {
      const o = base + (i << 2)
      let w = 0
      for (let b = 0; b < 4; b++) {
        const idx = o + b
        let byte = 0
        if (idx < len) byte = msg.charCodeAt(idx) & 0xff
        else if (idx === len) byte = 0x80
        w = (w << 8) | byte
      }
      W[i] = w >>> 0
    }
    if (blk === totalBlocks - 1) {
      W[14] = (len >>> 29) >>> 0
      W[15] = (len << 3) >>> 0
    }

    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15]
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3)
      const w2 = W[i - 2]
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10)
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
      const ch = (e & f) ^ (~e & g)
      const t1 = (h + S1 + ch + SHA256_K[i] + W[i]) >>> 0
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      h = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }

    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  return (h0 >>> (32 - bits)) === 0
}

/**
 * Self-contained inline Blob Web Worker source string.
 * Receives `{ salt, bits, index }` messages and replies `{ index, nonce }`.
 */
const WORKER_SOURCE = `
const K = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
]);
const W = new Uint32Array(64);
function check(msg, shift) {
  const len = msg.length;
  const blocks = (len + 9 + 63) >> 6;
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,
      h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
  for (let blk = 0; blk < blocks; blk++) {
    const base = blk << 6;
    for (let i = 0; i < 16; i++) {
      const o = base + (i << 2);
      let w = 0;
      for (let b = 0; b < 4; b++) {
        const idx = o + b;
        let byte = 0;
        if (idx < len) byte = msg.charCodeAt(idx) & 0xff;
        else if (idx === len) byte = 0x80;
        w = (w << 8) | byte;
      }
      W[i] = w >>> 0;
    }
    if (blk === blocks - 1) {
      W[14] = (len >>> 29) >>> 0;
      W[15] = (len << 3) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15], w2 = W[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0=(h0+a)>>>0; h1=(h1+b)>>>0; h2=(h2+c)>>>0; h3=(h3+d)>>>0;
    h4=(h4+e)>>>0; h5=(h5+f)>>>0; h6=(h6+g)>>>0; h7=(h7+h)>>>0;
  }
  return (h0 >>> shift) === 0;
}
self.onmessage = function(ev) {
  const { salt, bits, index } = ev.data;
  const prefix = salt + ':' + index + ':';
  const shift = 32 - bits;
  for (let nonce = 0; nonce <= 50000000; nonce++) {
    if (check(prefix + nonce, shift)) {
      self.postMessage({ index, nonce });
      return;
    }
  }
  self.postMessage({ index, error: 'pow_nonce_exhausted' });
};
`

async function solveOnMainThread(
  challenge: PowChallenge,
  onProgress?: (solved: number, total: number) => void,
  signal?: AbortSignal,
): Promise<number[]> {
  const W = new Uint32Array(64)
  const solutions = new Array<number>(challenge.count)
  for (let i = 0; i < challenge.count; i++) {
    const prefix = `${challenge.salt}:${i}:`
    let found = -1
    for (let nonce = 0; nonce <= 50_000_000; nonce++) {
      if ((nonce & 0xfff) === 0) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
        if (nonce > 0) await new Promise((r) => setTimeout(r, 0))
      }
      if (sha256HasLeadingZeroBits(prefix + nonce, challenge.bits, W)) {
        found = nonce
        break
      }
    }
    if (found < 0) throw new Error('pow_nonce_exhausted')
    solutions[i] = found
    onProgress?.(i + 1, challenge.count)
  }
  return solutions
}

export async function solvePowChallenge(
  challenge: PowChallenge,
  options: {
    onProgress?: (solved: number, total: number) => void
    signal?: AbortSignal
  } = {},
): Promise<number[]> {
  const { onProgress, signal } = options
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')

  const canUseWorkers =
    typeof Worker !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'

  if (!canUseWorkers) {
    return solveOnMainThread(challenge, onProgress, signal)
  }

  let blobUrl = ''
  const workers: Worker[] = []
  try {
    blobUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))
    const hw = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4
    const poolSize = Math.max(1, Math.min(4, hw, challenge.count))
    for (let i = 0; i < poolSize; i++) {
      workers.push(new Worker(blobUrl))
    }
  } catch {
    if (blobUrl) URL.revokeObjectURL(blobUrl)
    workers.forEach((w) => w.terminate())
    return solveOnMainThread(challenge, onProgress, signal)
  }

  return new Promise<number[]>((resolve, reject) => {
    const solutions = new Array<number>(challenge.count)
    let nextIndex = 0
    let completed = 0
    let settled = false

    const cleanup = () => {
      for (const w of workers) {
        try {
          w.terminate()
        } catch {
          // ignore
        }
      }
      if (blobUrl) {
        try {
          URL.revokeObjectURL(blobUrl)
        } catch {
          // ignore
        }
      }
      signal?.removeEventListener('abort', onAbort)
    }

    const fail = (err: unknown) => {
      if (settled) return
      settled = true
      cleanup()
      reject(err)
    }

    const onAbort = () => fail(new DOMException('Aborted', 'AbortError'))
    signal?.addEventListener('abort', onAbort, { once: true })

    const dispatch = (worker: Worker) => {
      if (settled || nextIndex >= challenge.count) return
      const index = nextIndex++
      worker.postMessage({ salt: challenge.salt, bits: challenge.bits, index })
    }

    for (const worker of workers) {
      worker.onmessage = (ev: MessageEvent<{ index: number; nonce?: number; error?: string }>) => {
        if (settled) return
        const { index, nonce, error } = ev.data || {}
        if (error || typeof nonce !== 'number') {
          fail(new Error(error || 'pow_worker_failed'))
          return
        }
        solutions[index] = nonce
        completed += 1
        onProgress?.(completed, challenge.count)
        if (completed >= challenge.count) {
          settled = true
          cleanup()
          resolve(solutions)
          return
        }
        dispatch(worker)
      }
      worker.onerror = () => {
        // Fallback to main thread if Worker execution is blocked (e.g., strict CSP)
        if (settled) return
        settled = true
        cleanup()
        solveOnMainThread(challenge, onProgress, signal).then(resolve, reject)
      }
      dispatch(worker)
    }
  })
}
