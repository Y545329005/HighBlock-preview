import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Download, FileText, ShieldCheck } from 'lucide-react';
import {
  CIES_ACCOUNT_STATUS, CIES_DOC_STATUS, CIES_CATEGORIES,
  ciesAccountOf, ciesConfig, ciesDocRequestsOf, ciesDocTypeOf, getCiesUsage,
  submitCiesDocRequest, currentUser, KYC_STATUS, formatMoney,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbCard, HbNote, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 投资移民配套（2026-12-10）
//
// 边界（官方口径）：我们只做投资侧——受委聘金融中介机构的指定账户、获许资产核对、
// 交易类文件出具。不代办入境申请、不出净资产履行规定文件（执业会计师）、
// 不做物业估值、不承接 HK$300 万 HKIC 组合的收款认配（由 HKIC 成立及监督）。
//
// 因此这页没有「案件阶段」：阶段属于入境处与申请人自己的顾问，平台上没有事实源。
// 页面上只有两件我们说得准的事：指定账户里有什么、能出哪几份交易文件。

const DOC_STATUS = {
  [CIES_DOC_STATUS.PENDING]: { label: '待签发', tone: 'gold' },
  [CIES_DOC_STATUS.ISSUED]: { label: '可下载', tone: 'ok' },
  [CIES_DOC_STATUS.SENT]: { label: '已寄出', tone: 'ok' },
  [CIES_DOC_STATUS.VOID]: { label: '已作废', tone: 'muted' },
};

const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export default function Cies({ navigate, goBack, setToast, isLoggedIn = false }) {
  const { t } = useLang();
  const [tick, setTick] = useState(0);
  const [sheet, setSheet] = useState('');
  const [form, setForm] = useState(() => ({
    type: 'statement',
    basisDate: today(),
    periodFrom: '',
    periodTo: '',
    recipient: '入境处',
    language: 'zh-HK',
    delivery: 'download',
    address: '',
  }));
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  const account = isLoggedIn ? ciesAccountOf() : null;
  const usage = useMemo(() => getCiesUsage(), [tick]);
  const requests = useMemo(() => ciesDocRequestsOf(), [tick]);
  const kycOk = currentUser.kyc_status === KYC_STATUS.APPROVED;
  const canApply = Boolean(account && account.status === CIES_ACCOUNT_STATUS.OPENED && kycOk);

  const openSheet = (type) => {
    setForm((f) => ({ ...f, type, basisDate: today(), periodFrom: '', periodTo: '' }));
    setError('');
    setSheet('apply');
  };

  const submit = () => {
    if (form.type !== 'statement' && (!form.periodFrom || !form.periodTo)) {
      setError('请选择完整的起止期间');
      return;
    }
    const periodLabel = form.type === 'statement'
      ? ''
      : `${form.periodFrom} ${t('至')} ${form.periodTo}`;
    const res = submitCiesDocRequest({
      type: form.type,
      basisDate: form.basisDate,
      periodLabel,
      recipient: form.recipient,
      language: form.language,
      delivery: form.delivery,
      address: form.address,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSheet('');
    setTick((n) => n + 1);
    if (setToast) setToast(t('申请已提交，1–2 个工作日内签发'));
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('投资移民配套')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="cies-hero">
            <div className="cies-hero-eyebrow">{t('资本投资者入境计划 · CIES')}</div>
            <div className="cies-hero-num">HK$ {formatMoney(ciesConfig.netAssetMin)}</div>
            <div className="cies-hero-sub">
              {t('{a} 获许投资资产 ＋ {b} HKIC 组合（另计）')
                .replace('{a}', `HK$ ${formatMoney(ciesConfig.investmentRequired)}`)
                .replace('{b}', `HK$ ${formatMoney(ciesConfig.hkicAmount)}`)}
            </div>
            <div className="cies-hero-note">
              {t('本平台只做投资与文件：不代办入境申请，不提供移民／法律／税务意见，不保证审批结果。净资产由执业会计师核证，300 万组合由 HKIC 安排。')}
            </div>
          </div>

          <div className="cies-sect">
            <h2>{t('指定账户')}</h2>
            <small>{account ? t('已开立') : t('未开立')}</small>
          </div>
          {account ? (
            <HbCard>
              <div className="cies-acct">
                <div className="cies-acct-main">
                  <strong>{account.accountNo}</strong>
                  <span>{t('开户日')} {account.openedAt}</span>
                </div>
                <span className="cies-tag" data-tone="ok">{t('受委聘金融中介机构')}</span>
              </div>
              <div className="cies-acct-foot">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>
                  {account.appointment === 'notified'
                    ? t('已向 CIES 办公室通报委聘（{date}）').replace('{date}', account.appointedAt || '—')
                    : t('委聘通报处理中')}
                </span>
              </div>
            </HbCard>
          ) : (
            <HbCard>
              <p className="cies-empty">{t('尚未开立指定账户。指定账户须以本人名义开立，只持有获许投资资产。')}</p>
              <HbButton block onClick={() => navigate('#advisor')}>{t('联系客户经理')}</HbButton>
            </HbCard>
          )}

          <div className="cies-sect">
            <h2>{t('获许资产核对')}</h2>
            <small>{t('仅本平台内')}</small>
          </div>
          <HbCard>
            <div className="cies-sum">
              <div><span>{t('需配置')}</span><b>{formatMoney(usage.required)}</b></div>
              <div><span>{t('已配置')}</span><b>{formatMoney(usage.invested)}</b></div>
              <div><span>{t('尚余')}</span><b className={usage.remaining > 0 ? 'is-warn' : ''}>{formatMoney(usage.remaining)}</b></div>
            </div>

            {usage.cats.map((c) => (
              <div className="cies-cat" key={c.key}>
                <div className="cies-cat-head">
                  <b>{t(c.label)}</b>
                  <span>
                    {formatMoney(c.used)}
                    {c.cap > 0 ? ` / ${t('上限')} ${formatMoney(c.cap)}` : ''}
                  </span>
                </div>
                <div className="cies-bar">
                  <i style={{ width: c.cap > 0 ? `${Math.min(100, (c.used / c.cap) * 100)}%` : c.used > 0 ? '100%' : '0%' }} className={c.over ? 'is-over' : ''} />
                </div>
                {c.key === 'residential' ? (
                  <div className="cies-cat-note">
                    {t('{date} 起购入的住宅物业才计入；此前的持有不计。').replace('{date}', ciesConfig.residentialEligibleFrom)}
                  </div>
                ) : null}
                {c.over ? <div className="cies-cat-note is-over">{t('超出该类上限，超出的部分不计入获许投资资产。')}</div> : null}
              </div>
            ))}

            <div className="cies-hkic">
              <b>{t('HKIC 组合')} {formatMoney(usage.hkic)}</b>
              <span>{t('另计，不占 2,700 万额度；由 HKIC 成立及监督。')}</span>
            </div>
            <p className="cies-fine">
              {t('物业类资产不在本平台持有，需由您的会计师／顾问另行证明；此处只核对平台内部分。')}
            </p>
          </HbCard>

          <div className="cies-sect">
            <h2>{t('交易文件')}</h2>
            <small>{t('{n}–{m} 个工作日').replace('{n}', ciesConfig.processingDays.split('–')[0] || '1').replace('{m}', ciesConfig.processingDays.split('–')[1] || '2')}</small>
          </div>
          <HbCard flush>
            {ciesConfig.docTypes.map((d) => (
              <div className="cies-doc" key={d.key}>
                <div className="cies-doc-ico"><FileText size={16} aria-hidden="true" /></div>
                <div className="cies-doc-main">
                  <strong>{t(d.label)}</strong>
                  <span>{t(d.note)}</span>
                </div>
                <button
                  type="button"
                  className="cies-apply"
                  disabled={!canApply}
                  onClick={() => openSheet(d.key)}
                >
                  {t('申请')}
                </button>
              </div>
            ))}
          </HbCard>
          {!canApply ? (
            <p className="cies-fine">
              {kycOk ? t('指定账户开立后才能出具文件。') : t('完成身份认证后可申请交易文件。')}
            </p>
          ) : null}

          <div className="cies-sect">
            <h2>{t('申请记录')}</h2>
            <small>{requests.length ? `${requests.length} ${t('份')}` : ''}</small>
          </div>
          {requests.length === 0 ? (
            <HbCard><p className="cies-empty">{t('还没有申请记录。')}</p></HbCard>
          ) : (
            <HbCard flush>
              {requests.map((r) => {
                const meta = DOC_STATUS[r.status] || DOC_STATUS[CIES_DOC_STATUS.PENDING];
                return (
                  <button
                    type="button"
                    className="cies-rec"
                    key={r.id}
                    onClick={() => (r.status === CIES_DOC_STATUS.ISSUED || r.status === CIES_DOC_STATUS.SENT ? setPreview(r) : null)}
                  >
                    <div className="cies-rec-main">
                      <strong>{t(ciesDocTypeOf(r.type)?.label || r.type)}</strong>
                      <span>{r.periodLabel} · {t(r.recipient)}</span>
                      <span className="cies-rec-no">{r.docNo || r.createdAt}</span>
                    </div>
                    <span className="cies-tag" data-tone={meta.tone}>{t(meta.label)}</span>
                    {r.status === CIES_DOC_STATUS.ISSUED || r.status === CIES_DOC_STATUS.SENT
                      ? <ChevronRight size={15} aria-hidden="true" />
                      : null}
                  </button>
                );
              })}
            </HbCard>
          )}

          <HbNote>
            {t('文件只涵盖本平台持有的资产与交易；净资产证明由您聘用的执业会计师出具，入境申请由入境事务处审批。')}
          </HbNote>
        </div>
      </div>

      <HbSheet open={sheet === 'apply'} title={t('申请交易文件')} onClose={() => setSheet('')}>
        <div className="cies-form">
          <div className="cies-field">
            <label>{t('文件类型')}</label>
            <div className="cies-chips">
              {ciesConfig.docTypes.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  className={`cies-chip${form.type === d.key ? ' is-on' : ''}`}
                  onClick={() => { setForm((f) => ({ ...f, type: d.key })); setError(''); }}
                >
                  {t(d.label)}
                </button>
              ))}
            </div>
          </div>

          {form.type === 'statement' ? (
            <div className="cies-field">
              <label>{t('基准日')}</label>
              <input className="cies-input" type="date" value={form.basisDate} onChange={(e) => setForm((f) => ({ ...f, basisDate: e.target.value }))} />
            </div>
          ) : (
            <div className="cies-field">
              <label>{t('期间')}</label>
              <div className="cies-range">
                <input className="cies-input" type="date" value={form.periodFrom} onChange={(e) => setForm((f) => ({ ...f, periodFrom: e.target.value }))} />
                <span>{t('至')}</span>
                <input className="cies-input" type="date" value={form.periodTo} onChange={(e) => setForm((f) => ({ ...f, periodTo: e.target.value }))} />
              </div>
            </div>
          )}

          <div className="cies-field">
            <label>{t('抬头（收件方）')}</label>
            <div className="cies-chips">
              {ciesConfig.recipients.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`cies-chip${form.recipient === r ? ' is-on' : ''}`}
                  onClick={() => setForm((f) => ({ ...f, recipient: r }))}
                >
                  {t(r)}
                </button>
              ))}
            </div>
          </div>

          <div className="cies-field">
            <label>{t('语言')}</label>
            <div className="cies-chips">
              {[['zh-HK', '中文'], ['en', 'English']].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  className={`cies-chip${form.language === v ? ' is-on' : ''}`}
                  onClick={() => setForm((f) => ({ ...f, language: v }))}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div className="cies-field">
            <label>{t('交付方式')}</label>
            <div className="cies-chips">
              <button type="button" className={`cies-chip${form.delivery === 'download' ? ' is-on' : ''}`} onClick={() => setForm((f) => ({ ...f, delivery: 'download' }))}>{t('App 内下载')}</button>
              <button type="button" className={`cies-chip${form.delivery === 'mail' ? ' is-on' : ''}`} onClick={() => setForm((f) => ({ ...f, delivery: 'mail' }))}>{t('邮寄正本')}</button>
            </div>
          </div>

          {form.delivery === 'mail' ? (
            <div className="cies-field">
              <label>{t('邮寄地址')}</label>
              <textarea className="cies-input" rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
            </div>
          ) : null}

          <p className="cies-fine">{t('只涵盖本平台持有的资产；签发后不可修改，需作废重开。金额以基准日收市价为准。')}</p>
          {error ? <p className="cies-error">{t(error)}</p> : null}
          <HbButton block onClick={submit}>{t('提交申请')}</HbButton>
        </div>
      </HbSheet>

      <HbSheet open={Boolean(preview)} title={t('文件预览')} onClose={() => setPreview(null)}>
        {preview ? (
          <div className="cies-preview">
            <div className="cies-preview-brand">HighBlock Securities Limited</div>
            <div className="cies-preview-title">{t(ciesDocTypeOf(preview.type)?.label || preview.type)}</div>
            <div className="cies-preview-kv">
              <div><span>{t('编号')}</span><b>{preview.docNo || '—'}</b></div>
              <div><span>{t('抬头')}</span><b>{t(preview.recipient)}</b></div>
              <div><span>{t('期间')}</span><b>{preview.periodLabel}</b></div>
              <div><span>{t('账户')}</span><b>{account?.accountNo || '—'}</b></div>
            </div>
            <table className="cies-preview-table">
              <thead>
                <tr><th>{t('类别')}</th><th>{t('资产')}</th><th>{t('买入日')}</th><th>{t('金额')}</th></tr>
              </thead>
              <tbody>
                {usage.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{t(CIES_CATEGORIES.find((c) => c.key === r.category)?.label || '')}</td>
                    <td>{r.name}</td>
                    <td>{r.purchaseDate}</td>
                    <td className="is-num">{formatMoney(r.amount)}</td>
                  </tr>
                ))}
                <tr className="is-total">
                  <td colSpan={3}>{t('合计')}</td>
                  <td className="is-num">{formatMoney(usage.invested)}</td>
                </tr>
              </tbody>
            </table>
            <p className="cies-fine">
              {t('本文件只证明上表所列本平台资产，不构成投资建议，也不代表对 CIES 资格的判断。')}
            </p>
            <HbButton block onClick={() => { if (setToast) setToast(t('已开始下载')); }}>
              <Download size={15} aria-hidden="true" /> {t('下载 PDF')}
            </HbButton>
          </div>
        ) : null}
      </HbSheet>
    </div>
  );
}
