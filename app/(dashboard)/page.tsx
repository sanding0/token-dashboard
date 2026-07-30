"use client"

import ChainIcon from "@/components/common/chain-icon"
import {
  EmptyStateCard,
} from "@/components/common/empty-state"
import { PageHeader, PageShell } from "@/components/common/page-shell"
import TokenBalance from "@/components/common/token-balance"
import { ClaimFaucetCard } from "@/components/dashboard/claim-faucet-card"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAppToken } from "@/hooks/use-app-token"
import type { AppToken } from "@/lib/app-token"
import { useMemo } from "react"
import { formatUnits, type Address } from "viem"
import { useBalance, useChains, useConnection } from "wagmi"

function NativeBalance({
  chainId,
  address,
}: {
  chainId: number
  address?: Address
}) {
  const chains = useChains()
  const chain = chains.find((c) => c.id === chainId)
  const symbol = chain?.nativeCurrency.symbol ?? "ETH"

  const { data, isLoading, isError, refetch } = useBalance({
    address,
    chainId,
    query: { enabled: Boolean(address) },
  })

  if (!address) {
    return <p className="text-sm text-muted-foreground">Connect wallet</p>
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load balance.{" "}
        <button
          type="button"
          className="underline underline-offset-2"
          onClick={() => void refetch()}
        >
          Retry
        </button>
      </p>
    )
  }

  const formatted = data ? formatUnits(data.value, data.decimals) : "0"

  return (
    <p className="font-medium tabular-nums">
      {formatted} {symbol}
    </p>
  )
}

function ChainSection({
  chainId,
  address,
  token,
  isConnectedChain,
}: {
  chainId: number
  address?: Address
  token: AppToken | null
  isConnectedChain: boolean
}) {
  const chains = useChains()
  const chain = chains.find((c) => c.id === chainId)
  const showToken = token != null && token.chainId === chainId

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ChainIcon chainId={chainId} className="size-5" />
          {chain?.name ?? `Chain ${chainId}`}
          {isConnectedChain ? (
            <span className="text-xs font-normal text-muted-foreground">
              connected
            </span>
          ) : null}
        </CardTitle>
        <CardDescription>Chain id {chainId}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted-foreground">Native</p>
          <NativeBalance chainId={chainId} address={address} />
        </div>

        {showToken ? (
          <div className="min-w-0 space-y-1 border-t border-border pt-4">
            <p className="font-medium">{token.label}</p>
            <TokenBalance
              contractAddress={token.address}
              accountAddress={address}
              chainId={token.chainId}
            />
            <p className="truncate font-mono text-xs text-muted-foreground">
              {token.address}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

export default function DashboardPage() {
  const { address, isConnected, chainId: connectedChainId } = useConnection()
  const { token, configured } = useAppToken()

  const chainIds = useMemo(() => {
    const ids = new Set<number>()
    if (isConnected && connectedChainId != null) {
      ids.add(connectedChainId)
    }
    if (token) {
      ids.add(token.chainId)
    }
    return [...ids].sort((a, b) => {
      if (a === connectedChainId) return -1
      if (b === connectedChainId) return 1
      return a - b
    })
  }, [token, connectedChainId, isConnected])

  return (
    <PageShell>
      <PageHeader
        title="Assets Overview"
        description="Balances for the configured app token and native currency on the connected chain."
      />

      <ClaimFaucetCard />

      {!configured ? (
        <EmptyStateCard
          title="App token not configured"
          description="Set NEXT_PUBLIC_TOKEN_ADDRESS (or NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS) and NEXT_PUBLIC_TOKEN_CHAIN_ID in .env.local, then restart the dev server."
        />
      ) : null}

      {!isConnected || !address ? (
        <EmptyStateCard
          title="Wallet not connected"
          description="Connect a wallet to load balances."
        />
      ) : null}

      {configured && isConnected && address && chainIds.length > 0
        ? chainIds.map((id) => (
            <ChainSection
              key={id}
              chainId={id}
              address={address}
              token={token}
              isConnectedChain={id === connectedChainId}
            />
          ))
        : null}
    </PageShell>
  )
}
