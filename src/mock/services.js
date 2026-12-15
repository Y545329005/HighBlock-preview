// 数字资产账户（2026-12-04）：基金主体在托管平台开立的集团账号下的用户子账户。
// 托管服务由独立主体 HighBlock Custody Limited 提供；首次进入走「开通数字资产账户」确认，
// 不做服务目录/环境切换——它是资产域里的一个资金通道，不是与「探索」平级的业务。
// 只放配置，不放状态：主体名、文件版本都在这一个文件里，法务 / RO 定稿后只改这里。
//
// 依据（2026-12-02 讨论 + 2026-12-04 场景修正）：
// - HashKey「选择站点」的目录层不适用于本场景：我们没有第二个可浏览的服务环境，
//   只有一个托管账户与一道开通确认。
// - 托管口径相反，四条风险不能照抄：HashKey 的 Web3 钱包是用户自持私钥；
//   我们是托管方共管密钥、用户不持有私钥（托管平台外放能力 PRD AC-02）。
// - 因此对客名称不用「Web3 钱包」——那个词在用户心里等于自持钥 + 连 DApp。

export const SERVICE_SECURITIES = 'securities';
export const SERVICE_DIGITAL_ASSETS = 'digital-assets';

// 数字资产服务（托管口径）。
// currentVersion 独立于 termsState（持牌平台条款包）：钱包协议改版只让钱包用户重同意，
// 不逼全部持牌用户重签；反之亦然。
export const digitalAssetTerms = {
  currentVersion: 'draft-0.1',
  // 提供方主体已确认（2026-12-03）：HighBlock Custody Limited。
  // 法定名称在三种界面语言下都原样使用，不翻译、不缩写。
  // 用户是集团账号下的子账户；用户与谁签约（托管方直签 / 平台代理）待法务确认，
  // 定稿前对客只写「由 {entity} 保管」，不暗示用户在托管方拥有独立账户。
  provider: {
    'zh-CN': 'HighBlock Custody Limited',
    'zh-HK': 'HighBlock Custody Limited',
    en: 'HighBlock Custody Limited',
  },
  // 三份文件。agreementId 为 null = 正文尚未提供：这类文件不进界面的同意句
  //（空弹窗比不弹更糟，「待定稿」标签也不该出现在客户面前）；版本只进同意记录，不在界面展示。
  // 提供方已确认为独立主体 HighBlock Custody Limited：三份都必须是该主体自己的文本，
  // 尤其隐私政策——数据控制者不同，不能沿用 HighBlock Securities 的 v1.3。
  docs: [
    { id: 'digital-asset-service', version: 'draft-0.1', agreementId: null },
    { id: 'privacy-policy', version: 'draft-0.1', agreementId: null },
    { id: 'digital-asset-risk', version: 'draft-0.1', agreementId: null },
  ],
};

export function providerName(lang) {
  return digitalAssetTerms.provider[lang] || digitalAssetTerms.provider['zh-HK'];
}

// 数币法币通道（VATP）执行主体（2026-12-15 占位）：
// 数法转换属经营 VA 交易服务，BWW124（第 1/4/9 类）不覆盖，兑换与出金执行由集团 VATP 持牌实体承担。
// 正式主体定名后只改这一处常量，全局引用随之更新；功能生效仍以牌照落地为前提（后台可收口）。
export const VATP_ENTITY = 'BitV 集团持牌实体';
