# Token Dashboard

Multi-chain ERC20 dashboard built with **Next.js**, **wagmi v3**, and **viem**. Manage token contracts in localStorage, view balances, mint/transfer, and browse recent Transfer activity.

## Features

- Wallet connect (injected / MetaMask + optional WalletConnect)
- Chain switch UX
- Managed tokens persisted in `localStorage` (type: ERC20 or Ownable + Mint)
- Dashboard balances grouped by chain (native + managed ERC20 across chains)
- Mint / Transfer flows (wrong-network CTA + tx explorer link)
- **Activity**: Transfer events for managed tokens on the **connected chain**
  - First load scans a short lookback window via `eth_getLogs`
  - Later loads only fetch new blocks; results cached in `localStorage` to cut RPC usage
- **Analyze**: Slim pre-check for an address (bytecode, ERC20 fields, `owner()`), suggests token type, one-click add to Settings
- Shared empty / error / loading states across Dashboard, Mint, Transfer, Activity
- Sepolia JSON-RPC proxy at `/api/rpc/sepolia` (keeps Alchemy/Infura keys server-side)
- Foundry contract + ABI sync / deploy scripts

## Setup

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

### Env

Copy `.env.example` → `.env.local` for the Next app. Put deploy keys in `contracts/.env`.

| Variable | Where | Notes |
|----------|-------|-------|
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | `.env.local` | Optional; enables WalletConnect |
| `NEXT_PUBLIC_MAINNET_RPC_URL` | `.env.local` | Optional mainnet RPC override |
| `NEXT_PUBLIC_SEPOLIA_RPC_URL` | `.env.local` | Browser RPC; keep as `/api/rpc/sepolia` (proxy path, no key) |
| `SEPOLIA_RPC_URL` | `.env.local` | Server-only Alchemy/Infura URL for the proxy **and** `pnpm deploy:sepolia` |
| `NEXT_PUBLIC_APP_URL` | `.env.local` | Optional; proxy same-origin allowlist |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | `.env.local` | Optional; default Anvil demo address |
| `SEPOLIA_DEPLOYER_PRIVATE_KEY` | `contracts/.env` | Deployer key for Sepolia |
| `ETHERSCAN_API_KEY` | `contracts/.env` | Optional; enables forge `--verify` |

## Local Anvil demo

```bash
# terminal 1
anvil

# terminal 2
pnpm deploy:anvil
pnpm abi:sync
pnpm dev
```

1. Connect MetaMask to Anvil (`http://127.0.0.1:8545`, chain id `31337`)
2. **Settings** → add token (label + chain + address + type **Ownable + Mint**)
3. **Dashboard** → check balance
4. **Mint** / **Transfer** → select token → switch chain if needed
5. **Activity** → recent Transfer events for managed tokens on the connected chain
6. **Analyze** → paste an address to detect ERC20 / owner and add to Settings

## Deploy to Sepolia

1. Root `.env.local` — shared RPC (also used by the Next proxy):

```bash
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/<key>
NEXT_PUBLIC_SEPOLIA_RPC_URL=/api/rpc/sepolia
```

2. `contracts/.env` — deploy secrets only (see `contracts/.env.example`):

```bash
SEPOLIA_DEPLOYER_PRIVATE_KEY=0x...
ETHERSCAN_API_KEY=...   # optional — enables forge --verify
```

```bash
pnpm deploy:anvil    # local Anvil (optional keys; defaults work)
pnpm deploy:sepolia  # reads SEPOLIA_RPC_URL from .env.local + key from contracts/.env
```

Deployer must have Sepolia ETH. After deploy, add the printed address in **Settings** (Sepolia · Ownable + Mint), then use **Activity** on Sepolia to see mint/transfer events.

## Scripts

| Script | Description |
|--------|-------------|
| `pnpm dev` | Next.js app |
| `pnpm contracts:build` | Forge build |
| `pnpm abi:sync` | Build + export ABI to `lib/abis` |
| `pnpm deploy:anvil` | Deploy MyToken to local Anvil |
| `pnpm deploy:sepolia` | Deploy MyToken to Sepolia (optional verify) |
