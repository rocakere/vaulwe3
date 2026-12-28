'use client';
// Measurement page for the wallet-side byte overhead.
//
// It builds the same instruction set as the production single-transaction
// launch, hands it to the wallet for a signature and measures the signed bytes.
// The transaction is then dropped. This file must never gain a send call: no
// sendRawTransaction, no signAndSendTransaction, no server broadcast endpoint.
import { useMemo, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { dryRunMeasure, type DryRunMetrics } from '@/lib/launch-v2';
import { useNetwork } from '@/components/solana-provider';
import { reserveMintLease, finishMintLease } from '@/lib/mint-lease-client';

type Scenario = {
  key: string;
  label: string;
  name: string;
  symbol: string;
  uriLen: number;
  buySol: number;
};

const BASE_URI = 'https://fairbackers.com/m/';
const HEX = '8c2aa9eb7e70710e23c3a4b5c6d7e8f90123';
const uriOf = (len: number) => BASE_URI + HEX.repeat(4).slice(0, Math.max(0, len - BASE_URI.length));

const SCENARIOS: Scenario[] = [
  { key: 'noBuyShort', label: '无首买 · 短名 (4/4/uri46)', name: 'LBA1', symbol: 'LBA1', uriLen: 46, buySol: 0 },
  { key: 'noBuyWorst', label: '无首买 · 最坏 (32/10/uri48)', name: 'N'.repeat(32), symbol: 'S'.repeat(10), uriLen: 48, buySol: 0 },
  { key: 'buyShort', label: '有首买 · 短名 (4/4/uri46)', name: 'LBA1', symbol: 'LBA1', uriLen: 46, buySol: 0.01 },
  { key: 'buyWorst', label: '有首买 · 最坏 (32/10/uri48)', name: 'N'.repeat(32), symbol: 'S'.repeat(10), uriLen: 48, buySol: 0.01 },
];

type Row = DryRunMetrics & { scenario: string; run: number; at: string; wallet: string; phantom: string; host: string; network: string };

// Wallet whitelist: an address that is not listed never sees the controls.
// The default is the single test wallet used for every mainnet launch so far.
const ALLOW = (process.env.NEXT_PUBLIC_DRYRUN_WALLETS || 'Ejomj6dPv9cDpCURGnH9HdVqtksekHVG8fx4pU76zWDb')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function phantomVersion(): string {
  const w = window as unknown as { phantom?: { solana?: { version?: string } } };
  return w.phantom?.solana?.version || 'unknown';
}

function parseSecrets(raw: string): number[][] {
  const text = raw.trim();
  if (!text) return [];
  const parsed = JSON.parse(text) as unknown;
  const rows = Array.isArray(parsed) ? parsed : [];
  return rows
    .map((r) => {
      if (Array.isArray(r) && typeof r[0] === 'number') return r as number[];
      if (r && typeof r === 'object' && Array.isArray((r as { secret?: number[] }).secret)) return (r as { secret: number[] }).secret;
      return null;
    })
    .filter((r): r is number[] => Array.isArray(r) && r.length > 0);
}

export default function DryRunClient() {
  const { connection } = useConnection();
  const { network } = useNetwork();
  const { publicKey, signTransaction, signMessage, connected } = useWallet();
  const [secretsRaw, setSecretsRaw] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');

  const allowed = useMemo(() => !!publicKey && ALLOW.includes(publicKey.toBase58()), [publicKey]);
  const secrets = useMemo(() => {
    try {
      return parseSecrets(secretsRaw);
    } catch {
      return [];
    }
  }, [secretsRaw]);

  async function signer<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (!signTransaction) throw new Error('钱包不支持签名');
    const out = await signTransaction(tx);
    if (!out) throw new Error('钱包没有返回已签名交易');
    return out as T;
  }

  async function runOne(scenario: Scenario, run: number, index: number) {
    if (!publicKey) throw new Error('请先连接钱包');
    // Nothing is broadcast, so a mint fixture can be reused across runs: the
    // mint is never created on chain. Only fall back to a pool lease when the
    // operator pasted no fixture at all.
    const leased = secrets.length ? null : await reserveMintLease(publicKey, signMessage as (m: Uint8Array) => Promise<Uint8Array>);
    try {
      const secret = secrets.length ? secrets[index % secrets.length] : leased!.secret;
      const activeNet = network.id;
      const metrics = await dryRunMeasure(connection, publicKey, signer, {
        label: scenario.label,
        name: scenario.name,
        symbol: scenario.symbol,
        uri: uriOf(scenario.uriLen),
        devBuySol: scenario.buySol,
        programId: network.programId,
        dbcConfig: network.dbcConfig,
        networkId: activeNet,
        mintLease: { secret },
      });
      setRows((prev) => [
        ...prev,
        {
          ...metrics,
          scenario: scenario.key,
          run,
          at: new Date().toISOString(),
          wallet: publicKey.toBase58(),
          phantom: phantomVersion(),
          host: window.location.host,
          network: activeNet,
        },
      ]);
      setLog(`${scenario.label} 第 ${run} 次：装配 ${metrics.assembled} → 签名后 ${metrics.signed}（+${metrics.delta}），已丢弃、未广播`);
    } finally {
      if (leased) await finishMintLease(leased.leaseId, 'release').catch(() => undefined);
    }
  }

  async function runScenario(scenario: Scenario) {
    setBusy(true);
    setError('');
    for (let run = 1; run <= 2; run += 1) {
      try {
        await runOne(scenario, run, rows.length + run - 1);
      } catch (e) {
        setError(`${scenario.label} 第 ${run} 次失败：${(e as Error).message}`);
        break;
      }
    }
    setBusy(false);
  }

  async function runAll() {
    setBusy(true);
    setError('');
    let index = rows.length;
    outer: for (const scenario of SCENARIOS) {
      for (let run = 1; run <= 2; run += 1) {
        try {
          await runOne(scenario, run, index);
          index += 1;
        } catch (e) {
          setError(`${scenario.label} 第 ${run} 次失败：${(e as Error).message}`);
          break outer;
        }
      }
    }
    setBusy(false);
  }

  if (!allowed) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-24 text-sm text-neutral-400">
        <h1 className="mb-4 text-lg text-neutral-200">dry-run 不可用</h1>
        <p>此页面仅对白名单钱包开放。当前{connected ? `钱包 ${publicKey?.toBase58()}` : '未连接钱包'}不在白名单内。</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-16 text-sm text-neutral-200">
      <h1 className="mb-2 text-xl font-semibold">单笔发射 · 钱包字节开销实测（只签名，不广播）</h1>
      <p className="mb-6 text-neutral-400">
        本页没有广播能力：签名后只读取序列化长度，交易立即丢弃。域名 {typeof window !== 'undefined' ? window.location.host : ''} · 网络 {network.id} · 钱包 {publicKey?.toBase58()}
      </p>

      <section className="mb-6 rounded border border-neutral-700 p-4">
        <label className="mb-2 block text-neutral-300">mint 夹具（可选，粘贴本地 vanity 的 secret 数组；留空则从地址池租一枚并在结束后释放）</label>
        <textarea
          className="h-24 w-full rounded bg-neutral-900 p-2 font-mono text-xs"
          value={secretsRaw}
          onChange={(e) => setSecretsRaw(e.target.value)}
          placeholder='[[12,34,...],[...]] 或 [{"secret":[12,34,...]}]'
        />
        <p className="mt-1 text-xs text-neutral-500">已解析 {secrets.length} 枚（每次运行消耗一枚；页面只保存在内存里，不发往服务器）</p>
      </section>

      <div className="mb-6 flex flex-wrap gap-2">
        {SCENARIOS.map((s) => (
          <button
            key={s.key}
            disabled={busy}
            onClick={() => void runScenario(s)}
            className="rounded border border-neutral-600 px-3 py-2 disabled:opacity-40"
          >
            {s.label} · 跑 2 次
          </button>
        ))}
        <button disabled={busy} onClick={() => void runAll()} className="rounded bg-neutral-100 px-3 py-2 font-medium text-neutral-900 disabled:opacity-40">
          全部 8 次
        </button>
      </div>

      {busy && <p className="mb-4 text-amber-300">进行中：每次运行都会弹一次钱包签名，请逐次确认。</p>}
      {log && <p className="mb-4 text-emerald-300">{log}</p>}
      {error && <p className="mb-4 whitespace-pre-wrap text-red-400">{error}</p>}

      {rows.length > 0 && (
        <>
          <table className="mb-6 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-700 text-left text-neutral-400">
                <th className="py-2">场景</th>
                <th>次</th>
                <th>装配</th>
                <th>签名后</th>
                <th>差值</th>
                <th>指令</th>
                <th>静态键</th>
                <th>ALT 可写/只读</th>
                <th>原指令保留</th>
                <th>追加</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-neutral-800">
                  <td className="py-1.5">{r.scenario}</td>
                  <td>{r.run}</td>
                  <td>{r.assembled}</td>
                  <td className={r.signed > 1232 ? 'text-red-400' : ''}>{r.signed}</td>
                  <td className={r.delta > 0 ? 'text-amber-300' : ''}>+{r.delta}</td>
                  <td>
                    {r.ixsAssembled}→{r.ixsSigned}
                  </td>
                  <td>{r.staticKeys}</td>
                  <td>
                    {r.altWritable}/{r.altReadonly}
                  </td>
                  <td>{r.preserved ? '✓' : '✗'}</td>
                  <td className="font-mono text-[10px] text-neutral-400">
                    {r.added.map((a) => `${a.programId.slice(0, 6)}:${a.dataLen}`).join(' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mb-2 flex items-center gap-3">
            <button
              onClick={() => void navigator.clipboard.writeText(JSON.stringify(rows, null, 2))}
              className="rounded border border-neutral-600 px-3 py-1.5"
            >
              复制全部结果 JSON
            </button>
            <button onClick={() => setRows([])} className="rounded border border-neutral-700 px-3 py-1.5 text-neutral-400">
              清空
            </button>
          </div>
          <pre className="max-h-72 overflow-auto rounded bg-neutral-900 p-3 text-[11px] leading-5">{JSON.stringify(rows, null, 2)}</pre>
        </>
      )}
    </main>
  );
}