'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { pathFor, type Lang } from '@/lib/i18n';
import { tf, tx } from '@/lib/tx';
import { fmtUsd, fmtUsdAmount } from '@/lib/usd';
import { useNetwork } from '@/components/solana-provider';
import TradePanel from '@/components/trade-panel';
import { FAIR_SOCIALS } from '@/lib/repo';
import { reclaimDeadPoolV0, type WalletSigner } from '@/lib/dead-pool';

type Pool = {
  pool: string; mint: string; creator: string; name: string; symbol: string; image: string; uri: string;
  website?: string; twitter?: string; telegram?: string;
  whitepaper?: string; audit?: string; github?: string;
  quoteReserve: number; baseReserve: number; threshold: number; progress: number; isMigrated: boolean;
  activationPoint: number; isMother: boolean; priceSol: number; priceUsd: number | null; dammPool: string;
  dammQuoteReserve?: number | null; supply?: number; decimals?: number; ownerConfig?: string;
  protocolLpReclaimed?: boolean;
  deadPoolReceipt?: { caller: string; baseBurned: number; lpPrincipalWsol: number; feeWsolTotal: number; rewardSlotsClaimed: number; at: number } | null;
  deadPoolNoticeAt?: number | null;
  deadPoolQualifiedAt?: number | null;
  externalLpPresent?: boolean;
};
type Payload = { net: string; ok: boolean; fairMint: string; fairPool: string; dbcConfig: string; pools: Pool[]; solUsd: number | null };

const sol = (l: number, d = 3) => (l / 1e9).toFixed(d);

export default function TokenDetail({ mint, lang }: { mint: string; lang: Lang }) {
  const { network } = useNetwork();
  const { connection } = useConnection();
  const { connected, publicKey, signTransaction } = useWallet();
  const [reclaimBusy, setReclaimBusy] = useState(false);
  const [reclaimMsg, setReclaimMsg] = useState('');
  const [data, setData] = useState<Payload | null>(null);
  const [supply, setSupply] = useState<number | null>(null);
  const [trade, setTrade] = useState(false);
  const [copied, setCopied] = useState(false);

  const pool = useMemo(() => data?.pools.find((p) => p.mint === mint) ?? null, [data, mint]);

  // Mainnet curve trading is live: buy/sell goes straight to the DBC pool, signed by the user's wallet.
  // Only a graduated token whose DAMM pool is not indexed yet has no on-site venue.
  const tradeKind: 'curve' | 'damm' | null = !pool
    ? null
    : pool.isMigrated
      ? (pool.dammPool ? 'damm' : null)
      : 'curve';
  const canTrade = tradeKind !== null;
  const socials = {
    website: pool?.website || (pool?.isMother ? FAIR_SOCIALS.website : ''),
    twitter: pool?.twitter || (pool?.isMother ? FAIR_SOCIALS.twitter : ''),
    telegram: pool?.telegram || (pool?.isMother ? FAIR_SOCIALS.telegram : ''),
    whitepaper: pool?.whitepaper || (pool?.isMother ? FAIR_SOCIALS.whitepaper : ''),
    audit: pool?.audit || (pool?.isMother ? FAIR_SOCIALS.audit : ''),
    github: pool?.github || (pool?.isMother ? FAIR_SOCIALS.github : ''),
  };

  const load = useCallback(() => {
    fetch(`/api/pools?net=${network.id}`).then((r) => r.json()).then(setData).catch(() => setData(null));
  }, [network.id]);
  useEffect(() => { load(); const id = window.setInterval(load, 120_000); return () => window.clearInterval(id); }, [load]);

  useEffect(() => {
    connection.getParsedAccountInfo(new PublicKey(mint)).then((r) => {
      const info = (r.value?.data as { parsed?: { info?: { supply?: string; decimals?: number } } })?.parsed?.info;
      if (info?.supply != null) setSupply(Number(info.supply) / 10 ** (info.decimals ?? 6));
    }).catch(() => setSupply(null));
  }, [connection, mint]);

  const explorer = (addr: string, kind: 'account' | 'token') =>
    `https://solscan.io/${kind}/${addr}${network.id === 'mainnet' ? '' : '?cluster=devnet'}`;
  const copy = () => { navigator.clipboard?.writeText(mint); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  const doReclaim = async () => {
    if (!connected || !publicKey || !signTransaction) { setReclaimMsg(L.deadPoolConnect); return; }
    setReclaimBusy(true);
    setReclaimMsg('');
    try {
      const r = await reclaimDeadPoolV0({
        connection, publicKey,
        signTransaction: signTransaction as unknown as WalletSigner,
        network: { id: network.id, programId: network.programId, dammConfig: network.dammConfig, dbcConfig: network.dbcConfig },
        mint,
        priorityFeeMicroLamports: 0,
        onStatus: (m) => setReclaimMsg(m),
      });
      setReclaimMsg(`${L.deadPoolDone} ${r.signature.slice(0, 8)}… (${r.txBytes} bytes, ALT ${r.altCount})`);
      load();
    } catch (e) {
      setReclaimMsg((e as Error).message || String(e));
    } finally {
      setReclaimBusy(false);
    }
  };

  const priceUsd = pool?.priceUsd ?? null;
  const marketCap = priceUsd != null && supply != null ? priceUsd * supply : null;
  const liqReserve: number = (pool?.isMigrated && pool.dammQuoteReserve != null ? pool.dammQuoteReserve : pool?.quoteReserve) ?? 0;
  const liqUsd = data?.solUsd != null && pool ? (liqReserve / 1e9) * data.solUsd : null;
  const L = lang === 'en'
    ? { price: 'Price', cap: 'Market cap', liq: 'Liquidity', supply: 'Supply', poolSupply: 'Pool supply', progress: 'Curve progress', raised: 'Raised', buy: 'Buy / Sell', migrated: 'Migrated', live: 'Live', mother: 'Mother', copy: 'Copy', copied: 'Copied', back: '← Explore', creator: 'Creator', contract: 'Contract', poolAddr: 'Curve pool', note: 'This token has graduated, but its DAMM pool is not indexed yet — refresh in a moment, or trade it on an external DEX.', info: 'Token info',
      protocolLpReclaimed: 'Protocol LP reclaimed', protocolLpReclaimedNote: 'The protocol position LP has been reclaimed. This does not mean the pool has no liquidity left: third-party LP may still exist, and liquidity shown is the pool’s actual reserve.', externalLpNote: 'External LP is still present in this pool.', deadPoolReady: 'The 85% exit window has opened. Anyone can trigger the protocol LP reclaim; transactions use v0 + a fresh ALT.', deadPoolReclaim: 'Reclaim protocol LP (v0 + ALT)', deadPoolBusy: 'Reclaiming…', deadPoolConnect: 'Connect a wallet first', deadPoolDone: 'Protocol LP reclaimed; receipt written on-chain.', deadPoolStats: (sol: string, rewards: number) => `LP principal ${sol} SOL · reward slots ${rewards}` }
    : lang === 'zh'
      ? { price: '价格', cap: '市值', liq: '流动性', supply: '总量', poolSupply: '池内供应', progress: '曲线进度', raised: '已募', buy: '买入 / 卖出', migrated: '已迁移', live: '曲线中', mother: '母币', copy: '复制', copied: '已复制', back: '← 代币广场', creator: '创建者', contract: '合约地址', poolAddr: '曲线池', note: '该币已毕业，但 DAMM 池地址还没同步到本站——稍后刷新，或先用 DEX 聚合器交易。', info: '代币资料',
        protocolLpReclaimed: '协议 LP 已回收', protocolLpReclaimedNote: '协议仓位 LP 已回收。这不代表池内已无流动性：第三方 LP 仍可能存在，流动性按池内实际储备显示。', externalLpNote: '池内仍有外部 LP 流动性，并未清空。', deadPoolReady: '85% 退出窗口已开启，任何人可触发协议 LP 回收；回收交易统一使用 v0＋临时 ALT。', deadPoolReclaim: '回收协议 LP（v0＋ALT）', deadPoolBusy: '正在回收…', deadPoolConnect: '请先连接钱包', deadPoolDone: '协议 LP 已回收，链上已写入回执。', deadPoolStats: (sol: string, rewards: number) => `LP 本金 ${sol} SOL · reward 槽 ${rewards}` }
      : {
          price: tx(lang, 'Price'), cap: tx(lang, 'Market cap'), liq: tx(lang, 'Liquidity'), supply: tx(lang, 'Supply'), poolSupply: tx(lang, 'Pool supply'), progress: tx(lang, 'Curve progress'), raised: tx(lang, 'Raised'), buy: tx(lang, 'Buy / Sell'), migrated: tx(lang, 'Migrated'), live: tx(lang, 'Live'), mother: tx(lang, 'Mother'), copy: tx(lang, 'Copy'), copied: tx(lang, 'Copied'), back: `← ${tx(lang, 'Explore')}`, creator: tx(lang, 'Creator'), contract: tx(lang, 'Contract'), poolAddr: tx(lang, 'Curve pool'), info: tx(lang, 'Token info'),
          note: tx(lang, 'This token has graduated, but its DAMM pool is not indexed yet — refresh in a moment, or trade it on an external DEX.'),
          protocolLpReclaimed: tx(lang, 'Protocol LP reclaimed'),
          protocolLpReclaimedNote: tx(lang, 'The protocol position LP has been reclaimed. This does not mean the pool has no liquidity left: third-party LP may still exist, and liquidity shown is the pool’s actual reserve.'),
          externalLpNote: tx(lang, 'External LP is still present in this pool.'),
          deadPoolReady: tx(lang, 'The 85% exit window has opened. Anyone can trigger the protocol LP reclaim; transactions use v0 + a fresh ALT.'),
          deadPoolReclaim: tx(lang, 'Reclaim protocol LP (v0 + ALT)'),
          deadPoolBusy: tx(lang, 'Reclaiming…'),
          deadPoolConnect: tx(lang, 'Connect a wallet first'),
          deadPoolDone: tx(lang, 'Protocol LP reclaimed; receipt written on-chain.'),
          deadPoolStats: (sol: string, rewards: number) => tf(lang, 'LP principal {sol} SOL · reward slots {rewards}', { sol, rewards }),
        };

  if (!pool) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-14">
        <div className="text-sm text-black/50">{tx(lang, 'Reading chain…', '正在读取链上数据…')}</div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <a href={pathFor(lang, '/explore')} className="text-xs font-semibold text-purple-700 underline">{L.back}</a>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {pool.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pool.image} alt={pool.name} className="h-14 w-14 rounded-2xl border border-black/10 object-cover" />
        ) : (
          <div className="h-14 w-14 rounded-2xl border border-black/10 bg-purple-100 text-center text-xs leading-[56px] text-purple-700">{pool.symbol.slice(0, 3)}</div>
        )}
        <div className="min-w-0 flex-1 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="truncate text-xl font-bold text-black">{pool.symbol}</span>
            <span className="text-sm text-black/40">{pool.name}</span>
            {pool.isMother && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">{L.mother}</span>}
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${pool.isMigrated ? 'bg-emerald-100 text-emerald-700' : 'bg-purple-100 text-purple-700'}`}>{pool.isMigrated ? L.migrated : L.live}</span>
          </div>
          <button onClick={copy} className="mt-1 font-mono text-[13px] text-black/60 underline">
            {mint.slice(0, 8)}…{mint.slice(-8)} {copied ? L.copied : L.copy}
          </button>
        </div>
        <div className="ml-auto text-right">
          <div className="text-2xl font-bold text-black">{fmtUsd(priceUsd)}</div>
          <div className="text-[11px] text-black/40">{pool.priceSol > 0 && pool.priceSol < 1e-6 ? pool.priceSol.toPrecision(4) : pool.priceSol.toFixed(9)} SOL</div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          [L.cap, fmtUsdAmount(marketCap)],
          [L.liq, fmtUsdAmount(liqUsd)],
          [L.supply, supply != null ? supply.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '—'],
          [L.poolSupply, (pool.baseReserve / 1e6).toLocaleString(undefined, { maximumFractionDigits: 0 })],
          [L.progress, `${Math.round(pool.progress * 100)}%`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-black/10 bg-white/70 px-3 py-2">
            <div className="text-[10px] text-black/45">{k}</div>
            <div className="mt-0.5 truncate text-sm font-semibold text-black">{v}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="rounded-2xl border border-black/10 bg-white/70 p-5">
          <div className="text-sm font-semibold text-black">{L.info}</div>
          <dl className="mt-4 space-y-3 text-[12px]">
            <div className="flex items-start justify-between gap-4">
              <dt className="flex-none text-black/45">{L.contract}</dt>
              <dd className="flex items-center gap-2 text-right">
                <a className="break-all font-mono text-purple-700 underline" target="_blank" rel="noreferrer" href={explorer(mint, 'token')}>{mint}</a>
                <button onClick={copy} className="flex-none rounded border border-black/15 px-1.5 py-0.5 text-[10px] text-black/50 hover:bg-black/5">{copied ? L.copied : L.copy}</button>
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="flex-none text-black/45">{L.poolAddr}</dt>
              <dd className="break-all text-right">
                <a className="font-mono text-purple-700 underline" target="_blank" rel="noreferrer" href={explorer(pool.isMigrated && pool.dammPool ? pool.dammPool : pool.pool, 'account')}>
                  {pool.isMigrated && pool.dammPool ? pool.dammPool : pool.pool}
                </a>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-black/45">{L.creator}</dt>
              <dd className="text-right">
                <a className="font-mono text-purple-700 underline" target="_blank" rel="noreferrer" href={explorer(pool.creator, 'account')}>{pool.creator.slice(0, 6)}…{pool.creator.slice(-6)}</a>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-black/45">{L.raised}</dt>
              <dd className="font-semibold text-black/70">{sol(pool.quoteReserve)} / {sol(pool.threshold || pool.quoteReserve, 2)} SOL</dd>
            </div>
            {(socials.website || socials.twitter || socials.telegram || socials.whitepaper || socials.audit || socials.github) && (
              <div className="flex items-start justify-between gap-4">
                <dt className="flex-none text-black/45">{tx(lang, 'Links', '官方链接')}</dt>
                <dd className="flex flex-wrap items-center justify-end gap-2">
                  {socials.website && <a className="rounded border border-black/15 px-1.5 py-0.5 text-[10px] text-purple-700 underline hover:bg-black/5" target="_blank" rel="noreferrer" href={socials.website}>{tx(lang, 'Website', '官网')}</a>}
                  {socials.whitepaper && <a className="rounded border border-black/15 px-1.5 py-0.5 text-[10px] text-purple-700 underline hover:bg-black/5" target="_blank" rel="noreferrer" href={socials.whitepaper}>{tx(lang, 'Whitepaper', '白皮书')}</a>}
                  {socials.audit && <a className="rounded border border-black/15 px-1.5 py-0.5 text-[10px] text-purple-700 underline hover:bg-black/5" target="_blank" rel="noreferrer" href={socials.audit}>{tx(lang, 'Audit', '审计')}</a>}
                  {socials.github && <a className="rounded border border-black/15 px-1.5 py-0.5 text-[10px] text-purple-700 underline hover:bg-black/5" target="_blank" rel="noreferrer" href={socials.github}>GitHub</a>}
                  {socials.twitter && <a className="rounded border border-black/15 px-1.5 py-0.5 text-[10px] text-purple-700 underline hover:bg-black/5" target="_blank" rel="noreferrer" href={socials.twitter}>X</a>}
                  {socials.telegram && <a className="rounded border border-black/15 px-1.5 py-0.5 text-[10px] text-purple-700 underline hover:bg-black/5" target="_blank" rel="noreferrer" href={socials.telegram}>Telegram</a>}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-5">
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/10">
                <div className={`h-full rounded-full ${pool.isMigrated ? 'bg-emerald-500' : 'bg-purple-600'}`} style={{ width: `${Math.max(2, Math.min(100, Math.round(pool.progress * 100)))}%` }} />
              </div>
              <span className="text-xs font-bold text-black/70">{Math.round(pool.progress * 100)}%</span>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {canTrade ? (
            <button onClick={() => setTrade(true)}
              className={`w-full rounded-lg py-2.5 text-sm font-semibold text-white ${pool.isMigrated ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-purple-700 hover:bg-purple-800'}`}>
              {L.buy}
            </button>
          ) : (
            <div className="rounded-xl border border-black/10 bg-white/70 p-4 text-[11px] leading-6 text-black/50">{L.note}</div>
          )}
          {pool.protocolLpReclaimed && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[11px] leading-5 text-emerald-900">
              <div className="font-semibold">{L.protocolLpReclaimed}</div>
              <div className="mt-1 text-emerald-800/80">{L.protocolLpReclaimedNote}</div>
              {pool.externalLpPresent && <div className="mt-1 font-semibold text-amber-800">{L.externalLpNote}</div>}
              {pool.deadPoolReceipt && (
                <div className="mt-1 font-mono text-[10px] text-emerald-800/70">
                  {L.deadPoolStats((pool.deadPoolReceipt.lpPrincipalWsol / 1e9).toFixed(4), pool.deadPoolReceipt.rewardSlotsClaimed)}
                </div>
              )}
            </div>
          )}
          {!pool.protocolLpReclaimed && pool.isMigrated && !pool.isMother && pool.deadPoolNoticeAt && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-5 text-amber-900">
              <div>{L.deadPoolReady}</div>
              <button
                onClick={doReclaim}
                disabled={reclaimBusy}
                className="mt-2 w-full rounded-lg bg-amber-600 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {reclaimBusy ? L.deadPoolBusy : L.deadPoolReclaim}
              </button>
              {reclaimMsg && <div className="mt-2 break-words text-[10px] text-amber-900/80">{reclaimMsg}</div>}
            </div>
          )}
        </div>
      </div>

      {trade && data && canTrade && (
        <TradePanel
          pool={pool.pool} mint={pool.mint} dbcConfig={pool.ownerConfig || data.dbcConfig}
          kind={tradeKind ?? 'curve'} dammPool={pool.dammPool}
          solUsd={data.solUsd ?? null} priceUsd={pool.priceUsd ?? null} name={pool.name} symbol={pool.symbol}
          lang={lang} onClose={() => setTrade(false)} onDone={() => { setTrade(false); load(); }}
        />
      )}
    </main>
  );
}
