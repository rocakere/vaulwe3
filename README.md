# Vaul (VAUL) — Web App

Official web application for the **Vaul** fair-launch protocol on Solana.

- Site: https://vaul.one
- X: https://x.com/vaulhq
- Telegram: https://t.me/vaulhq
- On-chain program (mainnet): `fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f`
- Contract source and reproducible build: https://github.com/rocakere/vaulhq
- Web app source: https://github.com/rocakere/vaulwe3

## Current release state

The public site runs on **Solana mainnet only**. Devnet is closed: the network
switcher exposes mainnet only, and the public API routes explicitly reject
`?net=devnet` instead of silently falling back to mainnet.

The mainnet program has been upgraded to the final Vaul release and reset to the
child-first model. The legacy mother coin is retired. Child-token issuance is
open; no new mother mint has been created. The planned mother mint address is
reserved on-chain for a later launch, which requires the child phase to run for
at least one week and a separate explicit go-ahead.

Mainnet configuration:

- Program: `fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f`
- Child DBC config: `6v18WTF5tm1FVYTFcJNthm9FJ8k7fSUJvvoJLdzy7CTn` (100 SOL threshold, 74/26/0 split)
- Mother DBC config: `GzoBaziUnDZrBtVcDU2XFqTYSKDuEWaZUxr8ntGTaEke` (100 SOL threshold, 70/25/5 split)
- Single-transaction launch ALT: `5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF`
- Release ELF SHA-256: `a34e2056225c0a8527b7129c2744dd450d2788977274a2403f6256029633bb04`
- Matching IDL SHA-256: `24495d66d255febb08931392aaa0d8cfb131b5e0938f65b3b62e2323a500009f`

## What this repository contains

A Next.js application plus the API routes that back the launch flow:

- token launch: artwork and metadata upload, mint reservation, bonding-curve creation, first buy
- market view and trade panel, creator dividend claims, pool listing
- documentation pages: whitepaper, audit summary, help center (zh / en)

## Stack

- Next.js 16.4 (App Router), React 19, TypeScript, Tailwind CSS 4
- `@solana/web3.js`, SPL Token and Token-2022 metadata, wallet-adapter (Phantom, Solflare, mobile)
- Meteora Dynamic Bonding Curve and CP-AMM SDKs
- Storage and infrastructure: Vercel Blob (artwork and token metadata), Upstash Redis (mint pool, rate limits)

## Networks

Network presets live in `lib/networks.ts`. The public site exposes **Mainnet only**:
`NETWORK_ORDER = ['mainnet']` and `DEFAULT_NETWORK = 'mainnet'`. Devnet RPC
resolution is disabled in `serverRpcFor`, and `/api/pools`, `/api/stats`,
`/api/rpc` and `/api/dividend` reject any non-mainnet `net` parameter. Legacy
pools are retired and hidden.

## Local development

Node.js 20 or newer.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
```

## Environment variables

Names only — values are configured in the hosting environment and are never committed.

| Name | Purpose |
| --- | --- |
| `SOLANA_RPC_MAINNET` / `HELIUS_MAINNET_KEY` | Mainnet RPC endpoint for server-side API routes |
| `NEXT_PUBLIC_ALT_MAINNET` | Mainnet address lookup table for single-transaction launches |
| `NEXT_PUBLIC_LAUNCH_V2_NETWORKS` | networks enabled for the single-transaction launcher (mainnet is the only accepted network) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | mint key pool and rate limiting |
| `BLOB_READ_WRITE_TOKEN` | artwork and token metadata storage |
| `MINT_POOL_ENC_KEY` | encryption key for the pre-generated mint key pool |
| `FAIR_ISSUANCE_MODE` | issuance gate: `open`, `mother-only`, or `closed` (unset or blank means `closed`) |

## Deployment

`main` is deployed directly to Vercel production on push; pull requests are not required.

---

## 中文说明

**Vaul（VAUL）官网**，Solana 上公平发射协议的官方前端。

- 官网：https://vaul.one
- X：https://x.com/vaulhq ｜ Telegram：https://t.me/vaulhq
- 链上程序（主网）：`fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f`
- 合约源码与可复现构建：https://github.com/rocakere/vaulhq
- 官网源码：https://github.com/rocakere/vaulwe3

**当前状态**：官网只运行在 **Solana 主网**，Devnet 已关闭（网络切换只显示主网，公开 API 对 `?net=devnet` 明确拒绝，不再静默回退主网）。主网程序已升级至最终 Vaul 版本并完成重置，旧母币已退役；子币发行已开放，尚未创建新母币。计划母币地址已在链上预留，后续启动母币需至少等子币运行满一周并由用户另行明确同意。

主网配置：

- 程序：`fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f`
- 子币 DBC 表：`6v18WTF5tm1FVYTFcJNthm9FJ8k7fSUJvvoJLdzy7CTn`（100 SOL 门槛，74/26/0）
- 母币 DBC 表：`GzoBaziUnDZrBtVcDU2XFqTYSKDuEWaZUxr8ntGTaEke`（100 SOL 门槛，70/25/5）
- 单笔发射 ALT：`5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF`
- 发布 ELF SHA-256：`a34e2056225c0a8527b7129c2744dd450d2788977274a2403f6256029633bb04`
- 对应 IDL SHA-256：`24495d66d255febb08931392aaa0d8cfb131b5e0938f65b3b62e2323a500009f`

**网络**：预设写在 `lib/networks.ts`，当前只开放主网（`NETWORK_ORDER = ['mainnet']`，默认 `mainnet`）；`serverRpcFor` 不再解析 Devnet RPC，`/api/pools`、`/api/stats`、`/api/rpc`、`/api/dividend` 对任何非主网 `net` 参数返回拒绝。旧主网池已退役并隐藏。

**本地运行**：`npm install` 后 `npm run dev`；环境变量含义见上方英文表格。

**部署**：`main` 直接推送即自动部署到 Vercel 生产环境，不再要求 PR 合并。
