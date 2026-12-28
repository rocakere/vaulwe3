// Single-signature launch path (program v3).
//
// Everything below is assembled into ONE v0 message: DBC pool creation, the
// first buy, the pool-creator transfer and the compact
// `create_child_token_v3` registration. A frozen address lookup table covers
// thirteen addresses: the seven protocol-level accounts plus six program ids
// (DBC, SPL Token, Token-2022, System, ATA and the launch program). Letting the
// program ids live in the table is the whole point of the local compiler below:
// web3.js keeps every invoked program id in the static key list.
//
// Size budget, measured rather than assumed (2026-12-28, on fairbackers.com):
//   1232 - the chain's absolute limit; nothing above it is ever broadcast
//   222  - the most a wallet has been measured to add on mainnet (nine
//          Lighthouse assertions back in v2: 941 -> 1163 bytes; the v3 launch
//          itself only received two ComputeBudget instructions, +52)
//   10   - margin for the instruction mix drifting between builds
//   => pre-sign budget = 1232 - 222 - 10 = 1000 bytes.
//
// v3 reads name/symbol/uri from the child mint instead of the instruction data
// and drops the two always-zero exit bytes. With the 13-entry table the
// 2026-12-28 first-buy launch (4/4/uri 46, 0.01 SOL buy) recompiles to 759
// bytes: 10 static keys, 9 instructions, and 811 bytes on chain once the wallet
// appended its two ComputeBudget instructions (+52). Worst case (name 32 /
// symbol 10 / uri 48, 0.01 SOL buy) is 797 bytes, i.e. 1019 with the full
// 222-byte wallet allowance, 213 bytes below the chain limit. There is no
// ComputeBudget instruction in the message: the heaviest instruction needs
// 75,919 CU against a default of 200,000, and the wallet sets its own priority
// fee anyway.
// The wallet only adds its bytes after it signs, so they cannot be measured up
// front. Both checks therefore stay: the pre-sign one keeps doomed transactions
// away from the wallet, the post-sign one catches a wallet that added more than
// the measured maximum and reports assembly / returned size / difference.
//
// There is no multi-transaction fallback on purpose. A split launch is not
// atomic: the pool leg can land while the registration (which carries the
// 0.01 SOL fee) never runs, which leaves a coin that exists on chain but was
// never registered with the protocol. When the single transaction cannot be
// built we refuse to launch instead, before any signature is requested, so a
// failed attempt never touches the chain and never costs anything.
import {
  AddressLookupTableAccount,
  ComputeBudgetProgram,
  Connection,
  Keypair,
  MessageV0,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
} from '@solana/web3.js';
import { TOKEN_2022_PROGRAM_ID } from '@solana/spl-token';
import { encodeInstruction } from './launch-idl';
import { lamports, sanitizeMeta, type ExitMode } from './launch';

export const TX_HARD_LIMIT = 1232;
/** Bytes the wallet appends on mainnet after we hand the transaction over: nine
 *  Lighthouse instructions, measured as 212 on one dry run and 222 when a real
 *  first-buy launch was signed. The gate budgets the larger value. */
export const WALLET_OVERHEAD_MAX = 222;
export const SAFETY_MARGIN = 10;
/** Largest assembly we allow before asking the wallet for a signature.
 *  v3 worst case (first buy, name 32 / symbol 10 / uri 48) assembles to 797. */
export const PRE_SIGN_BUDGET = TX_HARD_LIMIT - WALLET_OVERHEAD_MAX - SAFETY_MARGIN;

/**
 * Where a failed launch stopped. The UI shows the on-chain reconciliation hint
 * only for `broadcast`; anything else never reached the cluster.
 */
export type LaunchStage = 'pre-sign' | 'signed-not-broadcast' | 'broadcast';

export class LaunchError extends Error {
  readonly stage: LaunchStage;
  readonly detail: Record<string, number | string>;

  constructor(stage: LaunchStage, message: string, detail: Record<string, number | string> = {}) {
    super(message);
    this.name = 'LaunchError';
    this.stage = stage;
    this.detail = detail;
  }
}

const WSOL_MINT = new PublicKey('So11111111111111111111111111111111111111112');
const WSOL_TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const DBC_PROGRAM_ID = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');

const CFG_MOTHER_MINT_OFF = 72;
const CFG_OPS_VAULT_OFF = 296;
const CFG_PAUSED_OFF = 392;

export type PlanReason = 'fits';

export type LaunchPlan = {
  mode: 'single';
  reason: PlanReason;
  /** Serialised size of the single-transaction attempt. */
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
  onStep?: (step: 'pool') => void;
  /** Called once the plan is known and before the first signature is requested. */
  onPlan?: (plan: LaunchPlan) => void | Promise<void>;
  /** Called right before the signature request, so the UI can keep its step text truthful. */
  onBeforeSign?: (which: 1) => void;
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

// The table never changes (it is frozen, authority = None), so one read per
// page session is enough; re-reading it on every launch is what made the gate
// depend on a single RPC call that could be rate limited.
const ALT_CACHE = new Map<string, AddressLookupTableAccount>();

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function loadAlt(connection: Connection, networkId: string): Promise<AddressLookupTableAccount> {
  const cached = ALT_CACHE.get(networkId);
  if (cached) return cached;
  const raw = (ALT_BY_NETWORK[networkId] || '').trim();
  if (!raw) {
    throw new Error(
      `单笔发射已阻止：${networkId} 未配置地址查找表（NEXT_PUBLIC_ALT_${networkId.toUpperCase()} 为空）。未请求签名、未扣钱。`,
    );
  }
  let lastError = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await connection.getAddressLookupTable(new PublicKey(raw));
      if (res.value) {
        ALT_CACHE.set(networkId, res.value);
        return res.value;
      }
      lastError = '链上返回空账户（表可能已停用）';
    } catch (e) {
      lastError = (e as Error)?.message ?? String(e);
    }
    if (attempt === 1) await sleep(400);
  }
  // Never degrade to a multi-transaction launch when the table cannot be read:
  // that path is not atomic and leaves half-registered coins behind.
  throw new Error(
    `单笔发射已阻止：读取地址查找表 ${raw} 失败（${lastError}）。未请求签名、未扣钱，请重试。`,
  );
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
  // v3 carries no metadata: the curve program already wrote name/symbol/uri into
  // this mint earlier in the same transaction, so the program reads them from the
  // mint's Token-2022 metadata. The exit payload is Option because only the
  // External exit uses it, which keeps 62 zero bytes out of every launch.
  const external = a.exitMode === 2;
  const data = encodeInstruction('create_child_token_v3', {
    exit_mode: a.exitMode,
    exit_program: external ? a.exitProgram : null,
    exit_data_hash: external ? a.exitDataHash : null,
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

// v0 compilation.
//
// `TransactionMessage.compileToV0Message` never moves an invoked program id into
// a lookup table: its key filter requires `!isInvoked`, so program ids stay in
// the static key list even when the table already holds them. The runtime
// resolves a program id through loaded addresses like any other account key, so
// this is the same algorithm with that one exclusion removed: non-signer keys
// (program ids included) found in a table are drained into it, writable first
// then readonly, in table order.
function compileV0(
  instructions: TransactionInstruction[],
  payerKey: PublicKey,
  recentBlockhash: string,
  lookupTables: AddressLookupTableAccount[],
): MessageV0 {
  type KeyMeta = { isSigner: boolean; isWritable: boolean };
  const metas = new Map<string, KeyMeta>();
  const touch = (pk: PublicKey): KeyMeta => {
    const key = pk.toBase58();
    let meta = metas.get(key);
    if (!meta) {
      meta = { isSigner: false, isWritable: false };
      metas.set(key, meta);
    }
    return meta;
  };
  const payerMeta = touch(payerKey);
  payerMeta.isSigner = true;
  payerMeta.isWritable = true;
  for (const ix of instructions) {
    touch(ix.programId);
    for (const key of ix.keys) {
      const meta = touch(key.pubkey);
      if (key.isSigner) meta.isSigner = true;
      if (key.isWritable) meta.isWritable = true;
    }
  }

  const addressTableLookups: MessageV0['addressTableLookups'] = [];
  const loadedWritable: PublicKey[] = [];
  const loadedReadonly: PublicKey[] = [];
  for (const table of lookupTables) {
    const writableIndexes: number[] = [];
    const readonlyIndexes: number[] = [];
    for (const address of [...metas.keys()]) {
      const meta = metas.get(address);
      if (!meta || meta.isSigner) continue;
      const tableIndex = table.state.addresses.findIndex((a) => a.toBase58() === address);
      if (tableIndex < 0) continue;
      const pubkey = new PublicKey(address);
      if (meta.isWritable) {
        writableIndexes.push(tableIndex);
        loadedWritable.push(pubkey);
      } else {
        readonlyIndexes.push(tableIndex);
        loadedReadonly.push(pubkey);
      }
      metas.delete(address);
    }
    if (writableIndexes.length > 0 || readonlyIndexes.length > 0) {
      addressTableLookups.push({ accountKey: table.key, writableIndexes, readonlyIndexes });
    }
  }

  const remaining = [...metas.entries()];
  const writableSigners = remaining.filter(([, m]) => m.isSigner && m.isWritable);
  const readonlySigners = remaining.filter(([, m]) => m.isSigner && !m.isWritable);
  const writableUnsigned = remaining.filter(([, m]) => !m.isSigner && m.isWritable);
  const readonlyUnsigned = remaining.filter(([, m]) => !m.isSigner && !m.isWritable);
  const staticAccountKeys = [
    ...writableSigners,
    ...readonlySigners,
    ...writableUnsigned,
    ...readonlyUnsigned,
  ].map(([address]) => new PublicKey(address));
  if (staticAccountKeys.length === 0 || !staticAccountKeys[0].equals(payerKey)) {
    throw new Error('v0 编译失败：手续费付款方不是第一个可写签名者');
  }
  const header = {
    numRequiredSignatures: writableSigners.length + readonlySigners.length,
    numReadonlySignedAccounts: readonlySigners.length,
    numReadonlyUnsignedAccounts: readonlyUnsigned.length,
  };

  const accountKeys = [...staticAccountKeys, ...loadedWritable, ...loadedReadonly];
  const indexOf = new Map<string, number>();
  accountKeys.forEach((key, i) => indexOf.set(key.toBase58(), i));
  const indexFor = (key: PublicKey): number => {
    const found = indexOf.get(key.toBase58());
    if (found === undefined) throw new Error(`v0 编译失败：缺少账户 ${key.toBase58()}`);
    return found;
  };
  const compiledInstructions = instructions.map((ix) => ({
    programIdIndex: indexFor(ix.programId),
    accountKeyIndexes: ix.keys.map((key) => indexFor(key.pubkey)),
    data: Uint8Array.from(ix.data),
  }));

  return new MessageV0({ header, staticAccountKeys, recentBlockhash, compiledInstructions, addressTableLookups });
}

function measure(ixs: TransactionInstruction[], payer: PublicKey, blockhash: string, alts: AddressLookupTableAccount[]) {
  const msg = compileV0(ixs, payer, blockhash, alts);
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
  if (!params.dbcConfig) throw new LaunchError('pre-sign', '未配置 DBC partner config，无法发币');

  // External exits stay closed in production no matter what the UI or the env
  // flag says: the destination is only checked for ownership, never for being
  // the partner's derived PDA, so an open External exit is an exposure we are
  // not ready for yet.
  if (params.exitMode === 2 && params.networkId !== 'devnet' && params.networkId !== 'localnet') {
    throw new LaunchError(
      'pre-sign',
      '生产环境 External 出口已关闭：仅允许 Creator 与 FAIR 金库两种出口。未请求签名、未扣钱。',
    );
  }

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
  const alts = [alt];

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
    const buy = devBuyLamports > 0
      ? await creatorSdk.buildSwapBuyTx(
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
        )
      : null;
    const strip = (ixs: TransactionInstruction[]) => ixs.filter((ix) => !ix.programId.equals(ComputeBudgetProgram.programId));
    // The first buy is optional: with an empty amount the DBC swap instruction
    // fails on chain with AmountIsZero (6005), so the instruction itself has to
    // be left out instead of being sent with a zero amount.
    const buyIxs = buy
      ? strip((buy as { instructions?: TransactionInstruction[] }).instructions ?? [buy as unknown as TransactionInstruction])
      : [];
    const transfer = await dbc.program.methods
      .transferPoolCreator()
      .accountsPartial({ virtualPool: pool, newCreator: tokenConfig, config: dbcConfig, creator: payer })
      .remainingAccounts([
        { pubkey: PublicKey.findProgramAddressSync([Buffer.from('meteora'), pool.toBuffer()], DBC_PROGRAM_ID)[0], isSigner: false, isWritable: false },
      ])
      .instruction();
    return {
      ixs: [...strip(create.instructions), ...buyIxs],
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

  // No ComputeBudget instruction: the whole launch stays inside the default
  // per-instruction budget (the heaviest one, the curve's create_pool, measures
  // 75,919 CU against 200,000), and the instruction costs 38 bytes that the
  // first-buy worst case does not have to spare.
  const head = () => [] as TransactionInstruction[];

  // --- plan: one transaction, or refuse to launch at all ---
  const poolExists = Boolean(await connection.getAccountInfo(pool, 'confirmed'));
  if (poolExists) {
    // A pool already exists for this mint: an earlier attempt must have stopped
    // between creating the pool and registering it. Building anything here would
    // either duplicate the pool or produce a second transaction, so refuse and let
    // the caller hand out a fresh mint instead.
    throw new LaunchError(
      'pre-sign',
      `单笔发射已阻止：这个 mint 的曲线池已经存在（${pool.toBase58()}），说明上次只走完了建池，没有完成注册。本站不会再发第二笔补注册；请刷新后重新发起（会换用新的 mint）。未扣钱。`,
    );
  }

  const blockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
  const leg = await poolLegIxs(0);
  const { tx: single, size } = measure([...head(), ...leg.ixs, leg.transferIx, regIx], payer, blockhash, alts);

  // The wallet appends its own instructions after we hand the transaction over,
  // so the only budget we can enforce up front is the chain limit minus what the
  // wallet has been measured to add.
  if (size > PRE_SIGN_BUDGET) {
    const hint = '请缩短名称、符号或简介，或减小首买金额';
    throw new LaunchError(
      'pre-sign',
      `单笔发射已阻止：装配 ${size} 字节，超出安全预算 ${PRE_SIGN_BUDGET} 字节（链上上限 ${TX_HARD_LIMIT} − 钱包实测追加 ${WALLET_OVERHEAD_MAX} − 余量 ${SAFETY_MARGIN}）共 ${size - PRE_SIGN_BUDGET} 字节。${hint}。未请求签名、未扣钱。`,
      { assembled: size, budget: PRE_SIGN_BUDGET, over: size - PRE_SIGN_BUDGET },
    );
  }

  const plan: LaunchPlan = { mode: 'single', reason: 'fits', size };
  await params.onPlan?.(plan);

  // --- helpers for one signature round ---
  // The wallet can sit on its confirmation sheet longer than a blockhash lives, so
  // every send rebuilds from the freshest blockhash and re-checks validity before
  // the signature is requested and again before broadcast. An expired blockhash
  // never reaches the cluster: the caller gets a clear "nothing was sent" error.
  async function signAndSend(ixs: TransactionInstruction[], label: string, overBudgetHint = ''): Promise<string> {
    const fresh = async () => (await connection.getLatestBlockhash('confirmed')).blockhash;
    const build = (bh: string) => {
      const built = measure(ixs, payer, bh, alts);
      if (built.size > PRE_SIGN_BUDGET) {
        throw new LaunchError(
          'pre-sign',
          `${label}装配 ${built.size} 字节，超出安全预算 ${PRE_SIGN_BUDGET} 字节${overBudgetHint ? `。${overBudgetHint}` : ''}（未请求签名、未扣钱）`,
          { assembled: built.size, budget: PRE_SIGN_BUDGET },
        );
      }
      return built;
    };
    let built = build(await fresh());
    const sim = await connection.simulateTransaction(built.tx, { sigVerify: false, replaceRecentBlockhash: true });
    if (sim.value.err) {
      const logs = (sim.value.logs ?? []).slice(-10).join('\n');
      throw new LaunchError('pre-sign', `${label}预演未通过（未扣钱、未发送）：${JSON.stringify(sim.value.err)}\n${logs}`);
    }
    if (!(await connection.isBlockhashValid(built.tx.message.recentBlockhash, { commitment: 'confirmed' })).value) {
      built = build(await fresh());
    }
    const signed = await signTransaction(built.tx);
    if (!(signed instanceof VersionedTransaction)) throw new LaunchError('pre-sign', '钱包返回的不是 v0 交易（未发送）');
    // v0 signatures live in an array indexed by the message's account keys, so adding
    // the mint signature cannot disturb the order the wallet just produced.
    signed.sign([mintKp]);
    const required = signed.message.header.numRequiredSignatures;
    const present = signed.signatures.filter((s) => s.some((b) => b !== 0)).length;
    if (present !== required) throw new LaunchError('signed-not-broadcast', `签名数量不对：${present}/${required}（未发送）`);
    const raw = signed.serialize();
    if (raw.length > TX_HARD_LIMIT) {
      // The wallet returned more bytes than the measured maximum: report all three
      // numbers so the next person can see the overhead drift immediately.
      throw new LaunchError(
        'signed-not-broadcast',
        `${label}：签名后 ${raw.length} 字节，超过链上 ${TX_HARD_LIMIT} 字节上限（装配 ${built.size}，钱包追加 ${raw.length - built.size}）。未广播、未扣费。`,
        { assembled: built.size, signed: raw.length, delta: raw.length - built.size },
      );
    }
    if (!(await connection.isBlockhashValid(signed.message.recentBlockhash, { commitment: 'confirmed' })).value) {
      throw new LaunchError('signed-not-broadcast', `${label}的 blockhash 在钱包确认期间过期（未发送、未扣费），请重新点“发起代币”重试`);
    }
    let sig: string;
    try {
      sig = await connection.sendRawTransaction(raw, { maxRetries: 3, preflightCommitment: 'confirmed' });
    } catch (e) {
      // A send error does not tell us whether the cluster saw the bytes, so this
      // stage is the one that has to be reconciled on chain.
      throw new LaunchError(
        'broadcast',
        `${label}的广播请求返回错误，无法确认是否已上链：${(e as Error).message}`,
        { assembled: built.size, signed: raw.length },
      );
    }
    try {
      await confirmByPolling(connection, sig);
    } catch (e) {
      throw new LaunchError('broadcast', `${label}已广播 ${sig}，但未在超时内确认：${(e as Error).message}`, { signature: sig });
    }
    return sig;
  }

  let signature = '';
  let buySignature: string | undefined;

  // The only execution path: one signature, one atomic transaction. Everything
  // above already refused the launch if this cannot be built.
  params.onStep?.('pool');
  // Slippage: the first buy happens inside the same transaction that creates
  // the pool, so the expected output is deterministic. Ask the cluster what it
  // is, then require at least 99.5% of it instead of passing 0.
  let minOut = 0;
  if (devBuyLamports > 0) {
    const sim = await connection.simulateTransaction(single, { sigVerify: false, replaceRecentBlockhash: true });
    if (sim.value.err) {
      const logs = (sim.value.logs ?? []).slice(-10).join('\n');
      throw new LaunchError('pre-sign', `建池预演未通过（未扣钱、未发送）：${JSON.stringify(sim.value.err)}\n${logs}`);
    }
    const out = simulatedBuyOut(sim, mintKp.publicKey, payer);
    if (out === null) throw new LaunchError('pre-sign', '预演没有返回首买到账数量，无法设定最小到账（未发送）');
    minOut = Number((out * 995n) / 1000n);
    if (minOut <= 0) throw new LaunchError('pre-sign', '首买最小到账计算为 0（未发送）');
    const legPaid = await poolLegIxs(minOut);
    const ixs = [...head(), ...legPaid.ixs, legPaid.transferIx, regIx];
    params.onBeforeSign?.(1);
    const sig = await signAndSend(
      ixs,
      '单笔发射（含首买）',
      '请缩短名称、符号或简介，或减小首买金额',
    );
    signature = sig;
    buySignature = sig;
  } else {
    const leg0 = await poolLegIxs(0);
    params.onBeforeSign?.(1);
    const sig = await signAndSend([...head(), ...leg0.ixs, leg0.transferIx, regIx], '单笔发射');
    signature = sig;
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

// --- dry-run measurement ------------------------------------------------------
//
// Temporary tooling used to answer one question with numbers: how many bytes the
// wallet adds to the transaction after we hand it over for signature. It builds
// the same instruction set as launchTokenV2, asks the wallet to sign, measures
// the signed bytes and throws the transaction away. Nothing here can broadcast:
// there is no send call in this module or in the page that uses it.

export type DryRunMetrics = {
  label: string;
  /** Serialised size of the message we assemble ourselves. */
  assembled: number;
  /** Serialised size after the wallet returned the signed transaction. */
  signed: number;
  delta: number;
  ixsAssembled: number;
  ixsSigned: number;
  added: Array<{ programId: string; accounts: number; dataLen: number }>;
  deliveredBlockhash: string;
  returnedBlockhash: string;
  walletReplacedBlockhash: boolean;
  preserved: boolean;
  staticKeys: number;
  altWritable: number;
  altReadonly: number;
  mint: string;
};

export type DryRunParams = {
  label: string;
  name: string;
  symbol: string;
  uri: string;
  devBuySol?: number;
  exitMode?: ExitMode;
  mintLease: { secret: number[] };
  programId: string;
  dbcConfig: string;
  networkId: string;
};

export async function dryRunMeasure(
  connection: Connection,
  payer: PublicKey,
  signTransaction: WalletSigner,
  params: DryRunParams,
): Promise<DryRunMetrics> {
  const programId = new PublicKey(params.programId);
  const mintKp = Keypair.fromSecretKey(Uint8Array.from(params.mintLease.secret));
  // Same guard as the production path: no fixture may skip the suffix rule.
  if (!mintKp.publicKey.toBase58().endsWith('fair')) throw new Error('mint 后缀校验失败');
  if (!params.dbcConfig) throw new Error('未配置 DBC partner config，无法测量');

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

  const [anchorMod, dbcSdk] = await Promise.all([
    import('@coral-xyz/anchor'),
    import('@meteora-ag/dynamic-bonding-curve-sdk'),
  ]);
  type BNLike = { toString(): string };
  const BN = (anchorMod as unknown as { BN: new (n: number | string) => BNLike }).BN;
  const dbc = new dbcSdk.DynamicBondingCurveClient(connection, 'confirmed');
  const pool = dbcPoolAddress(dbcConfig, mintKp.publicKey);
  const devBuyLamports = lamports(params.devBuySol ?? 0);

  const creatorSdk = dbc.creator as unknown as {
    getPoolConfigForNewPool: (cfg: PublicKey) => Promise<{ tokenType: unknown; enableFirstSwapWithMinFee?: number }>;
    buildCreatePoolTx: (...args: unknown[]) => Promise<{ instructions: TransactionInstruction[] }>;
    buildSwapBuyTx: (...args: unknown[]) => Promise<{ instructions?: TransactionInstruction[] } | TransactionInstruction>;
  };
  const poolConfig = await creatorSdk.getPoolConfigForNewPool(dbcConfig);
  const quote = {
    mint: { address: WSOL_MINT, tokenProgram: WSOL_TOKEN_PROGRAM, tlvData: Buffer.alloc(0) },
    tokenProgram: WSOL_TOKEN_PROGRAM,
    tokenBadge: null,
  };
  const create = await creatorSdk.buildCreatePoolTx(
    { name: meta.name, symbol: meta.symbol, uri: meta.uri, payer, poolCreator: payer, config: dbcConfig, baseMint: mintKp.publicKey },
    poolConfig.tokenType,
    quote,
  );
  const strip = (ixs: TransactionInstruction[]) => ixs.filter((ix) => !ix.programId.equals(ComputeBudgetProgram.programId));
  const buyIxs = devBuyLamports > 0n
    ? strip(
        ((
          (await creatorSdk.buildSwapBuyTx(
            {
              buyer: payer,
              receiver: payer,
              buyAmount: new BN(devBuyLamports.toString()),
              // Only the byte count matters here; production derives it from a simulation.
              minimumAmountOut: new BN(1),
              referralTokenAccount: null,
            },
            mintKp.publicKey,
            dbcConfig,
            poolConfig.tokenType,
            quote,
            poolConfig.enableFirstSwapWithMinFee === 1,
          )) as { instructions?: TransactionInstruction[] }
        ).instructions ?? []) as TransactionInstruction[],
      )
    : [];
  const transfer = await dbc.program.methods
    .transferPoolCreator()
    .accountsPartial({ virtualPool: pool, newCreator: tokenConfig, config: dbcConfig, creator: payer })
    .remainingAccounts([
      {
        pubkey: PublicKey.findProgramAddressSync([Buffer.from('meteora'), pool.toBuffer()], DBC_PROGRAM_ID)[0],
        isSigner: false,
        isWritable: false,
      },
    ])
    .instruction();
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
    exitMode: params.exitMode ?? 0,
    exitProgram: PublicKey.default,
    exitDataHash: new Array(32).fill(0),
  });

  const ixs = [
    ...strip(create.instructions),
    ...buyIxs,
    transfer,
    regIx,
  ];
  const blockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
  const alt = await loadAlt(connection, params.networkId);
  const { tx, size: assembled } = measure(ixs, payer, blockhash, [alt]);

  const returned = await signTransaction(tx);
  if (!(returned instanceof VersionedTransaction)) throw new Error('钱包返回的不是 v0 交易');
  const raw = returned.serialize();
  const signedMsg = returned.message;
  const ours = tx.message;

  const staticKeys = signedMsg.staticAccountKeys.length;
  // Program ids can live in the lookup table now, so an instruction index may
  // point past the static keys; resolve it through the table like the runtime.
  const programIdOf = (m: VersionedTransaction['message'], idx: number) => {
    const key = m.getAccountKeys({ addressLookupTableAccounts: [alt] }).get(idx);
    if (!key) throw new Error(`无法解析账户索引 ${idx}`);
    return key.toBase58();
  };
  const added = signedMsg.compiledInstructions.slice(ours.compiledInstructions.length).map((ci) => ({
    programId: programIdOf(signedMsg, ci.programIdIndex),
    accounts: ci.accountKeyIndexes.length,
    dataLen: ci.data.length,
  }));
  const preserved =
    signedMsg.compiledInstructions.length >= ours.compiledInstructions.length &&
    ours.compiledInstructions.every((ci, i) => {
      const got = signedMsg.compiledInstructions[i];
      return (
        !!got &&
        programIdOf(ours, ci.programIdIndex) === programIdOf(signedMsg, got.programIdIndex) &&
        Buffer.from(ci.data).equals(Buffer.from(got.data))
      );
    });

  return {
    label: params.label,
    assembled,
    signed: raw.length,
    delta: raw.length - assembled,
    ixsAssembled: ours.compiledInstructions.length,
    ixsSigned: signedMsg.compiledInstructions.length,
    added,
    deliveredBlockhash: blockhash,
    returnedBlockhash: signedMsg.recentBlockhash,
    walletReplacedBlockhash: signedMsg.recentBlockhash !== blockhash,
    preserved,
    staticKeys,
    altWritable: signedMsg.addressTableLookups.reduce((n, l) => n + l.writableIndexes.length, 0),
    altReadonly: signedMsg.addressTableLookups.reduce((n, l) => n + l.readonlyIndexes.length, 0),
    mint: mintKp.publicKey.toBase58(),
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
