import { useState } from 'react';
import { FEATURES, FEATURE_STATE, featureState } from '../mock/features';
import { featureOverrides, setFeatureFlag } from '../mock/data';

// 功能开关（2026-12-10）
//
// 口径：所有功能先按「能上线」建设；后台只决定它现在是上线、即将开放还是隐藏。
// 三个状态的含义：
//   live   —— 入口与动作都正常；
//   locked —— 入口保留，点进去是「即将开放」说明页（不是空白占位）；
//   hidden —— 连入口都不展示，深链按功能声明的 redirectTo 兜底。
// 默认值仍在 mock/features.js；本页只写 featureOverrides，快照持久化，改完立即生效。
const STATE_META = [
  { key: FEATURE_STATE.LIVE, label: '上线' },
  { key: FEATURE_STATE.LOCKED, label: '即将开放' },
  { key: FEATURE_STATE.HIDDEN, label: '隐藏' },
];

export default function AdminFeatures({ admin }) {
  const [, setTick] = useState(0);
  const operator = admin?.name || '系统管理员';
  const rows = Object.entries(FEATURES);

  const change = (key, state) => {
    const res = setFeatureFlag(key, state, operator);
    if (res.ok) setTick((n) => n + 1);
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>功能开关</h1>
        <span className="admin-header-summary">
          {rows.length} 个功能 · 改动立即生效并记入审计日志
        </span>
      </div>

      <div className="admin-form-section">
        <div className="admin-form-section-title">状态说明</div>
        <div className="admin-form-section-body">
          <p className="admin-form-hint">
            上线 = 入口与动作正常；即将开放 = 入口保留、点进去是功能说明页；隐藏 = 不展示入口，深链按功能声明的落点兜底。
            默认值来自代码；这里的覆盖层写进本地快照，恢复默认需清空覆盖（当前为演示环境）。
          </p>
        </div>
      </div>

      <div className="admin-form-section">
        <div className="admin-form-section-title">全部功能</div>
        <div className="admin-form-section-body">
          {rows.map(([key, meta]) => {
            const state = featureState(key);
            const overridden = Object.prototype.hasOwnProperty.call(featureOverrides, key);
            return (
              <div className="admin-feature-row" key={key}>
                <div className="admin-feature-main">
                  <div className="admin-feature-name">
                    {meta.title || key}
                    {overridden ? <span className="admin-feature-tag">已覆盖</span> : null}
                  </div>
                  <div className="admin-feature-key">
                    {key}
                    {meta.note ? ` · ${meta.note}` : ''}
                  </div>
                </div>
                <div className="admin-feature-state" role="group" aria-label={`${meta.title || key} 状态`}>
                  {STATE_META.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      className={state === s.key ? 'is-on' : ''}
                      aria-pressed={state === s.key}
                      onClick={() => change(key, s.key)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
