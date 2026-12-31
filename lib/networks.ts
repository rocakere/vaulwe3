export type NetworkId = 'localnet' | 'devnet' | 'mainnet';

export type NetworkInfo = {
  id: NetworkId;
  label: string;
  rpc: string;
  programId: string;
  motherMint: string;
  statsPda: string;
  dbcConfig: string;
  motherDbcConfig: string;
  dammConfig: string;
};

export const NETWORKS: Record<NetworkId, NetworkInfo> = {
  localnet: {
    id: 'localnet',
    label: 'Localhost',
    rpc: process.env.SOLANA_RPC_LOCALNET || '',
    programId:
      process.env.NEXT_PUBLIC_PROGRAM_ID_LOCALNET ||
      process.env.NEXT_PUBLIC_PROGRAM_ID ||
      '3uvGiB1BshLcuLBtGk6bJceYGoYruPo3mxLs39tc4vGT',
    motherMint: process.env.NEXT_PUBLIC_FAIR_MINT_LOCALNET || '',
    statsPda: process.env.NEXT_PUBLIC_STATS_LOCALNET || '5uaGmaVsmVFLytgpK9FeNfGMPTLM1Z4igVV6Wp3eDuG5',
    dbcConfig: process.env.NEXT_PUBLIC_DBC_CONFIG_LOCALNET || '79CzKzFedEn5bK5t2BNHm6xNrZo21bg5PpwswrspEk21',
    motherDbcConfig: process.env.NEXT_PUBLIC_DBC_MOTHER_CONFIG_LOCALNET || 'AEPmsk2LY9JBT9rFvUGvyJrs226ASfcpyCcytnbBrAHB',
    dammConfig: process.env.NEXT_PUBLIC_DAMM_CONFIG_LOCALNET || '',
  },
  devnet: {
    id: 'devnet',
    label: 'Devnet',
    rpc: process.env.SOLANA_RPC_DEVNET || 'https://api.devnet.solana.com',
    // Frozen Devnet release addresses. Keep these pinned to the frozen program
    // state so stale deployment environment variables cannot override them.
    programId: 'fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f',
    motherMint: 'FGScuEzHGnC4mHMKHW34Cu8EAwH3iCM85mnkso9xV3vs',
    statsPda: '',
    dbcConfig: 'AsBZphdQNafycvmxjrhuLi3W8MV2xvV6Z7FTdqQhDGNc',
    motherDbcConfig: '2tAvt58CzTidjRL7YuhxNckgs9ybGT4tEaMACQxJMydA',
    dammConfig: 'A8gMrEPJkacWkcb3DGwtJwTe16HktSEfvwtuDh2MCtck',
  },
  mainnet: {
    id: 'mainnet',
    label: 'Mainnet',
    rpc: process.env.SOLANA_RPC_MAINNET || 'https://api.mainnet-beta.solana.com',
    // Frozen mainnet release addresses. Keep these pinned so stale environment
    // variables cannot point the public site at retired pools.
    programId: 'fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f',
    motherMint: '',
    statsPda: '',
    dbcConfig: '6v18WTF5tm1FVYTFcJNthm9FJ8k7fSUJvvoJLdzy7CTn',
    motherDbcConfig: 'GzoBaziUnDZrBtVcDU2XFqTYSKDuEWaZUxr8ntGTaEke',
    dammConfig: 'A8gMrEPJkacWkcb3DGwtJwTe16HktSEfvwtuDh2MCtck',
  },
};

// The public site now runs on mainnet. The final launch tables are empty until
// the RC upgrade and reset complete, so no legacy pools are displayed.
export const NETWORK_ORDER: NetworkId[] = ['mainnet'];

export const DEFAULT_NETWORK: NetworkId = 'mainnet';

export const isNetworkId = (v: string): v is NetworkId => NETWORK_ORDER.includes(v as NetworkId);

export const getNetwork = (id: NetworkId): NetworkInfo => NETWORKS[id];

export function serverRpcFor(id: NetworkId): string {
  // Devnet is closed on the public site. Returning no endpoint here is a second
  // layer of defence behind the API route guards that reject ?net=devnet.
  if (id === 'devnet') return '';
  const net = id.toUpperCase();
  if (net === 'MAINNET') {
    const key = process.env.HELIUS_MAINNET_KEY || process.env.HELIUS_API_KEY || '';
    if (key) return `https://mainnet.helius-rpc.com/?api-key=${key}`;
  }
  const configured = process.env[`SOLANA_RPC_${net}`] || (id === 'localnet' ? process.env.SOLANA_RPC || '' : '');
  if (configured) return configured;
  if (id === 'mainnet') return 'https://api.mainnet-beta.solana.com';
  return '';
}

export function rpcEndpointFor(net: NetworkInfo): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/api/rpc?net=${net.id}`;
  }
  const url = serverRpcFor(net.id) || net.rpc;
  return url || 'http://127.0.0.1:8899';
}
