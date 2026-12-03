import { useLang } from '../i18n';

export default function SubscriptionMilestone({ status }) {
  const { t } = useLang();
  // 2026-10-22 RO 整改：去 SPV/配额语义——文件已提交 → 客户经理跟进 → 已结束
  // 2026-12-03 修正：allocated 不再直达末步。它对应后台的「跟进中」，
  // 若进度条已走完而标签写「跟进中」，同一处会自相矛盾（旧版把 allocated 与 signed 合并成
  // 「已完成」时才有「直达末步」的必要）。现在只有 signed 到末步。
  const STEPS = [
    { key: 'submitted', label: t('文件已提交') },
    { key: 'allocated', label: t('客户经理跟进') },
    { key: 'signed', label: t('已结束') },
  ];

  if (status === 'unallocated') {
    return (
      <div className="milestone-unallocated">
        {t('本轮已结束，如有进一步意向请联系您的专属客户经理')}
      </div>
    );
  }

  const idx = STEPS.findIndex(s => s.key === status);
  // 一步一个状态：submitted=第一步 / allocated=第二步 / signed=第三步
  const currentIdx = idx >= 0 ? idx : 0;

  return (
    <div className="milestone-steps">
      {STEPS.map((s, i) => (
        <div
          key={s.key}
          className={`milestone-step ${i < currentIdx ? 'done' : i === currentIdx ? 'current' : 'todo'}`}
        >
          <div className="milestone-dot" />
          <span className="milestone-label">{s.label}</span>
        </div>
      ))}
    </div>
  );
}
