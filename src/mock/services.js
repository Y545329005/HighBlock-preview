// 服务目录（2026-12-02）：一个 APP 里由不同主体提供的服务，切换时走「交接确认」。
// 只放配置，不放状态：主体名、文件版本都在这一个文件里，法务 / RO 定稿后只改这里，不动页面。
//
// 依据（2026-12-02 讨论）：
// - HashKey「选择站点」的两层模型（目录 + 服务确认）可以整体吸收：主体结构与我们同构
//   （同一集团、不同主体、不同监管范围）。
// - 但托管口径相反，四条风险不能照抄：HashKey 的 Web3 钱包是用户自持私钥；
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
  provider: {
    'zh-CN': 'HighBlock Custody Limited',
    'zh-HK': 'HighBlock Custody Limited',
    en: 'HighBlock Custody Limited',
  },
  // 三份文件。agreementId 为 null = 法务尚未提供正文：同意句里只显示名称 +「待法務定稿」，
  // 不给空正文（空弹窗比不弹更糟）；版本只进同意记录，不在界面展示。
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
