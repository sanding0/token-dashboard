import { MyTokenABI } from "@/lib/abis/MyToken"
import { isSameOriginRequest } from "@/lib/api-origin"
import {
  getFaucetChain,
  getFaucetPrivateKey,
  getFaucetPublicConfig,
  getFaucetRpcUrl,
} from "@/lib/faucet-config"
import {
  checkFaucetRateLimit,
  getAddressCooldownRemaining,
  recordFaucetClaim,
} from "@/lib/faucet-rate-limit"
import { NextResponse } from "next/server"
import {
  createPublicClient,
  createWalletClient,
  http,
  isAddress,
  parseUnits,
  type Address,
  type Hex,
} from "viem"
import { privateKeyToAccount } from "viem/accounts"

export const runtime = "nodejs"

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim()
    if (first) return first
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown"
}

function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status })
}

/** Public faucet status (+ optional per-address cooldown). */
export async function GET(request: Request) {
  const config = getFaucetPublicConfig()
  const { searchParams } = new URL(request.url)
  const addressParam = searchParams.get("address")?.trim()

  let retryAfterMs = 0
  if (addressParam && isAddress(addressParam)) {
    retryAfterMs = getAddressCooldownRemaining({
      address: addressParam,
      cooldownMs: config.cooldownSeconds * 1000,
    })
  }

  return NextResponse.json({
    ...config,
    retryAfterMs,
    canClaim: config.enabled && retryAfterMs === 0,
  })
}

/** Mint demo tokens to the connected wallet address (server pays gas). */
export async function POST(request: Request) {

  
  if (!isSameOriginRequest(request)) {
    return jsonError("Forbidden: same-origin only", 403)
  }

  const config = getFaucetPublicConfig()
  const privateKey = getFaucetPrivateKey()

  if (!config.enabled || !config.contractAddress || !privateKey) {
    return jsonError(
      "Faucet is not configured. Set FAUCET_PRIVATE_KEY and NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS.",
      503,
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonError("Invalid JSON body", 400)
  }

  const address =
    body &&
    typeof body === "object" &&
    "address" in body &&
    typeof (body as { address: unknown }).address === "string"
      ? (body as { address: string }).address.trim()
      : ""

  if (!isAddress(address)) {
    return jsonError("Valid recipient address is required", 400)
  }

  const to = address as Address
  const ip = clientIp(request)
  const cooldownMs = config.cooldownSeconds * 1000

  const limit = checkFaucetRateLimit({
    address: to,
    ip,
    cooldownMs,
  })
  if (!limit.ok) {
    return jsonError(
      limit.scope === "address"
        ? "This wallet already claimed recently. Try again later."
        : "Too many claims from this network. Try again later.",
      429,
      { retryAfterMs: limit.retryAfterMs },
    )
  }

  let chain
  let rpcUrl: string
  try {
    chain = getFaucetChain(config.chainId)
    rpcUrl = getFaucetRpcUrl(config.chainId)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unsupported chain"
    return jsonError(message, 500)
  }

  const account = privateKeyToAccount(privateKey)
  const transport = http(rpcUrl)
  const publicClient = createPublicClient({ chain, transport })
  const walletClient = createWalletClient({
    account,
    chain,
    transport,
  })
  
  try {
    const owner = (await publicClient.readContract({
      address: config.contractAddress,
      abi: MyTokenABI,
      functionName: "owner",
    })) as Address

    if (owner.toLowerCase() !== account.address.toLowerCase()) {
      return jsonError(
        "Faucet wallet is not the token owner. Use the deployer key or transferOwnership.",
        500,
      )
    }

    const amount = parseUnits(config.amount, 18)
    const hash = (await walletClient.writeContract({
      address: config.contractAddress,
      abi: MyTokenABI,
      functionName: "mint",
      args: [to, amount],
    })) as Hex

    recordFaucetClaim({ address: to, ip })

    return NextResponse.json({
      ok: true,
      hash,
      amount: config.amount,
      chainId: config.chainId,
      contractAddress: config.contractAddress,
      to,
    })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Mint transaction failed"
    return jsonError(message, 502)
  }
}
