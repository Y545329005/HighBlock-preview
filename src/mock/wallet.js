// 自托管钱包演示数据（2026-12-10）
//
// 定位：给托管团队独立项目组看的体验稿，不接任何外部系统。
// 硬约束：助记词、私钥、钱包密码只存在本模块内存里，不写 localStorage、不进快照。
// 刷新页面即回到种子数据；演示重置不需要额外处理。
// 数据只覆盖界面分支（多钱包 / 未备份 / 白名单 / AML 三档 / 交易三态），不做真实密码学。
import { useSyncExternalStore } from 'react';

// 计价口径（2026-12-13）：加密资产的原生报价是 USD，钱包以 USD 为主；
// HKD 只做副行折算（固定演示汇率），不再反向派生价格。
export const HKD_PER_USD = 7.8;

export const COINS = [
  { code: 'BTC', name: 'Bitcoin', chain: 'BTC', glyph: '₿', color: '#F7931A', priceUSD: 66800, change: 1.24 },
  { code: 'ETH', name: 'Ethereum', chain: 'ETH', glyph: 'Ξ', color: '#627EEA', priceUSD: 3205, change: -0.83 },
  { code: 'USDT', name: 'Tether', chain: 'ETH', glyph: '₮', color: '#26A17B', priceUSD: 1, change: 0 },
  { code: 'POL', name: 'Polygon', chain: 'POL', glyph: 'P', color: '#8247E5', priceUSD: 0.4854, change: 3.41 },
  { code: 'BNB', name: 'BNB Chain', chain: 'BSC', glyph: 'B', color: '#F3BA2F', priceUSD: 617, change: 0.62 },
];

const coinOf = (code) => COINS.find((c) => c.code === code);
// 演示地址要能真的被复制/扫码：生成定长全地址（不是带省略号的占位串）
const evm = (tail = 'a1') => {
  const t = String(tail).toLowerCase().replace(/[^0-9a-f]/g, '').padEnd(4, '0').slice(0, 4);
  const base = '3f2a9c41d7b85e20fa6c1d48b9357e0c7d1b5a3e9f6c47de';
  return `0x${base.slice(0, 40 - t.length)}${t}`;
};
const btc = (tail = 'l7m4') => {
  const t = String(tail).toLowerCase().replace(/[^0-9a-z]/g, '').padEnd(4, '0').slice(0, 4);
  const base = 'bc1q9x7f3m2k4p8s1v6d0t5y2n4w8z3a7c1k9d2m5h6r8';
  return `${base.slice(0, 42 - t.length)}${t}`;
};

const seeded = () => ({
  locked: false,
  pin: '246810',
  hint: '',
  favorites: ['BTC'],
  biometric: true,
  autoLock: 5,
  password: 'Test1234abcd',
  walletSeq: 2,
  activeWalletId: 'w1',
  activeAccountId: 'a1',
  wallets: [
    {
      id: 'w1',
      name: '钱包 1',
      backedUp: true,
      passphrase: false,
      words: ['apple', 'river', 'stone', 'orange', 'market', 'cloud', 'tiger', 'silver', 'paper', 'harbor', 'level', 'yellow'],
      accounts: [
        {
          id: 'a1',
          name: '账户 1',
          // 地址属于账户（PDF 目标 5）：BTC 独立地址、EVM 共用地址，每条链可多个
          addresses: [
            { id: 'b1', chain: 'BTC', label: '地址 1', address: btc('l7m4'), isDefault: true },
            { id: 'b2', chain: 'BTC', label: '地址 2', address: btc('9w2x'), isDefault: false },
            { id: 'e1', chain: 'EVM', label: 'EVM 地址', address: evm('A91'), isDefault: true },
          ],
          balances: { BTC: 0.0214, ETH: 1.28, USDT: 6336, POL: 1260 },
        },
        {
          id: 'a2',
          name: '账户 2',
          addresses: [
            { id: 'b3', chain: 'BTC', label: '地址 1', address: btc('q8p2'), isDefault: true },
            { id: 'e2', chain: 'EVM', label: 'EVM 地址', address: evm('B27'), isDefault: true },
          ],
          balances: { ETH: 0.05, USDT: 500 },
        },
      ],
    },
    {
      id: 'w2',
      name: '钱包 2',
      backedUp: false,
      passphrase: false,
      words: ['salmon', 'orbit', 'canvas', 'honey', 'ridge', 'violet', 'drum', 'cable', 'north', 'feather', 'tunnel', 'amber'],
      accounts: [
        {
          id: 'a1',
          name: '账户 1',
          addresses: [
            { id: 'b4', chain: 'BTC', label: '地址 1', address: btc('k3t7'), isDefault: true },
            { id: 'e3', chain: 'EVM', label: 'EVM 地址', address: evm('C55'), isDefault: true },
          ],
          balances: {},
        },
      ],
    },
  ],
  txs: [
    {
      id: 't1', walletId: 'w1', accountId: 'a1', type: 'in', coin: 'USDT', amount: 2000,
      address: '0x9f2c…7b31', fullAddress: '0x9f2c4e81b3a7c0d5f6a2b9e1c7d3a5f8b0c2d4e6',
      time: '2026-12-10 09:12', status: 'success', risk: 'high', handled: false,
      note: '与 Darknet 相关地址存在 2 手以内关联；该地址曾被风险平台标记 12 次。',
      hash: '0x7d41a9c2e5b8f3d6a1c4e7b9d2f5a8c1e4b7d0f3a6c9e2b5d8f1a4c7e0b3d6f9',
    },
    {
      id: 't2', walletId: 'w1', accountId: 'a1', type: 'in', coin: 'BTC', amount: 0.0031,
      address: btc('l7m4'), fullAddress: 'bc1q9x7f3m2k4p8s1v6d0t5y2n4w8z3a7c1l6l7m4',
      time: '2026-12-09 18:40', status: 'success', risk: 'low', handled: false,
      note: '未命中风险名单。', hash: 'b7e2c4a1d9f3b6e8c0a2d4f6b8e1c3a5d7f9b2e4c6a8d0f1b3e5c7a9d2f4',
    },
    {
      id: 't3', walletId: 'w1', accountId: 'a1', type: 'out', coin: 'USDT', amount: 120,
      address: '0x51…c83', fullAddress: '0x51ab7c2d9e4f1a6b3c8d5e2f7a0b4c9d6e3f8a1b',
      time: '2026-12-09 11:05', status: 'success', risk: 'low', handled: true,
      note: '地址与交易均无风险命中。', hash: '0x3c9f1a7d4b2e8c5f0a6d3b9e7c4f1a8d5b2e9c6f3a0d7b4e1c8f5a2d9b6e3c0',
    },
    {
      id: 't4', walletId: 'w1', accountId: 'a1', type: 'out', coin: 'ETH', amount: 0.02,
      address: '0x51…c83', fullAddress: '0x51ab7c2d9e4f1a6b3c8d5e2f7a0b4c9d6e3f8a1b',
      time: '2026-12-08 22:10', status: 'failed', risk: 'low', handled: true,
      note: 'Gas 不足，交易未上链。', hash: '0x9a1b3c5d7e9f1a2b4c6d8e0f2a4b6c8d0e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0',
    },
    {
      id: 't5', walletId: 'w1', accountId: 'a2', type: 'in', coin: 'USDT', amount: 500,
      address: '0x7a3d…91f0', fullAddress: '0x7a3d5c1b9e2f4a6d8c0b3e5f7a9c1d3e5b7f9a0c',
      time: '2026-12-07 14:20', status: 'success', risk: 'low', handled: false,
      note: '未命中风险名单。', hash: '0x8f2b4d6a1c3e5f7b9d0a2c4e6f8b1d3a5c7e9f0b2d4a6c8e1f3b5d7a9c0e2f4',
    },
  ],
  book: [
    { id: 'k1', name: '阿明', address: '0x9f2c4e81b3a7c0d5f6a2b9e1c7d3a5f8b0c2d4e6', networks: ['ETH', 'BSC', 'POL'], risk: 'high' },
    { id: 'k2', name: '交易所充值', address: 'bc1q9x7f3m2k4p8s1v6d0t5y2n4w8z3a7c1k2m9', networks: ['BTC'], risk: 'low' },
    { id: 'k3', name: 'Key 硬件钱包', address: '0x51ab7c2d9e4f1a6b3c8d5e2f7a0b4c9d6e3f8a1b', networks: ['ETH'], risk: 'low' },
  ],
  protection: { blockOutgoing: true, alertIncoming: true, whitelist: false },
  dapps: [
    { id: 'd1', name: 'Uniswap', glyph: 'U', color: '#627EEA', category: 'DeFi', desc: '以太坊上最大的去中心化交易协议', audited: true },
    { id: 'd2', name: 'Aave', glyph: 'A', color: '#8247E5', category: 'DeFi', desc: '多链借贷与流动性市场', audited: true },
    { id: 'd3', name: 'OpenSea', glyph: 'O', color: '#F7931A', category: 'NFT', desc: 'NFT 交易市场，支持多链', audited: true },
    { id: 'd4', name: 'Lido', glyph: 'L', color: '#26A17B', category: 'DeFi', desc: 'ETH 流动性质押', audited: true },
  ],
});

const state = seeded();

// —— 订阅：组件通过 useWallet() 拿最新快照 ——
let version = 0;
const listeners = new Set();
const emit = () => { version += 1; listeners.forEach((fn) => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const useWallet = () => {
  useSyncExternalStore(subscribe, () => version, () => version);
  return state;
};

const walletOf = (id = state.activeWalletId) => state.wallets.find((w) => w.id === id);
const accountOf = (w = walletOf(), id = state.activeAccountId) => (w.accounts || []).find((a) => a.id === id) || w.accounts[0];

export function activeWallet() { return walletOf(); }
export function activeAccount() { return accountOf(); }

// 聚合一律按账户（PDF 目标 5：一个账户支持多链资产）。
// 真实环境余额按地址查、再聚到账户；演示直接存账户级。
export function totalUSD(accountId = state.activeAccountId) {
  const acc = accountOf(walletOf(), accountId);
  if (!acc) return 0;
  return Object.entries(acc.balances || {})
    .reduce((s, [code, qty]) => s + qty * (coinOf(code)?.priceUSD || 0), 0);
}

export function accountCoins(accountId = state.activeAccountId) {
  const acc = accountOf(walletOf(), accountId);
  const balances = acc?.balances || {};
  return COINS.filter((c) => (balances[c.code] || 0) > 0)
    .map((c) => ({ ...c, qty: balances[c.code], usd: balances[c.code] * c.priceUSD }));
}

// 记录同样按账户：钱包级列表会让空账户看到别人的流水
export function accountTxs(accountId = state.activeAccountId) {
  const w = walletOf();
  return state.txs.filter((t) => t.walletId === w?.id && t.accountId === accountId);
}

export function amlOf(address = '') {
  const a = String(address).toLowerCase();
  if (a.includes('9f2c') || a.includes('dark')) return 'high';
  if (a.includes('51') || a.includes('bc1q')) return 'low';
  return 'low';
}

// 地址按「归一化后的全地址」比较：地址簿存全地址，展示时才截断。
const normAddr = (a = '') => String(a).trim().toLowerCase();
export const shortAddr = (a = '') => (a.length > 16 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
export function inBook(address = '') {
  return state.book.some((b) => normAddr(b.address) === normAddr(address));
}
export function isAddrLike(address = '') {
  const a = String(address).trim();
  return /^0x[0-9a-fA-F]{8,}$/.test(a)
    || /^bc1[0-9a-z]{8,}$/i.test(a)
    || /^[13][a-km-zA-HJ-NP-Z1-9]{25,}$/.test(a);
}

// 手续费只有一个出口：发送页、确认页、详情页与扣款都读这里。
const GAS_OF = { BTC: 'BTC', ETH: 'ETH', USDT: 'ETH', POL: 'POL', BNB: 'BNB' };
const GAS_FEE = {
  BTC: { slow: 0.00006, std: 0.00012, fast: 0.00024 },
  ETH: { slow: 0.0006, std: 0.0012, fast: 0.0024 },
  POL: { slow: 0.01, std: 0.02, fast: 0.04 },
  BNB: { slow: 0.0003, std: 0.0006, fast: 0.0012 },
};
export function feeOf(code = 'BTC', tier = 'std', payStable = false) {
  const coin = coinOf(code) || COINS[0];
  if (payStable && coin.chain !== 'BTC' && coin.code !== 'USDT') {
    return { coin: 'USDT', qty: tier === 'fast' ? 1.8 : tier === 'slow' ? 0.45 : 0.9 };
  }
  const gas = GAS_OF[coin.code] || 'ETH';
  return { coin: gas, qty: (GAS_FEE[gas] || GAS_FEE.ETH)[tier] || GAS_FEE.ETH.std };
}

// 行情自选：本地收藏，刷新回种子
// 旧模块实例 / 旧热更新状态可能没有 favorites：缺字段时按空处理，不让页面崩
const favoritesOf = () => (Array.isArray(state.favorites) ? state.favorites : []);
export function toggleFavorite(code) {
  const list = favoritesOf();
  state.favorites = list.includes(code) ? list.filter((c) => c !== code) : [...list, code];
  emit();
}
export const isFavorite = (code) => favoritesOf().includes(code);

// 地址簿 / 地址列表 → 发送 / 收款的一次性交接（不写 localStorage）
let pendingRecipient = '';
let pendingReceive = '';
export function setPendingRecipient(address) { pendingRecipient = address || ''; }
export function pendingRecipientOf() { return pendingRecipient; }
export function setPendingReceive(address) { pendingReceive = address || ''; }
export function pendingReceiveOf() { return pendingReceive; }

export function setActive(walletId, accountId) {
  if (walletId) {
    state.activeWalletId = walletId;
    const w = walletOf(walletId);
    state.activeAccountId = w.accounts[0].id;
  }
  if (accountId) state.activeAccountId = accountId;
  emit();
}

export function lockWallet() { state.locked = true; emit(); }
export function unlockWallet(pin) {
  if (pin !== state.pin) return false;
  state.locked = false; emit(); return true;
}
export function unlockByBiometric() { if (!state.biometric) return false; state.locked = false; emit(); return true; }
// 钱包密码是第二把钥匙：忘记 PIN 时用它解锁（自托管里对应 keystore 口令）
export function unlockByPassword(pwd) {
  if (!pwd || pwd !== state.password) return false;
  state.locked = false; emit(); return true;
}

// 只校验不改变锁定状态：查看助记词这类敏感动作要单独验一次
export function checkPin(pin) { return String(pin) === state.pin; }

// 演示私钥：按钱包 id + 助记词派生稳定假值，不落盘、不出网络（真实产品由 keystore 解出）
export function privateKeyOf(walletId = state.activeWalletId) {
  const w = walletOf(walletId);
  if (!w) return '';
  const seedStr = `${w.id}|${(w.words || []).join(' ')}|${w.name}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let out = '';
  for (let i = 0; i < 64; i += 1) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    out += (h >>> 28).toString(16);
  }
  return `0x${out}`;
}

export function toggleProtection(key) {
  if (!(key in state.protection)) return;
  state.protection[key] = !state.protection[key];
  emit();
}

export function setBiometric(on) { state.biometric = !!on; emit(); }
export function setAutoLock(min) { state.autoLock = min; emit(); }
export function setPassword(next) { if (next) { state.password = next; emit(); } }

export function addBook({ name, address, networks }) {
  state.book = [{ id: `k${Date.now()}`, name, address, networks, risk: amlOf(address) }, ...state.book];
  emit();
}

export function markHandled(id) {
  const t = state.txs.find((x) => x.id === id);
  if (t) { t.handled = true; emit(); }
}

export function addAddress(chain, label) {
  const acc = accountOf();
  const tail = Math.random().toString(36).slice(2, 6);
  acc.addresses = acc.addresses || [];
  acc.addresses.push({
    id: `ad${Date.now()}`,
    chain,
    label: label || `地址 ${acc.addresses.filter((a) => a.chain === chain).length + 1}`,
    address: chain === 'BTC' ? btc(tail) : evm(tail.toUpperCase()),
    isDefault: false,
  });
  emit();
}

export function setDefaultAddress(id) {
  const acc = accountOf();
  const list = acc.addresses || [];
  const target = list.find((a) => a.id === id);
  if (!target) return;
  list.forEach((a) => { if (a.chain === target.chain) a.isDefault = a.id === id; });
  emit();
}

const localTime = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function sendTx({ coin, to, amount, fee }) {
  const w = walletOf();
  const acc = accountOf(w);
  const qty = Number(amount) || 0;
  const feeQty = Number(fee?.qty) || 0;
  const feeCoin = fee?.coin || coin;
  // 恒等式：扣款 = 本金 + 手续费（同币种时合并判定）
  if ((acc.balances[coin] || 0) < (feeCoin === coin ? qty + feeQty : qty)) return { ok: false, reason: 'balance' };
  if (feeCoin !== coin && (acc.balances[feeCoin] || 0) < feeQty) return { ok: false, reason: 'fee' };
  acc.balances[coin] = +(acc.balances[coin] - qty).toFixed(8);
  if (feeCoin === coin) acc.balances[coin] = +(acc.balances[coin] - feeQty).toFixed(8);
  else acc.balances[feeCoin] = +(acc.balances[feeCoin] - feeQty).toFixed(8);
  const tx = {
    id: `t${Date.now()}`,
    walletId: w.id,
    accountId: acc.id,
    type: 'out',
    coin,
    amount: qty,
    address: to.length > 14 ? `${to.slice(0, 6)}…${to.slice(-3)}` : to,
    fullAddress: to,
    fee: { coin: feeCoin, qty: feeQty },
    time: localTime(),
    status: 'success',
    risk: amlOf(to),
    handled: false,
    note: amlOf(to) === 'high' ? '命中高风险地址，已在确认前拦截。' : '地址与交易均无风险命中。',
    // 64 位十六进制，别让尾部一排 0 一眼看出是占位
    hash: `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`,
  };
  state.txs = [tx, ...state.txs];
  emit();
  return { ok: true, tx };
}

export function registerBackup(walletId = state.activeWalletId) {
  const w = walletOf(walletId);
  if (w) { w.backedUp = true; emit(); }
}

export function createWallet({ words = 12, passphrase = false, password = '', hint = '' }) {
  state.walletSeq += 1;
  const id = `w${state.walletSeq}`;
  const rank = Math.random().toString(36).slice(2, 6);
  state.wallets.push({
    id,
    name: `钱包 ${state.walletSeq}`,
    backedUp: false,
    passphrase,
    words: seeded().wallets[0].words.slice(0, 12).concat(words === 24 ? ['extra', 'orbit', 'canvas', 'honey', 'ridge', 'violet', 'drum', 'cable', 'north', 'feather', 'tunnel', 'amber'] : []),
    accounts: [{
      id: 'a1',
      name: '账户 1',
      addresses: [
        { id: 'b1', chain: 'BTC', label: '地址 1', address: btc(rank), isDefault: true },
        { id: 'e1', chain: 'EVM', label: 'EVM 地址', address: evm(rank.toUpperCase()), isDefault: true },
      ],
      balances: {},
    }],
  });
  state.activeWalletId = id;
  state.activeAccountId = 'a1';
  state.password = password || state.password;
  state.hint = hint || '';
  emit();
  return id;
}

export function importWallet({ kind, words = '', key = '', chain = 'EVM', password = '', hint = '' }) {
  state.walletSeq += 1;
  const id = `w${state.walletSeq}`;
  const tail = Math.random().toString(36).slice(2, 6);
  state.wallets.push({
    id,
    name: `钱包 ${state.walletSeq}`,
    backedUp: true,
    passphrase: false,
    imported: kind,
    words: words ? words.split(/\s+/).filter(Boolean) : [],
    accounts: [{
      id: 'a1',
      name: '账户 1',
      addresses: kind === 'key'
        ? [{ id: 'e1', chain: chain === 'BTC' ? 'BTC' : 'EVM', label: chain === 'BTC' ? 'BTC 地址' : 'EVM 地址', address: chain === 'BTC' ? btc(tail) : evm(tail.toUpperCase()), isDefault: true }]
        : [
          { id: 'b1', chain: 'BTC', label: '地址 1', address: btc(tail), isDefault: true },
          { id: 'e1', chain: 'EVM', label: 'EVM 地址', address: evm(tail.toUpperCase()), isDefault: true },
        ],
      balances: {},
    }],
  });
  state.activeWalletId = id;
  state.activeAccountId = 'a1';
  state.password = password || state.password;
  state.hint = hint || '';
  emit();
  return id;
}

export function deleteWallet(walletId = state.activeWalletId) {
  state.wallets = state.wallets.filter((w) => w.id !== walletId);
  state.txs = state.txs.filter((t) => t.walletId !== walletId);
  if (state.activeWalletId === walletId) {
    state.activeWalletId = state.wallets[0]?.id || null;
    state.activeAccountId = state.wallets[0]?.accounts[0]?.id || null;
  }
  emit();
}

export function resetWalletDemo() {
  Object.assign(state, seeded());
  emit();
}

export const PHRASES = {
  demoOnly: '助记词只存在本机，不上传服务器。',
};
