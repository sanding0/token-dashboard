"use client"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { MyTokenABI } from "@/lib/abis/MyToken"
import { getExplorerTxUrl, shortenHash } from "@/lib/explorer"
import {
  getAppTokenAddress,
  getAppTokenChainId,
  getAppTokenLabel,
} from "@/lib/app-token"
import { getMintErrorMessage, getSwitchChainErrorMessage } from "@/lib/wallet-errors"
import { Gift } from "lucide-react"
import { useEffect, useRef, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { formatUnits } from "viem"
import {
  useChains,
  useConnection,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi"

function formatCooldown(ms: number): string {
  const totalSec = Math.ceil(ms / 1000)
  if (totalSec < 60) return `${totalSec}s`
  const mins = Math.ceil(totalSec / 60)
  if (mins < 60) return `${mins}m`
  const hours = Math.ceil(mins / 60)
  return `${hours}h`
}

function subscribeToClock(onStoreChange: () => void) {
  const id = window.setInterval(onStoreChange, 1000)
  return () => window.clearInterval(id)
}

function getClockSnapshot() {
  return Math.floor(Date.now() / 1000)
}

function getServerClockSnapshot() {
  return 0
}

function useNowSec() {
  return useSyncExternalStore(
    subscribeToClock,
    getClockSnapshot,
    getServerClockSnapshot,
  )
}

export function ClaimFaucetCard() {
  const { address, isConnected, chainId: walletChainId } = useConnection()
  const chains = useChains()
  const toastedHash = useRef<string | null>(null)

  const tokenAddress = getAppTokenAddress()
  const tokenChainId = getAppTokenChainId()
  const tokenLabel = getAppTokenLabel()
  const wrongChain = isConnected && walletChainId !== tokenChainId
  const chainName =
    chains.find((c) => c.id === tokenChainId)?.name ?? `Chain ${tokenChainId}`

  const { data: faucetAmount, isLoading: loadingAmount } = useReadContract({
    address: tokenAddress ?? undefined,
    abi: MyTokenABI,
    functionName: "FAUCET_AMOUNT",
    chainId: tokenChainId,
    query: { enabled: Boolean(tokenAddress) },
  })

  const { data: faucetCooldown, isLoading: loadingCooldown } = useReadContract({
    address: tokenAddress ?? undefined,
    abi: MyTokenABI,
    functionName: "FAUCET_COOLDOWN",
    chainId: tokenChainId,
    query: { enabled: Boolean(tokenAddress) },
  })

  const {
    data: lastFaucetMintAt,
    isLoading: loadingLast,
    refetch: refetchLast,
  } = useReadContract({
    address: tokenAddress ?? undefined,
    abi: MyTokenABI,
    functionName: "lastFaucetMintAt",
    args: address ? [address] : undefined,
    chainId: tokenChainId,
    query: { enabled: Boolean(tokenAddress && address) },
  })

  const { mutate: writeContract, data: hash, isPending } = useWriteContract()
  const { mutateAsync: switchChain, isPending: isSwitching } = useSwitchChain()
  const { isLoading: isReceiptLoading, isSuccess: isReceiptSuccess } =
    useWaitForTransactionReceipt({ hash })

  const nowSec = useNowSec()
  const cooldownSeconds = faucetCooldown != null ? Number(faucetCooldown) : 0
  const cooldownMs = cooldownSeconds * 1000
  const lastAt = lastFaucetMintAt != null ? Number(lastFaucetMintAt) : 0
  const retryAfterMs =
    lastAt > 0 && cooldownSeconds > 0
      ? Math.max(0, (lastAt + cooldownSeconds - nowSec) * 1000)
      : 0
  const onCooldown = retryAfterMs > 0
  const amountLabel =
    faucetAmount != null ? formatUnits(faucetAmount, 18) : null

  useEffect(() => {
    if (!isReceiptSuccess || !hash || toastedHash.current === hash) return
    toastedHash.current = hash
    const url = getExplorerTxUrl(tokenChainId, hash, chains)
    toast.success(`Claimed ${amountLabel ?? ""} ${tokenLabel}`, {
      description: shortenHash(hash),
      action: url
        ? {
            label: "View",
            onClick: () => window.open(url, "_blank", "noopener,noreferrer"),
          }
        : undefined,
    })
    void refetchLast()
  }, [
    isReceiptSuccess,
    hash,
    tokenChainId,
    chains,
    amountLabel,
    tokenLabel,
    refetchLast,
  ])

  const handleSwitchChain = async () => {
    try {
      await switchChain({ chainId: tokenChainId })
      toast.success(`Switched to ${chainName}`)
    } catch (error) {
      const message = getSwitchChainErrorMessage(error)
      if (message) toast.error(message)
    }
  }

  const handleClaim = () => {
    if (!address) {
      toast.error("Connect a wallet first")
      return
    }
    if (!tokenAddress) {
      toast.error("Token address is not configured")
      return
    }
    if (wrongChain) {
      toast.error("Switch to the token chain before claiming")
      return
    }
    if (onCooldown) {
      toast.error(`On cooldown. Retry in ${formatCooldown(retryAfterMs)}.`)
      return
    }

    writeContract(
      {
        address: tokenAddress,
        abi: MyTokenABI,
        functionName: "faucetMint",
        chainId: tokenChainId,
      },
      {
        onSuccess: (txHash) => {
          toast.success("Claim transaction sent", {
            description: shortenHash(txHash),
          })
        },
        onError: (error) => {
          const errorMessage = getMintErrorMessage(error)
          if (errorMessage) toast.error(errorMessage)
        },
      },
    )
  }

  if (!tokenAddress) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gift className="size-4" />
            Demo faucet
          </CardTitle>
          <CardDescription>
            Not configured. Set{" "}
            <code className="text-xs">NEXT_PUBLIC_TOKEN_ADDRESS</code> in{" "}
            <code className="text-xs">.env.local</code>, then restart{" "}
            <code className="text-xs">pnpm dev</code>.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const loadingMeta = loadingAmount || loadingCooldown || loadingLast
  const claiming = isPending || isReceiptLoading
  const claimDisabled =
    !isConnected ||
    !address ||
    wrongChain ||
    claiming ||
    onCooldown ||
    loadingMeta

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Gift className="size-4" />
          Claim {tokenLabel}
        </CardTitle>
        <CardDescription>
          Call <code className="text-xs">faucetMint</code> from your wallet on{" "}
          {chainName}
          {amountLabel ? (
            <>
              {" "}
              for {amountLabel} {tokenLabel}
            </>
          ) : null}
          . You pay gas. Limit: once per{" "}
          {cooldownMs > 0 ? formatCooldown(cooldownMs) : "24h"}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {!isConnected
            ? "Connect a wallet to claim."
            : wrongChain
              ? `Switch to ${chainName} to claim.`
              : onCooldown
                ? `Next claim in ${formatCooldown(retryAfterMs)}.`
                : "Your wallet signs the mint and pays gas."}
        </p>
        {wrongChain ? (
          <Button
            size="sm"
            disabled={isSwitching}
            onClick={() => void handleSwitchChain()}
          >
            {isSwitching ? "Switching…" : `Switch to ${chainName}`}
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={claimDisabled}
            onClick={() => handleClaim()}
          >
            {claiming
              ? "Claiming…"
              : onCooldown
                ? "On cooldown"
                : "Claim tokens"}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
