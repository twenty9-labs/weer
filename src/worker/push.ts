import { buildPushPayload, type VapidKeys } from '@block65/webcrypto-web-push'

import type { Notice, Waiter } from './dry-notices'

// A push service wants to know who sends, and that it is always the same one. So the keys are made
// once and kept: with other keys nobody who waits gets a notice.
export type Keys = { publicKey: string; privateKey: string }

const base64Url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')

export async function makeKeys(): Promise<Keys> {
  const pair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const open = await crypto.subtle.exportKey('raw', pair.publicKey)
  const secret = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return {
    publicKey: base64Url(open as ArrayBuffer),
    privateKey: (secret as JsonWebKey).d ?? '',
  }
}

const KEEP = 30 * 60 // seconds; later it may rain again

// What is in it is encrypted for that one device: the push service cannot read it.
export async function push(
  { endpoint, keys }: Waiter['subscription'],
  notice: Notice,
  own: Keys,
  subject: VapidKeys['subject'],
) {
  const { headers, body, method } = await buildPushPayload(
    { data: notice, options: { ttl: KEEP, urgency: 'high' } },
    { endpoint, keys, expirationTime: null },
    { ...own, subject },
  )
  const res = await fetch(endpoint, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(10_000),
  })
  return res.status
}
