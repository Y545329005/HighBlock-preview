import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Briefcase, Check, Compass, Landmark, ShieldCheck, Users,
} from 'lucide-react';
import { useLang } from '../i18n';
import { currentUser, submitConsultLead } from '../mock/data';
import PrivacyList from './PrivacyList';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

/* ===== RWA 代幣化落地頁（2026-12-14 建；2026-12-15 整頁重排）=====
   定位：服務介紹 + 留資（B2B 線索頁），不是產品落地頁。
   我們目前沒有可投的 RWA 產品、沒有合作發行方，服務邊界也只到「先掛著引流，細則按客戶談」，
   所以本頁不照搬 OSL 的產品卡（交易頻率 / 最低投資 / 計價幣種）與「SFC 認可」背書。

   2026-12-15 重排（不是逐句刪字）：只回答三個問題——你們做什麼 / 憑什麼信 / 怎麼開始。
   - 刪「什麼是 RWA？」整段（含三節點流轉圖）：對象是機構與專業投資者，RWA 是常識；
     定義一句話已寫在 hero 副文，再教一遍只是把表單往下推。
   - 刪「為什麼選擇 HighBlock」三行：其中兩條是自我表揚（同一賬戶體系 / 客戶經理一對一），
     降級為可核實的資質三行（牌照 / 主體 / 對象）；自誇不構成差異化。
   - 刪「合作路徑」原三步與頁尾注（第 1 步就是表單、第 3 步是空話）。
   同日再補實質（刪完太單薄）：每一塊必須回答買方一個決策問題，而不是加回解釋——
   - 服務三行補「產出什麼」（產出清單是買方判斷能不能合作的依據）；
   - 新增「適用對象」三類（讓訪客自我對號，也讓不合適的人早點走）；
   - 推進改成四步、每步寫交付物（原三步只有動作名，等於空話）；
   - 資質從一行擴成三行（牌照 / 主體 / 對象）。

   文案紅線（後人改文案前先讀，違反任一條就是虛假宣傳）：
   1. 禁止出現：SFC 認可、持牌代幣化平台、收益 / 回報 / 保本 / 低風險 / 高流動性、市場份額數字；
   2. 三格能力寫的是「可討論的方向 / 可對接的資源」，不寫「我們發行 / 我們託管」；
   3. 必須保留：僅向機構及專業投資者提供、不構成要約或招攬、風險提示；
   4. 全頁只有一個轉化動作：內嵌表單（聯絡團隊 CTA 滾到本頁表單並聚焦姓名，不跳 #consult）。
      沒有第二個 CTA（「了解服務」類）——頁面本身就是服務說明，它沒有獨立目的地。

   資料：表單進 consultLeads，source='rwa'，後台「諮詢線索」按來源可篩。
   訪客可提交（PUBLIC_PATHS）；登入了就帶出姓名與電郵。 */

const PHONE_RE = /^[0-9\s-]{6,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Hero 抽象圖：三類實體資產 → 鏈上代幣（內聯 SVG，金色只做線與節點）
function HeroArt() {
  return (
    <svg className="rwa-hero-art" viewBox="0 0 340 172" aria-hidden="true">
      <defs>
        <pattern id="rwaDots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="0.9" fill="rgba(255,255,255,.2)" />
        </pattern>
      </defs>
      <rect width="340" height="172" fill="url(#rwaDots)" />

      {/* 左側：三類資產 */}
      <rect x="18" y="24" width="62" height="36" rx="9" fill="rgba(255,255,255,.07)" stroke="var(--hb-gold)" strokeOpacity=".55" />
      <path d="M28 44h12M28 38h8" stroke="rgba(255,255,255,.62)" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="46" y="36" width="4" height="12" rx="1" fill="var(--hb-gold)" opacity=".85" />
      <rect x="52" y="31" width="4" height="17" rx="1" fill="var(--hb-gold)" opacity=".6" />
      <rect x="58" y="40" width="4" height="8" rx="1" fill="var(--hb-gold)" opacity=".45" />

      <rect x="18" y="68" width="62" height="36" rx="9" fill="rgba(255,255,255,.07)" stroke="var(--hb-gold)" strokeOpacity=".55" />
      <circle cx="37" cy="86" r="8" fill="none" stroke="rgba(255,255,255,.62)" strokeWidth="1.4" />
      <path d="M33 86l3 3 5-7" stroke="var(--hb-gold)" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M52 82h16M52 87h12M52 92h8" stroke="rgba(255,255,255,.62)" strokeWidth="1.2" strokeLinecap="round" opacity=".8" />

      <rect x="18" y="112" width="62" height="36" rx="9" fill="rgba(255,255,255,.07)" stroke="var(--hb-gold)" strokeOpacity=".55" />
      <path d="M30 140v-9l7-4 7 4v9" fill="none" stroke="rgba(255,255,255,.62)" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M50 140v-6M56 140v-11M62 140v-4" stroke="var(--hb-gold)" strokeWidth="1.4" strokeLinecap="round" />

      {/* 連線 */}
      <g stroke="var(--hb-gold)" strokeOpacity=".6" strokeWidth="1.1" strokeDasharray="3 4" fill="none">
        <path d="M84 42 C132 42, 152 66, 220 70" />
        <path d="M84 86 C132 86, 158 86, 220 86" />
        <path d="M84 130 C132 130, 152 106, 220 102" />
      </g>
      <circle cx="132" cy="56" r="2" fill="var(--hb-gold)" />
      <circle cx="152" cy="86" r="2" fill="var(--hb-gold)" />
      <circle cx="132" cy="118" r="2" fill="var(--hb-gold)" />

      {/* 右側：代幣 */}
      <circle cx="256" cy="86" r="38" fill="rgba(255,255,255,.05)" stroke="var(--hb-gold)" strokeOpacity=".7" strokeWidth="1.2" strokeDasharray="2 5" />
      <circle cx="256" cy="86" r="28" fill="rgba(255,255,255,.08)" stroke="var(--hb-gold)" strokeWidth="1.6" />
      <path d="M247 78h11a5 5 0 015 5v3h-8a5 5 0 00-5 5v2h11" fill="none" stroke="var(--hb-gold)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="256" cy="48" r="3" fill="var(--hb-gold)" />
      <circle cx="294" cy="100" r="2.4" fill="var(--hb-gold)" opacity=".8" />
      <circle cx="222" cy="120" r="2" fill="var(--hb-gold)" opacity=".7" />
    </svg>
  );
}

export default function Rwa({ goBack, setToast, isLoggedIn = false }) {
  const { t } = useLang();
  // 游客态不读 currentUser（模块单例默认是演示账户 u1，会漏出别人的姓名与电邮）
  const [name, setName] = useState(() => (isLoggedIn ? (currentUser.name || '') : ''));
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(() => (isLoggedIn ? (currentUser.email || '') : ''));
  const [message, setMessage] = useState('');
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const formRef = useRef(null);
  const nameRef = useRef(null);

  // 提交成功后就地滚回表单卡（表单已换成完成卡），让回执落在视野里
  useEffect(() => {
    if (!done) return;
    const el = formRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [done]);

  // 主 CTA：滚到本页表单并聚焦姓名（在点击手势内聚焦，iOS 才会弹键盘）
  const goContact = () => {
    const el = formRef.current;
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (!done && nameRef.current) nameRef.current.focus({ preventScroll: true });
  };

  const clearErr = (key) => {
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (busy) return;
    const next = {};
    const n = name.trim();
    const p = phone.trim();
    const m = email.trim();
    if (!n) next.name = t('请填写姓名');
    if (!p) next.phone = t('请填写联系电话');
    else if (!PHONE_RE.test(p)) next.phone = t('请输入有效的电话号码');
    if (m && !EMAIL_RE.test(m)) next.email = t('请输入有效的电邮地址');
    if (!agree) next.agree = t('请阅读并同意个人资料收集声明');
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    const rec = submitConsultLead({
      name: n,
      channel: 'phone',
      contact: p,
      dialCode: '+852',
      projectId: null,
      // 游客提交不带 userId：陌生人的线索不能挂在演示账户名下
      userId: isLoggedIn ? currentUser.id : null,
      source: 'rwa',
      email: m,
      message: message.trim(),
    });
    setBusy(false);
    if (!rec) {
      if (setToast) setToast(t('提交失败，请稍后重试'));
      return;
    }
    setDone(rec);
  };

  return (
    <div className="hb-app">
      <div className="hb-page rwa-page">
        <div className="hb-detailbar">
          <button type="button" className="hb-back" aria-label={t('返回')} onClick={() => goBack('#home')}>
            <ArrowLeft size={20} />
          </button>
          <span className="hb-detailbar-title">{t('RWA 代币化')}</span>
        </div>

        <section className="rwa-hero">
          <HeroArt />
          <div className="rwa-hero-body">
            <p className="rwa-hero-eyebrow">{t('RWA · 真实世界资产')}</p>
            <h1 className="rwa-hero-title">{t('把传统资产带上链')}</h1>
            <p className="rwa-hero-sub">
              {t('我们协助机构把债券、货币基金、私募信贷等资产代币化，并对接合规的发行与流通路径。')}
            </p>
            <button type="button" className="rwa-cta" onClick={goContact}>
              {t('联络团队')}
            </button>
          </div>
        </section>

        <h2 className="rwa-h2">{t('我们做什么')}</h2>
        <div className="rwa-srv">
          <div className="rwa-srv-item">
            <div className="rwa-srv-ic" aria-hidden="true"><Compass size={20} strokeWidth={1.7} /></div>
            <div>
              <h3>{t('代币化路径咨询')}</h3>
              <p>
                {t('资产类型、结构与可行性初判')}
                <span className="rwa-srv-out">{t('产出：路径建议与前置条件清单')}</span>
              </p>
            </div>
          </div>
          <div className="rwa-srv-item">
            <div className="rwa-srv-ic" aria-hidden="true"><ShieldCheck size={20} strokeWidth={1.7} /></div>
            <div>
              <h3>{t('合规与结构讨论')}</h3>
              <p>
                {t('对接持牌发行、托管与分销方')}
                <span className="rwa-srv-out">{t('产出：主体、批文与分工建议')}</span>
              </p>
            </div>
          </div>
          <div className="rwa-srv-item">
            <div className="rwa-srv-ic" aria-hidden="true"><Users size={20} strokeWidth={1.7} /></div>
            <div>
              <h3>{t('机构合作对接')}</h3>
              <p>
                {t('按资产类别安排对口团队')}
                <span className="rwa-srv-out">{t('产出：对接名单与推进时间表')}</span>
              </p>
            </div>
          </div>
        </div>

        {/* 適用對象（2026-12-15 補）：讓訪客自我對號，也讓不合適的早點走 */}
        <h2 className="rwa-h2">{t('适用对象')}</h2>
        <div className="rwa-aud">
          <div className="rwa-aud-row">
            <span className="rwa-aud-ic" aria-hidden="true"><Landmark size={15} strokeWidth={1.8} /></span>
            <div>
              <b>{t('资产管理公司与基金')}</b>
              <small>{t('组合或基金份额上链、分销')}</small>
            </div>
          </div>
          <div className="rwa-aud-row">
            <span className="rwa-aud-ic" aria-hidden="true"><Briefcase size={15} strokeWidth={1.8} /></span>
            <div>
              <b>{t('券商与分销机构')}</b>
              <small>{t('合规分销与投资者触达')}</small>
            </div>
          </div>
          <div className="rwa-aud-row">
            <span className="rwa-aud-ic" aria-hidden="true"><Users size={15} strokeWidth={1.8} /></span>
            <div>
              <b>{t('家族办公室与专业投资者')}</b>
              <small>{t('单笔资产的结构化安排')}</small>
            </div>
          </div>
        </div>

        {/* 推進四步（2026-12-15 補）：原三步只有動作名等於空話，這裡每步寫「得到什麼」 */}
        <h2 className="rwa-h2">{t('我们如何推进')}</h2>
        <div className="rwa-tl">
          <div className="rwa-tl-step">
            <div className="rwa-tl-dot">01</div>
            <b>{t('初次沟通')}</b>
            <span>{t('一次会议，确认资产类型、规模与目标')}</span>
          </div>
          <div className="rwa-tl-step">
            <div className="rwa-tl-dot">02</div>
            <b>{t('合规路径')}</b>
            <span>{t('列出可以采用的发行、托管、分销主体与所需批文')}</span>
          </div>
          <div className="rwa-tl-step">
            <div className="rwa-tl-dot">03</div>
            <b>{t('方案与分工')}</b>
            <span>{t('角色、时间表与费用框架写进方案')}</span>
          </div>
          <div className="rwa-tl-step">
            <div className="rwa-tl-dot">04</div>
            <b>{t('对接与落地')}</b>
            <span>{t('引介合作方，跟进文件与上链')}</span>
          </div>
        </div>

        {/* 資質（2026-12-15 補）：三行可核實事實替代原三行自我表揚 */}
        <div className="rwa-creds">
          <div className="rwa-cred">
            <b>{t('牌照')}</b>
            <span>{t('SFC 第 1、4、9 类受规管活动（NO. BWW124）')}</span>
          </div>
          <div className="rwa-cred">
            <b>{t('主体')}</b>
            <span>HighBlock Securities Limited</span>
          </div>
          <div className="rwa-cred">
            <b>{t('对象')}</b>
            <span>{t('机构及专业投资者')}</span>
          </div>
        </div>

        <section className="rwa-form" id="rwa-contact" ref={formRef} aria-label={t('联络 RWA 团队')}>
          {done ? (
            <div className="rwa-done" role="status">
              <div className="rwa-done-ic" aria-hidden="true"><Check size={26} strokeWidth={2.2} /></div>
              <h3 className="rwa-done-title">{t('已收到你的查询')}</h3>
              <p className="rwa-done-sub">{t('我们会在一个营业日内联络你。')}</p>
              <div className="rwa-done-ref">
                <span>{t('查询编号')}</span>
                <b>{done.ref}</b>
              </div>
              <p className="rwa-done-foot">{done.dialCode} {done.contact}</p>
            </div>
          ) : (
            <>
              <h3 className="rwa-form-title">{t('联络 RWA 团队')}</h3>
              <p className="rwa-form-sub">{t('我们会在一个营业日内回复。')}</p>
              <form onSubmit={onSubmit} noValidate>
                <label className="rwa-field">
                  <span className="rwa-field-label">{t('姓名')}<em aria-hidden="true">*</em></span>
                  <input
                    ref={nameRef}
                    className={`rwa-input${errors.name ? ' is-error' : ''}`}
                    placeholder={t('请输入姓名')}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => { setName(e.target.value); clearErr('name'); }}
                  />
                  {errors.name ? <span className="rwa-err">{errors.name}</span> : null}
                </label>

                <div className="rwa-field">
                  <label className="rwa-field-label" htmlFor="rwa-phone">{t('电话')}<em aria-hidden="true">*</em></label>
                  <div className="rwa-tel">
                    <span className="rwa-tel-pre" aria-hidden="true">+852</span>
                    <input
                      id="rwa-phone"
                      className={`rwa-input${errors.phone ? ' is-error' : ''}`}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder={t('请输入电话号码')}
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); clearErr('phone'); }}
                    />
                  </div>
                  {errors.phone ? <span className="rwa-err">{errors.phone}</span> : null}
                </div>

                <label className="rwa-field">
                  <span className="rwa-field-label">{t('电邮')}<small className="rwa-opt">{t('选填')}</small></span>
                  <input
                    className={`rwa-input${errors.email ? ' is-error' : ''}`}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder={t('请输入电邮地址')}
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); clearErr('email'); }}
                  />
                  {errors.email ? <span className="rwa-err">{errors.email}</span> : null}
                </label>

                <label className="rwa-field">
                  <span className="rwa-field-label">{t('留言')}<small className="rwa-opt">{t('选填')}</small></span>
                  <textarea
                    className="rwa-input rwa-textarea"
                    maxLength={500}
                    placeholder={t('想了解的资产类别或问题')}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </label>

                <div className="rwa-check">
                  <input
                    id="rwa-agree"
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => { setAgree(e.target.checked); clearErr('agree'); }}
                  />
                  <span>
                    <label htmlFor="rwa-agree">{t('我已阅读并同意《个人资料收集声明》，同意 HighBlock 就本次查询与我联络。')}</label>
                    <button type="button" className="rwa-link" onClick={() => setPrivacyOpen(true)}>
                      {t('查看声明')}
                    </button>
                  </span>
                </div>
                {errors.agree ? <span className="rwa-err">{errors.agree}</span> : null}

                <button type="submit" className="hb-btn hb-btn--action hb-btn--block rwa-submit" disabled={busy}>
                  {busy ? t('提交中…') : t('提交')}
                </button>
              </form>
            </>
          )}
        </section>

        <p className="rwa-legal">
          {t('本页仅作服务介绍，不构成任何数字资产或金融工具交易的要约、招揽或投资建议。RWA 相关服务仅向机构及专业投资者提供。数字资产价格可升可跌，投资涉及风险。')}
        </p>
      </div>

      {privacyOpen && (
        <div className="privacy-list-overlay">
          <PrivacyList goBack={() => setPrivacyOpen(false)} />
        </div>
      )}
    </div>
  );
}
