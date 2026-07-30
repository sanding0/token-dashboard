/** Origins allowed for browser same-origin API checks (RPC proxy, faucet, …). */
export function allowedOrigins(request: Request): Set<string> {
  const origins = new Set<string>()
  origins.add(new URL(request.url).origin)

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (appUrl) {
    try {
      origins.add(new URL(appUrl).origin)
    } catch {
      // ignore invalid env
    }
  }

  const vercel = process.env.VERCEL_URL?.trim()
  if (vercel) {
    origins.add(`https://${vercel.replace(/^https?:\/\//, "")}`)
  }

  return origins
}

export function isSameOriginRequest(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")
  if (fetchSite === "same-origin") return true
  if (fetchSite === "cross-site" || fetchSite === "same-site") return false

  const allowed = allowedOrigins(request)

  const origin = request.headers.get("origin")
  if (origin) return allowed.has(origin)

  const referer = request.headers.get("referer")
  if (referer) {
    try {
      return allowed.has(new URL(referer).origin)
    } catch {
      return false
    }
  }

  return false
}
