import { Connection, PublicKey } from '@solana/web3.js';
import { CONFIG_OFF, TOKEN_CONFIG_OFF } from '@/lib/layout';
import { isRetiredMint } from '@/lib/retired-pools';

export const DEFAULT_PUBKEY = '11111111111111111111111111111111';
export const TOKEN_CONFIG_SIZE = 550;
export const LAUNCH_RECEIPT_SIZE = 162;
export const LAUNCH_RECEIPT_OFF = {
  mint: 8,
  motherMint: 40,
  isMother: 136,
} as const;

export type MotherState = {
  plannedMotherMint: string;
  motherMint: string;
  motherLaunched: boolean;
  motherPoolCreated: boolean;
  motherCurveBound: boolean;
  tokenConfigMigrated: boolean;
};

export function isTokenConfigRetired(data: Buffer): boolean {
  if (data.length <= TOKEN_CONFIG_OFF.exitProgram + 31) return false;
  const mode = data[TOKEN_CONFIG_OFF.exitMode];
  const exitProgram = data.subarray(TOKEN_CONFIG_OFF.exitProgram, TOKEN_CONFIG_OFF.exitProgram + 32);
  return mode === 2 && exitProgram.every((b) => b === 0);
}

export function isPlaceholderTokenConfig(data: Buffer): boolean {
  if (data.length < 40) return true;
  return data.subarray(TOKEN_CONFIG_OFF.mint, TOKEN_CONFIG_OFF.mint + 32).every((b) => b === 0);
}

export function readPlannedMotherMint(configData: Buffer): string {
  if (configData.length < CONFIG_OFF.motherMint + 32) return '';
  const pk = new PublicKey(
    configData.subarray(CONFIG_OFF.motherMint, CONFIG_OFF.motherMint + 32),
  ).toBase58();
  return pk === DEFAULT_PUBKEY ? '' : pk;
}

export async function resolveMotherState(
  conn: Connection,
  programId: PublicKey,
  plannedMotherMint: string,
  motherPoolCreated = false,
): Promise<MotherState> {
  const empty: MotherState = {
    plannedMotherMint,
    motherMint: '',
    motherLaunched: false,
    motherPoolCreated,
    motherCurveBound: false,
    tokenConfigMigrated: false,
  };
  if (!plannedMotherMint || plannedMotherMint === DEFAULT_PUBKEY) return empty;

  let planned: PublicKey;
  try {
    planned = new PublicKey(plannedMotherMint);
  } catch {
    return empty;
  }
  const [tcPda] = PublicKey.findProgramAddressSync(
    [Buffer.from('token_config'), planned.toBuffer()],
    programId,
  );
  const [receiptPda] = PublicKey.findProgramAddressSync(
    [Buffer.from('launch_receipt'), planned.toBuffer()],
    programId,
  );

  try {
    const [tcInfo, receiptInfo] = await conn.getMultipleAccountsInfo([tcPda, receiptPda], 'confirmed');
    if (!tcInfo || !tcInfo.owner.equals(programId) || tcInfo.data.length < TOKEN_CONFIG_OFF.exitProgram + 32) {
      return empty;
    }
    const tc = Buffer.from(tcInfo.data);
    const tcMint = new PublicKey(tc.subarray(TOKEN_CONFIG_OFF.mint, TOKEN_CONFIG_OFF.mint + 32));
    const tcIsMother = tc[TOKEN_CONFIG_OFF.isMother] === 1;
    const retired = isTokenConfigRetired(tc);
    if (!tcMint.equals(planned) || !tcIsMother || retired) {
      return { ...empty, tokenConfigMigrated: tc[TOKEN_CONFIG_OFF.migrated] === 1 };
    }

    if (
      !receiptInfo ||
      !receiptInfo.owner.equals(programId) ||
      receiptInfo.data.length < LAUNCH_RECEIPT_OFF.isMother + 1
    ) {
      return { ...empty, tokenConfigMigrated: tc[TOKEN_CONFIG_OFF.migrated] === 1 };
    }
    const receipt = Buffer.from(receiptInfo.data);
    const receiptMint = new PublicKey(
      receipt.subarray(LAUNCH_RECEIPT_OFF.mint, LAUNCH_RECEIPT_OFF.mint + 32),
    );
    if (!receiptMint.equals(planned) || receipt[LAUNCH_RECEIPT_OFF.isMother] !== 1) {
      return { ...empty, tokenConfigMigrated: tc[TOKEN_CONFIG_OFF.migrated] === 1 };
    }

    const migrated = tc[TOKEN_CONFIG_OFF.migrated] === 1;
    return {
      plannedMotherMint,
      motherMint: plannedMotherMint,
      motherLaunched: true,
      motherPoolCreated,
      motherCurveBound: migrated,
      tokenConfigMigrated: migrated,
    };
  } catch {
    // RPC 读取失败必须按未上线处理，绝不回退到环境变量或静态地址显示「已上线」。
    return empty;
  }
}

/**
 * 预登记后 token_count 里还可能混有旧币与预登记前的历史计数，reset 也不清零，
 * 不能再拿 token_count - 1 估算已发币数。这里直接数有效的 TokenConfig 账户：
 * 跳过预登记占位（mint 为 default）与已退役（External + default exit_program）。
 */
export async function countLaunchedTokens(
  conn: Connection,
  programId: PublicKey,
): Promise<number | null> {
  try {
    const accounts = await conn.getProgramAccounts(programId, {
      filters: [{ dataSize: TOKEN_CONFIG_SIZE }],
    });
    let count = 0;
    for (const { account } of accounts) {
      const d = Buffer.from(account.data);
      if (d.length < TOKEN_CONFIG_OFF.exitProgram + 32) continue;
      if (isPlaceholderTokenConfig(d)) continue;
      if (isTokenConfigRetired(d)) continue;
      const mint = new PublicKey(
        d.subarray(TOKEN_CONFIG_OFF.mint, TOKEN_CONFIG_OFF.mint + 32),
      ).toBase58();
      // 旧主网 FAIR 的 TokenConfig 仍留在链上，不能算进当前已发币数。
      if (isRetiredMint(mint)) continue;
      count += 1;
    }
    return count;
  } catch {
    return null;
  }
}