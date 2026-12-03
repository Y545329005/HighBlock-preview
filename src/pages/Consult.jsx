import { useState } from 'react';
import { Smartphone, Send, MessageCircle, MessageSquare, ChevronDown } from 'lucide-react';
import { useLang } from '../i18n';
import AuthHero from '../components/AuthHero';
import BottomPicker from '../components/BottomPicker';
import { submitConsultLead, currentUser, getLiveProjectById, projectTitle } from '../mock/data';

/* ===== 立即咨询（2026-12-02）=====
   游客留资页：姓名 + 一项联络方式（手机号 / Telegram / WhatsApp / 微信）。
   定位是「投研档案 + 咨询由头」里的**由头**——不设 PI / KYC 门（拦的是申购，不是问询），
   所以在 guard.js 里同时进 PUBLIC_PATHS 与 COMPLIANCE_PATHS。

   视觉走入口页体系（AuthHero + .auth-card + .auth-button），与登录 / 注册同构；
   联络方式四项用探索页签的形态（发丝底线 + 选中 3px 金线），是这一页唯一的品牌点缀。
   区号只对手机号 / WhatsApp 生效，Telegram 用户名与微信号不带前缀。 */

const TEL_CHANNELS = ['phone', 'whatsapp'];

export default function ConsultPage({ goBack, setToast, isLoggedIn = false, projectId = null }) {
  const { t, lang } = useLang();
  // 游客态不读 currentUser（模块单例默认是演示账户 u1，会漏出别人的姓名）
  const [name, setName] = useState(() => (isLoggedIn ? (currentUser.name || '') : ''));
  const [channel, setChannel] = useState('phone');
  const [dial, setDial] = useState('+852');
  const [dialOpen, setDialOpen] = useState(false);
  const [contact, setContact] = useState('');
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(false);

  // 从项目详情进来（#consult/p1）：表单顶部多一行「关于 OpenAI」，线索随之带上 projectId。
  // 项目已下架 / id 不存在时整行不渲染，不提示错误——用户要的是留资，不是查档案。
  const project = projectId ? getLiveProjectById(projectId) : null;
  const projectLabel = project ? projectTitle(project, lang) : '';

  const isTel = TEL_CHANNELS.includes(channel);

  const tabs = [
    { key: 'phone', label: t('手机号'), Icon: Smartphone },
    { key: 'telegram', label: 'Telegram', Icon: Send },
    { key: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle },
    { key: 'wechat', label: t('微信'), Icon: MessageSquare },
  ];

  const contactLabel = channel === 'telegram' ? 'Telegram' : t('微信');

  const placeholder = (() => {
    if (channel === 'phone') return t('请输入手机号码');
    if (channel === 'whatsapp') return t('请输入 WhatsApp 号码');
    if (channel === 'telegram') return t('请输入 Telegram 用户名');
    return t('请输入微信号');
  })();

  // 切换渠道时空掉上一个渠道输入的内容：手机号留在微信号字段里既不会报错，也不会被校验拦住
  const pickChannel = (key) => {
    if (key === channel) return;
    setChannel(key);
    setContact('');
    setErrors({});
  };

  const onSubmit = (e) => {
    e.preventDefault();
    const next = {};
    const value = contact.trim();
    if (!name.trim()) next.name = t('请填写姓名');
    if (!value) next.contact = t('请填写联络方式');
    else if (isTel && !/^[0-9\s-]{6,20}$/.test(value)) next.contact = t('请输入有效的手机号码');
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const rec = submitConsultLead({
      name,
      channel,
      contact: value,
      dialCode: isTel ? dial : '',
      // 从项目详情进来的留资带上项目上下文（客户经理回电时知道问的是哪个）
      projectId: project ? project.id : null,
      // 游客提交不带 userId：陌生人的线索不能挂在演示账户名下
      userId: isLoggedIn ? currentUser.id : null,
    });
    // 校验数据层返回值再显示成功态（保存失败时不能给「已提交」的假象页）
    if (!rec) {
      if (setToast) setToast(t('提交失败，请稍后重试'));
      return;
    }
    setDone(true);
  };

  const dialOptions = [
    { value: '+852', label: '+852', sub: t('香港') },
    { value: '+86', label: '+86', sub: t('中国内地') },
    { value: '+853', label: '+853', sub: t('澳门') },
    { value: '+886', label: '+886', sub: t('台湾') },
    { value: '+65', label: '+65', sub: t('新加坡') },
    { value: '+60', label: '+60', sub: t('马来西亚') },
    { value: '+81', label: '+81', sub: t('日本') },
    { value: '+82', label: '+82', sub: t('韩国') },
  ];

  return (
    <div className="auth-page consult-page">
      <AuthHero
        title={done ? t('提交成功') : t('立即咨询')}
        subtitle={done ? t('您的客户经理会尽快与您联络') : t('请留下您的联系方式，我们会尽快与您联络')}
        compact={done}
        showLogin={!isLoggedIn}
        onBack={() => goBack('#projects')}
      />

      <div className="auth-body">
        <div className="auth-card">
          {done ? (
            <>
              <div className="auth-success-icon">✓</div>
              <button
                type="button"
                className="auth-button primary"
                onClick={() => setDone(false)}
              >
                {t('返回修改')}
              </button>
            </>
          ) : (
            <form onSubmit={onSubmit} noValidate>
              {project ? (
                <p className="consult-ctx">
                  <span>{t('关于')}</span>
                  <b>{projectLabel}</b>
                </p>
              ) : null}
              <div className="form-group">
                <label className="form-label" htmlFor="consult-name">{t('姓名')}</label>
                <input
                  id="consult-name"
                  className={`form-input${errors.name ? ' error' : ''}`}
                  placeholder={t('请输入姓名')}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                  }}
                />
                {errors.name && <span className="error-text">{errors.name}</span>}
              </div>

              <div className="form-group">
                <span className="form-label">{t('联络方式')}</span>
                <div className="consult-tabs">
                  {tabs.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      className={`consult-tab${channel === key ? ' is-on' : ''}`}
                      aria-pressed={channel === key}
                      onClick={() => pickChannel(key)}
                    >
                      <Icon size={13} strokeWidth={1.8} aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>

                {isTel ? (
                  <div className="consult-telrow">
                    <button
                      type="button"
                      className="consult-dial"
                      aria-label={t('选择区号')}
                      onClick={() => setDialOpen(true)}
                    >
                      {dial}
                      <ChevronDown size={13} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <input
                      className={`form-input${errors.contact ? ' error' : ''}`}
                      type="tel"
                      inputMode="tel"
                      aria-label={t('手机号')}
                      placeholder={placeholder}
                      value={contact}
                      onChange={(e) => {
                        setContact(e.target.value);
                        if (errors.contact) setErrors((prev) => ({ ...prev, contact: '' }));
                      }}
                    />
                  </div>
                ) : (
                  <input
                    className={`form-input${errors.contact ? ' error' : ''}`}
                    aria-label={contactLabel}
                    placeholder={placeholder}
                    value={contact}
                    onChange={(e) => {
                      setContact(e.target.value);
                      if (errors.contact) setErrors((prev) => ({ ...prev, contact: '' }));
                    }}
                  />
                )}
                {errors.contact && <span className="error-text">{errors.contact}</span>}
              </div>

              <button type="submit" className="auth-button primary">{t('提交')}</button>
            </form>
          )}
        </div>
      </div>

      <BottomPicker
        open={dialOpen}
        title={t('选择区号')}
        options={dialOptions}
        value={dial}
        onSelect={setDial}
        onClose={() => setDialOpen(false)}
      />
    </div>
  );
}
