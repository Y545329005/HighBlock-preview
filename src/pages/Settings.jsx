import { useState } from 'react';
import {
  ArrowLeft, Shield, Lock, LogOut, Languages, AlertTriangle, Trash2, Check,
} from 'lucide-react';
import SecurityVerifySheet from '../components/SecurityVerifySheet';
import {
  currentUser, platformBrand,
  resolveSensitiveFactors, consumeAuthToken, deleteUserAccount,
} from '../mock/data';
import { useLang, LANGUAGES } from '../i18n';
import { HbList, HbRow, HbSheet, HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';

// 设定（2026-12-02）：一页装「我怎么用它」——登录安全、语言、会话结束（登出）与关系的终止（删除账户）。
// 2026-12-04 晚：身份与状态搬回「我的」——姓名/邮箱是身份事实，PI 状态与有效期是状态，
// 两者都在「我的」呈现；设定只留「能改 / 能执行」的项。判据：设定回答「我能改什么」，
// 我的回答「我是谁、什么状态、下一步做什么」。
//
// 曾经按内容属性拆成「账户」与「设定」两页，同日撤回（2026-12-02）：
// 两页的目标是同一个意图，拆开只是逼用户先做一次「这算账户还是算设定」的分类判断，
// 而语言/密码恰好落在这条模糊线上。合并的依据不是「内容少」，是「同一意图、同一频次」；
// 等账户侧长到 8-10 行（绑定卡/登录设备/实名资料）再拆，且那时叫「账户与安全」。
export default function Settings({ navigate, goBack, setToast, setIsLoggedIn, isLoggedIn = true }) {
  const { lang, setLang, t } = useLang();

  // 删除账户（2026-11-18 自安全中心上移：层级太深，Apple 5.1.1(v) 入口须浅）：
  // 风险确认 → 身份验证 → 数据层校验（在途事项拦截）→ 提交 → 强制退登，与 5.3.1 顺序一致
  const [deleteRisk, setDeleteRisk] = useState(false);
  const [deleteFlow, setDeleteFlow] = useState(null); // null | { kind: 'delete-account'|'relogin', factors? }
  // 登出（2026-12-05 自「我的」移入）：确认层沿用原样，行为不变——退出是可逆的，
  // 按钮用普通动作色，红色只留给删除账户。
  const [confirmLogout, setConfirmLogout] = useState(false);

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

  const handleLogout = () => {
    // 与「我的」原行为一致：退出 = 游客态，落项目列表并保留底栏；不跳登录页。
    setConfirmLogout(false);
    setIsLoggedIn(false);
    navigate('#projects');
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
                {t('设定')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          {/* 个人信息 / PI 认证两组已于 2026-12-04 晚移出本页：
              设定只放「能改 / 能执行」的项（密码、语言、注销、版本）；
              身份事实与认证状态归「我的」（个人信息弹层 + 认证行副行的有效期）。 */}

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

          {/* 账户（2026-12-05）：登出与删除同属账户生命周期，放在同一组。
              登出可逆，走普通行；删除不可逆，保持红色并排在最后。 */}
          <h2 className="hb-group-title">{t('账户')}</h2>
          <HbList plain>
            <HbRow
              icon={<LogOut size={16} aria-hidden="true" />}
              label={t('退出登录')}
              onClick={() => setConfirmLogout(true)}
              ariaLabel={t('退出登录')}
            />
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

        {/* 登出确认（2026-12-05 自「我的」搬入）：行为与文案保持原样 */}
        <HbSheet open={confirmLogout} title={t('确定退出登录？')} onClose={() => setConfirmLogout(false)}>
          <p className="hb-sheet-note">{t('退出后需重新登录，才能继续查看项目与消息。')}</p>
          <div className="hb-btnrow">
            <HbButton variant="outline" block onClick={() => setConfirmLogout(false)}>{t('取消')}</HbButton>
            <HbButton block onClick={handleLogout}>{t('退出登录')}</HbButton>
          </div>
        </HbSheet>
      </div>
    </div>
  );
}
