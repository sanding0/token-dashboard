import { isSameOriginRequest } from "@/lib/api-origin"
import { NextResponse } from "next/server"
import { sepolia } from "viem/chains"

function upstreamUrl() {
  return (
    process.env.SEPOLIA_RPC_URL?.trim() || sepolia.rpcUrls.default.http[0]
  )
}

/**
 * Transparent Sepolia JSON-RPC proxy.
 * Forwards the request body as-is and returns the upstream status/body unchanged
 * so viem/wagmi see the same responses as a direct RPC call.
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32000, message: "Forbidden: same-origin only" },
      },
      { status: 403 },
    )
  }

  const body = await request.arrayBuffer()

  let upstream: Response
  try {
    upstream = await fetch(upstreamUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      cache: "no-store",
    })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Upstream RPC unavailable"
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32000, message },
      },
      { status: 502 },
    )
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type":
        upstream.headers.get("content-type") ?? "application/json",
    },
  })
}
