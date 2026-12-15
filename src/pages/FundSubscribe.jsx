import { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { funds, submitFundOrder, getAvailableCash, latestNav, getHoldings, fundFeeRates, formatExactAmount, formatShares, fundMonthsLabel, getSuitability, minorUnitOf } from '../mock/data';
import { groupDigits, applyNumberInput } from '../lib';
import { useLang } from '../i18n';

import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';

// 申购申请（2026-10-28 四轮重做）
// 定位：一次不可撤销的资金转移的最后一道闸门，不是「表单页」。页面只回答三个问题——
//   ① 会从我账上拿走多少  ② 这些钱换到多少份  ③ 点下去还能不能反悔
// 因此信息按「问题」排，不按「数据分类」排：身份条（买的是什么）→ 交易卡（输入 + 后果）
// → 口径说明（数字怎么来的）→ 固定底栏（唯一动作）。
// 余额申购模式不变：页面不出现基金收款账户，钱的进出统一由「资金」模块承担。
export default function FundSubscribe({ id, navigate, goBack, setToast }) {
  const { t } = useLang();
  // 不用 funds[0] 兜底（2026-10-29）：非法 id / 草稿产品会因此显示成 f1，
  // 而且申购单会真的提交到 f1——「构建绿灯、动作打错人」比报错危险得多。
  const fund = funds.find(f => f.id === id) || null;
  const closed = !fund || fund.status !== 'open';
  // 币种固定为基金主币种（2026-10-28 五轮）：原来给了 HKD/USD/CNH 三选，
  // 但净值只有一条且标的是 HKD 份额——选 USD 会用 HKD 净值算份额，等于算错；
  // 且 USD/CNH 余额都不到起投额。多币种份额属二期，届时每个币种要有自己的净值序列。
  const currency = fund?.navMeta?.currency || fund?.currency?.[0] || 'HKD';
  // 默认空：预填任何一个金额都是在替用户做决定
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const available = fund ? getAvailableCash(currency) : 0;
  const nav = fund ? latestNav(fund) : 0;
  // 适当性（2026-12-03）：产品风险 vs 用户风险测评等级。数据层同样有兜底拦截。
  const suit = fund ? getSuitability(fund) : { state: 'missing', assessment: null, fundRank: 0 };
  const riskOk = suit.state === 'match';
  const minInvestment = fund?.minInvestment || 0;
  // 动态起投门槛（2026-11-13 会议口径）：与数据层 submitFundOrder 同口径——首笔看产品条款
  // minInvestment，有本基金持仓后追加只须 stepInvestment 且为其整数倍。数据层是权威，这里只做就地提示。
  const held = !!fund && getHoldings().some(h => h.fundId === fund.id);
  const stepInvestment = (fund?.stepInvestment || 0) > 0 ? fund.stepInvestment : minInvestment;
  const minReq = held ? Math.min(stepInvestment, minInvestment) : minInvestment;
  const amountNum = Number(amount) || 0;
  const subscribeRate = fundFeeRates(fund).subscribe;
  const feeAmount = Math.round(amountNum * subscribeRate);
  const netAmount = amountNum - feeAmount;
  // 与 confirmFundOrder 同口径（整数 floor）预估；确认日净值不同，预估与确认份额自然有差
  const estShares = netAmount > 0 && nav > 0 ? Math.floor(netAmount / nav) : 0;
  const afterBalance = Math.max(0, available - amountNum);
  const shortfall = amountNum > available ? amountNum - available : 0;
  const belowMin = amountNum > 0 && amountNum < minReq;
  const notStepMultiple = held && stepInvestment > 0 && amountNum > 0 && amountNum % stepInvestment !== 0;
  const canSubmit = !closed && riskOk && amountNum > 0 && shortfall === 0 && !belowMin && !notStepMultiple;
  // 可用余额本身不够门槛时，「全部」只会一键生成一个必然失败的状态——不给这个按钮，直接说差多少。
  // 有持仓时「全部」向下取整到追加门槛的整数倍，否则一键填出的金额必然被倍数校验拦下
  const fillTarget = held && stepInvestment > 0
    ? Math.floor(available / stepInvestment) * stepInvestment
    : Math.floor(available);
  const showFillAll = fillTarget >= minReq;
  const minTopUp = available < minReq ? minReq - available : 0;
  const cashGap = Math.max(shortfall, minTopUp);

  const onAmount = (e) => { applyNumberInput(e, setAmount, minorUnitOf(currency)); setError(''); };
  const fillAll = () => { setAmount(String(fillTarget)); setError(''); };

  const submit = () => {
    const res = submitFundOrder({ fundId: fund.id, currency, amount: amountNum });
    if (!res.ok) {
      setConfirming(false);
      setError(t(res.error));
      return;
    }
    // 货基 T+0（2026-12-06）：提交即确认，文案与落点都不能再说「冻结 / 等财务确认」。
    const instant = fund?.dealing?.instantConfirm === true;
    setToast && setToast(instant
      ? t('申购已确认，份额已入账')
      : t('申购申请已提交，资金已冻结，等待财务确认'));
    navigate(instant ? '#funds/holdings' : '#payment-plan/funds/pending');
  };

  // 未上架 / 不存在：不可进入申购流程（数据层 submitFundOrder 也拦 status）
  if (closed) {
    return (
      <div className="page p-fund-trade hb-app">
        <div className="subpage-sticky">
          <div className="page-header">
            <button className="back-btn" aria-label={t('返回')} onClick={() => goBack('#funds')}><ArrowLeft size={20} /></button>
            <h1>{t('申购申请')}</h1>
          </div>
        </div>
        <div className="card reports-note">
          <p className="text-muted text-sm">{t('该产品暂未开放，或已下架。如需了解详情请联系客户经理。')}</p>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('#funds')}>{t('查看其他产品')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page p-fund-trade hb-app">
      <div className="subpage-sticky">
        <div className="page-header">
          <button className="back-btn" aria-label={t('返回')} onClick={() => goBack(`#fund/${fund.id}`)}><ArrowLeft size={20} /></button>
          <h1>{t('申购申请')}</h1>
        </div>
      </div>

      {/* 身份条：成交页重述关键条款（合规惯例）——用户在这一屏确认的，不只是金额 */}
      <div className="p-fund-trade-ident">
        <div className="p-fund-trade-ident-name">{t(fund.name)}</div>
        <div className="p-fund-trade-ident-meta">
          <span>{t('锁定')} {fundMonthsLabel(fund.lockMonths, t, t('无锁定'))}</span>
          <span>{t('期限')} {fundMonthsLabel(fund.termMonths, t, t('无固定期限'))}</span>
          {/* 身份条写产品条款（首笔）；追加门槛是持仓状态相关口径，动态提示在下方输入区 */}
          <span>{t('首笔')} {currency} {formatExactAmount(minInvestment)}</span>
        </div>
      </div>

      {/* 适当性结论（2026-12-03）：未测评 / 不匹配都在输入金额之前说清，
          不让用户填完金额才在提交时被拦。 */}
      <div className={`card p-fund-trade-suit is-${suit.state}`}>
        {suit.state === 'missing' ? (
          <>
            <strong>{suit.expired ? t('风险测评已过有效期') : t('尚未完成风险测评')}</strong>
            <p>
              {suit.expired
                ? t('有效期 12 个月，请重新测评后再申购。')
                : t('完成测评后，系统会核对产品风险与您的承受等级。')}
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('#risk-assessment')}>
              {suit.expired ? t('重新测评') : t('去测评')}
            </button>
          </>
        ) : suit.state === 'mismatch' ? (
          <>
            <strong>{t('风险等级不匹配')}</strong>
            <p>
              {t('本产品为 {}，高于您的 {}。线上申购暂不可用，请联系客户经理。')
                .replace('{}', t(fund.riskLevel))
                .replace('{}', t(suit.assessment.label))}
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('#risk-assessment')}>
                {t('重新测评')}
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('#support')}>
                {t('联系客户经理')}
              </button>
            </div>
          </>
        ) : (
          <p className="p-fund-trade-suit-ok">
            {t('风险匹配：{} · {}').replace('{}', t(suit.assessment.label)).replace('{}', t(fund.riskLevel))}
          </p>
        )}
      </div>

      <div className="card p-fund-trade-card">
        <label className="p-fund-trade-label" htmlFor="sub-amount">{t('申购金额')}</label>
        <div className="p-fund-trade-input">
          <span className="p-fund-trade-unit">{currency}</span>
          <input
            id="sub-amount"
            type="text"
            inputMode="decimal"
            value={groupDigits(amount)}
            placeholder="0"
            onChange={onAmount}
          />
        </div>
        <div className="p-fund-trade-hint">
          <span>{t('可用余额')} {currency} {formatExactAmount(available)}</span>
          {showFillAll && (
            <div className="p-fund-trade-quick">
              <button type="button" onClick={fillAll}>{t('全部')}</button>
            </div>
          )}
        </div>

        {/* 余额不足是最常见的失败路径：就地给出差额与出口，不让用户滚到底部找 */}
        {cashGap > 0 && (
          <div className="p-fund-trade-alert">
            <span>{t('可用余额不足，还差')} {currency} {formatExactAmount(cashGap)}</span>
            <button type="button" className="p-fund-trade-alert-link" onClick={() => navigate('#fund-operation/deposit')}>
              {t('去入金')}
            </button>
          </div>
        )}
        {minTopUp === 0 && belowMin && (
          <p className="p-fund-trade-alert is-plain">
            {held
              ? `${t('追加申购最低')} ${currency} ${formatExactAmount(minReq)}`
              : `${t('低于起投金额')} ${currency} ${formatExactAmount(minInvestment)}`}
          </p>
        )}
        {notStepMultiple && (
          <p className="p-fund-trade-alert is-plain">
            {t('追加申购金额须为 {} 的整数倍').replace('{}', `${currency} ${formatExactAmount(stepInvestment)}`)}
          </p>
        )}

        <dl className="p-fund-trade-rows">
          {feeAmount > 0 && (
            <div className="p-fund-trade-row">
              <dt>{t('认购费')} ({(subscribeRate * 100).toFixed(2)}%)</dt>
              <dd>{amountNum > 0 ? `−${currency} ${formatExactAmount(feeAmount)}` : '—'}</dd>
            </div>
          )}
          <div className="p-fund-trade-row">
            <dt>{t('参考净值')}</dt>
            <dd>{nav}</dd>
          </div>
        </dl>

        <div className="p-fund-trade-result">
          <span className="p-fund-trade-result-label">{t('预估份额')}</span>
          <strong className="p-fund-trade-result-value">
            {estShares > 0 ? formatShares(estShares) : '—'}<em>{t('份')}</em>
          </strong>
        </div>

        <div className="p-fund-trade-after">
          <span>{t('提交后可用余额')}</span>
          <strong>{currency} {formatExactAmount(afterBalance)}</strong>
        </div>
      </div>

      {/* 口径说明：私募按确认日净值复核，估算≠成交。这是本页最容易被误解的一条，常显不折叠 */}
      <p className="p-fund-trade-note">
        {fund?.dealing?.instantConfirm
          ? t('货基按最近净值即时确认，份额立即入账；赎回同样 T+0。')
          : t('本页数字按最近净值估算；私募基金按确认日净值复核，实际成交份额可能不同。提交后资金立即冻结，财务确认前可撤销。')}
      </p>
      {/* 特殊申购（2026-11-13 会议）：经董事批准的例外（如首笔降档）走线下人工审批，前端不放开 */}
      <p className="p-fund-trade-note">
        {t('特殊申购安排（如经批准的首笔降档）请联系客户经理线下办理，系统不受理。')}
      </p>

      {error && <p className="form-error">{error}</p>}

      <div className="bottom-action-bar p-fund-trade-cta">
        <button className="btn btn-primary btn-full" onClick={() => setConfirming(true)} disabled={!canSubmit}>
          {t('提交申购申请')}
        </button>
      </div>

      {/* 二次确认：100 万级、提交即冻结，一次确认换掉「误触后要走后台撤销」 */}
      {confirming && (
        <>
          <div className="sheet-mask" onClick={() => setConfirming(false)} />
          <div className="sheet p-fund-trade-sheet">
            <div className="sheet-header">
              <h3>{t('确认申购')}</h3>
              <button className="btn-icon" onClick={() => setConfirming(false)}><X size={18} /></button>
            </div>
            <p className="sheet-sub">{t(fund.name)}</p>

            <dl className="p-fund-trade-rows is-sheet">
              <div className="p-fund-trade-row">
                <dt>{t('申购金额')}</dt>
                <dd>{currency} {formatExactAmount(amountNum)}</dd>
              </div>
              {feeAmount > 0 && (
                <div className="p-fund-trade-row">
                  <dt>{t('认购费')}</dt>
                  <dd>−{currency} {formatExactAmount(feeAmount)}</dd>
                </div>
              )}
              <div className="p-fund-trade-row">
                <dt>{t('预估份额')}</dt>
                <dd>{formatShares(estShares)} {t('份')}</dd>
              </div>
              <div className="p-fund-trade-row">
                <dt>{t('提交后可用余额')}</dt>
                <dd>{currency} {formatExactAmount(afterBalance)}</dd>
              </div>
            </dl>

            <p className="p-fund-trade-sheet-note">
              {fund?.dealing?.instantConfirm
                ? t('提交后按最近净值即时确认，份额立即入账。')
                : t('提交后资金立即冻结，财务按确认日净值复核后份额入账；确认前可撤销。')}
            </p>

            <div className="p-fund-trade-sheet-actions">
              <button className="btn btn-outline" onClick={() => setConfirming(false)}>{t('取消')}</button>
              <button className="btn btn-primary" onClick={submit}>{t('确认提交')}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
