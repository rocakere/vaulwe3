# Vaul (VAUL) — Web App

Official web application for the **Vaul** fair-launch protocol on Solana.

- Site: https://vaul.one
- X: https://x.com/vaulhq
- Telegram: https://t.me/vaulhq
- On-chain program (same Program ID on Devnet and mainnet): `fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f`
- Contract source and reproducible build: https://github.com/rocakere/vaulhq
- Web app source: https://github.com/rocakere/vaulwe3

## Current release state

The public site runs on **Solana Devnet** while the frozen mainnet release candidate waits for the program upgrade.
The previous mainnet mother coin and child coins are retired and must not be used.

The frozen release candidate is `fair_core.so` (858,704 B), SHA-256
`bd424153e38499b19c91082dc967d3073158dc794bc93c68b866b8c3d895bcb9`, 32 instructions;
the matching IDL SHA-256 is `0855d248c781df98bf89ab9c2f9ec25a3b9cfe10cd065e0daaaf5dea71c15619`.
The local 100 SOL / 30-second vesting regression passed `123 PASS / 0 FAIL`.
Mainnet parameters: 100 SOL migration threshold, mother supply split 70/25/5, child supply split 74/26/0.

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
`NETWORK_ORDER = ['mainnet']` and `DEFAULT_NETWORK = 'mainnet'`. The mainnet preset points at the final
Vaul program, mother/child DBC configs and DAMM config; legacy pools are retired and hidden.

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
| `SOLANA_RPC_DEVNET` / `HELIUS_DEVNET_KEY` | Devnet RPC endpoint for server-side API routes |
| `SOLANA_RPC_MAINNET` / `HELIUS_MAINNET_KEY` | Mainnet RPC endpoint for server-side API routes |
| `NEXT_PUBLIC_ALT_DEVNET` | Devnet address lookup table for single-transaction launches |
| `NEXT_PUBLIC_ALT_MAINNET` | Mainnet address lookup table for single-transaction launches |
| `NEXT_PUBLIC_LAUNCH_V2_NETWORKS` | networks enabled for the single-transaction launcher |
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
- 链上程序（Devnet 与主网同一 Program ID）：`fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f`
- 合约源码与可复现构建：https://github.com/rocakere/vaulhq
- 官网源码：https://github.com/rocakere/vaulwe3

**当前状态**：官网运行在 Solana Devnet，等冻结的主网发布候选完成升级。旧主网母币与旧子币已全部作废，不再使用。冻结 RC 为 `fair_core.so`（858,704 B），SHA-256 `bd424153e38499b19c91082dc967d3073158dc794bc93c68b866b8c3d895bcb9`，32 条指令；对应 IDL SHA-256 `0855d248c781df98bf89ab9c2f9ec25a3b9cfe10cd065e0daaaf5dea71c15619`。本地 100 SOL / 30 秒释放回归 `123 PASS / 0 FAIL`。主网参数：100 SOL 迁移门槛，母币供给 70/25/5，子币供给 74/26/0。

**网络**：预设写在 `lib/networks.ts`，当前只开放主网（`NETWORK_ORDER = ['mainnet']`，默认 `mainnet`）；旧主网池已退役并隐藏。

**本地运行**：`npm install` 后 `npm run dev`；环境变量含义见上方英文表格。

**部署**：`main` 直接推送即自动部署到 Vercel 生产环境，不再要求 PR 合并。
