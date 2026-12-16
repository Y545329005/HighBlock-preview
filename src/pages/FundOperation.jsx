import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Upload, ShieldCheck, Check, ChevronDown, ChevronRight,
  AlertTriangle, Bitcoin, ReceiptText, X,
} from 'lucide-react';
import {
  wallet, walletAccountOf, bankCards, BANK_CARD_STATUS, platformAccounts, platformDepositAccount,
  depositRequests, withdrawRequests, submitDepositRequest, submitWithdrawRequest,
  getAvailableCash, getFreezeState, depositRefCode, formatExactAmount,
  getWithdrawQuote, getMinWithdraw, currentUser, getMandateSummaryForUser,
} from '../mock/data';
import { useLang } from '../i18n';
import { featureEntry, isFeatureHidden } from '../mock/features';
import AccountRow from '../components/AccountRow';

import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 币种以代码为准（2026-10-28）：钱包内部键仍是 cny，换算交给 walletAccountOf，
// 避免页面层自己维护一套 key ↔ 币种映射（基金用 CNH，钱包键 cny）
const currencyOptions = [
  { key: 'HKD', label: 'HKD 港币', symbol: 'HK$' },
  { key: 'USD', label: 'USD 美元', symbol: '$' },
  { key: 'CNH', label: 'CNH 离岸人民币', symbol: '¥' },
];

// 汇款信息行：整行即复制目标（44px 高、比一个 16px 图标按钮好点得多），复制后短暂转绿
// 充值 / 提现 独立页
// 2026-10-29 充值页重构（对标持牌交易所入金页，第一性原理：入金页不是表单，是一次对账）：
//   ① 转账：参考代码与收款字段同卡（2026-12-14，不再放大成独立卡）+ 收款账户逐行可复制 + 国际电汇字段按币种折叠
//   ② 登记：金额 + 转账凭证（选填；缺失时后台「要求补传」），凭证不再挡提交
//   ③ 注意：付款人一致性、第三方支付、到账时效三个「钱出去之后才发作」的坑前置
// 关键取舍：不照抄「到账自动上账」——后台是人工核销（AdminFunds 入金核销），
// 抄 SLA 会让用户不传凭证、钱悬着没人找。结构抄，承诺不抄。
// 2026-12-14：到账方式切掉 FPS——数据层 submitDepositRequest 无论选哪个都记「银行转账」，
// 这个开关从未进资料；页面只保留银行转账，避免假选项。
// 路由：#fund-operation/deposit 和 #fund-operation/withdraw
export default function FundOperation({ mode, navigate, goBack }) {
  const { t } = useLang();
  // 持有数币入口（2026-12-15 · VATP）：法币出金页承接数币用户——live 走数币出金页
  // （兑换+出金一次提交），locked 进 coming-soon，hidden 回落数法转换（预设法币在到账侧）。
  const vatpEntry = featureEntry('vatp', '#crypto-cashout');
  const convertEntry = featureEntry('convert', '#convert');
  const isDeposit = mode === 'deposit';
  const [currency, setCurrency] = useState('HKD');
  const [amount, setAmount] = useState('');
  const [bankCard, setBankCard] = useState('');
  const [evidenceName, setEvidenceName] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [error, setError] = useState('');
  const [cardPickerOpen, setCardPickerOpen] = useState(false); // 选卡底部弹层（2026-10-29：原生 select 是 Web 交互，手机端应为 APP 风格选项列表）
  // 资金去向（2026-11-13 RO 补充会议）：A 现金账户（默认）/ B 委托账户。
  // 只有「已授权可见」的委托账户才作为选项——未授权账户连入金去向都不该出现。
  const [depositTarget, setDepositTarget] = useState('cash');
  // 入金步骤二默认折叠（2026-12-15 标注）：先看转账信息，点引导卡再展开登记表单
  const [depositFormOpen, setDepositFormOpen] = useState(false);
  // 2026-12-05：委托账户整体隐藏时，入金去向不再提供委托选项（B 户不可达）。
  const mandateHidden = isFeatureHidden('mandate');
  const mandate = mandateHidden
    ? { state: 'none', account: null, agreement: null, portfolio: null }
    : getMandateSummaryForUser();
  const mandateTarget = depositTarget === 'mandate' ? mandate.account : null;
  const fileRef = useRef(null);
  const copyTimer = useRef(null);

  // 出金币种 = 港币 + 美元 + 任何「有可用余额」的币种（2026-11-03）：
  // 港币/美元是产品支持的币种，必须始终可见——否则「入金能选 USD、出金看不到 USD」会被读成功能没做；
  // 余额为 0 的币种置灰并说明原因，不是死选项，也不需要写死一份只有余额的名单。
  // 额外保留「有余额的其它币种」出口：历史/异常入账（如 CNH）仍能提走。
  const withdrawCurrencies = currencyOptions.filter(c => c.key === 'HKD' || c.key === 'USD' || getAvailableCash(c.key) > 0);
  const hasEmptyWithdrawCurrency = withdrawCurrencies.some(c => c.key !== 'HKD' && getAvailableCash(c.key) <= 0);
  // 入金币种只列「有收款账户」的币种：没有账户的币种不给选项，避免用户汇出去却没有落点
  const depositCurrencies = currencyOptions.filter(c => !!platformDepositAccount(c.key));
  const activeCurrency = isDeposit
    ? currency
    : (withdrawCurrencies.some(c => c.key === currency && (c.key === 'HKD' || getAvailableCash(c.key) > 0)) ? currency : 'HKD');
  const cur = walletAccountOf(activeCurrency) || wallet.hkd;
  const amountNum = parseFloat(amount) || 0;
  // INV-5 凡动必冻：安全冻结期内阻断出金（UI 层前置拦截 + 数据层兜底）
  const freeze = getFreezeState();
  const acc = platformDepositAccount(activeCurrency) || platformAccounts.deposit;
  const refCode = depositRefCode();
  // 2026-11-04：充值付款卡放开到「本人全部有效卡」——未验证卡正是首充验证的对象
  // （此前只列已验证卡，导致「先验证才能充值」的顺序与会议纪要/集团口径相反）。
  // 2026-11-09 链路重排：卡审核取消，全部非拒绝卡都可充；出金仍只允许已验证卡（白名单硬约束），
  // 且按币种匹配，不做跨币种打款。数据层 submitDepositRequest 保留 pending 卡拦截兜底。
  const myCards = bankCards.filter(c => c.userId === currentUser.id
    && c.whitelistStatus !== BANK_CARD_STATUS.SUSPENDED);
  const whitelistedCards = myCards.filter(c => c.whitelistStatus === BANK_CARD_STATUS.VERIFIED);
  // 2026-11-06：完全未绑卡时直接拦截提现表单（与充值侧拦截态同构）——
  // 否则用户填完整页金额/费用，才在收款卡字段与提交时报错。有卡但未达白名单不拦，保留字段级提示。
  const hasNoCard = !bankCards.some(c => c.userId === currentUser.id);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  // 复制：优先走同步 execCommand —— navigator.clipboard.writeText 在文档未获焦点时
  // 会永远 pending（自动化/后台标签页实测），导致「已复制」状态永不出现。
  // 同步路径还能拿到真实结果，先复制成功再亮状态，不骗人。
  const copy = (key, text) => {
    let done = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      done = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      done = false;
    }
    if (!done && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedKey(''), 2500);
  };

  // 模拟凭证选择：读取文件名作为凭证（演示阶段，接后端由真实文件上传替换）
  const handleEvidenceFile = (e) => {
    const f = e.target.files && e.target.files[0];
    setEvidenceName(f ? `${f.name} · ${(f.size / 1024 / 1024).toFixed(1)} MB` : '');
    setError('');
  };

  const handleSubmit = () => {
    if (amountNum <= 0) {
      setError(t('请输入有效金额'));
      return;
    }
    const bc = selectedCard;
    if (!bc) {
      setError(isDeposit
        ? t('请选择付款户口（可用本人名下户口首充验证）')
        : t('请先添加并验证一个 {cur} 收款户口').replace('{cur}', activeCurrency));
      return;
    }
    if (!isDeposit) {
      const min = getMinWithdraw(activeCurrency);
      if (amountNum < min) {
        setError(t('最低提现金额为 {amount}').replace('{amount}', `${cur.symbol}${formatExactAmount(min)}`));
        return;
      }
    }
    if (!isDeposit && freeze.frozen) { // 凡动必冻拦截
      setError(t('安全冻结生效中：安全项变更后 24 小时内无法提现'));
      return;
    }
    const opts = {
      currency: activeCurrency,
      amount: amountNum,
      method: '银行转账',
      cardId: bc.id,
      bank: bc.bank,
      cardNo: bc.cardNo,
    };
    let ok;
    if (isDeposit) {
      ok = submitDepositRequest({
        ...opts,
        // 凭证选填（2026-12-14 修正）：无凭证提交 null，财务可在后台「要求补传」；
        // 传 { name: '' } 空壳会让后台误以为有凭证。name 与 size 分开存，后台只显示文件名。
        evidence: evidenceName
          ? { name: evidenceName.split(' · ')[0], size: evidenceName.split(' · ')[1] || '—', uploadedAt: '' }
          : null,
        // 对账三元组（2026-10-29）：参考代码已写进用户汇款备注，是财务侧最强的匹配键
        refCode,
        refNo: '',
        transferDate: '',
        // 资金去向（2026-11-13）：cash = A 现金账户；mandate = B 委托账户
        accountType: mandateTarget ? 'mandate' : 'cash',
        mandateAccountId: mandateTarget?.id || '',
      });
    } else {
      // 返回 req 对象（2026-12-15 · VATP：双向回链需要单号）；布尔语境用 !! 归一
      ok = !!submitWithdrawRequest(opts);
    }
    if (!ok) {
      setError(isDeposit ? t('入金申请提交失败，请检查付款户口') : t('可用余额不足、未达最低提现金额或收款户口未通过验证'));
      return;
    }
    // 提交成功 → 跳转资金申请详情页（新申请 unshift 到头部，取最新一条）
    const reqs = isDeposit ? depositRequests : withdrawRequests;
    const req = reqs[0];
    navigate(`#fund-request/${req.id}`);
  };

  // 币种选择（充值按「汇款币种」= 用户实际汇出什么；提现按「出金币种」= 账上真有的钱）
  const renderCurrencyChips = (list, opts = {}) => (
    <div className="fund-method-chips">
      {list.map(c => {
        // 提现：非港币且可用为 0 → 置灰。仍然把币种列出来，用户才知道「有这个币种、只是还没钱」，
        // 而不是以为平台不支持。
        const empty = opts.disableEmpty && c.key !== 'HKD' && getAvailableCash(c.key) <= 0;
        return (
          <button
            key={c.key}
            type="button"
            className={`chip ${currency === c.key ? 'active' : ''}`}
            disabled={empty}
            title={empty ? t('该币种暂无可提余额') : undefined}
            onClick={() => { setCurrency(c.key); setError(''); }}
          >
            {c.key}
          </button>
        );
      })}
    </div>
  );

  const renderAmountField = (placeholder) => (
    <div className="form-group">
      <label className="form-label">{t('金额')}</label>
      <div className="input-group">
        <span className="input-symbol">{cur.symbol}</span>
        <input
          className="form-input"
          type="number"
          placeholder={placeholder}
          value={amount}
          onChange={e => { setAmount(e.target.value); setError(''); }}
          inputMode="decimal"
        />
      </div>
    </div>
  );

  // ---------- 提现（保持原闭环，仅复用新的页头/币种组件） ----------
  const renderWithdraw = () => (
    <>
      <p className="text-muted text-sm fund-operation-note">
        {/* 可用口径（2026-11-02 口径 B）：余额 - 申购冻结 - 在途提现；金额按定版口径 formatExactAmount */}
        {`${t('当前可用')} ${cur.label} ${cur.symbol}${formatExactAmount(getAvailableCash(activeCurrency))}`}
      </p>

      {freeze.frozen && (
        <div className="sc-freeze-banner">
          <ShieldCheck size={16} />
          <span>{t('安全冻结生效中：提现功能将暂停至 {time}（{reason}）').replace('{time}', String(freeze.until).replace('T', ' ').slice(0, 16)).replace('{reason}', freeze.reason || '')}</span>
        </div>
      )}

      <div className="card fund-operation-form">
        {withdrawCurrencies.length > 1 && (
          <div className="form-group">
            <label className="form-label">{t('币种')}</label>
            {renderCurrencyChips(withdrawCurrencies, { disableEmpty: true })}
            {hasEmptyWithdrawCurrency && (
              <p className="fund-field-hint">{t('灰色币种暂无可提余额；对应币种入金到账后即可选择。')}</p>
            )}
          </div>
        )}

        {renderAmountField(t('请输入金额'))}

        {/* 费用与到账（2026-11-04 会议纪要 + 集团 FR-13）：金额输入即展示费率/手续费/预计到账；
            费率按卡的开户地区分本地/跨境两档，后台可配；手续费从提现金额中扣除。 */}
        {(() => {
          const quote = getWithdrawQuote(activeCurrency, amountNum, selectedCard);
          const min = getMinWithdraw(activeCurrency);
          return (
            <div className="card fund-operation-card">
              <h2 className="card-title">{t('费用与到账')}</h2>
              <div className="kyc-review-row"><span>{t('出金费率')}</span><strong>{quote.rate}% · {quote.isCross ? t('跨境汇款') : t('本地出金')}</strong></div>
              <div className="kyc-review-row"><span>{t('手续费')}</span><strong>{cur.symbol}{formatExactAmount(quote.fee)}</strong></div>
              <div className="kyc-review-row"><span>{t('预计到账')}</span><strong>{cur.symbol}{formatExactAmount(quote.net > 0 ? quote.net : 0)}</strong></div>
              <p className="fund-field-hint">{t('最低提现金额 {amount}；手续费从提现金额中扣除。').replace('{amount}', `${cur.symbol}${formatExactAmount(min)}`)}</p>
            </div>
          );
        })()}

        <div className="form-group">
          <label className="form-label">{t('收款户口（白名单）')}</label>
          {/* 2026-10-29：原生 select 弹系统下拉（Web 感），改为触发按钮 + 底部选项弹层 */}
          <button
            type="button"
            className="form-input fund-card-trigger"
            onClick={() => cardOptions.length > 0 && setCardPickerOpen(true)}
            aria-label={t('收款户口（白名单）')}
          >
            <span className={selectedCard ? '' : 'text-muted'}>
              {selectedCard ? `${selectedCard.bank} ${selectedCard.maskedNo} · ${selectedCard.currency}` : t('暂无 {cur} 白名单户口，请先完成验证').replace('{cur}', activeCurrency)}
            </span>
            <ChevronDown size={16} className="fund-card-trigger-chevron" />
          </button>
          {cardOptions.length === 0 && (
            <p className="form-error">{t('暂无 {cur} 白名单户口，请先完成验证').replace('{cur}', activeCurrency)}</p>
          )}
        </div>

        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary btn-full" onClick={handleSubmit}>
          {t('提交提现申请')}
        </button>
      </div>
      {/* 持有数币（2026-12-15 · VATP）：提现页底部的承接入口 */}
      {vatpEntry ? (
        <button type="button" className="card convert-entry" onClick={() => navigate(vatpEntry.hash)}>
          <span className="convert-entry-ico"><Bitcoin size={18} /></span>
          <span className="convert-entry-main">
            <strong>{t('持有数币？')}</strong>
            <span>{vatpEntry.locked ? t('数币出金即将开放') : t('数币可按平台报价兑换出金，直接转入银行户口')}</span>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      ) : convertEntry ? (
        <button
          type="button"
          className="card convert-entry"
          onClick={() => navigate(convertEntry.locked ? convertEntry.hash : '#convert/fiat_to_crypto')}
        >
          <span className="convert-entry-ico"><Bitcoin size={18} /></span>
          <span className="convert-entry-main">
            <strong>{t('持有数币？')}</strong>
            <span>{convertEntry.locked ? t('即将开放') : t('先在数币兑换换成法币，再回到这里提现')}</span>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      ) : null}
    </>
  );

  // ---------- 银行转账（① 转账指令 → ② 登记） ----------
  // 2026-12-14 对齐持牌交易所入金页：参考代码回到通栏普通行、与收款字段同卡；
  // 到账通道只剩银行转账（FPS 选项从未进数据层），收款字段全列（2026-12-15 不再折叠）。
  const renderBankTransfer = () => (
    <>
      <div className="fund-step">
        <span className="fund-step-num">1</span>
        <h2 className="fund-step-title">{t('转账至 HighBlock 指定银行账户')}</h2>
      </div>

      {/* 收款账户币种：账户由币种决定——先选「钱汇到哪个账户」，整张卡随后切换。 */}
      <div className="deposit-ccy" role="group" aria-label={t('收款账户币种')}>
        {depositCurrencies.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`deposit-ccy-btn${activeCurrency === c.key ? ' is-on' : ''}`}
            aria-pressed={activeCurrency === c.key}
            onClick={() => {
              setCurrency(c.key);
              setError('');
            }}
          >
            {c.key === 'HKD' ? t('港币 HKD') : t('美元 USD')}
          </button>
        ))}
      </div>

      <div className="card fund-acct-card">
        <div className="fund-acct-head">
          <strong>{t('请汇款至')}</strong>
          <span className="fund-acct-bank">{t(acc.bank)}</span>
        </div>

        {/* 参考代码：汇出去之前必须看到、抄进备注的字段；与收款字段同卡同字号，不放大 */}
        <AccountRow rowKey="ref" label={t('参考代码')} value={refCode} mono copiedKey={copiedKey} onCopy={copy} />
        <p className="fund-acct-warn">
          <AlertTriangle size={14} />
          <span>{t('汇款备注请填参考代码，否则入账可能延迟；部分银行另需填「账单编号」。')}</span>
        </p>

        <AccountRow rowKey="bankNameEn" label={t('银行名称')} value={acc.bankNameEn || acc.bank} long copiedKey={copiedKey} onCopy={copy} />
        <AccountRow rowKey="accountName" label={t('账户名/受益人')} value={acc.accountName} long copiedKey={copiedKey} onCopy={copy} />
        <AccountRow rowKey="accountNo" label={t('账号')} value={acc.accountNo} mono copiedKey={copiedKey} onCopy={copy} />

        <AccountRow rowKey="swift" label="SWIFT" value={acc.swift || '—'} mono copiedKey={copiedKey} onCopy={copy} />
        <AccountRow rowKey="bankCode" label={t('银行编号')} value={acc.bankCode || '—'} mono copiedKey={copiedKey} onCopy={copy} />
        <AccountRow rowKey="bankAddress" label={t('银行地址')} value={acc.bankAddress || '—'} long copiedKey={copiedKey} onCopy={copy} />
      </div>

      <div className="fund-step">
        <span className="fund-step-num">2</span>
        <h2 className="fund-step-title">{t('转账后登记')}</h2>
      </div>

      <button
        type="button"
        className={`fund-deposit-toggle${depositFormOpen ? ' is-open' : ''}`}
        aria-expanded={depositFormOpen}
        aria-controls="fund-deposit-form"
        onClick={() => setDepositFormOpen((v) => !v)}
      >
        <span className="fund-deposit-toggle-main">
          <strong>{t('已转账？点此登记')}</strong>
          <span>{t('填写金额与回执，提交后财务核对入账')}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className="fund-deposit-toggle-chev" />
      </button>

      {depositFormOpen && (
        <>
      <div className="card fund-operation-form" id="fund-deposit-form">
        {!mandateHidden && mandate.state === 'active' && mandate.account && (
          <div className="form-group">
            <label className="form-label">{t('资金去向')}</label>
            <div className="fund-target-options">
              <button
                type="button"
                className={depositTarget === 'cash' ? 'is-active' : ''}
                aria-pressed={depositTarget === 'cash'}
                onClick={() => setDepositTarget('cash')}
              >
                <strong>{t('现金账户')}</strong>
                <span>{t('用于基金申购与日常出入金')}</span>
              </button>
              <button
                type="button"
                className={depositTarget === 'mandate' ? 'is-active' : ''}
                aria-pressed={depositTarget === 'mandate'}
                onClick={() => setDepositTarget('mandate')}
              >
                <strong>{t('委托账户')}</strong>
                <span>{mandate.account.no} · {t('由基金经理管理')}</span>
              </button>
            </div>
            <p className="fund-field-hint">{t('资金到账后按所选账户入账；入账后不可更改，如需调整请联系客户经理。')}</p>
          </div>
        )}

        {renderAmountField(t('按银行回执填写'))}

        <div className="form-group">
          {/* 凭证选填（2026-12-14）：缺失时财务可在后台「要求补传」，不挡提交；一行入口，不占半屏 */}
          <button type="button" className="fund-evidence-row" onClick={() => fileRef.current && fileRef.current.click()}>
            <span className="fund-evidence-row-icon"><Upload size={18} /></span>
            <span className="fund-evidence-row-main">
              <strong>{evidenceName ? evidenceName.split(' · ')[0] : t('转账凭证（可选）')}</strong>
              <span>{evidenceName ? `${evidenceName.split(' · ')[1] || ''} · ${t('点击重新上传')}` : t('支持 PDF / JPG / PNG')}</span>
            </span>
            <ChevronRight size={16} className="fund-evidence-row-chev" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf"
            style={{ display: 'none' }}
            onChange={handleEvidenceFile}
          />
        </div>

        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary btn-full" onClick={handleSubmit}>
          {t('提交登记')}
        </button>
      </div>

      <div className="fund-deposit-notes">
        <h2>{t('注意')}</h2>
        <ul>
          <li>{t('请勿使用联名卡或第三方支付（Wise / Payment Asia）汇款，以免入金失败并造成退款损失。')}</li>
          <li>{t('仅接受本人名下银行户口转出，付款人姓名须与账户实名一致。')}</li>
          <li>{t('本地转账一般即时到账；跨境电汇 1–3 个工作日，以银行为准。')}</li>
        </ul>
      </div>
        </>
      )}

    </>
  );

  // 选卡弹层：充值「从」行与提现「收款户口」共用同一份卡与选中态。
  // 2026-11-04：充值列本人全部有效卡（未验证卡标注「首充 ≥1万加白」）；出金只列已验证卡。
  const cardOptions = isDeposit ? myCards : whitelistedCards.filter(c => c.currency === activeCurrency);
  const selectedCard = cardOptions.find(c => c.id === bankCard) || cardOptions[0] || null;
  const pickCard = (id) => {
    setBankCard(id);
    setError('');
    setCardPickerOpen(false);
  };
  // 2026-11-10：充值侧名额口径每币种 ≤3 张 × 3 币种，最多 9 张——平铺时币种交错难扫读。
  // 改为按币种分组、当前汇款币种组排最前；提现侧本就单币种，分组头自动隐藏。
  // 币种不在三币种内的历史/异常卡兜底归入「其他币种」组，避免凭空消失。
  const cardGroups = currencyOptions
    .filter(o => cardOptions.some(c => c.currency === o.key))
    .map(o => ({ key: o.key, label: t(o.label), cards: cardOptions.filter(c => c.currency === o.key) }));
  const otherCurrencyCards = cardOptions.filter(c => !currencyOptions.some(o => o.key === c.currency));
  if (otherCurrencyCards.length > 0) cardGroups.push({ key: '_other', label: t('其他币种'), cards: otherCurrencyCards });
  cardGroups.sort((a, b) => (b.key === activeCurrency) - (a.key === activeCurrency));
  const renderCardOption = (c) => (
    <button key={c.id} ref={el => { if (el && c.id === selectedCard?.id) el.scrollIntoView({ block: 'nearest' }); }} type="button" className={`fund-card-option${c.id === selectedCard?.id ? ' selected' : ''}`} onClick={() => pickCard(c.id)}>
      <span className="fund-card-option-main">
        <strong>{c.bank}</strong>
        <span className="text-muted text-sm">{c.maskedNo} · {c.currency}{c.whitelistStatus !== BANK_CARD_STATUS.VERIFIED ? ` · ${t('首充验证')}` : ''}</span>
      </span>
      {c.id === selectedCard?.id && <Check size={18} className="fund-card-option-check" />}
    </button>
  );
  const renderCardPicker = () => !cardPickerOpen ? null : (
    <>
      <div className="sheet-mask" onClick={() => setCardPickerOpen(false)} />
      <div className="sheet">
        <div className="sheet-header">
          <h3>{t('选择银行户口')}</h3>
          <button className="btn-icon" aria-label={t('关闭')} onClick={() => setCardPickerOpen(false)}><X size={18} /></button>
        </div>
        {cardOptions.length === 0 ? (
          <p className="text-muted text-sm sheet-sub">
            {isDeposit
              ? t('暂无可用银行户口，请先添加银行户口')
              : t('暂无 {cur} 白名单户口，请先完成验证').replace('{cur}', activeCurrency)}
          </p>
        ) : (
          <div className="fund-card-options">
            {cardGroups.map(g => (
              <div key={g.key} className="fund-card-group">
                {cardGroups.length > 1 && <span className="fund-card-group-label">{g.label}</span>}
                {g.cards.map(renderCardOption)}
              </div>
            ))}
          </div>
        )}
        <button type="button" className="btn btn-outline btn-sm btn-full" onClick={() => { setCardPickerOpen(false); navigate('#bank-cards'); }}>
          {t('管理银行户口')}
        </button>
      </div>
    </>
  );

  return (
    <div className="page fund-operation-page hb-app">
      <div className="subpage-sticky">
        <div className="page-header">
          <button className="back-btn" aria-label={t('返回')} onClick={() => goBack('#asset')}><ArrowLeft size={20} /></button>
          <h1>{isDeposit ? t('充值入金') : t('提现出金')}</h1>
          {isDeposit && (
            <button className="btn-icon" title={t('资金流水')} aria-label={t('资金流水')} onClick={() => navigate('#transactions')}>
              <ReceiptText size={18} />
            </button>
          )}
        </div>
      </div>

      {!isDeposit && (
        <p className="text-muted text-sm fund-operation-note">
          {t('提现打款至本人白名单户口，财务复核后汇出。')}
        </p>
      )}

      {!isDeposit && !hasNoCard && renderWithdraw()}

      {!isDeposit && hasNoCard && (
        <div className="card fund-empty-card">
          <p>{t('暂无绑定银行户口，无法提现')}</p>
          <p className="text-muted text-sm">{t('提现仅支持本人已验证的白名单户口，绑定并通过验证后即可发起。')}</p>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('#bank-cards')}>{t('去添加')}</button>
        </div>
      )}

      {isDeposit && myCards.length === 0 && (
        <div className="card fund-empty-card">
          <p>{t('请先添加银行户口，再汇款')}</p>
          <p className="text-muted text-sm">{t('添加银行户口后，用该户口首充 ≥1万 HKD 等值即可自动加入白名单。')}</p>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('#bank-cards')}>{t('去添加')}</button>
        </div>
      )}

      {isDeposit && myCards.length > 0 && (
        <>
          <div className="fund-pay-row">
            <span className="fund-pay-label">{t('付款户口')}</span>
            <div className="fund-pay-control">
              {/* 2026-10-29：原生 select → 触发按钮（同一底部选卡弹层）；管理入口在弹层底部 */}
              <button
                type="button"
                className="fund-pay-select fund-pay-trigger"
                onClick={() => setCardPickerOpen(true)}
                aria-label={t('付款户口')}
              >
                {selectedCard ? `${selectedCard.bank} · ${selectedCard.maskedNo}` : t('选择银行户口')}
              </button>
              <ChevronDown size={16} />
            </div>
          </div>
          {/* 首充加白门槛（2026-12-14）：低于门槛的单据会被核销拒绝并原路退回，必须在汇款前说 */}
          {selectedCard && selectedCard.whitelistStatus !== BANK_CARD_STATUS.VERIFIED && (
            <p className="fund-pay-hint">{t('该户口首次入金需 ≥ HK$10,000（或等值），确认到账后加入资金白名单。')}</p>
          )}

          {renderBankTransfer()}
        </>
      )}

      {renderCardPicker()}
    </div>
  );
}
