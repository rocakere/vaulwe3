'use client';

import {
  Connection, PublicKey, Transaction, TransactionInstruction, TransactionMessage, VersionedTransaction,
  AddressLookupTableProgram, ComputeBudgetProgram, SystemProgram, type AddressLookupTableAccount,
} from '@solana/web3.js';
import {
  getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction,
  TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import { CpAmm, derivePositionNftAccount } from '@meteora-ag/cp-amm-sdk';
import {
  TOKEN_CONFIG_OFF, DEAD_POOL_NOTICE_OFF,
  SEED_DEAD_POOL_RECEIPT, SEED_DEAD_POOL_NOTICE, SEED_DEAD_POOL_STREAK,
  SEED_VESTING_BINDING,
} from '@/lib/layout';

export const WSOL_MINT = new PublicKey('So11111111111111111111111111111111111111112');
export const DAMM_PROGRAM_ID = new PublicKey('cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG');
export const DBC_PROGRAM_ID = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');
export const RECLAIM_DEAD_POOL_DISC = Uint8Array.from([18, 226, 224, 214, 165, 245, 87, 27]);
export const RECLAIM_MAX_TX_BYTES = 1232;
export const RECLAIM_CU_LIMIT = 1_400_000;
const ALT_EXTEND_BATCH = 20;
const U64_MAX = 0xffff_ffff_ffff_ffffn;

export type WalletSigner = <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>;

const RECLAIM_ACCOUNTS: Array<[string, boolean, boolean]> = [
  ['config', false, false],
  ['caller', true, true],
  ['token_config', true, false],
  ['creator_recipient', true, false],
  ['mint', false, false],
  ['vesting_binding', false, false],
  ['dead_pool_streak', false, false],
  ['allowed_damm', false, false],
  ['allowed_damm_vesting', false, false],
  ['damm_program', false, false],
  ['pool', true, false],
  ['position', true, false],
  ['position_nft_mint', true, false],
  ['position_nft_account', true, false],
  ['pool_authority', false, false],
  ['token_a_vault', true, false],
  ['token_b_vault', true, false],
  ['token_a_mint', true, false],
  ['token_b_mint', false, false],
  ['token_a_account', true, false],
  ['token_b_account', true, false],
  ['burn_vault', true, false],
  ['dividend_vault', true, false],
  ['liq_vault', true, false],
  ['ops_vault', true, false],
  ['dead_pool_notice', false, false],
  ['dead_pool_receipt', true, false],
  ['event_authority', false, false],
  ['token_a_program', false, false],
  ['token_b_program', false, false],
  ['associated_token_program', false, false],
  ['system_program', false, false],
];

const pda = (seeds: Buffer[], programId: PublicKey) => PublicKey.findProgramAddressSync(seeds, programId)[0];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type ReclaimNetwork = {
  id: string;
  programId: string;
  dammConfig: string;
  dbcConfig: string;
};

type ReclaimContext = {
  instructions: TransactionInstruction[];
  expectedAlt: PublicKey[];
  noticeAt: number;
  receiptPda: PublicKey;
};

function excludedProgramIds(programId: PublicKey): string[] {
  return [
    programId, DAMM_PROGRAM_ID, DBC_PROGRAM_ID, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID, SystemProgram.programId, ComputeBudgetProgram.programId,
  ].map((k) => k.toBase58());
}

/** Mirrors keeper/dead-pool.mjs: signers + executable programs stay static; dedupe in first-use order. */
export function buildAltAddresses(keyLists: PublicKey[][], signers: PublicKey[], programIds: string[]): PublicKey[] {
  const excluded = new Set([...signers.map((k) => k.toBase58()), ...programIds]);
  const seen = new Set<string>();
  const out: PublicKey[] = [];
  for (const keys of keyLists) {
    for (const k of keys) {
      const s = k.toBase58();
      if (excluded.has(s) || seen.has(s)) continue;
      seen.add(s);
      out.push(k);
    }
  }
  return out;
}

export function validateLookupTableState(altAccount: AddressLookupTableAccount | null | undefined, expected: PublicKey[]) {
  if (!altAccount || !altAccount.state || !Array.isArray(altAccount.state.addresses)) {
    return { ok: false as const, reason: 'ALT_NOT_FOUND', detail: 'ALT 未创建、已关闭或 RPC 未返回账户' };
  }
  const st = altAccount.state;
  const deact = typeof st.deactivationSlot === 'bigint' ? st.deactivationSlot : BigInt(st.deactivationSlot ?? U64_MAX);
  if (deact !== U64_MAX) return { ok: false as const, reason: 'ALT_DEACTIVATED', detail: `ALT 已停用（deactivationSlot=${deact.toString()}）` };
  const actual = st.addresses.map((a) => a.toBase58());
  const want = expected.map((a) => a.toBase58());
  if (actual.length !== want.length) return { ok: false as const, reason: 'ALT_CONTENT_MISMATCH', detail: `ALT 地址数量 ${actual.length} ≠ 期望 ${want.length}` };
  if (new Set(actual).size !== actual.length) return { ok: false as const, reason: 'ALT_DUPLICATE', detail: 'ALT 内含重复地址' };
  for (let i = 0; i < want.length; i++) {
    if (actual[i] !== want[i]) return { ok: false as const, reason: 'ALT_CONTENT_MISMATCH', detail: `ALT 第 ${i} 项顺序不符` };
  }
  return { ok: true as const, reason: 'OK', detail: `ALT 已激活，${actual.length} 地址`, count: actual.length };
}

async function confirmSignature(
  connection: Connection, sig: string, raw?: Uint8Array, lastValidBlockHeight = 0, timeoutMs = 60_000,
) {
  const deadline = Date.now() + timeoutMs;
  let lastResend = Date.now();
  while (Date.now() < deadline) {
    const st = (await connection.getSignatureStatuses([sig], { searchTransactionHistory: true })).value[0];
    if (st?.err) throw new Error(`交易链上失败：${JSON.stringify(st.err)} (${sig})`);
    if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) return sig;
    if (raw && Date.now() - lastResend >= 1500) {
      const height = await connection.getBlockHeight('confirmed').catch(() => 0);
      if (lastValidBlockHeight && height > lastValidBlockHeight) {
        throw new Error(`交易已过期（blockHeight=${height} > lastValidBlockHeight=${lastValidBlockHeight}），请重试：${sig}`);
      }
      // 不信任单次 RPC 转发：未确认前定时重发同一笔已签名交易（不换 blockhash、不换签名）。
      await connection.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
      lastResend = Date.now();
    }
    await sleep(400);
  }
  throw new Error(`交易确认超时：${sig}`);
}

async function sendWalletLegacyTx(
  connection: Connection, wallet: PublicKey, signTransaction: WalletSigner, instructions: TransactionInstruction[],
) {
  const tx = new Transaction().add(...instructions);
  tx.feePayer = wallet;
  const latest = await connection.getLatestBlockhash('confirmed');
  tx.recentBlockhash = latest.blockhash;
  const signed = await signTransaction(tx);
  if (signed instanceof VersionedTransaction) throw new Error('钱包返回了非 legacy 的 ALT 建表交易（未发送）');
  const sig = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 3 });
  await confirmSignature(connection, sig);
  return sig;
}

async function waitAltReady(connection: Connection, altAddr: PublicKey, expected: PublicKey[], timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  let last = 'ALT_NOT_FOUND';
  while (Date.now() < deadline) {
    const res = await connection.getAddressLookupTable(altAddr).catch(() => ({ value: null }));
    const alt = res.value;
    const v = validateLookupTableState(alt, expected);
    if (v.ok) {
      const lastExt = Number(alt!.state.lastExtendedSlot ?? 0);
      const slotNow = await connection.getSlot('confirmed').catch(() => 0);
      if (slotNow >= lastExt + 2) return alt!;
      last = `ALT_NOT_YET_USABLE slot=${slotNow} lastExtendedSlot=${lastExt}`;
    } else {
      last = `${v.reason}: ${v.detail}`;
    }
    await sleep(500);
  }
  throw new Error(`ALT 校验失败，已阻止发送（不会退回 legacy、不会拆成两笔）：${last}`);
}

async function fetchReclaimContext(
  connection: Connection, caller: PublicKey, net: ReclaimNetwork, mint: PublicKey, priorityFeeMicroLamports: number,
): Promise<ReclaimContext> {
  const programId = new PublicKey(net.programId);
  const dammConfig = new PublicKey(net.dammConfig);
  const dbcConfig = new PublicKey(net.dbcConfig);
  const tokenConfig = pda([Buffer.from('token_config'), mint.toBuffer()], programId);
  const tcInfo = await connection.getAccountInfo(tokenConfig, 'confirmed');
  if (!tcInfo || tcInfo.data.length < TOKEN_CONFIG_OFF.migrated + 1) throw new Error('TokenConfig 不存在或长度不符');
  const tcData = Buffer.from(tcInfo.data);
  const creator = new PublicKey(tcData.subarray(TOKEN_CONFIG_OFF.creator, TOKEN_CONFIG_OFF.creator + 32));
  const isMother = tcData[TOKEN_CONFIG_OFF.isMother] !== 0;
  const pool = new PublicKey(tcData.subarray(TOKEN_CONFIG_OFF.pool, TOKEN_CONFIG_OFF.pool + 32));
  const position = new PublicKey(tcData.subarray(TOKEN_CONFIG_OFF.position, TOKEN_CONFIG_OFF.position + 32));
  const positionNft = new PublicKey(tcData.subarray(TOKEN_CONFIG_OFF.positionNft, TOKEN_CONFIG_OFF.positionNft + 32));
  const migrated = tcData[TOKEN_CONFIG_OFF.migrated] !== 0;
  if (isMother) throw new Error('母币不适用死池回收');
  if (!migrated) throw new Error('该子币尚未迁移到 DAMM');

  const config = pda([Buffer.from('config')], programId);
  const burnVault = pda([Buffer.from('burn_vault')], programId);
  const dividendVault = pda([Buffer.from('dividend_vault')], programId);
  const liqVault = pda([Buffer.from('liq_vault')], programId);
  const opsVault = pda([Buffer.from('ops_vault')], programId);
  const allowedDamm = pda([Buffer.from('allowed_damm'), DAMM_PROGRAM_ID.toBuffer(), dammConfig.toBuffer()], programId);
  const allowedDammVesting = pda([Buffer.from('allowed_damm_vesting'), DBC_PROGRAM_ID.toBuffer(), dbcConfig.toBuffer()], programId);
  const vestingBinding = pda([Buffer.from(SEED_VESTING_BINDING), tokenConfig.toBuffer()], programId);
  const deadPoolStreak = pda([Buffer.from(SEED_DEAD_POOL_STREAK), tokenConfig.toBuffer()], programId);
  const deadPoolNotice = pda([Buffer.from(SEED_DEAD_POOL_NOTICE), tokenConfig.toBuffer()], programId);
  const deadPoolReceipt = pda([Buffer.from(SEED_DEAD_POOL_RECEIPT), tokenConfig.toBuffer()], programId);
  const [adInfo, avInfo, noticeInfo, receiptInfo] = await Promise.all([
    connection.getAccountInfo(allowedDamm, 'confirmed'),
    connection.getAccountInfo(allowedDammVesting, 'confirmed'),
    connection.getAccountInfo(deadPoolNotice, 'confirmed'),
    connection.getAccountInfo(deadPoolReceipt, 'confirmed'),
  ]);
  if (!adInfo) throw new Error('allowed_damm 白名单不存在');
  if (!avInfo) throw new Error('allowed_damm_vesting 白名单不存在（当前网络尚未开启 85% 归池回收）');
  if (receiptInfo) throw new Error('DeadPoolReceipt 已存在：协议 LP 已回收，无需重复发送');
  if (!noticeInfo || noticeInfo.data.length < DEAD_POOL_NOTICE_OFF.size) throw new Error('DeadPoolNotice 尚未公告，退出窗口尚未开始');
  const noticeAt = Number(Buffer.from(noticeInfo.data).readBigInt64LE(DEAD_POOL_NOTICE_OFF.announcedAt));

  const amm = new CpAmm(connection);
  const st = await amm.fetchPoolState(pool);
  if (!st.tokenAMint.equals(mint) || !st.tokenBMint.equals(WSOL_MINT)) throw new Error('DAMM 池代币顺序/铸币不符（应 tokenA=mint，tokenB=WSOL）');
  const positionNftAccount = derivePositionNftAccount(positionNft);
  const poolAuthority = PublicKey.findProgramAddressSync([Buffer.from('pool_authority')], DAMM_PROGRAM_ID)[0];
  const eventAuthority = PublicKey.findProgramAddressSync([Buffer.from('__event_authority')], DAMM_PROGRAM_ID)[0];
  const tokenAAccount = getAssociatedTokenAddressSync(mint, tokenConfig, true, TOKEN_2022_PROGRAM_ID);
  const tokenBAccount = getAssociatedTokenAddressSync(WSOL_MINT, tokenConfig, true, TOKEN_PROGRAM_ID);

  const remaining: Array<{ pubkey: PublicKey; isWritable: boolean; isSigner: boolean }> = [];
  const setupAtaIxs: TransactionInstruction[] = [];
  const rewardInfos = Array.isArray(st.rewardInfos) ? st.rewardInfos : [];
  for (let i = 0; i < rewardInfos.length; i++) {
    const ri = rewardInfos[i] as Record<string, unknown>;
    const initialized = Number(ri?.initialized ?? 0);
    if (!initialized) continue;
    const rewardMint = (ri.rewardMint ?? ri.mint ?? ri.reward_mint) as PublicKey | undefined;
    const rewardVault = (ri.rewardVault ?? ri.vault ?? ri.reward_vault) as PublicKey | undefined;
    if (!rewardMint || !rewardVault) throw new Error(`reward slot ${i} 缺少 mint/vault`);
    const mintInfo = await connection.getAccountInfo(rewardMint, 'confirmed');
    if (!mintInfo) throw new Error(`reward mint ${rewardMint.toBase58()} 不存在`);
    let prog: PublicKey;
    if (mintInfo.owner.equals(TOKEN_PROGRAM_ID)) prog = TOKEN_PROGRAM_ID;
    else if (mintInfo.owner.equals(TOKEN_2022_PROGRAM_ID)) {
      if (mintInfo.data.length !== 82) throw new Error('RewardTokenProgramUnsupported：Token-2022 reward mint 带扩展，合约会拒绝');
      prog = TOKEN_2022_PROGRAM_ID;
    } else throw new Error('RewardTokenProgramUnsupported：不支持的 reward token program');
    if (rewardMint.equals(mint) || rewardMint.equals(WSOL_MINT) || rewardMint.equals(positionNft)) throw new Error('RewardMintConflict');
    const tcRewardAta = getAssociatedTokenAddressSync(rewardMint, tokenConfig, true, prog);
    const opsRewardAta = getAssociatedTokenAddressSync(rewardMint, opsVault, true, prog);
    const [tcAtaInfo, opsAtaInfo] = await connection.getMultipleAccountsInfo([tcRewardAta, opsRewardAta], 'confirmed');
    if (!tcAtaInfo) setupAtaIxs.push(createAssociatedTokenAccountIdempotentInstruction(caller, tcRewardAta, tokenConfig, rewardMint, prog));
    if (!opsAtaInfo) setupAtaIxs.push(createAssociatedTokenAccountIdempotentInstruction(caller, opsRewardAta, opsVault, rewardMint, prog));
    remaining.push(
      { pubkey: rewardVault, isWritable: true, isSigner: false },
      { pubkey: rewardMint, isWritable: false, isSigner: false },
      { pubkey: tcRewardAta, isWritable: true, isSigner: false },
      { pubkey: opsRewardAta, isWritable: true, isSigner: false },
      { pubkey: prog, isWritable: false, isSigner: false },
    );
  }

  const accountMap: Record<string, PublicKey> = {
    config, caller, token_config: tokenConfig, creator_recipient: creator, mint,
    vesting_binding: vestingBinding, dead_pool_streak: deadPoolStreak,
    allowed_damm: allowedDamm, allowed_damm_vesting: allowedDammVesting,
    damm_program: DAMM_PROGRAM_ID, pool, position,
    position_nft_mint: positionNft, position_nft_account: positionNftAccount,
    pool_authority: poolAuthority, token_a_vault: st.tokenAVault, token_b_vault: st.tokenBVault,
    token_a_mint: mint, token_b_mint: WSOL_MINT,
    token_a_account: tokenAAccount, token_b_account: tokenBAccount,
    burn_vault: burnVault, dividend_vault: dividendVault, liq_vault: liqVault, ops_vault: opsVault,
    dead_pool_notice: deadPoolNotice, dead_pool_receipt: deadPoolReceipt,
    event_authority: eventAuthority, token_a_program: TOKEN_2022_PROGRAM_ID, token_b_program: TOKEN_PROGRAM_ID,
    associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID, system_program: SystemProgram.programId,
  };
  const keys = RECLAIM_ACCOUNTS.map(([name, isWritable, isSigner]) => {
    const pubkey = accountMap[name];
    if (!pubkey) throw new Error(`missing reclaim account ${name}`);
    return { pubkey, isWritable, isSigner };
  });
  for (const r of remaining) keys.push({ pubkey: r.pubkey, isWritable: r.isWritable, isSigner: r.isSigner });
  const reclaimIx = new TransactionInstruction({ programId, keys, data: Buffer.from(RECLAIM_DEAD_POOL_DISC) });

  const budgetIxs: TransactionInstruction[] = [ComputeBudgetProgram.setComputeUnitLimit({ units: RECLAIM_CU_LIMIT })];
  if (priorityFeeMicroLamports > 0) budgetIxs.push(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }));
  const instructions = [...setupAtaIxs, ...budgetIxs, reclaimIx];
  const expectedAlt = buildAltAddresses(
    instructions.map((ix) => ix.keys.map((k) => k.pubkey)),
    [caller],
    excludedProgramIds(programId),
  );
  return { instructions, expectedAlt, noticeAt, receiptPda: deadPoolReceipt };
}

export type ReclaimResult = {
  signature: string;
  alt: string;
  altCount: number;
  txBytes: number;
  simulationCu: number | null;
  noticeAt: number;
};

/**
 * 官网唯一回收路径：每次回收现场创建临时 ALT，等激活并回读完整内容，
 * 签名前预演，签名后最终序列化 ≤1232 才广播；任何 ALT 问题直接报错，不退回 legacy、不拆两笔。
 */
export async function reclaimDeadPoolV0(params: {
  connection: Connection;
  publicKey: PublicKey;
  signTransaction: WalletSigner;
  network: ReclaimNetwork;
  mint: string;
  priorityFeeMicroLamports?: number;
  onStatus?: (msg: string) => void;
}): Promise<ReclaimResult> {
  const { connection, publicKey, signTransaction, network, mint, onStatus } = params;
  const mintPk = new PublicKey(mint);
  const priorityFee = params.priorityFeeMicroLamports ?? 0;
  const status = (m: string) => onStatus?.(m);

  status('读取链上状态并组装 reclaim_dead_pool…');
  const ctx = await fetchReclaimContext(connection, publicKey, network, mintPk, priorityFee);
  const expected = ctx.expectedAlt;
  const programId = new PublicKey(network.programId);

  status(`创建本次回收专用 ALT（${expected.length} 地址）…`);
  const slot = (await connection.getSlot('confirmed')) - 1;
  if (slot < 0) throw new Error('ALT_CREATE_FAILED: slot 不可用');
  const [createIx, altAddr] = AddressLookupTableProgram.createLookupTable({
    authority: publicKey, payer: publicKey, recentSlot: slot,
  });
  await sendWalletLegacyTx(connection, publicKey, signTransaction, [createIx]);
  // 等建表激活后再 extend。
  const createdSlot = await connection.getSlot('confirmed');
  for (let i = 0; i < 80; i++) {
    const nowSlot = await connection.getSlot('confirmed').catch(() => createdSlot);
    const loaded = await connection.getAddressLookupTable(altAddr).catch(() => ({ value: null }));
    if (nowSlot > createdSlot && loaded.value) break;
    await sleep(400);
  }
  const batches: PublicKey[][] = [];
  for (let i = 0; i < expected.length; i += ALT_EXTEND_BATCH) batches.push(expected.slice(i, i + ALT_EXTEND_BATCH));
  let cumulative: PublicKey[] = [];
  for (const batch of batches) {
    cumulative = [...cumulative, ...batch];
    const extIx = AddressLookupTableProgram.extendLookupTable({
      lookupTable: altAddr, authority: publicKey, payer: publicKey, addresses: batch,
    });
    await sendWalletLegacyTx(connection, publicKey, signTransaction, [extIx]);
  }
  status('回读 ALT（数量/顺序/去重/未停用/内容校验）…');
  const altAccount = await waitAltReady(connection, altAddr, expected);
  const altCheck = validateLookupTableState(altAccount, expected);
  if (!altCheck.ok) throw new Error(`ALT 校验失败，已阻止发送：${altCheck.reason} ${altCheck.detail}`);
  status(`编译 v0＋ALT 并预演（ALT ${altCheck.count} 地址）…`);

  const latest = await connection.getLatestBlockhash('confirmed');
  const message = new TransactionMessage({
    payerKey: publicKey,
    recentBlockhash: latest.blockhash,
    instructions: ctx.instructions,
  }).compileToV0Message([altAccount]);
  const vtx = new VersionedTransaction(message);
  // 签名前再回读一次，防建表后状态变化。
  const again = await connection.getAddressLookupTable(altAddr).catch(() => ({ value: null }));
  const againCheck = validateLookupTableState(again.value, expected);
  if (!againCheck.ok) throw new Error(`ALT 校验失败（发送前回读），已阻止签名：${againCheck.reason} ${againCheck.detail}`);
  const sim = await connection.simulateTransaction(vtx, { sigVerify: false, replaceRecentBlockhash: true });
  if (sim.value.err) {
    const logs = Array.isArray(sim.value.logs) ? sim.value.logs.slice(-8).join(' | ') : '';
    throw new Error(`回收预演失败：${JSON.stringify(sim.value.err)} ${logs}`);
  }
  // 预演与签名之间再取一次最新 blockhash，避免预演耗时导致签名交易过期。
  const fresh = await connection.getLatestBlockhash('confirmed');
  vtx.message.recentBlockhash = fresh.blockhash;
  status('等待钱包签名（Phantom / Solflare）…');
  const signed = await signTransaction(vtx);
  if (!(signed instanceof VersionedTransaction)) throw new Error('钱包返回的不是 v0 交易（未发送）');
  const raw = signed.serialize();
  // 签名后硬门禁：最终仍须 ≤1232，否则不广播。
  if (raw.length > RECLAIM_MAX_TX_BYTES) {
    throw new Error(`最终交易 ${raw.length} 字节 > 1232，已阻止广播（不会退回 legacy，也不会拆成两笔）`);
  }
  status('广播回收交易并等待确认…');
  const sig = await connection.sendRawTransaction(raw, { skipPreflight: false, maxRetries: 5, preflightCommitment: 'confirmed' });
  await confirmSignature(connection, sig, raw, fresh.lastValidBlockHeight);
  status('协议 LP 已回收，等待 DeadPoolReceipt 回执…');
  // 确认回执账户可读（不把 UI 成功建立在签名确认一件事上）。
  for (let i = 0; i < 20; i++) {
    const info = await connection.getAccountInfo(ctx.receiptPda, 'confirmed').catch(() => null);
    if (info) break;
    await sleep(500);
  }
  return {
    signature: sig,
    alt: altAddr.toBase58(),
    altCount: altCheck.count,
    txBytes: raw.length,
    simulationCu: sim.value.unitsConsumed ?? null,
    noticeAt: ctx.noticeAt,
  };
}
