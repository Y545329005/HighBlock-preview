import { ChevronRight } from 'lucide-react';
import {
  funds, getFundPortfolio, fundMonthsLabel, convertToHKD,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbEmpty } from '../ui/components';

// 金基货架段（2026-12-10 起；2026-12-14 从基金页拆成「段」）
//
// 探索把四段合成一条滚动（DiscoverFeed），这里只负责「基金」段的内容：
// - PI 已确认：产品卡（能投的）。不设组头——页头计数已经写了「N 隻基金」，同一事实不讲两遍。
// - 其他身份（游客 / 未确认 / 过期）：一段服务说明，不含任何产品名、净值、费率。
//   文案只留事实（范围 / 要求 / 有效期），不写平台自述政策。
const HIGH_RISK = '高风险';
// 8-10% → 8–10%（区间号用 en dash，中英文都通）
const prettyReturn = (v) => String(v).replace(/(\d)-(\d)/g, '$1–$2');

// 按目标回报降序（returnSort 是数值下界，展示仍用 returnValue），
// 并列时按风险低→高、起投额低→高兜底。起投额先折 HKD 再比。
const RISK_ORDER = ['低风险', '中低风险', '中风险', '中高风险', '高风险'];
const riskRank = (v) => {
  const i = RISK_ORDER.indexOf(v);
  return i < 0 ? RISK_ORDER.length : i;
};
const returnRank = (f) => {
  const n = Number(f.returnSort);
  if (Number.isFinite(n)) return n;
  const m = String(f.returnValue || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : -1;
};
function sortFunds(list) {
  return list.slice().sort((a, b) =>
    returnRank(b) - returnRank(a)
    || riskRank(a.riskLevel) - riskRank(b.riskLevel)
    || convertToHKD(a.minInvestment || 0, a.currency?.[0] || 'HKD')
      - convertToHKD(b.minInvestment || 0, b.currency?.[0] || 'HKD'));
}

// 起投额按语言格式化：中文「HK$ 100万」与 fundSize 的「HK$ 2.4亿」同款，英文「HK$100M」。
// 直接用 toLocaleString 会在 1/3 列宽里折成两行。
function formatMinInvestment(amount, lang, unitWan, currency = 'HKD') {
  const sym = String(currency).toUpperCase() === 'USD' ? 'US$' : 'HK$';
  if (lang === 'en') {
    if (amount % 100000 === 0) return `${sym}${amount / 1000000}M`;
    return `${sym}${amount.toLocaleString('en-US')}`;
  }
  return amount % 10000 === 0 ? `${sym} ${amount / 10000}${unitWan}` : `${sym} ${amount.toLocaleString('en-US')}`;
}

// 卡上的迷你净值曲线（2026-12-10）：取序列末 26 个周频点（半年），纯 SVG、无坐标轴。
// 点数即周数，图注按实际点数生成，不写死「26 週」。
const SPARK_POINTS = 26;
function sparkOf(series) {
  const src = Array.isArray(series) ? series.slice(-SPARK_POINTS) : [];
  if (src.length < 2) return null;
  const min = Math.min(...src);
  const max = Math.max(...src);
  const span = max - min || 1;
  const pts = src.map((v, i) => {
    const x = (i / (src.length - 1)) * 240;
    const y = 33 - ((v - min) / span) * 30; // 3 ~ 33，上下各留 3px
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  // 方向取窗口首尾（2026-12-15 收益染色）：涨绿跌红，与详情页走势图同一规则
  return { line: pts.join(' '), area: `0,36 ${pts.join(' ')} 240,36`, weeks: src.length, up: src[src.length - 1] >= src[0] };
}

export default function FundsShelf({ navigate, piOk }) {
  const { t, lang } = useLang();
  const heldFundIds = new Set((piOk ? getFundPortfolio().rows : []).map((r) => r.fundId));
  const productList = sortFunds(piOk ? funds.filter((f) => f.status === 'open') : []);

  if (!piOk) {
    return (
      <div className="hb-fund-gate">
        <h2 className="hb-fund-gate-title">{t('基金产品仅向专业投资者提供')}</h2>
        <dl className="hb-fund-gate-facts">
          <div>
            <dt>{t('服务范围')}</dt>
            <dd>{t('私募与另类投资基金、项目认购条款')}</dd>
          </div>
          <div>
            <dt>{t('认证要求')}</dt>
            <dd>{t('专业投资者声明与资产或持牌证明')} · {t('12 个月')}</dd>
          </div>
        </dl>
        <HbButton variant="outline" onClick={() => navigate('#pi-services')}>
          {t('了解专业投资者服务')}
        </HbButton>
      </div>
    );
  }

  return (
    <div className="hb-fund-products">
      {productList.map((f) => {
        const spark = sparkOf(f.navSeries);
        return (
          <button
            key={f.id}
            className="hb-fcard"
            onClick={() => navigate(`#fund/${f.id}`)}
            aria-label={`${t(f.name)} · ${t('查看详情')}`}
          >
            <span className="hb-fcard-head">
              <span className="hb-fcard-type">{t(f.type)}</span>
              {heldFundIds.has(f.id) && <span className="hb-fcard-held">{t('已持有')}</span>}
              <ChevronRight size={15} aria-hidden="true" />
            </span>
            <span className="hb-fcard-name">{t(f.name)}</span>
            <span className="hb-fcard-return">
              <b>{prettyReturn(t(f.returnValue))}</b>
              <span className={f.riskLevel === HIGH_RISK ? 'hb-fcard-risk is-high' : 'hb-fcard-risk'}>
                {t(f.riskLevel)}
              </span>
            </span>
            <span className="hb-fcard-sub">{t(f.returnLabel)} · {t(f.returnNote)}</span>
            {spark ? (
              <span className="hb-fcard-spark">
                <span className="hb-fcard-spark-cap">
                  {t('净值走势')} · {spark.weeks} {t('周')}
                </span>
                <svg viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true" focusable="false" className={spark.up ? 'is-up' : 'is-down'}>
                  <polyline className="hb-fcard-spark-area" points={spark.area} />
                  <polyline className="hb-fcard-spark-line" points={spark.line} />
                </svg>
              </span>
            ) : null}
            <span className="hb-fcard-facts">
              <span>
                <i>{t('锁定期')}</i>
                <b>{fundMonthsLabel(f.lockMonths, t, t('无锁定'))}</b>
              </span>
              <span>
                <i>{t('起投')}</i>
                <b>{formatMinInvestment(f.minInvestment, lang, t('万'), f.navMeta?.currency || 'HKD')}</b>
              </span>
              <span>
                <i>{t('赎回')}</i>
                <b>T+{f.redemptionDays}</b>
              </span>
            </span>
          </button>
        );
      })}
      {productList.length === 0 && <HbEmpty title={t('暂无基金')} />}
    </div>
  );
}
