// 服务切换浮层（2026-12-02）：探索页服务 chip 与资产页「数字资产」格共用同一入口。
// 两个入口不各自维护弹层状态——否则同一份同意记录会出现两种读法。
// 模块级 store（仿 shell/discover.js），不写 localStorage：弹层开合是浏览位置，不是业务数据。

import { useSyncExternalStore } from 'react';

let state = { open: false, gateOpen: false };
const listeners = new Set();

function emit(next) {
  state = next;
  listeners.forEach(fn => fn());
}

export function openServiceSwitch() {
  emit({ ...state, open: true });
}

export function closeServiceSwitch() {
  emit({ ...state, open: false });
}

// 目录 → 确认页：不叠第二个弹层，目录先收起
export function openServiceGate() {
  emit({ open: false, gateOpen: true });
}

export function closeServiceGate() {
  emit({ ...state, gateOpen: false });
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getSnapshot() {
  return state;
}

export function useServiceSwitch() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
