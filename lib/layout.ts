//
//

export const DISC = 8;

export const CONFIG_OFF = {
  admin: 8,
  pendingAdmin: 40,
  motherMint: 72,
  devBeneficiary: 104,
  opsOwner: 136,
  dividendAuthority: 168,
  burnVault: 200,
  dividendVault: 232,
  liqVault: 264,
  opsVault: 296,
  devVault: 328,
  motherCreatedAt: 360,
  devReleased: 368,
  tokenCount: 376,
  dividendOutstanding: 384,
  paused: 392,
  bump: 393,
  ops: 394,
} as const;

export const TOKEN_CONFIG_OFF = {
  mint: 8,
  creator: 40,
  isMother: 72,
  name: 73,
  symbol: 105,
  uri: 115,
  exitMode: 315,
  exitProgram: 316,
  exitDataHash: 348,
  curvePool: 380,
  curveConfig: 412,
  pool: 444,
  position: 476,
  positionNft: 508,
  initAt: 540,
  migrated: 548,
  bump: 549,
} as const;

export const DIVIDEND_ROUND_OFF = {
  id: 8,
  root: 16,
  totalLamports: 48,
  claimedLamports: 56,
  snapshotSlot: 64,
  createdAt: 72,
  closed: 80,
  bump: 81,
} as const;

export const DEAD_POOL_RECEIPT_OFF = {
  mint: 8,
  pool: 40,
  position: 72,
  caller: 104,
  baseBurned: 136,
  existingWsolFee: 144,
  newFeeWsol: 152,
  feeWsolTotal: 160,
  feeCreatorShare: 168,
  feeBurnShare: 176,
  feeLiqShare: 184,
  lpPrincipalWsol: 192,
  burnShare: 200,
  dividendShare: 208,
  liqShare: 216,
  opsShare: 224,
  rentToOps: 232,
  rewardSlotsClaimed: 240,
  at: 241,
  bump: 249,
  size: 250,
} as const;

export const DEAD_POOL_NOTICE_OFF = {
  tokenConfig: 8,
  mint: 40,
  pool: 72,
  position: 104,
  graduatedAt: 136,
  streakStart: 144,
  qualifiedAt: 152,
  ratioBpsAtQualified: 160,
  announcedAt: 162,
  announcedBy: 170,
  bump: 202,
  size: 203,
} as const;

export const DEAD_POOL_STREAK_OFF = {
  tokenConfig: 8,
  pool: 40,
  streakStart: 72,
  lastCheckpoint: 80,
  lastRatioBps: 88,
  qualifiedAt: 90,
  bump: 98,
  size: 99,
} as const;

export const SEED_DEAD_POOL_RECEIPT = 'dead_pool_receipt';
export const SEED_DEAD_POOL_NOTICE = 'dead_pool_notice';
export const SEED_DEAD_POOL_STREAK = 'dead_pool_streak';
export const SEED_VESTING_BINDING = 'vesting_binding';
export const SEED_ALLOWED_DAMM = 'allowed_damm';
export const SEED_ALLOWED_DAMM_VESTING = 'allowed_damm_vesting';

export const SEED_DIVIDEND_ROUND = 'dividend_round';
export const SEED_DIVIDEND_CLAIM = 'dividend_claim';
export const SEED_CONFIG = 'config';
export const SEED_DIVIDEND_VAULT = 'dividend_vault';
export const SEED_OPS_VAULT = 'ops_vault';
export const SEED_LIQ_VAULT = 'liq_vault';

export const MINT_OFF = {
  authorityOption: 4,
  authority: 8,
  supply: 36,
  decimals: 44,
} as const;
