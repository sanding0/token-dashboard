"use client"

import { useQuery } from "@tanstack/react-query"
import type { AppToken } from "@/lib/app-token"
import {
  type ActivitySource,
  type TokenActivity,
} from "@/lib/token-activity"
import {
  fetchActivityFromSubgraph,
  getSubgraphUrlForToken,
} from "@/lib/subgraph"
import { AppChainId, getChainClient } from "@/lib/wagmi-config"
import {
  type Client,
  erc20Abi,
  formatUnits,
  parseAbiItem,
  zeroAddress,
  type Address,
} from "viem"
import { getBlock, getBlockNumber, getLogs, readContract } from "viem/actions"

export type { ActivityKind, ActivitySource, TokenActivity } from "@/lib/token-activity"

type StoredActivity = Omit<TokenActivity, "blockNumber" | "blockTimestamp"> & {
  blockNumber: string
  blockTimestamp: string
}

type ActivityCache = {
  scannedToBlock: string
  activities: StoredActivity[]
}

const TRANSFER_EVENT = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
)

/** First load only: how far back to scan when there is no cache (RPC fallback). */
export const ACTIVITY_LOOKBACK_BLOCKS = BigInt(100)
/** Alchemy Free: max 10-block eth_getLogs range. */
const LOG_CHUNK_SIZE = BigInt(10)
const MAX_CACHED_ACTIVITIES = 200
const CACHE_PREFIX = "token-dashboard:activity:"

function cacheKey(chainId: number, wallet: Address, tokenKey: string) {
  return `${CACHE_PREFIX}${chainId}:${wallet.toLowerCase()}:${tokenKey}`
}

function toStored(activity: TokenActivity): StoredActivity {
  return {
    ...activity,
    blockNumber: activity.blockNumber.toString(),
    blockTimestamp: activity.blockTimestamp.toString(),
  }
}

function fromStored(activity: StoredActivity): TokenActivity {
  return {
    ...activity,
    blockNumber: BigInt(activity.blockNumber),
    blockTimestamp: BigInt(activity.blockTimestamp || "0"),
  }
}

function readCache(key: string): ActivityCache | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ActivityCache
    if (!parsed?.scannedToBlock || !Array.isArray(parsed.activities)) return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(key: string, cache: ActivityCache) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(key, JSON.stringify(cache))
  } catch {
    // quota
  }
}

function lookbackFromBlock(latest: bigint) {
  return latest > ACTIVITY_LOOKBACK_BLOCKS
    ? latest - ACTIVITY_LOOKBACK_BLOCKS
    : BigInt(0)
}

function classify(
  from: Address,
  to: Address,
  wallet: Address,
): TokenActivity["kind"] | null {
  const w = wallet.toLowerCase()
  if (to.toLowerCase() === w && from === zeroAddress) return "mint"
  if (from.toLowerCase() === w) return "send"
  if (to.toLowerCase() === w) return "receive"
  return null
}

function sortActivities(activities: TokenActivity[]) {
  return [...activities].sort((a, b) => {
    if (a.blockTimestamp === b.blockTimestamp) {
      if (a.blockNumber === b.blockNumber) return b.id.localeCompare(a.id)
      return a.blockNumber > b.blockNumber ? -1 : 1
    }
    return a.blockTimestamp > b.blockTimestamp ? -1 : 1
  })
}

async function getTransferLogs(
  client: Client,
  params: {
    addresses: Address[]
    wallet: Address
    fromBlock: bigint
    toBlock: bigint
  },
) {
  const { addresses, wallet, fromBlock, toBlock } = params
  if (fromBlock > toBlock) return []

  const logs = []
  for (let start = fromBlock; start <= toBlock; start += LOG_CHUNK_SIZE) {
    const end =
      start + LOG_CHUNK_SIZE - BigInt(1) > toBlock
        ? toBlock
        : start + LOG_CHUNK_SIZE - BigInt(1)

    const [sent, received] = await Promise.all([
      getLogs(client, {
        address: addresses,
        event: TRANSFER_EVENT,
        args: { from: wallet },
        fromBlock: start,
        toBlock: end,
      }),
      getLogs(client, {
        address: addresses,
        event: TRANSFER_EVENT,
        args: { to: wallet },
        fromBlock: start,
        toBlock: end,
      }),
    ])
    logs.push(...sent, ...received)
  }

  return logs
}

async function logsToActivities(
  client: Client,
  wallet: Address,
  tokens: AppToken[],
  logs: Awaited<ReturnType<typeof getTransferLogs>>,
): Promise<TokenActivity[]> {
  const tokenByAddress = new Map(
    tokens.map((t) => [t.address.toLowerCase(), t] as const),
  )
  const seen = new Set<string>()
  const metaCache = new Map<string, { decimals: number; symbol: string }>()
  const timestampByBlock = new Map<bigint, bigint>()
  const activities: TokenActivity[] = []

  for (const log of logs) {
    if (
      !log.transactionHash ||
      log.logIndex === null ||
      log.logIndex === undefined ||
      !log.address ||
      !log.blockNumber
    ) {
      continue
    }

    const id = `${log.transactionHash}-${log.logIndex}`
    if (seen.has(id)) continue
    seen.add(id)

    const from = log.args.from
    const to = log.args.to
    const value = log.args.value
    if (!from || !to || value === undefined) continue

    const kind = classify(from, to, wallet)
    if (!kind) continue

    const token = tokenByAddress.get(log.address.toLowerCase())
    if (!token) continue

    let meta = metaCache.get(token.address.toLowerCase())
    if (!meta) {
      const [decimals, symbol] = await Promise.all([
        readContract(client, {
          address: token.address,
          abi: erc20Abi,
          functionName: "decimals",
        }),
        readContract(client, {
          address: token.address,
          abi: erc20Abi,
          functionName: "symbol",
        }),
      ])
      meta = { decimals: Number(decimals), symbol: symbol as string }
      metaCache.set(token.address.toLowerCase(), meta)
    }

    let blockTimestamp = timestampByBlock.get(log.blockNumber)
    if (blockTimestamp === undefined) {
      const block = await getBlock(client, { blockNumber: log.blockNumber })
      blockTimestamp = block.timestamp
      timestampByBlock.set(log.blockNumber, blockTimestamp)
    }

    activities.push({
      id,
      kind,
      tokenLabel: token.label,
      symbol: meta.symbol,
      formattedValue: formatUnits(value, meta.decimals),
      from,
      to,
      transactionHash: log.transactionHash,
      blockNumber: log.blockNumber,
      blockTimestamp,
      chainId: token.chainId,
    })
  }

  return activities
}

async function fetchTokenActivityRpc(
  client: Client,
  wallet: Address,
  tokens: AppToken[],
  chainId: number,
  tokenKey: string,
): Promise<TokenActivity[]> {
  if (tokens.length === 0) return []

  const key = cacheKey(chainId, wallet, tokenKey)
  const cached = readCache(key)
  const cachedActivities = cached?.activities.map(fromStored) ?? []

  const latest = await getBlockNumber(client)
  const scannedTo = cached ? BigInt(cached.scannedToBlock) : null

  if (scannedTo !== null && scannedTo >= latest) {
    return sortActivities(cachedActivities)
  }

  const gapIsSmall = scannedTo != null && latest - scannedTo < ACTIVITY_LOOKBACK_BLOCKS
  const fromBlock = gapIsSmall ? scannedTo + BigInt(1) : lookbackFromBlock(latest)

  const addresses = tokens.map((t) => t.address)
  const logs = await getTransferLogs(client, {
    addresses,
    wallet,
    fromBlock,
    toBlock: latest,
  })
  const fresh = await logsToActivities(client, wallet, tokens, logs)

  const byId = new Map<string, TokenActivity>()
  for (const item of [...cachedActivities, ...fresh]) {
    byId.set(item.id, item)
  }

  const merged = sortActivities([...byId.values()]).slice(0, MAX_CACHED_ACTIVITIES)

  writeCache(key, {
    scannedToBlock: latest.toString(),
    activities: merged.map(toStored),
  })

  return merged
}

async function readTokenMeta(client: Client, token: AppToken) {
  const [decimals, symbol] = await Promise.all([
    readContract(client, {
      address: token.address,
      abi: erc20Abi,
      functionName: "decimals",
    }),
    readContract(client, {
      address: token.address,
      abi: erc20Abi,
      functionName: "symbol",
    }),
  ])
  return { decimals: Number(decimals), symbol: symbol as string }
}

export function useTokenActivity({
  wallet,
  tokens,
  chainId,
  enabled = true,
}: {
  wallet?: Address
  tokens: AppToken[]
  chainId?: AppChainId
  enabled?: boolean
}) {
  const existingTokens = tokens.filter((t) => t.chainId === chainId)
  const tokenKey = existingTokens
    .map((t) => t.address.toLowerCase())
    .sort()
    .join(",")
  const appToken = existingTokens[0]
  const subgraphUrl =
    chainId != null && appToken != null
      ? getSubgraphUrlForToken(chainId, appToken.address)
      : null
  const source: ActivitySource = subgraphUrl ? "subgraph" : "rpc"

  const storageKey =
    !subgraphUrl && wallet && chainId && tokenKey
      ? cacheKey(chainId, wallet, tokenKey)
      : null

  const cachedActivities =
    storageKey != null
      ? (readCache(storageKey)?.activities.map(fromStored) ?? undefined)
      : undefined

  const query = useQuery({
    queryKey: [
      "token-activity",
      source,
      subgraphUrl,
      chainId,
      wallet?.toLowerCase(),
      tokenKey,
    ],
    enabled: Boolean(enabled && wallet && chainId && existingTokens.length > 0),
    initialData: cachedActivities,
    initialDataUpdatedAt: 0,
    staleTime: 30_000,
    queryFn: async () => {
      if (!chainId || !wallet) return [] as TokenActivity[]
      const client = getChainClient(chainId)
      const token = existingTokens[0]
      if (!token) return []

      if (subgraphUrl) {
        const meta = await readTokenMeta(client, token)
        return fetchActivityFromSubgraph({
          url: subgraphUrl,
          wallet,
          token,
          decimals: meta.decimals,
          symbol: meta.symbol,
        })
      }

      return fetchTokenActivityRpc(
        client,
        wallet,
        existingTokens,
        chainId,
        tokenKey,
      )
    },
  })

  const activities = query.data ?? []

  return {
    activities,
    source,
    currentChainTokens: existingTokens,
    isLoading: query.isLoading && activities.length === 0,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}
