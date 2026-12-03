// 桌面演示手势（2026-12-02）：鼠标从左边缘横向拖一下触发返回。
//
// 为什么只认 pointerType === 'mouse'：真机的返回由系统手势负责（iOS 左边缘 / Android 系统返回键），
// 如果这里也接管触摸，同一次滑动会退两次。iOS Safari 的触摸也不会以 pointerType 'mouse' 上报，
// 所以这条规则天然只对桌面生效，真机像素与行为都不变。
//
// 为什么不做跟手位移：根节点一旦 transform，全仓 15 处 position:fixed 会改以它为包含块，
// 吸底栏、弹层、提示条会整体错位。这里只做「触发」，手势动画仍交给系统。
//
// 为什么排除一级页与 admin：一级页（探索/投资/我的）没有上一级，划一下会莫名跳到默认页；
// admin 是桌面后台，左边缘拖动可能是选中文本或拖动表格列。

import { useEffect } from 'react';

const TOP_LEVEL = new Set(['events', 'projects', 'invest', 'funds', 'asset', 'profile']);
const EDGE_PX = 24;            // 起点必须在最左 24px 内
const TRIGGER_PX = 80;         // 横向位移阈值
const VERTICAL_TOLERANCE = 40; // 纵向意图超过这个值就放弃

function currentPath() {
  const raw = window.location.hash.replace(/^#/, '');
  return raw.split('/')[0].split('?')[0] || 'projects';
}

export function useEdgeBackGesture(goBack) {
  useEffect(() => {
    if (!goBack) return undefined;
    let tracking = false;
    let startX = 0;
    let startY = 0;

    const reset = () => { tracking = false; };

    const onDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (e.clientX > EDGE_PX) return;
      const path = currentPath();
      if (path === 'admin' || TOP_LEVEL.has(path)) return;
      tracking = true;
      startX = e.clientX;
      startY = e.clientY;
      // 边缘按下时不进入文字选择，否则拖拽会拉出一片选中文本
      e.preventDefault();
    };

    const onMove = (e) => {
      if (!tracking) return;
      // 按键已在别处松开（拖出窗口）时收尾，避免 tracking 卡住
      if (e.buttons === 0) { reset(); return; }
      if (Math.abs(e.clientY - startY) > VERTICAL_TOLERANCE) reset();
    };

    const onUp = (e) => {
      if (!tracking) return;
      reset();
      const dx = e.clientX - startX;
      const dy = Math.abs(e.clientY - startY);
      if (dx >= TRIGGER_PX && dx > dy * 1.5) goBack();
    };

    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', reset);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', reset);
    };
  }, [goBack]);
}
