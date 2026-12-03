// 弹层滚动锁定（2026-12-02 P0-3）
//
// 为什么需要：全仓此前没有任何 body 锁定，弹层打开时手指在遮罩上滑动，
// 滚的是底下那一页（iOS 上还会带着弹层一起位移），关掉后位置已经变了。
//
// 为什么用计数而不是布尔：存在叠层——底部弹层上再开日期滚轮 / 选择器，
// 先关的那一个如果用布尔解锁，背景会在还剩一层时被提前放开。
//
// 为什么 iOS 必须 position: fixed：iOS Safari 对 body 的 overflow: hidden
// 不可靠（文档仍能滚动），只能把 body 钉住、用负 top 抵消已滚距离，关闭时还原。
//
// 已知影响：body 变成 fixed 会让 position: sticky 吸顶头的定位基准变化，
// 关闭弹层后要核对吸顶头是否回到原位（重点 #event/* 与 #project/* 两个吸顶详情页）。

import { useEffect } from 'react';

let lockCount = 0;
let savedScrollY = 0;
let savedStyle = null;

function lock() {
  if (lockCount > 0) {
    lockCount += 1;
    return;
  }
  lockCount = 1;
  const body = document.body;
  savedScrollY = window.scrollY;
  savedStyle = {
    position: body.style.position,
    top: body.style.top,
    left: body.style.left,
    right: body.style.right,
    width: body.style.width,
    overflow: body.style.overflow,
  };
  body.style.position = 'fixed';
  body.style.top = `-${savedScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overflow = 'hidden';
}

function unlock() {
  if (lockCount === 0) return;
  lockCount -= 1;
  if (lockCount > 0) return;
  const body = document.body;
  if (savedStyle) {
    body.style.position = savedStyle.position;
    body.style.top = savedStyle.top;
    body.style.left = savedStyle.left;
    body.style.right = savedStyle.right;
    body.style.width = savedStyle.width;
    body.style.overflow = savedStyle.overflow;
    savedStyle = null;
  }
  // 若关闭的同时发生了导航，App 的 hash effect 会在渲染后把页面滚到顶部，
  // 这里的还原会先执行、随后被覆盖，正是期望的先后顺序。
  window.scrollTo(0, savedScrollY);
}

export function useScrollLock(active) {
  useEffect(() => {
    if (!active) return undefined;
    lock();
    return unlock;
  }, [active]);
}
