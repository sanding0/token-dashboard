"use client"

import { useQuery } from "@tanstack/react-query"
import { MyTokenABI } from "@/lib/abis/MyToken"
import { AppChainId, getChainClient } from "@/lib/wagmi-config"
import { getTokenKind, type TokenKindId } from "@/lib/token-kinds"
import {
  erc20Abi,
  formatUnits,
  getAddress,
  isAddress,
  type Address,
} from "viem"
import { getCode, readContract } from "viem/actions"

export type ContractAnalyzeResult = {
  address: Address
  chainId: AppChainId
  isContract: boolean
  isErc20: boolean
  hasOwner: boolean
  suggestedKind: TokenKindId | null
  suggestedKindLabel: string | null
  name?: string
  symbol?: string
  decimals?: number
  totalSupplyFormatted?: string
  owner?: Address
  youAreOwner: boolean
}

async function analyzeContract(params: {
  chainId: AppChainId
  address: Address
  wallet?: Address
}): Promise<ContractAnalyzeResult> {
  const { chainId, address, wallet } = params
  const client = getChainClient(chainId)
  const bytecode = await getCode(client, { address })
  const isContract = Boolean(bytecode && bytecode !== "0x")

  if (!isContract) {
    return {
      address,
      chainId,
      isContract: false,
      isErc20: false,
      hasOwner: false,
      suggestedKind: null,
      suggestedKindLabel: null,
      youAreOwner: false,
    }
  }

  const [nameR, symbolR, decimalsR, supplyR, ownerR] = await Promise.allSettled([
    readContract(client, {
      address,
      abi: erc20Abi,
      functionName: "name",
    }),
    readContract(client, {
      address,
      abi: erc20Abi,
      functionName: "symbol",
    }),
    readContract(client, {
      address,
      abi: erc20Abi,
      functionName: "decimals",
    }),
    readContract(client, {
      address,
      abi: erc20Abi,
      functionName: "totalSupply",
    }),
    readContract(client, {
      address,
      abi: MyTokenABI,
      functionName: "owner",
    }),
  ])

  const name = nameR.status === "fulfilled" ? (nameR.value as string) : undefined
  const symbol =
    symbolR.status === "fulfilled" ? (symbolR.value as string) : undefined
  const decimals =
    decimalsR.status === "fulfilled" ? Number(decimalsR.value) : undefined
  const totalSupply =
    supplyR.status === "fulfilled" ? (supplyR.value as bigint) : undefined
  const owner =
    ownerR.status === "fulfilled" ? (ownerR.value as Address) : undefined

  const isErc20 =
    symbol !== undefined && decimals !== undefined && !Number.isNaN(decimals)
  const hasOwner = owner !== undefined

  let suggestedKind: TokenKindId | null = null
  if (isErc20 && hasOwner) suggestedKind = "ownableMintable"
  else if (isErc20) suggestedKind = "erc20"

  return {
    address,
    chainId,
    isContract: true,
    isErc20,
    hasOwner,
    suggestedKind,
    suggestedKindLabel: suggestedKind
      ? getTokenKind(suggestedKind).label
      : null,
    name,
    symbol,
    decimals,
    totalSupplyFormatted:
      totalSupply !== undefined && decimals !== undefined
        ? formatUnits(totalSupply, decimals)
        : undefined,
    owner,
    youAreOwner: Boolean(
      wallet && owner && wallet.toLowerCase() === owner.toLowerCase(),
    ),
  }
}

export function useContractAnalyze({
  chainId,
  addressInput,
  wallet,
  enabled = true,
}: {
  chainId?: AppChainId
  addressInput: string
  wallet?: Address
  enabled?: boolean
}) {
  const trimmed = addressInput.trim()
  const valid = isAddress(trimmed)
  const address = valid ? getAddress(trimmed) : undefined

  const query = useQuery({
    queryKey: [
      "contract-analyze",
      chainId,
      address?.toLowerCase(),
      wallet?.toLowerCase(),
    ],
    enabled: Boolean(enabled && chainId && address),
    staleTime: 30_000,
    queryFn: () => {
      if (!chainId || !address) {
        throw new Error("Missing chain or address")
      }
      return analyzeContract({ chainId, address, wallet })
    },
  })

  return {
    address,
    isAddressValid: valid || trimmed.length === 0,
    result: query.data,
    isLoading: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    analyzed: query.isSuccess,
  }
}
