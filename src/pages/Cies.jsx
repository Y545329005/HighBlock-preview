import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, FileText, HelpCircle } from 'lucide-react';
import {
  CIES_DOC_STATUS, ciesConfig, ciesDocRequestsOf, ciesDocTypeOf,
  getCiesProofSummary, submitCiesDocRequest, formatExactAmount,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbCard, HbSheet } from '../ui/components';
import DateWheelPicker from '../components/DateWheelPicker';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 投资移民配套（2026-12-10 立；2026-12-15 收敛为「证明清单」）
//
// 边界：平台不开设 CIES 指定账户、不主张受委聘金融中介身份——
// 只出具「本平台资产与交易」的证明文件，供客户交给执业会计师 / 顾问：
//   平台资产证明、交易记录、资金流水（按抬头、语种出具，1–2 个工作日）。
// 不做：净资产证明、获许资产合规判断、入境申请、HKIC 组合。
// 金额只写「本平台持有」；是否属于 CIES 获许资产由执业会计师判断。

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

const shortRef = (r) => r.docNo || String(r.createdAt || '').slice(5, 10);

// 日期触发器 + 内嵌滚轮（APP 端禁用原生 date 控件，2026-11-18）
function DateTrigger({ t, lang, value, active, onToggle, onChange, yearNow }) {
  return (
    <>
      <button
        type="button"
        className="hb-field-trigger"
        aria-expanded={active}
        onClick={onToggle}
      >
        <span className={value ? '' : 'is-placeholder'}>{value || t('选择日期')}</span>
        <ChevronDown size={16} aria-hidden="true" className={active ? 'cies-caret is-open' : 'cies-caret'} />
      </button>
      {active ? (
        <div className="cies-wheel">
          <DateWheelPicker
            value={value}
            onChange={onChange}
            t={t}
            lang={lang}
            minYear={2020}
            maxYear={yearNow}
            initialYear={yearNow}
          />
        </div>
      ) : null}
    </>
  );
}

export default function Cies({ navigate, goBack, setToast }) {
  const { t, lang } = useLang();
  const [tick, setTick] = useState(0);
  const [sheet, setSheet] = useState('');
  const [dateEdit, setDateEdit] = useState('');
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

  const summary = useMemo(() => getCiesProofSummary(), [tick]);
  const requests = useMemo(() => ciesDocRequestsOf(), [tick]);
  const yearNow = new Date().getFullYear();

  const openSheet = (type) => {
    setForm((f) => ({ ...f, type, basisDate: today(), periodFrom: '', periodTo: '' }));
    setDateEdit('');
    setError('');
    setSheet('apply');
  };

  const submit = () => {
    if (form.type !== 'statement') {
      if (!form.periodFrom || !form.periodTo) {
        setError('请选择完整的起止期间');
        return;
      }
      if (form.periodFrom > form.periodTo) {
        setError('结束日期不能早于开始日期');
        return;
      }
    }
    const res = submitCiesDocRequest({
      type: form.type,
      basisDate: form.basisDate,
      periodFrom: form.periodFrom,
      periodTo: form.periodTo,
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

  // 每类证明显示「覆盖多少」：资产证明给金额，两类记录给近 12 个月笔数
  const amountLine = (key) => {
    if (key === 'statement') return `HK$ ${formatExactAmount(summary.totalHKD, 'HKD')}`;
    const n = key === 'contract_note' ? summary.tradeCount : summary.flowCount;
    return t('近 12 个月 {n} 笔').replace('{n}', n);
  };

  const latestOf = (key) => requests.find((r) => r.type === key) || null;

  const renderRecord = (r, className) => {
    const meta = DOC_STATUS[r.status] || DOC_STATUS[CIES_DOC_STATUS.PENDING];
    const openable = r.status === CIES_DOC_STATUS.ISSUED || r.status === CIES_DOC_STATUS.SENT;
    const Tag = openable ? 'button' : 'div';
    return (
      <Tag
        {...(openable ? { type: 'button', onClick: () => navigate(`#cies-doc/${r.id}`) } : {})}
        className={className}
        key={r.id}
      >
        <div className="cies-rec-main">
          <strong>{t(ciesDocTypeOf(r.type)?.label || r.type)}</strong>
          <span>{r.periodLabel} · {t(r.recipient)}</span>
          <span className="cies-rec-no">{r.docNo || r.createdAt}</span>
        </div>
        <span className="cies-tag" data-tone={meta.tone}>{t(meta.label)}</span>
        {openable ? <ChevronRight size={15} aria-hidden="true" /> : null}
      </Tag>
    );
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
            <button
              type="button"
              className="cies-help"
              aria-label={t('CIES 投资规定')}
              onClick={() => setSheet('rules')}
            >
              <HelpCircle size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="hb-body">
          <div className="cies-sect">
            <h2>{t('证明文件')}</h2>
            <small>{t('{n}–{m} 个工作日').replace('{n}', ciesConfig.processingDays.split('–')[0] || '1').replace('{m}', ciesConfig.processingDays.split('–')[1] || '2')}</small>
          </div>
          <HbCard flush>
            {ciesConfig.docTypes.map((d) => {
              const latest = latestOf(d.key);
              const meta = latest ? (DOC_STATUS[latest.status] || DOC_STATUS[CIES_DOC_STATUS.PENDING]) : null;
              const openable = latest && (latest.status === CIES_DOC_STATUS.ISSUED || latest.status === CIES_DOC_STATUS.SENT);
              const latestText = latest
                ? t('最近 {ref} · {status}').replace('{ref}', shortRef(latest)).replace('{status}', t(meta.label))
                : t('尚无记录');
              return (
                <div className="cies-doc" key={d.key}>
                  <div className="cies-doc-ico"><FileText size={16} aria-hidden="true" /></div>
                  <div className="cies-doc-main">
                    <strong>{t(d.label)}</strong>
                    <span className="cies-doc-amt">{amountLine(d.key)}</span>
                    <span className="cies-doc-scope">{t(d.note)}</span>
                    {latest && openable ? (
                      <button
                        type="button"
                        className="cies-doc-latest"
                        onClick={() => navigate(`#cies-doc/${latest.id}`)}
                      >
                        {latestText} ›
                      </button>
                    ) : (
                      <span className={`cies-doc-latest${latest ? '' : ' is-muted'}`}>{latestText}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="cies-apply"
                    onClick={() => openSheet(d.key)}
                  >
                    {t('申请')}
                  </button>
                </div>
              );
            })}
            {requests.length > 0 ? (
              <button type="button" className="cies-all" onClick={() => setSheet('records')}>
                <span>{t('全部记录')}</span>
                <span>{requests.length} {t('份')}<ChevronRight size={15} aria-hidden="true" /></span>
              </button>
            ) : null}
          </HbCard>

          <p className="cies-boundary">
            {t('仅涵盖本平台持有的资产与交易；净资产与获许投资资格由您的执业会计师核证，平台不判断，亦不代办入境申请。')}
          </p>
          <div className="cies-block">
            <h2>{t('办理流程')}</h2>
            <ol className="cies-steps">
              <li className="cies-step"><span className="cies-step-num">01</span><span className="cies-step-text">{t('提交申请')}</span></li>
              <li className="cies-step"><span className="cies-step-num">02</span><span className="cies-step-text">{t('平台签发')}</span></li>
              <li className="cies-step"><span className="cies-step-num">03</span><span className="cies-step-text">{t('交由执业会计师核证')}</span></li>
            </ol>
          </div>
          <div className="cies-block">
            <h2>{t('签发机构')}</h2>
            <div className="cies-facts">
              <div className="cies-fact"><span>{t('牌照')}</span><b>{t('SFC 第 1、4、9 类受规管活动（NO. BWW124）')}</b></div>
              <div className="cies-fact"><span>{t('公司')}</span><b>HighBlock Securities Limited</b></div>
            </div>
          </div>
          <div className="cies-cta">
            <HbButton block onClick={() => navigate('#advisor')}>{t('预约客户经理')} ›</HbButton>
          </div>
        </div>
      </div>

      <HbSheet open={sheet === 'rules'} title={t('CIES 投资规定')} onClose={() => setSheet('')}>
        <div className="cies-rules">
          <div className="hb-kv"><span>{t('净资产')}</span><b>HK$ {formatExactAmount(ciesConfig.netAssetMin, 'HKD')}</b></div>
          <div className="hb-kv"><span>{t('获许投资')}</span><b>HK$ {formatExactAmount(ciesConfig.investmentRequired, 'HKD')}</b></div>
          <div className="hb-kv"><span>{t('HKIC 组合（另计）')}</span><b>HK$ {formatExactAmount(ciesConfig.hkicAmount, 'HKD')}</b></div>
          <div className="cies-ref-sub">{t('分类上限')}</div>
          <div className="hb-kv"><span>{t('基金 · LPF／OFC')}</span><b>HK$ {formatExactAmount(ciesConfig.caps.fund, 'HKD')}</b></div>
          <div className="hb-kv"><span>{t('非住宅物业')}</span><b>HK$ {formatExactAmount(ciesConfig.caps.non_residential, 'HKD')}</b></div>
          <div className="hb-kv"><span>{t('住宅物业')}</span><b>HK$ {formatExactAmount(ciesConfig.caps.residential, 'HKD')}</b></div>
          <p className="cies-fine">
            {t('{date} 起购入的住宅物业才计入；此前的持有不计。').replace('{date}', ciesConfig.residentialEligibleFrom)}
          </p>
          <p className="cies-fine">{t('规则参考，非本平台核对结果。')}</p>
        </div>
      </HbSheet>

      <HbSheet open={sheet === 'records'} title={t('全部记录')} onClose={() => setSheet('')}>
        {requests.length === 0 ? (
          <p className="cies-empty">{t('还没有申请记录。')}</p>
        ) : (
          <div className="cies-reclist">{requests.map((r) => renderRecord(r, 'cies-rec'))}</div>
        )}
      </HbSheet>

      <HbSheet open={sheet === 'apply'} title={t('申请证明文件')} onClose={() => setSheet('')}>
        <div className="cies-form">
          <div className="cies-field">
            <label>{t('文件类型')}</label>
            <div className="cies-chips">
              {ciesConfig.docTypes.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  className={`cies-chip${form.type === d.key ? ' is-on' : ''}`}
                  onClick={() => {
                    setForm((f) => ({ ...f, type: d.key }));
                    setDateEdit('');
                    setError('');
                  }}
                >
                  {t(d.label)}
                </button>
              ))}
            </div>
          </div>

          {form.type === 'statement' ? (
            <div className="cies-field">
              <label>{t('基准日')}</label>
              <DateTrigger
                t={t}
                lang={lang}
                value={form.basisDate}
                active={dateEdit === 'basis'}
                onToggle={() => setDateEdit((v) => (v === 'basis' ? '' : 'basis'))}
                onChange={(v) => setForm((f) => ({ ...f, basisDate: v }))}
                yearNow={yearNow}
              />
            </div>
          ) : (
            <>
              <div className="cies-field">
                <label>{t('开始日期')}</label>
                <DateTrigger
                  t={t}
                  lang={lang}
                  value={form.periodFrom}
                  active={dateEdit === 'from'}
                  onToggle={() => setDateEdit((v) => (v === 'from' ? '' : 'from'))}
                  onChange={(v) => setForm((f) => ({ ...f, periodFrom: v }))}
                  yearNow={yearNow}
                />
              </div>
              <div className="cies-field">
                <label>{t('结束日期')}</label>
                <DateTrigger
                  t={t}
                  lang={lang}
                  value={form.periodTo}
                  active={dateEdit === 'to'}
                  onToggle={() => setDateEdit((v) => (v === 'to' ? '' : 'to'))}
                  onChange={(v) => setForm((f) => ({ ...f, periodTo: v }))}
                  yearNow={yearNow}
                />
              </div>
            </>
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

          <p className="cies-fine">{t('签发后不可修改，需作废重开；金额以基准日估值为准。')}</p>
          {error ? <p className="cies-error">{t(error)}</p> : null}
          <HbButton block onClick={submit}>{t('提交申请')}</HbButton>
        </div>
      </HbSheet>
    </div>
  );
}
