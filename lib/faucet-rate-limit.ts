const lastClaimByAddress = new Map<string, number>()
const lastClaimByIp = new Map<string, number>()

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterMs: number; scope: "address" | "ip" }

export function checkFaucetRateLimit(params: {
  address: string
  ip: string
  cooldownMs: number
  now?: number
}): RateLimitResult {
  const now = params.now ?? Date.now()
  const addressKey = params.address.toLowerCase()
  const ipKey = params.ip || "unknown"

  const addressLast = lastClaimByAddress.get(addressKey)
  if (addressLast != null && now - addressLast < params.cooldownMs) {
    return {
      ok: false,
      retryAfterMs: params.cooldownMs - (now - addressLast),
      scope: "address",
    }
  }

  const ipLast = lastClaimByIp.get(ipKey)
  if (ipLast != null && now - ipLast < params.cooldownMs) {
    return {
      ok: false,
      retryAfterMs: params.cooldownMs - (now - ipLast),
      scope: "ip",
    }
  }

  return { ok: true }
}

export function recordFaucetClaim(params: {
  address: string
  ip: string
  now?: number
}) {
  const now = params.now ?? Date.now()
  lastClaimByAddress.set(params.address.toLowerCase(), now)
  lastClaimByIp.set(params.ip || "unknown", now)
}

export function getAddressCooldownRemaining(params: {
  address: string
  cooldownMs: number
  now?: number
}): number {
  const now = params.now ?? Date.now()
  const last = lastClaimByAddress.get(params.address.toLowerCase())
  if (last == null) return 0
  return Math.max(0, params.cooldownMs - (now - last))
}
