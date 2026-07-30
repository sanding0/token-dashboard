import { getAppToken, type AppToken } from "@/lib/app-token"

export type { AppToken }

/** Env-configured app ERC20. Always available on the client (no localStorage). */
export function useAppToken() {
  const token = getAppToken()
  return {
    token,
    configured: token != null,
  }
}
