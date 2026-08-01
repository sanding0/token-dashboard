"use client"

import {
  EmptyStateCard,
} from "@/components/common/empty-state"
import { PageHeader, PageShell } from "@/components/common/page-shell"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useAppToken } from "@/hooks/use-app-token"
import {
  ACTIVITY_LOOKBACK_BLOCKS,
  useTokenActivity,
  type TokenActivity,
} from "@/hooks/use-token-activity"
import { getExplorerTxUrl, shortenAddress, shortenHash } from "@/lib/explorer"
import { AppChainId } from "@/lib/wagmi-config"
import { useMemo } from "react"
import { useChains, useConnection } from "wagmi"
import { formatUnixSecondsToDateTime } from "@/lib/utils"

function otherParty(activity: TokenActivity) {
  return activity.kind === "send" ? activity.to : activity.from
}

function ActivitySkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2 border-b border-border pb-3 last:border-b-0">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-56" />
        </div>
      ))}
    </div>
  )
}

export default function ActivityPage() {
  const { address, isConnected, chainId } = useConnection()
  const chains = useChains()
  const chain = chains.find((c) => c.id === chainId)
  const { token, configured } = useAppToken()

  const tokens = useMemo(() => (token ? [token] : []), [token])
  const onTokenChain = Boolean(token && chainId === token.chainId)

  const {
    activities,
    source,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useTokenActivity({
    wallet: address,
    tokens,
    chainId: chainId as AppChainId | undefined,
    enabled: isConnected && onTokenChain,
  })

  if (!configured || !token) {
    return (
      <PageShell>
        <EmptyStateCard
          title="App token not configured"
          description="Set NEXT_PUBLIC_TOKEN_ADDRESS and NEXT_PUBLIC_TOKEN_CHAIN_ID in .env.local, then restart the dev server."
        />
      </PageShell>
    )
  }

  if (!isConnected || !address) {
    return (
      <PageShell>
        <EmptyStateCard
          title="Wallet not connected"
          description="Connect a wallet to see token activity."
        />
      </PageShell>
    )
  }

  if (!onTokenChain) {
    const tokenChain = chains.find((c) => c.id === token.chainId)
    return (
      <PageShell>
        <EmptyStateCard
          title="Wrong network"
          description={`Switch to ${tokenChain?.name ?? `chain ${token.chainId}`} to see ${token.label} activity.`}
        />
      </PageShell>
    )
  }

  const activityDescription =
    source === "subgraph"
      ? `Transfer events for ${token.label}, indexed via The Graph.`
      : `Transfer events for ${token.label}. First load scans ~${ACTIVITY_LOOKBACK_BLOCKS.toLocaleString()} blocks via RPC; later loads only fetch new blocks (cached in localStorage). Set NEXT_PUBLIC_SUBGRAPH_URL with matching chain/token to use The Graph.`

  return (
    <PageShell>
      <PageHeader
        title="Activity"
        description={activityDescription}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            {isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Recent transfers</CardTitle>
          <CardDescription>
            {token.label} on {chain?.name ?? `chain ${chainId}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <ActivitySkeleton />
          ) : isError ? (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium">Failed to load activity</p>
                <p className="text-sm text-muted-foreground">
                  {error instanceof Error
                    ? error.message
                    : source === "subgraph"
                      ? "Could not query the subgraph. Check NEXT_PUBLIC_SUBGRAPH_URL."
                      : "Could not fetch Transfer logs. Check RPC limits and try again."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
              >
                Retry
              </Button>
            </div>
          ) : activities.length === 0 ? (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium">No transfers yet</p>
                <p className="text-sm text-muted-foreground">
                  {source === "subgraph"
                    ? "No Transfer events indexed for this wallet yet."
                    : "Nothing found in the scanned block range for this token."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
              >
                Refresh
              </Button>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {activities.map((activity) => {
                const other = otherParty(activity)
                const txUrl = getExplorerTxUrl(
                  activity.chainId,
                  activity.transactionHash,
                  chains,
                )
                const sign = activity.kind === "send" ? "−" : "+"
                const when = formatUnixSecondsToDateTime(activity.blockTimestamp)

                return (
                  <li
                    key={activity.id}
                    className="border-b border-border pb-3 last:border-b-0 last:pb-0"
                  >
                    <p className="text-sm font-medium capitalize">
                      {activity.kind} · {activity.tokenLabel}
                    </p>
                    <p className="tabular-nums">
                      {sign}
                      {activity.formattedValue} {activity.symbol}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {activity.kind === "mint"
                        ? "mint"
                        : activity.kind === "send"
                          ? `to ${shortenAddress(other)}`
                          : `from ${shortenAddress(other)}`}
                      {when ? ` · ${when}` : null}
                      {" · "}
                      block {activity.blockNumber.toString()}
                      {txUrl ? (
                        <>
                          {" · "}
                          <a
                            href={txUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline-offset-2 hover:underline"
                          >
                            {shortenHash(activity.transactionHash)}
                          </a>
                        </>
                      ) : null}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </PageShell>
  )
}
