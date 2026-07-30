import type { ManagedToken } from "@/hooks/use-managed-tokens"
import {
  DEFAULT_TOKEN_KIND,
  isTokenKindId,
} from "@/lib/token-kinds"
import { getAddress, isAddress } from "viem"

export const MANAGED_TOKENS_EXPORT_VERSION = 1 as const

export type ManagedTokensExport = {
  version: typeof MANAGED_TOKENS_EXPORT_VERSION
  exportedAt: string
  tokens: ManagedToken[]
}

export type ParseManagedTokensResult =
  | { ok: true; tokens: ManagedToken[]; invalidCount: number }
  | { ok: false; error: string }

function parseTokenEntry(entry: unknown): ManagedToken | null {
  if (!entry || typeof entry !== "object") return null

  const o = entry as Record<string, unknown>
  const label = typeof o.label === "string" ? o.label.trim() : ""
  if (!label) return null

  const chainId =
    typeof o.chainId === "number" ? o.chainId : Number(o.chainId)
  if (!Number.isInteger(chainId) || chainId <= 0) return null

  if (typeof o.address !== "string" || !isAddress(o.address)) return null

  const kind = isTokenKindId(o.kind) ? o.kind : DEFAULT_TOKEN_KIND
  const id =
    typeof o.id === "string" && o.id.length > 0
      ? o.id
      : crypto.randomUUID()

  return {
    id,
    label,
    chainId,
    address: getAddress(o.address),
    kind,
  }
}

function extractTokenList(data: unknown): unknown[] | null {
  if (Array.isArray(data)) return data
  if (data && typeof data === "object" && "tokens" in data) {
    const tokens = (data as { tokens: unknown }).tokens
    if (Array.isArray(tokens)) return tokens
  }
  return null
}

export function serializeManagedTokens(tokens: ManagedToken[]): string {
  const payload: ManagedTokensExport = {
    version: MANAGED_TOKENS_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    tokens,
  }
  return JSON.stringify(payload, null, 2)
}

export function parseManagedTokensImport(raw: string): ParseManagedTokensResult {
  let data: unknown
  try {
    data = JSON.parse(raw) as unknown
  } catch {
    return { ok: false, error: "Invalid JSON file" }
  }

  const list = extractTokenList(data)
  if (!list) {
    return {
      ok: false,
      error: "Expected a token array or { tokens: [...] }",
    }
  }

  if (list.length === 0) {
    return { ok: false, error: "No tokens found in file" }
  }

  const tokens: ManagedToken[] = []
  const seen = new Set<string>()
  let invalidCount = 0

  for (const entry of list) {
    const parsed = parseTokenEntry(entry)
    if (!parsed) {
      invalidCount++
      continue
    }
    const key = `${parsed.chainId}:${parsed.address.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    tokens.push(parsed)
  }

  if (tokens.length === 0) {
    return { ok: false, error: "No valid tokens found in file" }
  }

  return { ok: true, tokens, invalidCount }
}

export function downloadManagedTokensExport(tokens: ManagedToken[]) {
  const blob = new Blob([serializeManagedTokens(tokens)], {
    type: "application/json",
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  const date = new Date().toISOString().slice(0, 10)
  anchor.href = url
  anchor.download = `managed-tokens-${date}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}
