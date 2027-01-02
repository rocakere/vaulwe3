import { REPO_SITE } from '@/lib/repo';
import type { Lang } from '@/lib/i18n';
import Localized from '@/components/localized';

type CheckDetail = {
  id: string;
  title: string;
  observed: string;
  basis: string;
  method: string;
};

type Limit = { title: string; body: string };

type Row = [string, string, string];

const ZH_DETAILS: CheckDetail[] = [
  {
    id: 'A01',
    title: 'ProgramData 账户归属正确',
    observed: '账户 HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS 的 owner 为 BPF Upgradeable Loader（BPFLoaderUpgradeab1e11111111111111111111111），反序列化枚举类型为 ProgramData。',
    basis: '只有 BPF Upgradeable Loader 持有的 ProgramData 才可由 upgrade authority 升级；类型正确说明程序账户不是伪装账户或普通系统账户。',
    method: '通过 getAccountInfo 读取 owner，并按 loader 状态枚举解析账户头；solana program show fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -u mainnet-beta 可交叉确认。',
  },
  {
    id: 'A02',
    title: 'ProgramData 地址与程序 ID 派生一致',
    observed: 'ProgramData = HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS，由程序 ID fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f 派生；账户 data 长度 1,183,621 字节（45 字节账户头 + 1,183,576 字节 ELF）。',
    basis: '地址必须由当前程序 ID 确定，否则可能读到错误账户或伪造账户；45 字节头与 ELF 长度之和也必须与最终部署一致。',
    method: '比对 solana program show 输出的 ProgramData Address 与 RPC getAccountInfo 的 pubkey；必要时按 PDA 派生规则复算。',
  },
  {
    id: 'A03',
    title: 'upgrade authority 归属冷钱包 1',
    observed: 'ProgramData 账户头中的 upgrade authority = 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb（冷钱包 1）；config.admin 也是该地址，pending_admin 为空。',
    basis: '升级权未放弃、未移交多签。这是当前最大的中心化边界，也是本页风险说明中反复强调的前提。',
    method: '读取 ProgramData 账户头的 upgrade authority 字段，并读取 config PDA 的 admin / pending_admin 字段进行交叉核对。',
  },
  {
    id: 'A04',
    title: 'lastDeploySlot 与验证记录一致',
    observed: 'ProgramData 头中的 lastDeploySlot = 488,007,635；solana-verify PDA 写入的 Deployed Slot 同为 488,007,635。',
    basis: '确认当前字节码与可验证构建记录指向同一次部署，而不是旧部署、旧程序或伪造的离线记录。',
    method: '读取 ProgramData 头部 lastDeploySlot，再读取 verification PDA 的 deployed_slot 字段比对。',
  },
  {
    id: 'A05',
    title: 'ELF 逐字节回读长度正确',
    observed: '2026-12-31 从 ProgramData 偏移 45 字节起回读 ELF：1,183,576 字节，与发布产物长度一致。',
    basis: '确认链上程序字节没有被截断、追加或替换；长度一致是逐字节哈希比对的前置条件。',
    method: '读取 ProgramData data[45..]，导出为 ELF 文件并检查文件长度；期望值为 1,183,576。',
  },
  {
    id: 'A06',
    title: 'ELF SHA-256 与发布版一致',
    observed: '回读 ELF 的 SHA-256 = a34e2056225c0a8527b7129c2744dd450d2788977274a2403f6256029633bb04。',
    basis: '逐字节哈希一致意味着链上字节码与发布产物完全相同，而不是只比较账户地址或文件大小。',
    method: '对 A05 回读出的 ELF 计算 sha256sum，与发布产物及发布记录中的哈希比对。',
  },
  {
    id: 'A07',
    title: 'ProgramData 租金豁免足额',
    observed: 'ProgramData 账户余额 3,048,153,675 lamports，等于该账户 1,183,621 字节在当前租金参数下的 rent-exempt 最小值。',
    basis: '租金足额可避免账户因欠租被回收或影响后续部署；也说明账户数据空间已按最终部署大小配置。',
    method: '调用 getMinimumBalanceForRentExemption(dataLen = 1,183,621)，与 getAccountInfo 返回的 lamports 比对。',
  },
  {
    id: 'A08',
    title: 'solana-verify PDA 存在且槽位一致',
    observed: 'verification PDA = 8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR 存在；Deployed Slot = 488,007,635；链上可执行哈希 = 877b3fdaebaae2f00e939a0db28ba39a4d40897dd869b816fe0efbbea9c5ce80。',
    basis: '证明 solana-verify 程序已为该程序写入可验证构建记录，且记录对应的部署槽位与当前 ProgramData 头一致。',
    method: '用 solana-verify get-program-pda 查询 PDA 地址，再读取 PDA 账户的 deployed_slot 与 program_hash。',
  },
  {
    id: 'A09',
    title: '可验证构建元数据指向当前源码',
    observed: 'commit = 55ce0729d428a883136876d23902fac4395f771d；repo = rocakere/vaulhq；args = --library-name fair_core --arch v3；solana-verify 版本 0.6.1。',
    basis: '说明链上哈希与哪一个公开源码提交、哪一种构建参数绑定，第三方可据此复现并检查构建过程。',
    method: '读取 verification PDA 的元数据或 solana-verify 输出，并到公开仓库核对对应 commit 与 build args。',
  },
  {
    id: 'A10',
    title: 'config 存在且未全局暂停',
    observed: 'config PDA = x9wxnEnEGQvJ6whyivu1nqViNfM7TP1SexjzQuaG4gc 存在；paused = false；pending_admin 为空；motherMint 已预登记为 VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq。',
    basis: 'config 是发行开关与参数的状态源；paused = false 表示当前合约未全局暂停，pending_admin 为空表示没有等待接受的管理员。',
    method: '用 IDL 解码 config PDA，逐项核对 paused、pending_admin、motherMint 与相关白名单字段。',
  },
  {
    id: 'A11',
    title: '母币已预登记但 mint 尚未创建',
    observed: '计划母币 VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq 已写入 config.motherMint；该 mint 账户的 getAccountInfo 返回不存在；MotherRelaunchReceipt = 7tPvsEfPx1Ry1hi1m87tP7G3cvktyWyf1bFxKenajpb 存在。',
    basis: '这是“先子后母”的链上证据：只预登记计划并记录回执，并未提前创建母币供给或抢跑母币发行。',
    method: '读取 config.motherMint 与 MotherRelaunchReceipt，再用 getAccountInfo 查询计划 mint 并确认返回 null。',
  },
  {
    id: 'A12',
    title: '子币白名单处于 active',
    observed: '子币 AllowedCurve = GsDBDsTbH4hsmBMW1DA1yWoqnUFMexHYoVzMzNbnsm1V 为 active；AllowedDammVesting = 6RN5UmveaMFY3VcjZnw5qTrWpqfHUSkLsAV4ET96WLjq；AllowedDamm = FfBSsFXJd6KuZoDF2sN6fKCjHKejXVHHUCMtYPDFTs6u。',
    basis: '只有白名单中的曲线、迁移绑定与池子程序能被发行流程调用，限制创建者把新币导向任意恶意程序。',
    method: '读取三个 whitelist PDA 的地址与 active 标志；同时用 getAccountInfo 确认母币专用白名单 PDA 尚未创建。',
  },
  {
    id: 'A13',
    title: '主网 ALT 地址表与剩余容量',
    observed: '主网 ALT = 5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF；authority = null，已冻结；已用 7 / 256 槽（可写 2 / 只读 5），剩余 249 槽。',
    basis: 'ALT 用于把 v0 交易压进单笔 1232 B 上限；authority 为空且冻结，说明地址表内容不能被后续替换。',
    method: '调用 getAddressLookupTable 读取 addresses、isFrozen 与 authority，并核对已用地址数量。',
  },
  {
    id: 'A14',
    title: '无首买最坏交易模拟与签后字节',
    observed: '最坏参数 32 / 10 / uri48：装配 796 B（3 条指令），主网模拟 err = null，CU = 120,445；Phantom 签后 848 B（+52 B），距 1232 B 上限余 384 B。',
    basis: '验证在最长字符串参数下，即使钱包自动追加 ComputeBudget 指令，交易仍不超过单笔大小上限。',
    method: '在主网做只读交易模拟（不签名、不广播），再在本地钱包流程中签名并统计实际签后字节。',
  },
  {
    id: 'A15',
    title: '含 0.01 SOL 首买最坏交易模拟与签后字节',
    observed: '装配 983 B（9 条指令），模拟 err = null，CU = 181,958；Phantom 签后 1035 B（+52 B），签后再次模拟 err = null（182,258 CU），距 1232 B 上限余 197 B。',
    basis: '覆盖带首买的最坏路径；签后重模拟验证钱包追加两条 ComputeBudget 指令后交易仍可执行。',
    method: '同 A14；首买金额 0.01 SOL，参数仍为 32 / 10 / uri48，记录实际签后字节并再次模拟。',
  },
];

const EN_DETAILS: CheckDetail[] = [
  {
    id: 'A01',
    title: 'ProgramData account ownership is correct',
    observed: 'Account HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS is owned by the BPF Upgradeable Loader (BPFLoaderUpgradeab1e11111111111111111111111), and its deserialized enum tag is ProgramData.',
    basis: 'Only a ProgramData account held by the BPF Upgradeable Loader can be upgraded by an upgrade authority. A correct tag rules out a disguised or ordinary system account.',
    method: 'Read owner via getAccountInfo and parse the loader state enum; cross-check with solana program show fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -u mainnet-beta.',
  },
  {
    id: 'A02',
    title: 'ProgramData address matches the program ID derivation',
    observed: 'ProgramData = HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS is derived from fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f; account data length is 1,183,621 bytes (45-byte header + 1,183,576-byte ELF).',
    basis: 'The address must be determined by the current program ID; otherwise the readback could hit the wrong or a forged account. Header plus ELF must also match the final deployment size.',
    method: 'Compare the ProgramData Address printed by solana program show with the pubkey returned by getAccountInfo; recompute the PDA derivation if needed.',
  },
  {
    id: 'A03',
    title: 'Upgrade authority is held by cold wallet 1',
    observed: 'The ProgramData header lists upgrade authority 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb (cold wallet 1). config.admin is the same address and pending_admin is empty.',
    basis: 'Upgrade authority has not been revoked or moved to a multisig. This is the largest centralization boundary and is repeated in the risk section.',
    method: 'Read the upgrade authority field from the ProgramData header and the admin / pending_admin fields from config, then cross-check.',
  },
  {
    id: 'A04',
    title: 'lastDeploySlot agrees with the verification record',
    observed: 'lastDeploySlot in the ProgramData header is 488,007,635; the solana-verify PDA records the same Deployed Slot of 488,007,635.',
    basis: 'Confirms that current bytecode and verifiable-build record point to the same deployment, not to an older deployment, another program, or a forged off-chain record.',
    method: 'Read lastDeploySlot from the ProgramData header and compare with deployed_slot in the verification PDA.',
  },
  {
    id: 'A05',
    title: 'Byte-for-byte ELF readback length is correct',
    observed: 'Readback on 2026-12-31 from ProgramData offset 45 produced a 1,183,576-byte ELF, matching the release artifact length.',
    basis: 'Confirms on-chain program bytes are not truncated, appended, or replaced; equal length is the precondition for a byte-for-byte hash comparison.',
    method: 'Read ProgramData data[45..], save it as an ELF file, and check the file size; expected value is 1,183,576.',
  },
  {
    id: 'A06',
    title: 'ELF SHA-256 matches the release artifact',
    observed: 'SHA-256 of the readback ELF is a34e2056225c0a8527b7129c2744dd450d2788977274a2403f6256029633bb04.',
    basis: 'A matching byte-for-byte hash means on-chain bytecode is identical to the release artifact, rather than merely sharing an address or file size.',
    method: 'Run sha256sum on the ELF from A05 and compare with the release artifact and release record.',
  },
  {
    id: 'A07',
    title: 'ProgramData rent exemption is fully funded',
    observed: 'ProgramData balance is 3,048,153,675 lamports, exactly the rent-exempt minimum for its 1,183,621 bytes under current rent parameters.',
    basis: 'Full rent funding avoids rent-related reclamation or deployment failures, and shows account space is provisioned for the final deployment size.',
    method: 'Call getMinimumBalanceForRentExemption(dataLen = 1,183,621) and compare with lamports returned by getAccountInfo.',
  },
  {
    id: 'A08',
    title: 'solana-verify PDA exists and slot agrees',
    observed: 'verification PDA = 8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR exists; Deployed Slot = 488,007,635; on-chain executable hash = 877b3fdaebaae2f00e939a0db28ba39a4d40897dd869b816fe0efbbea9c5ce80.',
    basis: 'Shows solana-verify has written a verifiable-build record for this program, and that its deployment slot matches the current ProgramData header.',
    method: 'Query the PDA with solana-verify get-program-pda, then read deployed_slot and program_hash from the PDA account.',
  },
  {
    id: 'A09',
    title: 'Verifiable-build metadata points to this source',
    observed: 'commit = 55ce0729d428a883136876d23902fac4395f771d; repo = rocakere/vaulhq; args = --library-name fair_core --arch v3; solana-verify version 0.6.1.',
    basis: 'Shows which public source commit and build arguments bind to the on-chain hash so a third party can reproduce and inspect the build.',
    method: 'Read the verification PDA metadata or solana-verify output, then check the matching commit and build args in the public repository.',
  },
  {
    id: 'A10',
    title: 'config exists and the program is not globally paused',
    observed: 'config PDA = x9wxnEnEGQvJ6whyivu1nqViNfM7TP1SexjzQuaG4gc exists; paused = false; pending_admin is empty; motherMint is precommitted as VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq.',
    basis: 'config is the state source for issuance switches and parameters. paused = false means the contract is not globally paused; an empty pending_admin means no admin handoff is waiting.',
    method: 'Decode the config PDA with the IDL and check paused, pending_admin, motherMint, and whitelist fields.',
  },
  {
    id: 'A11',
    title: 'Mother is precommitted but its mint does not exist yet',
    observed: 'Planned mother VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq is written to config.motherMint; getAccountInfo for that mint returns not found; MotherRelaunchReceipt = 7tPvsEfPx1Ry1hi1m87tP7G3cvktyWyf1bFxKenajpb exists.',
    basis: 'This is the on-chain evidence for child-first: only the plan and receipt exist, and no mother supply has been created ahead of time.',
    method: 'Read config.motherMint and the MotherRelaunchReceipt, then query the planned mint with getAccountInfo and confirm null.',
  },
  {
    id: 'A12',
    title: 'Child whitelist is active',
    observed: 'Child AllowedCurve = GsDBDsTbH4hsmBMW1DA1yWoqnUFMexHYoVzMzNbnsm1V is active; AllowedDammVesting = 6RN5UmveaMFY3VcjZnw5qTrWpqfHUSkLsAV4ET96WLjq; AllowedDamm = FfBSsFXJd6KuZoDF2sN6fKCjHKejXVHHUCMtYPDFTs6u.',
    basis: 'Only whitelisted curve, migration-binding, and pool programs can be invoked by the launch flow, limiting a creator from routing a new token to an arbitrary malicious program.',
    method: 'Read the three whitelist PDAs and their active flags; confirm the mother-specific whitelist PDAs do not exist yet.',
  },
  {
    id: 'A13',
    title: 'Mainnet ALT contents and remaining capacity',
    observed: 'Mainnet ALT = 5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF; authority = null and frozen; 7 of 256 slots used (2 writable / 5 readonly), leaving 249 free.',
    basis: 'The ALT is used to fit a v0 transaction under the single-transaction 1232 B limit. A null authority and frozen state mean the address table cannot be replaced later.',
    method: 'Call getAddressLookupTable to read addresses, isFrozen, and authority, then verify the used count.',
  },
  {
    id: 'A14',
    title: 'No-buy worst-case simulation and signed size',
    observed: 'Worst-case 32 / 10 / uri48: assembled 796 B (3 instructions), mainnet simulation err = null with 120,445 CU; 848 B after Phantom signature (+52 B), 384 B headroom to 1232 B.',
    basis: 'Verifies that even at maximum string lengths, and after the wallet prepends ComputeBudget instructions, the transaction stays under the single-transaction size limit.',
    method: 'Read-only mainnet simulation (no signing, no broadcast) followed by a local wallet signing flow that records actual post-signature bytes.',
  },
  {
    id: 'A15',
    title: 'Worst-case with 0.01 SOL first buy: simulation and signed size',
    observed: 'Assembled 983 B (9 instructions), simulation err = null with 181,958 CU; 1035 B after Phantom signature (+52 B), re-simulated with err = null (182,258 CU), 197 B headroom to 1232 B.',
    basis: 'Covers the worst-case path with a first buy; post-signature re-simulation verifies the transaction still executes after the wallet adds two ComputeBudget instructions.',
    method: 'Same as A14 with a 0.01 SOL first buy and 32 / 10 / uri48 parameters; record post-signature bytes and re-simulate.',
  },
];

const ZH_CHECKS: Row[] = ZH_DETAILS.map((d) => [d.id, d.title, 'PASS']);
const EN_CHECKS: Row[] = EN_DETAILS.map((d) => [d.id, d.title, 'PASS']);

const ZH_LIMITS: Limit[] = [
  {
    title: '没有第三方审计',
    body: '本页是内部审查 + 链上只读核验记录，不是 OtterSec / Neodyme 级别的第三方审计。没有第三方审计报告可出示；内部回归与主网只读核验不能替代独立安全审计。',
  },
  {
    title: '升级权仍在冷钱包 1 手里',
    body: 'upgrade authority 仍为 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb，且与 config.admin 为同一把单签冷钥。尚未移交多签，也未撤销升级权。solana-verify 绿标只证明“当前部署的字节可用该 commit 复现”，不保证未来不升级；任何升级都会使当前验证记录过期，需要重新核验。',
  },
  {
    title: '管理员是单签冷钱包',
    body: 'config.admin 当前是单签冷钱包；pending_admin 为空。转到 2-of-3 Squads 之前，管理操作依赖一把私钥的安全；这是当前架构中最需要优先处理的中心化风险。',
  },
  {
    title: '5% 开发方受益人是硬编码的',
    body: 'dev_beneficiary 写在合约里，没有 setter，部署后不可更改。它不是可变参数，但也不是“零特权”：受益人仍然会按释放时钟收到 5% 母币预留。',
  },
  {
    title: '分红不是自动转账',
    body: '持币分红是 claim-based（先积累、持有人/执行者再领取），不是每笔交易自动转 SOL；ops 只能绑定、回购、加池，不能动 LP 本金。无人领取的分红不会自动派发。',
  },
  {
    title: '薄流动性、MEV 与合约风险',
    body: '曲线阶段没有池子，迁移初期深度很薄；三明治 / 套利不可消除；未经第三方审计的合约可能仍有未知漏洞。任何“最坏情况模拟通过”都不等于所有真实市场条件下都不会失败。',
  },
  {
    title: '母币尚未发行',
    body: '本轮主网发布遵循“先子后母”：计划母币已预登记但 mint 尚未创建；当前只开放子币发射。母币专用白名单尚未建立，未来发母币前需由冷钱包 1 以 admin 身份补建并签名。',
  },
  {
    title: '链上不会自动执行',
    body: '死池观察、公告、撤池、分红领取、开发者份额释放都需要有人（keeper、创建者、持有人或任意 payer）主动发起交易。检查点断档或无人调用时，时间窗口不会自行推进。',
  },
  {
    title: '模拟通过不等于必然成功',
    body: '交易模拟只覆盖当时的链上状态和最坏 fixture；真实发币还受价格、滑点、网络拥堵、钱包行为与账户状态变化影响。模拟成功不构成对交易结果或投资收益的承诺。',
  },
  {
    title: '程序地址保留 fairMPL 前缀',
    body: '品牌已更名为 Vaul，但主网程序 ID 仍是 fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f。请以本页与官网公布的完整地址为准，不要根据地址前缀或第三方显示名称判断真伪。',
  },
];

const EN_LIMITS: Limit[] = [
  {
    title: 'No third-party audit',
    body: 'This page is an internal review plus a mainnet read-only verification record, not an OtterSec / Neodyme tier third-party audit. No third-party audit report exists; internal regression and read-only mainnet checks are not a substitute for an independent security audit.',
  },
  {
    title: 'Upgrade authority is still cold wallet 1',
    body: 'upgrade authority remains 9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb, the same single-key cold wallet as config.admin. It has not moved to a multisig and has not been revoked. The solana-verify badge only proves that the currently deployed bytes reproduce from that commit; it does not guarantee future upgrades, and any upgrade invalidates the current verification record until re-verified.',
  },
  {
    title: 'Admin is a single cold key',
    body: 'config.admin is currently a single cold wallet; pending_admin is empty. Until it moves to a 2-of-3 Squads multisig, admin actions rest on the security of one private key. This is the top centralization risk to address first.',
  },
  {
    title: 'The 5% dev beneficiary is hard-coded',
    body: 'dev_beneficiary is written into the contract with no setter and cannot be changed after deployment. It is not a mutable parameter, but it is also not a zero-privilege role: the beneficiary still receives the 5% mother reservation on its release schedule.',
  },
  {
    title: 'Dividends are claim-based',
    body: 'Holder dividends accrue first and are claimed later by holders/executors; they are not pushed automatically per trade. Ops can only bind, buy back, and add liquidity; it cannot pull LP principal. Unclaimed dividends are not distributed automatically.',
  },
  {
    title: 'Thin liquidity, MEV and contract risk',
    body: 'There is no pool during the curve, and depth is thin right after migration; sandwiching / arbitrage cannot be eliminated; an unaudited contract may still contain unknown bugs. Passing a worst-case simulation never means every real market condition will succeed.',
  },
  {
    title: 'Mother token is not launched yet',
    body: 'This mainnet release follows child-first: the planned mother is precommitted but its mint account does not exist yet; only child launches are open. The mother-specific whitelist PDAs do not exist yet and must be created and signed by cold wallet 1 as admin before a mother launch.',
  },
  {
    title: 'Nothing executes automatically on-chain',
    body: 'Dead-pool checkpoints, announcement, reclamation, dividend claims, and developer-share releases all need a transaction from someone (keeper, creator, holder, or any payer). If checkpoints lapse or nobody calls, time windows do not advance by themselves.',
  },
  {
    title: 'A passing simulation is not a guarantee',
    body: 'Transaction simulation covers only the on-chain state and worst-case fixture at that moment. Real launches also depend on price, slippage, network congestion, wallet behavior, and account state changes. A passing simulation is not a promise of transaction outcome or investment return.',
  },
  {
    title: 'Program address keeps the fairMPL prefix',
    body: 'The brand is now Vaul, but the mainnet program ID is still fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f. Always use the full address published on this page and the official site; do not judge authenticity by an address prefix or a third-party display name.',
  },
];

const ZH_GROUPS: Array<[string, string, string]> = [
  ['配置、白名单与开关', '13', 'initialize_config, allow_curve, allow_damm, allow_damm_vesting, allow_exit, set_curve_active, set_damm_active, set_damm_vesting_flags, set_exit_active, set_ops, set_ops_owner, set_dividend_authority, set_paused'],
  ['管理权两步移交', '2', 'propose_admin, accept_admin'],
  ['子币发行', '3', 'create_child_token, create_child_token_v2, create_child_token_v3'],
  ['母币生命周期', '4', 'precommit_mother_mint, create_mother_mint, retire_old_mother_and_relaunch, harvest_dev_vesting'],
  ['池子、迁移与绑定', '4', 'bind_pool, bind_pool_vesting, add_liquidity_vault, close_round'],
  ['死池回收', '3', 'check_dead_pool, announce_dead_pool, reclaim_dead_pool'],
  ['费用、分红、回购与金库', '8', 'split_child_fees, split_mother_fees, claim_curve_fees, claim_pool_fee, claim_dividend, create_dividend_round, burn_buyback, sweep_ops_vault'],
  ['清理与退役', '2', 'drain_legacy_vaults, retire_token'],
];

const EN_GROUPS: Array<[string, string, string]> = [
  ['Configuration, whitelists, switches', '13', 'initialize_config, allow_curve, allow_damm, allow_damm_vesting, allow_exit, set_curve_active, set_damm_active, set_damm_vesting_flags, set_exit_active, set_ops, set_ops_owner, set_dividend_authority, set_paused'],
  ['Two-step admin handoff', '2', 'propose_admin, accept_admin'],
  ['Child issuance', '3', 'create_child_token, create_child_token_v2, create_child_token_v3'],
  ['Mother lifecycle', '4', 'precommit_mother_mint, create_mother_mint, retire_old_mother_and_relaunch, harvest_dev_vesting'],
  ['Pools, migration, binding', '4', 'bind_pool, bind_pool_vesting, add_liquidity_vault, close_round'],
  ['Dead-pool reclamation', '3', 'check_dead_pool, announce_dead_pool, reclaim_dead_pool'],
  ['Fees, dividends, buybacks, vaults', '8', 'split_child_fees, split_mother_fees, claim_curve_fees, claim_pool_fee, claim_dividend, create_dividend_round, burn_buyback, sweep_ops_vault'],
  ['Cleanup and retirement', '2', 'drain_legacy_vaults, retire_token'],
];

const ZH_EVIDENCE_CHAIN: Array<[string, string, string, string]> = [
  ['1. 账户头', 'ProgramData / config / 白名单账户', '账户归属、权限、paused 与预登记状态', '不证明链上字节能否由源码复现'],
  ['2. 字节码回读', 'ProgramData data[45..] 的长度与 SHA-256', '链上字节与发布产物逐字节一致', '不直接证明源码与字节的对应关系'],
  ['3. 可验证构建', 'verification PDA、commit、build args、slot', '公开源码在指定构建工具链下可复现当前字节', '依赖验证工具与构建环境的可信假设'],
  ['4. 交易模拟与签后体积', '主网只读模拟 + Phantom 签后重模拟', '当前状态下最坏 fixture 可执行且不超过 1232 B', '不保证未来状态、真实资金或所有市场条件'],
];

const EN_EVIDENCE_CHAIN: Array<[string, string, string, string]> = [
  ['1. Account headers', 'ProgramData / config / whitelist accounts', 'Ownership, authority, paused flag, precommit state', 'Does not prove bytecode is reproducible from source'],
  ['2. Bytecode readback', 'Length and SHA-256 of ProgramData data[45..]', 'On-chain bytes match the release artifact byte for byte', 'Does not by itself tie source to bytes'],
  ['3. Verifiable build', 'verification PDA, commit, build args, slot', 'Public source reproduces current bytes under the named toolchain', 'Relies on trusting the verification tool and build environment'],
  ['4. Simulation and signed size', 'Read-only mainnet simulation + post-sign Phantom re-simulation', 'Worst-case fixture executes under current state and fits 1232 B', 'No guarantee for future state, real funds, or all market conditions'],
];

const ZH_PARAMS: Array<[string, string]> = [
  ['程序 ID', 'fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f'],
  ['ProgramData', 'HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS'],
  ['upgrade authority / config.admin', '9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb（冷钱包 1，单签）'],
  ['config PDA', 'x9wxnEnEGQvJ6whyivu1nqViNfM7TP1SexjzQuaG4gc'],
  ['计划母币（未创建 mint）', 'VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq'],
  ['新 DBC 子币表', '6v18WTF5tm1FVYTFcJNthm9FJ8k7fSUJvvoJLdzy7CTn'],
  ['新 DBC 母币表（预留）', 'GzoBaziUnDZrBtVcDU2XFqTYSKDuEWaZUxr8ntGTaEke'],
  ['子币 AllowedCurve', 'GsDBDsTbH4hsmBMW1DA1yWoqnUFMexHYoVzMzNbnsm1V（active）'],
  ['子币 AllowedDammVesting', '6RN5UmveaMFY3VcjZnw5qTrWpqfHUSkLsAV4ET96WLjq'],
  ['子币 AllowedDamm', 'FfBSsFXJd6KuZoDF2sN6fKCjHKejXVHHUCMtYPDFTs6u'],
  ['主网 ALT', '5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF'],
  ['MotherRelaunchReceipt', '7tPvsEfPx1Ry1hi1m87tP7G3cvktyWyf1bFxKenajpb'],
];

const EN_PARAMS: Array<[string, string]> = [
  ['Program ID', 'fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f'],
  ['ProgramData', 'HJSj1sjnHrHvPTLoEZvDdNeB3p7gsoqusEHS1XS5XbpS'],
  ['upgrade authority / config.admin', '9G94KPpvS297Fk9DgH8oi1aif2hbBkdEqutWiV6HnoCb (cold wallet 1, single key)'],
  ['config PDA', 'x9wxnEnEGQvJ6whyivu1nqViNfM7TP1SexjzQuaG4gc'],
  ['Planned mother (mint not created)', 'VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq'],
  ['New DBC child config', '6v18WTF5tm1FVYTFcJNthm9FJ8k7fSUJvvoJLdzy7CTn'],
  ['New DBC mother config (reserved)', 'GzoBaziUnDZrBtVcDU2XFqTYSKDuEWaZUxr8ntGTaEke'],
  ['Child AllowedCurve', 'GsDBDsTbH4hsmBMW1DA1yWoqnUFMexHYoVzMzNbnsm1V (active)'],
  ['Child AllowedDammVesting', '6RN5UmveaMFY3VcjZnw5qTrWpqfHUSkLsAV4ET96WLjq'],
  ['Child AllowedDamm', 'FfBSsFXJd6KuZoDF2sN6fKCjHKejXVHHUCMtYPDFTs6u'],
  ['Mainnet ALT', '5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF'],
  ['MotherRelaunchReceipt', '7tPvsEfPx1Ry1hi1m87tP7G3cvktyWyf1bFxKenajpb'],
];

const ZH_ECON: Array<[string, string, string]> = [
  ['发行门槛', '100 SOL', '旧版为 400 SOL；新版子币与母币 DBC 均按 100 SOL 配置'],
  ['子币供给切分', '74 / 26 / 0', '曲线 7.4 亿 / 迁移池 2.6 亿 / 预留 0'],
  ['母币供给切分（预留）', '70 / 25 / 5', '曲线 7 亿 / 迁移池 2.5 亿 / 开发者预留 5,000 万'],
  ['起始价（设计值）', '约 0.0000000510204 SOL/枚', '曲线起始价，实际价格由链上曲线计算'],
  ['迁移价（设计值）', '约 0.0000004 SOL/枚', '毕业迁移时的目标价格参数'],
  ['平台发币费', '0.01 SOL', '每次通过平台创建子币时收取'],
  ['子币交易费分账', '85 / 10 / 5', '创建者（或按出口模式路由）/ 销毁 / 加池'],
  ['母币费税分账', '40 / 30 / 20 / 10', '母币预留配置，待母币发行后生效'],
  ['加池参数', '每次 5 SOL', '流动性补充的固定步长'],
  ['回购上限', '单笔 5 SOL', '回购单笔上限'],
  ['分红轮规模', '20–200 SOL', '分红轮次的允许区间'],
];

const EN_ECON: Array<[string, string, string]> = [
  ['Migration threshold', '100 SOL', 'Was 400 SOL in the old version; both new child and mother DBC configs use 100 SOL'],
  ['Child supply split', '74 / 26 / 0', 'Curve 740M / migration pool 260M / reserve 0'],
  ['Mother supply split (reserved)', '70 / 25 / 5', 'Curve 700M / migration pool 250M / developer reserve 50M'],
  ['Start price (design)', '~0.0000000510204 SOL/token', 'Curve start price; actual price is computed on-chain'],
  ['Migration price (design)', '~0.0000004 SOL/token', 'Target price parameter at graduation/migration'],
  ['Platform launch fee', '0.01 SOL', 'Charged when a child token is created through the platform'],
  ['Child fee split', '85 / 10 / 5', 'Creator (or routed by exit mode) / burn / liquidity'],
  ['Mother fee split', '40 / 30 / 20 / 10', 'Reserved for the mother launch configuration'],
  ['Liquidity add step', '5 SOL per call', 'Fixed step for liquidity top-ups'],
  ['Buyback cap', '5 SOL per call', 'Per-transaction buyback cap'],
  ['Dividend round size', '20–200 SOL', 'Allowed range for a dividend round'],
];

const ZH_AUTHORITY: Array<[string, string, string, string]> = [
  ['程序升级权限', '9G94…6HnoCb（冷钱包 1）', '可替换主网程序字节码', '不受 config 参数约束；这是最高权限，当前未移交多签、未弃权'],
  ['config.admin', '同一冷钱包 1', '配置、白名单、开关、两步管理员移交、按规则创建母币', '不能改硬编码的费率、5% 份额或 dev_beneficiary；不能直接提走协议 LP 本金'],
  ['config.ops', '2p2espDeSgXsojs4Q2RTWURcWSFXPRcp5Y1cFb3icb8q', '绑定关系、用 ops_vault 回购、加池；把回购所得币交给销毁/分红库', '不能改参数，不能提 LP 本金'],
  ['ops owner / dividend authority', '8w4zDzzsGCCZgkUVDWAz98t8rMF5BYQSh1sBfftHcXoW', '运营与分红相关管理入口', '不能改费率或提 LP 本金'],
  ['创建者 / 持有人', '任意钱包', '创建子币、交易、迁移后发起分红领取；按出口模式获得手续费份额', '不能修改合约规则，也不能拿走协议 LP 本金'],
  ['Keeper / 任意 payer', '任意签名钱包', '满足条件时调用死池检查、公告、回收、分红领取、份额释放', '不能绕过链上条件；链上不会自动执行，需要有人发交易'],
];

const EN_AUTHORITY: Array<[string, string, string, string]> = [
  ['Program upgrade authority', '9G94…6HnoCb (cold wallet 1)', 'Replace mainnet program bytecode', 'Not constrained by config parameters; top authority, not yet a multisig and not revoked'],
  ['config.admin', 'Same cold wallet 1', 'Configuration, whitelists, switches, two-step admin handoff, rule-bound mother creation', 'Cannot change hard-coded fee rates, the 5% share, or dev_beneficiary; cannot directly pull protocol LP principal'],
  ['config.ops', '2p2espDeSgXsojs4Q2RTWURcWSFXPRcp5Y1cFb3icb8q', 'Bind relationships, buy back from ops_vault, add liquidity; route bought tokens to burn/dividend vaults', 'Cannot change parameters or pull LP principal'],
  ['ops owner / dividend authority', '8w4zDzzsGCCZgkUVDWAz98t8rMF5BYQSh1sBfftHcXoW', 'Operations and dividend-related management entrypoints', 'Cannot change fees or pull LP principal'],
  ['Creators / holders', 'Any wallet', 'Create child tokens, trade, claim dividends after migration; receive fee share by exit mode', 'Cannot change contract rules or take protocol LP principal'],
  ['Keeper / any payer', 'Any signer wallet', 'Call dead-pool checkpoints, announcement, reclamation, dividend claims, and share release when conditions are met', 'Cannot bypass on-chain conditions; nothing executes automatically without a transaction'],
];

const ZH_DEAD_POOL: Array<[string, string]> = [
  ['适用范围', '仅子币、仅协议自身 LP 仓位；外部 LP 不动。'],
  ['触发条件', '池内 base 占当前供应量 ≥ 85%（不是“小于 85%”）；大量筹码回到池中、外部流通低于 15% 时才进入观察期。'],
  ['检查点', 'check_dead_pool 每次都必须满足 ≥ 85%，相邻检查间隔不得超过 1 小时，连续观察满 7 天。'],
  ['资格锁定', '连续有效检查满 7 天后写入 qualified_at；资格一旦写入不可撤销。'],
  ['公告', '任意人可调用 announce_dead_pool 发布不可撤销公告；公告满 7 天后才可回收。'],
  ['回收', '公告满 7 天后任意人可调用 reclaim_dead_pool；回收前要求 LP vesting 已成熟（vested_liquidity = 0、permanent_locked_liquidity = 0、unlocked_liquidity > 0）。'],
  ['LP 本金分账', '按 4 / 3 / 2 / 1 进入 burn / dividend / liq / ops 金库（尾差归 ops）；不进创建者钱包。'],
  ['创建者所得', '创建者只拿交易费中的 85% 份额，不拿回 LP 本金；外部 LP 不受影响。'],
  ['自动执行', '链上不会自动推进；检查点断档（超过 1 小时）或比例跌破 85% 会重新起算，需要 keeper 或任何人按时发交易。'],
];

const EN_DEAD_POOL: Array<[string, string]> = [
  ['Scope', 'Child tokens only, and only protocol-owned LP positions; external LPs are untouched.'],
  ['Trigger', 'Pool base must be at least 85% of current supply (not “less than 85%”); observation begins only when most supply returns to the pool and external float falls below 15%.'],
  ['Checkpoints', 'Every check_dead_pool call must still satisfy ≥ 85%, with adjacent checks no more than 1 hour apart, continuously for 7 days.'],
  ['Qualification', 'After 7 days of valid consecutive checks, qualified_at is written; once written, qualification is irrevocable.'],
  ['Announcement', 'Anyone can call announce_dead_pool to publish an irrevocable announcement; reclamation is allowed only after 7 more days.'],
  ['Reclamation', 'After the 7-day announcement window, anyone can call reclaim_dead_pool. LP vesting must be mature first (vested_liquidity = 0, permanent_locked_liquidity = 0, unlocked_liquidity > 0).'],
  ['LP principal split', 'Principal is split 4 / 3 / 2 / 1 into burn / dividend / liq / ops vaults (remainder to ops); none goes to the creator wallet.'],
  ['Creator proceeds', 'The creator receives only the 85% fee share, never LP principal; external LPs are unaffected.'],
  ['Automatic execution', 'Nothing advances by itself on-chain; a checkpoint gap (over 1 hour) or a drop below 85% resets the clock, so a keeper or anyone must send transactions on time.'],
];

const ZH_MOTHER: Array<[string, string]> = [
  ['释放时钟起点', '母币曲线毕业并完成迁移、调用 bind_pool 写入 config.mother_created_at 时启动；当前 mother_created_at = 0，尚未启动。'],
  ['cliff', '180 天 cliff，期间释放 0。'],
  ['线性释放', 'cliff 后每 30 天释放 10%，共 10 期。'],
  ['完全释放', '第 480 天释放完 100%。'],
  ['受益人', 'dev_beneficiary = 2SmRFkhM7MenpM18xLxWtuBgziFKoFBE2ddS61U3te9e；config 初始化时写定，无 setter。'],
  ['预留金库', 'devVault = D4TodMoNYJkdT3bsyuph9zUBtobeUaWja9eDpbpJnp6J。'],
  ['调用方式', 'harvest_dev_vesting 的 payer 为 Signer，可由任何人代付；beneficiary_ata 使用 init_if_needed。'],
  ['接收钱包准备', '无需提前买入 VAUL；也不需要向 devVault 转 SOL 做手续费（devVault 没有普通提款入口）。payer 需自备约 0.01–0.02 SOL 交易费缓冲及约 0.00204 SOL 的 ATA 租金。'],
];

const EN_MOTHER: Array<[string, string]> = [
  ['Release clock start', 'Starts when the mother curve graduates, migration completes, and bind_pool writes config.mother_created_at; currently mother_created_at = 0, so the clock has not started.'],
  ['Cliff', '180-day cliff with 0 released during the cliff.'],
  ['Linear release', 'After the cliff, 10% is released every 30 days for 10 periods.'],
  ['Fully released', '100% released on day 480.'],
  ['Beneficiary', 'dev_beneficiary = 2SmRFkhM7MenpM18xLxWtuBgziFKoFBE2ddS61U3te9e; written at config initialization with no setter.'],
  ['Reserve vault', 'devVault = D4TodMoNYJkdT3bsyuph9zUBtobeUaWja9eDpbpJnp6J.'],
  ['Call pattern', 'harvest_dev_vesting takes a Signer payer, so anyone can pay on the beneficiary’s behalf; beneficiary_ata uses init_if_needed.'],
  ['Receiver wallet prep', 'No need to buy VAUL in advance, and no need to send SOL to devVault for fees (devVault has no ordinary withdrawal entrypoint). The payer should hold roughly 0.01–0.02 SOL for transaction fee headroom plus about 0.00204 SOL for ATA rent.'],
];

const ZH_EXITS: Array<[string, string, string]> = [
  ['0 — Creator', '85% 归创建者', '10% 销毁、5% 加池'],
  ['1 — MotherLiquidity', '85% 份额按母币流动性路径路由，额外 5% 进入 liq_vault', '10% 销毁；最终以 split_child_fees 与链上常量为准'],
  ['2 — External', '85% 归指定外部地址', '10% 销毁、5% 加池'],
];

const EN_EXITS: Array<[string, string, string]> = [
  ['0 — Creator', '85% goes to the creator', '10% burn, 5% liquidity'],
  ['1 — MotherLiquidity', 'The 85% share is routed via the mother-liquidity path, with an additional 5% into liq_vault', '10% burn; final split follows split_child_fees and on-chain constants'],
  ['2 — External', '85% goes to the configured external address', '10% burn, 5% liquidity'],
];

const ZH_GLOSSARY: Array<[string, string]> = [
  ['ProgramData', 'Solana 可升级程序存放字节码与升级权限的链上账户；本页程序对应 HJSj…XbpS。'],
  ['upgrade authority', 'ProgramData 头中记录的权限地址，可签署新版本部署；当前为冷钱包 1。'],
  ['可验证构建（solana-verify）', '把公开源码在可复现环境中重新构建，并将构建哈希写入链上 PDA 的流程。'],
  ['PDA', 'Program Derived Address，由程序 ID 与种子确定性派生的账户地址，没有对应私钥。'],
  ['ALT', 'Address Lookup Table，v0 交易通过查表把 32 字节地址压缩成 1 字节索引，用于控制交易体积。'],
  ['DBC', 'Dynamic Bonding Curve，动态联合曲线；本页指子币与母币的曲线 / 迁移配置表。'],
  ['CU', 'Compute Unit，Solana 交易的计量单位；模拟输出中的 CU 表示执行消耗。'],
  ['lamports', 'SOL 的最小单位，1 SOL = 1,000,000,000 lamports。'],
  ['rent-exempt', '账户余额达到租金豁免门槛时不会被网络扣租或回收。'],
  ['claim-based', '先记账、后由持有人或执行者主动发起领取的分配方式，不是自动推送。'],
];

const EN_GLOSSARY: Array<[string, string]> = [
  ['ProgramData', 'On-chain account holding an upgradeable Solana program’s bytecode and upgrade authority; here HJSj…XbpS.'],
  ['upgrade authority', 'Authority address recorded in the ProgramData header that can sign a new deployment; currently cold wallet 1.'],
  ['Verifiable build (solana-verify)', 'Process that rebuilds public source in a reproducible environment and writes the build hash to an on-chain PDA.'],
  ['PDA', 'Program Derived Address: a deterministic address derived from a program ID and seeds, with no private key.'],
  ['ALT', 'Address Lookup Table: v0 transactions compress 32-byte addresses into 1-byte indexes via a table to control size.'],
  ['DBC', 'Dynamic Bonding Curve; here the child and mother curve/migration configuration accounts.'],
  ['CU', 'Compute Unit, the Solana transaction metering unit; CU in simulation output is execution consumption.'],
  ['lamports', 'Smallest unit of SOL; 1 SOL = 1,000,000,000 lamports.'],
  ['rent-exempt', 'An account funded at or above the rent-exempt minimum is not charged rent or reclaimed by the network.'],
  ['claim-based', 'Accrue first, then let the holder or an executor actively claim; funds are not pushed automatically.'],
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

function FourColTable({ head, rows }: { head: [string, string, string, string]; rows: Array<[string, string, string, string]> }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-black/10">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="bg-black/[0.03] text-black/45">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-black/10 align-top">
              {row.map((cell, j) => (
                <td key={j} className={`px-3 py-2.5 leading-5 ${j === 0 ? 'font-medium text-black/80' : 'text-black/65'}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ThreeColTable({ head, rows, monoLast = false }: { head: [string, string, string]; rows: Array<[string, string, string]>; monoLast?: boolean }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-black/10">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="bg-black/[0.03] text-black/45">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-black/10 align-top">
              <td className="w-24 px-3 py-2.5 font-medium leading-5 text-black/80">{row[0]}</td>
              <td className={`px-3 py-2.5 leading-5 text-black/70 ${monoLast ? 'font-mono text-[11px]' : ''}`}>{row[1]}</td>
              <td className="px-3 py-2.5 leading-5 text-black/65">{row[2]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TwoColTable({ rows, head }: { rows: Array<[string, string]>; head: [string, string] }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-black/10">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="bg-black/[0.03] text-black/45">
          <tr>
            <th className="w-40 px-3 py-2 font-medium">{head[0]}</th>
            <th className="px-3 py-2 font-medium">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-t border-black/10 align-top">
              <td className="px-3 py-2.5 font-medium leading-5 text-black/80">{k}</td>
              <td className="px-3 py-2.5 leading-5 text-black/65">{v}</td>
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
  const details = zh ? ZH_DETAILS : EN_DETAILS;
  const limits = zh ? ZH_LIMITS : EN_LIMITS;
  const groups = zh ? ZH_GROUPS : EN_GROUPS;
  const chain = zh ? ZH_EVIDENCE_CHAIN : EN_EVIDENCE_CHAIN;
  const params = zh ? ZH_PARAMS : EN_PARAMS;
  const econ = zh ? ZH_ECON : EN_ECON;
  const authority = zh ? ZH_AUTHORITY : EN_AUTHORITY;
  const deadPool = zh ? ZH_DEAD_POOL : EN_DEAD_POOL;
  const mother = zh ? ZH_MOTHER : EN_MOTHER;
  const exits = zh ? ZH_EXITS : EN_EXITS;
  const glossary = zh ? ZH_GLOSSARY : EN_GLOSSARY;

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
        <a className="font-medium text-purple-700 underline underline-offset-2" href="https://vaul.one/audit.pdf?v=20261231c" target="_blank" rel="noreferrer">
          {zh ? '下载本页 PDF（中文）' : 'Download this page PDF (ZH)'}
        </a>
        <a className="font-medium text-purple-700 underline underline-offset-2" href="https://vaul.one/audit-en.pdf?v=20261231c" target="_blank" rel="noreferrer">
          {zh ? '下载英文 PDF' : 'Download PDF (EN)'}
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

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '执行摘要' : 'Executive summary'}</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-black/70">
        {(zh
          ? [
              '主网程序 fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f 当前部署的 ELF 为 1,183,576 字节，SHA-256 为 a34e2056…bb04；ProgramData、lastDeploySlot 与 solana-verify PDA 指向同一次部署（slot 488,007,635）。',
              '当前版本共有 39 条可调用指令，覆盖配置与白名单、子币发行、先子后母、迁移绑定、费用分账、分红与子币协议 LP 死池回收。',
              'upgrade authority 与 config.admin 仍是冷钱包 1 单签（9G94…6HnoCb）；未移交多签，也未弃权。任何后续升级都会使当前验证记录过期。',
              '发行状态：paused = false；子币发射开放；计划母币 VAULww9…pLgq 已预登记但 mint 尚未创建；母币专用白名单尚未建立。',
              'A01–A15 共 15 项只读核验全部 PASS；主网交易模拟覆盖无首买与 0.01 SOL 首买两条最坏路径，签后最大 1035 B，距 1232 B 上限余 197 B。',
            ]
          : [
              'The current mainnet ELF for fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f is 1,183,576 bytes with SHA-256 a34e2056…bb04; ProgramData, lastDeploySlot, and the solana-verify PDA all point to the same deployment (slot 488,007,635).',
              'This version exposes 39 callable instructions covering configuration and whitelists, child issuance, child-first mother precommitment, migration binding, fee splits, dividends, and child protocol-LP dead-pool reclamation.',
              'upgrade authority and config.admin are still the single cold wallet 1 (9G94…6HnoCb); there is no multisig handoff and no revocation. Any future upgrade invalidates this verification record.',
              'Issuance status: paused = false; child launches are open; planned mother VAULww9…pLgq is precommitted but its mint does not exist; mother-specific whitelists are not created yet.',
              'All 15 read-only checks A01–A15 PASS; mainnet simulation covers no-buy and 0.01 SOL first-buy worst cases, with at most 1035 B signed and 197 B headroom to the 1232 B limit.',
            ]
        ).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '1. 证据链与核验方法' : '1. Evidence chain and verification method'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '本页把“可复核”拆成四层证据。每一层只回答它能回答的问题，不能越层推断；读者可以按编号逐层复核，也可以只检查自己关心的那一层。'
          : 'This page separates “verifiable” into four evidence layers. Each layer answers only the question it can answer, and none should be stretched beyond that; readers can verify layer by layer or check only the layer they care about.'}
      </p>
      <FourColTable
        head={zh ? ['证据层', '读取对象', '能证明什么', '不能证明什么'] : ['Evidence layer', 'What is read', 'What it proves', 'What it does not prove']}
        rows={chain}
      />
      <p className="mt-3 text-xs leading-6 text-black/55">
        {zh
          ? '核验口径：A01–A15 均为 2026-12-31 对主网账户与交易的只读检查，不涉及签名或状态修改。ELF 逐字节回读、ProgramData 账户头与 solana-verify PDA 的 Deployed Slot 三者一致；交易模拟以最坏参数 32/10/uri48 覆盖无首买与 0.01 SOL 首买两条路径，并以 Phantom 实际签名后的字节数作为体积门槛；ALT 余量按链上 256 槽与已用地址核对。'
          : 'Scope: A01–A15 are read-only checks of mainnet accounts and transactions made on 2026-12-31; they do not sign or change state. The byte-for-byte ELF readback, the ProgramData header, and the solana-verify PDA deployed slot agree. Simulations use the worst-case 32/10/uri48 parameters for both the no-buy and the 0.01 SOL first-buy paths, and transaction-size acceptance uses the actual post-signature bytes from Phantom. ALT headroom is checked against the on-chain 256-slot table and used addresses.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '2. 主网只读核验结果（15 / 15 PASS）' : '2. Mainnet read-only checks (15 / 15 PASS)'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '以下结果于 2026-12-31 直接从主网 RPC 读取；未发送交易，未修改链上状态。汇总表给出结论，随后逐项列出读取到的值、判定依据与复核方法。'
          : 'The results below were read directly from mainnet RPC on 2026-12-31; no transaction was sent and no on-chain state was changed. The summary table gives the verdict; each item below lists the observed value, decision basis, and how to re-check.'}
      </p>
      <CheckTable rows={checks} />
      <div className="mt-5 space-y-3">
        {details.map((d) => (
          <div key={d.id} className="rounded-xl border border-black/10 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-black/35">{d.id}</span>
                <span className="text-sm font-semibold leading-6 text-black">{d.title}</span>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-emerald-700">PASS</span>
            </div>
            <div className="mt-2 space-y-1 text-xs leading-6 text-black/65">
              <p><span className="font-medium text-black/80">{zh ? '读取结果：' : 'Observed: '}</span>{d.observed}</p>
              <p><span className="font-medium text-black/80">{zh ? '判定依据：' : 'Basis: '}</span>{d.basis}</p>
              <p><span className="font-medium text-black/80">{zh ? '复核方法：' : 'How to check: '}</span>{d.method}</p>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '3. 可验证构建与 solana-verify' : '3. Verifiable build and solana-verify'}</h2>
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
          ? '本次核验只以当前 ProgramData 字节、当前 slot 与上述 verification PDA 为准；升级权限仍在冷钱包 1，任何后续升级都会使当前验证记录失效并需要重新核验。solana-verify 证明的是“当前部署的字节与该 commit 及构建参数匹配”，不是“源码没有漏洞”，也不是“未来不会升级”。'
          : 'This verification relies only on the current ProgramData bytes, current slot, and the verification PDA above; the upgrade authority is still held by cold wallet 1, so any future upgrade invalidates the current record and requires re-verification. solana-verify proves that currently deployed bytes match that commit and those build args; it does not prove the source is bug-free or that no future upgrade will occur.'}
      </p>
      <p className="mt-3 text-xs leading-6 text-black/60">
        {zh
          ? '推荐的复核顺序：先核对 ProgramData 的 owner、地址与账户头；再从 data[45..] 导出 ELF，比对长度 1,183,576 B 与 SHA-256 a34e2056…bb04；随后检查 verification PDA 的 deployed_slot、commit、build args 与 program_hash；最后用公开源码在 solana-verify 兼容环境中重建，确认可复现。若任何一步不一致，应以链上当前状态为准并暂停引用旧的核验结论。'
          : 'Recommended order: first check ProgramData owner, address, and header; then export data[45..] as ELF and compare length 1,183,576 B and SHA-256 a34e2056…bb04; next check verification PDA deployed_slot, commit, build args, and program_hash; finally rebuild from public source in a solana-verify-compatible environment and confirm reproducibility. If any step disagrees, trust current on-chain state and stop citing the earlier conclusion.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '4. 指令面清单与权限边界' : '4. Instruction surface and authority boundaries'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '当前部署的 IDL 共 39 条可调用指令，按职责分为 8 组，合计 39 条。指令存在只说明调用面，不等于任何人都能调用；权限、状态条件与签名约束由合约和 config 共同决定。'
          : 'The deployed IDL exposes 39 callable instructions across 8 responsibility groups (39 total). Having an instruction only describes the call surface; it does not mean anyone can call it. Permissions, state preconditions, and signer constraints are enforced by the program and config.'}
      </p>
      <ThreeColTable
        head={zh ? ['分组', '数量', '指令名'] : ['Group', 'Count', 'Instruction names']}
        rows={groups}
        monoLast
      />
      <p className="mt-3 text-xs leading-6 text-black/55">
        {zh
          ? '说明：create_child_token、create_child_token_v2 与 create_child_token_v3 在 IDL 中同时存在，是为了保持旧调用兼容；新发行流程使用 v3。retire_old_mother_and_relaunch、retire_token 与 drain_legacy_vaults 属于一次性清理/退役路径，不是日常发行接口。'
          : 'Note: create_child_token, create_child_token_v2, and create_child_token_v3 coexist in the IDL for backward compatibility; new launches use v3. retire_old_mother_and_relaunch, retire_token, and drain_legacy_vaults are one-time cleanup/retirement paths, not everyday issuance calls.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '5. 主网发行配置' : '5. Mainnet issuance configuration'}</h2>
      <div className="mt-3 rounded-2xl border border-black/10 bg-white px-4 py-2">
        {params.map(([k, v]) => (
          <KeyValue key={k} k={k} v={v} />
        ))}
      </div>
      <p className="mt-3 text-xs leading-6 text-black/55">
        {zh
          ? '计划母币尚未创建 mint。母币专用的两个白名单 PDA（AllowedCurve EbbZ7srrErPtAEpahE21qPxTiKBB79gqmU567857LiVT 与 AllowedDammVesting E4PUp5Ry654aooWxkZJZYk1Ca5CEcoKRWWyHkT7swCXw）当前不存在；未来发母币前需由冷钱包 1 以 admin 身份初始化/启用这两项，再签署 create_mother_mint。'
          : 'The planned mother mint has not been created. The two mother-specific whitelist PDAs (AllowedCurve EbbZ7srrErPtAEpahE21qPxTiKBB79gqmU567857LiVT and AllowedDammVesting E4PUp5Ry654aooWxkZJZYk1Ca5CEcoKRWWyHkT7swCXw) do not exist; before a mother launch, cold wallet 1 must initialize/enable them as admin and then sign create_mother_mint.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '6. 关键经济参数与可分发性' : '6. Key economic parameters and distributability'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '以下参数来自当前发行配置与合约常量，用于说明“规则写死在合约里”具体指什么。链上价格与成交结果仍由曲线与市场决定。'
          : 'The parameters below come from the current issuance configuration and contract constants, and show what “rules hard-coded in the contract” means in practice. On-chain prices and execution results are still determined by the curve and the market.'}
      </p>
      <ThreeColTable
        head={zh ? ['参数', '值', '说明'] : ['Parameter', 'Value', 'Notes']}
        rows={econ}
      />

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '7. 谁能做什么：权限矩阵' : '7. Who can do what: authority matrix'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '下表把链上角色、可做事项与不可做事项列在一起。最重要的两条是：升级权与 config.admin 仍是同一把单签冷钥；普通运营角色不能改费率、不能改 5% 份额，也不能直接提走协议 LP 本金。'
          : 'The table puts each on-chain role next to what it can and cannot do. The two most important facts: upgrade authority and config.admin are still the same single cold key; ordinary operational roles cannot change fee rates or the 5% share, and cannot directly pull protocol LP principal.'}
      </p>
      <FourColTable
        head={zh ? ['角色', '链上身份', '可以做', '不能做'] : ['Role', 'On-chain identity', 'Can do', 'Cannot do']}
        rows={authority}
      />

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '8. 子币出口模式与费用分账' : '8. Child exit modes and fee split'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '子币交易费采用 85 / 10 / 5 的基础分账，出口模式决定 85% 份额的去向。具体入账金额由 split_child_fees 按链上常量计算，以下为规则摘要。'
          : 'Child trading fees use a base 85 / 10 / 5 split; the exit mode decides where the 85% share goes. Exact amounts are calculated by split_child_fees from on-chain constants; the table summarizes the rules.'}
      </p>
      <ThreeColTable
        head={zh ? ['出口模式', '85% 份额去向', '其余分账'] : ['Exit mode', 'Where the 85% share goes', 'Other splits']}
        rows={exits}
      />
      <p className="mt-3 text-xs leading-6 text-black/55">
        {zh
          ? '平台费 0.01 SOL 在创建子币时收取。母币预留的费税分账为 40 / 30 / 20 / 10，待母币创建并发行后按母币规则生效。创建者获得的是交易费份额，不是协议 LP 本金。'
          : 'The 0.01 SOL platform fee is charged when a child token is created. The reserved mother fee split is 40 / 30 / 20 / 10 and takes effect under mother rules after the mother is created and launched. A creator receives a share of trading fees, not protocol LP principal.'}
      </p>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '9. 子币协议 LP 死池回收机制' : '9. Child protocol-LP dead-pool reclamation'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '死池回收只针对子币的协议自有 LP，目的是在绝大多数筹码回到池中、市场已无有效流通时，让协议 LP 本金按规则回到金库，而不是被创建者提走。触发比例是“池内 base 占当前供应量 ≥ 85%”，不是“小于 85%”。'
          : 'Dead-pool reclamation applies only to protocol-owned LP for child tokens. Its purpose is to return protocol LP principal to the vaults by rule when most supply has returned to the pool and little float remains, rather than letting a creator withdraw it. The threshold is pool base at least 85% of current supply, not “less than 85%”.'}
      </p>
      <TwoColTable head={zh ? ['环节', '规则'] : ['Step', 'Rule']} rows={deadPool} />

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '10. 母币 5% 预留与释放时钟' : '10. Mother 5% reserve and release clock'}</h2>
      <p className="mt-2 text-sm leading-7 text-black/65">
        {zh
          ? '5% 开发者份额不是一次性转账，也不是发币交易时立即开始释放；它由 180 天 cliff 加 10 期月度释放组成，时钟由 bind_pool 写入 config.mother_created_at 时启动。当前该值为 0，说明释放时钟尚未启动。'
          : 'The 5% developer allocation is not a lump-sum transfer and does not start releasing at the mint-creation transaction; it uses a 180-day cliff plus 10 monthly periods, and the clock starts when bind_pool writes config.mother_created_at. That value is currently 0, meaning the clock has not started.'}
      </p>
      <TwoColTable head={zh ? ['项目', '说明'] : ['Item', 'Details']} rows={mother} />

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '11. 主网交易模拟、钱包字节与 ALT 余量' : '11. Mainnet simulation, wallet bytes and ALT headroom'}</h2>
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

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '12. 已知风险与边界' : '12. Known risks and boundaries'}</h2>
      <div className="mt-3 space-y-2">
        {limits.map((item) => (
          <div key={item.title} className="flex gap-3 rounded-2xl border border-black/10 bg-white p-4">
            <Dot />
            <div>
              <div className="text-sm font-semibold text-black">{item.title}</div>
              <p className="mt-1 text-xs leading-6 text-black/65">{item.body}</p>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mt-10 text-xl font-bold text-black">{zh ? '13. 自己复核' : '13. Verify it yourself'}</h2>
      <div className="mt-3 overflow-hidden rounded-2xl border border-black/10 bg-black/[0.03] p-4 font-mono text-[11px] leading-6 text-black/75">
        <div>solana program show fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -u mainnet-beta</div>
        <div>solana-verify get-program-hash fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -u mainnet-beta</div>
        <div>solana-verify get-program-pda --program-id fairMPLfy3SzF2zXoM326YFg4K4dku3b79Nq44JJd7f -s 8unzAXKZcoA2E48GC2rs4do9Qfo1cfseHDz3g3u2RGaM</div>
        <div>{zh ? '# 当前 verify PDA：8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR' : '# Current verify PDA: 8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR'}</div>
      </div>
      <p className="mt-3 text-xs leading-6 text-black/55">
        {zh
          ? '逐项复核时，把 show 输出的 ProgramData Address、upgrade authority、Last Deployed Slot 与本页 A02 / A03 / A04 对齐；把 get-program-hash 的输出与 A08 的链上可执行哈希对齐；把浏览器中的 verification PDA 与 A09 的 commit、args 对齐。若结果与本页不一致，以链上当前状态为准。'
          : 'When re-checking, align the ProgramData Address, upgrade authority, and Last Deployed Slot from show with A02 / A03 / A04 on this page; align get-program-hash output with the executable hash in A08; align the verification PDA in the explorer with the commit and args in A09. If anything disagrees with this page, trust current on-chain state.'}
      </p>

      <div className="mt-6 rounded-2xl border border-black/10 bg-white p-4">
        <div className="text-sm font-semibold text-black">{zh ? '核验边界说明' : 'Verification boundary'}</div>
        <p className="mt-2 text-xs leading-6 text-black/60">
          {zh
            ? '本次发布核验以 Solana 链上 ProgramData 与当前 verification PDA 为准，不依赖任何历史离线锚点作为当前证据。升级权限仍在冷钱包 1 手里，因此当前状态不是“永久不可变”的终点；任何后续升级都会使当前验证记录失效并需要重新核验。'
            : 'This release verification is based on Solana ProgramData and the current verification PDA and does not rely on any historical off-chain anchor as current evidence. The upgrade authority is still held by cold wallet 1, so the current state is not a permanently immutable end state; any future upgrade invalidates the current record and requires re-verification.'}
        </p>
      </div>

      <h3 className="mt-6 text-lg font-bold text-black">{zh ? '附录：术语表' : 'Appendix: glossary'}</h3>
      <div className="mt-3 rounded-2xl border border-black/10 bg-white px-4 py-2">
        {glossary.map(([k, v]) => (
          <KeyValue key={k} k={k} v={v} mono={false} />
        ))}
      </div>
      <p className="mt-4 text-[11px] leading-5 text-black/45">
        {zh
          ? '文档版本：2026-12-31 · 数据快照：2026-12-31（UTC+8）· 范围：Vaul 主网当前部署与只读核验，不含第三方审计结论。'
          : 'Document version: 2026-12-31 · Data snapshot: 2026-12-31 (UTC+8) · Scope: current Vaul mainnet deployment and read-only verification; not a third-party audit opinion.'}
      </p>
    </>
  );
}

export default function Audit({ lang }: { lang: Lang }) {
  return (
    <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8">
      {lang === 'en' || lang === 'zh' ? (
        <AuditBody lang={lang} />
      ) : (
        <Localized lang={lang}>{AuditBody({ lang: 'en' })}</Localized>
      )}
    </main>
  );
}
