import { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { RISK_LEVELS, getRiskAssessment, saveRiskAssessment } from '../mock/data';
import { HbButton, HbPill } from '../ui/components';
import { RISK_QUESTIONS, RISK_COVERAGE } from '../mock/riskQuestions';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';

// 风险测评 / 适当性评估（2026-12-03）
//
// 补的是「用户侧」：产品早就有风险等级标签，但此前没有用户风险承受等级，
// 申购前只剩 KYC + PI 资格，没有「产品风险 vs 用户风险」的匹配结论。
// 口径：每人一条记录，重测覆盖；申购页读 getSuitability()，本页只负责产出这条记录。

const levelOf = (score) => RISK_LEVELS.find((l) => score >= l.min && score <= l.max) || RISK_LEVELS[0];

// 每个等级能覆盖的产品风险档（人话版本，页面只写这一行）

export default function RiskAssessment({ goBack }) {
  const { t } = useLang();
  const existing = getRiskAssessment();
  const [answers, setAnswers] = useState(Array(RISK_QUESTIONS.length).fill(null));
  const [editing, setEditing] = useState(!existing);
  const [error, setError] = useState('');
  const [result, setResult] = useState(existing);

  const pick = (qi, score) => {
    setAnswers((prev) => prev.map((v, i) => (i === qi ? score : v)));
    setError('');
  };

  const submit = () => {
    if (answers.some((a) => a == null)) {
      setError(t('请完成全部题目后再提交'));
      return;
    }
    const score = answers.reduce((n, a) => n + a, 0);
    const level = levelOf(score);
    const rec = saveRiskAssessment({ score, level: level.level, label: level.label, answers });
    setResult(rec);
    setEditing(false);
  };

  const restart = () => {
    setAnswers(Array(RISK_QUESTIONS.length).fill(null));
    setError('');
    setEditing(true);
  };

  const showResult = result && !editing;

  return (
    <div className="hb-app">
      <div className="hb-detailbar hb-detailbar--center">
        <button type="button" className="hb-back" onClick={() => goBack('#profile')} aria-label={t('返回')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('风险测评')}</span>
      </div>

      <div className="hb-page">
        {showResult ? (
          <div className="risk-result">
            <span className="risk-result-icon" aria-hidden="true"><ShieldCheck size={22} /></span>
            <p className="risk-result-eyebrow">{t('您的风险承受等级')}</p>
            <h1>{t(result.label)}</h1>
            <div className="risk-result-meta">
              <HbPill tone="gold">{t('{} 分').replace('{}', String(result.score))}</HbPill>
              <span>{t('测评时间')} {result.at}</span>
            </div>
            <p className="risk-result-copy">
              {t('根据本次测评，您可申购 {}。产品风险高于该等级时，线上申购会被拦截。').replace('{}', t(RISK_COVERAGE[result.level]))}
            </p>
            <div className="hb-btnrow">
              <HbButton variant="outline" block onClick={restart}>{t('重新测评')}</HbButton>
              <HbButton block onClick={() => goBack('#profile')}>{t('返回')}</HbButton>
            </div>
          </div>
        ) : (
          <>
            <div className="risk-intro">
              <h1>{t('了解您的风险承受能力')}</h1>
              <p>{t('共 6 题，约 1 分钟。结果用于匹配产品风险等级，不构成投资建议。')}</p>
            </div>

            {RISK_QUESTIONS.map((item, qi) => (
              <section className="risk-q" key={item.key}>
                <h2>{qi + 1}. {t(item.q)}</h2>
                <div className="risk-opts" role="radiogroup" aria-label={t(item.q)}>
                  {item.options.map((opt) => {
                    const on = answers[qi] === opt.score;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className={`risk-opt${on ? ' is-on' : ''}`}
                        onClick={() => pick(qi, opt.score)}
                      >
                        {t(opt.label)}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}

            {error ? <p className="form-error">{error}</p> : null}

            <HbButton block onClick={submit}>{t('提交测评')}</HbButton>
            <p className="hb-small risk-disclaimer">
              {t('测评结果仅用于适当性匹配，平台不会据此作出投资建议。')}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
