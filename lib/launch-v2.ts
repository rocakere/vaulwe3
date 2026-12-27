// Single-signature launch path (program v2).
//
// Everything below is assembled into ONE v0 message: compute budget + priority
// fee, DBC pool creation, the first buy, the pool-creator transfer and the
// compact `create_child_token_v2` registration. A frozen address lookup table
// covers the seven protocol-level addresses, so the worst case (32-byte name,
// 10-byte symbol, 48-byte URI, first buy, receipt, priority fee) serialises to
// 1200 bytes against the 1232-byte transaction limit.
//
// Two thresholds are deliberate and different:
//   1232 - the chain's absolute limit; nothing above it is ever broadcast
//   1224 - this site's business gate; above it we fall back to two transactions
//          even though the chain would still accept the single one.
import {
  AddressLookupTableAccount,
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { TOKEN_2022_PROGRAM_ID } from '@solana/spl-token';
import { encodeInstruction } from './launch-idl';
import { LAUNCH_CU_LIMIT, lamports, sanitizeMeta, type ExitMode } from './launch';

export const TX_HARD_LIMIT = 1232;
export const SINGLE_TX_SAFE_GATE = 1224;

const WSOL_MINT = new PublicKey('So11111111111111111111111111111111111111112');
const WSOL_TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const DBC_PROGRAM_ID = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');

const CFG_MOTHER_MINT_OFF = 72;
const CFG_OPS_VAULT_OFF = 296;
const CFG_PAUSED_OFF = 392;

export type PlanReason = 'fits' | 'size' | 'external' | 'no-alt' | 'tx2-only';

export type LaunchPlan = {
  mode: 'single' | 'two';
  reason: PlanReason;
  /** Serialised size of the single-transaction attempt (0 when it was never built). */
  size: number;
};

export type LaunchV2Result = {
  mint: string;
  signature: string;
  tokenConfig: string;
  pool?: string;
  buySignature?: string;
  plan: LaunchPlan;
};

export type LaunchV2Params = {
  name: string;
  symbol: string;
  uri: string;
  exitMode: ExitMode;
  exitProgram?: string;
  exitDataHash?: number[];
  devBuySol?: number;
  mintLease: { secret: number[]; leaseId: string };
  programId: string;
  dbcConfig: string;
  networkId: string;
  onStep?: (step: 'pool' | 'register') => void;
  /** Called once the plan is known and before the first signature is requested. */
  onPlan?: (plan: LaunchPlan) => void | Promise<void>;
  /** Called right before each signature request, so the UI can keep its step text truthful. */
  onBeforeSign?: (which: 1 | 2) => void;
};

type WalletSigner = <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>;

/** v2 is only exposed on networks whose deployed program actually has the instruction. */
export function launchV2Enabled(networkId: string): boolean {
  const raw = (process.env.NEXT_PUBLIC_LAUNCH_V2_NETWORKS || '').trim().toLowerCase();
  if (!raw) return false;
  const list = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes('all') || list.includes(networkId.toLowerCase());
}

/** The third exit is hidden in production until a real partner destination exists. */
export function externalExitEnabled(): boolean {
  return (process.env.NEXT_PUBLIC_EXTERNAL_EXIT || '').trim().toLowerCase() === 'on';
}

// Next only inlines literal `process.env.NEXT_PUBLIC_*` member expressions into the
// client bundle; a computed key such as process.env[`NEXT_PUBLIC_ALT_${net}`] is
// undefined in the browser. Kept as an explicit map so the ALT actually loads and
// the single-transaction gate is measured against the real table.
const ALT_BY_NETWORK: Record<string, string | undefined> = {
  localnet: process.env.NEXT_PUBLIC_ALT_LOCALNET,
  devnet: process.env.NEXT_PUBLIC_ALT_DEVNET,
  mainnet: process.env.NEXT_PUBLIC_ALT_MAINNET,
};

async function loadAlt(connection: Connection, networkId: string): Promise<AddressLookupTableAccount | null> {
  const raw = (ALT_BY_NETWORK[networkId] || '').trim();
  if (!raw) return null;
  try {
    const res = await connection.getAddressLookupTable(new PublicKey(raw));
    return res.value ?? null;
  } catch {
    return null;
  }
}

function priorityFeeIx(): TransactionInstruction[] {
  const micro = Number(process.env.NEXT_PUBLIC_PRIORITY_FEE_MICRO_LAMPORTS || '20000');
  if (!Number.isFinite(micro) || micro <= 0) return [];
  return [ComputeBudgetProgram.setComputeUnitPrice({ microLamports: Math.round(micro) })];
}

function dbcPoolAddress(dbcConfig: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('pool'), dbcConfig.toBuffer(), mint.toBuffer(), WSOL_MINT.toBuffer()],
    DBC_PROGRAM_ID,
  )[0];
}

function registrationIx(
  programId: PublicKey,
  a: {
    creator: PublicKey;
    config: PublicKey;
    childMint: PublicKey;
    allowedCurve: PublicKey;
    dbcConfig: PublicKey;
    dbcPool: PublicKey;
    tokenConfig: PublicKey;
    launchReceipt: PublicKey;
    opsVault: PublicKey;
    name: string;
    symbol: string;
    uri: string;
    exitMode: ExitMode;
    exitProgram: PublicKey;
    exitDataHash: number[];
  },
): TransactionInstruction {
  const data = encodeInstruction('create_child_token_v2', {
    meta: { name: a.name, symbol: a.symbol, uri: a.uri },
    exit_mode: a.exitMode,
    exit_program: a.exitProgram,
    exit_data_hash: a.exitDataHash,
  });
  const keys = [
    { pubkey: a.creator, isSigner: true, isWritable: true },
    { pubkey: a.config, isSigner: false, isWritable: true },
    { pubkey: a.childMint, isSigner: true, isWritable: false },
    { pubkey: a.allowedCurve, isSigner: false, isWritable: false },
    { pubkey: DBC_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: a.dbcConfig, isSigner: false, isWritable: false },
    { pubkey: a.dbcPool, isSigner: false, isWritable: false },
    { pubkey: a.tokenConfig, isSigner: false, isWritable: true },
    { pubkey: a.launchReceipt, isSigner: false, isWritable: true },
    { pubkey: a.opsVault, isSigner: false, isWritable: true },
    { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ];
  // External (exit 3) appends the whitelist record and the destination account.
  // Kept here for completeness; the UI keeps this exit disabled by default.
  if (a.exitMode === 2) {
    const [allowedExit] = PublicKey.findProgramAddressSync(
      [Buffer.from('allowed_exit'), a.exitProgram.toBuffer()],
      programId,
    );
    keys.push({ pubkey: allowedExit, isSigner: false, isWritable: false });
    keys.push({ pubkey: a.exitProgram, isSigner: false, isWritable: false });
  }
  return new TransactionInstruction({ programId, keys, data: Buffer.from(data) });
}

function measure(ixs: TransactionInstruction[], payer: PublicKey, blockhash: string, alts: AddressLookupTableAccount[]) {
  const msg = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message(alts);
  const tx = new VersionedTransaction(msg);
  return { tx, size: tx.serialize().length };
}

/** Token balance the payer ends up with after a simulated first buy. */
function simulatedBuyOut(
  sim: { value: { logs?: string[] | null; postTokenBalances?: Array<{ mint: string; owner?: string; uiTokenAmount: { amount: string } }> | null } },
  mint: PublicKey,
  owner: PublicKey,
): bigint | null {
  const rows = sim.value.postTokenBalances ?? [];
  const row = rows.find((r) => r.mint === mint.toBase58() && r.owner === owner.toBase58());
  if (!row) return null;
  try {
    return BigInt(row.uiTokenAmount.amount);
  } catch {
    return null;
  }
}

export async function launchTokenV2(
  connection: Connection,
  payer: PublicKey,
  signTransaction: WalletSigner,
  params: LaunchV2Params,
): Promise<LaunchV2Result> {
  const programId = new PublicKey(params.programId);
  const mintKp = Keypair.fromSecretKey(Uint8Array.from(params.mintLease.secret));
  if (!mintKp.publicKey.toBase58().endsWith('fair')) throw new Error('mint 后缀校验失败');
  if (!params.dbcConfig) throw new Error('未配置 DBC partner config，无法发币');

  const meta = sanitizeMeta({ name: params.name, symbol: params.symbol, uri: params.uri });
  const dbcConfig = new PublicKey(params.dbcConfig);

  const [config] = PublicKey.findProgramAddressSync([Buffer.from('config')], programId);
  const [tokenConfig] = PublicKey.findProgramAddressSync([Buffer.from('token_config'), mintKp.publicKey.toBuffer()], programId);
  const [launchReceipt] = PublicKey.findProgramAddressSync([Buffer.from('launch_receipt'), mintKp.publicKey.toBuffer()], programId);
  const [allowedCurve] = PublicKey.findProgramAddressSync(
    [Buffer.from('allowed_curve'), DBC_PROGRAM_ID.toBuffer(), dbcConfig.toBuffer()],
    programId,
  );
  const [opsVault] = PublicKey.findProgramAddressSync([Buffer.from('ops_vault')], programId);

  // --- preflight: same reads the legacy path performs, no state is written yet ---
  const cfgInfo = await connection.getAccountInfo(config, 'confirmed');
  if (!cfgInfo) throw new Error(`当前网络缺少本程序的 config（RPC 或 programId 选错了？）：${config.toBase58()}`);
  if (!cfgInfo.owner.equals(programId)) throw new Error('config owner 不是本程序，拒绝发币');
  if (cfgInfo.data.length < CFG_PAUSED_OFF + 1) throw new Error('config 账户数据长度异常，拒绝发币');
  if (cfgInfo.data[CFG_PAUSED_OFF] !== 0) throw new Error('协议处于暂停状态（config.paused），暂不能发新币');
  const motherMint = new PublicKey(cfgInfo.data.subarray(CFG_MOTHER_MINT_OFF, CFG_MOTHER_MINT_OFF + 32));
  if (motherMint.equals(PublicKey.default)) throw new Error('母币尚未铸出（config.mother_mint 为空），此时不能发子币');
  const registeredOpsVault = new PublicKey(cfgInfo.data.subarray(CFG_OPS_VAULT_OFF, CFG_OPS_VAULT_OFF + 32));
  if (!registeredOpsVault.equals(opsVault)) throw new Error('运营金库与 config 登记不一致，拒绝发币');

  const curveAllowed = await connection.getAccountInfo(allowedCurve, 'confirmed');
  if (!curveAllowed) throw new Error('这张子币曲线表尚未登记 allow_curve：请先跑 scripts/allow-child-curve.mjs');
  if (!curveAllowed.owner.equals(programId)) throw new Error('曲线白名单账户 owner 不是本程序，拒绝发币');

  const existing = await connection.getAccountInfo(tokenConfig, 'confirmed');
  if (existing) {
    return {
      mint: mintKp.publicKey.toBase58(),
      signature: '',
      tokenConfig: tokenConfig.toBase58(),
      pool: dbcPoolAddress(dbcConfig, mintKp.publicKey).toBase58(),
      plan: { mode: 'single', reason: 'fits', size: 0 },
    };
  }

  const [anchorMod, dbcSdk] = await Promise.all([
    import('@coral-xyz/anchor'),
    import('@meteora-ag/dynamic-bonding-curve-sdk'),
  ]);
  type BNLike = { toString(): string };
  const BN = (anchorMod as unknown as { BN: new (n: number | string) => BNLike }).BN;
  const dbc = new dbcSdk.DynamicBondingCurveClient(connection, 'confirmed');
  const pool = dbcPoolAddress(dbcConfig, mintKp.publicKey);
  const devBuyLamports = lamports(params.devBuySol ?? 0);
  const exitProgram = params.exitProgram ? new PublicKey(params.exitProgram) : PublicKey.default;
  const exitDataHash = params.exitDataHash ?? new Array(32).fill(0);

  const alt = await loadAlt(connection, params.networkId);
  const alts = alt ? [alt] : [];

  // --- pool leg instructions (no compute budget: we place our own) ---
  // The SDK marks these builders protected on the class, but they are the public
  // entry points every launcher uses; the cast keeps us off the higher-level
  // createPoolWithFirstBuy helper, which cannot carry our minimumAmountOut.
  type LooseCreator = {
    getPoolConfigForNewPool: (cfg: PublicKey) => Promise<{ tokenType: unknown; enableFirstSwapWithMinFee?: number }>;
    buildCreatePoolTx: (...args: unknown[]) => Promise<{ instructions: TransactionInstruction[] }>;
    buildSwapBuyTx: (...args: unknown[]) => Promise<{ instructions?: TransactionInstruction[] } | TransactionInstruction>;
  };
  const creatorSdk = dbc.creator as unknown as LooseCreator;

  async function poolLegIxs(minOut: number): Promise<{ ixs: TransactionInstruction[]; transferIx: TransactionInstruction }> {
    const poolConfig = await creatorSdk.getPoolConfigForNewPool(dbcConfig);
    const quote = {
      mint: { address: WSOL_MINT, tokenProgram: WSOL_TOKEN_PROGRAM, tlvData: Buffer.alloc(0) },
      tokenProgram: WSOL_TOKEN_PROGRAM,
      tokenBadge: null,
    };
    const create = await creatorSdk.buildCreatePoolTx(
      {
        name: meta.name,
        symbol: meta.symbol,
        uri: meta.uri,
        payer,
        poolCreator: payer,
        config: dbcConfig,
        baseMint: mintKp.publicKey,
      },
      poolConfig.tokenType,
      quote,
    );
    const buy = await creatorSdk.buildSwapBuyTx(
      {
        buyer: payer,
        receiver: payer,
        buyAmount: new BN(devBuyLamports),
        minimumAmountOut: new BN(minOut),
        referralTokenAccount: null,
      },
      mintKp.publicKey,
      dbcConfig,
      poolConfig.tokenType,
      quote,
      poolConfig.enableFirstSwapWithMinFee === 1,
    );
    const strip = (ixs: TransactionInstruction[]) => ixs.filter((ix) => !ix.programId.equals(ComputeBudgetProgram.programId));
    const transfer = await dbc.program.methods
      .transferPoolCreator()
      .accountsPartial({ virtualPool: pool, newCreator: tokenConfig, config: dbcConfig, creator: payer })
      .remainingAccounts([
        { pubkey: PublicKey.findProgramAddressSync([Buffer.from('meteora'), pool.toBuffer()], DBC_PROGRAM_ID)[0], isSigner: false, isWritable: false },
      ])
      .instruction();
    return {
      ixs: [...strip(create.instructions), ...strip((buy as { instructions?: TransactionInstruction[] }).instructions ?? [buy as unknown as TransactionInstruction])],
      transferIx: transfer,
    };
  }

  const regIx = registrationIx(programId, {
    creator: payer,
    config,
    childMint: mintKp.publicKey,
    allowedCurve,
    dbcConfig,
    dbcPool: pool,
    tokenConfig,
    launchReceipt,
    opsVault,
    name: meta.name,
    symbol: meta.symbol,
    uri: meta.uri,
    exitMode: params.exitMode,
    exitProgram,
    exitDataHash,
  });

  const head = () => [ComputeBudgetProgram.setComputeUnitLimit({ units: LAUNCH_CU_LIMIT }), ...priorityFeeIx()];

  // --- plan: single transaction if it fits both gates ---
  const poolExists = Boolean(await connection.getAccountInfo(pool, 'confirmed'));
  const blockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
  let plan: LaunchPlan;
  let single: VersionedTransaction | null = null;

  if (poolExists) {
    // A previous attempt already built the pool: only the registration is left.
    plan = { mode: 'two', reason: 'tx2-only', size: 0 };
  } else if (params.exitMode === 2) {
    // The third exit always runs as two transactions in this release.
    plan = { mode: 'two', reason: 'external', size: 0 };
  } else {
    const leg = await poolLegIxs(0);
    const { tx, size } = measure([...head(), ...leg.ixs, leg.transferIx, regIx], payer, blockhash, alts);
    if (size <= SINGLE_TX_SAFE_GATE) {
      plan = { mode: 'single', reason: 'fits', size };
      single = tx;
    } else if (size <= TX_HARD_LIMIT) {
      plan = { mode: 'two', reason: 'size', size };
    } else {
      plan = { mode: 'two', reason: alts.length ? 'size' : 'no-alt', size };
    }
  }
  await params.onPlan?.(plan);

  // --- helpers for one signature round ---
  // The wallet can sit on its confirmation sheet longer than a blockhash lives, so
  // every send rebuilds from the freshest blockhash and re-checks validity before
  // the signature is requested and again before broadcast. An expired blockhash
  // never reaches the cluster: the caller gets a clear "nothing was sent" error.
  async function signAndSend(ixs: TransactionInstruction[], label: string): Promise<string> {
    const fresh = async () => (await connection.getLatestBlockhash('confirmed')).blockhash;
    const build = (bh: string) => {
      const built = measure(ixs, payer, bh, alts);
      if (built.size > TX_HARD_LIMIT) throw new Error(`${label} ${built.size} 字节，超过链上 ${TX_HARD_LIMIT} 字节上限（未发送）`);
      return built;
    };
    let built = build(await fresh());
    const sim = await connection.simulateTransaction(built.tx, { sigVerify: false, replaceRecentBlockhash: true });
    if (sim.value.err) {
      const logs = (sim.value.logs ?? []).slice(-10).join('\n');
      throw new Error(`${label}预演未通过（未扣钱、未发送）：${JSON.stringify(sim.value.err)}\n${logs}`);
    }
    if (!(await connection.isBlockhashValid(built.tx.message.recentBlockhash, { commitment: 'confirmed' })).value) {
      built = build(await fresh());
    }
    const signed = await signTransaction(built.tx);
    if (!(signed instanceof VersionedTransaction)) throw new Error('钱包返回的不是 v0 交易（未发送）');
    // v0 signatures live in an array indexed by the message's account keys, so adding
    // the mint signature cannot disturb the order the wallet just produced.
    signed.sign([mintKp]);
    const required = signed.message.header.numRequiredSignatures;
    const present = signed.signatures.filter((s) => s.some((b) => b !== 0)).length;
    if (present !== required) throw new Error(`签名数量不对：${present}/${required}（未发送）`);
    const raw = signed.serialize();
    if (raw.length > TX_HARD_LIMIT) throw new Error(`最终交易 ${raw.length} 字节，超过链上 ${TX_HARD_LIMIT} 字节上限（未发送）`);
    if (!(await connection.isBlockhashValid(signed.message.recentBlockhash, { commitment: 'confirmed' })).value) {
      throw new Error(`${label}的 blockhash 在钱包确认期间过期（未发送、未扣费），请重新点“发起代币”重试`);
    }
    const sig = await connection.sendRawTransaction(raw, { maxRetries: 3, preflightCommitment: 'confirmed' });
    await confirmByPolling(connection, sig);
    return sig;
  }

  let signature = '';
  let buySignature: string | undefined;

  if (plan.mode === 'single' && single) {
    params.onStep?.('pool');
    // Slippage: the first buy happens inside the same transaction that creates
    // the pool, so the expected output is deterministic. Ask the cluster what it
    // is, then require at least 99.5% of it instead of passing 0.
    let minOut = 0;
    if (devBuyLamports > 0) {
      const sim = await connection.simulateTransaction(single, { sigVerify: false, replaceRecentBlockhash: true });
      if (sim.value.err) {
        const logs = (sim.value.logs ?? []).slice(-10).join('\n');
        throw new Error(`建池预演未通过（未扣钱、未发送）：${JSON.stringify(sim.value.err)}\n${logs}`);
      }
      const out = simulatedBuyOut(sim, mintKp.publicKey, payer);
      if (out === null) throw new Error('预演没有返回首买到账数量，无法设定最小到账（未发送）');
      minOut = Number((out * 995n) / 1000n);
      if (minOut <= 0) throw new Error('首买最小到账计算为 0（未发送）');
      const leg = await poolLegIxs(minOut);
      const ixs = [...head(), ...leg.ixs, leg.transferIx, regIx];
      params.onBeforeSign?.(1);
      const sig = await signAndSend(ixs, '单笔发射');
      signature = sig;
      buySignature = sig;
    } else {
      const leg0 = await poolLegIxs(0);
      params.onBeforeSign?.(1);
      const sig = await signAndSend([...head(), ...leg0.ixs, leg0.transferIx, regIx], '单笔发射');
      signature = sig;
    }
  } else {
    // --- two transactions: tx1 pool + first buy + creator transfer, tx2 registration ---
    if (!poolExists) {
      params.onStep?.('pool');
      let minOut = 0;
      const leg0 = await poolLegIxs(0);
      const first = measure([...head(), ...leg0.ixs, leg0.transferIx], payer, blockhash, alts);
      if (devBuyLamports > 0) {
        const sim = await connection.simulateTransaction(first.tx, { sigVerify: false, replaceRecentBlockhash: true });
        if (sim.value.err) {
          const logs = (sim.value.logs ?? []).slice(-10).join('\n');
          throw new Error(`建池预演未通过（未扣钱、未发送）：${JSON.stringify(sim.value.err)}\n${logs}`);
        }
        const out = simulatedBuyOut(sim, mintKp.publicKey, payer);
        if (out === null) throw new Error('预演没有返回首买到账数量，无法设定最小到账（未发送）');
        minOut = Number((out * 995n) / 1000n);
      }
      const leg = await poolLegIxs(Math.max(0, minOut));
      params.onBeforeSign?.(1);
      const sig1 = await signAndSend([...head(), ...leg.ixs, leg.transferIx], '第一笔（建池 + 首买 + 转交 creator）');
      signature = sig1;
      buySignature = devBuyLamports > 0 ? sig1 : undefined;
    }
    params.onStep?.('register');
    params.onBeforeSign?.(2);
    const sig2 = await signAndSend([...head(), regIx], '第二笔（注册到协议）');
    if (!signature) signature = sig2;
  }

  return {
    mint: mintKp.publicKey.toBase58(),
    signature,
    tokenConfig: tokenConfig.toBase58(),
    pool: pool.toBase58(),
    buySignature,
    plan,
  };
}

async function confirmByPolling(connection: Connection, signature: string) {
  for (let i = 0; i < 90; i++) {
    const status = (await connection.getSignatureStatus(signature, { searchTransactionHistory: true }))?.value;
    if (status?.err) throw new Error(`transaction failed: ${JSON.stringify(status.err)} sig=${signature}`);
    if (status && (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized')) return;
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error(`transaction not confirmed in time: ${signature}`);
}