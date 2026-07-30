"use client"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useManagedTokens } from "@/hooks/use-managed-tokens"
import { getExplorerTxUrl, shortenHash } from "@/lib/explorer"
import {
  getDemoContractAddress,
  getDemoFaucetChainId,
} from "@/lib/faucet-public"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Gift } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { type Address, type Hash } from "viem"
import { useChains, useConnection } from "wagmi"

type FaucetStatus = {
  enabled: boolean
  chainId: number
  contractAddress: Address | null
  amount: string
  cooldownSeconds: number
  retryAfterMs: number
  canClaim: boolean
  error?: string
}

async function fetchFaucetStatus(address?: string): Promise<FaucetStatus> {
  const qs = address ? `?address=${encodeURIComponent(address)}` : ""
  const res = await fetch(`/api/faucet${qs}`, { cache: "no-store" })
  if (!res.ok) {
    throw new Error("Failed to load faucet status")
  }
  return (await res.json()) as FaucetStatus
}

function formatCooldown(ms: number): string {
  const totalSec = Math.ceil(ms / 1000)
  if (totalSec < 60) return `${totalSec}s`
  const mins = Math.ceil(totalSec / 60)
  if (mins < 60) return `${mins}m`
  const hours = Math.ceil(mins / 60)
  return `${hours}h`
}

export function ClaimFaucetCard() {
  const { address, isConnected } = useConnection()
  const chains = useChains()
  const queryClient = useQueryClient()
  const { addToken, tokens, hydrated } = useManagedTokens()

  const [claiming, setClaiming] = useState(false)

  const demoAddress = getDemoContractAddress()
  const demoChainId = getDemoFaucetChainId()

  const {
    data: status,
    isLoading: loadingStatus,
    refetch: refreshStatus,
  } = useQuery({
    queryKey: ["faucet-status", address?.toLowerCase()],
    queryFn: () => fetchFaucetStatus(address),
  })

  // Ensure demo token appears in managed list so balances refresh after claim
  useEffect(() => {
    if (!hydrated || !demoAddress) return
    const exists = tokens.some(
      (t) =>
        t.chainId === demoChainId &&
        t.address.toLowerCase() === demoAddress.toLowerCase(),
    )
    if (exists) return
    addToken({
      id: `${demoChainId}-${demoAddress.toLowerCase()}`,
      label: "MT",
      chainId: demoChainId,
      address: demoAddress,
      kind: "ownableMintable",
    })
  }, [hydrated, demoAddress, demoChainId, tokens, addToken])

  const handleClaim = async () => {
    if (!address) {
      toast.error("Connect a wallet first")
      return
    }

    setClaiming(true)


    alert("Claiming, address: " + address)
    
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        hash?: Hash
        amount?: string
        chainId?: number
        error?: string
        retryAfterMs?: number
      }

      if (!res.ok) {
        const retry =
          typeof data.retryAfterMs === "number" && data.retryAfterMs > 0
            ? ` Retry in ${formatCooldown(data.retryAfterMs)}.`
            : ""
        toast.error((data.error ?? "Claim failed") + retry)
        await refreshStatus()
        return
      }

      const hash = data.hash
      const chainId = data.chainId ?? demoChainId
      const url = hash ? getExplorerTxUrl(chainId, hash, chains) : null

      toast.success(`Claimed ${data.amount ?? ""} demo tokens`, {
        description: hash ? shortenHash(hash) : undefined,
        action: url
          ? {
              label: "View",
              onClick: () => window.open(url, "_blank", "noopener,noreferrer"),
            }
          : undefined,
      })

      await queryClient.invalidateQueries()
      await refreshStatus()
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Claim request failed"
      toast.error(message)
    } finally {
      setClaiming(false)
    }
  }

  if (loadingStatus && !status) {
    return null
  }

  if (!status?.enabled) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gift className="size-4" />
            Demo faucet
          </CardTitle>
          <CardDescription>
            Not configured. Set{" "}
            <code className="text-xs">FAUCET_PRIVATE_KEY</code> (token owner)
            and <code className="text-xs">NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS</code>{" "}
            in <code className="text-xs">.env.local</code>, then restart{" "}
            <code className="text-xs">pnpm dev</code>.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const chainName =
    chains.find((c) => c.id === status.chainId)?.name ??
    `Chain ${status.chainId}`
  const onCooldown = status.retryAfterMs > 0
  const claimDisabled =
    !isConnected || !address || claiming || onCooldown || !status.canClaim

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Gift className="size-4" />
          Claim demo tokens
        </CardTitle>
        <CardDescription>
          Server mints {status.amount} MT to your wallet on {chainName}. Limit:
          once per {formatCooldown(status.cooldownSeconds * 1000)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {!isConnected
            ? "Connect a wallet to claim."
            : onCooldown
              ? `Next claim in ${formatCooldown(status.retryAfterMs)}.`
              : "Free demo drip — no wallet gas required."}
        </p>
        <Button
          size="sm"
          disabled={claimDisabled}
          onClick={() => handleClaim()}
        >
          {claiming ? "Claiming…" : onCooldown ? "On cooldown" : "Claim tokens"}
        </Button>
      </CardContent>
    </Card>
  )
}
