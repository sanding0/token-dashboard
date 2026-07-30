import { isAddress, type Address } from "viem"
import { sepolia } from "viem/chains"

/** Client-readable demo token address (NEXT_PUBLIC only). */
export function getDemoContractAddress(): Address | null {
  const raw = process.env.NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS?.trim()
  if (!raw || !isAddress(raw)) return null
  return raw
}

export function getDemoFaucetChainId(): number {
  const raw = process.env.NEXT_PUBLIC_FAUCET_CHAIN_ID?.trim()
  if (raw) {
    const n = Number(raw)
    if (Number.isInteger(n) && n > 0) return n
  }
  return sepolia.id
}
