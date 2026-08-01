import type { AppToken } from "@/lib/app-token"
import type { ActivityKind, TokenActivity } from "@/lib/token-activity"
import {
  formatUnits,
  getAddress,
  isAddress,
  zeroAddress,
  type Address,
  type Hash,
} from "viem"
import { sepolia } from "viem/chains"

export function getSubgraphUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUBGRAPH_URL?.trim()
  return raw || null
}

/** Network the subgraph indexes. Defaults to Sepolia (see `subgraph/`). */
export function getSubgraphChainId(): number {
  const raw = process.env.NEXT_PUBLIC_SUBGRAPH_CHAIN_ID?.trim()
  if (raw) {
    const n = Number(raw)
    if (Number.isInteger(n) && n > 0) return n
  }
  return sepolia.id
}

/** Bundled Sepolia deploy from `subgraph/networks.json`. */
const BUNDLED_SUBGRAPH_TOKEN_ADDRESS = getAddress(
  "0xd0472549f9e533a1e9fff68f47ebbd36e3a1413b",
)

/**
 * Token address the subgraph indexes.
 * Override with NEXT_PUBLIC_SUBGRAPH_TOKEN_ADDRESS; default matches
 * `subgraph/networks.json` (Sepolia MyToken).
 */
export function getSubgraphTokenAddress(): Address | null {
  const raw = process.env.NEXT_PUBLIC_SUBGRAPH_TOKEN_ADDRESS?.trim()
  if (raw) {
    if (!isAddress(raw)) return null
    return getAddress(raw)
  }
  return BUNDLED_SUBGRAPH_TOKEN_ADDRESS
}

/**
 * Subgraph URL only when chain and token address both match what the
 * indexer is deployed for — avoids labeling another contract’s transfers
 * with the app token’s metadata.
 */
export function getSubgraphUrlForToken(
  chainId: number,
  tokenAddress: Address,
): string | null {
  const url = getSubgraphUrl()
  if (!url) return null
  if (chainId !== getSubgraphChainId()) return null
  const indexed = getSubgraphTokenAddress()
  if (!indexed) return null
  if (indexed.toLowerCase() !== tokenAddress.toLowerCase()) return null
  return url
}

type SubgraphTransfer = {
  id: string
  from: string
  to: string
  value: string
  blockNumber: string
  blockTimestamp: string
  transactionHash: string
}

type TransfersResponse = {
  data?: {
    sent?: SubgraphTransfer[]
    received?: SubgraphTransfer[]
  }
  errors?: { message: string }[]
}

const TRANSFERS_QUERY = /* GraphQL */ `
  query WalletTransfers($wallet: Bytes!, $first: Int!) {
    sent: transfers(
      first: $first
      orderBy: blockTimestamp
      orderDirection: desc
      where: { from: $wallet }
    ) {
      id
      from
      to
      value
      blockNumber
      blockTimestamp
      transactionHash
    }
    received: transfers(
      first: $first
      orderBy: blockTimestamp
      orderDirection: desc
      where: { to: $wallet }
    ) {
      id
      from
      to
      value
      blockNumber
      blockTimestamp
      transactionHash
    }
  }
`

function classify(from: Address, to: Address, wallet: Address): ActivityKind | null {
  const w = wallet.toLowerCase()
  if (to.toLowerCase() === w && from === zeroAddress) return "mint"
  if (from.toLowerCase() === w) return "send"
  if (to.toLowerCase() === w) return "receive"
  return null
}

function toAddress(value: string): Address | null {
  if (!isAddress(value)) return null
  return getAddress(value)
}

function mapTransfer(
  row: SubgraphTransfer,
  wallet: Address,
  token: AppToken,
  meta: { decimals: number; symbol: string },
): TokenActivity | null {
  const from = toAddress(row.from)
  const to = toAddress(row.to)
  if (!from || !to) return null

  const kind = classify(from, to, wallet)
  if (!kind) return null

  const tx = row.transactionHash
  if (!tx.startsWith("0x")) return null

  return {
    id: row.id,
    kind,
    tokenLabel: token.label,
    symbol: meta.symbol,
    formattedValue: formatUnits(BigInt(row.value), meta.decimals),
    from,
    to,
    transactionHash: tx as Hash,
    blockNumber: BigInt(row.blockNumber),
    blockTimestamp: BigInt(row.blockTimestamp),
    chainId: token.chainId,
  }
}

/** Fetch wallet Transfer activity from a deployed The Graph subgraph. */
export async function fetchActivityFromSubgraph(params: {
  url: string
  wallet: Address
  token: AppToken
  decimals: number
  symbol: string
  first?: number
}): Promise<TokenActivity[]> {
  const { url, wallet, token, decimals, symbol, first = 100 } = params
  const walletBytes = wallet.toLowerCase()

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: TRANSFERS_QUERY,
      variables: { wallet: walletBytes, first },
    }),
  })

  if (!res.ok) {
    throw new Error(`Subgraph HTTP ${res.status}: ${await res.text()}`)
  }

  const json = (await res.json()) as TransfersResponse
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "))
  }

  const rows = [...(json.data?.sent ?? []), ...(json.data?.received ?? [])]
  const byId = new Map<string, TokenActivity>()
  const meta = { decimals, symbol }

  for (const row of rows) {
    const activity = mapTransfer(row, wallet, token, meta)
    if (activity) byId.set(activity.id, activity)
  }

  return [...byId.values()].sort((a, b) => {
    if (a.blockTimestamp === b.blockTimestamp) {
      if (a.blockNumber === b.blockNumber) return b.id.localeCompare(a.id)
      return a.blockNumber > b.blockNumber ? -1 : 1
    }
    return a.blockTimestamp > b.blockTimestamp ? -1 : 1
  })
}
