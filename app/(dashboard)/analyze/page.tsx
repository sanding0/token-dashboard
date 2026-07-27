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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useContractAnalyze } from "@/hooks/use-contract-analyze"
import { useManagedTokens } from "@/hooks/use-managed-tokens"
import { getExplorerAddressUrl, shortenAddress } from "@/lib/explorer"
import { getTokenKind, type TokenKindId } from "@/lib/token-kinds"
import { AppChainId } from "@/lib/wagmi-config"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { isAddress } from "viem"
import { useChains, useConnection } from "wagmi"

export default function AnalyzePage() {
  const { address: wallet, isConnected, chainId: walletChainId } = useConnection()
  const chains = useChains()
  const { tokens, addToken, hydrated } = useManagedTokens()

  const [addressInput, setAddressInput] = useState("")
  const [submitted, setSubmitted] = useState("")
  // null = follow wallet / first chain; number = user override
  const [chainIdOverride, setChainIdOverride] = useState<number | null>(null)
  const chainId =
    chainIdOverride ?? walletChainId ?? chains[0]?.id ?? 1

  const {
    address,
    isAddressValid,
    result,
    isLoading,
    isError,
    error,
    refetch,
    analyzed,
  } = useContractAnalyze({
    chainId: chainId as AppChainId,
    addressInput: submitted,
    wallet,
    enabled: hydrated && submitted.length > 0,
  })

  const alreadyAdded = useMemo(() => {
    if (!address) return false
    return tokens.some(
      (t) =>
        t.chainId === chainId &&
        t.address.toLowerCase() === address.toLowerCase(),
    )
  }, [tokens, address, chainId])

  const explorerUrl =
    address != null
      ? getExplorerAddressUrl(chainId, address, chains)
      : null

  const handleAnalyze = (e: React.SubmitEvent) => {
    e.preventDefault()
    const next = addressInput.trim()
    if (!next) {
      toast.error("Contract address is required")
      return
    }
    setSubmitted(next)
    if (!isAddress(next)) {
      toast.error("Invalid address")
    }
  }

  const handleAdd = (kind: TokenKindId) => {
    if (!result?.address) return
    if (!result.isContract) {
      toast.error("Not a contract")
      return
    }
    if (alreadyAdded) {
      toast.error("Already in managed tokens")
      return
    }

    const label =
      result.symbol?.trim() ||
      result.name?.trim() ||
      shortenAddress(result.address)

    addToken({
      id: crypto.randomUUID(),
      label,
      chainId,
      address: result.address,
      kind,
    })
    toast.success(`Added as ${getTokenKind(kind).label}`)
  }

  if (!hydrated) {
    return <PageLoading />
  }

  return (
    <PageShell>
      <PageHeader
        title="Analyze"
        description="Probe an address on a chain: contract check, ERC20 fields, owner, and a suggested token type for Settings."
      />

      <Card>
        <CardHeader>
          <CardTitle>Contract address</CardTitle>
          <CardDescription>
            Uses standard interface calls only — no explorer API required.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAnalyze}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="analyze-chain">Chain</FieldLabel>
                <select
                  id="analyze-chain"
                  value={chainId}
                  onChange={(e) => setChainIdOverride(Number(e.target.value))}
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {chains.map((chain) => (
                    <option key={chain.id} value={chain.id}>
                      {chain.name} ({chain.id})
                    </option>
                  ))}
                </select>
              </Field>

              <Field>
                <FieldLabel htmlFor="analyze-address">Address</FieldLabel>
                <Input
                  id="analyze-address"
                  placeholder="0x…"
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  spellCheck={false}
                />
                <FieldDescription>
                  {isConnected
                    ? "Defaults to your connected network until you pick another chain."
                    : "Connect a wallet to see if you are the owner."}
                </FieldDescription>
              </Field>

              <Button type="submit" disabled={isLoading}>
                {isLoading ? "Analyzing…" : "Analyze"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      {submitted && !isAddressValid ? (
        <EmptyStateCard
          title="Invalid address"
          description="Enter a valid 0x-prefixed address, then analyze again."
        />
      ) : null}

      {submitted && isAddressValid && isError ? (
        <EmptyStateCard
          title="Analyze failed"
          description={
            error instanceof Error
              ? error.message
              : "Could not read this contract. Check the chain and RPC, then retry."
          }
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
            >
              Retry
            </Button>
          }
        />
      ) : null}

      {submitted && isAddressValid && isLoading && !result ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Reading contract…</p>
          </CardContent>
        </Card>
      ) : null}

      {analyzed && result && !result.isContract ? (
        <EmptyStateCard
          title="Not a contract"
          description="This address has no bytecode on the selected chain (EOA or wrong network)."
        />
      ) : null}

      {analyzed && result?.isContract ? (
        <Card>
          <CardHeader>
            <CardTitle>Result</CardTitle>
            <CardDescription className="font-mono text-xs">
              {result.address}
              {explorerUrl ? (
                <>
                  {" · "}
                  <a
                    href={explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline-offset-2 hover:underline"
                  >
                    Explorer
                  </a>
                </>
              ) : null}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <ul className="space-y-1 text-muted-foreground">
              <li>
                Suggested type:{" "}
                <span className="text-foreground">
                  {result.suggestedKindLabel ??
                    "Unknown — pick manually in Settings"}
                </span>
              </li>
              <li>
                ERC20-like:{" "}
                <span className="text-foreground">
                  {result.isErc20 ? "yes" : "no"}
                </span>
              </li>
              {result.name ? (
                <li>
                  Name: <span className="text-foreground">{result.name}</span>
                </li>
              ) : null}
              {result.symbol != null ? (
                <li>
                  Symbol:{" "}
                  <span className="text-foreground">{result.symbol}</span>
                </li>
              ) : null}
              {result.decimals != null ? (
                <li>
                  Decimals:{" "}
                  <span className="text-foreground">{result.decimals}</span>
                </li>
              ) : null}
              {result.totalSupplyFormatted != null ? (
                <li>
                  Total supply:{" "}
                  <span className="text-foreground tabular-nums">
                    {result.totalSupplyFormatted}
                  </span>
                </li>
              ) : null}
              {result.owner ? (
                <li>
                  Owner:{" "}
                  <span className="font-mono text-foreground">
                    {shortenAddress(result.owner)}
                  </span>
                  {result.youAreOwner ? " (you)" : ""}
                </li>
              ) : null}
            </ul>

            <div className="flex flex-wrap gap-2">
              {result.suggestedKind ? (
                <Button
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => handleAdd(result.suggestedKind!)}
                >
                  {alreadyAdded
                    ? "Already added"
                    : `Add as ${result.suggestedKindLabel}`}
                </Button>
              ) : (
                <SettingsLinkButton>Add manually in Settings</SettingsLinkButton>
              )}
              {result.suggestedKind === "ownableMintable" ? (
                <Button
                  type="button"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/mint" />}
                >
                  Go to Mint
                </Button>
              ) : null}
            </div>

            {!result.isErc20 ? (
              <p className="text-sm text-muted-foreground">
                Could not read ERC20 metadata. You can still add the address in
                Settings if you know the type.
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </PageShell>
  )
}
