import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { contractsPaths, loadDeployEnv } from "./deploy-env.mjs"

const SEPOLIA_CHAIN_ID = 11155111
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/

/**
 * @param {string} value
 * @returns {number | null}
 */
function parseBlockNumber(value) {
  if (value == null || value === "") return null
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
    return value
  }
  const raw = String(value).trim()
  if (!raw) return null
  const n = raw.startsWith("0x") || raw.startsWith("0X")
    ? Number.parseInt(raw, 16)
    : Number(raw)
  if (!Number.isInteger(n) || n < 0) return null
  return n
}

/**
 * @param {string} contractsRoot
 * @returns {{ address: string | null, startBlock: number | null, path: string }}
 */
function readSepoliaBroadcast(contractsRoot) {
  const path = join(
    contractsRoot,
    "broadcast",
    "MyToken.s.sol",
    String(SEPOLIA_CHAIN_ID),
    "run-latest.json",
  )
  if (!existsSync(path)) {
    return { address: null, startBlock: null, path }
  }

  const data = JSON.parse(readFileSync(path, "utf8"))
  const fromReturn = data.returns?.["0"]?.value
  const fromTx = data.transactions?.[0]?.contractAddress
  const addressRaw = (fromReturn || fromTx || "").trim()
  const address = ADDRESS_RE.test(addressRaw) ? addressRaw : null

  const receipt = data.receipts?.[0]
  const startBlock = parseBlockNumber(receipt?.blockNumber)

  return { address, startBlock, path }
}

const { root, contractsRoot } = contractsPaths(import.meta.url)
loadDeployEnv(root, contractsRoot)

const fromBroadcast = process.argv.includes("--from-broadcast")
const broadcast = readSepoliaBroadcast(contractsRoot)

const envAddress =
  process.env.NEXT_PUBLIC_TOKEN_ADDRESS?.trim() ||
  process.env.NEXT_PUBLIC_DEMO_CONTRACT_ADDRESS?.trim() ||
  process.env.NEXT_PUBLIC_SUBGRAPH_TOKEN_ADDRESS?.trim() ||
  ""

const addressRaw = fromBroadcast
  ? broadcast.address || envAddress
  : envAddress || broadcast.address || ""

if (!ADDRESS_RE.test(addressRaw)) {
  console.error(`
Missing token address for subgraph/networks.json.

Set one of:
  NEXT_PUBLIC_TOKEN_ADDRESS=0x...
  NEXT_PUBLIC_SUBGRAPH_TOKEN_ADDRESS=0x...
or deploy first so ${broadcast.path} exists.
`)
  process.exit(1)
}

const envStartBlock =
  parseBlockNumber(process.env.SUBGRAPH_START_BLOCK) ??
  parseBlockNumber(process.env.NEXT_PUBLIC_SUBGRAPH_START_BLOCK)

const startBlock = fromBroadcast
  ? broadcast.startBlock ?? envStartBlock
  : envStartBlock ?? broadcast.startBlock

if (startBlock == null) {
  console.error(`
Missing startBlock for subgraph/networks.json.

Set:
  SUBGRAPH_START_BLOCK=11429525
or deploy first so ${broadcast.path} has a receipt blockNumber.
`)
  process.exit(1)
}

const networks = {
  sepolia: {
    MyToken: {
      address: addressRaw,
      startBlock,
    },
  },
}

const outPath = join(root, "subgraph", "networks.json")
writeFileSync(outPath, `${JSON.stringify(networks, null, 2)}\n`)

console.log(`Wrote ${outPath}`)
console.log(`  sepolia MyToken address:    ${addressRaw}`)
console.log(`  sepolia MyToken startBlock: ${startBlock}`)
