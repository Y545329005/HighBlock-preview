// 钱包环境来路记忆（2026-12-13）
//
// 环境胶囊是两个模式之间的开关，不是页面返回键：从首页进钱包、再在钱包里切到行情，
// 点「投资」应当回到进入钱包前那一页，而不是回到钱包首页。只存内存，刷新回默认；
// 深链直入（没有来路）落首页（2026-12-15 默认落点统一为 #home）。
let entry = '#home';

export function setWalletEntry(hash) {
  entry = hash && hash !== '#' ? hash : '#home';
}

export const walletEntry = () => entry;
