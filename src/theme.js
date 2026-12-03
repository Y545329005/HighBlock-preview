// 主题切换（2026-11-30 演示）：默认皮肤与「HighBlock 深蓝」双主题对照。
// 仅 token 层覆盖（styles.css :root[data-theme='hk']），默认主题零触碰；
// 金色 #c4a465 回归仅为演示选项，不构成对 2026-09-14「金色退场」决策的变更。
// 切换入口：我的 → 设置 → 外观设置。持久化键 zhifu-theme（已加入 DEMO_KEEP_KEYS，
// 与 zhifu-lang 同待遇——外观偏好不属于业务数据）。
const THEME_KEY = 'zhifu-theme';

export function getTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'hk' ? 'hk' : 'default';
  } catch {
    return 'default';
  }
}

export function applyTheme(code) {
  const root = document.documentElement;
  if (code === 'hk') root.setAttribute('data-theme', 'hk');
  else root.removeAttribute('data-theme');
}

export function setTheme(code) {
  try {
    localStorage.setItem(THEME_KEY, code);
  } catch {
    // 存储不可用（隐私模式等）时主题仍当次生效，不中断交互
  }
  applyTheme(code);
}

// main.jsx 启动时调用：React 渲染前应用，避免闪肤
export function initTheme() {
  applyTheme(getTheme());
}
