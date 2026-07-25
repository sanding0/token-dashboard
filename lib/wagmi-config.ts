import { createClient, type Transport } from "viem"
import { arbitrum, mainnet, polygon, sepolia, anvil } from "viem/chains"
import { createConfig, http } from "wagmi"
import { injected, walletConnect } from "wagmi/connectors"

const walletConnectProjectId =
    process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || ""

const chains = [mainnet, arbitrum, polygon, sepolia, anvil] as const

export type AppChainId = (typeof chains)[number]["id"]

const transports: Record<AppChainId, Transport> = {
    [mainnet.id]: http(process.env.NEXT_PUBLIC_MAINNET_RPC_URL || undefined),
    [sepolia.id]: http(process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL || undefined),
    [arbitrum.id]: http(),
    [polygon.id]: http(),
    [anvil.id]: http(),
}

export const wagmiConfig = createConfig({
    chains,
    ssr: true,
    connectors: [
        injected({ shimDisconnect: true }),
        ...(walletConnectProjectId
            ? [
                walletConnect({
                    projectId: walletConnectProjectId,
                    showQrModal: true,
                }),
            ]
            : []),
    ],
    transports,
})

const getExistingChain = (chainId: AppChainId) => {
    const chain = chains.find((c) => c.id === chainId)
    if (!chain) throw new Error(`Chain ${chainId} not found`)
    return chain
}

export function getChainTransport(chainId: AppChainId) {
    const chain = getExistingChain(chainId)
    return transports[chain.id]
}

export function getChainClient(chainId: AppChainId) {
    const chain = getExistingChain(chainId)
    return createClient({ chain, transport: transports[chain.id] })
}
