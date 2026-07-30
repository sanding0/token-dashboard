"use client"

import ChainIcon from "@/components/common/chain-icon"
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
import { useAppToken } from "@/hooks/use-app-token"
import { useMemo, useState } from "react"
import { useChains, useConnection } from "wagmi"
import NativeTransferForm from "./native-transfer-form"
import TransferForm from "./transfer-form"

const NATIVE_SELECTION_ID = "native"
const TOKEN_SELECTION_ID = "app-token"

export default function TransferPage() {
  const { address, isConnected, chainId } = useConnection()
  const chains = useChains()
  const { token, configured } = useAppToken()
  const [selectedId, setSelectedId] = useState<string>(NATIVE_SELECTION_ID)

  const nativeChain = useMemo(
    () => chains.find((c) => c.id === chainId),
    [chains, chainId],
  )
  const nativeSymbol = nativeChain?.nativeCurrency.symbol ?? "ETH"

  const isNativeActive = !configured || selectedId !== TOKEN_SELECTION_ID

  if (!isConnected || !address || !chainId) {
    return (
      <PageShell>
        <EmptyStateCard
          title="Wallet not connected"
          description="Connect a wallet to transfer native currency or the app token."
        />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        title="Transfer"
        description="Send native currency or the configured app token. Switch network before signing if needed."
      />

      <Card>
        <CardHeader>
          <CardTitle>Select asset</CardTitle>
          <CardDescription>
            Native currency on your connected chain
            {configured ? ", or the app token" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant={isNativeActive ? "secondary" : "ghost"}
              size="lg"
              className="h-auto w-full justify-start gap-2 py-2"
              onClick={() => setSelectedId(NATIVE_SELECTION_ID)}
            >
              <ChainIcon chainId={chainId} className="shrink-0" />
              <span className="flex min-w-0 flex-col items-start text-left">
                <span className="truncate">{nativeSymbol}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Native · {nativeChain?.name ?? `Chain ${chainId}`}
                </span>
              </span>
            </Button>

            {token ? (
              <Button
                type="button"
                variant={!isNativeActive ? "secondary" : "ghost"}
                size="lg"
                className="h-auto w-full justify-start gap-2 py-2"
                onClick={() => setSelectedId(TOKEN_SELECTION_ID)}
              >
                <ChainIcon chainId={token.chainId} className="shrink-0" />
                <span className="flex min-w-0 flex-col items-start text-left">
                  <span className="truncate">{token.label}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    App token
                  </span>
                  <span className="w-full truncate font-mono text-xs font-normal text-muted-foreground">
                    {token.address}
                  </span>
                </span>
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {isNativeActive ? (
        <NativeTransferForm
          key={`native-${chainId}`}
          chainId={chainId}
          walletAddress={address}
          walletChainId={chainId}
        />
      ) : token ? (
        <TransferForm
          key={token.id}
          chainId={token.chainId}
          address={token.address}
          label={token.label}
          abi={token.abi}
          walletAddress={address}
          walletChainId={chainId}
        />
      ) : null}
    </PageShell>
  )
}
