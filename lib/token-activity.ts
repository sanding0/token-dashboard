import type { Address, Hash } from "viem"

export type ActivityKind = "mint" | "receive" | "send"

export type TokenActivity = {
  id: string
  kind: ActivityKind
  tokenLabel: string
  symbol: string
  formattedValue: string
  from: Address
  to: Address
  transactionHash: Hash
  blockNumber: bigint
  /** Unix seconds from the block (subgraph) or fetched block header (RPC). */
  blockTimestamp: bigint
  chainId: number
}

export type ActivitySource = "subgraph" | "rpc"
