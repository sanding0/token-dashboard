# Token Dashboard

Single-ERC20 dashboard for **MyToken**, built with **Next.js**, **wagmi v3**, and **viem**. Configure one contract address via env, then view balances, mint/transfer, claim from the faucet, and browse Transfer activity.

## Features

- Wallet connect (injected / MetaMask + optional WalletConnect)
- Chain switch UX
- **One app token** from env (`NEXT_PUBLIC_TOKEN_ADDRESS` + chain id) — not user-editable in the browser
- Dashboard balances (native + app token)
- Mint / Transfer flows (wrong-network CTA + tx explorer link)
- **Activity**: Transfer events for the app token on its chain
  - Prefer **The Graph** when `NEXT_PUBLIC_SUBGRAPH_URL` is set and chain + token address match the indexed deployment (see `subgraph/`)
  - Otherwise: short lookback via `eth_getLogs` + `localStorage` incremental cache
- Shared empty / error / loading states
- Sepolia JSON-RPC proxy at `/api/rpc/sepolia` (keeps Alchemy/Infura keys server-side)
- **Demo faucet**: users call on-chain `faucetMint()` from their wallet (they pay gas; 24h cooldown)
- Foundry contract + ABI sync / deploy scripts
- **Subgraph** in `subgraph/` — indexes MyToken `Transfer` for Activity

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
| `NEXT_PUBLIC_TOKEN_ADDRESS` | `.env.local` | App MyToken address |
| `NEXT_PUBLIC_TOKEN_CHAIN_ID` | `.env.local` | App token chain (`11155111` or `31337`) |
| `NEXT_PUBLIC_TOKEN_LABEL` | `.env.local` | Optional display name (default `MyToken`) |
| `NEXT_PUBLIC_SEPOLIA_RPC_URL` | `.env.local` | Browser RPC; keep as `/api/rpc/sepolia` (proxy path, no key) |
| `SEPOLIA_RPC_URL` | `.env.local` | Server-only Alchemy/Infura URL for the proxy **and** `pnpm deploy:sepolia` |
| `NEXT_PUBLIC_APP_URL` | `.env.local` | Optional; proxy same-origin allowlist |
| `NEXT_PUBLIC_SUBGRAPH_URL` | `.env.local` | Optional; The Graph query URL for Activity |
| `NEXT_PUBLIC_SUBGRAPH_CHAIN_ID` | `.env.local` | Optional; network the subgraph indexes (default Sepolia). Mismatch → RPC fallback |
| `NEXT_PUBLIC_SUBGRAPH_TOKEN_ADDRESS` | `.env.local` | Optional; defaults to `NEXT_PUBLIC_TOKEN_ADDRESS` |
| `SUBGRAPH_START_BLOCK` | `.env.local` | Optional; else read from forge `run-latest.json` when syncing `networks.json` |
| `SEPOLIA_DEPLOYER_PRIVATE_KEY` | `contracts/.env` | Deployer key for Sepolia |
| `ETHERSCAN_API_KEY` | `contracts/.env` | Optional; enables forge `--verify` |

Legacy aliases still work: `NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS`, `NEXT_PUBLIC_FAUCET_CHAIN_ID`.

## Local Anvil demo

```bash
# terminal 1
anvil

# terminal 2
pnpm deploy:anvil
pnpm abi:sync
pnpm dev
```

1. After deploy, set in `.env.local`:
   - `NEXT_PUBLIC_TOKEN_ADDRESS=0x...`
   - `NEXT_PUBLIC_TOKEN_CHAIN_ID=31337`
2. Connect MetaMask to Anvil (`http://127.0.0.1:8545`, chain id `31337`)
3. **Dashboard** → check balance / claim faucet
4. **Mint** / **Transfer** → switch chain if needed
5. **Activity** → recent Transfer events for the app token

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

Deployer must have Sepolia ETH. After deploy, put the address in `.env.local`:

```bash
NEXT_PUBLIC_TOKEN_ADDRESS=0xYourToken
NEXT_PUBLIC_TOKEN_CHAIN_ID=11155111
```

### Demo faucet (user-paid gas)

```bash
NEXT_PUBLIC_TOKEN_ADDRESS=0xYourToken
NEXT_PUBLIC_TOKEN_CHAIN_ID=11155111
```

Restart `pnpm dev`. On **Dashboard**, connect a wallet and click **Claim tokens**. The wallet calls `faucetMint()` (fixed **100 MT**, **24h** per-address cooldown on-chain). The user pays gas; no server key is required.

For local Anvil, use `NEXT_PUBLIC_TOKEN_CHAIN_ID=31337` and fund the claiming wallet with ETH for gas.

## Subgraph (The Graph)

Indexes MyToken `Transfer` events for the Activity page. Local Anvil still uses the RPC fallback.

1. Create a subgraph in [Subgraph Studio](https://thegraph.com/studio/) (Sepolia).
2. Ensure `.env.local` has `NEXT_PUBLIC_TOKEN_ADDRESS` (and optionally `SUBGRAPH_START_BLOCK`). `pnpm subgraph:sync` generates `subgraph/networks.json` from env + forge broadcast.
3. Install + codegen + deploy:

```bash
pnpm install --dir subgraph
pnpm subgraph:codegen
pnpm subgraph:build
# once: pnpm --dir subgraph auth <DEPLOY_KEY>
pnpm subgraph:deploy <SUBGRAPH_SLUG>
```

4. Put the Studio query URL in `.env.local` (only used when chain **and** token address match the indexed deployment):

```bash
NEXT_PUBLIC_SUBGRAPH_URL=https://api.studio.thegraph.com/query/<id>/<name>/version/latest
# NEXT_PUBLIC_SUBGRAPH_CHAIN_ID=11155111
# NEXT_PUBLIC_SUBGRAPH_TOKEN_ADDRESS=0x...   # optional; defaults to NEXT_PUBLIC_TOKEN_ADDRESS
# SUBGRAPH_START_BLOCK=11429525             # optional; else read from forge broadcast
```

`pnpm abi:sync` also refreshes `subgraph/abis/MyToken.json` from the Forge artifact.

## Scripts

| Script | Description |
|--------|-------------|
| `pnpm dev` | Next.js app |
| `pnpm contracts:build` | Forge build |
| `pnpm abi:sync` | Build + export ABI to `lib/abis` (+ `subgraph/abis`) |
| `pnpm deploy:anvil` | Deploy MyToken to local Anvil |
| `pnpm deploy:sepolia` | Deploy MyToken to Sepolia (optional verify) |
| `pnpm subgraph:sync` | Write `subgraph/networks.json` from env / forge broadcast |
| `pnpm subgraph:codegen` | Sync networks + generate AssemblyScript types |
| `pnpm subgraph:build` | Sync networks + compile subgraph |
| `pnpm subgraph:deploy` | Sync networks + deploy to Subgraph Studio (`pnpm subgraph:deploy <slug>`) |
