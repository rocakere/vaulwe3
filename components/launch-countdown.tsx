'use client';

import { useEffect, useState } from 'react';
import type { Lang } from '@/lib/i18n';

export const LAUNCH_UTC = Date.parse('2027-01-01T00:00:00Z');

const COPY = {
  zh: {
    label: 'VAUL Devnet 状态',
    units: ['天', '时', '分', '秒'],
    done: 'Devnet 运行中',
    hint: '官网当前运行在 Devnet；旧主网母币与子币已作废。主网 RC 已冻结（fair_core.so，858,704 B，SHA-256 bd424153…5bcb9），待主网升级后切换。',
  },
  en: {
    label: 'VAUL Devnet status',
    units: ['days', 'hrs', 'min', 'sec'],
    done: 'Devnet is live',
    hint: 'This site runs on Devnet; the previous mainnet mother and child coins are retired. The mainnet release candidate is frozen (fair_core.so, 858,704 B, SHA-256 bd424153…5bcb9) and will go live after the program upgrade.',
  },
} as const;

function parts(ms: number) {
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1_000);
  return [d, h, m, s] as const;
}

const pad = (i: number, v: number) => (i === 0 ? String(v) : String(v).padStart(2, '0'));

export default function LaunchCountdown({
  lang,
  variant = 'default',
}: {
  lang: Lang;
  variant?: 'default' | 'card';
}) {
  const t = COPY[lang] ?? COPY.zh;
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const diff = LAUNCH_UTC - Date.now();
      setLeft(diff > 0 ? diff : 0);
      if (diff > 0) timer = setTimeout(tick, 1000);
    };
    tick();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);

  const done = left !== null && left <= 0;
  const values = left === null ? null : parts(left);

  if (variant === 'card') {
    if (done) {
      return <div className="py-3 text-lg font-semibold text-[#14F195]">{t.done}</div>;
    }
    return (
      <div className="flex gap-2">
        {(values ?? ([null, null, null, null] as unknown as readonly number[])).map((v, i) => (
          <div
            key={t.units[i]}
            className="flex-1 rounded-[11px] border border-white/10 bg-white/[0.025] px-1 pb-[9px] pt-[11px] text-center"
          >
            <div className="text-[27px] font-bold leading-none tracking-[-0.03em] tabular-nums text-white">
              {v === null ? '--' : pad(i, v)}
            </div>
            <div className="mt-[7px] text-[10px] uppercase tracking-[0.12em] text-white/40">{t.units[i]}</div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-10 flex flex-col items-center">
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-purple-700">{t.label}</div>
      {done ? (
        <div className="mt-3 text-2xl font-bold text-purple-700">{t.done}</div>
      ) : (
        <div className="mt-3 flex items-end gap-3 font-mono">
          {values === null ? (
            <div className="text-4xl font-bold tabular-nums text-black/20">--</div>
          ) : (
            values.map((v, i) => (
              <div key={t.units[i]} className="text-center">
                <div className="text-4xl font-bold tabular-nums text-black md:text-5xl">{pad(i, v)}</div>
                <div className="mt-1 text-[11px] text-black/40">{t.units[i]}</div>
              </div>
            ))
          )}
        </div>
      )}
      <p className="mt-4 max-w-xl text-xs leading-6 text-black/40">{t.hint}</p>
    </div>
  );
}
