export const RETIRED_MINTS = new Set<string>([
  '6rJ2yXLVbuyhNQrJBdCYgQEXw7tcyojqiqYYfKMnPGAs',
  // Legacy mainnet FAIR launches: hidden from the public mainnet site.
  '65Gfc7sUzok8d9CLaYBB7s1zEULbWrVQqRUzzxRRfair',
  'HUXrSSJLf7m9Jeb2vbSaUsB3hH49TsJQpJ7YfSKhfair',
  'H5jApyXaKZBShboBvVB87TcNTDGYm3FyyKG4cHaYfair',
  '9LuQFa1EUm1wmRkqGNB7yRMyaHApyEQSvc5ERF1gfair',
  'EuX18xYc2SgstCPWy2C2k4prHPJYnt1LxtEoBQeDfair',
  '6fn3BVSQDroCGcZGCFKnzaiGUfWXcsNFQX8X853Jfair',
  '6cGQRb9ovrsK5btkxdm5LTCMmXGJAVXDyvn2nS2yfair',
  'A5avPNbmynqM1yk5k5bpwPqnwm9BoPCs7R55NPgtfair',
  '8wnYzV76zfVxUsCgbGQmFqYejSuCd4yhtUeodqGQfair',
]);

export const RETIRED_POOLS = new Set<string>([
  '4a6PFxN7e1xd9rSraKdPy7UxYHuXgLU7addcxCwLfcSK',
  // Legacy mainnet DBC pools.
  'HvpLHmeGTAx5LCG1C1HSMozz5PYzaQ7WfoTQ5jSwY8dw',
  '5KePHVSJ2JVqnbhcyMScechqLwsvpjicSaRaHo4okMAn',
  '9ZKNcFBKrRv5Lcy21uHbymAKz5w6jWbPRGJuWhP4buN7',
  'BTTtH8TNuQnAGRjgeCXQofD2iK14WmVP8CpnEs7RZpNT',
  'FJr7yaYvdKwbj9ku5a8hFeTfjfcyFfqHeY6RDHjySLbm',
  '6UatwAsMGwvr3i4p1qQQaEWKVBK5eV9t5YPsrdVtNRSJ',
  '2K61U4Ljjv4GygtdX8wZvmS6gU85hPj8X71FJKkh9XQV',
  'sJgcV4zcNAZshXacA2aC5ESjzyuLhjY3LuKQrNnNHA1',
  'AA1wn6FiDA1QxVP4rzMACupXGLPU4fTxJDvfxerNtM35',
]);

export function isRetiredMint(mint: string): boolean {
  return RETIRED_MINTS.has(mint);
}

export function isRetiredPool(pool: string, mint?: string): boolean {
  return RETIRED_POOLS.has(pool) || (!!mint && RETIRED_MINTS.has(mint));
}