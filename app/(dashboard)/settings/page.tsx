"use client"

import ChainIcon from "@/components/common/chain-icon"
import CopyButton from "@/components/common/copy-button"
import { EmptyStateCard } from "@/components/common/empty-state"
import { PageHeader, PageShell } from "@/components/common/page-shell"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAppToken } from "@/hooks/use-app-token"
import { useChains } from "wagmi"

export default function SettingsPage() {
  const chains = useChains()
  const { token, configured } = useAppToken()
  const chain = token
    ? chains.find((c) => c.id === token.chainId)
    : undefined

  return (
    <PageShell>
      <PageHeader
        title="Settings"
        description="App token is configured via environment variables — not editable in the browser."
      />

      {!configured || !token ? (
        <EmptyStateCard
          title="App token not configured"
          description="Set NEXT_PUBLIC_TOKEN_ADDRESS (or NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS), NEXT_PUBLIC_TOKEN_CHAIN_ID, and optionally NEXT_PUBLIC_TOKEN_LABEL in .env.local, then restart pnpm dev."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ChainIcon chainId={token.chainId} className="size-5" />
              {token.label}
            </CardTitle>
            <CardDescription>
              {chain?.name ?? `Chain ${token.chainId}`} · id {token.chainId}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate text-sm">
                {token.address}
              </code>
              <CopyButton value={token.address} />
            </div>
            <p className="text-sm text-muted-foreground">
              Change the address or chain by updating env and restarting the
              server. Deploy with <code className="text-xs">pnpm deploy:sepolia</code>{" "}
              or <code className="text-xs">pnpm deploy:anvil</code>.
            </p>
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
}
