import { ChevronLeft } from 'lucide-react';
import { useLang } from '../i18n';
import { platformBrand } from '../mock/data';

/* ===== 共享：顶部品牌行（2026-12-02 白底极简） =====
   撤掉深蓝色块 / 44px logo 圆章 / 32px 品牌大字 / 欢迎副标题：首屏让给表单，
   品牌只留一行字标；持牌披露（主体 + 牌照号）下沉，不再占首屏。
   compact = 二级页（找回密码 / 2FA / 重绑），标题小一档。

   2026-12-02 从 AuthPages.jsx 抽出：立即咨询页（#consult）也走同一套入口页顶栏，
   三页（登录 / 注册 / 咨询）视觉上必须是同一个体系。 */
export default function AuthHero({ title, subtitle, compact, showLogin, showRegister, onBack }) {
  const { t } = useLang();
  return (
    <div className="auth-hero">
      <div className="auth-hero-top">
        <div className="auth-hero-left">
          {/* 2026-12-02 标注：二级页左侧返回（登录 / 注册 / 找回密码 / 成功页）；
              未登录时一律回游客版「我的」。 */}
          {onBack && (
            <button
              type="button"
              className="auth-back"
              aria-label={t('返回')}
              onClick={onBack}
            >
              <ChevronLeft size={22} strokeWidth={1.8} />
            </button>
          )}
          <span className="auth-brand-inline">{platformBrand.nameZh}</span>
        </div>
        <div className="auth-hero-actions">
          {showLogin && <a href="#login" className="auth-login-link">{t('登录')}</a>}
          {showRegister && <a href="#register" className="auth-login-link">{t('注册')}</a>}
        </div>
      </div>

      <div className="auth-hero-text">
        <h1 className={compact ? 'is-compact' : ''}>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  );
}
