'use client';
import { useCallback, useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, Transaction, TransactionInstruction, SystemProgram } from '@solana/web3.js';
import { createHash } from 'crypto';
import type { Lang } from '@/lib/i18n';
import { tf, tx } from '@/lib/tx';
import { useNetwork } from '@/components/solana-provider';
import {
  DIVIDEND_ROUND_OFF,
  SEED_CONFIG,
  SEED_DIVIDEND_CLAIM,
  SEED_DIVIDEND_ROUND,
  SEED_DIVIDEND_VAULT,
} from '@/lib/layout';

type ClaimInfo = { round: number; amount: number; proof: string[]; root: string; claimed: boolean };
const u64le = (v: bigint) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, v, true); return b; };
const u32le = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };
const disc = (name: string) => Buffer.from(createHash('sha256').update(`global:${name}`).digest().subarray(0, 8));

export default function DividendClaim({ lang, dark = false, totalDividends }: { lang: Lang; dark?: boolean; totalDividends?: string }) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const { network, guard, guardDetail } = useNetwork();
  const [claims, setClaims] = useState<ClaimInfo[]>([]);
  const [busyRound, setBusyRound] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!publicKey) { setClaims([]); return; }
    try {
      const response = await fetch(`/api/dividend?wallet=${publicKey.toBase58()}&net=${network.id}`, { cache: 'no-store' });
      const body = (await response.json()) as { claims?: ClaimInfo[]; error?: string };
      if (!response.ok) throw new Error(body.error || 'fetch failed');
      setClaims(body.claims ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [publicKey, network.id]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const claim = async (info: ClaimInfo) => {
    if (guard !== 'ok') {
      setMsg(tf(lang, 'On-chain address verification failed ({guard}); signing stopped: {detail}', { guard, detail: guardDetail }, `链上地址未通过校验（${guard}），已停止签名: ${guardDetail}`));
      return;
    }
    if (!publicKey || !network.programId || info.claimed) return;
    setBusyRound(info.round); setMsg('');
    try {
      const programId = new PublicKey(network.programId);
      const pda = (seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds.map((s) => Buffer.from(s)), programId)[0];
      const roundLe = u64le(BigInt(info.round));
      const roundState = pda([Buffer.from(SEED_DIVIDEND_ROUND), roundLe]);
      const onchain = await connection.getAccountInfo(roundState, 'confirmed');
      if (!onchain || !onchain.owner.equals(programId) || onchain.data.length < DIVIDEND_ROUND_OFF.bump + 1) {
        throw new Error(tx(lang, 'On-chain dividend round does not exist', '链上分红轮次不存在'));
      }
      const onchainRoot = Buffer.from(
        onchain.data.subarray(DIVIDEND_ROUND_OFF.root, DIVIDEND_ROUND_OFF.root + 32),
      ).toString('hex');
      if (
        onchainRoot !== info.root ||
        onchain.data.readBigUInt64LE(DIVIDEND_ROUND_OFF.id) !== BigInt(info.round) ||
        BigInt(info.amount) > onchain.data.readBigUInt64LE(DIVIDEND_ROUND_OFF.totalLamports)
      ) {
        throw new Error(tx(lang, 'On-chain root / round / amount verification failed', '链上 root / 轮次 / 金额校验失败'));
      }
      const proofBufs = info.proof.map((h) => Buffer.from(h, 'hex'));
      const ix = new TransactionInstruction({
        programId,
        keys: [
          { pubkey: publicKey, isSigner: true, isWritable: true },
          { pubkey: pda([Buffer.from(SEED_CONFIG)]), isSigner: false, isWritable: true },
          { pubkey: roundState, isSigner: false, isWritable: true },
          { pubkey: pda([Buffer.from(SEED_DIVIDEND_CLAIM), roundLe, publicKey.toBuffer()]), isSigner: false, isWritable: true },
          { pubkey: pda([Buffer.from(SEED_DIVIDEND_VAULT)]), isSigner: false, isWritable: true },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        ],
        data: Buffer.concat([
          disc('claim_dividend'),
          roundLe,
          u64le(BigInt(info.amount)),
          u32le(proofBufs.length),
          ...proofBufs,
        ]),
      });
      const bh = await connection.getLatestBlockhash('confirmed');
      const sig = await sendTransaction(new Transaction().add(ix), connection);
      await connection.confirmTransaction(
        { signature: sig, blockhash: bh.blockhash, lastValidBlockHeight: bh.lastValidBlockHeight },
        'confirmed',
      );
      setClaims((all) => all.map((c) => c.round === info.round ? { ...c, claimed: true } : c));
      setMsg(tf(lang, 'Claimed round {round} (tx {sig}…)', { round: info.round, sig: sig.slice(0, 8) }, `第 ${info.round} 轮已申领（tx ${sig.slice(0, 8)}…）`));
    } catch (e) {
      await load();
      const fresh = await fetch(`/api/dividend?wallet=${publicKey.toBase58()}&net=${network.id}`, { cache: 'no-store' })
        .then((r) => r.json() as Promise<{ claims?: ClaimInfo[] }>)
        .catch(() => ({ claims: [] as ClaimInfo[] }));
      const landed = (fresh.claims ?? []).some((c) => c.round === info.round && c.claimed);
      setMsg(landed
        ? tf(lang, 'Round {round} already landed on-chain — claimed', { round: info.round }, `第 ${info.round} 轮链上已落链申领成功，勿重复提交`)
        : ((e as Error).message?.slice(0, 180) || tx(lang, 'claim failed', '申领失败')));
    } finally {
      setBusyRound(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className={`text-sm font-semibold ${dark ? 'text-white' : 'text-black'}`}>
          {tx(lang, 'Dividend claims', '分红申领')}
          <span className={`ml-2 text-xs font-normal ${dark ? 'text-white/45' : 'text-black/45'}`}>
            {!publicKey
              ? tx(lang, 'connect wallet to check all rounds', '连接钱包查询全部历史轮次')
              : tf(lang, '{count} rounds', { count: claims.length }, `${claims.length} 轮记录`)}
          </span>
        </div>
        <div className={`text-center text-xs ${dark ? 'text-white/55' : 'text-black/55'}`}>
          {tx(lang, 'Total dividends', '合计分红')}{' '}
          <span className={`font-semibold tabular-nums ${dark ? 'text-white' : 'text-black'}`}>{totalDividends ?? '—'}</span>
        </div>
        <span aria-hidden />
      </div>
      {claims.map((info) => (
        <div key={info.round} className={`flex items-center justify-between gap-3 text-xs ${dark ? 'text-white/70' : ''}`}>
          <span>{tf(lang, 'Round {round} · {amount} SOL', { round: info.round, amount: (info.amount / 1e9).toFixed(6) }, `第 ${info.round} 轮 · ${(info.amount / 1e9).toFixed(6)} SOL`)}</span>
          <button
            onClick={() => claim(info)}
            disabled={busyRound !== null || !publicKey || info.claimed || guard !== 'ok'}
            title={info.claimed ? tx(lang, 'Already claimed on-chain — do not resubmit', '链上已申领到账，请勿重复提交') : undefined}
            className={
              dark
                ? 'rounded border border-[#9945FF]/40 bg-[#9945FF]/15 px-3 py-1 text-[11px] text-[#D9C8FF] hover:bg-[#9945FF]/25 disabled:opacity-40'
                : 'rounded border border-purple-300 bg-purple-50 px-3 py-1 text-[11px] text-purple-700 hover:bg-purple-100 disabled:opacity-40'
            }
          >
            {busyRound === info.round ? '…' : info.claimed ? tx(lang, 'Claimed', '已申领') : tx(lang, 'Claim', '申领')}
          </button>
        </div>
      ))}
      {msg && (
        <div className={`max-w-full truncate text-[11px] ${dark ? 'text-white/55' : 'text-black/55'}`} title={msg}>
          {msg}
        </div>
      )}
    </div>
  );
}
