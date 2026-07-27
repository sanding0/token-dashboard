"use client"

import {
  EmptyStateCard,
  PageLoading,
  SettingsLinkButton,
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
import { useManagedTokens } from "@/hooks/use-managed-tokens"
import {
  ACTIVITY_LOOKBACK_BLOCKS,
  useTokenActivity,
  type TokenActivity,
} from "@/hooks/use-token-activity"
import { getExplorerTxUrl, shortenAddress, shortenHash } from "@/lib/explorer"
import { AppChainId } from "@/lib/wagmi-config"
import Link from "next/link"
import { useChains, useConnection } from "wagmi"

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
  const { tokens, hydrated } = useManagedTokens()
  const {
    activities,
    currentChainTokens,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useTokenActivity({
    wallet: address,
    tokens,
    chainId: chainId as AppChainId | undefined,
    enabled: hydrated && isConnected,
  })

  if (!hydrated) {
    return <PageLoading />
  }

  if (!isConnected || !address) {
    return (
      <PageShell>
        <EmptyStateCard
          title="Wallet not connected"
          description="Connect a wallet to see token activity on the connected chain."
        />
      </PageShell>
    )
  }

  if (currentChainTokens.length === 0) {
    return (
      <PageShell>
        <EmptyStateCard
          title="No tokens on this chain"
          description={`Add a token for ${chain?.name ?? "this network"} in Settings, or Analyze an address first.`}
          action={
            <div className="flex flex-wrap gap-2">
              <SettingsLinkButton />
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href="/analyze" />}
              >
                Analyze
              </Button>
            </div>
          }
        />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        title="Activity"
        description={`Transfer events for managed tokens on the connected chain. First load scans ~${ACTIVITY_LOOKBACK_BLOCKS.toLocaleString()} blocks; later loads only fetch new blocks (cached in localStorage).`}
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
            {currentChainTokens.length} token
            {currentChainTokens.length === 1 ? "" : "s"} on{" "}
            {chain?.name ?? `chain ${chainId}`}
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
                  Nothing found in the scanned block range for these tokens.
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
