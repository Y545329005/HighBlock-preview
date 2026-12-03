import { useState } from 'react';
import {
  ArrowLeft, Shield, Lock, BadgeCheck, Languages, Clock, XCircle, AlertCircle, Award,
  AlertTriangle, Trash2, User, Mail, CalendarDays, Check,
} from 'lucide-react';
import SecurityVerifySheet from '../components/SecurityVerifySheet';
import {
  currentUser, KYC_STATUS, platformBrand,
  resolveSensitiveFactors, consumeAuthToken, deleteUserAccount,
} from '../mock/data';
import { useLang, LANGUAGES } from '../i18n';
import { HbList, HbRow, HbSheet, HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';

// 设定（2026-12-02）：一页装「我与这个 App 的关系」——我是谁（资料/资格）、
// 我怎么用它（密码/语言）、以及关系的终止（删除账户）。页尾版本。
//
// 曾经按内容属性拆成「账户」与「设定」两页，同日撤回（2026-12-02）：
// 两页的目标是同一个意图，拆开只是逼用户先做一次「这算账户还是算设定」的分类判断，
// 而语言/密码恰好落在这条模糊线上。合并的依据不是「内容少」，是「同一意图、同一频次」；
// 等账户侧长到 8-10 行（绑定卡/登录设备/实名资料）再拆，且那时叫「账户与安全」。
export default function Settings({ navigate, goBack, setToast, setIsLoggedIn, isLoggedIn = true }) {
  const pi = currentUser.pi;
  const { lang, setLang, t } = useLang();

  // 删除账户（2026-11-18 自安全中心上移：层级太深，Apple 5.1.1(v) 入口须浅）：
  // 风险确认 → 身份验证 → 数据层校验（在途事项拦截）→ 提交 → 强制退登，与 5.3.1 顺序一致
  const [deleteRisk, setDeleteRisk] = useState(false);
  const [deleteFlow, setDeleteFlow] = useState(null); // null | { kind: 'delete-account'|'relogin', factors? }

  // 游客态（2026-12-02）：设定页只保留语言与版本，账户类分组（个人信息 / PI / 登录安全 /
  // 删除账户）整组不渲染。early return 放在全部 hooks 之后，保证 hook 顺序稳定。
  if (!isLoggedIn) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-sticky">
            <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
              <div className="hb-titlegroup">
                <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}>
                  <ArrowLeft size={20} />
                </button>
                <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>{t('设定')}</h1>
              </div>
            </div>
          </div>
          <div className="hb-body">
            <h2 className="hb-group-title">{t('语言设置')}</h2>
            <HbList plain>
              {LANGUAGES.map((l) => (
                <HbRow
                  key={l.code}
                  icon={<Languages size={16} aria-hidden="true" />}
                  label={l.label}
                  value={lang === l.code ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
                  onClick={() => setLang(l.code)}
                  ariaLabel={l.label}
                />
              ))}
            </HbList>
            <div className="hb-version">
              <span>{t('版本')} {platformBrand.appVersion}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2026-09-18：PI 卡片分态渲染——此前无条件展示"已认证"，KYC 提交后即误导用户已获 PI 资格。
  // 仅 verified 且未过期展示认证详情；pending/rejected/expired 展示对应状态与操作；
  // none 仅在 KYC 已通过时展示"去认证"入口（KYC 未过不展示，避免超前引导）。
  const piStatus = pi?.status || 'none';
  const piExpiresAt = pi?.expiresAt;
  const piExpired = !!(piExpiresAt && new Date(piExpiresAt.replace(' ', 'T')).getTime() < Date.now());
  const kycApproved = currentUser.kyc_status === KYC_STATUS.APPROVED;

  // 删除账户（Apple 5.1.1(v)）：风险确认 → 身份验证 → 数据层校验 → 执行/拒绝
  const confirmDeleteAccount = () => {
    setDeleteRisk(false);
    const factors = resolveSensitiveFactors();
    if (factors.length === 0) {
      setToast(t('账户状态异常，请联系客服'));
      return;
    }
    setDeleteFlow({ kind: 'delete-account', factors });
  };

  const onDeletedVerified = (token) => {
    const consumed = consumeAuthToken(token);
    if (!consumed.ok) { setToast(t('验证凭证已失效，请重新验证')); setDeleteFlow(null); return; }
    const res = deleteUserAccount(currentUser.id);
    setDeleteFlow(null);
    if (!res.ok) { setToast(t(res.message)); return; }
    setDeleteFlow({ kind: 'relogin', message: t('账户删除申请已提交，您的账户与全部数据将被永久删除。') });
  };

  const piCard = (() => {
    if (piStatus === 'verified' && !piExpired) {
      return {
        state: 'verified',
        icon: BadgeCheck,
        title: `${t('已认证')} · ${t(pi?.category || '专业投资者')}`,
        sub: pi?.basis ? t(pi.basis) : '',
        tag: t('有效'),
        tagCls: 'tag-success',
        target: null,
      };
    }
    if (piStatus === 'verified' && piExpired) {
      return {
        state: 'expired',
        icon: AlertCircle,
        title: t('PI 认证已过期'),
        sub: t('您的专业投资者资格已到期，需重新提交认证资料以恢复参与资格。'),
        tag: t('已过期'),
        tagCls: 'tag-warning',
        target: '#kyc-pi',
      };
    }
    if (piStatus === 'pending') {
      return {
        state: 'pending',
        icon: Clock,
        title: t('PI 认证审核中'),
        sub: t('您的专业投资者认证申请已成功提交，我们将在 1-3 个工作日内完成审核。'),
        tag: t('审核中'),
        tagCls: 'tag-warning',
        target: '#pi-submitted',
      };
    }
    if (piStatus === 'rejected') {
      return {
        state: 'rejected',
        icon: XCircle,
        title: t('PI 认证未通过'),
        sub: currentUser.kyc_profile?.rejectReason || t('资料不完整'),
        tag: t('未通过'),
        tagCls: 'tag-danger',
        target: '#kyc-pi',
      };
    }
    if (piStatus === 'none' && kycApproved) {
      return {
        state: 'none',
        icon: Award,
        title: t('未完成 PI 认证'),
        sub: t('完成专业投资者认证后可咨询项目'),
        tag: '',
        tagCls: '',
        target: '#kyc-pi',
      };
    }
    return null;
  })();
  const PiCardIcon = piCard?.icon;
  // 行尾状态词与「我的」页同一套用词与色调：已认证深色 / 审核中金 / 异常橙 / 未认证灰。
  // 用三元而非查表：每个词都写成 t 加字面量的调用，审计才扫得到（变量型 t() 是盲区）。
  const piStateLabel =
    piCard?.state === 'verified' ? t('已认证')
      : piCard?.state === 'pending' ? t('审核中')
        : piCard?.state === 'rejected' ? t('未通过')
          : piCard?.state === 'expired' ? t('已过期')
            : t('未认证');
  const piTone =
    piCard?.state === 'verified' ? 'ok'
      : piCard?.state === 'pending' ? 'gold'
        : piCard?.state === 'none' ? null
          : 'warn';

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
                {t('设定')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          {/* 个人信息：核对用，值行不带箭头 */}
          <h2 className="hb-group-title">{t('个人信息')}</h2>
          <HbList plain>
            <HbRow icon={<User size={16} aria-hidden="true" />} label={t('姓名')} value={t(currentUser.name)} />
            <HbRow icon={<Mail size={16} aria-hidden="true" />} label={t('邮箱')} value={currentUser.email} />
          </HbList>

          {/* PI 认证（2026-12-02 重排）：状态并进行尾，与「我的」页认证行同构；
              verified 再补有效期一行核对信息，非 verified 整行可点去处理 */}
          {piCard && (
            <>
              <h2 className="hb-group-title">{t('PI 认证')}</h2>
              <HbList plain>
                <HbRow
                  icon={<PiCardIcon size={16} aria-hidden="true" />}
                  label={t('PI 认证')}
                  sub={piCard.sub || undefined}
                  value={
                    <span className="hb-listrow-state" data-tone={piTone || undefined}>
                      {piStateLabel}
                    </span>
                  }
                  chevron={!!piCard.target}
                  onClick={piCard.target ? () => navigate(piCard.target) : undefined}
                  ariaLabel={t('PI 认证')}
                />
                {/* 不再展示「认证编号」：它与「我的」页的 UID 是同一个值（INV-0001），
                    同一串数字两处两个名字只会让人以为是两个号。有效期保留——它决定何时要换证。 */}
                {piCard.state === 'verified' && (
                  <HbRow icon={<CalendarDays size={16} aria-hidden="true" />} label={t('有效期至')} value={pi?.expiresAt || '—'} />
                )}
              </HbList>
            </>
          )}


          {/* 登录安全：2FA 首期未对接，已移除（2026-12-02）；「最近登录」也撤下——
              它的数据是种子占位，且安全记录属于安全中心的上下文，不该当设置页的脚注。 */}
          <h2 className="hb-group-title">{t('登录安全')}</h2>
          <HbList plain>
            <HbRow
              icon={<Lock size={16} aria-hidden="true" />}
              label={t('修改登录密码')}
              chevron
              onClick={() => navigate('security-center')}
            />
          </HbList>

          <h2 className="hb-group-title">{t('语言设置')}</h2>
          <HbList plain>
            {LANGUAGES.map((l) => (
              <HbRow
                key={l.code}
                icon={<Languages size={16} aria-hidden="true" />}
                label={l.label}
                value={lang === l.code ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
                onClick={() => setLang(l.code)}
                ariaLabel={l.label}
              />
            ))}
          </HbList>

          {/* 删除账户：危险行标红，与登出同一套语言（红图标块 + 红标签 + 说明副行） */}
          <h2 className="hb-group-title">{t('删除账户')}</h2>
          <HbList plain>
            <HbRow
              className="hb-listrow--danger"
              icon={<Trash2 size={16} aria-hidden="true" />}
              label={t('申请删除账户')}
              sub={t('注销后您的身份认证资料与平台数据将被永久删除，且不可恢复')}
              chevron
              onClick={() => setDeleteRisk(true)}
            />
          </HbList>

          {/* 版本属于「关于这个应用」，在这一页页尾；「关于」讲公司与法律，只留版权 */}
          <div className="hb-version">
            <span>{t('版本')} {platformBrand.appVersion}</span>
          </div>
        </div>

        {/* ===== 删除流程弹窗层 ===== */}

        {/* 风险确认（5.3.1 同序：风险提示 → 身份验证 → 执行） */}
        {/* 确认层与退出登录同一套（2026-12-02）：HbSheet 有进出动画，危险键用 .hb-btn--danger。
            提交后的「安全提示」仍用不可关闭的旧面板——那一步账户已经删了，不允许点遮罩就走。 */}
        <HbSheet open={deleteRisk} title={t('删除账户')} onClose={() => setDeleteRisk(false)}>
          <div className="hb-danger-note">
            <AlertTriangle size={18} aria-hidden="true" />
            <p>{t('注销后，您的账户信息、身份认证资料与平台数据将被永久删除且不可恢复。进行中的咨询与未办结事项需先行处理。')}</p>
          </div>
          <div className="hb-btnrow">
            <HbButton variant="outline" block onClick={() => setDeleteRisk(false)}>{t('取消')}</HbButton>
            <HbButton variant="danger" block onClick={confirmDeleteAccount}>{t('我已了解，继续')}</HbButton>
          </div>
        </HbSheet>

        {/* 前置身份验证（因子矩阵与安全中心一致：resolveSensitiveFactors） */}
        {deleteFlow?.kind === 'delete-account' && (
          <SecurityVerifySheet
            open
            factors={deleteFlow.factors}
            onVerified={onDeletedVerified}
            onClose={() => setDeleteFlow(null)}
            subtitle={t('验证通过后可删除账户')}
          />
        )}

        {/* 提交完成 → 强制退登页 */}
        {deleteFlow?.kind === 'relogin' && (
          <>
            <div className="sheet-mask" />
            <div className="sheet">
              <div className="sheet-header">
                <h3>{t('安全提示')}</h3>
              </div>
              <div className="emergency-risk">
                <Shield size={26} />
                <p>{deleteFlow.message}</p>
              </div>
              <div className="emergency-risk-actions">
                <button
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => {
                    setDeleteFlow(null);
                    setIsLoggedIn(false);
                    navigate('login');
                  }}
                >
                  {t('重新登录')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
