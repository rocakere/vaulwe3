// Display-only denylist for the public site. Chain state is never touched: these pools
// still exist on-chain and remain tradable via any external venue; we simply do not list
// them in the explorer or on the home page.
//
// MHJKY (mint 8wnYzV76…GQfair / pool AA1wn6Fi…NtM35) was created on 2026-12-27 with the
// DBC pool-creation leg only. The registration leg (transferPoolCreator + createChildToken)
// never executed, so it has no token_config, no 0.01 SOL issuance fee was taken, and its
// 85% fee split would route to the original creator wallet instead of the protocol.
export const HIDDEN_POOLS: readonly string[] = [
  'AA1wn6FiDA1QxVP4rzMACupXGLPU4fTxJDvfxerNtM35',
  '8wnYzV76zfVxUsCgbGQmFqYejSuCd4yhtUeodqGQfair',
  // FBG (mint A5avPNbm…Pgtfair / pool sJgcV4zc…NnNHA1) was created with the pool leg
  // only: no token_config, no 0.01 SOL issuance fee, so the 85% would route to the
  // original creator wallet instead of the protocol. Display-only, exactly as above.
  'sJgcV4zcNAZshXacA2aC5ESjzyuLhjY3LuKQrNnNHA1',
  'A5avPNbmynqM1yk5k5bpwPqnwm9BoPCs7R55NPgtfair',
];

const HIDDEN = new Set(HIDDEN_POOLS);

export function isHiddenPool(p: { pool?: string | null; mint?: string | null }): boolean {
  if (p.pool && HIDDEN.has(p.pool)) return true;
  if (p.mint && HIDDEN.has(p.mint)) return true;
  return false;
}