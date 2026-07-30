import {
  getAppTokenAddress,
  getAppTokenChainId,
} from "@/lib/app-token"
import type { Address, Hex } from "viem"
import { anvil, sepolia } from "viem/chains"

export const FAUCET_DEFAULT_AMOUNT = "100"
export const FAUCET_DEFAULT_COOLDOWN_SECONDS = 24 * 60 * 60

export type FaucetPublicConfig = {
  enabled: boolean
  chainId: number
  contractAddress: Address | null
  amount: string
  cooldownSeconds: number
}

export function getFaucetPublicConfig(): FaucetPublicConfig {
  const contractAddress = getAppTokenAddress()
  const hasKey = Boolean(process.env.FAUCET_PRIVATE_KEY?.trim())
  const amount =
    process.env.FAUCET_AMOUNT?.trim() || FAUCET_DEFAULT_AMOUNT
  const cooldownRaw = process.env.FAUCET_COOLDOWN_SECONDS?.trim()
  const cooldownSeconds = cooldownRaw
    ? Math.max(0, Number(cooldownRaw) || FAUCET_DEFAULT_COOLDOWN_SECONDS)
    : FAUCET_DEFAULT_COOLDOWN_SECONDS

  const chainOverride = process.env.FAUCET_CHAIN_ID?.trim()
  const chainId = chainOverride
    ? Number(chainOverride) || getAppTokenChainId()
    : getAppTokenChainId()

  return {
    enabled: hasKey && contractAddress != null,
    chainId,
    contractAddress,
    amount,
    cooldownSeconds,
  }
}

export function getFaucetPrivateKey(): Hex | null {
  const raw = process.env.FAUCET_PRIVATE_KEY?.trim()
  if (!raw) return null
  const key = (raw.startsWith("0x") ? raw : `0x${raw}`) as Hex
  if (key.length !== 66) return null
  return key
}

export function getFaucetRpcUrl(chainId: number): string {
  if (chainId === anvil.id) {
    return process.env.ANVIL_RPC_URL?.trim() || "http://127.0.0.1:8545"
  }
  if (chainId === sepolia.id) {
    return (
      process.env.SEPOLIA_RPC_URL?.trim() || sepolia.rpcUrls.default.http[0]
    )
  }
  throw new Error(`Unsupported faucet chain id ${chainId}`)
}

export function getFaucetChain(chainId: number) {
  if (chainId === anvil.id) return anvil
  if (chainId === sepolia.id) return sepolia
  throw new Error(`Unsupported faucet chain id ${chainId}`)
}
