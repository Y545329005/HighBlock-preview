// 项目认购单状态元数据（2026-12-15 · 研发 6 问口径落地）
//
// 这张表是「研发状态 → 用户文案 / 分组 / 步骤 / 可撤销」的唯一映射。
// 页面只消费这里，不再各自写 statusLabel / orderStep：
//   - detail：进度页副行、单据说明用的长文案；
//   - label：列表 / 胶囊用的短文案；
//   - docLabel：A4 认购单据「当前状态」字段；
//   - group：页面分段唯一依据（active / done / closed），保证任何状态不会掉出列表；
//   - tone：gold = 处理中等待、ok = 已完成、plain = 结束；页面再按各自组件映射。
//
// 说明：signed / frozen 是订单上游状态（签约 → 冻结 → 待定价确权），
// 当前线上提交会直接落 pending_confirm，但历史/导入订单可能仍带前两态；
// 不把它们当「已结束」，否则订单会从进度页消失。
export const PROJECT_ORDER_STATUS_META = {
  signed: {
    label: '已签约',
    detail: '已签约',
    docLabel: '已签约',
    tone: 'gold',
    group: 'active',
    step: 1,
    canCancel: true,
  },
  frozen: {
    label: '资金冻结',
    detail: '资金冻结',
    docLabel: '资金冻结',
    tone: 'gold',
    group: 'active',
    step: 2,
    canCancel: true,
  },
  pending_confirm: {
    label: '待确权',
    detail: '待定价确权',
    docLabel: '待定价确权',
    tone: 'gold',
    group: 'active',
    step: 3,
    canCancel: true,
  },
  confirmed: {
    label: '已确权',
    detail: '已确权',
    docLabel: '已确权',
    tone: 'ok',
    group: 'done',
    step: 4,
    canCancel: false,
  },
  refunded: {
    label: '未获配 · 已退款',
    detail: '未获配 · 已退款',
    docLabel: '未获配 · 已退款',
    tone: 'plain',
    group: 'closed',
    step: 0,
    canCancel: false,
  },
  cancelled: {
    label: '已撤销',
    detail: '已撤销',
    docLabel: '已撤销',
    tone: 'plain',
    group: 'closed',
    step: 0,
    canCancel: false,
  },
};

const FALLBACK = {
  label: '处理中',
  detail: '处理中',
  docLabel: '处理中',
  tone: 'gold',
  group: 'active',
  step: 1,
  canCancel: false,
};

export function projectOrderStatusOf(status) {
  return PROJECT_ORDER_STATUS_META[status] || FALLBACK;
}

export const PROJECT_ORDER_STEPS = ['已签约', '资金冻结', '待定价确权', '持仓生效'];

export function projectOrderStepOf(status) {
  return projectOrderStatusOf(status).step;
}
