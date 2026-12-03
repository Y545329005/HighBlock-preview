// #ui-kit —— APP 重做设计基座评审页（2026-12-01）
//
// 内部评审页：不进 BottomNav、不对投资人开放，作用是把「tokens + 基础组件」
// 放在一起对照稿件，迁移三条主线之前先在这里定稿。
//
// 为什么不走 t()：本页陈列的是设计基座本身（字号/色值/组件形态），不是业务文案；
// 词条进词典反而会污染三语库。业务文案的 i18n 走后面每页迁移时正常接 t()。
//
// 访问：/#ui-kit（需登录态，与其余路由一致）

import { useState } from 'react';
import './../ui/tokens.css';
import './../ui/kit.css';
import {
  HbButton,
  HbCard,
  HbSectionHead,
  HbPill,
  HbTabs,
  HbRow,
  HbList,
  HbFacts,
  HbEmpty,
  HbField,
  HbSheet,
  HbCover,
  HbSticky,
} from '../ui/components';

const SWATCHES = [
  ['--hb-action', '#122D5E'],
  ['--hb-gold', '#C4A465'],
  ['--hb-text', '#122D5E'],
  ['--hb-muted', '#687A99'],
  ['--hb-line', '#D6DEE8'],
  ['--hb-panel', '#EEF1F5'],
];

const TYPES = [
  ['display-lg', '37px', '探索'],
  ['display-md', '33px', '认购项目'],
  ['display-sm', '29px', '项目简介'],
  ['text-3xl', '19px', '核心看点'],
  ['text-2xl', '17px', '项目赛道'],
  ['text-xl', '16px', '正文基准'],
  ['text-lg', '15px', '说明文字'],
  ['text-md', '14px', '按钮文字'],
  ['text-base', '13px', '辅助信息'],
  ['text-sm', '12px', '极小辅助'],
  ['text-xs', '11px', 'EYEBROW'],
];

function Block({ title, api, children, note }) {
  return (
    <section className="hb-kit-block">
      <div className="hb-kit-label">
        <h2>{title}</h2>
        <code>{api}</code>
      </div>
      {children}
      {note && <p className="hb-kit-note">{note}</p>}
    </section>
  );
}

export default function UiKit() {
  const [tab, setTab] = useState('overview');
  const [sheet, setSheet] = useState(false);
  const [name, setName] = useState('');

  return (
    <div className="hb-app">
      <div className="hb-page">
        <HbSticky title="设计基座" />

        <p className="hb-p" style={{ marginTop: 18 }}>
          重做方案的第一批交付：tokens 与九个基础组件。配色取自稿件（深蓝 #122D5E + 金 #C4A465），
          与官网同源；字号按「9 档正文 + 3 档 display」收敛。
        </p>

        <Block title="色板" api=".hb-app 作用域">
          <div className="hb-kit-swatch">
            {SWATCHES.map(([name_, hex]) => (
              <div key={name_}>
                <i style={{ background: hex }} />
                <span>{name_.replace('--hb-', '')}</span>
              </div>
            ))}
          </div>
        </Block>

        <Block title="字号" api="--hb-text-* / --hb-display-*" note="稿件里的 10px 并入 11px 档；display 字距由 -.07em 收敛到 -.04em（CJK 下 -.07em 会挤字）。">
          <div className="hb-kit-type">
            {TYPES.map(([token, px, sample]) => (
              <div key={token}>
                <span>{px}</span>
                <span style={{ fontSize: `var(--hb-${token})`, letterSpacing: token.startsWith('display') ? 'var(--hb-tracking-display)' : 0 }}>
                  {sample}
                </span>
              </div>
            ))}
          </div>
        </Block>

        <Block title="按钮" api="<HbButton variant block>" note="三种形态：主按钮（深蓝实底）/ 次按钮（发丝边框）/ 文字按钮。最小触控高度 48px。">
          <div className="hb-btnrow" style={{ marginBottom: 10 }}>
            <HbButton onClick={() => {}}>登记关注意向</HbButton>
            <HbButton variant="outline" onClick={() => {}}>项目咨询</HbButton>
          </div>
          <div className="hb-btnrow" style={{ marginBottom: 10 }}>
            <HbButton variant="outline" onClick={() => {}}>关注</HbButton>
            <HbButton variant="outline" onClick={() => {}}>对比</HbButton>
            <HbButton onClick={() => {}}>立即报名</HbButton>
          </div>
          <HbButton block onClick={() => {}}>确认意向</HbButton>
          <div style={{ height: 10 }} />
          <HbButton block disabled onClick={() => {}}>暂无可认购项目</HbButton>
          <div style={{ height: 10 }} />
          <HbButton variant="text" onClick={() => {}}>全部提取</HbButton>
        </Block>

        <Block title="卡片与页头" api="<HbSectionHead> <HbPill>" note="卡片只用发丝边框，不用阴影——阴影留给弹层，靠线分层。">
          <HbSectionHead title="下一场路演" meta="1 场" />
          <HbCard>
            <p className="hb-eyebrow hb-eyebrow--gold">AI · C 轮</p>
            <h3 className="hb-h3">人工智能基础设施专场</h3>
            <p className="hb-small" style={{ margin: 0 }}>11月30日 周一 16:29–20:34 · 中环</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <HbPill>线下活动</HbPill>
              <HbPill tone="gold">即将开始</HbPill>
              <HbPill tone="ok">已报名</HbPill>
              <HbPill tone="warn">席位紧张</HbPill>
            </div>
            <div style={{ marginTop: 16 }}>
              <HbButton block onClick={() => {}}>活动详情</HbButton>
            </div>
          </HbCard>
        </Block>

        <Block
          title="事实格"
          api="<HbFacts items className>"
          note="两列，1px 间隙即发丝线；缺值统一显示「—」，不写「暂无」。sub 是同一事实的第二行（日期下的时段）；className=&quot;hb-facts--asym&quot; 用于不等分（1.6 : 1）。"
        >
          <HbFacts
            items={[
              { label: '项目赛道', value: '人工智能' },
              { label: '投资阶段', value: 'C 轮' },
              { label: '地区', value: '北京' },
              { label: '成立时间', value: '2015' },
              { label: '路演状态', value: '已结束' },
              { label: '上市计划', value: '' },
            ]}
          />
          <HbFacts
            className="hb-facts--asym"
            items={[
              { label: '活动日期', value: '12月1日 周二', sub: '20:00–22:00' },
              { label: '参与方式', value: '实体活动' },
            ]}
          />
        </Block>

        <Block title="页签" api="<HbTabs items value onChange>" note="选中态靠金线下划线，不靠底色；横向可滚动，容纳 5 段也不挤。">
          <HbTabs
            ariaLabel="项目详情"
            value={tab}
            onChange={setTab}
            items={[
              { key: 'overview', label: '概览' },
              { key: 'research', label: '投研' },
              { key: 'docs', label: '资料' },
              { key: 'roadshow', label: '路演' },
              { key: 'consult', label: '咨询' },
            ]}
          />
          <p className="hb-kit-note">当前：{tab}</p>
        </Block>

        <Block title="列表行" api="<HbList> <HbRow>" note="整行可点；chevron 只在真会跳转时给，静态事实行不放箭头。">
          <HbList>
            <HbRow label="账户概览" value="已开立" chevron onClick={() => {}} />
            <HbRow label="认购订单" value="2 笔" chevron onClick={() => {}} />
            <HbRow label="投资者文件" chevron onClick={() => {}} />
            <HbRow label="专业投资者认证" value="待核实" />
          </HbList>
        </Block>

        <Block title="封面" api="<HbCover accent name foot>" note="五套配色按项目序号取模，不依赖外链图；金色细框是封面唯一的装饰。">
          <div style={{ display: 'grid', gap: 12 }}>
            {[1, 2, 3, 4, 5].map((a) => (
              <HbCover key={a} accent={a} eyebrow={`AI · 档案 ${a}`} name="人工智能基础设施项目" foot="PROJECT ARCHIVE / 已结束" />
            ))}
          </div>
        </Block>

        <Block title="空态" api="<HbEmpty title hint>">
          <HbEmpty title="暂无开放认购项目" hint="新的份额供给会先在这里出现。" />
        </Block>

        <Block title="表单" api="<HbField>" note="输入框走浅灰底 + 发丝边框；不用原生 select / date，选择器与日期轮由既有 BottomPicker / DateWheelPicker 承担。">
          <HbField label="联系人" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="请输入姓名" />
          <HbField label="咨询内容" name="note" multiline placeholder="想了解这一轮的份额供给与费用结构" />
          <HbButton block onClick={() => setSheet(true)}>打开底部弹层</HbButton>
        </Block>

        <Block title="底部弹层" api="<HbSheet open title onClose>">
          <p className="hb-kit-note">弹层是意向登记、资料申请、项目咨询三个动作的统一容器。</p>
        </Block>
      </div>

      <HbSheet open={sheet} title="登记关注意向" onClose={() => setSheet(false)}>
        <p className="hb-p">这一轮你想先了解哪一层？</p>
        <HbList>
          <HbRow label="后续路演" onClick={() => setSheet(false)} />
          <HbRow label="深入了解项目" onClick={() => setSheet(false)} />
          <HbRow label="后续融资机会" onClick={() => setSheet(false)} />
        </HbList>
        <div style={{ marginTop: 18 }}>
          <HbButton block onClick={() => setSheet(false)}>确认意向</HbButton>
        </div>
      </HbSheet>
    </div>
  );
}
