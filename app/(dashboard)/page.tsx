"use client"

import ChainIcon from "@/components/common/chain-icon"
import {
    EmptyStateCard,
    PageLoading,
    SettingsLinkButton,
} from "@/components/common/empty-state"
import { PageHeader, PageShell } from "@/components/common/page-shell"
import TokenBalance from "@/components/common/token-balance"
import { ClaimFaucetCard } from "@/components/dashboard/claim-faucet-card"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { useManagedTokens, type ManagedToken } from "@/hooks/use-managed-tokens"
import Link from "next/link"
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
    tokens,
    isConnectedChain,
}: {
    chainId: number
    address?: Address
    tokens: ManagedToken[]
    isConnectedChain: boolean
}) {
    const chains = useChains()
    const chain = chains.find((c) => c.id === chainId)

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

                {tokens.length > 0 ? (
                    <ul className="flex flex-col gap-3 border-t border-border pt-4">
                        {tokens.map((token) => (
                            <li key={token.id} className="min-w-0 space-y-1">
                                <p className="font-medium">{token.label}</p>
                                <TokenBalance
                                    contractAddress={token.address}
                                    accountAddress={address}
                                    chainId={token.chainId}
                                />
                                <p className="truncate font-mono text-xs text-muted-foreground">
                                    {token.address}
                                </p>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="border-t border-border pt-4 text-sm text-muted-foreground">
                        No managed tokens on this chain.{" "}
                        <Link href="/analyze" className="underline underline-offset-2">
                            Analyze
                        </Link>{" "}
                        an address or add one in Settings.
                    </p>
                )}
            </CardContent>
        </Card>
    )
}

export default function DashboardPage() {
    const { address, isConnected, chainId: connectedChainId } = useConnection()
    const { tokens, hydrated } = useManagedTokens()

    const chainIds = useMemo(() => {
        const ids = new Set<number>()
        if (isConnected && connectedChainId != null) {
            ids.add(connectedChainId)
        }
        for (const token of tokens) {
            ids.add(token.chainId)
        }
        return [...ids].sort((a, b) => {
            if (a === connectedChainId) return -1
            if (b === connectedChainId) return 1
            return a - b
        })
    }, [tokens, connectedChainId, isConnected])

    const tokensByChain = useMemo(() => {
        const map = new Map<number, ManagedToken[]>()
        for (const token of tokens) {
            const list = map.get(token.chainId) ?? []
            list.push(token)
            map.set(token.chainId, list)
        }
        return map
    }, [tokens])

    if (!hydrated) {
        return <PageLoading />
    }

    return (
        <PageShell>
            <PageHeader
                title="Assets Overview"
                description="Balances grouped by chain: native currency plus your managed tokens."
                action={
                    <Button
                        variant="outline"
                        size="sm"
                        nativeButton={false}
                        render={<Link href="/settings" />}
                    >
                        Manage tokens
                    </Button>
                }
            />

            <ClaimFaucetCard />

            {!isConnected || !address ? (
                <EmptyStateCard
                    title="Wallet not connected"
                    description="Connect a wallet to load balances across chains. You can still browse managed token labels after connecting."
                    action={
                        <Button
                            variant="outline"
                            nativeButton={false}
                            render={<Link href="/analyze" />}
                        >
                            Analyze a contract
                        </Button>
                    }
                />
            ) : null}

            {chainIds.length === 0 ? (
                <EmptyStateCard
                    title="No assets to show"
                    description="Connect a wallet or add a token in Settings. Use Analyze to probe an address first."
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
            ) : (
                chainIds.map((id) => (
                    <ChainSection
                        key={id}
                        chainId={id}
                        address={address}
                        tokens={tokensByChain.get(id) ?? []}
                        isConnectedChain={id === connectedChainId}
                    />
                ))
            )}
        </PageShell>
    )
}
