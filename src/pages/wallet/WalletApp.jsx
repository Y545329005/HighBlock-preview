import { useMemo, useRef, useState, useEffect } from 'react';
import {
  ArrowLeft, ArrowDown, ArrowUp, BookUser, Clock, Wallet as WalletIcon,
  TrendingUp, Compass, User, Eye, EyeOff, ChevronDown, ChevronRight,
  ScanLine, Copy, Shield, AlertTriangle, Lock, Plus, KeyRound, Fingerprint,
  Search, X, Check, Star, RefreshCw,
} from 'lucide-react';
import { useLang } from '../../i18n';
import EnvSwitch from '../../components/EnvSwitch';
import { walletEntry } from '../../shell/walletEntry';
import {
  COINS, useWallet, activeWallet, activeAccount, totalUSD, accountCoins, accountTxs,
  amlOf, setActive, lockWallet, unlockWallet, unlockByBiometric, unlockByPassword, checkPin,
  toggleProtection, setBiometric, setAutoLock, addBook, markHandled, addAddress, setDefaultAddress,
  sendTx, registerBackup, createWallet, importWallet, deleteWallet, resetWalletDemo, privateKeyOf,
  setPassword, feeOf, inBook, isAddrLike, shortAddr, toggleFavorite, isFavorite,
  setPendingRecipient, pendingRecipientOf, setPendingReceive, pendingReceiveOf, HKD_PER_USD,
} from '../../mock/wallet';
import './wallet.css';

// 自托管钱包（2026-12-10）
//
// 体验稿，不接外部系统：登录、多端同步、设备鉴权、DApp 连接均不做；
// 行情与 AML 用本地数据展示，交易与地址为演示值。
// 版式对齐 OKX：无边框浅灰卡片、44 圆键、内页标题 24、48 胶囊按钮；配色仍墨/金。
const ICON = { BTC: '₿', ETH: 'Ξ', USDT: '₮', POL: 'P', BNB: 'B' };
const colorOf = (code) => COINS.find((c) => c.code === code)?.color || '#56677f';
const priceOf = (code) => COINS.find((c) => c.code === code)?.priceUSD || 0;

// 钱包以 USD 计价（2026-12-13）：加密资产原生报价是 USD，HKD 只做副行折算。
const money = (n) => {
  const v = Number(n || 0);
  const digits = v < 1 ? 4 : v < 100 ? 2 : 0;
  return `US$ ${v.toLocaleString('en-US', { maximumFractionDigits: digits })}`;
};
const money2 = (n) => `US$ ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qty = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 6 });
const hkd = (usdAmount) => `≈ HK$ ${Number((Number(usdAmount) || 0) * HKD_PER_USD).toLocaleString('en-HK', { maximumFractionDigits: 0 })}`;

function EnvPill({ onInvest }) {
  return (
    <div className="w-pillrow">
      <EnvSwitch active="web3" onInvest={onInvest} onWeb3={() => {}} />
    </div>
  );
}

function TopBar({ title, onBack, right, onRight, children }) {
  const { t } = useLang();
  return (
    <div className="w-topbar">
      <button type="button" className="w-back" onClick={onBack} aria-label={t('返回')}>
        <ArrowLeft />
      </button>
      <span className="w-topbar-title">{title}</span>
      {right ? <button type="button" className="w-topbar-right" onClick={onRight}>{right}</button> : null}
      {children}
    </div>
  );
}

function useName() {
  const { t } = useLang();
  return (name) => {
    const w = String(name || '').match(/^钱包 (\d+)$/);
    if (w) return `${t('钱包')} ${w[1]}`;
    const a = String(name || '').match(/^账户 (\d+)$/);
    if (a) return `${t('账户')} ${a[1]}`;
    return t(name);
  };
}

function useAddrName() {
  const { t } = useLang();
  return (label) => {
    const m = String(label || '').match(/^地址 (\d+)$/);
    if (m) return `${t('地址')} ${m[1]}`;
    if (label === 'EVM 地址' || label === 'BTC 地址') return t(label);
    return t(label);
  };
}

function WalletNav({ current, navigate, hasWallet }) {
  const { t } = useLang();
  const tabs = [
    { key: 'home', label: '钱包', icon: WalletIcon },
    { key: 'market', label: '行情', icon: TrendingUp },
    { key: 'discover', label: '发现', icon: Compass },
    { key: 'settings', label: '我的', icon: User },
  ];
  return (
    <nav className="w-tabbar">
      {tabs.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          className={`w-tab${current === key ? ' is-on' : ''}`}
          onClick={() => navigate(`#wallet/${key === 'home' ? '' : key}`)}
          disabled={!hasWallet && key !== 'home'}
        >
          <Icon aria-hidden="true" />
          <span>{t(label)}</span>
        </button>
      ))}
    </nav>
  );
}

function Spark({ data = [], up }) {
  if (!data.length) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * 50;
    const y = 22 - ((v - min) / (max - min || 1)) * 20;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return (
    <svg className="w-spark" viewBox="0 0 50 24" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={up ? 'var(--hb-success-text)' : 'var(--hb-danger)'} strokeWidth="1.4" />
    </svg>
  );
}

// 走势方向必须与涨跌一致：数据越往后越大 = 线向上。
const SPARK = {
  BTC: [4, 6, 5, 8, 7, 10, 9, 12],
  ETH: [18, 16, 17, 14, 15, 12, 13, 10],
  USDT: [12, 12.2, 11.9, 12.1, 12, 12.15, 11.95, 12],
  POL: [3, 5, 4, 7, 8, 9, 11, 12],
  BNB: [10, 11, 10.4, 12, 10.8, 13, 12.4, 14],
};

function Qr({ text }) {
  const { t } = useLang();
  // 先算 cells 再早退：早退放在 hook 之前会破坏 hook 顺序（text 由空变非空时 React 直接报错）
  const cells = useMemo(() => {
    const n = 25;
    const bits = [];
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const ch = text.charCodeAt((x * 7 + y * 13) % text.length) || 97;
        const on = ((ch * (x + 3) * (y + 5)) % 7) < 3;
        const finder = (x < 7 && y < 7) || (x > n - 8 && y < 7) || (x < 7 && y > n - 8);
        const ring = finder && (x === 0 || x === 6 || y === 0 || y === 6 || (x > 1 && x < 5 && y > 1 && y < 5));
        bits.push(finder ? ring : on);
      }
    }
    return bits;
  }, [text]);
  if (!text) return null;
  return (
    <div className="w-qr" aria-label={t('收款二维码')}>
      {cells.map((on, i) => <i key={i} className={on ? 'on' : ''} />)}
    </div>
  );
}

function HoldButton({ label, onDone, disabled }) {
  const { t } = useLang();
  const [pct, setPct] = useState(0);
  const timer = useRef(null);
  const start = () => {
    if (disabled) return;
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const p = Math.min(100, ((Date.now() - t0) / 800) * 100);
      setPct(p);
      if (p >= 100) {
        clearInterval(timer.current);
        timer.current = null;
        setPct(0);
        onDone();
      }
    }, 40);
  };
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setPct(0);
  };
  useEffect(() => () => stop(), []);
  return (
    <button
      type="button"
      className="w-btn w-btn--block"
      style={{ background: `linear-gradient(90deg, var(--hb-action) ${pct}%, #2c4772 ${pct}%)` }}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); start(); } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }}
      disabled={disabled}
    >
      {label}
    </button>
  );
}

function CreateSuccess({ navigate }) {
  const { t } = useLang();
  return (
    <div className="w-page">
      <div className="w-center" style={{ paddingTop: 90 }}>
        <div style={{ width: 64, height: 64, borderRadius: 999, background: 'var(--hb-panel)', display: 'grid', placeItems: 'center', margin: '0 auto' }}>
          <Check style={{ width: 28, height: 28, stroke: 'var(--hb-success-text)' }} />
        </div>
        <h2 className="w-title" style={{ marginTop: 16 }}>{t('钱包已创建')}</h2>
        <p className="w-lead">{t('助记词只在本机，平台无法替你找回。')}</p>
      </div>
      <div style={{ marginTop: 24 }}>
        <button type="button" className="w-btn w-btn--block" onClick={() => navigate('#wallet')}>{t('进入钱包')}</button>
      </div>
    </div>
  );
}

export default function WalletApp({ view = 'home', arg, navigate, goBack, setToast }) {
  const { t } = useLang();
  const w = useWallet();
  const wallet = activeWallet();
  const account = wallet ? activeAccount() : null;

  if (w.locked && view !== 'unlock') {
    return <Unlock navigate={navigate} />;
  }
  if (!wallet && !['setup', 'unlock'].includes(view)) {
    return <EmptyWallet navigate={navigate} goBack={goBack} />;
  }

  switch (view) {
    case 'setup':
      return <Setup navigate={navigate} goBack={goBack} initial={arg} setToast={setToast} />;
    case 'unlock':
      return <Unlock navigate={navigate} />;
    case 'coin':
      return <CoinDetail code={arg} navigate={navigate} goBack={goBack} />;
    case 'addresses':
      return <AddressList chain={arg} navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'receive':
      return <Receive code={arg} navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'send':
      return <Send code={arg} navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'records':
      return <Records navigate={navigate} goBack={goBack} />;
    case 'tx':
      return <TxDetail id={arg} navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'book':
      return <AddressBook navigate={navigate} goBack={goBack} />;
    case 'add-address':
      return <AddAddress navigate={navigate} goBack={goBack} />;
    case 'protection':
      return <Protection goBack={goBack} />;
    case 'wallets':
      return <Wallets navigate={navigate} goBack={goBack} />;
    case 'password':
      return <Password goBack={goBack} setToast={setToast} />;
    case 'settings':
      return <Settings navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'market':
      return <Market navigate={navigate} goBack={goBack} />;
    case 'market-detail':
      return <MarketDetail code={arg} goBack={goBack} />;
    case 'discover':
      return <Discover navigate={navigate} goBack={goBack} />;
    default:
      return <Home navigate={navigate} goBack={goBack} />;
  }
}

function EmptyWallet({ navigate, goBack }) {
  const { t } = useLang();
  return (
    <div className="hb-app w-app w-no-nav">
      <div className="w-page">
        <EnvPill onInvest={() => navigate(walletEntry())} />
        <h1 className="w-display">{t('钱包')}</h1>
        <p className="w-lead">{t('资产在链上，助记词只存这台设备。')}</p>
        <div className="w-center" style={{ paddingTop: 70 }}>
          <div style={{ width: 64, height: 64, borderRadius: 999, background: 'var(--hb-panel)', display: 'grid', placeItems: 'center', margin: '0 auto' }}>
            <WalletIcon style={{ width: 28, height: 28, stroke: 'var(--hb-text)', opacity: .8 }} />
          </div>
          <p className="w-title" style={{ marginTop: 14 }}>{t('还没有钱包')}</p>
          <p className="w-note">{t('创建新钱包，或导入已有钱包。')}</p>
        </div>
        <div className="w-actions" style={{ marginTop: 22 }}>
          <button type="button" className="w-btn w-btn--block" style={{ gridColumn: '1 / -1' }} onClick={() => navigate('#wallet/setup')}>
            {t('创建新钱包')}
          </button>
          <button type="button" className="w-btn w-btn--ghost w-btn--block" style={{ gridColumn: '1 / -1' }} onClick={() => navigate('#wallet/setup/import')}>
            {t('导入已有钱包')}
          </button>
        </div>
        <p className="w-note w-center">{t('助记词、私钥与密码都不上传服务器。')}</p>
      </div>
    </div>
  );
}

function Home({ navigate, goBack }) {
  const { t } = useLang();
  const w = useWallet();
  const wallet = activeWallet();
  const account = activeAccount();
  const nm = useName();
  const [hidden, setHidden] = useState(false);
  const [chain, setChain] = useState('ALL');
  const [sheet, setSheet] = useState(false);
  const owned = accountCoins(account.id);
  const total = totalUSD(account.id);
  const coins = owned.filter((c) => chain === 'ALL' || c.chain === chain);
  const chains = ['ALL', ...Array.from(new Set(owned.map((c) => c.chain)))];
  const chainCount = chains.length - 1;
  const primary = owned[0]?.code || 'BTC';

  return (
    <div className="hb-app w-app">
      <div className="w-page">
        <EnvPill onInvest={() => navigate(walletEntry())} />
        <button type="button" className="w-acct" onClick={() => setSheet(true)}>
          {nm(wallet.name)} · {nm(account.name)}
          <ChevronDown />
        </button>
        <div className="w-total-label">{t('总资产 · 折合 USD')}</div>
        <div className="w-total">{hidden ? '••••••' : money2(total)}</div>
        <div className="w-total-sub">
          <span>{hidden ? '••••' : hkd(total)}{chainCount ? ` · ${chainCount} ${t('条链')}` : ''}</span>
          <button type="button" className="w-eye" onClick={() => setHidden((v) => !v)} aria-label={hidden ? t('显示金额') : t('隐藏金额')}>
            {hidden ? <EyeOff /> : <Eye />}
          </button>
        </div>

        {!wallet.backedUp ? (
          <button type="button" className="w-backup" onClick={() => navigate('#wallet/setup/backup')}>
            <span className="ic"><Lock /></span>
            <span className="tx"><b>{t('钱包未备份')}</b><span>{t('助记词丢失就无法找回')}</span></span>
            <span className="go">{t('立即备份')}</span>
          </button>
        ) : null}

        <div className="w-acts">
          <button type="button" className="w-act" onClick={() => { setPendingRecipient(''); setPendingReceive(''); navigate(`#wallet/receive/${primary}`); }}>
            <span className="ic"><ArrowDown /></span><span>{t('收款')}</span>
          </button>
          <button type="button" className="w-act" onClick={() => { setPendingRecipient(''); navigate(`#wallet/send/${primary}`); }}>
            <span className="ic"><ArrowUp /></span><span>{t('发送')}</span>
          </button>
          <button type="button" className="w-act" onClick={() => navigate('#wallet/book')}>
            <span className="ic"><BookUser /></span><span>{t('地址簿')}</span>
          </button>
          <button type="button" className="w-act" onClick={() => navigate('#wallet/records')}>
            <span className="ic"><Clock /></span><span>{t('记录')}</span>
          </button>
        </div>

        <div className="w-chips">
          {chains.map((c) => (
            <button key={c} type="button" className={`w-chip${chain === c ? ' is-on' : ''}`} onClick={() => setChain(c)}>
              {c === 'ALL' ? t('全部') : c}
            </button>
          ))}
        </div>

        <div className="w-list">
          {coins.length === 0 ? <p className="w-note">{t('这个账户还没有资产。')}</p> : coins.map((c) => (
            <button key={c.code} type="button" className="w-row" onClick={() => navigate(`#wallet/coin/${c.code}`)}>
              <span className="w-coin" style={{ background: c.color }}>{ICON[c.code]}</span>
              <span className="w-meta"><b>{c.code}</b><span>{c.name}{c.chain !== 'BTC' ? ` · ${c.chain}` : ''}</span></span>
              <span className="w-amt">
                <b>{hidden ? '••••' : money2(c.usd)}</b>
                <span className={c.change > 0 ? 'w-up' : c.change < 0 ? 'w-down' : ''}>
                  {hidden ? '••' : qty(c.qty)} · {c.change > 0 ? '+' : ''}{c.change}%
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <WalletNav current="home" navigate={navigate} hasWallet={!!wallet} />
      {sheet ? (
        <div className="w-masklayer" onClick={() => setSheet(false)}>
          <div className="w-sheet" onClick={(e) => e.stopPropagation()}>
            <h3>{t('切换钱包')}</h3>
            {w.wallets.map((it) => (
              <button key={it.id} type="button" className="w-sheet-row" onClick={() => { setActive(it.id); setChain('ALL'); setSheet(false); window.scrollTo(0, 0); }}>
                <span className="t">{nm(it.name)}<i>{it.backedUp ? t('已备份') : t('未备份')}</i></span>
                {it.id === wallet.id ? <span className="on">{t('当前')}</span> : null}
              </button>
            ))}
            <h3 style={{ marginTop: 14 }}>{t('账户')}</h3>
            {wallet.accounts.map((a) => (
              <button key={a.id} type="button" className="w-sheet-row" onClick={() => { setActive(null, a.id); setChain('ALL'); setSheet(false); window.scrollTo(0, 0); }}>
                <span className="t">{t(a.name)}<i>{money2(totalUSD(a.id))}</i></span>
                {a.id === account.id ? <span className="on">{t('当前')}</span> : null}
              </button>
            ))}
            <button type="button" className="w-sheet-row" onClick={() => { setSheet(false); navigate('#wallet/wallets'); }}>
              <span className="t">{t('钱包管理')}</span><ChevronRight style={{ width: 15, height: 15, color: '#b9c4d4' }} />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Unlock({ navigate }) {
  const { t } = useLang();
  const w = useWallet();
  const nm = useName();
  const wallet = activeWallet();
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  const [mode, setMode] = useState('pin');
  const [pwd, setPwd] = useState('');
  const [pwdBad, setPwdBad] = useState(false);
  const press = (d) => {
    if (d === 'del') { setPin((p) => p.slice(0, -1)); return; }
    const next = `${pin}${d}`.slice(0, 6);
    setPin(next);
    setBad(false);
    if (next.length === 6) {
      if (unlockWallet(next)) { setPin(''); navigate('#wallet'); } else { setBad(true); setPin(''); }
    }
  };

  if (mode === 'pwd') {
    return (
      <div className="hb-app w-lock">
        <button type="button" className="w-lock-exit" onClick={() => navigate('#projects')} aria-label={t('离开钱包')}>
          <ArrowLeft />
        </button>
        <div className="orb"><KeyRound /></div>
        <div className="w-center">
          <div className="w-topbar-title">{nm(wallet?.name || '钱包 1')}</div>
          <p className="w-note">{pwdBad ? t('密码不对') : t('输入钱包密码解锁')}</p>
        </div>
        <div style={{ width: '100%', maxWidth: 300 }}>
          <label className="w-field">
            <input type="password" value={pwd} onChange={(e) => { setPwd(e.target.value); setPwdBad(false); }} placeholder={t('钱包密码')} autoComplete="current-password" />
          </label>
          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="w-btn w-btn--block"
              disabled={!pwd}
              onClick={() => {
                if (unlockByPassword(pwd)) { setPwd(''); navigate('#wallet'); } else { setPwdBad(true); }
              }}
            >
              {t('解锁')}
            </button>
          </div>
          <button type="button" className="w-linkbtn" style={{ display: 'block', margin: '10px auto 0' }} onClick={() => { setMode('pin'); setPwd(''); setPwdBad(false); }}>{t('改用 PIN 解锁')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="hb-app w-lock">
      {/* 锁屏是单向门才是问题：左上保留出口，底部给密码解锁 */}
      <button type="button" className="w-lock-exit" onClick={() => navigate('#projects')} aria-label={t('离开钱包')}>
        <ArrowLeft />
      </button>
      <div className="orb"><Lock /></div>
      <div className="w-center">
        <div className="w-topbar-title">{nm(wallet?.name || '钱包 1')}</div>
        <p className="w-note">{bad ? t('密码不对，再试一次') : t('输入 6 位 PIN 解锁')}</p>
        {wallet?.hint ? <p className="w-note">{t('密码提示')}：{wallet.hint}</p> : null}
      </div>
      <div className="w-dots">
        {Array.from({ length: 6 }).map((_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}
      </div>
      <div className="w-keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className="w-key" onClick={() => press(d)}>{d}</button>
        ))}
        {w.biometric ? (
          <button type="button" className="w-key w-key--plain" onClick={() => { if (unlockByBiometric()) navigate('#wallet'); }} aria-label={t('使用生物识别解锁')}>
            <Fingerprint style={{ width: 24, height: 24 }} />
          </button>
        ) : <span className="w-key w-key--plain" aria-hidden="true" />}
        <button type="button" className="w-key" onClick={() => press('0')}>0</button>
        <button type="button" className="w-key w-key--plain" onClick={() => press('del')}>{t('删除')}</button>
      </div>
      <button type="button" className="w-linkbtn" onClick={() => { setMode('pwd'); setPwd(''); setPwdBad(false); }}>{t('用钱包密码解锁')}</button>
    </div>
  );
}

function Setup({ navigate, goBack, initial, setToast }) {
  const { t } = useLang();
  const [step, setStep] = useState(initial === 'import' ? 'import' : initial === 'backup' ? 'backup' : 'start');
  const [words, setWords] = useState(12);
  const [passphrase, setPassphrase] = useState(false);
  const [password, setPwd] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hint, setHint] = useState('');
  const [caution, setCaution] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [verify, setVerify] = useState({});
  const [wrong, setWrong] = useState(false);
  const [importText, setImportText] = useState('');
  const [importKey, setImportKey] = useState('');
  const [importChain, setImportChain] = useState('EVM');
  const [pass, setPass] = useState(false);
  const [created, setCreated] = useState(null);
  const [quiz, setQuiz] = useState(null);

  const wallet = activeWallet();
  const pwdOk = password.length >= 12 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password) && password === confirm;

  // 抽题：位置随机、干扰项取自本钱包词表，不再固定 0/3/6 与固定候选池
  const buildQuiz = () => {
    const list = activeWallet()?.words || [];
    if (list.length < 4) return { idx: [], opts: {} };
    const idx = [];
    while (idx.length < 3) {
      const i = Math.floor(Math.random() * list.length);
      if (!idx.includes(i)) idx.push(i);
    }
    idx.sort((a, b) => a - b);
    const opts = {};
    idx.forEach((i) => {
      const right = list[i];
      const pool = [...new Set(list)].filter((x) => x !== right);
      const distract = [];
      while (distract.length < 2 && pool.length) {
        const k = Math.floor(Math.random() * pool.length);
        distract.push(pool.splice(k, 1)[0]);
      }
      opts[i] = [right, ...distract].sort(() => Math.random() - 0.5);
    });
    return { idx, opts };
  };
  const doCreate = () => {
    setStep('creating');
    const id = createWallet({ words, passphrase, password, hint });
    setCreated(id);
    setToast?.(t('已创建并切换到新钱包'));
    setTimeout(() => setStep('backup'), 1200);
  };
  const doImport = () => {
    const id = importWallet({ kind: importKey ? 'key' : 'words', words: importText, key: importKey, chain: importChain, password, hint });
    setCreated(id);
    setToast?.(t('已导入并切换到新钱包'));
    navigate('#wallet');
  };

  if (step === 'start') {
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('添加钱包')} onBack={() => goBack('#wallet')} />
          <h1 className="w-title">{t('选择一种方式')}</h1>
          <p className="w-lead">{t('助记词与私钥只在本机处理，不上传服务器。')}</p>
          <div className="w-actions" style={{ marginTop: 18 }}>
            <button type="button" className="w-btn w-btn--block" style={{ gridColumn: '1 / -1' }} onClick={() => setStep('advanced')}>{t('创建新钱包')}</button>
            <button type="button" className="w-btn w-btn--ghost w-btn--block" style={{ gridColumn: '1 / -1' }} onClick={() => setStep('import')}>{t('导入已有钱包')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'advanced') {
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('创建钱包')} onBack={() => setStep('start')} />
          <div className="w-label">{t('助记词长度')}</div>
          <div className="w-seg">
            <button type="button" className={words === 12 ? 'is-on' : ''} onClick={() => setWords(12)}>{t('12 词')}</button>
            <button type="button" className={words === 24 ? 'is-on' : ''} onClick={() => setWords(24)}>{t('24 词')}</button>
          </div>
          <p className="w-note">{t('24 词更难被穷举，抄写也更长。')}</p>
          <div className="w-switchrow" style={{ marginTop: 10 }}>
            <span className="t">Passphrase<i>{t('在主助记词外加一道密码，生成隐藏钱包。丢失后无法找回。')}</i></span>
            <button type="button" className={`w-switch${passphrase ? ' is-on' : ''}`} onClick={() => setPassphrase((v) => !v)} aria-label="Passphrase" />
          </div>
          <div style={{ marginTop: 18 }}>
            <button type="button" className="w-btn w-btn--block" onClick={() => setStep('password')}>{t('下一步')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'password') {
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('设置钱包密码')} onBack={() => setStep(importKey || importText ? 'import' : 'advanced')} />
          <label className="w-field">
            <span className="w-label">{t('密码')}</span>
            <input type="password" value={password} onChange={(e) => setPwd(e.target.value)} placeholder={t('至少 12 位')} autoComplete="new-password" />
          </label>
          <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'grid', gap: 4 }}>
            {[
              [password.length >= 12, t('至少 12 位')],
              [/[A-Z]/.test(password), t('英文大写')],
              [/[a-z]/.test(password), t('英文小写')],
              [/\d/.test(password), t('数字')],
              [/[^A-Za-z0-9]/.test(password), t('特殊字符')],
            ].map(([ok, label]) => (
              <li key={label} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, color: ok ? 'var(--hb-success-text)' : 'var(--hb-muted)' }}>
                <Check style={{ width: 12, height: 12, opacity: ok ? 1 : .25 }} />{label}
              </li>
            ))}
          </ul>
          <label className="w-field">
            <span className="w-label">{t('确认密码')}</span>
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t('再输一次')} autoComplete="new-password" />
          </label>
          <label className="w-field">
            <span className="w-label">{t('密码提示（选填）')}</span>
            <input value={hint} onChange={(e) => setHint(e.target.value)} placeholder={t('只在解锁时展示')} />
          </label>
          <div style={{ marginTop: 16 }}>
            <button
              type="button"
              className="w-btn w-btn--block"
              disabled={!pwdOk}
              onClick={() => (importText || importKey ? doImport() : doCreate())}
            >
              {importText || importKey ? t('导入钱包') : t('创建钱包')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'creating') {
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page w-center" style={{ paddingTop: 120 }}>
          <div style={{ width: 56, height: 56, borderRadius: 999, border: '3px solid var(--hb-panel)', borderTopColor: 'var(--hb-gold)', margin: '0 auto', animation: 'w-spin .9s linear infinite' }} />
          <p className="w-title" style={{ marginTop: 18 }}>{t('正在创建钱包')}</p>
          <p className="w-note">{t('全部在本机完成。')}</p>
        </div>
      </div>
    );
  }

  if (step === 'backup') {
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('备份钱包')} onBack={() => navigate('#wallet')} />
          <div className="w-card w-card--danger">
            <h3>{t('助记词是找回钱包的唯一方式')}</h3>
            <p>{t('没有备份，换机、重装或设备丢失后无法找回，平台也帮不了。')}</p>
          </div>
          <div style={{ marginTop: 18 }}>
            <button type="button" className="w-btn w-btn--block" onClick={() => { setCaution(0); setStep('caution'); }}>{t('立即备份')}</button>
            <button type="button" className="w-linkbtn" style={{ display: 'block', margin: '10px auto 0' }} onClick={() => navigate('#wallet')}>{t('稍后备份')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'caution') {
    const items = [
      [t('先确认屏幕只有你能看到'), t('助记词一旦被截屏、录屏或旁人看到，钱包就可能不再属于你。')],
      [t('把助记词存在离线的地方'), t('不要放在网盘、聊天记录或邮箱里；抄在纸上，放到只有你能拿到的地方。')],
      [t('谁拿到助记词，谁就拥有钱包'), t('任何人拿到这串词都能转走资产。平台不会向你索取。')],
    ];
    const [title, body] = items[caution];
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('备份钱包')} onBack={() => navigate('#wallet')} />
          <div className="w-steplabel">第 {caution + 1} 步 · 共 3 步</div>
          <h1 className="w-title" style={{ marginTop: 8 }}>{title}</h1>
          <p className="w-lead">{body}</p>
          <div className="w-steps" style={{ marginTop: 22 }}>
            {[0, 1, 2].map((i) => <i key={i} className={i <= caution ? 'is-on' : ''} />)}
          </div>
          <div style={{ marginTop: 22 }}>
            <button
              type="button"
              className="w-btn w-btn--block"
              onClick={() => (caution < 2 ? setCaution(caution + 1) : setStep('words'))}
            >
              {caution < 2 ? t('我明白') : t('备份助记词')}
            </button>
            <button type="button" className="w-linkbtn" style={{ display: 'block', margin: '10px auto 0' }} onClick={() => navigate('#wallet')}>{t('稍后再说')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'words') {
    const list = wallet?.words || [];
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('备份助记词')} onBack={() => setStep('caution')} />
          <p className="w-note">{t('按顺序抄到纸上。离开这一屏后，这组词不会再明文显示。')}</p>
          {reveal ? (
            <div className="w-words">
              {list.map((word, i) => (
                <span key={`${word}-${i}`} className="w-word"><i>{i + 1}</i><b>{word}</b></span>
              ))}
            </div>
          ) : (
            <button type="button" className="w-mask" style={{ width: '100%', border: 0, cursor: 'pointer' }} onClick={() => setReveal(true)}>
              <Lock />
              <b>{t('点按显示助记词')}</b>
              <span>{t('先确认旁边没人，再用笔记下')}</span>
            </button>
          )}
          <div style={{ marginTop: 18 }}>
            <button type="button" className="w-btn w-btn--block" disabled={!reveal} onClick={() => { setVerify({}); setQuiz(buildQuiz()); setStep('verify'); }}>{t('我已抄写，去验证')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'verify') {
    const list = wallet?.words || [];
    const q = quiz || { idx: [], opts: {} };
    const idx = q.idx.filter((i) => list[i]);
    const options = (i) => q.opts[i] || (list[i] ? [list[i]] : []);
    const ready = idx.every((i) => verify[i] === list[i]);
    const bad = idx.some((i) => verify[i] && verify[i] !== list[i]);
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('验证助记词')} onBack={() => setStep('words')} />
          <p className="w-note">{t('按位置选出正确的词。')}</p>
          {idx.map((i, n) => (
            <div key={i} className="w-vblock">
              <div className="w-vlabel">{t('第')} {i + 1} {t('词')}</div>
              <div className="w-vopts">
                {options(i).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`w-vopt${verify[i] === opt ? ' is-on' : ''}${verify[i] === opt && opt !== list[i] ? ' is-bad' : ''}`}
                    onClick={() => setVerify((v) => ({ ...v, [i]: opt }))}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {bad ? <p className="w-note" style={{ color: 'var(--hb-danger)' }}>{t('有词不对，再核对一下。')}</p> : null}
          <div style={{ marginTop: 18 }}>
            <button
              type="button"
              className="w-btn w-btn--block"
              disabled={!ready}
              onClick={() => { registerBackup(); setStep('done'); }}
            >
              {t('完成')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'done') {
    return <CreateSuccess navigate={navigate} />;
  }

  if (step === 'import') {
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={t('导入钱包')} onBack={() => setStep('start')} />
          <p className="w-lead">{t('导入只在本机处理，私钥与助记词不会上传。')}</p>
          <button type="button" className="w-card" style={{ width: '100%', textAlign: 'left', border: 0, cursor: 'pointer', font: 'inherit', color: 'var(--hb-text)' }} onClick={() => setStep('import-mnemonic')}>
            <h3>{t('助记词')}</h3>
            <p>{t('12 / 24 词，可含 Passphrase；恢复后可继续新建账户与地址。')}</p>
          </button>
          <button type="button" className="w-card" style={{ width: '100%', textAlign: 'left', border: 0, cursor: 'pointer', font: 'inherit', color: 'var(--hb-text)' }} onClick={() => setStep('import-key')}>
            <h3>{t('私钥')}</h3>
            <p>{t('只能恢复单钱包、单账户、单地址；需先选网络。')}</p>
          </button>
        </div>
      </div>
    );
  }

  if (step === 'import-mnemonic' || step === 'import-key') {
    const isKey = step === 'import-key';
    return (
      <div className="hb-app w-app w-no-nav">
        <div className="w-page">
          <TopBar title={isKey ? t('导入私钥') : t('导入助记词')} onBack={() => setStep('import')} />
          {isKey ? (
            <>
              <div className="w-label">{t('网络')}</div>
              <div className="w-seg">
                <button type="button" className={importChain === 'EVM' ? 'is-on' : ''} onClick={() => setImportChain('EVM')}>{t('EVM 链')}</button>
                <button type="button" className={importChain === 'BTC' ? 'is-on' : ''} onClick={() => setImportChain('BTC')}>BTC</button>
              </div>
              <label className="w-field">
                <span className="w-label">{t('私钥')}</span>
                <input value={importKey} onChange={(e) => setImportKey(e.target.value)} placeholder={t('粘贴私钥')} autoComplete="off" />
              </label>
              <p className="w-note">{t('私钥导入后只能使用单钱包、单账户、单地址，无法再添加账户或地址。')}</p>
            </>
          ) : (
            <>
              <label className="w-field">
                <span className="w-label">{t('助记词')}</span>
                <textarea value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={t('用空格分隔 12 或 24 个词')} />
              </label>
              <div className="w-switchrow">
                <span className="t">{t('含有 Passphrase')}<i>{t('开了 Passphrase 的钱包必须填写，否则会导入另一个空钱包。')}</i></span>
                <button type="button" className={`w-switch${pass ? ' is-on' : ''}`} onClick={() => setPass((v) => !v)} aria-label="Passphrase" />
              </div>
            </>
          )}
          <div style={{ marginTop: 16 }}>
            <button type="button" className="w-btn w-btn--block" disabled={isKey ? !importKey : !importText} onClick={() => setStep('password')}>{t('下一步')}</button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

function CoinDetail({ code, navigate, goBack }) {
  const { t } = useLang();
  const wallet = activeWallet();
  const account = activeAccount();
  const an = useAddrName();
  const coin = COINS.find((c) => c.code === code) || COINS[0];
  const row = accountCoins(account.id).find((c) => c.code === coin.code);
  const chainKey = coin.chain === 'BTC' ? 'BTC' : 'EVM';
  const addrs = (account.addresses || []).filter((a) => a.chain === chainKey);
  const txs = accountTxs(account.id).filter((x) => x.coin === coin.code).slice(0, 3);
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={coin.code} onBack={() => goBack('#wallet')} />
      <div className="w-page">
        <div className="w-coin" style={{ background: coin.color, width: 40, height: 40 }}>{ICON[coin.code]}</div>
        <div className="w-label">{coin.name}</div>
        <div className="w-amount">{money2((row?.usd) || 0)}</div>
        <p className="w-note">{qty(row?.qty)} {coin.code} · {money(coin.priceUSD)} / {t('枚')} · {hkd((row?.usd) || 0)}</p>
        <div className="w-actions">
          <button type="button" className="w-btn" onClick={() => { setPendingReceive(''); navigate(`#wallet/receive/${coin.code}`); }}>{t('收款')}</button>
          <button type="button" className="w-btn w-btn--ghost" onClick={() => { setPendingRecipient(''); navigate(`#wallet/send/${coin.code}`); }}>{t('发送')}</button>
        </div>
        <div className="w-label" style={{ marginTop: 18 }}>{t('地址')}</div>
        {addrs.length === 0 ? <p className="w-note">{t('还没有这条链的地址。')}</p> : null}
        {addrs.map((a) => (
          <button key={a.id} type="button" className="w-rowlink" onClick={() => navigate(`#wallet/receive/${coin.code}`)}>
            <span className="t">{an(a.label)}{a.isDefault ? <span className="w-badge w-badge--gold" style={{ marginLeft: 6 }}>{t('默认')}</span> : null}<i>{a.address}</i></span>
            <ChevronRight className="go" />
          </button>
        ))}
        <button type="button" className="w-rowlink" onClick={() => navigate(`#wallet/addresses/${chainKey}`)}>
          <span className="t">{t('管理地址')}<i>{t('同一链可以创建多个地址，收款分开好隔离风险')}</i></span>
          <ChevronRight className="go" />
        </button>
        <div className="w-label" style={{ marginTop: 18 }}>{t('最近记录')}</div>
        {txs.length === 0 ? <p className="w-note">{t('还没有这笔币的记录。')}</p> : txs.map((tx) => (
          <button key={tx.id} type="button" className="w-row" onClick={() => navigate(`#wallet/tx/${tx.id}`)}>
            <span className="w-avatar">{tx.type === 'in' ? t('收') : t('发')}</span>
            <span className="w-meta"><b>{tx.type === 'in' ? t('收到') : t('发送')} {tx.coin}</b><span>{tx.time} · {shortAddr(tx.address)}</span></span>
            <span className="w-amt"><b className={tx.type === 'in' ? 'w-up' : tx.type === 'out' && tx.status === 'failed' ? 'w-down' : ''}>{tx.type === 'in' ? '+' : '−'}{qty(tx.amount)}</b><span>{tx.status === 'success' ? t('成功') : tx.status === 'failed' ? t('失败') : t('待确认')}</span></span>
          </button>
        ))}
        <button type="button" className="w-linkbtn" style={{ marginTop: 8 }} onClick={() => navigate('#wallet/records')}>{t('查看全部记录 ›')}</button>
      </div>
    </div>
  );
}

function AddressList({ chain, navigate, goBack }) {
  const { t } = useLang();
  const an = useAddrName();
  const [label, setLabel] = useState('');
  const list = (activeAccount().addresses || []).filter((a) => a.chain === chain);
  const chainCode = chain === 'BTC' ? 'BTC' : 'ETH';
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={chain === 'BTC' ? t('BTC 地址') : t('EVM 地址')} onBack={() => goBack(`#wallet/coin/${chainCode}`)} />
      <div className="w-page">
        <p className="w-note">{t('同一代币可有多个地址，收款分开好隔离风险；默认地址用于首页收款。')}</p>
        {list.map((a) => (
          <div key={a.id} className="w-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <b style={{ fontSize: 14 }}>{an(a.label)}</b>
              {a.isDefault ? <span className="w-badge w-badge--gold">{t('默认')}</span> : null}
            </div>
            <p className="w-addr" style={{ textAlign: 'left', marginTop: 6 }}>{a.address}</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="button" className="w-btn w-btn--ghost" style={{ minHeight: 36, flex: 1, fontSize: 12 }} onClick={() => { setPendingReceive(a.address); navigate(`#wallet/receive/${chainCode}`); }}>{t('收款')}</button>
              {!a.isDefault ? (
                <button type="button" className="w-btn w-btn--panel" style={{ minHeight: 36, flex: 1, fontSize: 12 }} onClick={() => setDefaultAddress(a.id)}>{t('设为默认')}</button>
              ) : null}
            </div>
          </div>
        ))}
        <div className="w-card" style={{ background: 'var(--hb-bg)', boxShadow: 'inset 0 0 0 1px var(--hb-line)' }}>
          <b style={{ fontSize: 14 }}>{t('新建地址')}</b>
          <p>{t('为当前账户派生一个新地址，不增加新账户。')}</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('备注（选填）')}
              className="w-inline-input"
              style={{ flex: 1 }}
            />
            <button type="button" className="w-btn" style={{ minHeight: 44, padding: '0 18px', fontSize: 13 }} onClick={() => { addAddress(chain, label.trim()); setLabel(''); }}>{t('创建')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Receive({ code, navigate, goBack, setToast }) {
  const { t } = useLang();
  const an = useAddrName();
  const wallet = activeWallet();
  const coin = COINS.find((c) => c.code === code) || COINS[0];
  const chainKey = coin.chain === 'BTC' ? 'BTC' : 'EVM';
  const addrs = (activeAccount().addresses || []).filter((a) => a.chain === chainKey);
  // 从地址列表点「收款」时带上那张卡自己的地址，而不是永远给默认地址
  const [selected, setSelected] = useState(() => {
    const want = pendingReceiveOf();
    return (want && addrs.find((a) => a.address === want)?.id) || addrs.find((a) => a.isDefault)?.id || addrs[0]?.id;
  });
  const addr = addrs.find((a) => a.id === selected) || addrs[0];
  const netNote = coin.chain === 'BTC'
    ? t('仅支持 BTC 网络；转入其他链会永久丢失。')
    : t('仅支持 ETH / BSC / POL 网络；转入其他链会永久丢失。');
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={`${t('收款')} · ${coin.code}`} onBack={() => goBack(`#wallet/coin/${coin.code}`)} />
      <div className="w-page">
        <div className="w-chips">
          {addrs.map((a) => (
            <button key={a.id} type="button" className={`w-chip${selected === a.id ? ' is-on' : ''}`} onClick={() => setSelected(a.id)}>
              {an(a.label)}
            </button>
          ))}
          <button type="button" className="w-chip" onClick={() => navigate(`#wallet/addresses/${chainKey}`)}>{t('+ 新建')}</button>
        </div>
        {!addr ? (
          <div className="w-card">
            <b style={{ fontSize: 14 }}>{t('还没有这条链的地址')}</b>
            <p>{t('这个账户还没有这条链的地址，先创建一个再收款。')}</p>
            <button type="button" className="w-btn" style={{ marginTop: 10, minHeight: 44 }} onClick={() => navigate(`#wallet/addresses/${chainKey}`)}>{t('新建地址')}</button>
          </div>
        ) : (
          <>
            <Qr text={addr.address} />
            <div className="w-card" style={{ textAlign: 'center' }}>
              <div className="w-addr">{addr.address}</div>
              <p style={{ marginTop: 6 }}>{netNote}</p>
            </div>
          </>
        )}
        {addr ? <div className="w-copyrow">
          <button
            type="button"
            className="w-btn w-btn--ghost"
            onClick={async () => {
              // 只有系统真的写入剪贴板才提示成功（无 clipboard 时给手动复制的出路）
              if (!navigator.clipboard) { setToast?.(t('无法访问剪贴板，请长按地址手动复制。')); return; }
              try {
                await navigator.clipboard.writeText(addr?.address || '');
                setToast?.(t('地址已复制'));
              } catch {
                setToast?.(t('无法访问剪贴板，请长按地址手动复制。'));
              }
            }}
          >
            {t('复制地址')}
          </button>
          <button type="button" className="w-btn w-btn--ghost" onClick={() => navigate(`#wallet/coin/${coin.code}`)}>{t('币种详情')}</button>
        </div> : null}
      </div>
    </div>
  );
}

function Send({ code, navigate, goBack, setToast }) {
  const { t } = useLang();
  const w = useWallet();
  const coin = COINS.find((c) => c.code === code) || COINS[0];
  const acc = activeAccount();
  const [step, setStep] = useState(0);
  // 地址簿 / 地址列表点进来时带着地址，不再让用户回去复制
  const [to, setTo] = useState(() => pendingRecipientOf());
  const [amount, setAmount] = useState('');
  const [tier, setTier] = useState('std');
  const [pay, setPay] = useState(false);
  const risk = amlOf(to);
  const blocked = !!to && risk === 'high' && w.protection.blockOutgoing;
  const whitelistMiss = !!to && w.protection.whitelist && !inBook(to);
  const balance = acc.balances[coin.code] || 0;
  // 手续费只有 feeOf 一个出口：三档费率、稳定币付费、确认页、详情页与扣款同源
  const fee = feeOf(coin.code, tier, pay);
  const feeUSD = fee.qty * (COINS.find((c) => c.code === fee.coin)?.priceUSD || 0);
  const qtyNum = Number(amount) || 0;
  const sameFee = fee.coin === coin.code;
  const totalQty = sameFee ? qtyNum + fee.qty : qtyNum;
  const over = sameFee ? totalQty > balance : qtyNum > balance;
  const feeShort = !sameFee && (acc.balances[fee.coin] || 0) < fee.qty;
  const addrOk = isAddrLike(to);
  const canNext = addrOk && qtyNum > 0 && !over && !feeShort && risk !== 'high' && !whitelistMiss;
  const payDisabled = coin.chain === 'BTC' || coin.code === 'USDT';
  const feeText = `${fee.qty} ${fee.coin} · ${money2(feeUSD)}`;

  if (step === 1) {
    return (
      <div className="hb-app w-app w-no-nav">
        <TopBar title={t('Gas 设置')} onBack={() => setStep(0)} />
        <div className="w-page">
          <div className="w-seg">
            {[['slow', t('慢 · 30 分')], ['std', t('标准 · 5 分')], ['fast', t('快 · 1 分')]].map(([k, label]) => (
              <button key={k} type="button" className={tier === k ? 'is-on' : ''} onClick={() => setTier(k)}>{label}</button>
            ))}
          </div>
          <div className="w-card">
            <div className="w-kv"><span>{t('预计网络费')}</span><b>{feeText}</b></div>
            <div className="w-kv"><span>{t('预计到账')}</span><b>{tier === 'fast' ? t('1 分钟') : tier === 'slow' ? t('30 分钟') : t('5 分钟')}</b></div>
          </div>
          <div className="w-switchrow">
            <span className="t">{t('用稳定币付手续费')}<i>{payDisabled ? t('这笔交易不支持用稳定币付手续费。') : t('改用 USDT 支付网络费，不动用主币余额。')}</i></span>
            <button
              type="button"
              role="switch"
              aria-checked={pay && !payDisabled}
              aria-label={t('稳定币付手续费')}
              className={`w-switch${pay && !payDisabled ? ' is-on' : ''}`}
              onClick={() => setPay((v) => !v)}
              disabled={payDisabled}
            />
          </div>
          <div style={{ marginTop: 18 }}>
            <button type="button" className="w-btn w-btn--block" onClick={() => setStep(2)}>{t('下一步')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="hb-app w-app w-no-nav">
        <TopBar title={t('确认发送')} onBack={() => setStep(1)} />
        <div className="w-page">
          <div className="w-card">
            <div className="w-kv"><span>{t('收款地址')}</span><b style={{ wordBreak: 'break-all', textAlign: 'left', maxWidth: '62%' }}>{to}</b></div>
            <div className="w-kv"><span>{t('金额')}</span><b>{qty(qtyNum)} {coin.code}</b></div>
            <div className="w-kv"><span>{t('网络费')}</span><b>{fee.qty} {fee.coin} · {money2(feeUSD)}</b></div>
            <div className="w-kv" style={{ borderTop: '1px solid var(--hb-line)', marginTop: 4, paddingTop: 8 }}>
              <span>{t('合计扣除')}</span>
              <b>{sameFee ? `${qty(totalQty)} ${coin.code}` : `${qty(qtyNum)} ${coin.code} + ${fee.qty} ${fee.coin}`}</b>
            </div>
          </div>
          {risk === 'high' ? (
            <div className="w-banner w-banner--danger">
              <AlertTriangle />
              <div><b>{t('高风险地址')}</b><p>{t('命中风险名单；链上广播后不可撤回。')}</p></div>
            </div>
          ) : (
            <div className="w-banner w-banner--info"><Shield /><div><b>{t('AML 通过')}</b><p>{t('地址与交易均无风险命中。')}</p></div></div>
          )}
          <p className="w-note">{t('链上广播后不可撤回；地址填错无法找回。')}</p>
          <div style={{ marginTop: 18 }}>
            <HoldButton
              label={t('长按确认发送')}
              disabled={blocked || whitelistMiss || !qtyNum}
              onDone={() => {
                const res = sendTx({ coin: coin.code, to, amount: qtyNum, fee });
                if (res.ok) {
                  setToast?.(t('已提交'));
                  navigate(`#wallet/tx/${res.tx.id}`);
                } else {
                  setToast?.(res.reason === 'fee' ? t('手续费余额不足') : t('余额不足'));
                }
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={`${t('发送')} ${coin.code}`} onBack={() => goBack(`#wallet/coin/${coin.code}`)} right={t('记录')} onRight={() => navigate('#wallet/records')} />
      <div className="w-page">
        <label className="w-field">
          <span className="w-label">{t('收款地址')}</span>
          <input value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder={t('粘贴地址')} autoComplete="off" />
        </label>
        <div style={{ display: 'flex', gap: 12, marginTop: 6 }}>
          <button type="button" className="w-linkbtn" onClick={() => navigate('#wallet/book')}>{t('地址簿')}</button>
          <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--hb-muted)', alignSelf: 'center' }}>{t('可用')} {qty(balance)}</span>
        </div>
        {to && !addrOk ? <p className="w-note" style={{ color: 'var(--hb-warning-text)' }}>{t('地址格式不正确')}</p> : null}
        {to && addrOk ? (
          risk === 'high' ? (
            <div className="w-banner w-banner--danger"><AlertTriangle /><div><b>{t('高风险地址')}</b><p>{t('该地址被风险平台标记，已阻止继续。')}</p></div></div>
          ) : (
            <div className="w-banner w-banner--info"><Shield /><div><b>{t('AML 检测通过')}</b><p>{t('无风险命中')}</p></div></div>
          )
        ) : null}
        {whitelistMiss ? <p className="w-note" style={{ color: 'var(--hb-warning-text)' }}>{t('白名单已开启，只能向地址簿中的地址发送。')}</p> : null}
        <label className="w-field">
          <span className="w-label">{t('金额')}</span>
          <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0.00" inputMode="decimal" />
        </label>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          <span style={{ fontSize: 12, color: over ? 'var(--hb-danger)' : 'var(--hb-muted)' }}>
            {over ? t('超出可用余额') : `≈ ${money2(qtyNum * coin.priceUSD)}`}
          </span>
          <button type="button" className="w-linkbtn" onClick={() => setAmount(String(Math.max(0, +(balance - (sameFee ? fee.qty : 0)).toFixed(8))))}>{t('全部')}</button>
        </div>
        <div className="w-card">
          <div className="w-kv"><span>{t('网络费')}</span><b>{feeText}</b></div>
          <div className="w-kv"><span>{t('合计扣除')}</span><b>{sameFee ? `${qty(totalQty)} ${coin.code}` : `${qty(qtyNum)} ${coin.code} + ${fee.qty} ${fee.coin}`}</b></div>
        </div>
        {feeShort ? <p className="w-note" style={{ color: 'var(--hb-warning-text)' }}>{t('手续费余额不足')}</p> : null}
        <div style={{ marginTop: 18 }}>
          <button type="button" className="w-btn w-btn--block" disabled={!canNext} onClick={() => setStep(1)}>{t('下一步')}</button>
        </div>
      </div>
    </div>
  );
}

const groupByDay = (list) => {
  const map = new Map();
  list.forEach((x) => {
    const day = String(x.time).slice(0, 10);
    if (!map.has(day)) map.set(day, []);
    map.get(day).push(x);
  });
  return [...map.entries()];
};

function Records({ navigate, goBack }) {
  const { t } = useLang();
  const w = useWallet();
  const wallet = activeWallet();
  const [filter, setFilter] = useState('all');
  const all = accountTxs(activeAccount().id);
  const list = all.filter((x) => (filter === 'all' ? true : filter === 'failed' ? x.status === 'failed' : x.type === filter));
  const highList = all.filter((x) => x.risk === 'high' && !x.handled);
  const label = (tx) => (tx.status === 'success' ? t('成功') : tx.status === 'failed' ? t('失败') : t('待确认'));
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={t('交易记录')} onBack={() => goBack('#wallet')} />
      <div className="w-page">
        <div className="w-chips">
          {[['all', t('全部')], ['in', t('转入')], ['out', t('转出')], ['failed', t('失败')]].map(([k, text]) => (
            <button key={k} type="button" className={`w-chip${filter === k ? ' is-on' : ''}`} onClick={() => setFilter(k)}>{text}</button>
          ))}
        </div>
        {highList.length ? (
          <button type="button" className="w-banner w-banner--danger" style={{ width: '100%', border: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => navigate(`#wallet/tx/${highList[0].id}`)}>
            <AlertTriangle />
            <div><b>{highList.length} {t('笔高风险转入待处理')}</b><p>{t('资金来源被标记，建议暂停使用该地址收款。')}</p></div>
          </button>
        ) : null}
        <div className="w-list">
          {list.length === 0 ? <p className="w-note">{t('没有记录。')}</p> : groupByDay(list).map(([day, rows]) => (
            <div key={day}>
              <div className="w-datehead">{day} · {rows.length} {t('笔交易')}</div>
              {rows.map((tx) => (
                <button key={tx.id} type="button" className="w-row" onClick={() => navigate(`#wallet/tx/${tx.id}`)}>
                  <span className="w-avatar" style={{ background: tx.risk === 'high' ? 'var(--hb-danger-soft)' : 'var(--hb-panel)', color: tx.risk === 'high' ? 'var(--hb-danger)' : 'inherit' }}>
                    {tx.type === 'in' ? <ArrowDown style={{ width: 15, height: 15 }} /> : <ArrowUp style={{ width: 15, height: 15 }} />}
                  </span>
                  <span className="w-meta">
                    <b>{tx.type === 'in' ? t('收到') : t('发送')} {tx.coin}{tx.risk === 'high' ? <span className="w-badge w-badge--high" style={{ marginLeft: 5 }}>{t('高风险')}</span> : null}</b>
                    <span>{tx.time.slice(11)} · {shortAddr(tx.address)}</span>
                  </span>
                  <span className="w-amt">
                    <b className={tx.type === 'in' ? 'w-up' : tx.status === 'failed' ? 'w-down' : ''}>{tx.type === 'in' ? '+' : '−'}{qty(tx.amount)}</b>
                    <span>{label(tx)}</span>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TxDetail({ id, navigate, goBack, setToast }) {
  const { t } = useLang();
  const w = useWallet();
  const tx = accountTxs(activeAccount().id).find((x) => x.id === id);
  if (!tx) return <div className="hb-app w-app w-no-nav"><TopBar title={t('交易详情')} onBack={() => goBack('#wallet/records')} /><div className="w-page"><p className="w-note">{t('记录不存在。')}</p></div></div>;
  const st = tx.status === 'success' ? t('成功') : tx.status === 'failed' ? t('失败') : t('待确认');
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={t('交易详情')} onBack={() => goBack('#wallet/records')} />
      <div className="w-page">
        <div className="w-center">
          <div className="w-amount" style={{ marginTop: 8 }}>{tx.type === 'in' ? '+' : '−'}{qty(tx.amount)} {tx.coin}</div>
          <p className="w-note">{money2(tx.amount * priceOf(tx.coin))} · {tx.time}</p>
          <span className={`w-badge w-badge--${tx.status === 'failed' ? 'high' : tx.risk === 'high' ? 'high' : 'low'}`} style={{ marginTop: 8, display: 'inline-block' }}>
            {st}{tx.risk === 'high' ? ` · ${t('资金来源高风险')}` : ''}
          </span>
        </div>
        {tx.risk === 'high' ? (
          <div className="w-card w-card--danger">
            <h3>{t('AML 高风险')}</h3>
            <p>{t(tx.note)}{t('建议暂停使用该地址收款，资金隔离后再处理。')}</p>
          </div>
        ) : (
          <div className="w-banner w-banner--info"><Shield /><div><b>{t('AML 通过')}</b><p>{t(tx.note)}</p></div></div>
        )}
        <div className="w-card">
          <div className="w-kv"><span>{tx.type === 'in' ? t('发件地址') : t('收款地址')}</span><b>{tx.fullAddress}</b></div>
          <div className="w-kv"><span>{t('交易哈希')}</span><b style={{ wordBreak: 'break-all', textAlign: 'left', maxWidth: '62%' }}>{tx.hash}</b></div>
          <div className="w-kv"><span>{t('网络费')}</span><b>{tx.fee ? `${tx.fee.qty} ${tx.fee.coin}` : '—'}</b></div>
        </div>
        <p className="w-note">{t('AML 结果来自本地检测，不等同于司法认定；链上交易不可撤回。')}</p>
        {tx.risk === 'high' && !tx.handled ? (
          <div style={{ marginTop: 18 }}>
            <button type="button" className="w-btn w-btn--ghost w-btn--block" onClick={() => { markHandled(tx.id); setToast?.(t('已标记为已处理')); }}>{t('标记为已处理')}</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function AddressBook({ navigate, goBack }) {
  const { t } = useLang();
  const w = useWallet();
  const [q, setQ] = useState('');
  const k = q.trim().toLowerCase();
  const list = w.book.filter((b) => !k || b.name.toLowerCase().includes(k) || b.address.toLowerCase().includes(k));
  const coinOfBook = (b) => (b.networks.includes('BTC') ? 'BTC' : 'ETH');
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={t('地址簿')} onBack={() => goBack('#wallet')} right={t('新增')} onRight={() => navigate('#wallet/add-address')} />
      <div className="w-page">
        <div className="w-switchrow" style={{ paddingTop: 4 }}>
          <span className="t">{t('地址白名单')}<i>{t('开启后只能向地址簿中的地址发送')}</i></span>
          <button type="button" className={`w-switch${w.protection.whitelist ? ' is-on' : ''}`} onClick={() => toggleProtection('whitelist')} aria-label={t('地址白名单')} />
        </div>
        <div className="w-field">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('搜索名称或地址')} />
        </div>
        <div className="w-list">
          {list.map((b) => (
            <button key={b.id} type="button" className="w-row" onClick={() => { setPendingRecipient(b.address); navigate(`#wallet/send/${coinOfBook(b)}`); }}>
              <span className="w-avatar">{b.name.slice(0, 1)}</span>
              <span className="w-meta"><b>{t(b.name)}</b><span>{shortAddr(b.address)}</span></span>
              <span className="w-amt">
                {b.risk === 'high' ? <span className="w-badge w-badge--high">{t('高风险')}</span> : <span className="w-badge w-badge--soft">{b.networks.join(' · ')}</span>}
              </span>
            </button>
          ))}
        </div>
        <p className="w-note">{t('新增时地址会即时做 AML 检测；高风险不允许保存。')}</p>
      </div>
    </div>
  );
}

function AddAddress({ navigate, goBack }) {
  const { t } = useLang();
  const [name, setName] = useState('');
  const [addr, setAddr] = useState('');
  const [nets, setNets] = useState(['ETH']);
  const risk = amlOf(addr);
  const toggle = (n) => setNets((v) => (v.includes(n) ? v.filter((x) => x !== n) : [...v, n]));
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={t('新增地址')} onBack={() => goBack('#wallet/book')} />
      <div className="w-page">
        <label className="w-field"><span className="w-label">{t('名称')}</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('给这个地址起个名字')} /></label>
        <label className="w-field"><span className="w-label">{t('地址')}</span><input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder={t('粘贴地址')} /></label>
        {addr ? (
          risk === 'high'
            ? <div className="w-banner w-banner--danger"><AlertTriangle /><div><b>{t('高风险地址')}</b><p>{t('不允许保存到地址簿。')}</p></div></div>
            : <div className="w-banner w-banner--info"><Shield /><div><b>{t('AML 检测通过')}</b><p>{t('无风险命中')}</p></div></div>
        ) : null}
        <div className="w-label">{t('网络')}</div>
        <div className="w-chips">
          {['ETH', 'BSC', 'POL', 'BTC'].map((n) => (
            <button key={n} type="button" className={`w-chip${nets.includes(n) ? ' is-on' : ''}`} onClick={() => toggle(n)}>{n}</button>
          ))}
        </div>
        <p className="w-note">{t('BSC / POL 与 ETH 同址，可一次勾选；BTC 地址独立。')}</p>
        <div style={{ marginTop: 18 }}>
          <button
            type="button"
            className="w-btn w-btn--block"
            disabled={!name || !addr || risk === 'high' || nets.length === 0}
            onClick={() => { addBook({ name, address: addr, networks: nets }); navigate('#wallet/book'); }}
          >
            {t('保存地址')}
          </button>
        </div>
      </div>
    </div>
  );
}

function Protection({ goBack }) {
  const { t } = useLang();
  const w = useWallet();
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={t('交易防护')} onBack={() => goBack('#wallet/settings')} />
      <div className="w-page">
        <div className="w-switchrow">
          <span className="t">{t('转出高风险地址阻断')}<i>{t('命中即不允许继续；在确认页能看到命中项')}</i></span>
          <button type="button" className={`w-switch${w.protection.blockOutgoing ? ' is-on' : ''}`} onClick={() => toggleProtection('blockOutgoing')} aria-label={t('转出阻断')} />
        </div>
        <div className="w-switchrow">
          <span className="t">{t('转入高风险提醒')}<i>{t('只标记和提醒，不替你拒收；链上无法拦截入账')}</i></span>
          <button type="button" className={`w-switch${w.protection.alertIncoming ? ' is-on' : ''}`} onClick={() => toggleProtection('alertIncoming')} aria-label={t('转入提醒')} />
        </div>
        <div className="w-switchrow">
          <span className="t">{t('地址白名单')}<i>{t('开启后只能向地址簿中的地址发送')}</i></span>
          <button type="button" className={`w-switch${w.protection.whitelist ? ' is-on' : ''}`} onClick={() => toggleProtection('whitelist')} aria-label={t('地址白名单')} />
        </div>
        <div className="w-card">
          <h3>{t('检测范围')}</h3>
          <p>{t('转入、转出、地址簿新增都会触发地址 AML；交易确认后额外做一次交易 AML。检测结果只在本机展示。')}</p>
        </div>
        <p className="w-note">{t('关闭阻断后，确认页仍会提示风险，由你自己决定是否继续。')}</p>
      </div>
    </div>
  );
}

function Wallets({ navigate, goBack }) {
  const { t } = useLang();
  const nm = useName();
  const w = useWallet();
  const wallet = activeWallet();
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={t('钱包管理')} onBack={() => goBack('#wallet/settings')} right={t('新建')} onRight={() => navigate('#wallet/setup')} />
      <div className="w-page">
        {w.wallets.map((it) => (
          <div key={it.id} className="w-card" style={it.id === wallet.id ? { background: 'var(--hb-gold-soft)', boxShadow: 'inset 0 0 0 1px var(--hb-gold-line)' } : undefined}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <b style={{ fontSize: 14 }}>{nm(it.name)}</b>
              {!it.backedUp ? <span className="w-badge w-badge--mid">{t('未备份')}</span> : null}
              {it.id === wallet.id ? <span className="w-badge w-badge--gold">{t('当前')}</span> : null}
            </div>
            <p>{it.accounts.length} {t('个账户')} · {it.accounts.reduce((n, a) => n + (a.addresses || []).length, 0)} {t('个地址')}</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              {it.id !== wallet.id ? (
                <button type="button" className="w-btn w-btn--panel" style={{ minHeight: 36, flex: 1, fontSize: 12 }} onClick={() => { setActive(it.id); navigate('#wallet'); }}>{t('切换')}</button>
              ) : null}
              {it.accounts.map((a) => (
                <span key={a.id} className="w-badge w-badge--soft">{t(a.name)}</span>
              ))}
            </div>
          </div>
        ))}
        <div className="w-actions" style={{ marginTop: 16 }}>
          <button type="button" className="w-btn w-btn--ghost" onClick={() => navigate('#wallet/setup')}>{t('新建钱包')}</button>
          <button type="button" className="w-btn w-btn--ghost" onClick={() => navigate('#wallet/setup/import')}>{t('导入钱包')}</button>
        </div>
      </div>
    </div>
  );
}

function Password({ goBack, setToast }) {
  const { t } = useLang();
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const ok = next.length >= 12 && /[A-Z]/.test(next) && /[a-z]/.test(next) && /\d/.test(next) && /[^A-Za-z0-9]/.test(next) && next === confirm;
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar title={t('修改钱包密码')} onBack={() => goBack('#wallet/settings')} />
      <div className="w-page">
        <label className="w-field"><span className="w-label">{t('新密码')}</span><input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder={t('至少 12 位')} /></label>
        <label className="w-field"><span className="w-label">{t('确认新密码')}</span><input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t('再输一次')} /></label>
        <p className="w-note">{t('至少 12 位，含英文大小写、数字与特殊字符。')}</p>
        <div style={{ marginTop: 18 }}>
          <button type="button" className="w-btn w-btn--block" disabled={!ok} onClick={() => { setPassword(next); setToast?.(t('密码已修改')); goBack('#wallet/settings'); }}>{t('保存')}</button>
        </div>
      </div>
    </div>
  );
}

function PinSheet({ title, note, onPass, onClose }) {
  const { t } = useLang();
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <div className="w-masklayer" onClick={onClose}>
      <div className="w-sheet" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {note ? <p className="w-note">{note}</p> : null}
        <label className="w-field">
          <span className="w-label">{t('PIN')}</span>
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setBad(false); }}
            placeholder={t('6 位数字')}
          />
        </label>
        {bad ? <p className="w-note" style={{ color: 'var(--hb-danger)' }}>{t('PIN 不正确')}</p> : null}
        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="w-btn w-btn--block"
            disabled={pin.length !== 6}
            onClick={() => { if (checkPin(pin)) { setBad(false); onPass(); } else { setBad(true); } }}
          >
            {t('确认')}
          </button>
        </div>
        <button type="button" className="w-btn w-btn--ghost w-btn--block" style={{ marginTop: 8 }} onClick={onClose}>{t('取消')}</button>
      </div>
    </div>
  );
}

function Settings({ navigate, goBack, setToast }) {
  const { t } = useLang();
  const nm = useName();
  const w = useWallet();
  const wallet = activeWallet();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [resetArm, setResetArm] = useState(false);
  const [gate, setGate] = useState(null);            // 'backup' | 'delete' | 'reset'
  const [backupMode, setBackupMode] = useState('words');
  const [revealed, setRevealed] = useState(false);
  const [about, setAbout] = useState(false);

  const closeGate = () => { setGate(null); setRevealed(false); };
  const openBackup = (mode) => { setBackupMode(mode); setRevealed(false); setGate('backup'); };
  const copy = async (text, ok) => {
    if (!navigator.clipboard) { setToast?.(t('无法访问剪贴板，请长按复制。')); return; }
    try { await navigator.clipboard.writeText(text); setToast?.(ok); }
    catch { setToast?.(t('无法访问剪贴板，请长按复制。')); }
  };

  return (
    <div className="hb-app w-app">
      <div className="w-page">
        <h1 className="w-display">{t('我的')}</h1>
        <p className="w-lead">{nm(wallet.name)} · {wallet.backedUp ? t('已备份') : t('未备份')}</p>
        <div className="w-list" style={{ marginTop: 12 }}>
          <button type="button" className="w-rowlink" onClick={() => navigate('#wallet/password')}>
            <span className="t">{t('修改钱包密码')}<i>{t('至少 12 位，可用来解锁钱包')}</i></span><ChevronRight className="go" />
          </button>
          {(wallet.words || []).length ? (
            <button type="button" className="w-rowlink" onClick={() => openBackup('words')}>
              <span className="t">{t('查看助记词')}<i>{t('需要 PIN 验证；助记词是找回钱包的唯一方式')}</i></span><ChevronRight className="go" />
            </button>
          ) : null}
          <button type="button" className="w-rowlink" onClick={() => openBackup('key')}>
            <span className="t">{t('导出私钥')}<i>{t('只用于导入到其他钱包；需要 PIN 验证')}</i></span><ChevronRight className="go" />
          </button>
          <div className="w-switchrow">
            <span className="t">{t('生物识别与 PIN')}<i>{w.biometric ? t('可用指纹或面容解锁') : t('已关闭，只能用 PIN 或钱包密码解锁')}</i></span>
            <button type="button" role="switch" aria-checked={w.biometric} aria-label={t('生物识别')} className={`w-switch${w.biometric ? ' is-on' : ''}`} onClick={() => setBiometric(!w.biometric)} />
          </div>
          <div className="w-switchrow" style={{ flexWrap: 'wrap' }}>
            <span className="t">{t('自动锁定')}<i>{t('离开')} {w.autoLock} {t('分钟后自动锁定')}</i></span>
          </div>
          <div className="w-chips" style={{ marginTop: -4, marginBottom: 8 }}>
            {[1, 5, 15, 30].map((m) => (
              <button key={m} type="button" className={`w-chip${w.autoLock === m ? ' is-on' : ''}`} onClick={() => setAutoLock(m)}>{m} {t('分钟')}</button>
            ))}
          </div>
          <button type="button" className="w-rowlink" onClick={() => navigate('#wallet/protection')}>
            <span className="t">{t('交易防护')}<i>{t('转出阻断、转入提醒、地址白名单')}</i></span><ChevronRight className="go" />
          </button>
          <button type="button" className="w-rowlink" onClick={() => navigate('#wallet/wallets')}>
            <span className="t">{t('钱包管理')}<i>{w.wallets.length} {t('个钱包')}</i></span><ChevronRight className="go" />
          </button>
          <button type="button" className="w-rowlink" onClick={() => setAbout(true)}>
            <span className="t">{t('关于钱包')}<i>{t('自托管说明与数据口径')}</i></span><ChevronRight className="go" />
          </button>
          <button type="button" className="w-rowlink" onClick={() => { lockWallet(); navigate('#wallet/unlock'); }}>
            <span className="t">{t('锁定钱包')}</span><Lock style={{ width: 15, height: 15, color: 'var(--hb-muted)' }} />
          </button>
          {resetArm ? (
            <div className="w-card" style={{ background: 'var(--hb-warning-soft)' }}>
              <b style={{ fontSize: 14 }}>{t('确认重置数据？')}</b>
              <p>{t('所有钱包、账户与记录会恢复初始状态，这个操作不可撤销。')}</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button type="button" className="w-btn w-btn--danger" style={{ flex: 1, minHeight: 44, fontSize: 13 }} onClick={() => { setGate('reset'); }}>{t('确认重置')}</button>
                <button type="button" className="w-btn w-btn--panel" style={{ flex: 1, minHeight: 44, fontSize: 13 }} onClick={() => setResetArm(false)}>{t('取消')}</button>
              </div>
            </div>
          ) : (
            <button type="button" className="w-rowlink" onClick={() => setResetArm(true)}>
              <span className="t">{t('重置数据')}<i>{t('恢复初始钱包与记录')}</i></span><RefreshCw style={{ width: 15, height: 15, color: 'var(--hb-muted)' }} />
            </button>
          )}
        </div>
        <div style={{ marginTop: 18 }}>
          {confirmDelete ? (
            <button type="button" className="w-btn w-btn--danger w-btn--block" onClick={() => setGate('delete')}>
              {t('再点一次，确认删除')} {nm(wallet.name)}
            </button>
          ) : (
            <button type="button" className="w-btn w-btn--danger w-btn--block" onClick={() => setConfirmDelete(true)}>{t('删除钱包')}</button>
          )}
          <p className="w-note w-center">{t('删除后助记词仍可恢复资产；未备份的钱包删除后无法找回。')}</p>
        </div>
      </div>

      {gate === 'backup' ? (
        revealed ? (
          <div className="w-masklayer" onClick={closeGate}>
            <div className="w-sheet" onClick={(e) => e.stopPropagation()}>
              <h3>{backupMode === 'words' ? t('查看助记词') : t('导出私钥')}</h3>
              <p className="w-note">{backupMode === 'words' ? t('助记词只在这次验证后显示，关闭即隐藏。') : t('私钥只在这次验证后显示，关闭即隐藏。')}</p>
              {backupMode === 'words' && !(wallet.words || []).length ? (
                <p className="w-note">{t('这个钱包由私钥导入，没有助记词。')}</p>
              ) : backupMode === 'words' ? (
                <div className="w-words">
                  {(wallet.words || []).map((word, i) => (
                    <span key={`${word}-${i}`} className="w-word"><i>{i + 1}</i><b>{word}</b></span>
                  ))}
                </div>
              ) : (
                <>
                  <div className="w-secret">{privateKeyOf(wallet.id)}</div>
                  <button type="button" className="w-btn w-btn--ghost w-btn--block" style={{ marginTop: 8 }} onClick={() => copy(privateKeyOf(wallet.id), t('私钥已复制'))}>{t('复制私钥')}</button>
                </>
              )}
              <button type="button" className="w-btn w-btn--block" style={{ marginTop: 8 }} onClick={closeGate}>{t('关闭')}</button>
            </div>
          </div>
        ) : (
          <PinSheet
            title={backupMode === 'words' ? t('查看助记词') : t('导出私钥')}
            note={t('先验证 6 位 PIN。内容只在这次验证后显示，关闭即隐藏。')}
            onPass={() => setRevealed(true)}
            onClose={closeGate}
          />
        )
      ) : null}

      {gate === 'delete' ? (
        <PinSheet
          title={t('删除钱包')}
          note={t('删除前需要验证 PIN。未备份的钱包删除后无法找回。')}
          onPass={() => { deleteWallet(); closeGate(); setConfirmDelete(false); setToast?.(t('钱包已删除')); navigate('#wallet'); }}
          onClose={() => setGate(null)}
        />
      ) : null}

      {gate === 'reset' ? (
        <PinSheet
          title={t('确认重置数据？')}
          note={t('重置会恢复初始钱包与记录，验证 PIN 后执行。')}
          onPass={() => { resetWalletDemo(); closeGate(); setResetArm(false); setToast?.(t('已重置')); navigate('#wallet'); }}
          onClose={() => setGate(null)}
        />
      ) : null}

      {about ? (
        <div className="w-masklayer" onClick={() => setAbout(false)}>
          <div className="w-sheet" onClick={(e) => e.stopPropagation()}>
            <h3>{t('关于钱包')}</h3>
            <p className="w-note">{t('资产在链上。助记词与私钥只存在这台设备，平台不托管，也无法代为找回或撤销链上交易。')}</p>
            <p className="w-note">{t('行情、AML 结果与手续费为本地数据，不代表真实市场报价。')}</p>
            <button type="button" className="w-btn w-btn--block" style={{ marginTop: 14 }} onClick={() => setAbout(false)}>{t('知道了')}</button>
          </div>
        </div>
      ) : null}

      <WalletNav current="settings" navigate={navigate} hasWallet={!!wallet} />
    </div>
  );
}

// K 线按币种与周期派生，避免所有币共用同一张图
const CANDLE_BASE = { BTC: 11, ETH: 23, USDT: 5, POL: 17, BNB: 7 };
const candlesOf = (code, tier) => {
  const step = { '1 时': 7, '1 日': 13, '1 周': 17, '1 月': 23 }[tier] || 13;
  const base = CANDLE_BASE[code] || 11;
  return Array.from({ length: 14 }).map((_, i) => {
    const y = 8 + ((base * (i + 3) * step) % 40);
    const h = 8 + ((base + i * 5) % 18);
    return [y, h, (base + i * step) % 3 !== 0 ? 1 : 0];
  });
};
// 市值 / 24h 成交 / 流通量：每个币自己一组，不再所有币共用一组数字
const STATS = {
  BTC: ['US$ 1.32T', 'US$ 40.2B', '19.8M BTC'],
  ETH: ['US$ 385.6B', 'US$ 16.8B', '120.4M ETH'],
  USDT: ['US$ 141.2B', 'US$ 61.2B', '141.2B USDT'],
  POL: ['US$ 4.8B', 'US$ 190M', '10.4B POL'],
  BNB: ['US$ 90.2B', 'US$ 2.1B', '146.2M BNB'],
};

function Market({ navigate, goBack }) {
  const { t } = useLang();
  const w = useWallet();
  const [filter, setFilter] = useState('all');
  const list = filter === 'up' ? COINS.filter((c) => c.change > 0)
    : filter === 'fav' ? COINS.filter((c) => (w.favorites || []).includes(c.code))
      : COINS;
  return (
    <div className="hb-app w-app">
      <div className="w-page">
        <EnvPill onInvest={() => navigate(walletEntry())} />
        <h1 className="w-display">{t('行情')}</h1>
        <div className="w-chips" style={{ marginTop: 10 }}>
          {[['all', t('全部')], ['fav', t('自选')], ['up', t('涨幅')]].map(([k, label]) => (
            <button key={k} type="button" className={`w-chip${filter === k ? ' is-on' : ''}`} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
        <div className="w-list">
          {list.length === 0 ? <p className="w-note">{t('还没有自选的币种。')}</p> : list.map((c) => (
            <div key={c.code} className="w-marketrow">
              <button type="button" className="w-row" onClick={() => navigate(`#wallet/market-detail/${c.code}`)}>
                <span className="w-coin" style={{ background: c.color }}>{ICON[c.code]}</span>
                <span className="w-meta"><b>{c.code}</b><span>{c.name}</span></span>
                <Spark data={SPARK[c.code]} up={c.change >= 0} />
                <span className="w-amt" style={{ marginLeft: 8 }}>
                  <b>{money(c.priceUSD)}</b>
                  <span className={c.change > 0 ? 'w-up' : c.change < 0 ? 'w-down' : ''}>{c.change > 0 ? '+' : ''}{c.change}%</span>
                </span>
              </button>
              <button
                type="button"
                className={`w-star${isFavorite(c.code) ? ' is-on' : ''}`}
                aria-label={isFavorite(c.code) ? t('取消自选') : t('加入自选')}
                aria-pressed={isFavorite(c.code)}
                onClick={() => toggleFavorite(c.code)}
              >
                <Star />
              </button>
            </div>
          ))}
        </div>
      </div>
      <WalletNav current="market" navigate={navigate} hasWallet />
    </div>
  );
}

function MarketDetail({ code, goBack }) {
  const { t } = useLang();
  const coin = COINS.find((c) => c.code === code) || COINS[0];
  const [tier, setTier] = useState('1 日');
  const candles = candlesOf(coin.code, tier);
  const stat = STATS[coin.code] || STATS.BTC;
  const fav = isFavorite(coin.code);
  return (
    <div className="hb-app w-app w-no-nav">
      <TopBar
        title={coin.code}
        onBack={() => goBack('#wallet/market')}
        right={<Star className={`w-starbtn${fav ? ' is-on' : ''}`} />}
        onRight={() => toggleFavorite(coin.code)}
      />
      <div className="w-page">
        <div className="w-amount">{money(coin.priceUSD)}</div>
        <p className="w-note">{hkd(coin.priceUSD)} <span className={coin.change > 0 ? 'w-up' : 'w-down'}>{coin.change > 0 ? '+' : ''}{coin.change}%</span></p>
        <div className="w-chart">
          <svg viewBox="0 0 230 118" preserveAspectRatio="none" aria-hidden="true">
            {candles.map(([y, h, up], i) => (
              <g key={i}>
                <rect x={6 + i * 16} y={y} width="9" height={Math.max(8, h)} fill={up ? 'var(--hb-success)' : 'var(--hb-danger)'} />
                <rect x={10 + i * 16} y={y - 6} width="1.2" height={h + 14} fill={up ? 'var(--hb-success)' : 'var(--hb-danger)'} />
              </g>
            ))}
          </svg>
        </div>
        <div className="w-chips" style={{ marginTop: 8 }}>
          {['1 时', '1 日', '1 周', '1 月'].map((x) => (
            <button key={x} type="button" className={`w-chip${tier === x ? ' is-on' : ''}`} onClick={() => setTier(x)}>{t(x)}</button>
          ))}
        </div>
        <div className="w-card" style={{ padding: '4px 12px' }}>
          <div className="w-kv"><span>{t('市值')}</span><b>{stat[0]}</b></div>
          <div className="w-kv"><span>{t('24h 成交')}</span><b>{stat[1]}</b></div>
          <div className="w-kv"><span>{t('流通量')}</span><b>{stat[2]}</b></div>
        </div>
        <p className="w-note">{t('行情只读，不提供交易入口。')}</p>
      </div>
    </div>
  );
}

function Discover({ navigate, goBack }) {
  const { t } = useLang();
  const w = useWallet();
  const [pick, setPick] = useState(null);
  const [cat, setCat] = useState('全部');
  const list = cat === '全部' ? w.dapps : w.dapps.filter((d) => d.category === cat);
  return (
    <div className="hb-app w-app">
      <div className="w-page">
        <EnvPill onInvest={() => navigate(walletEntry())} />
        <h1 className="w-display">{t('发现')}</h1>
        <div className="w-chips" style={{ marginTop: 10 }}>
          {['全部', 'DeFi', 'NFT'].map((c) => (
            <button key={c} type="button" className={`w-chip${cat === c ? ' is-on' : ''}`} onClick={() => setCat(c)}>{c === '全部' ? t('全部') : c}</button>
          ))}
        </div>
        <div className="w-grid2">
          {list.map((d) => (
            <button key={d.id} type="button" className="w-dapp" onClick={() => setPick(d)}>
              <span className="ic" style={{ color: d.color }}>{d.glyph}</span>
              <b>{d.name}</b>
              <span>{t(d.desc)}</span>
              {d.audited ? <span className="tag">{t('已审计')}</span> : null}
            </button>
          ))}
        </div>
        <p className="w-note">{t('这里只展示目录；连接与签名需要真实 DApp，不在本期。')}</p>
      </div>
      <WalletNav current="discover" navigate={navigate} hasWallet />
      {pick ? (
        <div className="w-masklayer" onClick={() => setPick(null)}>
          <div className="w-sheet" onClick={(e) => e.stopPropagation()}>
            <h3>{pick.name}</h3>
            <p className="w-note">{t(pick.desc)}</p>
            <p className="w-note">{t('真实钱包里点开是内置浏览器与连接/签名；这一步需要真实 DApp，不在本期。')}</p>
            <button type="button" className="w-btn w-btn--block" style={{ marginTop: 14 }} onClick={() => setPick(null)}>{t('知道了')}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
