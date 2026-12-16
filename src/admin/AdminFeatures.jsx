import { useState } from 'react';
import { FEATURES, FEATURE_STATE, featureState, featureStateInfo } from '../mock/features';
import {
  featureOverrides, featureStoreConfig, setFeatureFlag, setStoreSafeAllHidden,
} from '../mock/data';
// 功能开关（2026-12-10 建；2026-12-16 能力开关收口）
//
// 口径：所有功能先按「能上线」建设；后台只决定它现在是上线、即将开放还是隐藏。
// 三态含义：
//   live   —— 入口与动作都正常；
//   locked —— 入口保留，点进去是「即将上线」说明页（对外「即将开放」信号）；
//   hidden —— 连入口都不展示，深链按功能声明的 redirectTo 兜底，数据层动作拒绝。
// 牌照类能力（licenseGated）额外规则：
//   1. 顶部「上架兜底」一键把全部牌照类能力收成 hidden（覆盖单功能设置，关闭后恢复）；
//   2. 依赖降级：依赖的基础能力未上线时自动降到同档/更低，单功能设置写的是原始覆盖层。
// 默认值仍在 mock/features.js；本页写 featureOverrides / featureStoreConfig，快照持久化。
const STATE_META = [
  { key: FEATURE_STATE.LIVE, label: '上线' },
  { key: FEATURE_STATE.LOCKED, label: '即将开放' },
  { key: FEATURE_STATE.HIDDEN, label: '隐藏' },
];
const labelOf = (state) => STATE_META.find((s) => s.key === state)?.label || state;
export default function AdminFeatures({ admin }) {
  const [, setTick] = useState(0);
  const [notice, setNotice] = useState('');
  const operator = admin?.name || '系统管理员';
  const rows = Object.entries(FEATURES);
  const storeSafe = featureStoreConfig.storeSafeAllHidden;
  const refresh = () => {
    setTick((n) => n + 1);
    // 同一 hash 下通知 App 重算一次后台壳层：切换隐藏 convert 时侧边栏菜单同步收口
    try { window.dispatchEvent(new Event('hashchange')); } catch (e) { /* 非浏览器环境忽略 */ }
  };
  const change = (key, state) => {
    const res = setFeatureFlag(key, state, operator);
    if (res.ok) {
      setNotice('');
      refresh();
    } else {
      setNotice(res.error || '保存失败');
    }
  };
  const toggleStoreSafe = () => {
    const res = setStoreSafeAllHidden(!storeSafe, operator);
    if (res.ok) {
      setNotice('');
      refresh();
    }
  };
  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>功能开关</h1>
        <span className="admin-header-summary">
          {rows.length} 个功能 · 改动立即生效并记入审计日志
        </span>
      </div>
      <div className="admin-form-section admin-store-safe">
        <div className="admin-form-section-title">上架兜底：牌照类功能一键全隐藏</div>
        <div className="admin-form-section-body">
          <p className="admin-form-hint">
            开启后用户端所有牌照类功能（数字资产 / 数法转换 / 数币法币通道 / 钱包）一律按「隐藏」生效：
            入口不渲染、深链收口、动作拒绝，覆盖下方各功能设置；关闭后恢复下方设置。
            用于提交应用市场审核或牌照状态变化时的统一收口。
          </p>
          <div className="admin-store-safe-row">
            <span className={`admin-store-safe-state${storeSafe ? ' is-on' : ''}`}>
              {storeSafe ? '已开启：全部牌照类功能已隐藏' : '未开启：按下方各功能设置生效'}
            </span>
            <button
              type="button"
              className={`admin-store-safe-btn${storeSafe ? ' is-on' : ''}`}
              onClick={toggleStoreSafe}
            >
              {storeSafe ? '关闭上架兜底（恢复各功能设置）' : '一键全隐藏牌照类功能'}
            </button>
          </div>
        </div>
      </div>
      {notice ? <div className="admin-feature-notice" role="alert">{notice}</div> : null}
      <div className="admin-form-section">
        <div className="admin-form-section-title">状态说明</div>
        <div className="admin-form-section-body">
          <p className="admin-form-hint">
            上线 = 入口与动作正常；即将开放 = 入口保留、点进去是功能说明页；隐藏 = 不展示入口，深链按功能声明的落点兜底。
            默认值来自代码；这里的覆盖层写进本地快照，恢复默认需清空覆盖（当前为演示环境）。
            牌照类功能存在依赖关系（数法转换 / 数币法币通道 依赖 数字资产）：基础功能未上线时依赖项自动降级。
          </p>
        </div>
      </div>
      <div className="admin-form-section">
        <div className="admin-form-section-title">全部功能</div>
        <div className="admin-form-section-body">
          {rows.map(([key, meta]) => {
            const info = featureStateInfo(key);
            const state = info.state;
            const overridden = Object.prototype.hasOwnProperty.call(featureOverrides, key);
            const rawOverride = featureOverrides[key];
            const storeLocked = !!meta.licenseGated && storeSafe;
            const missingDep = (meta.requires || []).find((dep) => featureState(dep) !== FEATURE_STATE.LIVE);
            const depReason = info.reason && info.reason.startsWith('dep:')
              ? FEATURES[info.reason.slice(4)]?.title || info.reason.slice(4)
              : '';
            return (
              <div className="admin-feature-row" key={key}>
                <div className="admin-feature-main">
                  <div className="admin-feature-name">
                    {meta.title || key}
                    {meta.licenseGated ? <span className="admin-feature-tag is-license">牌照类</span> : null}
                    {meta.licenseGated && meta.requires?.length ? (
                      <span className="admin-feature-tag">依赖 {meta.requires.map((d) => FEATURES[d]?.title || d).join(' / ')}</span>
                    ) : null}
                    {overridden ? <span className="admin-feature-tag">已覆盖</span> : null}
                  </div>
                  <div className="admin-feature-key">
                    {key}
                    {meta.note ? ` · ${meta.note}` : ''}
                  </div>
                  {info.reason === 'store-safe' ? (
                    <div className="admin-feature-effective">
                      有效状态：隐藏（上架兜底开启中，覆盖下方设置）
                    </div>
                  ) : depReason ? (
                    <div className="admin-feature-effective">
                      有效状态：{labelOf(state)}（依赖「{depReason}」未上线，已自动降级
                      {rawOverride ? `；单功能覆盖为「${labelOf(rawOverride)}」` : ''}）
                    </div>
                  ) : null}
                  {!storeLocked && missingDep && state !== FEATURE_STATE.LIVE ? (
                    <div className="admin-feature-effective">
                      依赖「{FEATURES[missingDep]?.title || missingDep}」未上线，不能设为上线
                    </div>
                  ) : null}
                </div>
                <div className="admin-feature-state" role="group" aria-label={`${meta.title || key} 状态`}>
                  {STATE_META.map((s) => {
                    const disabled = storeLocked
                      || (s.key === FEATURE_STATE.LIVE && !!missingDep);
                    const title = storeLocked
                      ? '上架兜底开启中：先关闭上架兜底再调整'
                      : (s.key === FEATURE_STATE.LIVE && missingDep)
                        ? `依赖「${FEATURES[missingDep]?.title || missingDep}」未上线，不能设为上线`
                        : undefined;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        className={state === s.key ? 'is-on' : ''}
                        aria-pressed={state === s.key}
                        disabled={disabled}
                        title={title}
                        onClick={() => change(key, s.key)}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
