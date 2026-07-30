'use client'

import {
  EmptyStateCard,
} from "@/components/common/empty-state"
import { PageHeader, PageShell } from "@/components/common/page-shell"
import { useAppToken } from "@/hooks/use-app-token"
import { useConnection } from "wagmi"
import TokenMeta from "./token-meta"

export default function MintPage() {
  const { address, isConnected, chainId } = useConnection()
  const { token, configured } = useAppToken()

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

  if (!isConnected || !address || !chainId) {
    return (
      <PageShell>
        <EmptyStateCard
          title="Wallet not connected"
          description="Connect a wallet to mint. You need to be the contract owner."
        />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        title="Mint"
        description={`Mint ${token.label} as the contract owner. Switch to the token's chain before signing.`}
      />

      <TokenMeta
        chainId={token.chainId}
        address={token.address}
        label={token.label}
        abi={token.abi}
        walletAddress={address}
        walletChainId={chainId}
      />
    </PageShell>
  )
}
