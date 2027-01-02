'use client';

import type { Lang } from '@/lib/i18n';
import { tx } from '@/lib/tx';

const COPY = {
  zh: {
    mother: 'VAUL 母币尚未发射',
    child: '子币发行平台已开放',
    hint: '当前仅开放子币发射；母币发射时间以后续公告为准。',
  },
  en: {
    mother: 'VAUL mother token not launched yet',
    child: 'Child-token issuance is open',
    hint: 'Only child-token launches are open for now; the mother-token launch will be announced later.',
  },
} as const;

export default function LaunchCountdown({
  lang,
  variant = 'default',
}: {
  lang: Lang;
  variant?: 'default' | 'card';
}) {
  const t =
    lang === 'zh'
      ? COPY.zh
      : lang === 'en'
        ? COPY.en
        : {
            mother: tx(lang, COPY.en.mother, COPY.zh.mother),
            child: tx(lang, COPY.en.child, COPY.zh.child),
            hint: tx(lang, COPY.en.hint, COPY.zh.hint),
          };

  if (variant === 'card') {
    return (
      <div className="rounded-[11px] border border-white/10 bg-white/[0.025] px-4 py-4">
        <div className="text-[15px] font-bold leading-snug text-white">{t.mother}</div>
        <div className="mt-1.5 text-[13px] font-semibold text-[#14F195]">{t.child}</div>
        <div className="mt-2 text-[11.5px] leading-5 text-white/40">{t.hint}</div>
      </div>
    );
  }

  return (
    <div className="mt-10 flex flex-col items-center text-center">
      <div className="text-lg font-bold text-purple-700">{t.mother}</div>
      <div className="mt-1.5 text-sm font-semibold text-emerald-600">{t.child}</div>
      <p className="mt-3 max-w-xl text-xs leading-6 text-black/40">{t.hint}</p>
    </div>
  );
}
