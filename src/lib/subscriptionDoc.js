// 项目认购单据标题（按订单状态）——单据中心列表 / 认购单据页 / 未来入口共用同一映射，
// 避免同一状态在两个页面叫不同名字。值是 t() 的简体 key。
export const SUBSCRIPTION_DOC_TITLE = {
  pending_confirm: '认购申请回执',
  confirmed: '份额确认单',
  refunded: '退款回单',
  cancelled: '认购撤销回单',
};
