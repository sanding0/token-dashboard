import { MyTokenABI } from "@/lib/abis/MyToken"
import { isAddress, type Abi, type Address } from "viem"
import { sepolia } from "viem/chains"

/** The single ERC20 this app maintains (MyToken). Configured via env — not user-editable. */
export type AppToken = {
  id: string
  label: string
  chainId: number
  address: Address
  abi: Abi
}

export function getAppTokenChainId(): number {
  const raw =
    process.env.NEXT_PUBLIC_TOKEN_CHAIN_ID?.trim() ||
    process.env.NEXT_PUBLIC_FAUCET_CHAIN_ID?.trim()
  if (raw) {
    const n = Number(raw)
    if (Number.isInteger(n) && n > 0) return n
  }
  return sepolia.id
}

export function getAppTokenAddress(): Address | null {
  const raw =
    process.env.NEXT_PUBLIC_TOKEN_ADDRESS?.trim() ||
    process.env.NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS?.trim()
  if (!raw || !isAddress(raw)) return null
  return raw
}

export function getAppTokenLabel(): string {
  const raw = process.env.NEXT_PUBLIC_TOKEN_LABEL?.trim()
  return raw || "MyToken"
}

export function getAppToken(): AppToken | null {
  const address = getAppTokenAddress()
  if (!address) return null
  const chainId = getAppTokenChainId()
  return {
    id: `${chainId}-${address.toLowerCase()}`,
    label: getAppTokenLabel(),
    chainId,
    address,
    abi: MyTokenABI,
  }
}
