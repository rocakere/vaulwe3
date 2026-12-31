import { REPO_SITE } from '@/lib/repo';
import type { Lang } from '@/lib/i18n';

type Row = [string, string, string];

const ZH_CHECKS: Row[] = [
  ['A01', 'ProgramData 账户归 BPF Upgradeable Loader，枚举类型 = ProgramData', 'PASS'],
  ['A02', 'ProgramData 账户 = HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS', 'PASS'],
  ['A03', 'upgrade authority = 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb（冷钱包 1）', 'PASS'],
  ['A04', 'lastDeploySlot = 488,007,635，与当前 ProgramData 头一致', 'PASS'],
  ['A05', '2026-12-31 逐字节回读 ELF：1,183,576 字节', 'PASS'],
  ['A06', 'ELF SHA-256 = a34e2056…bb04（与发布版一致）', 'PASS'],
  ['A07', 'ProgramData 租金豁免：3,048,153,675 lamports（恰好等于 rent-exempt 最小值）', 'PASS'],
  ['A08', 'solana-verify PDA 8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR 已存在，Deployed Slot = 488,007,635', 'PASS'],
  ['A09', 'verification commit = 55ce0729d428a883136876d23902fac4395f771d；repo = rocakere/vaulhq；args = --library-name fair_core --arch v3', 'PASS'],
  ['A10', 'config PDA x9wxnEnEGQvJ6whyivu1nqViNfM7TP1SexjzQuaG4gc 存在，paused = false', 'PASS'],
  ['A11', '计划母币 VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq 已预登记、mint 尚未创建（先子后母）', 'PASS'],
  ['A12', '子币白名单 AllowedCurve GsDBDsTbH4hsmBMW1DA1yWoqnUFMexHYoVzMzNbnsm1V 为 active', 'PASS'],
  ['A13', '主网 ALT 5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF：7 个地址、authority = null、已冻结；剩余 249 / 256 槽', 'PASS'],
  ['A14', '主网无首买最坏交易：模拟 err = null（120,445 CU）；Phantom 签后 848 B（上限 1232 B）', 'PASS'],
  ['A15', '主网含 0.01 SOL 首买最坏交易：模拟 err = null（181,958 CU）；Phantom 签后预演 err = null（182,258 CU）；签后 1035 B', 'PASS'],
];

const EN_CHECKS: Row[] = [
  ['A01', 'ProgramData account is owned by the BPF Upgradeable Loader, enum tag = ProgramData', 'PASS'],
  ['A02', 'ProgramData account = HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS', 'PASS'],
  ['A03', 'upgrade authority = 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb (cold wallet 1)', 'PASS'],
  ['A04', 'lastDeploySlot = 488,007,635, matching the current ProgramData header', 'PASS'],
  ['A05', 'Byte-for-byte ELF readback on 2026-12-31: 1,183,576 bytes', 'PASS'],
  ['A06', 'ELF SHA-256 = a34e2056…bb04 (matches the release artifact)', 'PASS'],
  ['A07', 'ProgramData rent exemption: 3,048,153,675 lamports (exactly the rent-exempt minimum)', 'PASS'],
  ['A08', 'solana-verify PDA 8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR exists; Deployed Slot = 488,007,635', 'PASS'],
  ['A09', 'verification commit = 55ce0729d428a883136876d23902fac4395f771d; repo = rocakere/vaulhq; args = --library-name fair_core --arch v3', 'PASS'],
  ['A10', 'config PDA x9wxnEnEGQvJ6whyivu1nqViNfM7TP1SexjzQuaG4gc exists; paused = false', 'PASS'],
  ['A11', 'planned mother VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq is precommitted and its mint account does not exist yet (child-first)', 'PASS'],
  ['A12', 'child whitelist AllowedCurve GsDBDsTbH4hsmBMW1DA1yWoqnUFMexHYoVzMzNbnsm1V is active', 'PASS'],
  ['A13', 'mainnet ALT 5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF: 7 addresses, authority = null, frozen; 249 / 256 slots free', 'PASS'],
  ['A14', 'mainnet no-buy worst-case tx: simulation err = null (120,445 CU); 848 B after Phantom signature (limit 1232 B)', 'PASS'],
  ['A15', 'mainnet with-buy (0.01 SOL) worst-case tx: simulation err = null (181,958 CU); signed simulation err = null (182,258 CU); 1035 B after signature', 'PASS'],
];

const ZH_LIMITS: Array<[string, string]> = [
  ['没有第三方审计', '本页是内部审查 + 链上只读核验记录，不是 OtterSec / Neodyme 级别的第三方审计。没有第三方审计报告可出示。'],
  ['升级权仍在冷钱包 1 手里', 'upgrade authority 仍为 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb，且与 config.admin 为同一把单签冷钥。尚未移交多签，也未撤销升级权。solana-verify 绿标只证明“当前部署的字节可用该 commit 复现”，不保证未来不升级；任何升级都会使当前验证记录过期，需要重新核验。'],
  ['管理员是单签冷钱包', 'config.admin 当前是单签冷钱包；pending_admin 为空。转到 2-of-3 Squads 之前，管理操作依赖一把私钥的安全。'],
  ['5% 开发方受益人是硬编码的', 'dev_beneficiary 写在合约里，没有 setter，部署后不可更改。它不是可变参数，但也不是“零特权”。'],
  ['分红不是自动转账', '持币分红是 claim-based（先积累、持有人/执行者再领取），不是每笔交易自动转 SOL；ops 只能绑定、回购、加池，不能动 LP 本金。'],
  ['薄流动性、MEV 与合约风险', '曲线阶段没有池子，迁移初期深度很薄；三明治/套利不可消除；未经第三方审计的合约可能仍有未知漏洞。'],
  ['母币尚未发行', '本轮主网发布遵循“先子后母”：计划母币已预登记但 mint 尚未创建；当前只开放子币发射。'],
];

const EN_LIMITS: Array<[string, string]> = [
  ['No third-party audit', 'This page is an internal review plus a mainnet read-only verification record, not an OtterSec / Neodyme tier third-party audit. No third-party audit report exists.'],
  ['Upgrade authority is still cold wallet 1', 'upgrade authority remains 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb, the same single-key cold wallet as config.admin. It has not moved to a multisig and has not been revoked. The solana-verify badge only proves that the currently deployed bytes reproduce from that commit; it does not guarantee future upgrades, and any upgrade invalidates the current verification record until re-verified.'],
  ['Admin is a single cold key', 'config.admin is currently a single cold wallet; pending_admin is empty. Until it moves to a 2-of-3 Squads multisig, admin actions rest on the security of one private key.'],
  ['The 5% dev beneficiary is hard-coded', 'dev_beneficiary is written into the contract with no setter and cannot be changed after deployment. It is not a mutable parameter, but it is also not a zero-privilege role.'],
  ['Dividends are claim-based', 'Holder dividends accrue first and are claimed later by holders/executors; they are not pushed automatically per trade. Ops can only bind, buy back, and add liquidity; it cannot pull LP principal.'],
  ['Thin liquidity, MEV and contract risk', 'There is no pool during the curve, and depth is thin right after migration; sandwiching/arbitrage cannot be eliminated; an unaudited contract may still contain unknown bugs.'],
  ['Mother token is not launched yet', 'This mainnet release follows child-first: the planned mother is precommitted but its mint account does not exist yet; only child launches are open.'],
];

function Dot() {
  return <span className="mt-2 inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500" />;
}

function KeyValue({ k, v, mono = true }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-b border-black/10 py-2 last:border-0 sm:flex-row sm:gap-4">
      <div className="w-56 shrink-0 text-xs font-medium text-black/50">{k}</div>
      <div className={`break-all text-xs text-black/80 ${mono ? 'font-mono' : ''}`}>{v}</div>
    </div>
  );
}

function CheckTable({ rows }: { rows: Row[] }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-black/10">
      <table className="w-full border-collapse text-left text-xs">
        <tbody>
          {rows.map(([id, item, result]) => (
            <tr key={id} className="border-b border-black/10 last:border-0">
              <td className="w-12 px-3 py-2.5 font-mono text-black/35">{id}</td>
              <td className="px-3 py-2.5 leading-5 text-black/75">{item}</td>
              <td className="w-16 px-3 py-2.5 font-mono font-semibold text-emerald-700">{result}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AuditBody({ lang }: { lang: Lang }) {
  const zh = lang === 'zh';
  const checks = zh ? ZH_CHECKS : EN_CHECKS;
  const limits = zh ? ZH_LIMITS : EN_LIMITS;

  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-black/40">
        {zh ? '安全审查与可验证性' : 'Security & verifiability'}
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-black sm:text-4xl">
        {zh ? 'Vaul 主网发布核验记录' : 'Vaul mainnet release verification'}
      </h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-black/65">
        {zh
          ? '内部安全评审、主网字节码逐字节回读与可验证构建记录。所有证据都可以在浏览器或 Solana CLI 中独立复核；本页不把它称为第三方审计。'
          : 'Internal security review, byte-for-byte mainnet bytecode readback, and verifiable-build record. Every item can be checked independently in a browser or with Solana CLI; this page does not call it a third-party audit.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-3 text-xs">
        <a className="font-medium text-purple-700 underline underline-offset-2" href={`${REPO_SITE}#readme`} target="_blank" rel="noreferrer">
          {zh ? '源码仓库 ↗' : 'Source repository ↗'}
        </a>
        <a className="font-medium text-purple-700 underline underline-offset-2" href="https://vaul.one/audit.pdf?v=20261231b" target="_blank" rel="noreferrer">
          {zh ? '下载本页 PDF（中文）' : 'Download this page PDF (ZH)'}
        </a>
        <a className="font-medium text-purple-700 underline underline-offset-2" href="https://vaul.one/audit-en.pdf?v=20261231b" target="_blank" rel="noreferrer">
          {zh ? 'Download PDF (EN)' : '下载英文 PDF'}
        </a>
      </div>

      <div className="mt-7 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm leading-7 text-amber-950">
        <div className="font-semibold">{zh ? '这不是第三方审计报告' : 'This is not a third-party audit report'}</div>
        <p className="mt-1 text-xs leading-6 text-amber-900/85">
          {zh
            ? '结论来自内部评审、本地回归和主网只读核验。主网发布版尚未由 OtterSec、Neodyme 等第三方审计机构出具报告；我们把这个边界写在最显眼的位置。'
            : 'The findings come from an internal review, local regression, and read-only mainnet checks. The mainnet release has not been audited by a third-party firm such as OtterSec or Neodyme; we put that boundary first.'}
        </p>
      </div>

      <div className="mt-5 rounded-2xl border border-purple-200 bg-purple-50/70 px-5 py-4">
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-purple-700">
          {zh ? '当前主网发行状态 · 2026-12-31 复核' : 'Current mainnet release · checked 2026-12-31'}
        </div>
        <div className="mt-3 grid gap-3 text-xs leading-6 text-purple-950 sm:grid-cols-2">
          <div className="rounded-xl bg-white/70 p-3">
            <div className="font-semibold">{zh ? '程序与字节码' : 'Program and bytecode'}</div>
            <div className="mt-1 break-all font-mono text-[11px]">fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f</div>
            <div className="mt-1 text-purple-900/75">
              {zh ? '39 条指令 · ELF 1,183,576 B · SHA-256 ' : '39 instructions · ELF 1,183,576 B · SHA-256 '}
              <span className="font-mono">a34e2056…bb04</span>
            </div>
            <div className="mt-1 text-purple-900/75">
              {zh ? 'ProgramData ' : 'ProgramData '}
              <span className="break-all font-mono text-[11px]">HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS</span>
              {zh ? ' · slot 488,007,635' : ' · slot 488,007,635'}
            </div>
          </div>
          <div className="rounded-xl bg-white/70 p-3">
            <div className="font-semibold">{zh ? '权限与发行状态' : 'Authority and issuance'}</div>
            <div className="mt-1 text-purple-900/80">
              {zh ? 'admin / upgrade authority：' : 'admin / upgrade authority: '}
              <span className="break-all font-mono text-[11px]">9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb</span>
            </div>
            <div className="mt-1 text-purple-900/75">{zh ? 'paused = false · pending_admin = none' : 'paused = false · pending_admin = none'}</div>
            <div className="mt-1 text-purple-900/75">{zh ? '子币发行已开放；母币预登记但未创建（先子后母）' : 'Child launches open; mother precommitted but not created (child-first)'}</div>
          </div>
        </div>
      </div>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '1. 主网只读核验结果' : '1. Mainnet read-only checks'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '以下结果于 2026-12-31 直接从主网 RPC 读取；未发送交易，未修改链上状态。'
          : 'The results below were read directly from mainnet RPC on 2026-12-31; no transaction was sent and no on-chain state was changed.'}
      </p>
      <CheckTable rows={checks} />
      <p className="mt-3 text-xs leading-6 text-black/55">
        {zh
          ? '核验口径：A01–A15 均为 2026-12-31 对主网账户与交易的只读检查，不涉及签名或状态修改。ELF 逐字节回读、ProgramData 账户头与 solana-verify PDA 的 Deployed Slot 三者一致；交易模拟以最坏参数 32/10/uri48 覆盖无首买与 0.01 SOL 首买两条路径，并以 Phantom 实际签名后的字节数作为体积门槛；ALT 余量按链上 256 槽与已用地址核对。'
          : 'Scope: A01–A15 are read-only checks of mainnet accounts and transactions made on 2026-12-31; they do not sign or change state. The byte-for-byte ELF readback, the ProgramData header, and the solana-verify PDA deployed slot agree. Simulations use the worst-case 32/10/uri48 parameters for both the no-buy and the 0.01 SOL first-buy paths, and transaction-size acceptance uses the actual post-signature bytes from Phantom. ALT headroom is checked against the on-chain 256-slot table and used addresses.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '2. 可验证构建与 solana-verify' : '2. Verifiable build and solana-verify'}</h2>
      <div className="mt-3 rounded-2xl border border-black/10 bg-white px-4 py-2">
        <KeyValue k={zh ? '源码仓库' : 'Repository'} v="https://github.com/rocakere/vaulhq.git" />
        <KeyValue k={zh ? '验证 commit' : 'Verified commit'} v="55ce0729d428a883136876d23902fac4395f771d" />
        <KeyValue k={zh ? '构建参数' : 'Build args'} v="--library-name fair_core --arch v3" />
        <KeyValue k={zh ? 'solana-verify 版本' : 'solana-verify version'} v="0.6.1" />
        <KeyValue k={zh ? 'verification PDA' : 'Verification PDA'} v="8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR" />
        <KeyValue k={zh ? 'PDA Deployed Slot' : 'PDA deployed slot'} v="488007635" />
        <KeyValue k={zh ? 'verification 交易' : 'Verification transaction'} v="33RaxxTcPpXtfnH3bErUdqSgBaQ1gQ8yiaAWT7yFt1uPd8Nh9KZmiMcCBT7MBUShg5XBwNTaSA6UziFwuzEmtbhY" />
        <KeyValue k={zh ? '链上可执行哈希（solana-verify）' : 'On-chain executable hash (solana-verify)'} v="877b3fdaebaae2f00e939a0db28ba39a4d40897dd869b816fe0efbbea9c5ce80" />
        <KeyValue k={zh ? '浏览器验证' : 'Explorer verification'} v={zh ? 'Solscan 显示 VERIFIED；Security.txt = TRUE' : 'Solscan shows VERIFIED; Security.txt = TRUE'} mono={false} />
      </div>
      <p className="mt-3 text-xs leading-6 text-black/55">
        {zh
          ? '本次核验只以当前 ProgramData 字节、当前 slot 与上述 verification PDA 为准；升级权限仍在冷钱包 1，任何后续升级都会使当前验证记录失效并需要重新核验。'
          : 'This verification relies only on the current ProgramData bytes, current slot, and the verification PDA above; the upgrade authority is still held by cold wallet 1, so any future upgrade invalidates the current record and requires re-verification.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '3. 主网交易模拟、钱包字节与 ALT 余量' : '3. Mainnet simulation, wallet bytes and ALT headroom'}</h2>
      <div className="mt-3 overflow-hidden rounded-xl border border-black/10">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="bg-black/[0.03] text-black/45">
            <tr>
              <th className="px-3 py-2 font-medium">{zh ? '场景（最坏 32/10/uri48）' : 'Scenario (worst 32/10/uri48)'}</th>
              <th className="px-3 py-2 font-medium">{zh ? '装配' : 'Assembled'}</th>
              <th className="px-3 py-2 font-medium">{zh ? '链上模拟' : 'Simulation'}</th>
              <th className="px-3 py-2 font-medium">{zh ? 'Phantom 签后' : 'After Phantom'}</th>
              <th className="px-3 py-2 font-medium">{zh ? '距 1232 B' : 'Headroom to 1232 B'}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-black/10">
              <td className="px-3 py-2.5">{zh ? '无首买' : 'No first buy'}</td>
              <td className="px-3 py-2.5 font-mono">796 B</td>
              <td className="px-3 py-2.5 font-mono text-emerald-700">err=null · 120,445 CU</td>
              <td className="px-3 py-2.5 font-mono">848 B（+52）</td>
              <td className="px-3 py-2.5 font-mono">384 B</td>
            </tr>
            <tr className="border-t border-black/10">
              <td className="px-3 py-2.5">{zh ? '含 0.01 SOL 首买' : 'With 0.01 SOL first buy'}</td>
              <td className="px-3 py-2.5 font-mono">983 B</td>
              <td className="px-3 py-2.5 font-mono text-emerald-700">err=null · 181,958 CU</td>
              <td className="px-3 py-2.5 font-mono">1035 B（+52）</td>
              <td className="px-3 py-2.5 font-mono">197 B</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-6 text-black/55">
        {zh
          ? 'Phantom 在签名前自动追加 2 条 ComputeBudget 指令（SetComputeUnitPrice 与 SetComputeUnitLimit），本次实测 +52 B；带首买的最坏交易签后再次模拟仍为 err=null（182,258 CU）。签名前预算仍按保守的钱包上限 222 B 计算（装配 ≤ 1000 B），签后硬门禁为 1232 B。ALT 5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF 已用 7 / 256 个地址（可写 2 / 只读 5），剩余 249 个槽位，authority=null 已冻结。'
          : 'Before signing, Phantom automatically prepends two ComputeBudget instructions (SetComputeUnitPrice and SetComputeUnitLimit), adding 52 B in this measurement; the signed with-buy worst case re-simulated with err=null (182,258 CU). The pre-sign budget still uses the conservative 222 B wallet overhead (assembled ≤ 1000 B), and the post-sign hard limit is 1232 B. ALT 5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF uses 7 / 256 addresses (2 writable / 5 readonly), leaving 249 free slots; authority=null and frozen.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '4. 主网发行配置' : '4. Mainnet issuance configuration'}</h2>
      <div className="mt-3 rounded-2xl border border-black/10 bg-white px-4 py-2">
        <KeyValue k={zh ? '计划母币（未创建 mint）' : 'Planned mother (mint not created)'} v="VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq" />
        <KeyValue k={zh ? '新 DBC 子币表' : 'New DBC child config'} v="6v18WTF5tm1FVYTFcJNthm9FJ8k7fSUJvvoJLdzy7CTn" />
        <KeyValue k={zh ? '新 DBC 母币表（预留）' : 'New DBC mother config (reserved)'} v="GzoBaziUnDZrBtVcDU2XFqTYSKDuEWaZUxr8ntGTaEke" />
        <KeyValue k={zh ? 'AllowedCurve' : 'AllowedCurve'} v="GsDBDsTbH4hsmBMW1DA1yWoqnUFMexHYoVzMzNbnsm1V" />
        <KeyValue k={zh ? 'AllowedDammVesting' : 'AllowedDammVesting'} v="6RN5UmveaMFY3VcjZnw5qTrWpqfHUSkLsAV4ET96WLjq" />
        <KeyValue k={zh ? 'AllowedDamm' : 'AllowedDamm'} v="FfBSsFXJd6KuZoDF2sN6fKCjHKejXVHHUCMtYPDFTs6u" />
        <KeyValue k={zh ? '主网 ALT' : 'Mainnet ALT'} v="5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF" />
        <KeyValue k={zh ? '母币重发回执' : 'Mother relaunch receipt'} v="7tPvsEfPx1Ry1hi1m87tP7G3cvktyWyf1bFxKenajpb" />
      </div>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '5. 谁能做什么' : '5. Who can do what'}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {[
          zh
            ? ['程序管理员（config.admin，当前冷钱包单签）', '只能做 7 类有界操作：set_ops_owner、set_dividend_authority、set_ops、set_paused、set_curve_active、set_damm_active、set_exit_active；不能改费率、不能改 5% 份额、不能提 LP、不能改 dev_beneficiary。propose_admin / accept_admin 是两步移交。']
            : ['Program admin (config.admin, currently a single cold key)', 'Can only perform seven bounded actions: set_ops_owner, set_dividend_authority, set_ops, set_paused, set_curve_active, set_damm_active, set_exit_active. Cannot change fees, the 5% share, the dev beneficiary, or pull LP. propose_admin / accept_admin is a two-step handoff.'],
          zh
            ? ['运营钱包（config.ops）', '只能绑定绑定关系、花 ops_vault 做回购、加池；只能把回购得到的币交给销毁/分红库，没有提 LP 本金或改参数的权限。']
            : ['Ops wallet (config.ops)', 'Can only bind relationships, spend ops_vault on buybacks, and add liquidity; can only send bought tokens to the burn/dividend vaults. It cannot withdraw LP principal or change parameters.'],
          zh
            ? ['普通用户 / 持有人', '买入、卖出、迁移后领取分红；需要自己发起 claim。没有人能替你“自动发息”。']
            : ['Users / holders', 'Buy, sell, and claim dividends after migration; claims are self-initiated. Nobody pushes “automatic yield” to you.'],
        ].map(([title, body]) => (
          <div key={String(title)} className="rounded-2xl border border-black/10 bg-white p-4">
            <div className="text-sm font-semibold text-black">{title}</div>
            <p className="mt-2 text-xs leading-6 text-black/65">{body}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '6. 已知风险与边界' : '6. Known risks and boundaries'}</h2>
      <div className="mt-3 space-y-2">
        {limits.map(([title, body]) => (
          <div key={title} className="flex gap-3 rounded-2xl border border-black/10 bg-white p-4">
            <Dot />
            <div>
              <div className="text-sm font-semibold text-black">{title}</div>
              <p className="mt-1 text-xs leading-6 text-black/65">{body}</p>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '7. 自己复核' : '7. Verify it yourself'}</h2>
      <div className="mt-3 overflow-hidden rounded-2xl border border-black/10 bg-black/[0.03] p-4 font-mono text-[11px] leading-6 text-black/75">
        <div>solana program show fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -u mainnet-beta</div>
        <div>solana-verify get-program-hash fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -u mainnet-beta</div>
        <div>solana-verify get-program-pda --program-id fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -s 8unzAXKZcoA2E48GC2rs4do9Qfo1cfseHDz3g3u2RGaM</div>
        <div>{zh ? '# 当前 verify PDA：8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR' : '# Current verify PDA: 8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR'}</div>
      </div>

      <div className="mt-6 rounded-2xl border border-black/10 bg-white p-4">
        <div className="text-sm font-semibold text-black">{zh ? '核验边界说明' : 'Verification boundary'}</div>
        <p className="mt-2 text-xs leading-6 text-black/60">
          {zh
            ? '本次发布核验以 Solana 链上 ProgramData 与当前 verification PDA 为准，不依赖任何历史离线锚点作为当前证据。升级权限仍在冷钱包 1 手里，因此当前状态不是“永久不可变”的终点；任何后续升级都会使当前验证记录失效并需要重新核验。'
            : 'This release verification is based on Solana ProgramData and the current verification PDA and does not rely on any historical off-chain anchor as current evidence. The upgrade authority is still held by cold wallet 1, so the current state is not a permanently immutable end state; any future upgrade invalidates the current record and requires re-verification.'}
        </p>
      </div>
    </>
  );
}

export default function Audit({ lang }: { lang: Lang }) {
  return (
    <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8">
      <AuditBody lang={lang} />
    </main>
  );
}
