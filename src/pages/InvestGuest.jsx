import { useLang } from '../i18n';

// 投资页 · 游客态（2026-12-02）
//
// 形态：内容写死的静态页面，不是一张图。
// 第一性原理：图当初只为了「不承载用户数据 / 不含会变动的数字 / 不可长按复制」，
// 这三条 DOM 都能做到——数据是常量、数字不写、user-select: none。
// 而图做不到的：精确可点、读屏、随语言切换、高分屏不失真。
// 所以这里才是正确形态；PNG 只在对外物料时由本页截图生成（单一事实源）。
//
// 四条纪律（别回退）：
// 1. 不出现会过期的数字：数量、年份一概不写，值位是骨架条。
// 2. 不写平台不提供的东西：字段只写档案里真有的（融资历程 / 资料来源）。
//    份额、门槛、费率一律不出现——游客看到的每一项，登录后必须真的存在。
// 3. 公司名用占位字符做模糊底，不用真名——真名即使模糊，OCR 也可能还原。
// 4. 图内所有按钮都是真按钮：游客点了就去登录，文案写「登入後查看檔案」而不是「查看檔案」。

const T = {
  hero: '投资全球头部企业',
  lede: '档案、融资历程与交易结构只向已认证的专业投资者开放；平台不透过线上渠道募集或销售任何产品。',
  signin: '登录',
  allocation: '融资历程',
  minimum: '资料来源',
  cta: '登录后查看档案',
  ctaEnquire: '登录后咨询',
  why: '为什么选择 HighBlock',
  why1: '持牌营运',
  why1d: '持有香港证监会第 1、4、9 类牌照',
  why2: '持续扩充的研究覆盖',
  why2d: '每份档案附资料来源，可回溯至原文',
  why3: '一对一客户经理',
  why3d: '意向与资料申请由客户经理线下跟进',
  how: '如何参与',
  s1: '完成身份与专业投资者认证',
  s2: '浏览研究档案',
  s3: '就感兴趣的项目预约咨询',
  s4: '客户经理线下跟进您的咨询',
  disc: '过往项目资料仅供参考，不构成任何投资产品的要约、招揽或投资建议。本页不展示份额、门槛及费率；图示为示意，不代表实际数据。',
  entity: '证券服务由 HighBlock Securities Limited 提供',
};

const CARDS = [
  {
    key: 'ai',
    maskW: 104,
    tag: 'AI 龙头',
    fit: '关注方向：通用人工智能与算力基础设施',
    badge: '长期赛道',
    claim: '参与下一代计算平台的成长',
    fig: 'curve',
    note: '融资历程示意，不代表未来表现',
  },
  {
    key: 'space',
    maskW: 112,
    tag: '商业航天',
    fit: '关注方向：商业航天与太空基础设施',
    badge: '稀缺资产',
    claim: '全球商业发射市场的领先者',
    fig: 'orbit',
    note: '能力迭代节点示意',
  },
  {
    key: 'internet',
    maskW: 96,
    tag: '互联网',
    fit: '关注方向：内容平台与跨境电商',
    badge: '现金流',
    claim: '全球化流量与商业化能力',
    fig: 'bars',
    note: '业务规模变化示意',
    duo: [
      { t: '全球化收入', d: '海外业务占比持续提升' },
      { t: '上市预期', d: '估值锚点由公开市场决定' },
    ],
  },
  {
    key: 'safe',
    maskW: 100,
    tag: 'AI 安全',
    fit: '关注方向：AI 安全与企业级应用',
    badge: '企业级',
    claim: '企业市场的直接受益者',
    fig: 'nodes',
    note: '企业级合作网络示意',
  },
];

// 四种图例：曲线 / 轨道 / 柱状 / 节点。四张卡同模会疲劳，每张一套。
function Figure({ kind }) {
  if (kind === 'curve') {
    return (
      <svg viewBox="0 0 310 68" width="100%" height="68" aria-hidden="true">
        <defs>
          <linearGradient id="ig-curve" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C4A465" stopOpacity=".4" />
            <stop offset="100%" stopColor="#C4A465" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M4 62 L62 57 L114 49 L164 37 L214 25 L264 15 L306 6 L306 66 L4 66 Z" fill="url(#ig-curve)" />
        <path d="M4 62 L62 57 L114 49 L164 37 L214 25 L264 15 L306 6" fill="none" stroke="#C4A465" strokeWidth="1.5" />
      </svg>
    );
  }
  if (kind === 'orbit') {
    return (
      <svg viewBox="0 0 310 76" width="100%" height="76" aria-hidden="true">
        <circle cx="155" cy="150" r="118" fill="none" stroke="#C4A465" strokeOpacity=".3" strokeWidth="1" />
        <path d="M28 62 Q 96 54 140 34 T 292 8" fill="none" stroke="#C4A465" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="28" cy="62" r="3" fill="#8A6D3B" />
        <circle cx="140" cy="34" r="3" fill="#8A6D3B" />
        <circle cx="292" cy="8" r="4.5" fill="#C4A465" stroke="#8A6D3B" strokeWidth="1" />
      </svg>
    );
  }
  if (kind === 'bars') {
    return (
      <svg viewBox="0 0 310 64" width="100%" height="64" aria-hidden="true">
        <rect x="6" y="44" width="34" height="18" fill="#C4A465" fillOpacity=".34" />
        <rect x="56" y="36" width="34" height="26" fill="#C4A465" fillOpacity=".46" />
        <rect x="106" y="27" width="34" height="35" fill="#C4A465" fillOpacity=".58" />
        <rect x="156" y="18" width="34" height="44" fill="#C4A465" fillOpacity=".7" />
        <rect x="206" y="10" width="34" height="52" fill="#C4A465" fillOpacity=".82" />
        <rect x="256" y="2" width="34" height="60" fill="#C4A465" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 310 78" width="100%" height="78" aria-hidden="true">
      <g stroke="#C4A465" strokeOpacity=".55" strokeWidth="1">
        <line x1="155" y1="39" x2="72" y2="16" /><line x1="155" y1="39" x2="238" y2="16" />
        <line x1="155" y1="39" x2="48" y2="52" /><line x1="155" y1="39" x2="262" y2="52" />
        <line x1="155" y1="39" x2="104" y2="70" /><line x1="155" y1="39" x2="206" y2="70" />
      </g>
      <circle cx="155" cy="39" r="9" fill="#C4A465" />
      <g fill="#fff" stroke="#8A6D3B" strokeWidth="1">
        <circle cx="72" cy="16" r="5" /><circle cx="238" cy="16" r="5" />
        <circle cx="48" cy="52" r="5" /><circle cx="262" cy="52" r="5" />
        <circle cx="104" cy="70" r="5" /><circle cx="206" cy="70" r="5" />
      </g>
    </svg>
  );
}

export default function InvestGuest({ navigate }) {
  const { t, lang } = useLang();

  return (
    <div className="ig hb-app">
      <div className="ig-top">
        <span className="ig-brand">HighBlock</span>
        <button type="button" onClick={() => navigate('#login')}>{t(T.signin)}</button>
      </div>

      <div className="ig-hero">
        <div className="ig-eyebrow">Private Markets</div>
        <h1 className={`ig-h1${lang === 'en' ? ' ig-h1--en' : ''}`}>{t(T.hero)}</h1>
        <p className="ig-lede">{t(T.lede)}</p>
      </div>

      <div className="ig-sec">
        {CARDS.map((c) => (
          <article className="ig-card" key={c.key}>
            <div className="ig-chead">
              {/* 占位字符做模糊底：真名即使模糊也可能被 OCR 还原，这里彻底不留真名 */}
              <span className="ig-nmask" style={{ width: c.maskW }}>
                <span className="ig-ng" aria-hidden="true">████████</span>
                <span className="ig-nv" />
              </span>
              <span className="ig-tag">{t(c.tag)}</span>
            </div>

            <p className="ig-fit">{t(c.fit)}</p>

            <div className="ig-datarow">
              <div><span className="ig-k">{t(T.allocation)}</span><span className="ig-sb" style={{ width: '78%' }} /></div>
              <div><span className="ig-k">{t(T.minimum)}</span><span className="ig-sb" style={{ width: '62%' }} /></div>
            </div>

            <div className="ig-claim">
              <div className="ig-claimhead">
                <span className="ig-badge">{t(c.badge)}</span>
                <h3 className="ig-claimh">{t(c.claim)}</h3>
              </div>
              <div className="ig-fig">
                <Figure kind={c.fig} />
                <p className="ig-fignote">{t(c.note)}</p>
              </div>
              {c.duo ? (
                <div className="ig-duo">
                  {c.duo.map((d) => (
                    <div className="ig-cell" key={d.t}>
                      <div className="ig-cell-t">{t(d.t)}</div>
                      <p className="ig-cell-d">{t(d.d)}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <button type="button" className="ig-btn" onClick={() => navigate('#login')}>{t(T.cta)}</button>
          </article>
        ))}
      </div>

      <div className="ig-sec">
        <section className="ig-card">
          <h2 className="ig-h2">{t(T.why)}</h2>
          <div className="ig-feats">
            <div className="ig-feat"><span className="ig-ring">✓</span><div><div className="ig-ft">{t(T.why1)}</div><p className="ig-fd">{t(T.why1d)}</p></div></div>
            <div className="ig-feat"><span className="ig-ring">✓</span><div><div className="ig-ft">{t(T.why2)}</div><p className="ig-fd">{t(T.why2d)}</p></div></div>
            <div className="ig-feat"><span className="ig-ring">✓</span><div><div className="ig-ft">{t(T.why3)}</div><p className="ig-fd">{t(T.why3d)}</p></div></div>
          </div>
        </section>
      </div>

      <div className="ig-sec">
        <section className="ig-card">
          <h2 className="ig-h2">{t(T.how)}</h2>
          <div className="ig-steps">
            <div className="ig-step"><span className="ig-num">1</span><span>{t(T.s1)}</span></div>
            <div className="ig-step"><span className="ig-num">2</span><span>{t(T.s2)}</span></div>
            <div className="ig-step"><span className="ig-num">3</span><span>{t(T.s3)}</span></div>
            <div className="ig-step"><span className="ig-num">4</span><span>{t(T.s4)}</span></div>
          </div>
          <button type="button" className="ig-btn" onClick={() => navigate('#login')}>{t(T.ctaEnquire)}</button>
        </section>
      </div>

      <div className="ig-foot">
        <p className="ig-disc">{t(T.disc)}</p>
        <div className="ig-entity">{t(T.entity)}</div>
      </div>
    </div>
  );
}
