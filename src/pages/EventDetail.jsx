import { useState } from 'react';
import { openExternal } from '../lib';
import { ArrowLeft, Copy, Link2, Navigation, ShieldCheck } from 'lucide-react';
import {
  getLiveEventById,
  currentUser,
  registerEvent,
  unregisterEvent,
  isEventRegistered,
  getMyEventRegistration,
  getCheckInCode,
  getLastContactPhone,
  formatDateCN,
  isEventLive,
  getPiStatusForUser,
  PI_STATUS,
} from '../mock/data';
import { isPiEvent } from '../lib/contentTier';
import { PiPageLock } from '../components/PiLock';
import AgreementModal from '../components/AgreementModal';
import { useLang } from '../i18n';
import { HbButton, HbCover, HbFacts, HbPill, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 活动详情（2026-12-01 按稿重做）：探索链路的下游页。
// 版式：满宽封面 → 时间地点事实格 → 名额 → 介绍/议程/看点/主讲人 → 关联项目 → 吸底报名。
// 报名表单改用统一下拉弹层（HbSheet），语义与其它动作（意向登记、资料申请）一致。

export default function EventDetail({ id, navigate, goBack, setToast, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const event = getLiveEventById(id);
  const [isRegistered, setIsRegistered] = useState(() => isLoggedIn && isEventRegistered(id));
  const [showForm, setShowForm] = useState(false);
  const [showPiDefinition, setShowPiDefinition] = useState(false);
  // 报名表（2026-12-01 按业务方口径收敛）：姓名 + 选填电话 + 两项勾选。
  // 邮箱不再采集（账号自带），陪同人数改为「需顾问跟进」勾选。
  const [regForm, setRegForm] = useState({
    name: currentUser.name,
    phone: getLastContactPhone(),
    followUp: false,
    declare: false,
  });

  if (!event) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar">
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#events')}>
              <ArrowLeft size={20} />
            </button>
          </div>
          <p className="hb-p">{t('活动未找到')}</p>
        </div>
      </div>
    );
  }

  // PI 活动整页锁定（2026-12-06）：项目路演 / 参观日属于具体标的的集資溝通，
  // 未确认 PI 时连标题都不渲染（深链也不给场次名），只给服务说明与认证入口。
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  if (isPiEvent(event) && !piOk) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar">
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#events')}>
              <ArrowLeft size={20} />
            </button>
          </div>
          <PiPageLock
            navigate={navigate}
            isLoggedIn={isLoggedIn}
            title="专业投资者活动"
            body="该活动围绕具体项目，报名、会议链接与材料仅向已确认的专业投资者提供。"
          />
        </div>
      </div>
    );
  }

  const isPast = event.status === 'past';
  const isLive = isEventLive(event);
  const isOnline = event.type === 'online';
  const isOffline = event.type === 'offline';
  const hasCapacity = event.capacity != null;
  const myReg = isRegistered ? getMyEventRegistration(event.id) : null;
  const review = myReg?.reviewStatus || 'approved';
  const reviewPending = isRegistered && review === 'pending';
  const reviewRejected = isRegistered && review === 'rejected';
  const shownRegistered = event.registered;
  const full = hasCapacity && shownRegistered >= event.capacity;
  const capPct = hasCapacity ? Math.min(100, Math.round((shownRegistered / event.capacity) * 100)) : 0;
  const phoneTrim = regForm.phone.trim();
  const phoneValid = !phoneTrim || (/^\+?[\d\s\-()]{7,20}$/.test(phoneTrim) && (phoneTrim.match(/\d/g) || []).length >= 7);
  // 只要求「本人拟以专业投资者身份参与」这一条声明；电话缺省、无需填邮箱
  const canSubmit = !!regForm.name.trim() && phoneValid && regForm.declare;
  const checkInCode = (myReg && myReg.checkInCode) || getCheckInCode(event.id, currentUser.id);
  // 报名弹层要确认「报的是哪一场」——只有场次名不够，得带日期与时间
  const whenLine = `${lang === 'en' ? `${event.date.slice(5, 7)}/${event.date.slice(8, 10)}` : formatDateCN(event.date)} · ${String(event.time || '').replace('-', '–')}`;

  const openForm = () => {
    setRegForm({ name: currentUser.name, phone: getLastContactPhone(), followUp: false, declare: false });
    setShowForm(true);
  };

  const confirmRegister = () => {
    const ok = registerEvent(event.id, { phone: phoneTrim, followUp: isOffline && regForm.followUp });
    if (!ok) {
      setToast(t('报名失败，请稍后重试'));
      return;
    }
    setIsRegistered(true);
    setShowForm(false);
    setToast(t('报名已提交，待客户经理审核'));
  };

  const handleCancel = () => {
    unregisterEvent(event.id);
    setIsRegistered(false);
  };

  // 审核未通过：先把旧报名撤掉，再重新走报名表单（否则 isEventRegistered 仍为 true）
  const handleReRegister = () => {
    unregisterEvent(event.id);
    setIsRegistered(false);
    openForm();
  };

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(`${event.location} ${event.address || ''}`.trim());
      setToast(t('地址已复制'));
    } catch {
      setToast(t('复制失败，请长按手动复制'));
    }
  };

  const openMaps = () => {
    const q = encodeURIComponent(event.address || event.location || '');
    openExternal(`https://maps.google.com/?q=${q}`);
  };

  const copyJoinLink = async () => {
    try {
      await navigator.clipboard.writeText(event.joinUrl || '');
      setToast(t('会议链接已复制'));
    } catch {
      setToast(t('复制失败，请长按手动复制'));
    }
  };

  const copyStreamUrl = async () => {
    try {
      await navigator.clipboard.writeText(event.streamUrl || '');
      setToast(t('直播链接已复制'));
    } catch {
      setToast(t('复制失败，请长按手动复制'));
    }
  };

  return (
    <div className="hb-app">
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#events')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('路演详情')}</span>
        <div className="hb-pills">
          {/* 时间状态覆盖全三态，与列表卡片同一口径；已报名是用户态，可叠加。
              状态从封面移到顶栏：封面会滚走，顶栏不会——状态是可行动性信息，得一直在。 */}
          <HbPill tone={isLive ? 'warn' : isPast ? 'plain' : 'gold'}>
            {isLive ? <i className="hb-live-dot" aria-hidden="true" /> : null}
            {isLive ? t('进行中') : isPast ? t('已结束') : t('即将开始')}
          </HbPill>
          {isRegistered && !isPast ? (
            reviewPending
              ? <HbPill tone="gold">{t('待审核')}</HbPill>
              : reviewRejected
                ? <HbPill tone="warn">{t('未通过')}</HbPill>
                : <HbPill tone="ok">{t('已报名')}</HbPill>
          ) : null}
        </div>
      </div>

      <HbCover
        large
        image={event.coverImage || undefined}
        name={t(event.title)}
        foot={`${formatDateCN(event.date)} · ${event.time}`}
      />

      <div className="hb-page hb-page--detail">
        {/* 风险提示前置到封面正下方（2026-12-01）：读者在接触任何活动内容之前
            就知道「这是介绍与交流，不是投资建议」；放页尾是读完之后才纠正，
            对「不得构成招揽」这条来说太晚。同一句话只出现一次，页尾不再重复。 */}
        <p className="hb-disclaimer hb-disclaimer--lead">
          {t('本活动仅作项目介绍及行业交流之用，不构成任何投资建议、要约、招揽或推荐')}
        </p>

        {/* 事实格只留两件投资人真正需要的事实：什么时候、怎么参加。
            时间并入日期格（同一个问题不该拆成两处看）；主办方撤掉——它的值就是
            场次标题里的那家公司（e1「QuantumCore 量子計算路演」→ QuantumCore Technologies），
            真正的主办方是平台，写在「主办方」下面反而说错了。 */}
        <HbFacts
          className="hb-facts--asym"
          items={[
            { label: t('活动日期'), value: formatDateCN(event.date), sub: event.time },
            { label: t('参与方式'), value: isOnline ? t('线上会议') : t('线下活动') },
          ]}
        />

        {/*
          参会信息（2026-12-01）：这一节常驻，回答「我怎么参加」——
          它是这个问题的**唯一落点**，不是报名成功后才出现的一段奖励内容。

          - 线下：地址动作 + 签到须知（原先分在 facts 下方的动作行与一条浮动提示条里）
          - 线上已报名：会议链接 + 进入按钮
          - 线上未报名：链接怎么来（报名后 24 小时经站内通知与邮件发送）

          所以「未报名时这一节没有值」不等于「这一节不该存在」：
          没值的时候它给出的答案恰恰是"链接从哪来"，而这正是报名前最想知道的。
        */}
        {hasCapacity ? (
          <div className="hb-capacity">
            <span>{t('已报 {}/{} 人').replace('{}', shownRegistered).replace('{}', event.capacity)}</span>
            <div className="hb-capacity-bar">
              <div className="hb-capacity-fill" style={{ '--fill': capPct / 100 }} />
            </div>
            <span>{full ? t('名额已满') : t('余 {} 位').replace('{}', event.capacity - shownRegistered)}</span>
          </div>
        ) : null}

        {event.description ? (
          <>
            <h2 className="hb-h2">{t('活动介绍')}</h2>
            <p className="hb-p">{t(event.description)}</p>
          </>
        ) : null}

        {event.speaker ? (
          <>
            <h2 className="hb-h2">{t('主讲人')}</h2>
            <div className="hb-speaker">
              <strong className="hb-speaker-name">{event.speaker}</strong>
              {event.speakerBio ? <p className="hb-speaker-bio">{t(event.speakerBio)}</p> : null}
            </div>
          </>
        ) : null}

        {event.agenda && event.agenda.length > 0 ? (
          <>
            <h2 className="hb-h2">{t('活动议程')}</h2>
            <div className="hb-agenda">
              {event.agenda.map((a, i) => (
                <div key={i} className="hb-agenda-row">
                  <span className="hb-agenda-time">{a.time}</span>
                  <span className="hb-agenda-topic">{t(a.topic)}</span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        {event.highlights && event.highlights.length > 0 ? (
          <>
            <h2 className="hb-h2">{t('活动看点')}</h2>
            <ul className="hb-bullets">
              {event.highlights.map((h, i) => (
                <li key={i}>{t(h)}</li>
              ))}
            </ul>
          </>
        ) : null}

        {/*
          参会信息（2026-12-01 定版）：**页尾最后一节**，回答「我怎么参加」。
          位置依据：这是执行信息，不是决策信息——先让人判断值不值得去（介绍 / 主讲人 / 议程 / 看点），
          再告诉他怎么去。放在事实格后面时，「报名后发送链接」和它指向的「报名参加」隔着两屏，因果断了。

          内容按状态：
          - 线上未报名：一句话说清链接怎么来（不写「待主办方提供」——那是缺失态，不指向任何动作）
          - 已报名且有链接：链接行（可折行、可复制）；「进入」的按钮在吸底，动作归固定层
          - 线下：完整地址 + 打开地图 + 复制（地址属于「怎么去」，不属于事实格的概览）
        */}
        <h2 className="hb-h2">{t('参会信息')}</h2>

        {!isOnline ? (
          <div className="hb-addr">
            <p className="hb-addr-text">{t(event.location)}</p>
            <div className="hb-addr-actions">
              <button className="hb-textact" onClick={openMaps}>
                <Navigation size={13} aria-hidden="true" />
                {t('打开地图')}
              </button>
              <button className="hb-textact" onClick={copyAddress}>
                <Copy size={13} aria-hidden="true" />
                {t('复制地址')}
              </button>
            </div>
          </div>
        ) : null}

        {/* 链接与吸底按钮同一口径：没开始就不给链接，否则按钮禁用了、
            正文里却留着一个能复制走的会议地址，等于开后门。 */}
        {isOnline && !isRegistered ? (
          <p className="hb-meta-line">{t('报名后在本页显示会议链接')}</p>
        ) : null}

        {reviewPending ? (
          <p className="hb-meta-line">{t('报名已提交，待客户经理审核；通过后显示会议链接与入场凭证。')}</p>
        ) : null}

        {reviewRejected ? (
          <p className="hb-meta-line">{t('本次报名未通过审核，可取消后重新报名或联系客户经理。')}</p>
        ) : null}

        {isOnline && isRegistered && !isLive && !isPast ? (
          <p className="hb-meta-line">{t('会议开始后于本页显示链接')}</p>
        ) : null}

        {isRegistered && review === 'approved' && event.joinUrl && isLive ? (
          <div className="hb-linkline">
            <Link2 size={16} aria-hidden="true" />
            <span className="hb-linkline-text">{event.joinUrl}</span>
            <button className="hb-iconbtn" onClick={copyJoinLink} aria-label={t('复制会议链接')}>
              <Copy size={16} />
            </button>
          </div>
        ) : null}

        {isRegistered && review === 'approved' && event.streamUrl && isLive ? (
          <>
            <div className="hb-linkline">
              <Link2 size={16} aria-hidden="true" />
              <span className="hb-linkline-text">{event.streamUrl}</span>
              <button className="hb-iconbtn" onClick={copyStreamUrl} aria-label={t('复制直播链接')}>
                <Copy size={16} />
              </button>
            </div>
            <HbButton block variant="outline" onClick={() => openExternal(event.streamUrl)}>
              {t('观看直播')}
            </HbButton>
          </>
        ) : null}

        <div className="hb-detail-actions">
          {!isLoggedIn ? (
            /* 游客态（2026-12-02）：报名需要身份，按钮直接说明并给出登录出口 */
            <HbButton block onClick={() => navigate(`#login?from=${encodeURIComponent(`#event/${id}`)}`)}>{t('登录后报名')}</HbButton>
          ) : isPast ? (
            <>
              <HbButton block disabled>{t('活动已结束')}</HbButton>
              <HbButton block variant="outline" onClick={() => navigate('#coming-soon/replay')}>{t('观看回放')}</HbButton>
            </>
          ) : isRegistered && reviewPending ? (
            <>
              <HbButton block disabled>{t('待客户经理审核')}</HbButton>
              <HbButton block variant="outline" onClick={handleCancel}>{t('取消报名')}</HbButton>
            </>
          ) : isRegistered && reviewRejected ? (
            <>
              <HbButton block onClick={handleReRegister}>{t('重新报名')}</HbButton>
              <HbButton block variant="outline" onClick={handleCancel}>{t('取消报名')}</HbButton>
            </>
          ) : isRegistered ? (
            <>
              {!isOnline ? (
                <div className="hb-checkin">
                  <span className="hb-small">{t('入场凭证码')}</span>
                  <strong>{checkInCode}</strong>
                  <p className="hb-small" style={{ margin: '6px 0 0' }}>{t('活动现场请出示此凭证码签到')}</p>
                </div>
              ) : null}
              {/* 线上已报名：进入会议是当前唯一的主动作，放在固定层；
                  链接留在页尾参会信息里（信息归正文，动作归吸底） */}
              {/* 已报名但未开始：按钮禁用并说明原因——可点却进不去，
                  比不可点更糟（2026-12-01 反馈） */}
              {isOnline && event.joinUrl ? (
                isLive ? (
                  <HbButton block onClick={() => openExternal(event.joinUrl)}>
                    {t('进入线上会议')}
                  </HbButton>
                ) : (
                  <HbButton block disabled>{t('会议尚未开始')}</HbButton>
                )
              ) : null}
              <HbButton block variant="outline" onClick={handleCancel}>
                {t('取消报名')}
              </HbButton>
            </>
          ) : full ? (
            <HbButton block disabled>{t('名额已满')}</HbButton>
          ) : (
            <HbButton block onClick={openForm}>{t('报名参加')}</HbButton>
          )}
        </div>
      </div>

      <HbSheet open={showForm} title={t('报名信息')} onClose={() => setShowForm(false)}>
        <div className="hb-sheet-sub">
          <p className="hb-sheet-sub-title">{t(event.title)}</p>
          <p className="hb-sheet-sub-when">{whenLine}</p>
        </div>

        <div className="hb-pi">
          <ShieldCheck size={14} aria-hidden="true" />
          <p>
            {t('本活动仅限专业投资者参与')}{' · '}
            <button type="button" className="hb-pi-link" onClick={() => setShowPiDefinition(true)}>
              {t('专业投资者定义')}
            </button>
          </p>
        </div>

        <label className="hb-field">
          <span>{t('姓名')}</span>
          <input value={regForm.name} onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} />
        </label>

        <label className="hb-field">
          <span>
            {t('联系电话')}
            {t('（选填）')}
          </span>
          <input
            value={regForm.phone}
            onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
            placeholder={t('请输入联系电话')}
            inputMode="tel"
          />
          {phoneTrim && !phoneValid ? <span className="hb-err">{t('请输入有效的联系电话')}</span> : null}
        </label>

        {/* 陪同人数不再让用户填：勾选后由专属客户经理跟进安排（2026-12-01 业务口径） */}
        {isOffline ? (
          <label className="hb-check">
            <input
              type="checkbox"
              checked={regForm.followUp}
              onChange={(e) => setRegForm({ ...regForm, followUp: e.target.checked })}
            />
            <span>{t('需携同亲友出席（专属客户经理跟进安排）')}</span>
          </label>
        ) : null}

        {/* 主办方只要求这一句声明；勾选即代表本人作出，取代原来的联络同意书 */}
        <label className="hb-check">
          <input
            type="checkbox"
            checked={regForm.declare}
            onChange={(e) => setRegForm({ ...regForm, declare: e.target.checked })}
          />
          <span>{t('本人拟以专业投资者身份参与；资格须另行核实')}</span>
        </label>

        <HbButton block disabled={!canSubmit} onClick={confirmRegister}>
          {t('确认报名')}
        </HbButton>
      </HbSheet>

      {showPiDefinition ? (
        <AgreementModal agreementId="pi-definition" onClose={() => setShowPiDefinition(false)} />
      ) : null}
    </div>
  );
}
