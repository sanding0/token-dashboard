import {
  DEFAULT_TOKEN_KIND,
  isTokenKindId,
  type TokenKindId,
} from "@/lib/token-kinds"
import { useLocalStorage } from "./use-local-storage"

export type ManagedToken = {
    id: string
    label: string
    chainId: number
    address: `0x${string}`
    kind: TokenKindId
}

const STORAGE_KEY = "token-dashboard:managed-tokens"

function normalizeToken(token: ManagedToken): ManagedToken {
  const kind = isTokenKindId(token.kind) ? token.kind : DEFAULT_TOKEN_KIND
  return {
    ...token,
    kind
  }
}

export function useManagedTokens() {
  const [rawTokens, setTokens, { hydrated, remove }] = useLocalStorage<ManagedToken[]>(
    STORAGE_KEY,
    [],
  )

  const tokens = rawTokens.map(normalizeToken)

  function addToken(token: ManagedToken) {
    setTokens((prev) => {
      const exists = prev.some(
        (t) =>
          t.chainId === token.chainId &&
          t.address.toLowerCase() === token.address.toLowerCase(),
      )
      return exists ? prev : [...prev, normalizeToken(token)]
    })
  }

  function removeToken(id: string) {
    setTokens((prev) => prev.filter((t) => t.id !== id))
  }

  function importTokens(
    incoming: ManagedToken[],
    mode: "merge" | "replace" = "merge",
  ): { added: number; skipped: number } {
    if (mode === "replace") {
      const next = incoming.map(normalizeToken)
      setTokens(next)
      return { added: next.length, skipped: 0 }
    }

    let added = 0
    let skipped = 0
    setTokens((prev) => {
      const next = prev.map(normalizeToken)
      for (const token of incoming) {
        const normalized = normalizeToken(token)
        const exists = next.some(
          (t) =>
            t.chainId === normalized.chainId &&
            t.address.toLowerCase() === normalized.address.toLowerCase(),
        )
        if (exists) {
          skipped++
          continue
        }
        next.push(normalized)
        added++
      }
      return next
    })
    return { added, skipped }
  }

  return {
    tokens,
    addToken,
    removeToken,
    importTokens,
    hydrated,
    clear: remove,
  }
}
