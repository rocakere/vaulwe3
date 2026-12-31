import { NextResponse } from 'next/server';
import { Connection, PublicKey } from '@solana/web3.js';
import { DEFAULT_NETWORK, NETWORKS, isNetworkId, serverRpcFor } from '@/lib/networks';
import { countLaunchedTokens } from '@/lib/mother-state';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const raw = url.searchParams.get('net') ?? '';
  if (raw && !isNetworkId(raw)) {
    return NextResponse.json({ error: 'network_disabled', net: raw }, { status: 400 });
  }
  const net = isNetworkId(raw) ? raw : DEFAULT_NETWORK;
  const cfg = NETWORKS[net];
  const empty = { launched: null, raisedSol: null, net };

  const rpc = serverRpcFor(net) || cfg.rpc;
  if (!rpc) throw new Error(`missing env SOLANA_RPC_${net.toUpperCase()} or HELIUS key`);
  try {
    const conn = new Connection(rpc, 'confirmed');

    if (cfg.statsPda) {
      const info = await conn.getAccountInfo(new PublicKey(cfg.statsPda));
      if (!info) return NextResponse.json(empty);
      const data = Buffer.from(info.data);
      return NextResponse.json({
        launched: Number(data.readBigUInt64LE(8)),
        raisedSol: Number(data.readBigUInt64LE(16)) / 1e9,
        net,
      });
    }

    const programId = cfg.programId ? new PublicKey(cfg.programId) : null;
    if (!programId) return NextResponse.json(empty);
    // reset 清零不了 token_count，预登记母币还会额外写占位账户；
    // 直接统计有效 TokenConfig（跳过占位与已退役），失败返回 null 由前端显示未同步。
    const launched = await countLaunchedTokens(conn, programId);
    return NextResponse.json({
      launched,
      raisedSol: null,
      net,
    });
  } catch {
    return NextResponse.json(empty);
  }
}
