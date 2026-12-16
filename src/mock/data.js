// 正式法务文本（2026-10-22 · 公司提供 docx 原文）
import {
  termsOfUseSections, privacyPolicySections, riskDisclosureSections,
  mandateAgreementSections,
} from './legalTexts';
// 项目档案（2026-12-01）：72 条数据由 scripts/import-projects.mjs 自《项目申购咨询版（72 项目对齐）》导出
import { PROJECT_SEED, PROJECT_DOSSIERS, PROJECT_LOGOS } from './projectProfiles';
// 服务目录（2026-12-02）：数字资产服务的提供方与文件版本，与持牌平台条款包分开
import { digitalAssetTerms } from './services';
// 内容块模型（2026-12-14 试点第二批）：维护人自查预览的 API 替身要用它的入口校验
import { validateBlocks } from '../lib/contentBlocks';
import { SECTOR_NAMES } from '../lib/sectors';
// 功能开关（2026-12-16 能力注册表）：存储对象在 featureStore，避免与 features.js 循环 import
import { featureOverrides, featureStoreConfig } from './featureStore';
import { FEATURES, FEATURE_STATE, featureState, isFeatureLive } from './features';

// ========== 钱：币种最小单位（ISO 4217 · 2026-12-14 金额口径统一） ==========
/* 金额的精度是「币种的函数」，不是页面的属性，也不是排版选择。
   ISO 4217 规定每种货币的 minor unit：HKD / USD / CNY / CNH = 2，JPY / KRW = 0，KWD / BHD = 3。
   所以任何金额函数都必须接币种——只接数值的函数从签名上就无法正确工作（历史上三个 helper 都不接）。
   唯一事实源在此，页面与后台一律从这里取，不要各自写死 2。
   为什么放文件最前面：下面是数据层，持仓估值等金额要在构造时就落到最小单位，
   而函数声明会提升、常量不会——放后面会落进 TDZ。 */
export const CURRENCY_MINOR_UNIT = {
  HKD: 2, USD: 2, CNY: 2, CNH: 2,
  JPY: 0, KRW: 0,
  KWD: 3, BHD: 3,
};

/** 币种最小单位位数。未知币种按 2 位兜底——与旧行为一致，不改变既有页面。 */
export function minorUnitOf(currency) {
  const code = String(currency || 'HKD').toUpperCase();
  return Number.isInteger(CURRENCY_MINOR_UNIT[code]) ? CURRENCY_MINOR_UNIT[code] : 2;
}

/** 把金额落到该币种的最小单位上：金额是定点数，不是浮点数。 */
export function roundToMinor(value, currency) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const f = 10 ** minorUnitOf(currency);
  // 先 toPrecision(15) 消掉二进制尾差：1.005 * 100 = 100.49999999999999，
  // 直接 Math.round 会得到 1.00 而不是 1.01。
  return Math.round(Number((n * f).toPrecision(15))) / f;
}

// ========== KYC 状态定义 ==========
export const KYC_STATUS = {
  NOT_STARTED: 'NOT_STARTED',       // 未开始
  IN_PROGRESS: 'IN_PROGRESS',       // 进行中
  PENDING_REVIEW: 'PENDING_REVIEW', // 待审核
  REQUIRES_ACTION: 'REQUIRES_ACTION', // 待补件（后台退回补件，2026-08-13 P1）
  APPROVED: 'APPROVED',             // 已通过
  REJECTED: 'REJECTED',             // 已拒绝
  EXPIRED: 'EXPIRED',               // 已过期
};

// ========== PI 认证状态（2026-08-14 · 独立 PI 审核流） ==========
// PI 认证独立于 KYC：KYC = 实名认证（所有人）；PI = 资格认证（≥800 万资产 / 持牌，
// 认购私募才需要）。前端 KYCPI 独立声明页 + 后台独立 PI 审核（用户拍板"独立 PI 审核流"）。
export const PI_STATUS = {
  NOT_SUBMITTED: 'NOT_SUBMITTED', // 未申报（KYC 已通过但未签 PI 声明）
  PENDING_REVIEW: 'PENDING_REVIEW', // 待审核（已提交 PI 申请）
  APPROVED: 'APPROVED',           // 已认证（isPI=true）
  REJECTED: 'REJECTED',           // 已拒绝（资质未达标/材料不符）
  EXPIRED: 'EXPIRED',             // 已过期（到期未重认证，激活 2026-08-06 死状态）
};

// ========== PEP 状态（2026-08-26 新增） ==========
export const PEP_STATUS = {
  NONE: 'none',                 // 非PEP
  DOMESTIC: 'domestic',         // 国内PEP
  FOREIGN: 'foreign',           // 外国PEP
  INTERNATIONAL: 'international', // 国际组织PEP
  ASSOCIATE: 'associate',       // PEP关联方
};

// ========== 风险等级（2026-08-26 新增） ==========
export const RISK_LEVEL = {
  LOW: 'low',                   // 低风险
  MEDIUM: 'medium',             // 中风险
  HIGH: 'high',                 // 高风险
};

// ========== KYC Profile（身份信息） ==========
export const kycProfile = {
  // 基本信息
  fullName: '',
  fullNameEn: '',
  gender: '',
  birthDate: '',
  nationality: '',
  // 专业投资者资格
  piType: '',           // 'asset' | 'professional'
  piProof: null,       // PI 资格证明文件
  piCertified: false,  // 是否已签署专业投资者声明
  // 证件照片
  idDocType: 'HK_ID',  // 'PASSPORT' | 'HK_ID'
  idDocNumber: '',
  idDocExpiry: '',
  idDocFront: null,
  idDocBack: null,
  idDocHandheld: null,
  // eKYC 核验结果（2026-08-27 T3 · PRD §3.10 技术证据层）
  // 第三方服务商技术核验：人脸比对 + 活体检测 + 证件 OCR，结果随申请入队供后台决策
  ekycResult: null,     // null=未核验 | { status:'passed'|'failed', score, vendorRef, livenessPass, ocrPass, verifiedAt, failReason? }
  // 地址证明
  addressProofType: 'utility',  // 'utility' | 'bank' | 'gov'
  addressProof: null,
  addressLine: '',
  // 审核
  submittedAt: null,
  rejectReason: null,
};

// ========== 测试账号数据 ==========
export const testAccounts = {
  // 账号A：KYC 已通过，直接体验 APP 全功能
  approved: {
    id: 'u1',
    name: '张三',
    email: 'chen.my@example.com',
    avatar: null,
    isPI: true,
    piVerified: true,
    accountManager: {
      id: 'am1',
      name: '王慧敏',
      role: '专属客户经理',
      phone: '+852 9300 1122',
      email: 'huimin.wang@highblockhk.com',
      imType: 'WhatsApp',
      im: '+852 9300 1122',
    },
    account: {
      hkd: 12500000,
      usd: 850000,
      frozen: 2000000,
    },
    pi: {
      investorNo: 'INV-0001',
      verifiedAt: '2026-05-18',
      expiresAt: '2027-05-17',
      category: '专业投资者',
      basis: '持有至少 HK$8,000,000 的投资组合',
      status: 'verified',
    },
    security: {
      twoFactorEnabled: true,
      lastLogin: '2026-08-01 09:12',
      loginDevice: 'Mac · Chrome',
    },
    // 合规字段（2026-08-26 新增）
    pepStatus: PEP_STATUS.NONE,           // 非PEP
    riskLevel: RISK_LEVEL.LOW,            // 低风险
    lastRiskAssessment: '2026-08-15',     // 最后风险评估时间
    complianceNotes: '正常客户，无合规风险', // 合规备注
    kyc_status: KYC_STATUS.APPROVED,
    kyc_profile: {
      fullName: '张三',
      fullNameEn: 'ZHANG SAN',
      gender: 'M',
      birthDate: '1980-05-15',
      nationality: '中国香港',
      piType: 'asset',
      piProof: 'images/demo-pi-proof.jpg',
      piCertified: true,
      idDocType: 'HK_ID',
      idDocNumber: 'A123456(7)',
      idDocExpiry: '2030-12-31',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: 'images/demo-id-back.jpg',
      idDocHandheld: 'images/demo-id-handheld.jpg',
      ekycResult: {               // eKYC 核验结果（T3 · PRD §3.10 技术证据层）
        status: 'passed',
        score: 0.96,
        vendorRef: 'EKYC202605101430001',
        livenessPass: true,
        ocrPass: true,
        verifiedAt: '2026-05-10 14:30:05',
        failReason: null,
      },
      addressProofType: 'bank',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港中环皇后大道中 99 号',
      submittedAt: '2026-05-10 14:30:00',
      rejectReason: null,
      // PEP声明字段（2026-08-26 新增）
      pepDeclared: 'no',
      pepPositionType: '',
      pepOrganization: '',
      pepTenure: '',
      // CRS/FATCA字段（2026-08-26 新增；2026-10-16 C 组逐地 TIN + B 组财务字段补演示数据）
      taxResidencies: ['HK'],
      taxDetails: { HK: { tin: 'A123456(7)', noTinReason: '', noTinNote: '' } },
      employmentStatus: 'employed',
      incomeSources: ['salary', 'investment'],
      usPerson: false,
      tin: '',
      crsDeclared: true,
    },
  },
  // 账号B：KYC 未开始，需要走完 KYC 流程
  pending: {
    id: 'u2',
    name: '李四',
    email: 'li.si@example.com',
    avatar: null,
    isPI: false,
    piVerified: false,
    accountManager: {
      id: 'am1',
      name: '王慧敏',
      role: '专属客户经理',
      phone: '+852 9300 1122',
      email: 'huimin.wang@highblockhk.com',
      imType: 'WhatsApp',
      im: '+852 9300 1122',
    },
    account: {
      hkd: 5000000,
      usd: 0,
      frozen: 0,
    },
    pi: {
      investorNo: null,
      verifiedAt: null,
      expiresAt: null,
      category: null,
      basis: null,
      // 2026-08-14 PI 独立审核流：'none' 未申报（旧 'pending' 语义"未认证"与新"待审核"冲突——
      // 用户侧 Profile 入口据此区分：none=申报入口 / pending=待审核 / verified=已认证 / rejected=被拒可重提）
      status: 'none',
    },
    security: {
      twoFactorEnabled: false,
      lastLogin: null,
      loginDevice: null,
    },
    // 合规字段（2026-08-26 新增）
    pepStatus: PEP_STATUS.NONE,           // 非PEP
    riskLevel: RISK_LEVEL.LOW,            // 低风险
    lastRiskAssessment: null,             // 未评估
    complianceNotes: '',                  // 无备注
    kyc_status: KYC_STATUS.NOT_STARTED,
    kyc_profile: {
      fullName: '',
      fullNameEn: '',
      gender: '',
      birthDate: '',
      nationality: '',
      piType: '',
      piProof: null,
      piCertified: false,
      idDocType: 'HK_ID',
      idDocNumber: '',
      idDocExpiry: '',
      idDocFront: null,
      idDocBack: null,
      idDocHandheld: null,
      addressProofType: 'utility',
      addressProof: null,
      addressLine: '',
      submittedAt: null,
      rejectReason: null,
    },
  },
  // 账号C：PI 认证体验账号（KYC 已通过、PI 未认证——登录落 #kyc-pi 走完整认证流；
  // 保留外国 PEP 身份供后台合规工作台演示，APP 侧不消费 pepStatus）
  pep: {
    id: 'u3',
    name: '王五',
    email: 'wang.wu@example.com',
    avatar: null,
    isPI: false,
    piVerified: false,
    accountManager: {
      id: 'am1',
      name: '王慧敏',
      role: '专属客户经理',
      phone: '+852 9300 1122',
      email: 'huimin.wang@highblockhk.com',
      imType: 'WhatsApp',
      im: '+852 9300 1122',
    },
    account: {
      hkd: 15000000,
      usd: 2000000,
      frozen: 5000000,
    },
    // 2026-11-24：改为 PI 认证体验账号——字段置 null 保留对象形状（submitPiCertification /
    // approvePiSubmission 会写回 currentUser.pi，删对象会断提交/批准链路）
    pi: {
      investorNo: null,
      verifiedAt: null,
      expiresAt: null,
      category: null,
      basis: null,
      status: null,
    },
    security: {
      twoFactorEnabled: true,
      lastLogin: '2026-08-20 14:30',
      loginDevice: 'iPhone · Safari',
    },
    // 合规字段（2026-08-26 新增）
    pepStatus: PEP_STATUS.FOREIGN,        // 外国PEP
    riskLevel: RISK_LEVEL.HIGH,           // 高风险
    lastRiskAssessment: '2026-08-20',     // 最后风险评估时间
    complianceNotes: '外国政府前部长，需要增强尽调', // 合规备注
    kyc_status: KYC_STATUS.APPROVED,
    kyc_profile: {
      fullName: '王五',
      fullNameEn: 'WANG WU',
      gender: 'M',
      birthDate: '1975-08-20',
      nationality: '某国',
      piType: 'asset',
      piProof: 'images/demo-pi-proof.jpg',
      piCertified: true,
      idDocType: 'PASSPORT',
      idDocNumber: 'P12345678',
      idDocExpiry: '2030-12-31',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: null,
      idDocHandheld: 'images/demo-id-handheld.jpg',
      addressProofType: 'bank',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港中环金融街88号',
      // 2026-10-16：u3（PEP 演示账号）补 CRS + 财务演示数据，后台抽屉各卡均有内容
      taxResidencies: ['US'],
      taxDetails: { US: { tin: '123-45-6789', noTinReason: '', noTinNote: '' } },
      employmentStatus: 'self_employed',
      incomeSources: ['business', 'rent'],
      submittedAt: '2026-05-25 10:00:00',
      rejectReason: null,
    },
  },
};

// 当前用户（默认用账号A：已通过KYC）
export let currentUser = { ...testAccounts.approved };

// 当前 KYC 状态快捷访问
export const kycStatus = currentUser.kyc_status;
export const kycProfileData = currentUser.kyc_profile;

// 2026-10-28 曾把 USD / CNH 清零（避免总资产里出现「页面上看不到」的折合金额）。
// 2026-11-03 多币种闭环恢复：USD 种 150,000，其中 20,000 挂在一条待处理提现单上（wr5），
// 所以可用 130,000 正好等于美元基金起投额——「USD 出金审核」与「满额申购」两个分支都能演示。
// 资产页同步展示「现金构成」，钱不再隐身。CNH 暂无收款账户与基金，保持 0。
export const wallet = {
  hkd: { label: '港币', symbol: 'HK$', balance: 9000000 },
  usd: { label: '美元', symbol: '$', balance: 150000 },
  cny: { label: '人民币', symbol: '¥', balance: 0 },
};

// 数法转换订单（2026-12-10）：提前声明，getAvailableCash 在模块初始化期间就能安全读取。
export const conversionOrders = [];

// ========== 币种口径（2026-10-28 基金一期） ==========
// 基金以 CNH（离岸人民币）计价，钱包沿用历史键 cny（人民币）。键名不改，避免动
// 出入金/换汇/后台核销的既有取键逻辑（`currency.toLowerCase()`）；对外展示统一走下面的元数据。
// 冻结口径：不落 wallet.frozen（2026-12-15 已从钱包模型退役），
// 一律由待确认申购 / 在途提现 / 在途换汇 / 数币转换实时派生（getCashPosition），单一事实源。
export const CURRENCY_META = {
  HKD: { walletKey: 'hkd', symbol: 'HK$', label: '港币' },
  USD: { walletKey: 'usd', symbol: '$', label: '美元' },
  CNH: { walletKey: 'cny', symbol: '¥', label: '离岸人民币' },
  CNY: { walletKey: 'cny', symbol: '¥', label: '人民币' },
};

export function walletKeyOf(currency) {
  return CURRENCY_META[String(currency || '').toUpperCase()]?.walletKey || null;
}

export function walletAccountOf(currency) {
  const key = walletKeyOf(currency);
  return key ? wallet[key] : null;
}

// ========== 钱包归属护栏（2026-10-28 P1 复盘） ==========
// wallet 只代表「当前登录的演示账户」，本身没有 userId 维度。但后台资金审核列表里混着其他客户
// （吴世昌/刘倩/陈志远…）的单据——直接写 wallet，会把别人的钱加进演示账户（实测：确认陈志远的
// 500 万充值，张三余额凭空 +500 万）。这里按 userId 分流：演示账户走 wallet 并同步流水/资产曲线；
// 其他客户只更新 testAccounts 里各自的 account，不碰全局钱包。真正的多用户分账留到接后端时做。
export function applyWalletDelta(userId, currency, delta) {
  const key = walletKeyOf(currency) || String(currency || '').toLowerCase();
  const owner = userId || currentUser.id;
  if (owner === currentUser.id) {
    const w = wallet[key];
    if (!w) return { ok: false, key, self: true };
    w.balance = Math.max(0, w.balance + delta);
    if (currentUser.account[key] !== undefined) currentUser.account[key] = w.balance;
    return { ok: true, key, self: true };
  }
  // 其他客户：只有 testAccounts 里建档的账户才有余额可记。未建档的客户（u31/u32… 来自 KYC/线索）
  // 在本原型里没有钱包，不能因此让后台核销“点不动”——单据照常流转，只是不记余额（接后端后补）。
  const acct = Object.values(testAccounts).find(a => a.id === owner);
  if (!acct) return { ok: true, key, self: false, tracked: false };
  if (!acct.account) acct.account = { hkd: 0, usd: 0, frozen: 0 };
  acct.account[key] = Math.max(0, (acct.account[key] || 0) + delta);
  return { ok: true, key, self: false, tracked: true };
}

// 单据归属账户视图：self = 当前演示账户（读全局钱包）；tracked=false 表示该客户在 mock 里没有钱包
export function walletOwnerView(userId) {
  const owner = userId || currentUser.id;
  if (owner === currentUser.id) return { self: true, tracked: true, account: null };
  const acct = Object.values(testAccounts).find(a => a.id === owner);
  return { self: false, tracked: !!acct, account: acct?.account || null };
}

// 折合港币（mock 近似汇率；仅用于资产总览的跨币种加总）
export const FX_TO_HKD = { HKD: 1, USD: 7.8, CNH: 1.08, CNY: 1.08 };

export function convertToHKD(amount, currency) {
  return amount * (FX_TO_HKD[String(currency || '').toUpperCase()] || 1);
}

// ========== 开户国家 / 地区（2026-11-04 · SFC 合资格司法管辖区） ==========
// 依据：SFC《透過遙距程序與海外個人客戶建立業務關係的合資格司法管轄區名單》
// https://www.sfc.hk/TC/Rules-and-standards/Account-opening/List-of-eligible-jurisdictions-for-remote-onboarding-of-overseas-individual-clients
// 最后更新 2025-05-30。该名单约束的是「客户在这些司法管辖区开立的银行户口」，
// 香港本地账户不在名单上（本地开户无需遥距名单）——因此下拉 = 香港 + 31 个司法管辖区，共 32 项。
// 存 ISO code 而非中文名：切语言时展示走 jurisdictionLabel()，数据层不因语言漂移。
// 名单剔除某司法管辖区不具追溯效力（官网原文），故只影响新增卡，不回溯校验历史卡。
export const JURISDICTIONS = [
  { code: 'HK', zh: '香港', zhHK: '香港', en: 'Hong Kong', local: true },
  { code: 'AR', zh: '阿根廷', zhHK: '阿根廷', en: 'Argentina' },
  { code: 'AU', zh: '澳大利亚', zhHK: '澳洲', en: 'Australia' },
  { code: 'AT', zh: '奥地利', zhHK: '奧地利', en: 'Austria' },
  { code: 'BE', zh: '比利时', zhHK: '比利時', en: 'Belgium' },
  { code: 'BR', zh: '巴西', zhHK: '巴西', en: 'Brazil' },
  { code: 'CA', zh: '加拿大', zhHK: '加拿大', en: 'Canada' },
  { code: 'FR', zh: '法国', zhHK: '法國', en: 'France' },
  { code: 'DE', zh: '德国', zhHK: '德國', en: 'Germany' },
  { code: 'GR', zh: '希腊', zhHK: '希臘', en: 'Greece' },
  { code: 'IN', zh: '印度', zhHK: '印度', en: 'India' },
  { code: 'ID', zh: '印尼', zhHK: '印尼', en: 'Indonesia' },
  { code: 'IE', zh: '爱尔兰', zhHK: '愛爾蘭', en: 'Ireland' },
  { code: 'IL', zh: '以色列', zhHK: '以色列', en: 'Israel' },
  { code: 'IT', zh: '意大利', zhHK: '意大利', en: 'Italy' },
  { code: 'JP', zh: '日本', zhHK: '日本', en: 'Japan' },
  { code: 'KR', zh: '韩国', zhHK: '韓國', en: 'South Korea' },
  { code: 'LU', zh: '卢森堡', zhHK: '盧森堡', en: 'Luxembourg' },
  { code: 'MY', zh: '马来西亚', zhHK: '馬來西亞', en: 'Malaysia' },
  { code: 'NL', zh: '荷兰', zhHK: '荷蘭', en: 'Netherlands' },
  { code: 'NZ', zh: '新西兰', zhHK: '新西蘭', en: 'New Zealand' },
  { code: 'NO', zh: '挪威', zhHK: '挪威', en: 'Norway' },
  { code: 'PT', zh: '葡萄牙', zhHK: '葡萄牙', en: 'Portugal' },
  { code: 'SA', zh: '沙特阿拉伯', zhHK: '沙特阿拉伯', en: 'Saudi Arabia' },
  { code: 'SG', zh: '新加坡', zhHK: '新加坡', en: 'Singapore' },
  { code: 'ZA', zh: '南非', zhHK: '南非', en: 'South Africa' },
  { code: 'ES', zh: '西班牙', zhHK: '西班牙', en: 'Spain' },
  { code: 'SE', zh: '瑞典', zhHK: '瑞典', en: 'Sweden' },
  { code: 'CH', zh: '瑞士', zhHK: '瑞士', en: 'Switzerland' },
  { code: 'TR', zh: '土耳其', zhHK: '土耳其', en: 'Turkey' },
  { code: 'GB', zh: '英国', zhHK: '英國', en: 'United Kingdom' },
  { code: 'US', zh: '美国', zhHK: '美國', en: 'United States' },
];

export const JURISDICTION_CODES = new Set(JURISDICTIONS.map(j => j.code));

// 开户银行列表（2026-11-04）：原型硬编码香港主要零售银行。
// 上线由后端银行主数据下发（后台维护），不让用户手填——同一家银行会出现「汇丰 / HSBC / 香港上海汇丰银行」
// 多种写法，直接影响后台对账与费率匹配。admin 侧维护页属通道接入后二期。
export const BANK_OPTIONS = [
  '汇丰银行',
  '中国银行（香港）',
  '星展银行',
  '渣打银行',
  '恒生银行',
];

export function jurisdictionLabel(code, lang = 'zh-CN') {
  const j = JURISDICTIONS.find(x => x.code === code);
  if (!j) return code || '—';
  if (lang === 'en') return j.en;
  if (lang === 'zh-HK') return j.zhHK;
  return j.zh;
}

// ========== 银行户口状态机（2026-11-04，2026-11-09 定版三态） ==========
// ★ 2026-11-05 曾取消「已停用」：当时指的是**用户侧自我停用开关**（与移除在用户视角无区分度，
//   都同样不再占用白名单、都不能出入金），故只保留「移除」。
// ★ 2026-11-09 恢复「已停用」，含义不同：**平台侧风控停用**（合规/运营切断涉案、冒用、
//   资料造假的卡），卡保留在客户列表并显示原因，用户不能自行恢复，只能移除后重新添加并重新首充。
//   对应集团《统一法币出入金整体方案》§5.5 四态口径（此前本项目缺停用态的裁量已撤回）。
// 卡片状态单一事实源（whitelistStatus）：待首充（unverified）/ 已验证（verified）/ 已停用（suspended）。
// 加白由首充核销自动完成（参考代码 + 到账付款人姓名与客户实名一致 + 户口资料），后台没有「审核通过」动作；
// 唯一人工动作 = 风控停用（必填原因）与误停用恢复（按 suspendedFrom 还原）。
// 旧字段 reviewStatus（已通过/已拒绝）于迁移 63 清理，不再产生。
export const BANK_CARD_STATUS = {
  UNVERIFIED: 'unverified',
  VERIFIED: 'verified',
  SUSPENDED: 'suspended',
};
// 首充加白门槛：≥ 10,000 HKD 或等值（会议纪要 + 集团《法币银行账户白名单数量限制后端逻辑处理》）
export const CARD_VERIFY_THRESHOLD_HKD = 10000;

const DEMO_CARD_PROOF = 'images/demo-bank-card.jpg';
const DEMO_BANK_PROOF = 'images/demo-bank-proof.jpg';

export const bankCards = [
  {
    id: 'bc1',
    userId: 'u1',
    bank: '汇丰银行',
    branch: '香港',
    holder: 'ZHANG SAN',
    maskedNo: '**** 4567',
    cardNo: '6222 0234 5678 4567',  // 完整户口号码（mock 演示值，接后端由真实账户体系提供；用户侧展示用 maskedNo，审核抽屉授权查看 cardNo）
    type: '香港账户',
    accountType: 'personal',       // 个人单名账户（联名账户不接受，会议纪要）
    region: 'HK',                  // 开户国家/地区（ISO code，SFC 合资格名单）
    proofImage: DEMO_CARD_PROOF,   // 开户证明（演示占位图）
    currency: 'HKD',
    whitelistStatus: 'verified',   // 已通过白名单验证（演示预置）
    verifiedAt: '2026-07-28 10:22:00',
    verifiedAmount: 10000,
  },
  {
    id: 'bc2',
    userId: 'u1',
    bank: '中国银行（香港）',
    branch: '香港',
    holder: 'ZHANG SAN',
    maskedNo: '**** 8901',
    cardNo: '6217 8501 2345 8901',
    type: '海外账户',
    accountType: 'personal',
    region: 'HK',
    proofImage: DEMO_CARD_PROOF,
    currency: 'USD',
    whitelistStatus: 'verified',
    verifiedAt: '2026-07-28 10:30:00',
    verifiedAmount: 2000,          // 2000 USD 等值 ≥1万 HKD
  },
  {
    id: 'bc3',
    userId: 'u1',
    bank: '星展银行',
    branch: '香港',
    holder: 'ZHANG SAN',
    maskedNo: '**** 3312',
    cardNo: '6278 9920 1456 3312',
    type: '香港账户',
    accountType: 'personal',
    region: 'HK',
    proofImage: DEMO_BANK_PROOF,
    currency: 'HKD',
    whitelistStatus: 'unverified', // 待首充（演示「去充值验证」分支）
    verifiedAt: null,
    verifiedAmount: null,
  },
  {
    // 吴世昌（u6）的卡——2026-11-02 曾作为白名单验证单 vr1 的 cardId 种子。
    // 验证单已并入充值链路（2026-11-04），此卡保留为「待验证」种子：等首充加白。
    id: 'bc9',
    userId: 'u6',
    bank: '星展银行',
    branch: '香港',
    holder: 'NG SAI CHEONG',
    maskedNo: '**** 7711',
    cardNo: '6222 1420 8830 7711',
    type: '香港账户',
    accountType: 'personal',
    region: 'HK',
    proofImage: DEMO_CARD_PROOF,
    currency: 'HKD',
    whitelistStatus: 'unverified',
    verifiedAt: null,
    verifiedAmount: null,
  },
  {
    // 当前登录账户（u1）的 USD 待首充卡——与 bc3（HKD 待首充）互补，演示「去充值验证」分支
    //（2026-11-09 链路重排：卡审核取消，此卡由 pending 直通 approved）
    id: 'bc11',
    userId: 'u1',
    bank: '恒生银行',
    branch: '香港',
    holder: 'ZHANG SAN',
    maskedNo: '**** 2208',
    cardNo: '6222 6611 4520 2208',
    type: '香港账户',
    accountType: 'personal',
    region: 'HK',
    proofImage: DEMO_CARD_PROOF,
    currency: 'USD',
    whitelistStatus: 'unverified',
    verifiedAt: null,
    verifiedAmount: null,
  },
  {
    // 跨境已验证卡（新加坡开户）——演示「本地/跨境两档出金费率」：
    // 香港户口走本地（0%）、此户口走跨境（0.5%），用这两个户口演示本地／跨境两档出金费率。
    id: 'bc14',
    userId: 'u1',
    bank: '星展银行（新加坡）',
    branch: '新加坡',
    holder: 'ZHANG SAN',
    maskedNo: '**** 9012',
    cardNo: '6222 7701 8890 9012',
    type: '海外账户',
    accountType: 'personal',
    region: 'SG',
    proofImage: DEMO_CARD_PROOF,
    currency: 'HKD',
    whitelistStatus: 'verified',
    verifiedAt: '2026-08-01 15:40:00',
    verifiedAmount: 15000,
  },
  {
    // 风控停用的卡——演示「已停用」态与恢复动作（2026-11-09 由旧「审核被拒」种子改造）
    id: 'bc13',
    userId: 'u6',
    bank: '中国银行（香港）',
    branch: '香港',
    holder: 'NG SAI CHEONG',
    maskedNo: '**** 4488',
    cardNo: '6217 8890 1120 4488',
    type: '香港账户',
    accountType: 'personal',
    region: 'SG',
    proofImage: DEMO_CARD_PROOF,
    currency: 'USD',
    whitelistStatus: 'suspended',
    suspendedFrom: 'unverified',   // 停用前为待首充（恢复后回到待首充）
    suspendedAt: '2026-08-21 11:20:00',
    suspendedBy: '李合规',
    reviewReason: '开户证明与户口持有人不一致',
    verifiedAt: null,
    verifiedAmount: null,
  },
];

// 该户口是否有在途出金（有则不可移除）
// 该户口在途提现笔数（2026-11-04：提示里带笔数——只说「有在途提现」时，用户会以为所有卡都被拦，
// 分不清是卡的问题还是系统的问题）
export function countPendingWithdrawOnCard(card) {
  if (!card) return 0;
  return withdrawRequests.filter(r => r.status === 'pending'
    && (r.cardId === card.id || (r.cardNo && card.cardNo && r.cardNo === card.cardNo))).length;
}

export function hasPendingWithdrawOnCard(card) {
  return countPendingWithdrawOnCard(card) > 0;
}

export const exchangeRates = {
  'hkd-usd': { from: 'HKD', to: 'USD', rate: 0.128, updatedAt: '2026-07-30 09:00' },
  'usd-hkd': { from: 'USD', to: 'HKD', rate: 7.81, updatedAt: '2026-07-30 09:00' },
  'cny-hkd': { from: 'CNY', to: 'HKD', rate: 1.07, updatedAt: '2026-07-30 09:00' },
  // 2026-10-28：基金以 CNH 计价，补一条离岸人民币汇率（与 cny 同值，mock 近似）
  'cnh-hkd': { from: 'CNH', to: 'HKD', rate: 1.07, updatedAt: '2026-10-28 09:00' },
};

// 默认汇率副本（配置页"恢复默认"用——exchangeRates 被原地修改，须保留初始值）
const DEFAULT_EXCHANGE_RATES = {
  'hkd-usd': { from: 'HKD', to: 'USD', rate: 0.128, updatedAt: '2026-07-30 09:00' },
  'usd-hkd': { from: 'USD', to: 'HKD', rate: 7.81, updatedAt: '2026-07-30 09:00' },
  'cny-hkd': { from: 'CNY', to: 'HKD', rate: 1.07, updatedAt: '2026-07-30 09:00' },
  'cnh-hkd': { from: 'CNH', to: 'HKD', rate: 1.07, updatedAt: '2026-10-28 09:00' },
};

export function resetExchangeRates(operator) {
  Object.keys(exchangeRates).forEach(k => {
    if (DEFAULT_EXCHANGE_RATES[k]) exchangeRates[k] = { ...DEFAULT_EXCHANGE_RATES[k] };
  });
  logAudit({ operator, category: 'config', action: 'update', target: '汇率配置', targetId: '', note: '恢复默认汇率' });
  Storage.save();
  return true;
}

// ---- 种子日期相对化（2026-11-23）：路演/项目日期跟随真实时间 ----
// 种子不再写死 ISO 日期，以「今天 + 偏移」生成；快照恢复后跨天重锚（reanchorSeedDates，load 末尾调用）。
// 演示语义：状态分布恒定——e1 今天当前小时（进行中）、e2/e4/e5/e7 未来（即将开始）、
// e3 前天（已超时 + 已驳回，承载签到/归档/驳回重审分支）、e6 六周前（已结束）；
// 同一天内运营手动改的日期保留，
// 跨天重锚会覆盖种子条目的手动日期调整（演示新鲜感优先；新建/非种子条目不受影响）。
export function seedShiftDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// 当前小时区间（「进行中」样例依赖；h=23 时 24:00 由 Date 构造进位次日 0 点，isEventLive 可解析）
// startBack 往前多算几小时——线下场次通常比线上长，两场进行中的样例时间窗一致会像重复数据。
export function currentHourRange(startBack = 0, endAhead = 1) {
  const h = new Date().getHours();
  const start = Math.max(0, h - startBack);
  return `${String(start).padStart(2, '0')}:00-${String(h + endAhead).padStart(2, '0')}:00`;
}
// 每场「进行中」样例各自的时间窗：线上 1 小时，线下 2 小时（往前 1 小时开始）
const liveWindowOf = (id) => (id === 'e2' ? currentHourRange(1, 1) : currentHourRange());
// 「状态 × 参与方式」六种组合各有样例（2026-12-01 验收反馈）：
//   进行中 线上 e1 / 线下 e2（都是今天当前小时，load 时重算）
//   即将开始 线上 e5 / 线下 e7       已结束 线上 e6 / 线下 e3
const EVENT_SEED_SHIFTS = { e1: 0, e2: 0, e3: -2, e4: 14, e5: 21, e6: -40, e7: 30 };
// 项目意向截止等申购期字段已随项目模型重建下线（2026-12-01），此表停用。

// ========== 项目档案（2026-12-01 · 以《项目申购咨询版（72 项目对齐）》为准） ==========
// 定位（第一性原理）：平台不募集、不承销，项目不是「待售标的」，而是「研究结论的载体 + 咨询的由头」。
// 所以模型里没有 valuation / status / intentDeadline / allocationRule / 名额 / 排位——
// 这 72 条对这些字段一条都不提供，10-22 之后也没有用途；有的是：谁、做什么、钱从哪来、风险、来源。
// 内容层语言：繁體原文 + 英文（简介 53/72 有译文），渲染用 contentText()，缺英文回落繁體。
export const projects = PROJECT_SEED.map((s) => ({
  id: s.id,
  title: s.title,
  titleEn: s.titleEn,
  sector: s.sector,
  note: s.note,
  featured: s.featured,
  rank: s.rank,
  coverImage: s.coverImage || s.sectorImage,
  coverIsSector: !s.coverImage,   // 无真封面时用赛道示意（列表/详情标注「賽道示意」）
  dossier: PROJECT_DOSSIERS[s.id],
}));

/* 品牌字标（2026-12-02）：37 个项目有公司 mark/wordmark，单独一张 id→路径 表。
   不进 projects 模型——logo 是品牌资产不是研究内容，塞进 CONTENT_FIELDS 会让全部
   发布指纹重算；没有 logo 的项目就是没有，卡片不留占位。 */
export const projectLogos = PROJECT_LOGOS;

/* 内容层取词（2026-12-01）：项目正文是 { zh, en } 双语对，不是 i18n 词条。
   为什么不用 t()：这是研究团队写的内容，随项目变；塞进词典等于每来一个项目就改两本字典。
   英文覆盖率：简介 53/72，其余段落只有繁體——缺英文时回落繁體原文，由页面标注「以繁體為準」。 */
export function contentText(value, lang) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (lang === 'en') return value.en || value.zh || '';
  return value.zh || value.en || '';
}

/* 项目名：中文企业名在英文界面保持中文（专有名词不译），有官方英文名的用英文名。 */
export function projectTitle(project, lang) {
  if (!project) return '';
  return lang === 'en' ? (project.titleEn || project.title) : project.title;
}

// ========== 关注（2026-12-02 · 项目档案的轻量收藏） ==========
// 关注只回答「我想再看」，不产生任何资格、动作或通知——与「咨询」彻底解耦：
// 咨询会进客户经理的队列，关注不进任何人的队列。所以它按用户存、随主快照走。
// 种子给当前用户 3 条，覆盖「列表星标已点亮」与「我的·关注项目」非空态；
// 其余用户为空，用来验证空态文案。
export const projectFavorites = [
  { userId: 'u1', projectId: 'p1', at: '2026-12-01 10:20' },
  { userId: 'u1', projectId: 'p4', at: '2026-12-01 10:24' },
  { userId: 'u1', projectId: 'p10', at: '2026-12-01 11:02' },
];

export function isProjectFavorite(projectId, userId = currentUser.id) {
  return projectFavorites.some((f) => f.userId === userId && f.projectId === projectId);
}

/** 返回切换后的状态（true = 已关注），供页面直接决定提示文案。 */
export function toggleProjectFavorite(projectId, userId = currentUser.id) {
  const i = projectFavorites.findIndex((f) => f.userId === userId && f.projectId === projectId);
  if (i >= 0) {
    projectFavorites.splice(i, 1);
    Storage.save();
    return false;
  }
  // 只允许关注已发布的项目：下架/待审的档案点进来只会是空页
  if (!getLiveProjectById(projectId)) return false;
  projectFavorites.push({ userId, projectId, at: formatNow() });
  Storage.save();
  return true;
}

/** 我的关注：按关注时间倒序（最近看的排前面），下架项目自动消失。 */
export function getFavoriteProjects(userId = currentUser.id) {
  return projectFavorites
    .filter((f) => f.userId === userId)
    .slice()
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .map((f) => getLiveProjectById(f.projectId))
    .filter(Boolean);
}

// ========== 详情页的四个动作（2026-12-02 · 对齐附件） ==========
// 附件把「看档案」之外的动作分成四件，各自独立记一条：关注（纯回看）、对比（研究工具，≤3 条）、
// 关注意向（后续路演 / 深入了解 / 与团队沟通）、资料申请与提问（进客户经理队列）。
// 为什么不合进 consultations：咨询是有状态机的业务单据（等跟进/已完成），
// 而这四条是「我在这份档案上做过什么」，混在一起会让「我的咨询」列表里出现一堆没有后续动作的记录。
// 种子（2026-12-02）：金刚区「项目对比」格与 #compare 页要有内容才看得懂；
// 空态本身由「取消对比至 0」自然覆盖。
export const compareList = [
  { userId: 'u1', projectId: 'p1', at: '2026-12-01 11:00' },
  { userId: 'u1', projectId: 'p4', at: '2026-12-01 11:02' },
];
export const materialRequests = [
  { userId: 'u1', projectId: 'p1', type: 'finance', note: '', at: `${seedShiftDate(-6)} 09:40:00`, status: 'provided', handledBy: '王运营', handledAt: `${seedShiftDate(-5)} 10:15:00`, handleNote: '已按尽调口径提供摘要' },
  { userId: 'u1', projectId: 'p2', type: 'minutes', note: '', at: `${seedShiftDate(-9)} 15:20:00`, status: 'provided', handledBy: '王运营', handledAt: `${seedShiftDate(-8)} 09:05:00`, handleNote: '已由客户经理发送摘要' },
  { userId: 'u1', projectId: 'p3', type: 'bp', note: '', at: '2026-07-28 10:05', status: 'pending', handledBy: '', handledAt: '', handleNote: '' },
  { userId: 'u1', projectId: 'p10', type: 'finance', note: '', at: '2026-08-16 10:30', status: 'pending', handledBy: '', handledAt: '', handleNote: '' },
  { userId: 'u2', projectId: 'p2', type: 'minutes', note: '希望了解路演问答记录', at: `${seedShiftDate(-4)} 14:10:00`, status: 'provided', handledBy: '王运营', handledAt: `${seedShiftDate(-3)} 09:20:00`, handleNote: '已由客户经理发送摘要' },
  { userId: 'u9', projectId: 'p9', type: 'finance', note: '关注收入与合规成本', at: `${seedShiftDate(-8)} 16:40:00`, status: 'rejected', handledBy: '王运营', handledAt: `${seedShiftDate(-7)} 11:00:00`, handleNote: '该阶段不提供财务底稿，已电话说明' },
];
export const projectQuestions = [
  { id: 'q1', userId: 'u1', projectId: 'p10', text: '想了解目前的收入结构与主要客户分布。', at: '2026-08-16 11:02', status: 'open', reply: '' },
];

const myUid = () => currentUser.id;

export function isCompared(projectId, userId = myUid()) {
  return compareList.some((r) => r.userId === userId && r.projectId === projectId);
}

/** 附件上限 3 条：超过就不再接受，返回 { state, full } 让调用方给提示。 */
export function toggleCompare(projectId, userId = myUid()) {
  const i = compareList.findIndex((r) => r.userId === userId && r.projectId === projectId);
  if (i >= 0) {
    compareList.splice(i, 1);
    Storage.save();
    return { state: false, full: false };
  }
  const mine = compareList.filter((r) => r.userId === userId);
  if (mine.length >= 3) return { state: false, full: true };
  compareList.push({ userId, projectId, at: formatNow() });
  Storage.save();
  return { state: true, full: false };
}

/** 对比列表：保持选择顺序（读者按自己关注的先后读），下架项目自动消失。 */
export function getCompareProjects(userId = myUid()) {
  return compareList
    .filter((r) => r.userId === userId)
    .map((r) => getLiveProjectById(r.projectId))
    .filter(Boolean);
}

// 浏览记录（2026-12-02）：详情页的**被动痕迹**，与上面四个主动动作分开记。
// 「浏览过」不等于「有关注/意向」：收藏、对比、咨询都不从这里读——回看工具不该被当成线索。
// 种子给当前用户 3 条（最近在前），让「浏览记录」格与页面有内容；
// 真实新用户从 0 开始，空态由数据层自然产生，不需要另外造。
// 三条里只有 p10 在关注种子里：浏览记录不该看起来等于「看过的都关注了」。
export const projectViews = [
  { userId: 'u1', projectId: 'p10', at: '2026-12-01 15:42' },
  { userId: 'u1', projectId: 'p11', at: '2026-12-01 15:10' },
  { userId: 'u1', projectId: 'p2', at: '2026-11-29 10:05' },
];

const VIEW_LIMIT = 50;

/** 打开项目详情即记一条。同项目只保留最近一次：回看要回答「最近看过哪些」，不是访问日志。 */
export function recordProjectView(projectId, userId = myUid()) {
  if (!getLiveProjectById(projectId)) return;
  const i = projectViews.findIndex((r) => r.userId === userId && r.projectId === projectId);
  if (i >= 0) projectViews.splice(i, 1);
  projectViews.unshift({ userId, projectId, at: formatNow() });
  // 每人只留最近 VIEW_LIMIT 条，超出的从尾部删（数组头部就是最新的）
  const mine = projectViews.filter((r) => r.userId === userId);
  if (mine.length > VIEW_LIMIT) {
    for (const r of mine.slice(VIEW_LIMIT)) {
      const k = projectViews.indexOf(r);
      if (k >= 0) projectViews.splice(k, 1);
    }
  }
  Storage.save();
}

/** 我的浏览记录：按最近一次倒序，下架项目自动消失。 */
export function getViewedProjects(userId = myUid()) {
  return projectViews
    .filter((r) => r.userId === userId)
    .map((r) => {
      const project = getLiveProjectById(r.projectId);
      return project ? { project, at: r.at } : null;
    })
    .filter(Boolean);
}

// ── 项目线上认购：读取与状态流转（2026-12-05）─────────────────────────────
const PROJECT_ORDER_ACTIVE = ['signed', 'frozen', 'pending_confirm'];

// ── 适当性复核（2026-12-05）────────────────────────────────────────────────
// 2026-12-06：错配改为「提示 → 引导」——重新测评 / 了解风险 / 客户确认后申请复核。
// 客户确认（acknowledged）是复核单的必要证据，不再只凭一段申请理由放行；
// 通过后 30 天内可下单，超期重审。测评本身的有效期见 riskAssessmentValidUntil。
export const SUITABILITY_ACK_VERSION = 'v1.0';
const SUITABILITY_REVIEW_VALID_DAYS = 30;

const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function getMySuitabilityReview(projectId, userId = myUid()) {
  return suitabilityReviews
    .filter((r) => r.userId === userId && r.projectId === projectId)
    .slice()
    .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))[0] || null;
}

/** 复核通过后的有效期（签核日 + 30 天）；未通过返回 null。 */
export function suitabilityReviewValidUntil(review) {
  if (!review || review.status !== 'approved') return null;
  const base = new Date(String(review.reviewedAt || review.submittedAt || '').replace(' ', 'T'));
  if (Number.isNaN(base.getTime())) return null;
  base.setDate(base.getDate() + SUITABILITY_REVIEW_VALID_DAYS);
  return ymdOf(base);
}

export function suitabilityReviewValid(review, now = Date.now()) {
  const until = suitabilityReviewValidUntil(review);
  if (!until) return false;
  return now <= new Date(`${until}T23:59:59`).getTime();
}

export function submitSuitabilityReview({ projectId, amount, reason, acknowledged = false, userId = myUid() }) {
  const offering = getProjectOffering(projectId);
  if (!offering) return { ok: false, error: '该项目当前未开放认购' };
  // 错配销售的关键证据是客户确认，不是平台内部审核：未确认不给提交。
  if (!acknowledged) return { ok: false, error: '请先确认风险提示' };
  const existing = getMySuitabilityReview(projectId, userId);
  if (existing && existing.status === 'pending') return { ok: false, error: '适当性复核已在审核中' };
  if (existing && suitabilityReviewValid(existing)) return { ok: false, error: '适当性复核已通过，可直接认购' };
  const assessment = getRiskAssessment(userId);
  const owner = getInvestorUsers().find((u) => u.userId === userId);
  const rec = {
    id: genOrderNo('SR', formatNow()),
    userId,
    userName: owner?.name || (userId === currentUser.id ? currentUser.name : userId),
    projectId,
    amount: Number(amount) || offering.minAmount,
    clientRisk: assessment ? assessment.label : '未测评',
    clientRiskLevel: assessment ? assessment.level : null,
    productRisk: offering.riskLevel,
    productRiskLevel: riskRankOf(offering.riskLevel),
    reason: String(reason || '').trim() || '客户申请人工评估适当性匹配',
    acknowledgedAt: formatNow(),
    ackVersion: SUITABILITY_ACK_VERSION,
    status: 'pending',
    submittedAt: formatNow(),
    reviewedAt: null,
    reviewer: '',
    reviewNote: '',
  };
  suitabilityReviews.unshift(rec);
  Storage.save();
  return { ok: true, review: rec };
}

export function resolveSuitabilityReview(id, pass, reviewer = 'RO', note = '', operator = '') {
  const r = suitabilityReviews.find((x) => x.id === id);
  if (!r || r.status !== 'pending') return { ok: false, error: '复核单状态不允许' };
  if (!pass && !String(note || '').trim()) return { ok: false, error: '驳回必须填写原因' };
  r.status = pass ? 'approved' : 'rejected';
  r.reviewedAt = formatNow();
  r.reviewer = reviewer;
  r.reviewNote = note;
  const project = projects.find((p) => p.id === r.projectId) || null;
  logAudit({
    operator: operator || reviewer || '运营后台',
    category: 'subscription',
    action: pass ? 'approve' : 'reject',
    target: project?.title || r.projectId,
    targetId: r.id,
    note: `适当性复核 ${pass ? '通过' : '驳回'}${note ? ` · ${note}` : ''}`,
  });
  Storage.save();
  return { ok: true, review: r };
}

export function getProjectOffering(projectId) {
  return projectOfferings.find((o) => o.projectId === projectId) || null;
}

// 发售条款维护（2026-12-06）：项目档案是研究内容，发售是独立事件；
// 后台改条款不触发档案发布指纹（与 12-05 的口径一致）。校验失败不落半条数据。
export const PROJECT_OFFERING_STATUS = { OPEN: 'open', WAIT: 'wait' };

export function upsertProjectOffering(projectId, patch = {}, { operator = '运营后台' } = {}) {
  const project = projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: '项目不存在' };
  const status = String(patch.status || 'open');
  if (!['open', 'wait'].includes(status)) return { ok: false, error: '发售状态只能是可认购或额度已满' };
  const currency = String(patch.currency || 'USD').toUpperCase();
  if (!['USD', 'HKD', 'CNY'].includes(currency)) return { ok: false, error: '币种不合法' };
  const minAmount = Number(patch.minAmount);
  const increment = Number(patch.increment);
  const nav = Number(patch.nav);
  const targetAmount = Number(patch.targetAmount) || 0;
  if (targetAmount < 0) return { ok: false, error: '总额度不能为负数' };
  if (!(minAmount > 0)) return { ok: false, error: '起投金额必须大于 0' };
  if (!(increment > 0)) return { ok: false, error: '递增金额必须大于 0' };
  if (!(nav > 0)) return { ok: false, error: '认购净值必须大于 0' };
  if (patch.openUntil && !/^\d{4}-\d{2}-\d{2}$/.test(String(patch.openUntil))) {
    return { ok: false, error: '截止日格式必须为 YYYY-MM-DD' };
  }
  const existing = projectOfferings.find((o) => o.projectId === projectId);
  const rec = {
    ...(existing || {}),
    projectId,
    status,
    currency,
    minAmount,
    increment,
    nav,
    targetAmount,
    shareClass: String(patch.shareClass || '').trim(),
    type: String(patch.type || '').trim(),
    structure: String(patch.structure || '').trim(),
    entryFee: String(patch.entryFee || '').trim(),
    exitFee: String(patch.exitFee || '').trim(),
    riskLevel: String(patch.riskLevel || '').trim(),
    openUntil: patch.openUntil || null,
  };
  if (existing) Object.assign(existing, rec);
  else projectOfferings.push(rec);
  logAudit({
    operator, category: 'project', action: existing ? 'update' : 'create',
    target: project.title, targetId: projectId,
    note: `发售条款 · ${status === 'open' ? '可认购' : '额度已满'} · ${currency} ${minAmount.toLocaleString()} 起`,
  });
  Storage.save();
  return { ok: true, offering: rec };
}

// 撤销发售：项目回到纯咨询（61/72 条档案的正常状态），不删除项目档案。
export function removeProjectOffering(projectId, { operator = '运营后台' } = {}) {
  const idx = projectOfferings.findIndex((o) => o.projectId === projectId);
  if (idx < 0) return { ok: false, error: '该项目没有发售条款' };
  const project = projects.find((p) => p.id === projectId);
  projectOfferings.splice(idx, 1);
  logAudit({
    operator, category: 'project', action: 'delete', target: project?.title || projectId, targetId: projectId,
    note: '撤销发售条款（项目回到纯咨询）',
  });
  Storage.save();
  return { ok: true };
}

/** 项目当前状态：open / wait / ended。
    offering 是独立的「开放认购」事件表，卡片与详情只读这一个派生结果；
    档案自己的 roadshowStatus（路演时态）不再占状态位——两者并置会读成
    「已结束却还能买」（2026-12-05）。 */
export function projectStatusOf(projectId) {
  const offering = getProjectOffering(projectId);
  if (offering?.status === 'open') return 'open';
  if (offering?.status === 'wait') return 'wait';
  return 'ended';
}

export function getProjectOrders(userId = myUid()) {
  return projectOrders.filter((o) => o.userId === userId);
}

/** 该项目最近一笔仍有效的订单（已确认 / 已退款 / 已撤销都不算「进行中」）。 */

/** 项目认购进度（2026-12-10）：只算已冻结/已确认/已签约的在途订单，撤销不计。
    分母是 offering.targetAmount；没有目标额就不显示进度环。 */
export function getProjectOfferingProgress(projectId) {
  const offering = getProjectOffering(projectId);
  const target = Number(offering?.targetAmount) || 0;
  if (!(target > 0)) return null;
  const raised = projectOrders
    .filter((o) => o.projectId === projectId && PROJECT_ORDER_ACTIVE.includes(o.status))
    .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  return {
    raised,
    target,
    pct: Math.max(0, Math.min(100, Math.round((raised / target) * 100))),
    currency: offering.currency || 'USD',
  };
}

export function getActiveProjectOrder(projectId, userId = myUid()) {
  return projectOrders.find((o) => o.userId === userId && o.projectId === projectId
    && PROJECT_ORDER_ACTIVE.includes(o.status)) || null;
}

/** 在途认购金额（按币种）：签约后到确权前占用可用余额。 */
export function getProjectFundsInFlight(userId = myUid()) {
  const out = { HKD: 0, USD: 0, CNY: 0 };
  projectOrders.forEach((o) => {
    if (o.userId !== userId || !PROJECT_ORDER_ACTIVE.includes(o.status)) return;
    const c = o.currency || 'USD';
    if (out[c] == null) out[c] = 0;
    out[c] += Number(o.amount) || 0;
  });
  return out;
}

/** 现金头寸唯一出口：余额、派生冻结、可用。冻结来源全部实时派生，不落 wallet.frozen。 */
export function getCashPosition(currency = 'HKD', userId = myUid()) {
  const acc = walletAccountOf(currency);
  const parts = {
    fund: getFundFrozen(userId, currency),
    withdraw: getWithdrawFrozen(userId, currency),
    exchange: getExchangeFrozen(userId, currency),
    convert: getConvertFrozen(userId, currency),
  };
  const balance = Number(acc?.balance) || 0;
  const frozen = parts.fund + parts.withdraw + parts.exchange + parts.convert;
  return {
    currency: String(currency || 'HKD').toUpperCase(),
    symbol: acc?.symbol || '',
    balance,
    frozen,
    available: Math.max(0, balance - frozen),
    parts,
  };
}

/** 可用余额 = 派生可用现金 − 认购在途。币种键小写对齐 wallet。 */
export function getAvailableBalance(currency = 'HKD', userId = myUid()) {
  const code = String(currency || 'HKD').toUpperCase();
  const inFlight = getProjectFundsInFlight(userId)[code] || 0;
  return Math.max(0, getAvailableCash(code, userId) - inFlight);
}

/**
 * 提交认购：签约 + 冻结一步完成，订单直接进 pending_confirm（待定价确权）。
 * 校验顺序 = 能不能买 → 金额合不合规 → 签名/密码 → 重复单 → 余额，
 * 与附件一致；返回 { ok, order | error } 让页面先看结果再显示成功态。
 */
export function submitProjectOrder({ projectId, amount, signature, pin, userId = myUid() }) {
  const offering = getProjectOffering(projectId);
  if (!offering || offering.status !== 'open') return { ok: false, error: '该项目当前未开放认购' };
  if (!getLiveProjectById(projectId)) return { ok: false, error: '项目已下架' };
  const amt = Number(amount);
  if (!amt || amt < offering.minAmount) {
    return { ok: false, error: `认购金额不能低于 ${offering.currency} ${formatExactAmount(offering.minAmount, offering.currency)}` };
  }
  if (offering.increment && amt % offering.increment !== 0) {
    return { ok: false, error: `认购金额须为 ${offering.currency} ${formatExactAmount(offering.increment, offering.currency)} 的整数倍` };
  }
  // 金额必须落在币种最小单位上（2026-12-14）：整数倍规则通常已隐含，但没有 increment 的
  // offering 会漏过小数金额，界面显示与入账就会分叉。
  const projMinor = minorUnitOf(offering.currency);
  if (Math.abs(amt * 10 ** projMinor - Math.round(amt * 10 ** projMinor)) > 1e-6) {
    return { ok: false, error: `${offering.currency} 金额最多 ${projMinor} 位小数` };
  }
  // 适当性门（2026-12-05）：未测评不能买；错配需 RO 复核通过（30 天内有效），未通过不冻结资金。
  // PI 兜底（2026-12-06）：界面 gate 只是提示，数据层必须再拦一次——否则改 state 或直调可绕过。
  if (getPiStatusForUser(userId) !== PI_STATUS.APPROVED) {
    return { ok: false, error: '需完成 PI 认证方可认购' };
  }
  const suit = getSuitability({ riskLevel: offering.riskLevel }, userId);
  if (suit.state === 'missing') {
    return { ok: false, error: suit.expired ? '风险测评已过期，请重新测评' : '请先完成风险测评' };
  }
  if (suit.state === 'mismatch') {
    const review = getMySuitabilityReview(projectId, userId);
    if (!suitabilityReviewValid(review)) {
      return { ok: false, error: '风险等级不匹配，需先完成适当性复核' };
    }
  }
  if (!signature) return { ok: false, error: '请先完成手写签名' };
  if (!verifyTradePin(pin, userId)) return { ok: false, error: '交易密码不正确' };
  if (getActiveProjectOrder(projectId, userId)) return { ok: false, error: '该项目已有进行中的认购订单' };
  if (getAvailableBalance(offering.currency, userId) < amt) return { ok: false, error: '可用余额不足' };
  const now = formatNow();
  const rec = {
    id: genOrderNo('PO', now),
    userId,
    userName: currentUser.name,
    projectId,
    amount: amt,
    currency: offering.currency,
    status: 'pending_confirm',
    signedAt: now,
    frozenAt: now,
    confirmedAt: null,
    refundedAt: null,
    cancelledAt: null,
    signature,
    agreementVersion: 'v1.0',
    riskLevel: offering.riskLevel,
    nav: offering.nav || 1,
  };
  projectOrders.unshift(rec);
  const pj = getLiveProjectById(projectId);
  pushNotification({
    type: 'subscription',
    title: '認購申請已提交',
    body: `${pj ? projectTitle(pj, 'zh-HK') : projectId} · US$${amt.toLocaleString()}，待管理人定價確權。`,
    link: `#subscription-doc/${rec.id}`,
  }, userId);
  Storage.save();
  return { ok: true, order: rec };
}

/** 确权（后台 / 演示）：扣款 + 生成持仓。余额不足时拒绝，不做半截。 */
export function confirmProjectOrder(orderId, operator = '') {
  const o = projectOrders.find((x) => x.id === orderId);
  if (!o || o.status !== 'pending_confirm') return { ok: false, error: '订单状态不允许确权' };
  const key = String(o.currency || 'USD').toLowerCase();
  const acct = wallet[key];
  if (!acct || (acct.balance || 0) < o.amount) return { ok: false, error: '账户余额不足，无法完成扣款' };
  acct.balance -= o.amount;
  o.status = 'confirmed';
  o.confirmedAt = formatNow();
  const project = getLiveProjectById(o.projectId);
  const nav = o.nav || 1;
  // 持仓统一以 HKD 记账（后台录入字段也是 HKD）。订单是 USD 时必须在这里折一次，
  // 否则 USD 50,000 会被当成 HK$50,000 计入持仓，确权瞬间总资产少 7.8 倍。
  const orderCurrency = String(o.currency || 'USD').toUpperCase();
  const amountHKD = convertToHKD(o.amount, orderCurrency);
  const holding = {
    id: `PH${String(Date.now()).slice(-8)}`,
    userId: o.userId,
    projectId: o.projectId,
    projectName: project ? projectTitle(project, 'zh-HK') : o.projectId,
    shares: Number((o.amount / nav).toFixed(2)),
    costBasis: amountHKD,
    currentValue: amountHKD,
    originalCurrency: orderCurrency,
    originalAmount: o.amount,
    fxRate: convertToHKD(1, orderCurrency),
    fxDate: formatNow().slice(0, 10),
    lastUpdated: new Date().toISOString().slice(0, 10),
    return: 0,
    dividendReceived: 0,
  };
  holdings.unshift(holding);
  pushNotification({
    type: 'subscription',
    title: '認購已確權',
    body: `${holding.projectName} · US$${Number(o.amount).toLocaleString()} 份額已計入持倉（折合 HK$${amountHKD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}）。`,
    link: `#subscription-doc/${o.id}`,
  }, o.userId);
  logAudit({
    operator: operator || currentUser?.name || '运营后台',
    category: 'subscription',
    action: 'confirm',
    target: holding.projectName,
    targetId: o.id,
    note: `项目认购确权：${orderCurrency} ${Number(o.amount).toLocaleString()} → 折合 HK$ ${amountHKD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  });
  Storage.save();
  return { ok: true, holding };
}

/** 未获配退款：资金从未扣走，这里只改订单状态并解冻额度。 */
export function refundProjectOrder(orderId, operator = '') {
  const o = projectOrders.find((x) => x.id === orderId);
  if (!o || o.status !== 'pending_confirm') return { ok: false, error: '订单状态不允许退款' };
  o.status = 'refunded';
  o.refundedAt = formatNow();
  const pj = getLiveProjectById(o.projectId);
  pushNotification({
    type: 'subscription',
    title: '認購未獲配 · 已退款',
    body: `${pj ? projectTitle(pj, 'zh-HK') : o.projectId} · US$${Number(o.amount).toLocaleString()} 已全額退回可用餘額。`,
    link: `#subscription-doc/${o.id}`,
  }, o.userId);
  logAudit({
    operator: operator || currentUser?.name || '运营后台',
    category: 'subscription',
    action: 'refund',
    target: pj?.title || o.projectId,
    targetId: o.id,
    note: `项目认购未获配退款：${o.currency || 'USD'} ${Number(o.amount).toLocaleString()}`,
  });
  Storage.save();
  return { ok: true };
}

/** 用户/后台撤销：只允许在待确权阶段。 */
export function cancelProjectOrder(orderId, userId = myUid(), operator = '') {
  const o = projectOrders.find((x) => x.id === orderId);
  if (!o || o.userId !== userId) return { ok: false, error: '订单不存在' };
  if (!PROJECT_ORDER_ACTIVE.includes(o.status)) return { ok: false, error: '该订单当前不可撤销' };
  o.status = 'cancelled';
  o.cancelledAt = formatNow();
  const pj = getLiveProjectById(o.projectId);
  pushNotification({
    type: 'subscription',
    title: '認購已撤銷',
    body: `${pj ? projectTitle(pj, 'zh-HK') : o.projectId} · 額度已解凍。`,
    link: `#subscription-doc/${o.id}`,
  }, o.userId);
  logAudit({
    operator: operator || currentUser?.name || userId,
    category: 'subscription',
    action: 'cancel',
    target: pj?.title || o.projectId,
    targetId: o.id,
    note: `项目认购撤销：${o.currency || 'USD'} ${Number(o.amount).toLocaleString()} 额度已解冻`,
  });
  Storage.save();
  return { ok: true };
}

// ── 全景财富 / 质押 / 资金日历（2026-12-05）────────────────────────────────
export function getExternalAssets(userId = myUid()) {
  return externalAssets.filter((a) => a.userId === userId);
}

export function addExternalAsset({ name, type = 'other', currency = 'HKD', value, liquidity = 't0', note = '' }, userId = myUid()) {
  const n = String(name || '').trim();
  const v = Number(value);
  if (!n) return { ok: false, error: '请填写资产名称' };
  if (!v || v <= 0) return { ok: false, error: '请填写有效金额' };
  const rec = {
    id: `ea${Date.now()}`,
    userId,
    name: n,
    type,
    currency,
    value: v,
    liquidity,
    note: String(note || '').trim(),
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  externalAssets.unshift(rec);
  Storage.save();
  return { ok: true, asset: rec };
}

export function removeExternalAsset(id, userId = myUid()) {
  const i = externalAssets.findIndex((a) => a.id === id && a.userId === userId);
  if (i < 0) return { ok: false, error: '资产不存在' };
  externalAssets.splice(i, 1);
  Storage.save();
  return { ok: true };
}

// 平台内 + 外部自报，折合 HKD。分层之和 = 总额（恒等式）。
export function getWealthSummary(userId = myUid()) {
  const fp = getFundPortfolio(userId);
  const projectMarket = holdings
    .filter((h) => h.userId === userId)
    .reduce((s, h) => s + (Number(h.currentValue) || 0), 0);
  const ext = getExternalAssets(userId);
  const extHKD = (lv) => ext
    .filter((a) => a.liquidity === lv)
    .reduce((s, a) => s + convertToHKD(Number(a.value) || 0, a.currency || 'HKD'), 0);
  const externalHKD = extHKD('t0') + extHKD('t30') + extHKD('locked');
  const platformHKD = fp.totalHKD + projectMarket;
  return {
    platformHKD,
    externalHKD,
    totalHKD: platformHKD + externalHKD,
    ladder: {
      t0: fp.availableHKD + extHKD('t0'),
      t30: fp.frozenHKD + fp.marketValueHKD + extHKD('t30'),
      locked: projectMarket + extHKD('locked'),
    },
    cashHKD: fp.availableHKD,
    frozenHKD: fp.frozenHKD,
    fundHKD: fp.marketValueHKD,
    projectHKD: projectMarket,
    externalList: ext,
  };
}

export function getPledgeQuota(userId = myUid()) {
  const collateral = holdings
    .filter((h) => h.userId === userId)
    .reduce((s, h) => s + (Number(h.currentValue) || 0), 0);
  const ltv = 0.5;
  const quota = collateral * ltv;
  const used = pledgeDraws
    .filter((d) => d.userId === userId && d.status !== 'cancelled')
    .reduce((s, d) => s + (Number(d.amount) || 0), 0);
  return { collateral, ltv, quota, used, available: Math.max(0, quota - used) };
}

export function getPledgeDraws(userId = myUid()) {
  return pledgeDraws.filter((d) => d.userId === userId).slice();
}

export function requestPledgeDraw({ amount, note = '' }, userId = myUid()) {
  const q = getPledgeQuota(userId);
  const amt = Number(amount);
  if (!amt || amt <= 0) return { ok: false, error: '请输入提款金额' };
  if (amt > q.available) return { ok: false, error: '超出可用额度' };
  const rec = {
    id: genOrderNo('PL', formatNow()),
    userId,
    userName: currentUser.name,
    amount: amt,
    currency: 'HKD',
    status: 'requested',
    note: String(note || '').trim(),
    at: formatNow(),
  };
  pledgeDraws.unshift(rec);
  pushNotification({
    type: 'subscription',
    title: '質押提款申請已提交',
    body: `HK$${amt.toLocaleString()} · 客戶經理將與您確認額度與利率。`,
    link: '#pledge',
  }, userId);
  Storage.save();
  return { ok: true, draw: rec };
}

export function getEntitySummary(userId = myUid()) {
  const fp = getFundPortfolio(userId);
  const projectHKD = holdings
    .filter((h) => h.userId === userId)
    .reduce((s, h) => s + (Number(h.currentValue) || 0), 0);
  const personal = {
    id: 'personal', type: 'personal', name: '個人賬戶', short: '个人',
    cashHKD: fp.availableHKD + fp.frozenHKD,
    fundHKD: fp.marketValueHKD,
    projectHKD,
    note: '平台內賬戶',
  };
  const list = [personal, ...entityAccounts.filter((e) => e.userId === userId)];
  const rows = list.map((e) => ({ ...e, totalHKD: (e.cashHKD || 0) + (e.fundHKD || 0) + (e.projectHKD || 0) }));
  return { rows, totalHKD: rows.reduce((s, r) => s + r.totalHKD, 0) };
}

export function getTaxProfile(userId = myUid()) {
  return taxProfiles.find((t) => t.userId === userId) || null;
}

/* 多主体与税务维护（2026-12-15）：用户端两个页面写着「由客户经理开通与维护 / 更新走客户经理」，
   但后台此前无任何读写入口。归属与生效都由这里落库并写审计；个人账户仍由实时持仓派生、不改。 */
export function upsertEntityAccount(payload = {}, { operator = '运营后台' } = {}) {
  const userId = String(payload.userId || '').trim();
  if (!userId) return { ok: false, error: '缺少客户' };
  const type = String(payload.type || '').trim();
  if (!['bvi', 'trust'].includes(type)) return { ok: false, error: '主体类型只能是 BVI 公司或家族信托' };
  const name = String(payload.name || '').trim();
  if (!name) return { ok: false, error: '主体名称不能为空' };
  const nums = {};
  for (const k of ['cashHKD', 'fundHKD', 'projectHKD']) {
    const n = Number(payload[k]);
    if (!Number.isFinite(n) || n < 0) return { ok: false, error: '资产金额须为不小于 0 的数字' };
    nums[k] = Math.round(n * 100) / 100;
  }
  const idx = payload.id ? entityAccounts.findIndex((e) => e.id === payload.id && e.userId === userId) : -1;
  const rec = {
    ...(idx >= 0 ? entityAccounts[idx] : {}),
    id: idx >= 0 ? entityAccounts[idx].id : `ent-${Date.now().toString(36)}`,
    userId,
    type,
    name,
    short: String(payload.short || '').trim() || (type === 'bvi' ? 'BVI 公司' : '家族信托'),
    ...nums,
    note: String(payload.note || '').trim(),
  };
  if (idx >= 0) entityAccounts[idx] = rec;
  else entityAccounts.push(rec);
  logAudit({
    operator, category: 'user', action: idx >= 0 ? 'update' : 'create',
    target: name, targetId: rec.id,
    note: `多主体账户：${rec.short} · 现金 ${rec.cashHKD} / 基金 ${rec.fundHKD} / 项目 ${rec.projectHKD}（HKD）`,
  });
  Storage.save();
  return { ok: true, entity: rec };
}

export function updateTaxProfile(userId, patch = {}, { operator = '运营后台' } = {}) {
  const uid = String(userId || '').trim();
  if (!uid) return { ok: false, error: '缺少客户' };
  const residency = String(patch.residency || '').trim();
  if (!residency) return { ok: false, error: '税务居民地不能为空' };
  const w8 = patch.w8 || {};
  const crs = patch.crs || {};
  if (!['submitted', 'pending', 'not_applicable'].includes(w8.status || 'pending')) {
    return { ok: false, error: 'W-8BEN 状态不合法' };
  }
  if (!['reported', 'pending'].includes(crs.status || 'pending')) {
    return { ok: false, error: 'CRS 状态不合法' };
  }
  const idx = taxProfiles.findIndex((t) => t.userId === uid);
  const existing = idx >= 0 ? taxProfiles[idx] : {};
  const rec = {
    ...existing,
    userId: uid,
    residency,
    tinMasked: String(patch.tinMasked || '').trim(),
    w8: {
      form: String(w8.form || 'W-8BEN').trim() || 'W-8BEN',
      status: w8.status || 'pending',
      effectiveFrom: String(w8.effectiveFrom || '').trim(),
      expiresAt: String(w8.expiresAt || '').trim(),
    },
    crs: {
      status: crs.status || 'pending',
      year: String(crs.year || '').trim(),
      jurisdiction: String(crs.jurisdiction || '').trim(),
    },
  };
  if (idx >= 0) taxProfiles[idx] = rec;
  else taxProfiles.push(rec);
  logAudit({
    operator, category: 'user', action: idx >= 0 ? 'update' : 'create',
    target: uid, targetId: uid,
    note: `税务状态：居民地 ${rec.residency} · W-8BEN ${rec.w8.status}${rec.w8.expiresAt ? `（至 ${rec.w8.expiresAt}）` : ''} · CRS ${rec.crs.status}${rec.crs.year ? ` ${rec.crs.year}` : ''}`,
  });
  Storage.save();
  return { ok: true, profile: rec };
}

export function getCashflowCalendar(userId = myUid(), months = 12) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(today);
  end.setMonth(end.getMonth() + months);
  const items = [];
  const inRange = (d) => d && d >= today && d < end;
  dividendRecords.forEach((d) => {
    if (d.userId !== userId || d.status === 'paid' || !d.payDate) return;
    const dt = new Date(d.payDate);
    if (!inRange(dt)) return;
    items.push({ date: d.payDate, kind: 'dividend', title: d.projectName, amount: d.amount, currency: 'HKD' });
  });
  projectOrders.forEach((o) => {
    if (o.userId !== userId || o.status !== 'pending_confirm') return;
    const base = new Date(String(o.signedAt).slice(0, 10));
    base.setDate(base.getDate() + 30);
    if (!inRange(base)) return;
    const pj = getLiveProjectById(o.projectId);
    items.push({
      date: base.toISOString().slice(0, 10),
      kind: 'project',
      title: pj ? projectTitle(pj, 'zh-HK') : o.projectId,
      amount: -o.amount,
      currency: o.currency,
    });
  });
  funds.filter((f) => f.status === 'open').forEach((f) => {
    for (let k = 0; k < 4; k += 1) {
      const dt = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3 + 3 * (k + 1), 0);
      if (!inRange(dt)) continue;
      items.push({
        date: dt.toISOString().slice(0, 10),
        kind: 'fund',
        fundName: f.name,
        amount: null,
        currency: null,
      });
    }
  });
  return items.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

export function getProjectOrderById(orderId, userId = myUid()) {
  return projectOrders.find((o) => o.id === orderId && o.userId === userId) || null;
}

// 退出进度（2026-12-05）：只列当前用户持有项目的退出事件，已完成的也保留——
// 它是「这笔钱怎么退出来的」的证据，不是待办。
export function getMyExitProgress(userId = myUid()) {
  const mine = holdings.filter((h) => h.userId === userId);
  const ids = new Set(mine.map((h) => h.projectId).filter(Boolean));
  const names = new Set(mine.map((h) => h.projectName).filter(Boolean));
  return exitEvents
    .filter((e) => (e.projectId && ids.has(e.projectId)) || (!e.projectId && names.has(e.projectName)))
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function getMaterialRequest(projectId, type, userId = myUid()) {
  return materialRequests.find((r) => r.userId === userId && r.projectId === projectId && r.type === type) || null;
}

// 资料申请（2026-12-06 → 2026-12-15 下线）：项目资料改为 PI 直接查看已投放文件，
// 用户端不再产生新申请、后台菜单撤下。这里的数据结构、读写函数与旧通知保留，
// 只用于兼容旧快照与历史通知链接；不要重新接回项目详情的 UI。
export const MATERIAL_REQUEST_STATUS = { PENDING: 'pending', PROVIDED: 'provided', REJECTED: 'rejected' };

export const materialRequestStatusMeta = {
  pending: { label: '待处理', cls: 'admin-status-pending' },
  provided: { label: '已提供', cls: 'admin-status-approved' },
  rejected: { label: '已拒绝', cls: 'admin-status-rejected' },
};

export function getMaterialRequests() {
  return materialRequests.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
}

export function updateMaterialRequest(userId, projectId, type, patch = {}, { operator = '运营后台' } = {}) {
  const row = materialRequests.find((r) => r.userId === userId && r.projectId === projectId && r.type === type);
  if (!row) return { ok: false, error: '申请记录不存在' };
  const next = patch.status || row.status || MATERIAL_REQUEST_STATUS.PENDING;
  if (!Object.values(MATERIAL_REQUEST_STATUS).includes(next)) return { ok: false, error: '未知状态' };
  const before = row.status || MATERIAL_REQUEST_STATUS.PENDING;
  row.status = next;
  row.handledBy = operator;
  row.handledAt = formatNow();
  if (patch.handleNote !== undefined) row.handleNote = String(patch.handleNote || '').trim();
  const project = projects.find((p) => p.id === projectId);
  const title = project?.title || projectId;
  const asset = getProjectMaterialAsset(projectId, row.type);
  if (before !== next && (next === MATERIAL_REQUEST_STATUS.PROVIDED || next === MATERIAL_REQUEST_STATUS.REJECTED)) {
    pushNotification({
      type: 'service',
      title: next === MATERIAL_REQUEST_STATUS.PROVIDED ? '资料申请已处理' : '资料申请未通过',
      body: next === MATERIAL_REQUEST_STATUS.PROVIDED
        ? (asset
          ? '您申请的「{project}」资料已可在 App 内查看。'
          : '您申请的「{project}」资料已由客户经理跟进，请留意联系。')
        : '您申请的「{project}」资料暂无法提供，原因见办理备注。',
      args: { project: title },
      link: next === MATERIAL_REQUEST_STATUS.PROVIDED && asset ? `#doc/${asset.id}` : `#project/${projectId}`,
    }, userId);
  }
  logAudit({
    operator, category: 'project', action: 'update', target: title, targetId: projectId,
    note: `资料申请 ${before} → ${next}${row.handleNote ? ` · ${row.handleNote}` : ''}`,
  });
  Storage.save();
  return { ok: true, record: row };
}

export function addMaterialRequest(projectId, type, note = '', userId = myUid()) {
  if (getMaterialRequest(projectId, type, userId)) return getMaterialRequest(projectId, type, userId);
  const rec = { userId, projectId, type, note, at: formatNow(), status: MATERIAL_REQUEST_STATUS.PENDING, handledBy: '', handledAt: '', handleNote: '' };
  materialRequests.unshift(rec);
  Storage.save();
  return rec;
}

/* ===== 受控文件（2026-12-14）=====
   项目材料与基金文件只在 App 内阅读页打开，不提供下载、不跳外部浏览器。
   账户自有凭证（结单/回单/确认单）不走这张表，仍走原单据页 + 下载。
   生产契约：后端按文件下发签名 URL，前端只负责身份门控与展示；url 在原型里留空，
   阅读页用 HTML 快照模拟文件内容。 */
export const documentAssets = [
  {
    id: 'doc-p1-finance',
    ownerKind: 'project', ownerId: 'p1', materialType: 'finance',
    title: '財務盡職審查摘要',
    subtitle: '2026 年 9 月 · 經審計前數據',
    docNo: 'HB-P1-FIN-2026-11',
    pages: 18, sizeMb: 6.4, updatedAt: '2026-11-20',
    accessLevel: 'pi', url: '',
    facts: [
      { label: '營業收入（2025 年度）', value: 'HK$ 3.82 億' },
      { label: '毛利率', value: '41.2%' },
      { label: '經營性現金流', value: 'HK$ 4,160 萬' },
      { label: '有息負債', value: 'HK$ 6,800 萬' },
      { label: '主要客戶集中度（前五）', value: '58%' },
    ],
    sections: [
      { h: '一、口徑與範圍', p: '本摘要基於公司提供的 2023–2025 年度管理賬與銀行流水整理，尚未經核數師審計。金額單位為港元，匯率按期末中間價折算。' },
      { h: '二、收入結構', p: '收入主要來自設備交付與年度維護服務，設備交付佔比 64%，維護服務佔比 36%。維護服務的續約率過去三年保持在 90% 以上，收入可見度高於一次性交付。' },
      { h: '三、需進一步核實事項', p: '前五大客戶中的兩家為關聯方，交易定價與信用期需在正式盡職審查中核對；存貨周轉天數上升 21 天，需確認是否為備貨節奏所致。' },
    ],
  },
  {
    id: 'doc-p3-bp',
    ownerKind: 'project', ownerId: 'p3', materialType: 'bp',
    title: '商業計劃書（摘要版）',
    subtitle: '2026 年 10 月版 · 20 頁',
    docNo: 'HB-P3-BP-2026-10',
    pages: 20, sizeMb: 9.2, updatedAt: '2026-10-28',
    accessLevel: 'pi', url: '',
    facts: [
      { label: '本輪融資規模', value: 'US$ 2,500 萬' },
      { label: '投前估值', value: 'US$ 1.8 億' },
      { label: '資金用途', value: '產線擴建 · 海外渠道' },
      { label: '現有股東', value: '3 家機構 · 2 名創始人' },
    ],
    sections: [
      { h: '一、業務概覽', p: '公司為工業視覺檢測設備供應商，客戶覆蓋消費電子與新能源兩個行業。核心產品為在線檢測系統與配套算法授權。' },
      { h: '二、增長路徑', p: '未來兩年計劃把海外收入佔比從 12% 提升至 30%，主要依靠東南亞與歐洲的渠道合作，不新建直銷團隊。' },
      { h: '三、風險提示', p: '海外渠道依賴合作方，收入確認節奏存在不確定性；產線擴建的資本開支回收期約 3.5 年。' },
    ],
  },
  // 2026-12-15：p2（SpaceX）补三份已投放文件——此前 p2 没有任何受控文件，
  // 截图那页全是「申请查看」。三份覆盖 BP / 会议纪要 / 财务资料，用来演示 PI 直接查看。
  {
    id: 'doc-p2-bp',
    ownerKind: 'project', ownerId: 'p2', materialType: 'bp',
    title: '商業計劃書（摘要版）',
    subtitle: '2026 年 10 月版',
    docNo: 'HB-P2-BP-2026-10',
    pages: 20, sizeMb: 9.2, updatedAt: '2026-10-30',
    accessLevel: 'pi', url: '',
    facts: [
      { label: '業務概覽', value: '商業航天發射與衛星互聯網服務' },
      { label: '主要業務線', value: '發射服務 · 衛星互聯網' },
      { label: '資金用途', value: '產能擴充 · 技術研發' },
      { label: '資料性質', value: '公開來源整理摘要' },
    ],
    sections: [
      { h: '一、業務概覽', p: '公司提供商業航天發射服務及衛星互聯網相關業務，收入來源包括發射任務合同與衛星網絡服務。本摘要僅整理公開披露資訊，供投研參考。' },
      { h: '二、增長驅動', p: '發射頻次提升、可複用運載工具迭代與衛星星座部署進度是影響業務增長的主要因素；客戶結構以政府與商業機構為主。' },
      { h: '三、風險提示', p: '發射節奏受監管審批、天氣與測試結果影響；資本開支規模較大，融資環境變化可能影響項目推進。' },
    ],
  },
  {
    id: 'doc-p2-minutes',
    ownerKind: 'project', ownerId: 'p2', materialType: 'minutes',
    title: '路演問答紀要',
    subtitle: '2026 年 11 月 · 路演問答摘要',
    docNo: 'HB-P2-MIN-2026-11',
    pages: 8, sizeMb: 2.1, updatedAt: '2026-11-18',
    accessLevel: 'pi', url: '',
    facts: [
      { label: '記錄時間', value: '2026 年 11 月' },
      { label: '參與對象', value: '專業投資者' },
      { label: '記錄方式', value: '要點摘要' },
      { label: '是否逐字稿', value: '否' },
    ],
    sections: [
      { h: '一、發射節奏', p: '管理層表示將按年度計劃推進發射任務，單一任務延期不改變年度目標；具體時間表以官方公告為準。' },
      { h: '二、衛星互聯網', p: '關於衛星網絡覆蓋與用戶規模的問題，管理層未披露具體運營數據，僅說明按既定計劃部署。' },
      { h: '三、資本開支與融資', p: '公司未在問答中提供新的融資安排細節；相關問題由客戶經理在後續溝通中跟進。' },
    ],
  },
  {
    id: 'doc-p2-finance',
    ownerKind: 'project', ownerId: 'p2', materialType: 'finance',
    title: '財務資料摘要',
    subtitle: '2026 年 9 月 · 經審計前數據',
    docNo: 'HB-P2-FIN-2026-09',
    pages: 16, sizeMb: 5.8, updatedAt: '2026-11-12',
    accessLevel: 'pi', url: '',
    facts: [
      { label: '資料範圍', value: '2023–2025 年度公開披露摘要' },
      { label: '編制基礎', value: '未經審計的管理層口徑' },
      { label: '收入構成', value: '發射服務 · 衛星互聯網' },
      { label: '主要成本項', value: '研發 · 發射運營 · 折舊' },
      { label: '需核實事項', value: '發射頻次與資本開支節奏' },
    ],
    sections: [
      { h: '一、口徑與範圍', p: '本摘要依據公開披露資料與管理層提供的口徑整理，尚未經核數師審計，不構成任何投資建議。' },
      { h: '二、經營概覽', p: '公司收入主要來自發射服務與衛星互聯網業務；研發投入與發射運營成本佔比較高，規模效應取決於發射頻次。' },
      { h: '三、需進一步核實事項', p: '發射任務排期、客戶集中度與資本開支回收節奏需要在正式盡職審查中核對；具體數據以公司正式文件為準。' },
    ],
  },
  {
    id: 'doc-f1-ppm',
    ownerKind: 'fund', ownerId: 'f1', materialType: 'ppm',
    title: '要約備忘錄（PPM）',
    subtitle: 'AIDC 基金 · 2026 年 11 月版',
    docNo: 'HB-F1-PPM-2026-11',
    pages: 46, sizeMb: 12.6, updatedAt: '2026-11-28',
    accessLevel: 'pi', url: '',
    facts: [
      { label: '基金類型', value: '另類投資 · 私募' },
      { label: '最低認購', value: 'HK$ 1,000,000' },
      { label: '鎖定期', value: '24 個月' },
      { label: '管理費', value: '2% / 年' },
      { label: '表現費', value: '20%（高水位）' },
    ],
    sections: [
      { h: '一、投資目標', p: '基金主要投資於數據中心與算力基礎設施相關資產，通過項目層面的股權與收益權安排獲取回報。' },
      { h: '二、認購與贖回', p: '認購按季度開放，贖回需提前 45 天通知；鎖定期內不接受贖回。具體安排以基金文件及客戶經理溝通為準。' },
      { h: '三、風險因素', p: '本基金非 SFC 認可基金，不適用投資者賠償基金。基礎設施項目的建設週期、電力接入與租戶集中度均可能影響回報。' },
    ],
  },
  {
    id: 'doc-f1-kfs',
    ownerKind: 'fund', ownerId: 'f1', materialType: 'kfs',
    title: '產品資料概要',
    subtitle: 'AIDC 基金 · 2026 年 11 月版',
    docNo: 'HB-F1-KFS-2026-11',
    pages: 6, sizeMb: 1.2, updatedAt: '2026-11-28',
    accessLevel: 'pi', url: '',
    facts: [
      { label: '產品名稱', value: 'AIDC 基金' },
      { label: '管理人', value: 'HighBlock Securities Limited' },
      { label: '風險等級', value: '中高風險' },
      { label: '認購起點', value: 'HK$ 1,000,000' },
    ],
    sections: [
      { h: '產品性質', p: '本產品為非 SFC 認可的私募基金，僅向已確認的專業投資者提供。' },
      { h: '費用與鎖定期', p: '管理費 2% / 年，表現費 20%（高水位），鎖定期 24 個月。' },
    ],
  },
];

export function getDocumentAsset(id) {
  return documentAssets.find((a) => a.id === id) || null;
}

export function getProjectMaterialAsset(projectId, materialType) {
  return documentAssets.find((a) => a.ownerKind === 'project'
    && a.ownerId === projectId && a.materialType === materialType) || null;
}

// 项目详情「项目资料」列表（2026-12-15）：只返回已投放的受控文件，按资料类型的固定顺序排。
// 用户侧不再有「申请查看」；有文件才可点，没有文件由页面给静态说明。
const PROJECT_MATERIAL_ORDER = ['bp', 'minutes', 'finance', 'research', 'other'];
export function getProjectMaterialAssets(projectId) {
  return documentAssets
    .filter((a) => a.ownerKind === 'project' && a.ownerId === projectId)
    .slice()
    .sort((a, b) => {
      const ai = PROJECT_MATERIAL_ORDER.indexOf(a.materialType);
      const bi = PROJECT_MATERIAL_ORDER.indexOf(b.materialType);
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
        || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
}

export function getFundDocAsset(fundId, docType, assetId = '') {
  if (assetId) {
    const pinned = getDocumentAsset(assetId);
    if (pinned) return pinned;
  }
  return documentAssets.find((a) => a.ownerKind === 'fund'
    && a.ownerId === fundId && a.materialType === docType) || null;
}

/* 受控文件维护（2026-12-15）：运营补录项目材料 / 基金文件。
   文件本体（PDF）在生产由对象存储承载；原型维护可读正文、事实表与绑定关系。
   校验与写动作集中在这里，后台页面只收集表单；修改/新增写审计并落快照。 */
const DOC_MATERIAL_TYPES = {
  // 2026-12-15：项目资料补齐 research / other，与项目详情「项目资料」的完整类型对齐；
  // 之前后台只能建 3 类，研究报告 / 其他项目文件永远是死行。
  project: ['bp', 'minutes', 'finance', 'research', 'other'],
  fund: ['kfs', 'ppm', 'other'],
};

function normalizeDocumentAssetPayload(patch, existing = null) {
  const merged = { ...(existing || {}), ...(patch || {}) };
  const ownerKind = String(merged.ownerKind || '').trim();
  if (!['project', 'fund'].includes(ownerKind)) return { ok: false, error: '归属类型只能是项目或基金' };
  const ownerId = String(merged.ownerId || '').trim();
  const ownerExists = ownerKind === 'project'
    ? projects.some((p) => p.id === ownerId)
    : funds.some((f) => f.id === ownerId);
  if (!ownerId || !ownerExists) return { ok: false, error: ownerKind === 'project' ? '项目不存在' : '基金不存在' };
  const materialType = String(merged.materialType || '').trim();
  if (!DOC_MATERIAL_TYPES[ownerKind].includes(materialType)) {
    return { ok: false, error: ownerKind === 'project' ? '项目材料类型不合法' : '基金文件类型不合法' };
  }
  const duplicate = documentAssets.find((a) => a.id !== existing?.id
    && a.ownerKind === ownerKind && a.ownerId === ownerId && a.materialType === materialType);
  if (duplicate) return { ok: false, error: '该位置已有受控文件，请直接编辑原文件' };
  const title = String(merged.title || '').trim();
  if (!title) return { ok: false, error: '文件标题不能为空' };
  const docNo = String(merged.docNo || '').trim();
  if (!docNo) return { ok: false, error: '文件编号不能为空' };
  const pages = Number(merged.pages);
  if (!Number.isInteger(pages) || pages <= 0 || pages > 5000) return { ok: false, error: '页数须为 1~5000 的整数' };
  const sizeMb = Number(merged.sizeMb);
  if (!Number.isFinite(sizeMb) || sizeMb <= 0 || sizeMb > 1000) return { ok: false, error: '文件大小须为大于 0 的 MB 数' };
  const facts = Array.isArray(merged.facts)
    ? merged.facts
      .map((f) => ({ label: String(f?.label || '').trim(), value: String(f?.value || '').trim() }))
      .filter((f) => f.label || f.value)
    : [];
  if (facts.some((f) => !f.label || !f.value)) return { ok: false, error: '事实表每行须同时填写标签与值' };
  const sections = Array.isArray(merged.sections)
    ? merged.sections
      .map((s) => ({ h: String(s?.h || '').trim(), p: String(s?.p || '').trim() }))
      .filter((s) => s.h || s.p)
    : [];
  if (sections.some((s) => !s.h || !s.p)) return { ok: false, error: '正文章节每节须同时填写标题与段落' };
  return {
    ok: true,
    value: {
      ownerKind,
      ownerId,
      materialType,
      title,
      subtitle: String(merged.subtitle || '').trim(),
      docNo,
      pages,
      sizeMb: Math.round(sizeMb * 100) / 100,
      updatedAt: String(merged.updatedAt || '').trim() || formatNow().slice(0, 10),
      accessLevel: 'pi',
      url: '',
      facts,
      sections,
    },
  };
}

export function createDocumentAsset(patch = {}, { operator = '运营后台' } = {}) {
  const res = normalizeDocumentAssetPayload(patch);
  if (!res.ok) return res;
  const id = `doc-${Date.now().toString(36)}`;
  const rec = { id, ...res.value };
  documentAssets.push(rec);
  logAudit({
    operator,
    category: 'document',
    action: 'create',
    target: rec.title,
    targetId: rec.id,
    note: `新增受控文件 · ${rec.ownerKind}/${rec.ownerId} · ${rec.materialType}`,
  });
  Storage.save();
  return { ok: true, asset: rec };
}

export function updateDocumentAsset(id, patch = {}, { operator = '运营后台' } = {}) {
  const idx = documentAssets.findIndex((a) => a.id === id);
  if (idx < 0) return { ok: false, error: '受控文件不存在' };
  const existing = documentAssets[idx];
  const res = normalizeDocumentAssetPayload(patch, existing);
  if (!res.ok) return res;
  const rec = { ...existing, ...res.value, id };
  documentAssets[idx] = rec;
  logAudit({
    operator,
    category: 'document',
    action: 'update',
    target: rec.title,
    targetId: rec.id,
    note: `编辑受控文件 · ${rec.ownerKind}/${rec.ownerId} · ${rec.materialType}`,
  });
  Storage.save();
  return { ok: true, asset: rec };
}

/** 文件访问留痕：受控文件一律写 document，PI 层另写 pi-view（同一会话去重）。 */
export function logDocumentView(asset) {
  if (!asset?.id) return;
  logAudit({
    operator: currentUser?.name || currentUser?.id || '用户',
    category: 'document',
    action: 'view',
    target: asset.title || asset.id,
    targetId: asset.id,
    note: `${asset.ownerKind}/${asset.ownerId}${asset.accessLevel === 'pi' ? ' · PI' : ''}`,
  });
  if (asset.accessLevel === 'pi') {
    logPiContentView({ contentId: asset.id, contentName: asset.title || asset.id, section: 'document' });
  }
}

export function addProjectQuestion(projectId, text, userId = myUid()) {
  const body = String(text || '').trim();
  if (!body || !getLiveProjectById(projectId)) return null;
  // id 不能再用 length+1：种子进来后（q1）会与新提交撞号，快照合并按 id 判定时互相覆盖。
  const used = new Set(projectQuestions.map((r) => r.id));
  let seq = projectQuestions.length + 1;
  while (used.has(`q${seq}`)) seq += 1;
  const rec = { id: `q${seq}`, userId, projectId, text: body, at: formatNow(), status: 'open', reply: '' };
  projectQuestions.unshift(rec);
  Storage.save();
  return rec;
}

/** 后台回复客户提问（2026-12-03）：客户侧在项目咨询页读同一条记录，
    不再出现「提交即黑洞」。status 只两档：open 待回复 / replied 已回复。 */
export function replyProjectQuestion(id, text, operator = '') {
  const body = String(text || '').trim();
  const rec = projectQuestions.find((r) => r.id === id);
  if (!rec || !body) return null;
  rec.status = 'replied';
  rec.reply = body;
  rec.repliedAt = formatNow();
  rec.repliedBy = operator || '客户经理';
  logAudit({ operator: rec.repliedBy, category: 'project', action: 'reply', target: rec.projectId, targetId: rec.id, note: '回复客户提问' });
  Storage.save();
  return rec;
}

/** 我的投资台账（2026-12-03）：四张「我表达过兴趣」的表按项目聚合成一行。
    不按表单类型分四段——用户想知道的是「我和这家到哪一步」，不是「我填过哪几种表」；
    而且「问卷」与「意向登记」在语义上都是「我感兴趣」，分两段读者也分不清。
    项目下架/未发布时整行消失（与 getViewedProjects 同口径），不留空壳。 */
export function getMyProjectActivity(userId = myUid()) {
  const byProject = new Map();
  const entry = (projectId, at) => {
    const project = getLiveProjectById(projectId);
    if (!project) return null;
    let cur = byProject.get(projectId);
    if (!cur) {
      cur = { project, lastAt: at, materials: [], questions: 0, subscription: null };
      byProject.set(projectId, cur);
    }
    if (String(at) > String(cur.lastAt)) cur.lastAt = at;
    return cur;
  };

  subscriptions.forEach((s) => {
    if (s.userId !== userId) return;
    const cur = entry(s.projectId, s.createdAt);
    if (cur) cur.subscription = s;
  });
  materialRequests.forEach((r) => {
    if (r.userId !== userId) return;
    const cur = entry(r.projectId, r.at);
    if (cur && !cur.materials.includes(r.type)) cur.materials.push(r.type);
  });
  projectQuestions.forEach((r) => {
    if (r.userId !== userId) return;
    const cur = entry(r.projectId, r.at);
    if (cur) cur.questions += 1;
  });

  return [...byProject.values()].sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
}

// ========== 立即咨询（2026-12-02）：游客留资 ==========
// 四渠道：手机号 / Telegram / WhatsApp / 微信。区号只对前两个有意义（用户名字段不带前缀）。
// 追加型、随主快照走，不升 STATE_VERSION（旧快照缺 key 时按 id 叠加，见 load 的 mergeActionArray）。
// 游客提交**不带 userId**：陌生人的线索不能挂在演示账户 u1 名下，否则后台队列会显示
// 「u1 的咨询」；登录态提交才带。
//
// 后台工作台（2026-12-06）：线索不是一次性留资，必须有接收端——否则提交即黑洞。
// 状态机：new（待跟进）→ contacted（已联系）→ converted（已转客户）/ closed（已关闭）。
// 分配与跟进记录写回同一条，审计分类沿用 lead（「客户线索」）。
export const CONSULT_LEAD_STATUS = {
  NEW: 'new',
  CONTACTED: 'contacted',
  CONVERTED: 'converted',
  CLOSED: 'closed',
};

export const consultLeadStatusMeta = {
  new: { label: '待跟进', cls: 'admin-status-pending' },
  contacted: { label: '已联系', cls: 'admin-status-upcoming' },
  converted: { label: '已转客户', cls: 'admin-status-approved' },
  closed: { label: '已关闭', cls: 'admin-status-closed' },
};

// 状态只能向前；关闭可从待跟进/已联系进入。改状态以外的字段（分配、备注）不受限制。
const CONSULT_LEAD_NEXT = {
  new: ['contacted', 'closed'],
  contacted: ['converted', 'closed'],
  converted: [],
  closed: [],
};

export const consultLeads = [
  {
    id: 'cl1', userId: null, name: '周先生', channel: 'whatsapp', contact: '9123 4567', dialCode: '+852',
    projectId: 'p2', projectTitle: 'SpaceX', source: 'project', submittedAt: `${seedShiftDate(-1)} 18:42:00`,
    status: 'new', managerId: null, note: '', updatedAt: '',
  },
  {
    id: 'cl2', userId: null, name: 'Ada Wong', channel: 'phone', contact: '6234 8890', dialCode: '+852',
    projectId: null, projectTitle: '', source: 'direct', submittedAt: `${seedShiftDate(0)} 09:12:00`,
    status: 'new', managerId: null, note: '', updatedAt: '',
  },
  {
    id: 'cl3', userId: null, name: '陈先生', channel: 'telegram', contact: '@chen_cm', dialCode: '',
    projectId: 'p9', projectTitle: 'Polymarket', source: 'project', submittedAt: `${seedShiftDate(-3)} 15:20:00`,
    status: 'contacted', managerId: 'am1', note: '首通未接，已留语音；约本周再拨。', updatedAt: `${seedShiftDate(-1)} 11:05:00`,
  },
  {
    id: 'cl4', userId: null, name: '林小姐', channel: 'wechat', contact: 'linfifi_hk', dialCode: '',
    projectId: 'p4', projectTitle: 'DeepSeek', source: 'project', submittedAt: `${seedShiftDate(-6)} 20:08:00`,
    status: 'converted', managerId: 'am2', note: '已转由陈志豪跟进，客户完成 KYC。', updatedAt: `${seedShiftDate(-2)} 10:30:00`,
  },
  {
    id: 'cl5', userId: null, name: 'Kelvin Ho', channel: 'phone', contact: '5100 7788', dialCode: '+852',
    projectId: null, projectTitle: '', source: 'direct', submittedAt: `${seedShiftDate(-10)} 12:00:00`,
    status: 'closed', managerId: null, note: '重复留资（同号已存在），已合并。', updatedAt: `${seedShiftDate(-9)} 09:00:00`,
  },
  // RWA 落地页线索（2026-12-14）：覆盖 待跟进 / 已联系 / 已转客户 三态。
  // 没有这两条种子，后台筛选「RWA 服务」永远是空的，演示时看不到该分支。
  {
    id: 'clrwa01', userId: null, name: '陳志明', channel: 'phone', contact: '9021 3344', dialCode: '+852',
    email: 'cm.chan@harbourasset.com.hk',
    message: '想了解債券組合代幣化的發行路徑與時間表。',
    projectId: null, projectTitle: '', source: 'rwa', ref: 'RWA-8K3M2Q',
    submittedAt: `${seedShiftDate(-1)} 14:05:00`,
    status: 'new', managerId: null, note: '', updatedAt: '',
  },
  {
    id: 'clrwa02', userId: null, name: 'Grace Lau', channel: 'phone', contact: '6120 4488', dialCode: '+852',
    email: 'grace.lau@palmerfund.com.hk',
    message: '貨幣基金份額代幣化的合規要求與託管安排。',
    projectId: null, projectTitle: '', source: 'rwa', ref: 'RWA-2F9X7D',
    submittedAt: `${seedShiftDate(-4)} 10:22:00`,
    status: 'contacted', managerId: 'am1', note: '已電話初步溝通，客戶關注貨基份額上鏈的託管方案。', updatedAt: `${seedShiftDate(-3)} 16:40:00`,
  },
  {
    id: 'clrwa03', userId: null, name: '王先生', channel: 'phone', contact: '6388 1290', dialCode: '+852',
    email: '', message: '私募信貸資產代幣化的分銷渠道。',
    projectId: null, projectTitle: '', source: 'rwa', ref: 'RWA-5T1B9N',
    submittedAt: `${seedShiftDate(-7)} 09:48:00`,
    status: 'converted', managerId: 'am2', note: '已轉介團隊跟進機構合作。', updatedAt: `${seedShiftDate(-5)} 15:10:00`,
  },
];

export const CONSULT_CHANNELS = ['phone', 'telegram', 'whatsapp', 'wechat'];

// 线索来源（2026-12-14）：项目咨询 / 立即咨询 / RWA 服务。
// 老快照没有 source 字段：由 projectId 推导（见 leadSourceOf 与 77→78 迁移），不丢历史行。
export const CONSULT_LEAD_SOURCES = ['rwa', 'project', 'direct'];

export const CONSULT_LEAD_SOURCE_LABELS = {
  rwa: 'RWA 服务',
  project: '项目咨询',
  direct: '立即咨询',
};

export function leadSourceOf(lead) {
  if (!lead) return 'direct';
  if (CONSULT_LEAD_SOURCES.includes(lead.source)) return lead.source;
  return lead.projectId ? 'project' : 'direct';
}

export const CONSULT_CHANNEL_LABELS = {
  phone: '手机号',
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  wechat: '微信',
};

// 后台列表：按提交时间倒序（新线索永远在最上面）
export function getConsultLeads() {
  return consultLeads.slice().sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
}

export function getConsultLead(id) {
  return consultLeads.find(l => l.id === id) || null;
}

// 后台更新：状态迁移 + 分配客户经理 + 备注。校验失败返回原因，不静默写入。
export function updateConsultLead(id, patch = {}, { operator = '运营后台' } = {}) {
  const row = consultLeads.find(l => l.id === id);
  if (!row) return { ok: false, error: '线索不存在' };
  const nextStatus = patch.status == null ? row.status : String(patch.status);
  if (!Object.values(CONSULT_LEAD_STATUS).includes(nextStatus)) return { ok: false, error: '未知状态' };
  if (nextStatus !== row.status) {
    const allowed = CONSULT_LEAD_NEXT[row.status] || [];
    if (!allowed.includes(nextStatus)) return { ok: false, error: `不能从「${consultLeadStatusMeta[row.status]?.label || row.status}」改为「${consultLeadStatusMeta[nextStatus]?.label || nextStatus}」` };
  }
  // 关闭线索原因必填（PRD §6.5）：写入跟进备注，空备注不得关闭。
  if (nextStatus === CONSULT_LEAD_STATUS.CLOSED && row.status !== CONSULT_LEAD_STATUS.CLOSED) {
    const reason = patch.note !== undefined ? String(patch.note || '').trim() : String(row.note || '').trim();
    if (!reason) return { ok: false, error: '关闭线索需填写原因' };
  }
  const before = { status: row.status, managerId: row.managerId };
  if (patch.status != null) row.status = nextStatus;
  if (patch.managerId !== undefined) {
    row.managerId = patch.managerId || null;
  }
  if (patch.note !== undefined) row.note = String(patch.note || '').trim();
  row.updatedAt = formatNow();
  // 线索进入「已联系」时自动补提交时间之后的更新时间；客户经理字段只记 id，名字由 accountManagers 读
  const changes = [];
  if (before.status !== row.status) changes.push(`状态 ${consultLeadStatusMeta[before.status]?.label || before.status} → ${consultLeadStatusMeta[row.status]?.label || row.status}`);
  if (before.managerId !== row.managerId) {
    const m = accountManagers.find(x => x.id === row.managerId);
    changes.push(`归属 ${m ? m.name : '未分配'}`);
  }
  if (patch.note !== undefined) changes.push('更新跟进备注');
  logAudit({
    operator, category: 'lead', action: 'update', target: row.name, targetId: row.id,
    note: changes.length ? changes.join('；') : '更新线索',
  });
  Storage.save();
  return { ok: true, lead: row };
}

export function assignConsultLead(id, managerId, { operator = '运营后台' } = {}) {
  return updateConsultLead(id, { managerId }, { operator });
}

export function submitConsultLead({
  name,
  channel,
  contact,
  dialCode = '',
  projectId = null,
  userId = null,
  source = null,
  email = '',
  message = '',
}) {
  const n = String(name || '').trim();
  const c = String(contact || '').trim();
  if (!n || !c || !CONSULT_CHANNELS.includes(channel)) return null;
  // RWA 落地页（2026-12-14）：电邮选填，但填了就必须是合法地址；留言上限 500 字。
  // 校验在数据层再兜一次底，不依赖页面——直接调函数也不能写进脏线索。
  const mail = String(email || '').trim();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return null;
  const msg = String(message || '').trim().slice(0, 500);
  const isTel = channel === 'phone' || channel === 'whatsapp';
  // 从项目详情进来的留资带项目上下文：客户经理回电第一句就能对上「你问的是哪个」。
  // 存 id + 标题快照——项目下架后 id 查不到，标题仍能说明这条线索问的是什么。
  const project = projectId ? getLiveProjectById(projectId) : null;
  const id = `cl${Date.now()}${Math.floor(Math.random() * 100)}`;
  const src = CONSULT_LEAD_SOURCES.includes(source)
    ? source
    : (project ? 'project' : 'direct');
  const rec = {
    id,
    userId,
    name: n,
    channel,
    contact: c,
    dialCode: isTel ? String(dialCode || '+852') : '',
    projectId: project ? project.id : null,
    projectTitle: project ? project.title : '',
    source: src,
    submittedAt: formatNow(),
    status: 'new',
    managerId: null,
    note: '',
    updatedAt: '',
  };
  if (mail) rec.email = mail;
  if (msg) rec.message = msg;
  // 查詢編號（完成卡回顯）：由线索 id 末 6 位派生，不另设计数器，后台可凭此对单
  if (src === 'rwa') rec.ref = `RWA-${id.slice(-6).toUpperCase()}`;
  consultLeads.unshift(rec);
  Storage.save();
  return rec;
}


// 示意净值序列生成（2026-10-28 基金改版，mock）：确定性伪随机（种子固定，刷新/重渲染不变），
// 首点归一 1.000，末点对齐 sinceInception 口径；上线后由后端真实净值序列替换
function makeNavSeries(seed, sinceInceptionPct, n = 104) {
  let s = seed >>> 0;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const end = 1 + sinceInceptionPct / 100;
  const pts = Array.from({ length: n }, (_, i) => {
    const trend = 1 + (end - 1) * (i / (n - 1));
    const wiggle = i === 0 || i === n - 1 ? 0 : (rand() * 2 - 1) * 0.012;
    return Math.round((trend + wiggle) * 1000) / 1000;
  });
  return pts;
}

// 近端下跌样例（2026-12-15 收益染色）：把序列末 weeks 周折向下，让「近 6 月」区间与
// 卡上迷你曲线染红——涨/跌两个分支的种子都必须有（多状态纪律）。
// 只用于**无持仓**的产品：有持仓产品的尾段参与持仓收益回溯（f2 的微负分支就依赖它），动不得。
function foldNavTailDown(series, weeks, dropPct = 0.03) {
  const pts = series.slice();
  const n = pts.length;
  if (weeks < 2 || n <= weeks + 1) return pts;
  const from = pts[n - weeks - 1];
  const to = from * (1 - dropPct);
  for (let i = n - weeks; i < n; i++) {
    const k = (i - (n - weeks) + 1) / weeks;
    const zigzag = i === n - 1 ? 0 : (i % 2 ? -1 : 1) * from * 0.001; // 轻微锯齿，别画成一条直线
    pts[i] = Math.round((from + (to - from) * k + zigzag) * 1000) / 1000;
  }
  return pts;
}

// 净值序列长度按「成立至今」自动推算（2026-10-28 详情页改版）。navSeries 是周频、末点=当前，
// 长度必须与 inceptionDate 自洽，否则详情页的日期轴会把曲线画到成立之前——
// 实测 f3 成立 2025-06 却用了默认 104 周（≈2 年），轴首点落到 2024-10，凭空多出 8 个月。
function weeksSince(ym) {
  const [y, m] = String(ym).split('-').map(Number);
  const start = new Date(y, (m || 1) - 1, 1);
  return Math.max(2, Math.round((Date.now() - start.getTime()) / (7 * 86400000)));
}

// 基金产品的**封闭枚举**（2026-10-28）：后台下拉、数据层校验、APP 展示共用一份。
// 为什么一定要收敛：这些值在 APP 端都过一次 t()，而字典只能为「写死的那几个值」提供译文——
// 自由文本框里多打一个字（「中高风险 」）或换一种说法，英文界面就会整块回退成中文，
// 而且没有任何报错。枚举是**白名单**，不是建议名单。
export const FUND_OPTIONS = {
  // 来源（2026-12-10）：只做自营私募，代销入口关闭；保留 external 历史值只为旧快照可读。
  sources: ['self'],
  // 货币市场（2026-12-06）：闲置资金的停泊产品，T+0 确认，与私募产品同列但条款完全不同
  types: ['另类投资', '权益投资', '固定收益', '多策略', '货币市场'],
  // 风险阶梯：APP 只对「高风险」着色，其余为普通文字，档位顺序即风险从低到高
  riskLevels: ['低风险', '中低风险', '中风险', '中高风险', '高风险'],
  returnLabels: ['目标回报', '预期年化'],
  // 收益口径只有两种，都不代表实际收益；「保证」在任何辖区都属于受监管表述，填之前需合规确认
  returnNotes: ['非保证', '保证'],
  redemptionModes: ['manual', 'auto'],
  // 开放日：枚举存 key，文案在页面里拼（与 dealing.openFrequency 同源）
  // daily = 每个营业日（货基）；monthly-end = 每月最后一个营业日（月度开放 FOF）
  openFrequencies: ['daily', 'monthly-end', 'quarterly-start', 'quarterly-end', 'semi-annual-start'],
  docTypes: ['kfs', 'ppm', 'other'],
  // 产品三态（2026-10-29）：草稿只在后台可见；发布后投资人才看得到；下架保留历史但不进列表。
  // 此前用 status + openForSubscription 两个字段表达同一件事，收敛成单一事实源。
  statuses: ['draft', 'open', 'closed'],
  // 净值披露频率：私募自营多为周频，代销第三方常见月频。日期轴与录入间隔校验都按它走，
  // 不参数化的话月频产品的三个月会被标成三周（图上日期全是错的）。
  cadences: ['weekly', 'monthly'],
  // 计价币种（2026-11-03 多币种闭环）：币种封闭，一只基金只收一种币。
  // CNH 暂不开放（无收款账户、无产品），加进来之前先确认冲提两端都有落点。
  currencies: ['HKD', 'USD'],
};

export const funds = [
  {
    id: 'f1',
    name: 'AIDC 基金',
    source: 'self',
    returnLabel: '目标回报',
    returnValue: '8-10%',
    returnSort: 8,   // 排序用数值下界：目标回报/预期年化取下限，展示仍用 returnValue
    returnNote: '非保证',
    type: '另类投资',
    riskLevel: '中高风险',
    minInvestment: 1000000,
    status: 'open',
    currency: ['HKD'],   // 首期仅港币（2026-10-28）：没有任何 USD/CNH 的申购/持仓路径
    redemptionDays: 15,      // 赎回到账 T+n 的 n
    redemptionMode: 'manual',   // 处理方式：manual 人工处理 / auto 自动处理
    lockMonths: 24,        // 锁定期（月）——唯一事实源；「24个月」由页面用 i18n 模板生成
    termMonths: 36,        // 存续期（月）
    inceptionDate: '2024-06',
    fundSizeYi: 2.4,        // 规模（亿港元）——展示文案按语言生成
    // 序列长度随成立日推算（种子持仓 26 个月前需落在序列内，故不再写死 120）
    navSeries: makeNavSeries(101, 15.3, weeksSince('2024-06')),
    // lastNavDate = 最后一条净值的实际披露日，净值走势图的日期轴以它为末点。
    // 取「一周前」而不是今天：周频净值的常态是「本周净值下周才披露」，
    // 且若末点是今天，后台第一次追加净值就必然要求「日期晚于今天」= 永远录不进去。
    navMeta: { cadence: 'weekly', currency: 'HKD', lastNavDate: weeksAgoDate(1) },
    economics: { managementFeePct: 1.5, performanceFeePct: 20 },
    dealing: { openFrequency: 'quarterly-end', confirmDays: 3, redemptionNoticeDays: 30 },
    // 只列 KFS + PPM：认购表格与本平台的线上申购流程冲突（纸质表格会让投资人以为要线下签）
    fundDocuments: [
      { name: '产品资料概要', type: 'kfs', url: null, assetId: 'doc-f1-kfs' },
      { name: '要约备忘录（PPM）', type: 'ppm', url: null, assetId: 'doc-f1-ppm' },
    ],
    description: '聚焦人工智能、数据中心及算力基础设施等 AI 产业链投资机会，主动管理并围绕 AI 产业链配置。',
    riskDisclosureRef: 'risk-disclosure',
    documents: [
      { name: '风险披露声明及免责声明', type: 'risk-disclosure' },
      { name: 'HIGHBLOCK 用户协议', type: 'terms-of-use' },
      { name: '隐私政策', type: 'privacy-policy' },
    ],
  },
  {
    id: 'f2',
    name: '美股 IPO 配置基金',
    source: 'self',
    returnLabel: '目标回报',
    returnValue: '10%+',
    returnSort: 10,   // 排序用数值下界：目标回报/预期年化取下限，展示仍用 returnValue
    returnNote: '非保证',
    type: '权益投资',
    riskLevel: '高风险',
    minInvestment: 2000000,
    status: 'open',
    currency: ['HKD'],   // 首期仅港币（2026-10-28）：没有任何 USD/CNH 的申购/持仓路径
    redemptionDays: 20,      // 赎回到账 T+n 的 n
    redemptionMode: 'manual',   // 处理方式：manual 人工处理 / auto 自动处理
    lockMonths: 12,        // 锁定期（月）——唯一事实源；「12个月」由页面用 i18n 模板生成
    termMonths: 24,        // 存续期（月）
    inceptionDate: '2024-09',
    fundSizeYi: 3.8,
    navSeries: makeNavSeries(202, 11.2, weeksSince('2024-09')),
    navMeta: { cadence: 'weekly', currency: 'HKD', lastNavDate: weeksAgoDate(1) },
    economics: { managementFeePct: 2, performanceFeePct: 20 },
    dealing: { openFrequency: 'semi-annual-start', confirmDays: 3, redemptionNoticeDays: 45 },
    // 只列 KFS + PPM：认购表格与本平台的线上申购流程冲突（纸质表格会让投资人以为要线下签）
    fundDocuments: [
      { name: '产品资料概要', type: 'kfs', url: null },
      { name: '要约备忘录（PPM）', type: 'ppm', url: null },
    ],
    description: '通过合规渠道参与美股 IPO 一级配置与优先配售，分散打新；具体安排以基金文件及客户经理沟通为准。',
    riskDisclosureRef: 'risk-disclosure',
    documents: [
      { name: '风险披露声明及免责声明', type: 'risk-disclosure' },
      { name: 'HIGHBLOCK 用户协议', type: 'terms-of-use' },
      { name: '隐私政策', type: 'privacy-policy' },
    ],
  },
  {
    // 美元份额（2026-11-03 多币种闭环，产品规则：币种封闭，不做换汇）：
    // 以独立基金实体承载，而不是同一基金的 share class —— 现有引擎是「一只基金一条净值」，
    // 独立实体不需要改 latestNav/估值链路；share class 需要每币种净值，二期再升级。
    id: 'f1-usd',
    name: 'AIDC 基金（美元份额）',
    shareClassOf: 'f1',   // 份额类别：详情页展示母基金与份额币种；净值、起投与费率仍独立
    source: 'self',
    returnLabel: '目标回报',
    returnValue: '8-10%',
    returnSort: 8,   // 排序用数值下界：目标回报/预期年化取下限，展示仍用 returnValue
    returnNote: '非保证',
    type: '另类投资',
    riskLevel: '中高风险',
    minInvestment: 130000,
    status: 'open',
    currency: ['USD'],
    redemptionDays: 15,
    redemptionMode: 'manual',
    lockMonths: 24,
    termMonths: 36,
    inceptionDate: '2024-06',
    fundSizeYi: 0,   // 份额类别不单独披露规模；基金规模属 HKD 主份额，避免在美元页显示 HK$
    navSeries: makeNavSeries(211, 8.6, weeksSince('2024-06')),
    navMeta: { cadence: 'weekly', currency: 'USD', lastNavDate: weeksAgoDate(1) },
    economics: { managementFeePct: 1.5, performanceFeePct: 20 },
    dealing: { openFrequency: 'quarterly-end', confirmDays: 3, redemptionNoticeDays: 30 },
    fundDocuments: [
      { name: '产品资料概要', type: 'kfs', url: null },
      { name: '要约备忘录（PPM）', type: 'ppm', url: null },
    ],
    description: 'AIDC 基金的美元计价份额，聚焦人工智能、数据中心及算力基础设施等 AI 产业链投资机会；仅接受美元资金申购，不与其他币种互转。',
    riskDisclosureRef: 'risk-disclosure',
    documents: [
      { name: '风险披露声明及免责声明', type: 'risk-disclosure' },
      { name: 'HIGHBLOCK 用户协议', type: 'terms-of-use' },
      { name: '隐私政策', type: 'privacy-policy' },
    ],
  },
  {
    // 货币市场基金（2026-12-06）：闲置资金的默认停泊处，也是「自动扫入」的唯一标的。
    // T+0 由 dealing.instantConfirm / instantRedeem 驱动：下单即确认、赎回即回款，
    // 否则自动扫入会把可用现金冻成一张待运营确认的单，反而不像现金。
    id: 'f7',
    name: '货币市场基金',
    source: 'self',
    returnLabel: '预期年化',
    returnValue: '3.6-4.0%',
    returnSort: 3.6,   // 排序用数值下界：目标回报/预期年化取下限，展示仍用 returnValue
    returnNote: '非保证',
    type: '货币市场',
    riskLevel: '低风险',
    minInvestment: 10000,
    stepInvestment: 1000,
    minRedemption: 0,
    status: 'open',
    currency: ['HKD'],
    redemptionDays: 0,
    redemptionMode: 'auto',
    lockMonths: 0,
    termMonths: 0,      // 无固定存续期：开放式产品
    inceptionDate: '2024-06',
    fundSizeYi: 8.6,
    navSeries: makeNavSeries(707, 6.4, weeksSince('2024-06')),
    navMeta: { cadence: 'weekly', currency: 'HKD', lastNavDate: weeksAgoDate(1) },
    economics: { managementFeePct: 0.15, performanceFeePct: 0 },
    dealing: {
      openFrequency: 'daily', confirmDays: 0, redemptionNoticeDays: 0,
      instantConfirm: true, instantRedeem: true,
    },
    fundDocuments: [
      { name: '产品资料概要', type: 'kfs', url: null },
      { name: '要约备忘录（PPM）', type: 'ppm', url: null },
    ],
    description: '主要投资于短期存款、存款证及高流动性货币市场工具；以本金稳定与流动性为先，收益按净值体现，不另计利息。',
    riskDisclosureRef: 'risk-disclosure',
    documents: [
      { name: '风险披露声明及免责声明', type: 'risk-disclosure' },
      { name: 'HIGHBLOCK 用户协议', type: 'terms-of-use' },
      { name: '隐私政策', type: 'privacy-policy' },
    ],
  },
  {
    // 多策略 FOF（2026-12-06）：新增自营产品，不改造现有 f4 环球多策略（代销）。
    // 月度开放 + 6 个月锁定：非开放日赎回由页面提示顺延，数据层仍按锁定期门控，不新增状态机。
    id: 'f8',
    name: '多策略 FOF',
    source: 'self',
    returnLabel: '目标回报',
    returnValue: '8-10%',
    returnSort: 8,   // 排序用数值下界：目标回报/预期年化取下限，展示仍用 returnValue
    returnNote: '非保证',
    type: '多策略',
    riskLevel: '中风险',
    minInvestment: 500000,
    stepInvestment: 100000,
    minRedemption: 10000,
    status: 'open',
    currency: ['HKD'],
    redemptionDays: 7,
    redemptionMode: 'manual',
    lockMonths: 6,
    termMonths: 0,      // 开放式：月度申赎，无固定存续期
    inceptionDate: '2024-11',
    fundSizeYi: 1.6,
    // 近端下跌样例（2026-12-15 收益染色）：末 15 周折向下 → 近 6 月区间与卡上迷你曲线染红，
    // 成立以来仍为正。选 f8 因为它无持仓种子，改尾段不破坏任何回溯依赖（f1/f2/f7 都有）。
    navSeries: foldNavTailDown(makeNavSeries(808, 9.6, weeksSince('2024-11')), 15),
    navMeta: { cadence: 'weekly', currency: 'HKD', lastNavDate: weeksAgoDate(1) },
    economics: { managementFeePct: 1.2, performanceFeePct: 15 },
    dealing: { openFrequency: 'monthly-end', confirmDays: 3, redemptionNoticeDays: 10 },
    fundDocuments: [
      { name: '产品资料概要', type: 'kfs', url: null },
      { name: '要约备忘录（PPM）', type: 'ppm', url: null },
    ],
    description: '配置于股票多空、事件驱动、宏观与相对价值等多策略子基金；由管理人挑选并动态调整子基金权重，控制单一策略与单一管理人的集中度，按月度开放申赎。',
    riskDisclosureRef: 'risk-disclosure',
    documents: [
      { name: '风险披露声明及免责声明', type: 'risk-disclosure' },
      { name: 'HIGHBLOCK 用户协议', type: 'terms-of-use' },
      { name: '隐私政策', type: 'privacy-policy' },
    ],
  },
];

// Term Sheet 种子值（2026-11-13 会议 + Jackson 模板对齐）：集中注入而非逐只内联，
// 每只产品的条款值集中一处可读。只填各产品有真实来源的值。
// stepInvestment/minRedemption 按基金本币计（f1-usd 即 USD），与净值/持仓记账币种一致。
const TERM_SHEET_SEEDS = {
  f1: {
    // 2026-11-13 详情页文案压缩：条款值由后台手动配置，行内长句收成短语（展示层唯一事实源仍是本文件）
    stepInvestment: 100000,
    minRedemption: 10000,
  },
  f2: {
    stepInvestment: 100000,
    minRedemption: 10000,
  },

};
funds.forEach((f) => { Object.assign(f, TERM_SHEET_SEEDS[f.id] || {}); });

// 主要风险（2026-12-14）：法务定稿前先 mock，按基金而不是按产品类型生成。
// 内容模型是 { zh, en }，页面用 contentText() 取；法务提供后只改这里，不动 JSX。
const FUND_RISK_POINTS = {
  f1: [
    { zh: '流動性風險：鎖定期內不可贖回；提前退出須管理人書面同意。', en: 'Liquidity risk: units cannot be redeemed during the lock-up; early exit requires the manager’s written consent.' },
    { zh: '集中度風險：組合集中於 AI、數據中心及算力相關資產，行業波動會放大淨值波動。', en: 'Concentration risk: the portfolio is concentrated in AI, data centre and compute assets; sector volatility may amplify NAV swings.' },
    { zh: '估值風險：非上市資產按管理人估值，處置價可能與估值不同。', en: 'Valuation risk: unlisted assets are valued by the manager; disposal prices may differ.' },
  ],
  f2: [
    { zh: '流動性風險：鎖定期內不可贖回；提前退出須管理人書面同意。', en: 'Liquidity risk: units cannot be redeemed during the lock-up; early exit requires the manager’s written consent.' },
    { zh: '配售風險：IPO 配售份額可能不足或無法獲配，資金安排需留出彈性。', en: 'Allocation risk: IPO allocations may be limited or unavailable; investors should keep flexibility in funding.' },
    { zh: '市場風險：新股與 Pre-IPO 資產價格波動較大，二級市場表現可能低於認購價。', en: 'Market risk: new-listing and pre-IPO assets can be volatile; secondary-market performance may fall below the subscription price.' },
  ],
  'f1-usd': [
    { zh: '流動性風險：鎖定期內不可贖回；提前退出須管理人書面同意。', en: 'Liquidity risk: units cannot be redeemed during the lock-up; early exit requires the manager’s written consent.' },
    { zh: '集中度風險：組合集中於 AI、數據中心及算力相關資產，行業波動會放大淨值波動。', en: 'Concentration risk: the portfolio is concentrated in AI, data centre and compute assets; sector volatility may amplify NAV swings.' },
    { zh: '匯率風險：美元份額以美元計價，港幣投資者承受美元兌港幣匯率波動。', en: 'Currency risk: the USD class is denominated in USD; HKD investors are exposed to USD/HKD fluctuations.' },
  ],
  f7: [
    { zh: '市場風險：收益隨短期利率變化，不保證本金。', en: 'Market risk: yield moves with short-term interest rates; capital is not guaranteed.' },
    { zh: '信用風險：存款及存款證發行人違約可能影響本金。', en: 'Credit risk: default by deposit or certificate-of-deposit issuers may affect capital.' },
    { zh: '流動性風險：T+0 贖回，流動性較高，但不相等於銀行存款。', en: 'Liquidity risk: T+0 redemption offers high liquidity but is not equivalent to a bank deposit.' },
  ],
  f8: [
    { zh: '流動性風險：鎖定期內不可贖回；提前退出須管理人書面同意。', en: 'Liquidity risk: units cannot be redeemed during the lock-up; early exit requires the manager’s written consent.' },
    { zh: '子基金集中度風險：組合配置於多策略子基金，單一策略或管理人的表現會影響整體。', en: 'Sub-fund concentration risk: the portfolio allocates to multi-strategy sub-funds; a single strategy or manager can affect overall performance.' },
    { zh: '底層流動性風險：子基金可能設有贖回限制，極端市況下變現與估值可能延遲。', en: 'Underlying liquidity risk: sub-funds may impose redemption limits; realisation and valuation may be delayed in stressed markets.' },
  ],
};
funds.forEach((f) => { f.riskPoints = FUND_RISK_POINTS[f.id] || []; });

// 区间收益（2026-10-28）：与 NavChart 完全同口径（切片首尾 last/first-1），
// m6=近6月(26点) y1=近1年(52点) all=成立以来(全序列)——业绩网格与净值图共用，杜绝两处各算各的
export function fundRangeReturns(navSeries) {
  const series = Array.isArray(navSeries) ? navSeries : [];
  // 少于两个点没有「区间收益」可言：自己除自己会算出 +0.0%，那是假数据不是空态
  // （新建产品只有一条成立日净值时，三个区间会全部显示「+0.0%」，看起来像真业绩）。
  const fmt = (pts) => {
    if (!pts || pts.length < 2) return '—';
    const v = pts[pts.length - 1] / pts[0] - 1;
    const r = (v * 100).toFixed(1);
    return `${r >= 0 ? '+' : ''}${r}%`;
  };
  return {
    m6: fmt(series.slice(-26)),
    y1: fmt(series.slice(-52)),
    all: fmt(series),
  };
}

// 基金收款账户（后台配置，APP 仅展示）
export const fundBankAccounts = [
  {
    id: 'fba1',
    fundId: 'f1',
    currency: 'HKD',
    bankName: '汇丰银行',
    accountName: 'HighBlock Securities Limited',
    accountNo: 'XXX-XXXXXX-XXX',
    swiftCode: 'HSBCHKHHXXX',
    branch: '香港',
    note: '汇款时请备注：投资人编号 + 基金名称',
  },
  {
    id: 'fba2',
    fundId: 'f1',
    currency: 'USD',
    bankName: '汇丰银行',
    accountName: 'HighBlock Securities Limited',
    accountNo: 'XXX-XXXXXX-XXX',
    swiftCode: 'HSBCHKHHXXX',
    branch: '香港',
    note: '汇款时请备注：投资人编号 + 基金名称',
  },
  {
    id: 'fba3',
    fundId: 'f1',
    currency: 'CNH',
    bankName: '中国银行（香港）',
    accountName: 'HighBlock Securities Limited',
    accountNo: 'XXX-XXXXXX-XXX',
    swiftCode: 'BKCHHKHHXXX',
    branch: '香港',
    note: '汇款时请备注：投资人编号 + 基金名称',
  },
];

// ========== 基金交易（2026-10-28 基金一期闭环） ==========
// 单据命名 fundOrders（申购/赎回统一），刻意不叫 fundSubscriptions——项目侧的 subscriptions 是
// 「问卷记录」不是交易，同名会误导下一个接手的人（2026-10-28 对抗性审查结论）。
// 资金模型：余额申购 → 后台人工确认 → 份额入账 + 逐笔结单；冻结不落 wallet.frozen，
// 按「待确认申购单金额」实时派生（single source of truth）。
/* 费率口径（2026-11-19 反转定版）：认购无费，赎回才扣费。
   费率跟单存储（下单时快照到 order.feeRate），配置只影响新单。
   2026-11-20 配置化：后台「系统配置」可改（updateFundFeeConfig，sensitive 仅 super）。
   2026-12-14 基金级覆盖：基金可在 economics.redeemFeePct 里填赎回费率（百分比，0=免赎回费），
   留空回落到平台默认。展示与账务统一走 fundFeeRates(fund)，禁止再直接读 FUND_FEE_RATE。 */
export const fundFeeConfig = { subscribe: 0, redeem: 0.01 };
export const FUND_FEE_RATE = fundFeeConfig; // 平台默认值；历史 import 仍可用，但新代码用 fundFeeRates

// 一只基金实际生效的费率（小数：0.01 = 1%）。
// economics.redeemFeePct 存百分数（0.5 = 0.5%），与后台表单口径一致；空值 = 用平台默认。
export function fundFeeRates(fund) {
  const raw = fund?.economics?.redeemFeePct;
  const hasOverride = raw !== null && raw !== undefined && raw !== '' && Number.isFinite(Number(raw));
  const redeem = hasOverride
    ? Math.min(1, Math.max(0, Number(raw) / 100))
    : fundFeeConfig.redeem;
  return { subscribe: fundFeeConfig.subscribe, redeem };
}

// 后台改基金申赎费率（改费率只影响新单，历史单已按 order.feeRate 快照）
export function updateFundFeeConfig({ subscribe, redeem }, operator = '') {
  const sub = Number(subscribe);
  const red = Number(redeem);
  if (![sub, red].every(n => Number.isFinite(n) && n >= 0)) return { ok: false, error: '费率需为不小于 0 的数字' };
  if (sub > 10 || red > 10) return { ok: false, error: '费率需在 0~10 之间（百分数）' };
  fundFeeConfig.subscribe = sub / 100;   // 表单收百分数，存储为小数（与 FUND_FEE_RATE 既有口径一致）
  fundFeeConfig.redeem = red / 100;
  logAudit({ operator, category: 'config', action: 'update', target: '基金申赎费率配置', targetId: '', note: `认购 ${sub}% / 赎回 ${red}%` });
  Storage.save();
  return { ok: true };
}

export const FUND_ORDER_STATUS = {
  PENDING: 'pending_confirm',
  CONFIRMED: 'confirmed',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};

export const fundOrders = [];
export const fundHoldings = [];
// 基金结单（逐笔 + 月结单）
export const fundStatements = [];

// 净值取点：navSeries 为周频序列（末点 = 当前），weeksAgo 用于「历史确认单」回溯成本净值。
// 收益 = 末点 / 确认时净值 - 1，因此确认单必须记住当时的 nav，不能只存份额（否则收益恒 0）。
export function navWeeksAgo(fund, weeks) {
  const s = fund?.navSeries || [];
  if (!s.length) return 1;
  const i = Math.max(0, s.length - 1 - Math.max(0, weeks || 0));
  return s[i];
}

export function latestNav(fund) {
  return navWeeksAgo(fund, 0);
}

/* ---- 按结算日回算（2026-11-25） ----
   日结单是对某一自然日的快照，历史日必须用「那天已知」的数据。
   此前只有委托部分做了回算，基金部分仍读 getFundPortfolio（今天的份额与净值），
   于是 11-11 的单上印着 11-18 的净值——同一份 bug 只修了一半。 */
function shiftDayStr(date, delta) {
  const t = new Date(`${String(date).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(t.getTime())) return String(date).slice(0, 10);
  t.setDate(t.getDate() + delta);
  const p = n => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

// 净值档位 + 该档对应的公布日。navSeries 是周期序列（周频/月频），末点锚在 lastNavDate。
export function navPointAsOf(fund, date) {
  const last = String(fund?.navMeta?.lastNavDate || '').slice(0, 10);
  const d = String(date || '').slice(0, 10);
  if (!last || !d) return { nav: latestNav(fund), navDate: last };
  const days = Math.floor((new Date(`${last}T00:00:00`) - new Date(`${d}T00:00:00`)) / 86400000);
  if (!Number.isFinite(days) || days <= 0) return { nav: latestNav(fund), navDate: last };
  const step = fund?.navMeta?.cadence === 'monthly' ? 30 : 7;
  const k = Math.ceil(days / step);
  return { nav: navWeeksAgo(fund, k), navDate: shiftDayStr(last, -k * step) };
}

export function navAsOf(fund, date) {
  return navPointAsOf(fund, date).nav;
}

// 某只基金在结算日收盘时的份额：以已确认的申购/赎回单为准（份额是计数，按笔累加）。
export function fundSharesAsOf(userId, fundId, date) {
  const d = String(date).slice(0, 10);
  return fundStatements
    .filter(s => s.userId === userId && s.fundId === fundId && dayOf(s.confirmedAt || s.date) <= d)
    .reduce((n, s) => n + (s.tradeType === '赎回' ? -1 : 1) * (Number(s.shares) || 0), 0);
}

/* 与 getFundPortfolio 同形的「结算日组合」。
   在途/冻结只在结算日 = 今天时给出：历史日的在途状态无法还原，编一个出来就是假数据。 */
export function fundPortfolioAsOf(userId = currentUser.id, date = todayStr()) {
  const d = String(date).slice(0, 10);
  const isToday = d === todayStr();
  const ids = Array.from(new Set([
    ...fundHoldings.filter(h => h.userId === userId).map(h => h.fundId),
    ...fundStatements.filter(s => s.userId === userId).map(s => s.fundId),
  ]));
  const rows = ids.map(id => {
    const fund = funds.find(f => f.id === id);
    const holding = fundHoldings.find(h => h.userId === userId && h.fundId === id);
    const shares = Math.round(Math.max(0, fundSharesAsOf(userId, id, d)) * 10000) / 10000;
    if (!fund || shares <= 0) return null;
    const { nav } = navPointAsOf(fund, d);
    const currency = holding?.currency || (Array.isArray(fund.currency) ? fund.currency[0] : fund.currency) || 'HKD';
    return {
      fundId: id,
      fundName: holding?.fundName || fund.name,
      currency,
      shares,
      frozenShares: isToday ? (holding?.frozenShares || 0) : 0,
      costAmount: 0,
      realizedPnl: 0,
      nav,
      // 行级先落到币种最小单位（2026-12-14）：市值 = 份额 × 3 位净值，原样保留浮点会让
      // 明细四舍五入后求和与合计差一分（实测 7,614,892.26 vs 显示 7,614,892.27）。
      marketValue: roundToMinor(shares * nav, currency),
    };
  }).filter(Boolean);
  // 钱包是单实例演示账户（wallet 本身没有 userId 维度，见 walletAccountOf 上方护栏说明）。
  // 没有钱包归属的用户不印现金行——否则 u20 的日结单会印出 u1 的 1,017 万。
  const ownsWallet = userId === 'u1';
  const cash = (ownsWallet ? ['HKD', 'USD', 'CNH'] : []).map(cur => {
    const balance = walletBalanceAsOf(cur, d);
    const frozen = isToday ? (getFundFrozen(userId, cur) + getWithdrawFrozen(userId, cur)) : 0;
    return { currency: cur, balance, frozen, available: Math.max(0, balance - frozen) };
  });
  const availableHKD = cash.reduce((s, c) => s + convertToHKD(c.available, c.currency), 0);
  const frozenHKD = cash.reduce((s, c) => s + convertToHKD(c.frozen, c.currency), 0);
  const marketValueHKD = roundToMinor(
    rows.reduce((s, r) => s + roundToMinor(convertToHKD(r.marketValue, r.currency), 'HKD'), 0),
    'HKD',
  );
  return {
    rows,
    cash,
    availableHKD,
    frozenHKD,
    cashHKD: availableHKD + frozenHKD,
    marketValueHKD,
    totalHKD: availableHKD + frozenHKD + marketValueHKD,
  };
}

/* 月份文案（2026-10-28）：锁定期 / 存续期在数据里只有数字，
   「24个月」由这里按语言生成。此前是 data.js 里手填的字符串，中英文各存一份、
   且与数字并存两套事实——后台只要改数字不改文案，页面就会显示改之前的期限。 */
/* 赎回到账文案（2026-10-28）：数据里只有天数 + 处理方式，「T+15（人工处理）」由这里生成。
   与「月份」同一个道理——文案写进数据，就会有一份对的文案配着一份错的天数。 */
export function fundRedemptionLabel(days, mode, t) {
  const n = Number(days);
  if (!Number.isFinite(n) || n < 0) return '-';
  return t(mode === 'auto' ? 'T+{}（自动处理）' : 'T+{}（人工处理）').replace('{}', n);
}

/* 基金规模：数据里只存「亿港元」的数字，文案按语言生成（中文「HK$ 2.4亿」/ 英文「HK$240M」）。
   存字符串的话，每新增一个规模都要在字典里补一条英文，否则英文界面悄悄回退成中文。 */
export function formatFundSize(yi, lang) {
  const n = Number(yi);
  if (!Number.isFinite(n) || n <= 0) return '-';
  const v = Math.round(n * 100) / 100;
  if (lang === 'en') return `HK$${v * 100}M`;
  return `HK$ ${v}${lang === 'zh-HK' ? '億' : '亿'}`;
}

export function fundMonthsLabel(months, t, zeroText = '-') {
  const n = Number(months);
  // 0 = 无锁定 / 无固定期限（2026-12-06 货基）：显示 '-' 会被读成「未披露」，不是「没有」
  if (Number.isFinite(n) && n <= 0 && zeroText !== '-') return zeroText;
  if (!Number.isFinite(n) || n <= 0) return '-';
  return t('{} 个月').replace('{}', n);
}

// ========== 基金产品维护（2026-10-28 · 后台「基金产品管理」） ==========
// 分工：产品 = 条款与展示口径（可改）；净值 = 只追加（可改会破坏已确认单据的对账）。
// 单据里记的 nav 是成交快照，所以**改产品、追加净值都不会回头改历史单据**。

// 可改字段白名单：id / navSeries / 状态类字段不接受 patch，
// 否则后台一个手滑就能把「净值序列」或「产品 id」覆盖掉（id 是持仓的外键）。
const FUND_EDITABLE_KEYS = [
  'name', 'type', 'riskLevel', 'description',
  'returnLabel', 'returnValue', 'returnNote', 'minInvestment',
  'lockMonths', 'termMonths',
  'inceptionDate', 'fundSizeYi', 'redemptionDays', 'redemptionMode',
  'stepInvestment', 'minRedemption',
  'shareClassOf',
];
// currency 刻意不在这里（2026-11-03）：净值序列、起投额、已成交订单与持仓全部按创建时的币种记账，
// 改币种等于把历史净值换了个单位，已发出的结单会与系统对不上。需要另一种币就走「新建一只份额实体」，
// 与净值频率（cadence）同一条规则：创建时定版，之后只读。

const FUND_MONTH_KEYS = ['lockMonths', 'termMonths'];

// 审计日志用的中文标签（不写内部字段名）
const FUND_FIELD_LABELS = {
  name: '名称', source: '来源', type: '类型', riskLevel: '风险等级',
  description: '产品介绍与投资策略',
  returnLabel: '收益标签', returnValue: '收益数值', returnNote: '收益口径',
  status: '产品状态', currency: '计价币种',
  minInvestment: '起投额', lockMonths: '锁定期', termMonths: '存续期',
  inceptionDate: '成立时间', fundSizeYi: '基金规模',
  redemptionDays: '赎回到账天数', redemptionMode: '到账处理方式',
  stepInvestment: '追加门槛', minRedemption: '最低赎回',
  shareClassOf: '母基金',
  economics: '费率', dealing: '交易条款', fundDocuments: '发售文件',
};
const NESTED_FIELD_LABELS = {
  managementFeePct: '管理费', performanceFeePct: '表现费', redeemFeePct: '赎回费率',
  openFrequency: '开放日', confirmDays: '确认时效', redemptionNoticeDays: '赎回通知期',
};

function formatFundValue(key, v) {
  if (key === 'source') return v === 'self' ? '自营' : '代销';
  if (key === 'redemptionMode') return v === 'auto' ? '自动处理' : '人工处理';
  if (key === 'fundSizeYi') return `${v} 亿港元`;
  if (key === 'redemptionDays') return `T+${v}`;
  if (key === 'riskPoints') return `${Array.isArray(v) ? v.length : 0} 条`;
  if (FUND_MONTH_KEYS.includes(key)) return `${v} 个月`;
  if (v === null || v === undefined || v === '') return '空';
  return String(v);
}

function fundHoldingCount(fundId) {
  return fundHoldings.filter(h => h.fundId === fundId && Number(h.shares) > 0).length;
}

// ========== 新建 / 发布 / 删除（2026-10-29 · 后台「基金产品管理」补全增删改）==========
//
// 一条来自本轮审查的约束：**「删除」与「快照只叠加不重建」是两套互斥规则**。
// 若 load 只按 id 覆盖、代码里有而快照里没有就「保持代码默认」，那么删掉一只种子产品后，
// 下次刷新它会原样复活。反过来把集合改成「以快照为准」又违反项目常驻规则（代码新增的条目会被旧快照抹掉）。
// 唯一同时满足两者的做法是**墓碑**：快照里显式记住删过谁，合并照旧、最后再按墓碑过滤。

// 删过的产品 id（持久化在快照里；演示重置会随 localStorage 一起清空）
export const deletedFundIds = new Set();

// 新建产品的底：只给结构性默认值。业务事实（名称/描述/收益数值）没有合理默认，
// 由 createFundProduct 单独做必填校验——编一个默认名称比报错危险得多。
export const FUND_DEFAULTS = {
  source: 'self',
  type: '另类投资',
  riskLevel: '中风险',
  returnLabel: '目标回报',
  returnValue: '',
  returnNote: '非保证',
  minInvestment: 1000000,
  // 追加申购门槛（2026-11-13 会议口径）：首笔看 minInvestment（产品条款），
  // 有本基金持仓后追加只须 stepInvestment 且须为其整数倍——「首次最低100万，后续每次以10万为单位递增」
  stepInvestment: 100000,
  // 最低赎回金额（2026-11-13 Term Sheet 模板条款「最低为相当于 10,000」）：
  // 按「本单预估赎回金额」判定，全额赎回豁免（否则小额持仓会被永久困死）
  minRedemption: 10000,
  shareClassOf: null,
  riskPoints: [],
  status: 'draft',
  currency: ['HKD'],
  redemptionDays: 15,
  redemptionMode: 'manual',
  lockMonths: 12,
  termMonths: 24,
  inceptionDate: null,
  fundSizeYi: null,
  navSeries: [],
  navMeta: { cadence: 'weekly', currency: 'HKD', lastNavDate: null },
  economics: { managementFeePct: null, performanceFeePct: null, redeemFeePct: null },
  dealing: { openFrequency: null, confirmDays: null, redemptionNoticeDays: null },
  fundDocuments: [],
  description: '',
  riskDisclosureRef: 'risk-disclosure',
  documents: [
    { name: '风险披露声明及免责声明', type: 'risk-disclosure' },
    { name: 'HIGHBLOCK 用户协议', type: 'terms-of-use' },
    { name: '隐私政策', type: 'privacy-policy' },
  ],
};

// 新建时接受的白名单。status 不在内——新建一律草稿，发布是独立动作（见 publishFundProduct）。
const FUND_CREATE_KEYS = [
  'name', 'type', 'riskLevel', 'description',
  'returnLabel', 'returnValue', 'returnNote', 'minInvestment', 'currency',
  'lockMonths', 'termMonths',
  'inceptionDate', 'fundSizeYi', 'redemptionDays', 'redemptionMode',
  'stepInvestment', 'minRedemption',
  'shareClassOf',
];

// 发布前必须非空的业务事实（净值单独校验）
const FUND_REQUIRED_FOR_PUBLISH = [
  ['name', '基金名称'], ['description', '产品介绍与投资策略'],
  ['returnValue', '收益数值'],
];

// 单字段校验：update（增量）与 create（全量）共用同一套规则。
// 不共用整段流程——update 是增量、create 是全量，硬塞进一个函数会长满 if (isCreate)，
// 而两套规则各写一遍则必然有一天漂移（这正是本轮反复收敛的那类问题）。
function normalizeFundField(key, value) {
  switch (key) {
    case 'name': {
      const v = String(value ?? '').trim();
      if (!v) return { ok: false, error: '基金名称不能为空' };
      return { ok: true, value: v };
    }
    case 'description':
    case 'returnValue':
      return { ok: true, value: String(value ?? '').trim() };
    case 'lockMonths':
    case 'termMonths': {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 0 || n > 600) return { ok: false, error: '月数须为 0~600 的整数' };
      return { ok: true, value: n };
    }
    case 'minInvestment': {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return { ok: false, error: '起投额须为大于 0 的数字' };
      return { ok: true, value: Math.round(n) };
    }
    case 'stepInvestment':
    case 'minRedemption': {
      if (value === null || value === undefined || value === '') return { ok: true, value: 0 };
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) return { ok: false, error: `${FUND_FIELD_LABELS[key]}须为不小于 0 的数字` };
      return { ok: true, value: Math.round(n) };
    }
    case 'shareClassOf':
      return { ok: true, value: String(value ?? '').trim() };
    case 'currency': {
      // 存成数组与 mock 的 funds[].currency 同构（UI 用 join 展示），只允许单币种。
      const v = String(value ?? '').toUpperCase();
      if (!FUND_OPTIONS.currencies.includes(v)) {
        return { ok: false, error: `计价币种只能是 ${FUND_OPTIONS.currencies.join(' / ')}` };
      }
      return { ok: true, value: [v] };
    }
    case 'inceptionDate': {
      const v = String(value ?? '').trim();
      if (v && !/^\d{4}-\d{2}$/.test(v)) return { ok: false, error: '成立时间格式须为 YYYY-MM' };
      return { ok: true, value: v || null };
    }
    case 'fundSizeYi': {
      // 允许清空：null / '' = 不披露规模。此前 Number(null) === 0 会被判「须大于 0」，
      // 结果是规模填错之后删不掉（一直报错），只能重填一个假数字。
      if (value === null || value === '') return { ok: true, value: null };
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0 || n > 100000) {
        return { ok: false, error: '基金规模须为大于 0 的数字（单位：亿港元）' };
      }
      return { ok: true, value: Math.round(n * 100) / 100 };
    }
    case 'redemptionDays': {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 0 || n > 365) return { ok: false, error: '到账天数须为 0~365 的整数' };
      return { ok: true, value: n };
    }
    case 'redemptionMode': {
      if (!FUND_OPTIONS.redemptionModes.includes(value)) {
        return { ok: false, error: '到账处理方式只能是人工处理或自动处理' };
      }
      return { ok: true, value };
    }
    default: {
      const enumMap = {
        source: 'sources', type: 'types', riskLevel: 'riskLevels',
        returnLabel: 'returnLabels', returnNote: 'returnNotes',
      };
      const list = enumMap[key];
      if (list && !FUND_OPTIONS[list].includes(value)) {
        return { ok: false, error: `「${value}」不是可选的${FUND_FIELD_LABELS[key] || key}档位` };
      }
      return { ok: true, value };
    }
  }
}

// 新建产品：一律草稿。id 用时间戳 base36 而不是自增序号——自增在删除后会复用，
// 旧审计日志里的 targetId 会指向一个完全不同的新产品。
export function createFundProduct(payload = {}, { operator = '运营后台' } = {}) {
  if (!payload || typeof payload !== 'object') return { ok: false, error: '没有需要保存的内容' };

  const next = { ...FUND_DEFAULTS, riskPoints: [], navMeta: { ...FUND_DEFAULTS.navMeta } };
  for (const k of FUND_CREATE_KEYS) {
    if (payload[k] === undefined) continue;
    const r = normalizeFundField(k, payload[k]);
    if (!r.ok) return r;
    next[k] = r.value;
  }
  for (const [k, label] of FUND_REQUIRED_FOR_PUBLISH) {
    if (!String(next[k] ?? '').trim()) return { ok: false, error: `${label}不能为空` };
  }
  if (next.shareClassOf) {
    const parent = funds.find((f) => f.id === next.shareClassOf);
    if (!parent) return { ok: false, error: '母基金不存在' };
    if (parent.shareClassOf) return { ok: false, error: '母基金须为主份额产品，不支持多级份额类别' };
  }

  // 净值频率：创建时选定、之后不可改（改了会让既有序列的日期轴整体失真）
  if (payload.cadence !== undefined) {
    if (!FUND_OPTIONS.cadences.includes(payload.cadence)) {
      return { ok: false, error: '净值频率只能是周频或月频' };
    }
    next.navMeta.cadence = payload.cadence;
  }
  // 净值币种必须与产品计价币种同源：latestNav(fund) 只读序列、不读币种，
  // 两处不一致时页面标 USD、净值却是港币口径，且不会有任何报错。
  next.navMeta.currency = (Array.isArray(next.currency) && next.currency[0]) || 'HKD';

  // 首条净值：自营可预填 1.000（成立日净值就是 1.000，是事实不是编的）；
  // 代销常拿不到，允许留空进草稿——逼着运营填一个数，等于逼着编数据。
  const rawNav = payload.startNav;
  const navDate = String(payload.startNavDate || '').trim();
  if (rawNav !== undefined && rawNav !== null && rawNav !== '') {
    const n = Number(rawNav);
    if (!Number.isFinite(n) || n <= 0 || n > 10000) return { ok: false, error: '初始净值须为大于 0 的数字' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(navDate)) return { ok: false, error: '净值日期格式须为 YYYY-MM-DD' };
    if (navDate > weeksAgoDate(0)) return { ok: false, error: '净值日期不能晚于今天' };
    next.navSeries = [Math.round(n * 1000) / 1000];
    next.navMeta.lastNavDate = navDate;
  } else {
    next.navSeries = [];
    next.navMeta.lastNavDate = null;
  }

  let id = `f${Date.now().toString(36)}`;
  while (funds.some(f => f.id === id)) id += 'x'; // 同毫秒并发（几乎不可能）也不留悬空 id
  next.id = id;
  next.status = 'draft'; // 新建一律草稿，对投资人不可见
  next.updatedAt = formatNow();
  deletedFundIds.delete(id); // 万一撞上墓碑（理论上不会），以新建为准

  funds.push(next);
  logAudit({
    operator, category: 'fundProduct', action: '新建基金产品',
    target: next.name, targetId: id,
    note: `草稿：${formatFundValue('source', next.source)} · ${next.type} · 锁定期 ${next.lockMonths} 个月`,
  });
  Storage.save();
  return { ok: true, fund: next };
}

// 发布：草稿 / 已下架 → 在售。发布前必须有净值，因为申购份额 = 金额 ÷ 净值，
// 空序列时 latestNav 会静默返回 1.000 —— 等于按 1.000 把份额卖给投资人。
export function publishFundProduct(fundId, { operator = '运营后台' } = {}) {
  const fund = funds.find(f => f.id === fundId);
  if (!fund) return { ok: false, error: '基金不存在' };
  if (fund.status === 'open') return { ok: false, error: '该产品已在售' };
  if (!Array.isArray(fund.navSeries) || !fund.navSeries.length) {
    return { ok: false, error: '发布前必须已有净值：申购份额按净值计算，没有净值只能采用 1.000' };
  }
  for (const [k, label] of FUND_REQUIRED_FOR_PUBLISH) {
    if (!String(fund[k] ?? '').trim()) return { ok: false, error: `${label}不能为空，无法发布` };
  }
  const from = fund.status;
  fund.status = 'open';
  fund.updatedAt = formatNow();
  logAudit({
    operator, category: 'fundProduct', action: '发布基金产品',
    target: fund.name, targetId: fund.id,
    note: `${from === 'draft' ? '草稿' : '已下架'} → 在售，投资人可见`,
  });
  Storage.save();
  return { ok: true, fund };
}

// 下架：在售 → 已下架。历史净值、持仓、结单全部保留——下架不等于删除。
export function unpublishFundProduct(fundId, { operator = '运营后台' } = {}) {
  const fund = funds.find(f => f.id === fundId);
  if (!fund) return { ok: false, error: '基金不存在' };
  if (fund.status !== 'open') return { ok: false, error: '仅在售产品可下架' };
  fund.status = 'closed';
  fund.updatedAt = formatNow();
  logAudit({
    operator, category: 'fundProduct', action: '下架基金产品',
    target: fund.name, targetId: fund.id, note: '在售 → 已下架，不再接受申购',
  });
  Storage.save();
  return { ok: true, fund };
}

// 删除：只允许「从未产生任何业务记录」的产品。
// 闸门用「任一记录存在」而不是 fundHoldingCount —— 后者只数 shares > 0，
// 而清仓后的持仓记录仍带着成本与已实现收益，用它当闸门等于「清仓即可抹账」。
export function deleteFundProduct(fundId, { operator = '运营后台' } = {}) {
  const idx = funds.findIndex(f => f.id === fundId);
  if (idx < 0) return { ok: false, error: '基金不存在' };
  const fund = funds[idx];

  const refs = {
    holdings: fundHoldings.filter(h => h.fundId === fundId).length,
    orders: fundOrders.filter(o => o.fundId === fundId).length,
    statements: fundStatements.filter(s => s.fundId === fundId).length,
  };
  const blocked = Object.entries(refs).filter(([, n]) => n > 0);
  if (blocked.length) {
    const label = { holdings: '持仓记录', orders: '交易单据', statements: '结单' };
    return {
      ok: false,
      refs,
      error: `无法删除：该产品已有 ${blocked.map(([k, n]) => `${n} 条${label[k]}`).join('、')}。`
        + '删除会让这些记录失去引用；如需停止销售请改用「下架」。',
    };
  }

  const name = fund.name;
  funds.splice(idx, 1);
  deletedFundIds.add(fundId); // 墓碑：否则下次 load 会把它当「代码默认产品」复活
  logAudit({
    operator, category: 'fundProduct', action: '删除基金产品',
    target: name, targetId: fundId, note: `状态 ${fund.status} · 无持仓无单据`,
  });
  Storage.save();
  return { ok: true, name };
}

/**
 * 更新基金产品资料。
 * 锁定期是唯一会改变「别人能不能卖」的字段：它一变，存量持仓的可赎回状态全部重算
 * （已押着的份额可能突然可赎）。因此数据层自带闸门——未 acknowledge 时直接拒绝，
 * 不依赖 UI 弹窗（弹窗可以绕过，数据层不能）。
 */
export function updateFundProduct(fundId, patch = {}, { operator = '运营后台', acknowledge = false } = {}) {
  const fund = funds.find(f => f.id === fundId);
  if (!fund) return { ok: false, error: '基金不存在' };
  if (!patch || typeof patch !== 'object') return { ok: false, error: '没有需要保存的内容' };

  const next = {};
  for (const k of FUND_EDITABLE_KEYS) {
    if (patch[k] === undefined) continue;
    next[k] = patch[k];
  }

  // —— 校验（先校验、后落库：任何一项不过就整体不写，不留半生效状态）——
  // 规则与新建共用 normalizeFundField：两套校验各写一遍，必然有一天漂移
  // （上一版就是这样出现「后台下拉是人工处理、报错文案却是人工打款」的）。
  for (const k of Object.keys(next)) {
    const r = normalizeFundField(k, next[k]);
    if (!r.ok) return r;
    next[k] = r.value;
  }
  if (next.shareClassOf !== undefined) {
    const parentId = String(next.shareClassOf || '');
    if (parentId) {
      if (parentId === fundId) return { ok: false, error: '母基金不能指向自己' };
      if (funds.some((f) => f.shareClassOf === fundId)) return { ok: false, error: '该产品已有份额类别，不能再挂到母基金下' };
      const parent = funds.find((f) => f.id === parentId);
      if (!parent) return { ok: false, error: '母基金不存在' };
      if (parent.shareClassOf) return { ok: false, error: '母基金须为主份额产品，不支持多级份额类别' };
    }
    next.shareClassOf = parentId || null;
  }

  // —— 锁定期变更的影响面 ——
  if (next.lockMonths !== undefined && next.lockMonths !== fund.lockMonths) {
    const affected = fundHoldingCount(fundId);
    if (affected > 0 && !acknowledge) {
      return {
        ok: false,
        needsConfirm: true,
        error: `锁定期由 ${fund.lockMonths} 个月改为 ${next.lockMonths} 个月，将重算 ${affected} 个存量持仓的可赎回状态`,
        impact: { kind: 'lockMonths', from: fund.lockMonths, to: next.lockMonths, holdings: affected },
      };
    }
  }

  // —— 嵌套块（费率 / 交易 / 三方机构）——
  const nested = [];
  if (patch.economics && typeof patch.economics === 'object') {
    const out = {};
    for (const k of ['managementFeePct', 'performanceFeePct', 'redeemFeePct']) {
      const v = patch.economics[k];
      if (v === undefined) continue;       // 未提交的字段不写，避免把已有值清成 undefined
      if (v === null || v === '') { out[k] = null; continue; }
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        return { ok: false, error: '费率须为 0~100 的百分比' };
      }
      out[k] = n;
    }
    nested.push(['economics', out]);
  }
  if (patch.dealing && typeof patch.dealing === 'object') {
    const d = patch.dealing;
    const out = {};
    if (d.openFrequency !== undefined) out.openFrequency = d.openFrequency || null;
    for (const k of ['confirmDays', 'redemptionNoticeDays']) {
      if (d[k] === undefined) continue;
      if (d[k] === '' || d[k] === null) { out[k] = null; continue; }
      const n = Number(d[k]);
      if (!Number.isInteger(n) || n < 0 || n > 365) return { ok: false, error: '天数须为 0~365 的整数' };
      out[k] = n;
    }
    nested.push(['dealing', out]);
  }
  if (Array.isArray(patch.fundDocuments)) {
    nested.push(['fundDocuments', patch.fundDocuments
      .filter(d => d && String(d.name || '').trim())
      .map(d => ({ name: String(d.name).trim(), type: d.type || 'other', url: d.url ? String(d.url).trim() : null, assetId: d.assetId ? String(d.assetId).trim() : null }))]);
  }

  if (!Object.keys(next).length && !nested.length) return { ok: false, error: '没有需要保存的内容' };

  // —— 落库 + 留痕 ——
  // 留痕是给合规/审计看的中文记录，不写内部字段名（`lockMonths 24 → 12` 读起来像 diff 不像日志）
  const changes = [];
  for (const k of Object.keys(next)) {
    if (fund[k] === next[k]) continue;
    changes.push(`${FUND_FIELD_LABELS[k] || k} ${formatFundValue(k, fund[k])} → ${formatFundValue(k, next[k])}`);
    fund[k] = next[k];
  }
  for (const [k, val] of nested) {
    const before = fund[k];
    // 数组字段整体替换，不能展开：{...数组} 得到的是 {0:{...},1:{...}} 对象，
    // 存进快照后页面一句 .map 就抛 TypeError（2026-10-28 实测踩中）
    if (Array.isArray(val)) {
      // 内容没变就不进日志：每次保存都写「文件 2 项 → 2 项」会让审计台账全是无意义条目
      if (JSON.stringify(before) === JSON.stringify(val)) continue;
      fund[k] = val;
      changes.push(`${FUND_FIELD_LABELS[k] || k} ${(Array.isArray(before) ? before.length : 0)} 项 → ${val.length} 项`);
      continue;
    }
    const prevObj = (before && typeof before === 'object') ? before : {};
    fund[k] = { ...prevObj, ...val };
    const diff = Object.keys(val).filter(x => JSON.stringify(prevObj[x]) !== JSON.stringify(val[x]));
    if (diff.length) changes.push(`${FUND_FIELD_LABELS[k] || k}（${diff.map(x => NESTED_FIELD_LABELS[x] || x).join('/')}）`);
  }
  if (!changes.length) return { ok: false, error: '内容没有变化' };

  fund.updatedAt = formatNow();
  logAudit({
    operator, category: 'fundProduct', action: '更新基金产品',
    target: fund.name, targetId: fund.id,
    note: changes.join('；'),
  });
  Storage.save();
  return { ok: true, fund, changes };
}

/**
 * 追加一条净值（只追加，不提供改/删）。
 * 为什么不能改历史点：已确认单据的 nav 是成交快照，改历史净值会让「持仓收益」与「结单净值」
 * 从此对不上账，而结单是要发给投资人的。要修正只能追加一条并说明。
 */
export function appendFundNav(fundId, { date, nav } = {}, { operator = '运营后台', acknowledge = false } = {}) {
  const fund = funds.find(f => f.id === fundId);
  if (!fund) return { ok: false, error: '基金不存在' };

  const day = String(date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: '净值日期格式须为 YYYY-MM-DD' };
  const n = Number(nav);
  if (!Number.isFinite(n) || n <= 0 || n > 10000) return { ok: false, error: '净值须为大于 0 的数字' };

  const today = weeksAgoDate(0);
  if (day > today) return { ok: false, error: '不能录入未来日期的净值' };

  const series = Array.isArray(fund.navSeries) ? fund.navSeries : [];
  // 空序列必须允许录入第一条：草稿产品（尤其代销）建的时候拿不到净值，
  // 若这里直接拒绝，那只产品永远补不上净值、也就永远发不了布。
  const lastDay = series.length ? String(fund.navMeta?.lastNavDate || '') : '';

  // 披露频率决定门槛：周频与月频用同一套「至少 7 天」的话，月频产品每次录入都会被判过密
  const cadence = fund.navMeta?.cadence === 'monthly' ? 'monthly' : 'weekly';
  const minGap = cadence === 'monthly' ? 25 : 6;
  const maxJump = cadence === 'monthly' ? 50 : 30;
  const cadenceLabel = cadence === 'monthly' ? '月' : '周';

  if (lastDay) {
    if (day <= lastDay) return { ok: false, error: `净值日期须晚于上次记录（${lastDay}）` };
    const gapDays = Math.round((new Date(`${day}T00:00:00`) - new Date(`${lastDay}T00:00:00`)) / 86400000);
    if (gapDays < minGap) {
      return { ok: false, error: `净值按${cadenceLabel}频披露，距上次记录仅 ${gapDays} 天（至少 ${minGap + 1} 天）` };
    }
  }

  const prevNav = series.length ? latestNav(fund) : null;
  const pct = prevNav ? ((n / prevNav) - 1) * 100 : null;
  // 幅度异常对这类产品几乎一定是输错小数位（1.153 打成 11.53 / 0.1153）。
  // 输错一位就会把所有人的市值改掉一个数量级，所以先拦一次，确认后才写。
  // 首条净值没有「上次」可比，不做这项检查（否则 1.000 → 任何值都会被当成异常）。
  if (pct !== null && Math.abs(pct) > maxJump && !acknowledge) {
    return {
      ok: false,
      needsConfirm: true,
      error: `新净值 ${n} 较上次 ${prevNav} 变动 ${pct.toFixed(2)}%，超出单${cadenceLabel} ±${maxJump}% 的正常范围，请核对是否输错`,
      impact: { kind: 'nav', prevNav, nav: n, pct, holdings: fundHoldingCount(fundId) },
    };
  }

  fund.navSeries = [...series, Math.round(n * 1000) / 1000];
  fund.navMeta = {
    ...(fund.navMeta || {}),
    cadence,
    currency: fund.navMeta?.currency || 'HKD',
    lastNavDate: day,
  };
  fund.updatedAt = formatNow();

  logAudit({
    operator, category: 'fundProduct', action: '追加基金净值',
    target: fund.name, targetId: fund.id,
    note: prevNav
      ? `${day} 净值 ${n}（上次 ${prevNav}，${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%）`
      : `${day} 首条净值 ${n}`,
  });
  Storage.save();
  return { ok: true, fund, prevNav, pct, date: day, nav: n };
}

// 批量导入历史净值（2026-10-29）：代销产品上线时通常已有 1~3 年净值，
// 一周一条地补是补不完的。与单条追加的区别：
//   1) 不校验间隔——管理人给的序列可能漏过某一期，那是真实数据，不是录错；
//   2) 整体校验通过才写，中间任何一行有问题一律不落库（不留半生效状态）；
//   3) 只允许追加到尾部（全部晚于 lastNavDate），净值永不可回头改。
export function importFundNavSeries(fundId, rows = [], { operator = '运营后台' } = {}) {
  const fund = funds.find(f => f.id === fundId);
  if (!fund) return { ok: false, error: '基金不存在' };
  if (!Array.isArray(rows) || !rows.length) return { ok: false, error: '没有可导入的净值' };
  if (rows.length > 3000) return { ok: false, error: '单次最多导入 3000 条' };

  const today = weeksAgoDate(0);
  const series = Array.isArray(fund.navSeries) ? fund.navSeries : [];
  const lastDay = series.length ? String(fund.navMeta?.lastNavDate || '') : '';
  const seen = new Set();
  const parsed = [];

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i] || {};
    const date = String(r.date || '').trim();
    const nav = Number(r.nav);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, error: `第 ${i + 1} 行：日期须为 YYYY-MM-DD（「${r.date ?? ''}」）` };
    }
    if (!Number.isFinite(nav) || nav <= 0 || nav > 10000) {
      return { ok: false, error: `第 ${i + 1} 行：净值须为大于 0 的数字（「${r.nav ?? ''}」）` };
    }
    if (date > today) return { ok: false, error: `第 ${i + 1} 行：日期晚于今天（${date}）` };
    if (lastDay && date <= lastDay) {
      return { ok: false, error: `第 ${i + 1} 行：${date} 不晚于上次记录（${lastDay}），净值只能向后追加` };
    }
    if (seen.has(date)) return { ok: false, error: `第 ${i + 1} 行：与前面重复（${date}）` };
    seen.add(date);
    parsed.push({ date, nav: Math.round(nav * 1000) / 1000 });
  }
  parsed.sort((a, b) => a.date.localeCompare(b.date));

  fund.navSeries = [...series, ...parsed.map(p => p.nav)];
  fund.navMeta = {
    ...(fund.navMeta || {}),
    cadence: fund.navMeta?.cadence === 'monthly' ? 'monthly' : 'weekly',
    currency: fund.navMeta?.currency || 'HKD',
    lastNavDate: parsed[parsed.length - 1].date,
  };
  fund.updatedAt = formatNow();

  logAudit({
    operator, category: 'fundProduct', action: '导入基金净值',
    target: fund.name, targetId: fund.id,
    note: `${parsed.length} 条（${parsed[0].date} ~ ${parsed[parsed.length - 1].date}）`,
  });
  Storage.save();
  return {
    ok: true, count: parsed.length,
    from: parsed[0].date, to: parsed[parsed.length - 1].date, fund,
  };
}

function weeksAgoDate(weeks) {
  const d = new Date(Date.now() - weeks * 7 * 86400000);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function weeksAgoStamp(weeks) {
  return `${weeksAgoDate(weeks)} 10:00:00`;
}

// 月粒度日期（种子持仓与锁定期都按月计）
function monthsAgoDate(months) {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function monthsAgoStamp(months) {
  return `${monthsAgoDate(months)} 10:00:00`;
}

// 演示种子：u1 于 26 周前确认一笔 AIDC 申购。
// 没有这笔历史单，新买入按当日净值计价 → 收益恒为 0，资产页的收益区就是个死数字。
// 种子持仓的年龄决定「赎回能不能演示」：锁定期 24 个月，26 周（6 个月）时整笔都锁着。
// 取 26 个月而不是 30 个月，是因为 AIDC 成立日 2024-06——30 个月前落在成立前，数据自相矛盾。
// 演示种子（2026-10-28 扩充）：一个真实的 PI 配置应同时具备
//   ① 已过锁定期的老持仓（可赎回）
//   ② 锁定期内的新持仓（红字、不可赎回）
//   ③ 一笔已实现收益（让「累计收益」与「持仓收益率」不再恰好相等）
// 否则资产页的三个分支（可赎回 / 锁定期至 / 含已实现）永远只看得到其中一个。
const FUND_SEED = { userId: 'u1', fundId: 'f1', amount: 1000000, monthsAgo: 26 };
const REDEEM_SEED = { shares: 200000, weeksAgo: 8 };
const SECOND_SEED = { fundId: 'f2', amount: 5000000, weeksAgo: 6 };

// 种子里的金额会同时被「钱包交易记录」复用（那边在文件后段、拿不到闭包），导出一次避免两处各算一遍
export const FUND_SEED_RESULT = { redeemNet: 0, redeemAt: '' };

(function seedFundPortfolio() {
  const r2 = v => Math.round(v * 100) / 100;

  // ---------- ① 主持仓：AIDC 基金，26 个月前确认（24 个月锁定期已过） ----------
  const fund = funds.find(f => f.id === FUND_SEED.fundId);
  if (!fund) return;
  const seedWeeks = Math.round(FUND_SEED.monthsAgo * 30.44 / 7);   // 26 个月 ≈ 113 周
  const nav = navWeeksAgo(fund, seedWeeks);
  const feeAmount = Math.round(FUND_SEED.amount * FUND_FEE_RATE.subscribe);
  const sharesBought = Math.floor((FUND_SEED.amount - feeAmount) / nav);
  const confirmedAt = monthsAgoStamp(FUND_SEED.monthsAgo);
  const statementNo = genOrderNo('FS', confirmedAt);

  fundOrders.push({
    id: 'fo-seed-1',
    type: 'subscribe',
    fundId: fund.id,
    fundName: fund.name,
    userId: FUND_SEED.userId,
    currency: 'HKD',
    amount: FUND_SEED.amount,
    feeRate: FUND_FEE_RATE.subscribe,
    feeAmount,
    shares: sharesBought,
    nav,
    navDate: monthsAgoDate(FUND_SEED.monthsAgo),
    status: FUND_ORDER_STATUS.CONFIRMED,
    createdAt: confirmedAt,
    updatedAt: confirmedAt,
    confirmedAt,
    confirmedBy: '财务专员',
    statementId: 'fst-seed-1',
    history: [{ type: 'confirmed', timestamp: confirmedAt, actor: '财务专员', note: '种子数据：历史确认单' }],
  });

  fundStatements.push({
    id: 'fst-seed-1',
    orderId: 'fo-seed-1',
    userId: FUND_SEED.userId,
    fundId: fund.id,
    fundName: fund.name,
    type: 'trade',
    tradeType: '认购',
    currency: 'HKD',
    amount: FUND_SEED.amount,
    feeAmount,
    shares: sharesBought,
    nav,
    navDate: monthsAgoDate(FUND_SEED.monthsAgo),
    statementNo,
    confirmedAt,
    date: monthsAgoDate(FUND_SEED.monthsAgo),
    // 结算日期（contract note 要素）：认购=款划付确认日，赎回=回款入账日。
    // 本平台「确认即划付」，故与交易日同值；字段独立记录——将来结算周期变化只改生成点。
    settleDate: monthsAgoDate(FUND_SEED.monthsAgo),
  });

  // ---------- ② 主持仓的部分赎回：8 周前确认（份额/成本冲减/已实现收益，与 confirmRedemptionOrder 同口径） ----------
  const redShares = REDEEM_SEED.shares;
  const redNav = navWeeksAgo(fund, REDEEM_SEED.weeksAgo);
  const redAt = weeksAgoStamp(REDEEM_SEED.weeksAgo);
  const redDate = weeksAgoDate(REDEEM_SEED.weeksAgo);
  const avgNavBought = FUND_SEED.amount / sharesBought;      // 每份成本（认购无费，≈买入净值，floor 使其微高）
  const costOut = r2(redShares * avgNavBought);
  const grossRed = r2(redShares * redNav);
  const redFee = r2(grossRed * FUND_FEE_RATE.redeem);
  const netRed = r2(grossRed - redFee);
  const realized = r2(netRed - costOut);
  const sharesLeft = sharesBought - redShares;
  const costLeft = r2(FUND_SEED.amount - costOut);

  fundOrders.push({
    id: 'fo-seed-redeem',
    type: 'redeem',
    fundId: fund.id,
    fundName: fund.name,
    userId: FUND_SEED.userId,
    holdingId: 'fh-seed-1',
    currency: 'HKD',
    shares: redShares,
    nav: redNav,
    navDate: redDate,
    amount: grossRed,
    grossAmount: grossRed,
    feeRate: FUND_FEE_RATE.redeem,
    feeAmount: redFee,
    netAmount: netRed,
    status: FUND_ORDER_STATUS.CONFIRMED,
    createdAt: redAt,
    updatedAt: redAt,
    confirmedAt: redAt,
    confirmedBy: '财务专员',
    statementId: 'fst-seed-redeem',
    history: [{ type: 'confirmed', timestamp: redAt, actor: '财务专员', note: '种子数据：历史部分赎回' }],
  });

  fundStatements.push({
    id: 'fst-seed-redeem',
    orderId: 'fo-seed-redeem',
    userId: FUND_SEED.userId,
    fundId: fund.id,
    fundName: fund.name,
    type: 'trade',
    tradeType: '赎回',
    currency: 'HKD',
    amount: netRed,
    grossAmount: grossRed,
    feeAmount: redFee,
    shares: redShares,
    nav: redNav,
    navDate: redDate,
    statementNo: genOrderNo('FS', redAt),
    confirmedAt: redAt,
    date: redDate,
    settleDate: redDate,
  });

  fundHoldings.push({
    id: 'fh-seed-1',
    userId: FUND_SEED.userId,
    fundId: fund.id,
    fundName: fund.name,
    currency: 'HKD',
    shares: sharesLeft,
    frozenShares: 0,
    redeemedShares: redShares,
    realizedPnl: realized,
    costAmount: costLeft,
    avgNav: costLeft / sharesLeft,
    firstConfirmedAt: confirmedAt,
    updatedAt: redAt,
  });

  FUND_SEED_RESULT.redeemNet = netRed;
  FUND_SEED_RESULT.redeemAt = redDate;

  // ---------- ③ 第二只持仓：美股 IPO 配置基金，6 周前买入 ----------
  // 12 个月锁定期 → 资产页显示「锁定期至」而不是「可赎回」；
  // 买入点取近端净值高点（1.115 > 现值 1.112），认购无费（2026-11-19），成本高于市值 → 天然微负收益，
  // 跌色分支不再无数据可测。
  const fund2 = funds.find(f => f.id === SECOND_SEED.fundId);
  if (!fund2) return;
  const nav2 = navWeeksAgo(fund2, SECOND_SEED.weeksAgo);
  const fee2 = Math.round(SECOND_SEED.amount * FUND_FEE_RATE.subscribe);
  const shares2 = Math.floor((SECOND_SEED.amount - fee2) / nav2);
  const at2 = weeksAgoStamp(SECOND_SEED.weeksAgo);
  const date2 = weeksAgoDate(SECOND_SEED.weeksAgo);

  fundOrders.push({
    id: 'fo-seed-2',
    type: 'subscribe',
    fundId: fund2.id,
    fundName: fund2.name,
    userId: FUND_SEED.userId,
    currency: 'HKD',
    amount: SECOND_SEED.amount,
    feeRate: FUND_FEE_RATE.subscribe,
    feeAmount: fee2,
    shares: shares2,
    nav: nav2,
    navDate: date2,
    status: FUND_ORDER_STATUS.CONFIRMED,
    createdAt: at2,
    updatedAt: at2,
    confirmedAt: at2,
    confirmedBy: '财务专员',
    statementId: 'fst-seed-2',
    history: [{ type: 'confirmed', timestamp: at2, actor: '财务专员', note: '种子数据：第二只持仓' }],
  });

  fundStatements.push({
    id: 'fst-seed-2',
    orderId: 'fo-seed-2',
    userId: FUND_SEED.userId,
    fundId: fund2.id,
    fundName: fund2.name,
    type: 'trade',
    tradeType: '认购',
    currency: 'HKD',
    amount: SECOND_SEED.amount,
    feeAmount: fee2,
    shares: shares2,
    nav: nav2,
    navDate: date2,
    statementNo: genOrderNo('FS', at2),
    confirmedAt: at2,
    date: date2,
    settleDate: date2,
  });

  fundHoldings.push({
    id: 'fh-seed-2',
    userId: FUND_SEED.userId,
    fundId: fund2.id,
    fundName: fund2.name,
    currency: 'HKD',
    shares: shares2,
    frozenShares: 0,
    redeemedShares: 0,
    realizedPnl: 0,
    costAmount: SECOND_SEED.amount,
    avgNav: SECOND_SEED.amount / shares2,
    firstConfirmedAt: at2,
    updatedAt: at2,
  });

  // ---------- ④ 待处理单据（2026-10-29 补齐全部分支） ----------
  // 后台「基金交易」默认落地「待确认」：没有待确认单据时主工作流永远是一张空表，
  // 演示/验收只能手工造数。种子覆盖：待确认申购 ×2（不同投资人）、
  // 待确认赎回 ×1（已解锁份额，同步冻结——否则后台确认会报「冻结份额不足」）、已驳回 ×1。
  const hoursAgoStamp = (h) => {
    const d = new Date(Date.now() - h * 3600000);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  const demoFund = funds.find(f => f.id === 'f2');

  if (demoFund) {
    // 待确认申购：u3 王五（2026-11-24 起 u3 为 PI 未认证体验账号，此单为后台队列演示数据，不校验 PI）
    const subAt = hoursAgoStamp(5);
    fundOrders.push({
      id: 'fo-seed-3',
      type: 'subscribe',
      fundId: demoFund.id,
      fundName: demoFund.name,
      userId: 'u3',
      currency: 'HKD',
      amount: 1000000,
      feeRate: FUND_FEE_RATE.subscribe,
      status: FUND_ORDER_STATUS.PENDING,
      createdAt: subAt,
      updatedAt: subAt,
      history: [{ type: 'submitted', timestamp: subAt, actor: 'user', note: '提交申购申请（余额冻结）' }],
    });
    // 已驳回申购：u1 张三，带驳回原因（驳回原因分支的展示样本）。
    // 理由用产品侧外部原因「未能配售」——资金来源审查属入金环节职责（充值凭证核验已覆盖），
    // 申购环节不再二次审查（职责越界）；撤销类理由与 cancelFundOrder 的「已撤销」状态语义混淆；
    // 「产品方调整募集安排」与派生冻结（申购解锁资金）的语义自洽（2026-11-02 定稿）
    const rejCreated = hoursAgoStamp(50);
    const rejAt = hoursAgoStamp(46);
    fundOrders.push({
      id: 'fo-seed-4',
      type: 'subscribe',
      fundId: demoFund.id,
      fundName: demoFund.name,
      userId: 'u1',
      currency: 'HKD',
      amount: 2000000,
      feeRate: FUND_FEE_RATE.subscribe,
      status: FUND_ORDER_STATUS.REJECTED,
      rejectReason: '产品方调整募集安排，本笔申购未能配售',
      confirmedBy: '财务专员',
      createdAt: rejCreated,
      updatedAt: rejAt,
      history: [
        { type: 'submitted', timestamp: rejCreated, actor: 'user', note: '提交申购申请（余额冻结）' },
        { type: 'rejected', timestamp: rejAt, actor: '财务专员', note: '产品方调整募集安排，本笔申购未能配售' },
      ],
    });
  }

  // 待确认赎回：u1 的 AIDC 持仓（26 个月前买入，24 个月锁定期已过），冻结对应份额
  const holdingForRedeem = fundHoldings.find(h => h.id === 'fh-seed-1');
  const redeemPendingShares = 100000;
  if (holdingForRedeem && holdingForRedeem.shares >= redeemPendingShares) {
    const redeemAt = hoursAgoStamp(26);
    const redeemNav = latestNav(fund);
    holdingForRedeem.frozenShares = (holdingForRedeem.frozenShares || 0) + redeemPendingShares;
    fundOrders.push({
      id: 'fo-seed-5',
      type: 'redeem',
      fundId: fund.id,
      fundName: fund.name,
      userId: 'u1',
      holdingId: holdingForRedeem.id,
      currency: holdingForRedeem.currency,
      shares: redeemPendingShares,
      nav: redeemNav,
      amount: r2(redeemPendingShares * redeemNav),
      feeRate: FUND_FEE_RATE.redeem,
      status: FUND_ORDER_STATUS.PENDING,
      createdAt: redeemAt,
      updatedAt: redeemAt,
      history: [{ type: 'submitted', timestamp: redeemAt, actor: 'user', note: `提交赎回申请（冻结 ${redeemPendingShares} 份）` }],
    });
  }
})();

// ========== 货基 / FOF 种子持仓（2026-12-06 四轮） ==========
// 演示要求：基金列表里能同时看到「无锁定的货基」「6 个月锁定的 FOF 旗舰卡」。
// 两笔都走正常申购单 + 结单 + 持仓，和真实确认路径同构；FOF 买在 8 周前，
// 6 个月锁定期内，旗舰卡显示「锁定期至」而不是「可赎回」。
(function seedCashAndFof() {
  const r2 = (v) => Math.round(v * 100) / 100;
  const seeds = [
    { key: 'mmf', fundId: 'f7', amount: 500000, weeksAgo: 12 },
    { key: 'fof', fundId: 'f8', amount: 1200000, weeksAgo: 8 },
  ];

  seeds.forEach(({ key, fundId, amount, weeksAgo }) => {
    const fund = funds.find((f) => f.id === fundId);
    if (!fund) return;
    const nav = navWeeksAgo(fund, weeksAgo);
    if (!(nav > 0)) return;
    const feeAmount = Math.round(amount * FUND_FEE_RATE.subscribe);
    const shares = Math.floor((amount - feeAmount) / nav);
    if (!(shares > 0)) return;
    const confirmedAt = weeksAgoStamp(weeksAgo);
    const navDate = weeksAgoDate(weeksAgo);
    const orderId = `fo-seed-${key}`;
    const statementId = `fst-seed-${key}`;

    fundOrders.push({
      id: orderId,
      type: 'subscribe',
      fundId: fund.id,
      fundName: fund.name,
      userId: 'u1',
      currency: 'HKD',
      amount,
      feeRate: FUND_FEE_RATE.subscribe,
      feeAmount,
      shares,
      nav,
      navDate,
      status: FUND_ORDER_STATUS.CONFIRMED,
      createdAt: confirmedAt,
      updatedAt: confirmedAt,
      confirmedAt,
      confirmedBy: '财务专员',
      statementId,
      history: [{ type: 'confirmed', timestamp: confirmedAt, actor: '财务专员', note: '种子数据：货基 / FOF 持仓' }],
    });

    fundStatements.push({
      id: statementId,
      orderId,
      userId: 'u1',
      fundId: fund.id,
      fundName: fund.name,
      type: 'trade',
      tradeType: '认购',
      currency: 'HKD',
      amount,
      feeAmount,
      shares,
      nav,
      navDate,
      statementNo: genOrderNo('FS', confirmedAt),
      confirmedAt,
      date: navDate,
      settleDate: navDate,
    });

    fundHoldings.push({
      id: `fh-seed-${key}`,
      userId: 'u1',
      fundId: fund.id,
      fundName: fund.name,
      currency: 'HKD',
      shares,
      frozenShares: 0,
      redeemedShares: 0,
      realizedPnl: 0,
      costAmount: amount,
      avgNav: r2(amount / shares),
      firstConfirmedAt: confirmedAt,
      updatedAt: confirmedAt,
    });
  });
})();

// ========== 结单接收邮箱 + 导出记录（2026-11-12；2026-11-13 手动发送下线） ==========
// 为什么单独一个邮箱、不复用登录邮箱：结单要发到客户长期可查的邮箱（常常不是登录邮箱）。
// 2026-11-13 起 UI 侧手动「发送到邮箱」下线（三类单据按 SFC 口径自动送达），
// getter/setter（statementMailboxOf/setStatementMailbox）与拦截弹层随之删除；
// 状态本体保留：requestStatementExport 的送达记录仍引用它，快照结构不变故不升版。
export const statementMailbox = { email: '', updatedAt: null };

// 导出记录 = 一次「申请 → 生成 → 下载」的过程，状态只有三档。
// 有效期 30 天按 readyAt 起算：过期只是下载入口失效，记录本身永久保留（对账要查得到）。
// 种子覆盖「申请成功」「申请失败」两个分支；「申请中」由点击导出实时产生，
// 2 秒后由导出记录页调用 advanceStatementExport 置为成功（原型没有后端 PDF 生成）。
export const statementExports = [
  {
    id: 'se-seed-1',
    userId: 'u1',
    kind: 'confirmation',
    fundName: 'AIDC 基金',
    tradeType: '认购',
    targetHref: '#fund-statement/fst-seed-1',
    requestedAt: '2026-11-05 10:12:44',
    readyAt: '2026-11-05 10:13:02',
    status: 'ready',
    failReason: '',
  },
  {
    id: 'se-seed-2',
    userId: 'u1',
    kind: 'confirmation',
    fundName: '美股 IPO 配置基金',
    tradeType: '认购',
    targetHref: '',
    requestedAt: '2026-10-30 16:20:10',
    readyAt: null,
    status: 'failed',
    failReason: '生成失败，请重新申请',
  },
];

export const STATEMENT_EXPORT_TTL_DAYS = 30;

// 只做日期加减，不碰时区：结单有效期以「哪一天」为准，精确到秒没有业务意义
function addDaysStamp(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const p = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

export function statementExportExpiresAt(rec) {
  if (!rec || !rec.readyAt) return '';
  return addDaysStamp(String(rec.readyAt).slice(0, 10), STATEMENT_EXPORT_TTL_DAYS);
}

export function statementExportExpired(rec) {
  const exp = statementExportExpiresAt(rec);
  if (!exp) return false;
  return formatNow().slice(0, 10) > exp;
}

export function statementExportsOf(userId) {
  const owner = userId || currentUser.id;
  return statementExports.filter(r => r.userId === owner);
}

export function requestStatementExport({ kind = 'confirmation', fundName = '', tradeType = '', scopeLabel = '', rangeFrom = '', rangeTo = '', targetHref = '', requireMailbox = true } = {}) {
  // 邮箱只拦「发送到邮箱」：下载/打印是本地动作，不需要收件地址——
  // 否则未设邮箱的用户下载了文件，导出记录里却查无此事（2026-11-13 验收发现）
  if (requireMailbox && !statementMailbox.email) return { ok: false, error: 'no-mailbox' };
  const rec = {
    id: `se${Date.now().toString(36)}`,
    userId: currentUser.id,
    kind,
    // 存原文而不是拼好的字符串：导出记录要跟着界面语言走，
    // 存 'AIDC 基金 · 认购' 的话，用户切到英文后历史记录会永远停在中文。
    fundName,
    tradeType,
    scopeLabel,
    rangeFrom,
    rangeTo,
    targetHref,
    requestedAt: formatNow(),
    readyAt: null,
    status: 'processing',
    failReason: '',
  };
  statementExports.unshift(rec);
  logAudit({
    operator: currentUser.name || '投资人',
    category: 'fundProduct',
    action: 'export',
    target: '结单导出',
    targetId: rec.id,
    note: `申请导出结单：${fundName ? `${fundName} · ${tradeType}` : `${rangeFrom} – ${rangeTo}`}`,
  });
  // 「将发送至 {email}」的通知只在真的有邮箱时发
  if (statementMailbox.email) {
    pushNotification({
      type: 'fund',
      title: '结单导出申请已提交',
      body: '结单生成后将发送至 {email}，也可在「导出记录」中下载。',
      args: { email: statementMailbox.email },
    }, currentUser.id);
  }
  Storage.save();
  return { ok: true, record: rec };
}

export function advanceStatementExport(id) {
  const rec = statementExports.find(r => r.id === id);
  if (!rec || rec.status !== 'processing') return { ok: false };
  rec.status = 'ready';
  rec.readyAt = formatNow();
  Storage.save();
  return { ok: true, record: rec };
}

// ---------- 期间结单聚合（2026-11-12 批次 B） ----------
// 期初余额是「期末 − 期间净外部流入」反推的：仓库没有日终余额快照表。
// 真实系统必须日终落快照，否则跨月改单会让历史结单跟着变——这里只做演示口径。
function dayOf(stamp) {
  return String(stamp || '').slice(0, 10);
}

function withinRange(stamp, from, to) {
  const d = dayOf(stamp);
  return !!d && d >= from && d <= to;
}

const FIAT_CURRENCIES = [
  ['HKD', 'hkd'],
  ['USD', 'usd'],
  ['CNH', 'cny'],
];

// 最近 N 个「已结束」的自然月：当月还没过完，出了也会立刻过期，不列入
export function periodMonths(count = 6) {
  const now = new Date();
  const list = [];
  for (let i = 1; i <= count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const last = new Date(y, m, 0).getDate();
    const p = n => String(n).padStart(2, '0');
    list.push({
      key: `${y}-${p(m)}`,
      from: `${y}-${p(m)}-01`,
      to: `${y}-${p(m)}-${p(last)}`,
    });
  }
  return list;
}

/* ─────────────────────────────────────────────────────────────
   钱包逐笔流水（2026-11-20 · 期间结单期初/期末的唯一算法依据）

   为什么要有这个：结单的期初必须能加出来（期初 + 变动 = 期末）。
   旧实现用「当前余额 − 本期入金 + 本期出金」反推，只要期内有申购/赎回/划转，
   期初就偏，而且纸面永远对不平。

   口径（用户 2026-11-20 定）：
   · 只认真实改过余额的动作：入金 / 出金 / 基金申购赎回 / 委托划转 / 分红；
   · 项目域的认购、退出是已下线业务的历史叙事（只是意愿，没有真实资金变动），
     不进钱包流水，也不进结单；
   · 基金申赎以 fundStatements 为准（种子直接写了成交单、没有写 transactions，
     若两边都取会重复计一次）。transactions 里的 `subscription` 因此整体不计。

   起算日：从此日起逐笔都有记录。更早的月份没有逐笔流水，期初显示「—」，
   不编数字（宁可没有，不要错）。
   ───────────────────────────────────────────────────────────── */
export const WALLET_LEDGER_START = '2026-10-01';

const WALLET_DELTA_SIGN = {
  deposit: 1,
  withdraw: -1,
  dividend: 1,
  mandate_transfer_in: -1,
};

function walletLedgerDelta(tx) {
  if (!tx || tx.status !== 'completed') return null;
  const sign = WALLET_DELTA_SIGN[tx.type];
  if (sign == null) return null;
  return sign * Math.abs(Number(tx.amount) || 0);
}

const dayStr = v => String(v || '').slice(0, 10);

// asOf：atStart=true 取当日 0 点，false 取当日 24 点。
export function walletBalanceAsOf(currency, date, atStart = false, userId = currentUser.id) {
  const acc = walletAccountOf(currency);
  let bal = acc ? Number(acc.balance) || 0 : 0;
  const undoIfAfter = (day, delta) => {
    if (!day) return;
    const undo = atStart ? day >= date : day > date;
    if (undo) bal -= delta;
  };
  transactions.forEach(tx => {
    if (tx.currency !== currency) return;
    const delta = walletLedgerDelta(tx);
    if (delta == null) return;
    undoIfAfter(dayStr(tx.createdAt), delta);
  });
  myFundStatements(userId).forEach(s => {
    if (s.currency !== currency) return;
    const amt = Math.abs(Number(s.amount) || 0);
    undoIfAfter(dayStr(s.confirmedAt || s.date), s.tradeType === '赎回' ? amt : -amt);
  });
  return Math.round(bal * 100) / 100;
}

// 基金份额的时点回算：当前份额 − 该时点之后的申购 + 之后的赎回
function fundSharesDeltaAfter(fundId, date, atStart, statements) {
  let delta = 0;
  statements.forEach(s => {
    if (s.fundId !== fundId) return;
    const day = dayStr(s.confirmedAt || s.date);
    if (!day) return;
    const undo = atStart ? day >= date : day > date;
    if (!undo) return;
    delta += (s.tradeType === '赎回' ? 1 : -1) * (Number(s.shares) || 0);
  });
  return delta;
}

export function buildPeriodStatement({ from, to, userId = currentUser.id } = {}) {
  const months = periodMonths(1);
  const start = from || months[0].from;
  const end = to || months[0].to;
  // 抬头按被出具人取，不读「当前登录用户」——后台替其他客户出单时，
  // 用 currentUser 会把张三的结单抬头印成运营自己。
  const investor = getInvestorUsers().find(u => u.userId === userId);
  const clientName = investor?.name || currentUser.name;

  // 钱包与法币流水都是单实例演示账户（没有 userId 维度）：非钱包归属用户既没有余额也没有流水，
  // 只给余额不给流水（或反过来）会让「期初 + 明细 ≠ 期末」，两种半截都是错的（2026-11-25）。
  const ownsWalletEarly = userId === 'u1';
  const fiatTx = ownsWalletEarly ? transactions.filter(tx => tx.status === 'completed') : [];
  const depositTx = fiatTx.filter(tx => tx.type === 'deposit' && withinRange(tx.createdAt, start, end));
  const withdrawTx = fiatTx.filter(tx => tx.type === 'withdraw' && withinRange(tx.createdAt, start, end));

  // 期初/期末都走同一条逐笔流水回算，不再用「本期入金出金」反推——
  // 那条式子漏申购/赎回/划转，纸面永远加不平（2026-11-20 修正）。
  const openingAvailable = String(start) >= WALLET_LEDGER_START;
  // 钱包是单实例演示账户（wallet 没有 userId 维度）：非钱包归属用户不算法币余额，
  // 否则后台替其他客户出单时，会把演示账户的一千万印到别人的结单上（2026-11-25 实测 u20）。
  const balances = ownsWalletEarly ? FIAT_CURRENCIES.map(([code]) => {
    const closing = walletBalanceAsOf(code, end, false, userId);
    return {
      account: 'fiat',
      currency: code,
      opening: openingAvailable ? walletBalanceAsOf(code, start, true, userId) : null,
      closing,
      hkdRate: code === 'HKD' ? 1 : convertToHKD(1, code),
    };
  }) : [];

  const cryptoDep = cryptoDepositsOf(userId).filter(d => d.status === 'credited' && withinRange(d.creditedAt || d.createdAt, start, end));
  const cryptoWdr = cryptoWithdrawalsOf(userId).filter(w => w.status === 'confirmed' && withinRange(w.createdAt, start, end));
  const cryptoCodes = Array.from(new Set([
    ...Object.keys(cryptoBalances[userId] || {}),
    ...cryptoDep.map(d => d.asset),
    ...cryptoWdr.map(w => w.asset),
  ]));
  // 数字资产走自己的充提记录回算（cryptoDeposits / cryptoWithdrawals 本身带时间戳）
  const cryptoAsOf = (code, date, atStart) => {
    const bal = (cryptoBalances[userId] || {})[code] || { total: 0 };
    let total = Number(bal.total) || 0;
    const undo = day => !!day && (atStart ? day >= date : day > date);
    cryptoDepositsOf(userId).forEach(d => {
      if (d.asset === code && d.status === 'credited' && undo(dayStr(d.creditedAt || d.createdAt))) {
        total -= Number(d.amount) || 0;
      }
    });
    cryptoWithdrawalsOf(userId).forEach(w => {
      if (w.asset === code && w.status === 'confirmed' && undo(dayStr(w.confirmedAt || w.createdAt))) {
        total += Number(w.amount) || 0;
      }
    });
    return Math.round(total * 1000000) / 1000000;
  };
  cryptoCodes.forEach(code => {
    const asset = cryptoAssets.find(a => a.code === code);
    balances.push({
      account: 'crypto',
      currency: code,
      opening: cryptoAsOf(code, start, true),
      closing: cryptoAsOf(code, end, false),
      hkdRate: asset ? asset.hkdRate : 0,
    });
  });
  balances.forEach(b => {
    b.openingHKD = b.opening == null ? null : Math.round(b.opening * b.hkdRate * 100) / 100;
    b.closingHKD = Math.round(b.closing * b.hkdRate * 100) / 100;
  });

  const trades = myFundStatements(userId)
    .filter(s => withinRange(s.confirmedAt || s.date, start, end))
    .slice()
    .sort((a, b) => String(b.confirmedAt || b.date).localeCompare(String(a.confirmedAt || a.date)));

  // 基金持仓（SFC 9.7 月结单要素：期末持有的证券数量）。
  // 期初/期末都按成交单回算，不再只算期初：历史月份打开时，期末也必须是那一天的份额，
  // 不能拿当前持仓冒充（2026-11-20，与委托账户的 as-of 口径对齐）。
  const allStatements = myFundStatements(userId);
  const round4 = v => Math.round(v * 10000) / 10000;
  const fundPositions = getHoldings(userId).map(h => {
    const fund = funds.find(f => f.id === h.fundId);
    const nav = fund ? latestNav(fund) : 0;
    const current = Number(h.shares) || 0;
    const closing = round4(current + fundSharesDeltaAfter(h.fundId, end, false, allStatements));
    const opening = round4(current + fundSharesDeltaAfter(h.fundId, start, true, allStatements));
    const fx = h.currency === 'HKD' ? 1 : convertToHKD(1, h.currency);
    return {
      fundId: h.fundId,
      fundName: h.fundName,
      currency: h.currency,
      nav,
      opening,
      closing,
      closingHKD: Math.round(closing * nav * fx * 100) / 100,
      openingHKD: Math.round(opening * nav * fx * 100) / 100,
    };
  }).filter(p => p.opening > 0 || p.closing > 0);

  const cash = [
    ...depositTx.map(tx => ({
      id: tx.id, time: tx.createdAt, direction: 'in', kind: 'deposit',
      currency: tx.currency, amount: Number(tx.amount || 0),
      channel: [tx.method, tx.bank].filter(Boolean).join(' · ') || '—',
      reference: tx.reference || tx.orderNo || '—',
    })),
    ...withdrawTx.map(tx => ({
      id: tx.id, time: tx.createdAt, direction: 'out', kind: 'withdraw',
      currency: tx.currency, amount: Number(tx.amount || 0),
      channel: [tx.method, tx.bank].filter(Boolean).join(' · ') || '—',
      reference: tx.reference || tx.orderNo || '—',
    })),
    ...cryptoDep.map(d => ({
      id: d.id, time: d.creditedAt || d.createdAt, direction: 'in', kind: 'crypto-deposit',
      currency: d.asset, amount: Number(d.amount || 0),
      channel: `${cryptoChainOf(d.chain)?.label || d.chain} · ${String(d.fromAddress || '').slice(0, 6)}…${String(d.fromAddress || '').slice(-4)}`,
      reference: String(d.txHash || '').slice(0, 8) + '…' + String(d.txHash || '').slice(-6),
    })),
    ...cryptoWdr.map(w => ({
      id: w.id, time: w.createdAt, direction: 'out', kind: 'crypto-withdraw',
      currency: w.asset, amount: Number(w.amount || 0),
      channel: `${cryptoChainOf(w.chain)?.label || w.chain} · ${String(w.toAddress || '').slice(0, 6)}…${String(w.toAddress || '').slice(-4)}`,
      reference: w.businessNo || (String(w.txHash || '').slice(0, 8) + '…'),
    })),
    // 基金申赎的现金腿（2026-11-20）：与「基金交易明细」不是同一件事的两遍——
    // 那张回答「份额怎么变」，这张回答「钱怎么变」。缺它，期初 + 明细 ≠ 期末。
    ...trades.map(s => ({
      id: s.id,
      time: s.confirmedAt || s.date,
      direction: s.tradeType === '赎回' ? 'in' : 'out',
      kind: s.tradeType === '赎回' ? 'fund-redeem' : 'fund-subscribe',
      currency: s.currency,
      amount: Math.abs(Number(s.amount) || 0),
      channel: '—',
      reference: s.statementNo || s.id,
    })),
  ].sort((a, b) => String(b.time).localeCompare(String(a.time)));

  // 委托账户（2026-11-20）：全月结单必须包含委托，否则客户在月结单里看不到 B 号。
  // 期初/期末按时间戳回算：现金取流水、持仓取成交；不用当前持仓冒充历史。
  // 这里不按「当前未关闭」过滤——已关闭账户在它存续期间的历史结单里仍应出现；
  // 空账户由下面的 filter 兜掉（期末无资产、期初无资产、期间无流水与成交）。
  const mandateStatementAccounts = mandateAccounts
    .filter(a => a.userId === userId)
    // 待授权账户不进单据（2026-11-25）：未授权即 APP 不可见，客户单据里不该有它
    .filter(a => a.status !== MANDATE_ACCOUNT_STATUS.PENDING)
    .filter(a => String(a.openedAt || '').slice(0, 10) <= end)
    .map(a => {
      const closingPositions = mandatePositionsAsOf(a.id, end);
      const openingPositions = mandatePositionsAsOf(a.id, start, true);
      const cashClosing = mandateCashAsOf(a.id, end);
      const cashOpening = mandateCashAsOf(a.id, start, true);
      const flows = mandateFlowsBetween(a.id, start, end);
      const mandateTradesInRange = mandateTrades
        .filter(x => x.accountId === a.id && x.status === MANDATE_TRADE_STATUS.ACTIVE)
        .filter(x => withinRange(x.tradeDate, start, end))
        .slice()
        .sort((x, y) => String(x.tradeDate).localeCompare(String(y.tradeDate)));
      const sumHKD = rows => rows.reduce((s, r) => s + Number(r.balanceHKD ?? r.marketValueHKD ?? 0), 0);
      const closingHKD = Math.round((sumHKD(cashClosing) + sumHKD(closingPositions)) * 100) / 100;
      const openingHKD = Math.round((sumHKD(cashOpening) + sumHKD(openingPositions)) * 100) / 100;
      const feeHKD = Math.round(flows.filter(x => x.kind === 'fee')
        .reduce((s, x) => s + Math.abs(x.amountHKD), 0) * 100) / 100;
      // 差额必须能拆：期初 + 期间资金变动 + 市值变动 = 期末。
      // 市值变动是残差（没有逐日估值序列，硬拆成个股涨跌就是编）。
      const netFlowHKD = Math.round(flows.reduce((s, x) => s + Number(x.amountHKD || 0), 0) * 100) / 100;
      return {
        id: a.id, no: a.no, name: a.userName,
        cashOpening, cashClosing, positions: closingPositions, openingPositions,
        flows, trades: mandateTradesInRange, feeHKD,
        openingHKD, closingHKD, netFlowHKD,
        marketDeltaHKD: Math.round((closingHKD - openingHKD - netFlowHKD) * 100) / 100,
      };
    })
    .filter(a => a.closingHKD > 0.005 || a.openingHKD > 0.005 || a.flows.length > 0 || a.trades.length > 0);

  const mandateClosingHKD = Math.round(mandateStatementAccounts.reduce((s, a) => s + a.closingHKD, 0) * 100) / 100;
  const mandateOpeningHKD = Math.round(mandateStatementAccounts.reduce((s, a) => s + a.openingHKD, 0) * 100) / 100;
  const mandateNetFlowHKD = Math.round(mandateStatementAccounts.reduce((s, a) => s + a.netFlowHKD, 0) * 100) / 100;

  const closingHKD = Math.round((balances.reduce((s, b) => s + b.closingHKD, 0)
    + fundPositions.reduce((s, p) => s + p.closingHKD, 0)
    + mandateClosingHKD) * 100) / 100;
  // 期初总额：任一分币种期初不可知（早于流水起算日）就整体不给数，
  // 不做「跳过 null 求和」——那会把「不知道」算成 0，差额凭空变大。
  const openingHKD = openingAvailable
    ? Math.round((balances.reduce((s, b) => s + (b.openingHKD || 0), 0)
      + fundPositions.reduce((s, p) => s + p.openingHKD, 0)
      + mandateOpeningHKD) * 100) / 100
    : null;

  // 折算汇率表：折合数必须能由读者自己乘出来。
  // 只列这份结单里真正出现的币种（不遍历 exchangeRates，否则像在声称持有五种币）。
  const fxCurrencies = Array.from(new Set([
    ...balances.map(b => b.currency),
    ...fundPositions.map(p => p.currency),
  ]));
  const fx = fxCurrencies.map(code => {
    const asset = cryptoAssets.find(a => a.code === code);
    const rate = code === 'HKD' ? 1 : (asset ? asset.hkdRate : convertToHKD(1, code));
    const meta = exchangeRates[`${String(code).toLowerCase()}-hkd`];
    return { currency: code, rate, updatedAt: meta?.updatedAt || '' };
  }).filter(r => r.rate > 0);

  return {
    from: start,
    to: end,
    // 期初 = 期间开始前一刻 = 前一天收盘；期末 = 期间末日（RO 会议：两个余额下都要标日期）
    openingDate: shiftDayStr(start, -1),
    closingDate: end,
    clientName,
    clientUid: String(userId).toUpperCase(),
    printedAt: formatNow(),
    balances,
    fundPositions,
    // 委托小节：null = 该期间无委托账户，页面不渲染整节（不显示空表）
    mandate: mandateStatementAccounts.length
      ? {
        accounts: mandateStatementAccounts,
        openingHKD: mandateOpeningHKD,
        closingHKD: mandateClosingHKD,
        netFlowHKD: mandateNetFlowHKD,
        marketDeltaHKD: Math.round((mandateClosingHKD - mandateOpeningHKD - mandateNetFlowHKD) * 100) / 100,
      }
      : null,
    openingHKD,
    closingHKD,
    // 期初是否可知：早于钱包流水起算日的月份为 false，页面对期初列显示「—」
    openingKnown: openingHKD != null,
    ledgerStart: WALLET_LEDGER_START,
    fx,
    trades,
    cash,
  };
}

// ---------- 月结出具（2026-11-25） ----------
// 日结改为回算视图之后，全用户唯一可归档的凭证就是月结单：出具时把当期结单冻结成快照，
// 之后补录、改价都不再改写它。单号全平台流水，不带客户号（客户号在抬头）。

export function monthRangeOf(period) {
  const [y, m] = String(period || '').split('-').map(Number);
  if (!y || !m) return null;
  const last = new Date(y, m, 0).getDate();
  const monthEnd = `${period}-${String(last).padStart(2, '0')}`;
  return { from: `${period}-01`, to: monthEnd, monthEnd };
}

export function getMonthlyStatements(userId = null) {
  return monthlyStatements
    .filter(r => !userId || r.userId === userId)
    .slice()
    .sort((a, b) => String(b.period).localeCompare(String(a.period))
      || String(b.issuedAt).localeCompare(String(a.issuedAt)));
}

// 同一期间可能先出暂定版、月末再出正式版：优先给正式版。
export function getMonthlyStatementOf(userId, period) {
  // 作废的不算「已出具」：客户端看不到，后台回到「待出具」，可以直接重出
  const rows = monthlyStatements.filter(r => r.userId === userId && r.period === period && !r.voidedAt);
  if (!rows.length) return null;
  return rows.find(r => !r.provisional)
    || rows.slice().sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)))[0];
}

export function getMonthlyStatementById(id) {
  return monthlyStatements.find(r => r.id === id) || null;
}

export function issueMonthlyStatement(userId, period, operator = '') {
  const range = monthRangeOf(period);
  if (!range) return { ok: false, error: '期间格式为 YYYY-MM' };
  // 月末之前出具的是「暂定版」：期间未结束，不能假装这是期末凭证。
  const provisional = range.monthEnd > todayStr();
  const end = provisional ? todayStr() : range.monthEnd;
  if (end < range.from) return { ok: false, error: '该期间尚未开始' };
  // 作废的记录不算「已有」——否则作废后永远重出不了（2026-11-25 实测）
  const existing = monthlyStatements.filter(r => r.userId === userId && r.period === period && !r.voidedAt);
  if (existing.some(r => !r.provisional)) return { ok: false, error: '该期间已出具正式版，不能重复出具' };
  if (provisional && existing.length) return { ok: false, error: '该期间已有暂定版；月末后再出正式版' };
  const stmt = buildPeriodStatement({ from: range.from, to: end, userId });
  const hasData = Math.abs(stmt.closingHKD) > 0.005
    || Math.abs(stmt.openingHKD || 0) > 0.005
    || stmt.trades.length > 0
    || stmt.cash.length > 0
    || stmt.fundPositions.length > 0;
  if (!hasData) return { ok: false, error: '该期间无资产与流水，不出具空结单' };
  const seq = monthlyStatements.filter(r => r.period === period).length + 1;
  const record = {
    id: `ms${Date.now()}`,
    docNo: `MS-${String(period).replace('-', '')}-${String(seq).padStart(4, '0')}`,
    userId,
    userName: stmt.clientName,
    period,
    from: range.from,
    to: end,
    provisional,
    issuedAt: formatNow(),
    issuedBy: operator || '运营后台',
    // 送达记录（2026-11-25）：出具 ≠ 送达。先记一条「APP 可查」，邮件/纸质由运营补登。
    deliveries: [],
    // 快照冻结：页面只读它，不再回算任何数字
    snapshot: stmt,
  };
  record.deliveries.push({ at: record.issuedAt, channel: 'APP', by: record.issuedBy });
  monthlyStatements.unshift(record);
  logAudit({
    operator: record.issuedBy,
    category: 'fund',
    action: 'create',
    target: record.userName,
    targetId: record.id,
    note: `出具月结单 ${period}${provisional ? `（暂定，截至 ${end}）` : ''}，期末 HK$${formatExactAmount(stmt.closingHKD)}`,
  });
  Storage.save();
  return { ok: true, record };
}

// ---------- 单次资金变动回单（2026-11-12 批次 B） ----------
// 回单不是结单：只证「这一笔到账/打款」，一页一单，按单号取，不做区间聚合。
// 只有终态才出回单——在途/失败的单子发出去就是一张假凭证。
export const RECEIPT_TYPES = ['deposit', 'withdraw', 'crypto-deposit', 'crypto-withdraw'];

export function receiptOf(type, id, userId = currentUser.id) {
  if (!RECEIPT_TYPES.includes(type)) return null;

  if (type === 'deposit') {
    const r = depositRequests.find(x => x.id === id && x.userId === userId);
    if (r) {
      return {
        type,
        title: '入金回单',
        docNo: r.orderNo,
        issuedAt: r.handledAt || r.createdAt,
        ready: r.status === 'approved',
        amountLabel: '入账金额',
        amount: Number(r.amount || 0),
        currency: r.currency,
        fields: [
          { label: '入金方式', value: r.method },
          { label: '银行', value: r.bank },
          { label: '银行户口', value: r.cardNo ? `尾号 ${String(r.cardNo).replace(/\s/g, '').slice(-4)}` : '' },
          { label: '银行参考号', value: r.bankRef },
          { label: '付款方备注', value: r.payerRef },
          { label: '转账时间', value: r.transferDate || r.createdAt },
          { label: '入账时间', value: r.handledAt },
        ],
      };
    }
    // 历史流水没有申请单（tx.reqId 为空）：回单按流水本身出，
    // 字段少几项（没有付款方备注），但单号、金额、参考号都在，仍能对上账
    const tx = transactions.find(t => t.id === id && t.type === 'deposit' && t.status === 'completed');
    if (!tx) return null;
    return {
      type,
      title: '入金回单',
      docNo: tx.orderNo || tx.reference || tx.id,
      issuedAt: tx.createdAt,
      ready: true,
      amountLabel: '入账金额',
      amount: Number(tx.amount || 0),
      currency: tx.currency,
      fields: [
        { label: '入金方式', value: tx.method },
        { label: '银行', value: tx.bank },
        { label: '银行户口', value: tx.cardNo ? `尾号 ${String(tx.cardNo).replace(/\s/g, '').slice(-4)}` : '' },
        { label: '参考号', value: tx.reference },
        { label: '入账时间', value: tx.createdAt },
      ],
    };
  }

  if (type === 'withdraw') {
    const r = withdrawRequests.find(x => x.id === id && x.userId === userId);
    if (r) {
      return {
        type,
        title: '出金回单',
        docNo: r.orderNo,
        issuedAt: r.handledAt || r.createdAt,
        ready: r.status === 'approved',
        amountLabel: '实付金额',
        amount: Number(r.netAmount ?? r.amount ?? 0),
        currency: r.currency,
        fields: [
          { label: '提现金额', value: `${r.currency} ${formatExactAmount(Number(r.amount || 0))}` },
          { label: '手续费', value: `${r.currency} ${formatExactAmount(Number(r.feeAmount || 0))}` },
          { label: '提现方式', value: r.method },
          { label: '收款银行', value: r.bank },
          { label: '收款账户', value: r.cardNo ? `尾号 ${String(r.cardNo).replace(/\s/g, '').slice(-4)}` : '' },
          { label: '银行参考号', value: r.bankRef },
          { label: '打款时间', value: r.handledAt },
        ],
      };
    }
    const tx = transactions.find(t => t.id === id && t.type === 'withdraw' && t.status === 'completed');
    if (!tx) return null;
    return {
      type,
      title: '出金回单',
      docNo: tx.orderNo || tx.reference || tx.id,
      issuedAt: tx.createdAt,
      ready: true,
      amountLabel: '实付金额',
      amount: Number(tx.amount || 0),
      currency: tx.currency,
      fields: [
        { label: '提现方式', value: tx.method },
        { label: '收款银行', value: tx.bank },
        { label: '收款账户', value: tx.cardNo ? `尾号 ${String(tx.cardNo).replace(/\s/g, '').slice(-4)}` : '' },
        { label: '参考号', value: tx.reference },
        { label: '记账时间', value: tx.createdAt },
      ],
    };
  }

  if (type === 'crypto-deposit') {
    const r = cryptoDepositsOf(userId).find(x => x.id === id);
    if (!r) return null;
    return {
      type,
      title: '充币回单',
      docNo: r.custodyFlowId || r.id,
      issuedAt: r.creditedAt || r.createdAt,
      ready: r.status === 'credited',
      amountLabel: '上账数量',
      amount: Number(r.amount || 0),
      currency: r.asset,
      fields: [
        { label: '币种', value: r.asset },
        { label: '链', value: cryptoChainOf(r.chain)?.label || r.chain },
        { label: '来源地址', value: r.fromAddress },
        { label: '交易哈希', value: r.txHash },
        { label: '上账时间', value: r.creditedAt },
        { label: '托管流水号', value: r.custodyFlowId },
      ],
    };
  }

  const w = cryptoWithdrawalsOf(userId).find(x => x.id === id);
  if (!w) return null;
  return {
    type: 'crypto-withdraw',
    title: '提币回单',
    docNo: w.businessNo || w.id,
    issuedAt: w.approvedAt || w.createdAt,
    ready: w.status === 'confirmed',
    amountLabel: '实际到账',
    amount: Number(w.netAmount ?? w.amount ?? 0),
    currency: w.asset,
    fields: [
      { label: '提币数量', value: `${formatCryptoAmount(Number(w.amount || 0))} ${w.asset}` },
      { label: '手续费', value: `${formatCryptoAmount(Number(w.fee || 0))} ${w.asset}` },
      { label: '链', value: cryptoChainOf(w.chain)?.label || w.chain },
      { label: '收款地址', value: w.toAddress },
      { label: '交易哈希', value: w.txHash },
      { label: '提交时间', value: w.createdAt },
      { label: '完成时间', value: w.approvedAt },
    ],
  };
}

// 数字资产的数量精度和法币不同：金额固定两位，币数量最多 6 位且不要千分位
function formatCryptoAmount(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('en-US', { maximumFractionDigits: 6 });
}


// 待确认申购冻结额（按币种；不传 currency 返回该用户全部，按 HKD 不折算）
export function getFundFrozen(userId = currentUser.id, currency = null) {
  return fundOrders
    .filter(o => o.userId === userId
      && o.type === 'subscribe'
      && o.status === FUND_ORDER_STATUS.PENDING
      && (!currency || o.currency === String(currency).toUpperCase()))
    .reduce((s, o) => s + o.amount, 0);
}

// 在途提现冻结（2026-11-02 口径 B：提现申请即冻结，审核通过转实扣、拒绝自动释放——派生值不落库）
export function getWithdrawFrozen(userId = currentUser.id, currency = null) {
  return withdrawRequests
    .filter(r => r.userId === userId
      && r.status === 'pending'
      && (!currency || r.currency === String(currency).toUpperCase()))
    .reduce((s, r) => s + r.amount, 0);
}

// 在途换汇冻结（2026-12-06 换汇接回）：提交即占用卖出币种，审核通过实扣、拒绝释放。
// 与申购 / 提现同为派生值，不落 wallet.frozen——那一格是历史遗留，资金页从不读它，
// 写进去会出现「冻结了但页面看不见」的断点。
export function getExchangeFrozen(userId = currentUser.id, currency = null) {
  return exchangeRequests
    .filter(r => r.userId === userId
      && r.status === 'pending'
      && (!currency || String(r.fromCurrency).toUpperCase() === String(currency).toUpperCase()))
    .reduce((s, r) => s + r.amount, 0);
}

// 冻结全部实时派生，不落库；统一在 getCashPosition 汇总四项：
// 待确认申购 / 在途提现 / 在途换汇 / 数币转换。恒等式：可用 + 冻结 ≡ 余额。
export function getConvertFrozen(userId = currentUser.id, currency = null) {
  return conversionOrders
    .filter((o) => o.userId === userId
      && o.direction === 'fiat_to_crypto'
      && ['pending_review', 'processing'].includes(o.status)
      && (!currency || String(o.fiat).toUpperCase() === String(currency).toUpperCase()))
    .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
}

export function getAvailableCash(currency, userId = currentUser.id) {
  return getCashPosition(currency, userId).available;
}

// 提交申购（余额冻结式：不扣款，确认时才扣；驳回/撤销只是释放派生冻结）
// instant（2026-12-06）：货基 T+0——下单后立即按最新净值确认，不生成待确认单。
// source：订单来源（mmf-sweep = 闲置资金自动/手动扫入），用于列表与审计区分，不参与校验。
export function submitFundOrder({ fundId, currency, amount, instant = false, source = null }) {
  const fund = funds.find(f => f.id === fundId);
  if (!fund) return { ok: false, error: '基金不存在' };
  // 闸门只认 status（2026-10-29 收敛）：此前 status 与 openForSubscription 是两套值，
  // 于是「status=closed 但 openForSubscription=true」的产品仍能下单——两套值必然有一天不一致。
  if (fund.status !== 'open') return { ok: false, error: '该基金暂不开放申购' };
  // PI 兜底（2026-12-06 RO 口径）：基金申购是具体产品的要约，未确认 PI 不得下单。
  // 路由与页面 gate 只是提示；数据层不校验时，直调 / 状态改动都能绕过。
  // 赎回不在本函数，过期 PI 仍可赎回（服务面不受销售资格限制）。
  if (getPiStatusForUser(currentUser.id) !== PI_STATUS.APPROVED) {
    return { ok: false, error: '请先完成专业投资者认证后再申购' };
  }
  // 适当性（2026-12-03）：未测评 / 产品风险高于用户等级时，线上申购不放开
  const suitability = getSuitability(fund);
  if (suitability.state === 'missing') return { ok: false, error: '请先完成风险测评后再申购' };
  if (suitability.state === 'mismatch') return { ok: false, error: '产品风险等级高于您的风险承受等级，请联系客户经理' };
  const cur = String(currency || '').toUpperCase();
  if (!(fund.currency || []).includes(cur)) return { ok: false, error: '该基金不支持此币种' };
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) return { ok: false, error: '请输入有效金额' };
  // 金额必须落在币种最小单位上（2026-12-14）：输入框截位只是第一道，数据层不拦的话
  // 直调 / 旧快照仍能提交 1000.999——界面显示 1,001.00，实际入账 1000.999。
  const minor = minorUnitOf(cur);
  if (Math.abs(amt * 10 ** minor - Math.round(amt * 10 ** minor)) > 1e-6) {
    return { ok: false, error: `${cur} 金额最多 ${minor} 位小数` };
  }
  // 起投门槛动态化（2026-11-13 会议口径）：首笔看产品条款 minInvestment；有本基金持仓后
  // 追加只须 stepInvestment 且须为其整数倍（「首次最低100万，后续每次以10万为单位递增」）。
  // Math.min 防配置错误（step 不应高于首笔）。特殊例外（董事签字批准的降档）走线下审批，前端不放开。
  const held = getHoldings().some(h => h.fundId === fundId);
  const step = Number(fund.stepInvestment) > 0 ? Number(fund.stepInvestment) : fund.minInvestment;
  const minReq = held ? Math.min(step, fund.minInvestment) : fund.minInvestment;
  if (amt < minReq) {
    return held
      ? { ok: false, error: `追加申购最低 ${cur} ${formatExactAmount(step, cur)}` }
      : { ok: false, error: `低于起投金额 ${cur} ${formatExactAmount(fund.minInvestment, cur)}` };
  }
  if (held && step > 0 && amt % step !== 0) {
    return { ok: false, error: `追加申购金额须为 ${cur} ${formatExactAmount(step, cur)} 的整数倍` };
  }
  if (!walletAccountOf(cur)) return { ok: false, error: '账户不支持此币种' };
  if (amt > getAvailableCash(cur)) return { ok: false, error: '可用余额不足' };

  const now = formatNow();
  const isInstant = instant || fund?.dealing?.instantConfirm === true;
  const order = {
    id: `fo${Date.now()}`,
    type: 'subscribe',
    fundId: fund.id,
    fundName: fund.name,
    userId: currentUser.id,
    currency: cur,
    amount: amt,
    feeRate: fundFeeRates(fund).subscribe,
    status: FUND_ORDER_STATUS.PENDING,
    createdAt: now,
    updatedAt: now,
    history: [{ type: 'submitted', timestamp: now, actor: 'user', note: isInstant ? '提交申购申请（T+0 即时确认）' : '提交申购申请（余额冻结）' }],
  };
  if (source) order.source = source;
  fundOrders.unshift(order);
  // 即时确认的产品不等运营：提交那一刻就说清楚是「已确认」，别再发「待确认」的通知
  if (!isInstant) {
    pushNotification({
      type: 'fund',
      title: '申购申请已提交',
      body: '{fund} {cur} {amt} 申购申请已提交，财务确认后份额入账。', args: { fund: fund.name, cur, amt: amt.toLocaleString() },
    }, currentUser.id);
  }
  Storage.save();
  if (isInstant) {
    const conf = confirmFundOrder(order.id, { operator: '系统（T+0 即时确认）' });
    if (!conf.ok) {
      // 确认失败就撤单，避免留下一张永远待确认的单占着「可用」的派生冻结
      order.status = FUND_ORDER_STATUS.CANCELLED;
      order.history = [...(order.history || []), { type: 'cancelled', timestamp: formatNow(), actor: 'system', note: conf.error || '即时确认失败' }];
      Storage.save();
      return { ok: false, error: conf.error || '即时确认失败' };
    }
    return { ok: true, order: conf.order, statement: conf.statement, instant: true };
  }
  return { ok: true, order };
}

// 后台确认申购：扣款 → 份额入账（加权平均成本）→ 生成逐笔结单
export function confirmFundOrder(orderId, { nav = null, operator = '运营专员' } = {}) {
  const order = fundOrders.find(o => o.id === orderId);
  if (!order) return { ok: false, error: '单据不存在' };
  if (order.status !== FUND_ORDER_STATUS.PENDING) return { ok: false, error: '单据状态已变更，请刷新' };
  const fund = funds.find(f => f.id === order.fundId);
  const acc = walletAccountOf(order.currency);
  if (!fund || !acc) return { ok: false, error: '基金或币种配置缺失' };
  // 确认前重校验余额：期间用户可能已提现，不能凭提交时的余额放行
  if (acc.balance < order.amount) return { ok: false, error: '投资人可用余额不足，无法确认' };

  const confirmNav = Number(nav) > 0 ? Number(nav) : latestNav(fund);
  const feeAmount = Math.round(order.amount * (order.feeRate ?? fundFeeRates(fund).subscribe));
  const netAmount = order.amount - feeAmount;
  // 份额整数化（2026-11-19）：份额是计数不是度量，一律向下取整。
  // 据实扣款：实扣 = 份额 × 确认净值 + 费；申请金额只做门槛校验，差额留在钱包（无找零动作）。
  // order.amount 在确认时改写为实扣额——结单/流水/成本同源读它，单据数字互相乘除吻合。
  const shares = Math.floor(netAmount / confirmNav);
  if (!(shares > 0)) return { ok: false, error: '净值异常，无法计算份额' };

  const charged = round2(shares * confirmNav + feeAmount);
  acc.balance -= charged;
  order.amount = charged;

  const now = formatNow();
  order.status = FUND_ORDER_STATUS.CONFIRMED;
  order.feeAmount = feeAmount;
  order.shares = shares;
  order.nav = confirmNav;
  order.navDate = now.slice(0, 10);
  order.confirmedAt = now;
  order.confirmedBy = operator;
  order.updatedAt = now;
  order.history = [...(order.history || []), { type: 'confirmed', timestamp: now, actor: operator, note: `确认成交 ${shares} 份 @ ${confirmNav}` }];

  let holding = fundHoldings.find(h => h.userId === order.userId && h.fundId === order.fundId && h.currency === order.currency);
  if (!holding) {
    holding = {
      id: `fh${Date.now()}`,
      userId: order.userId,
      fundId: order.fundId,
      fundName: order.fundName,
      currency: order.currency,
      shares: 0,
      frozenShares: 0,
      costAmount: 0,
      avgNav: confirmNav,
      firstConfirmedAt: now,
      updatedAt: now,
    };
    fundHoldings.push(holding);
  }
  holding.shares = (holding.shares || 0) + shares;
  holding.costAmount += order.amount;
  holding.avgNav = holding.shares > 0 ? holding.costAmount / holding.shares : confirmNav;
  holding.updatedAt = now;

  const statement = {
    id: `fst${Date.now()}`,
    orderId: order.id,
    userId: order.userId,
    fundId: order.fundId,
    fundName: order.fundName,
    type: 'trade',
    tradeType: '认购',
    currency: order.currency,
    amount: order.amount,
    feeAmount,
    shares,
    nav: confirmNav,
    navDate: order.navDate,
    statementNo: genOrderNo('FS', now),
    confirmedAt: now,
    date: now.slice(0, 10),
    settleDate: now.slice(0, 10),
  };
  order.statementId = statement.id;
  fundStatements.unshift(statement);

  // 资金流水：申购是真实扣款，不记流水会让「钱包余额」和「交易记录」对不上（2026-10-28 自查）
  transactions.unshift({
    id: `t${Date.now()}`,
    orderNo: genOrderNo('TX'),
    type: 'subscription',
    amount: order.amount,
    currency: order.currency,
    status: 'completed',
    createdAt: now,
    method: '基金申购',
    projectName: order.fundName,
    reference: order.id,
  });

  logAudit({ operator, category: 'fundProduct', action: '确认基金申购', target: order.fundName, targetId: order.id, note: `${order.currency} ${order.amount.toLocaleString()} → ${shares} 份 @ ${confirmNav}` });
  pushNotification({
    type: 'fund',
    title: '申购已确认',
    body: '{fund} 申购已确认，{shares} 份已入账，结单可在「基金结单」查看。', args: { fund: order.fundName, shares: String(shares) },
  }, order.userId);
  Storage.save();
  return { ok: true, order, statement };
}

// ========== 赎回（2026-10-28 P2） ==========
// 锁定期是「份额级」不是「持仓级」：同一只基金可能既有 26 个月前买的（已解锁）又有今天买的（锁定中）。
// 按持仓判断会把新买的也放出去——所以可赎份额一律从「已确认申购单」派生；
// FIFO 假设下已赎回先消耗最早的批次，因此
//   可赎 = 已解锁总额 − 已赎回 − 赎回冻结
function monthsSince(dateStr, now = new Date()) {
  const d = new Date(String(dateStr || '').replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return 0;
  return (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
}

function addMonths(dateStr, months) {
  const d = new Date(String(dateStr || '').replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const round2 = v => Math.round(v * 100) / 100;

// 持仓的可赎口径（同时供 UI 文案：可赎 X 份 / 另有 N 份锁定至 YYYY-MM）
export function getHoldingRedeemInfo(holding) {
  const empty = { redeemable: 0, locked: 0, lockMonths: 0, earliestUnlock: null };
  if (!holding) return empty;
  const fund = funds.find(f => f.id === holding.fundId);
  const lockMonths = fund?.lockMonths ?? 0;
  const buys = fundOrders.filter(o =>
    o.userId === holding.userId
    && o.fundId === holding.fundId
    && o.currency === holding.currency
    && o.type === 'subscribe'
    && o.status === FUND_ORDER_STATUS.CONFIRMED);

  const unlockedTotal = lockMonths <= 0
    ? buys.reduce((s, o) => s + (o.shares || 0), 0)
    : buys.filter(o => monthsSince(o.confirmedAt) >= lockMonths).reduce((s, o) => s + (o.shares || 0), 0);

  // 可赎口径 floor 兜底（2026-11-19）：份额整数化后新数据天然整数；
  // 老快照残留 4 位小数份额时 floor 保证输出仍是整数（不升版迁移，展示差 ≤1 份可接受）。
  const unlockedRemaining = Math.max(0, unlockedTotal - (holding.redeemedShares || 0));
  const redeemable = Math.max(0, Math.min(holding.shares || 0, unlockedRemaining - (holding.frozenShares || 0)));
  // 锁定中的份额 = 持仓总量 − 已解锁剩余（冻结份额属于已解锁，不重复计入）
  const locked = Math.max(0, Math.min(holding.shares || 0, (holding.shares || 0) - unlockedRemaining));
  const earliestUnlock = lockMonths > 0
    ? buys
      .filter(o => monthsSince(o.confirmedAt) < lockMonths)
      .map(o => addMonths(o.confirmedAt, lockMonths))
      .filter(Boolean)
      .sort()[0] || null
    : null;

  return { redeemable: Math.floor(redeemable), locked: Math.floor(locked), lockMonths, earliestUnlock };
}

/** 可赎回金额 = 可赎回份额 × 当前净值，按币种 minor unit 落盘（四舍五入 2 位）。 */
export function getRedeemableAmount(holding) {
  if (!holding) return 0;
  const fund = funds.find(f => f.id === holding.fundId);
  const nav = latestNav(fund);
  const currency = holding.currency
    || (Array.isArray(fund?.currency) ? fund.currency[0] : fund?.currency)
    || fund?.navMeta?.currency
    || 'HKD';
  return roundToMinor(getHoldingRedeemInfo(holding).redeemable * nav, currency);
}

export function getHolding(holdingId, userId = currentUser.id) {
  return fundHoldings.find(h => h.id === holdingId && h.userId === userId) || null;
}

export function getHoldings(userId = currentUser.id) {
  return fundHoldings.filter(h => h.userId === userId && h.shares > 0);
}

// 提交赎回：冻结份额（不扣），确认才扣 + 回款。允许部分赎回。
// 最低赎回金额（2026-11-13）：Term Sheet 模板条款「最低为相当于 10,000」给出业务依据，
// 推翻 2026-10-28「不设门槛」的旧结论；按本单预估赎回金额判定（与 order.amount 同口径），
// 全额赎回豁免——没有豁免，持仓不足最低赎回量的客户会被永久困死。
export function submitRedemptionOrder({ holdingId, shares }) {
  const holding = getHolding(holdingId);
  if (!holding) return { ok: false, error: '持仓不存在' };
  const fund = funds.find(f => f.id === holding.fundId);
  if (!fund) return { ok: false, error: '基金不存在' };
  const n = Number(shares);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: '请输入有效份额' };
  // 份额整数化（2026-11-19）：份额是计数，不允许小数
  if (!Number.isInteger(n)) return { ok: false, error: '份额须为整数' };
  const info = getHoldingRedeemInfo(holding);
  if (info.redeemable <= 0) return { ok: false, error: '当前无可赎回份额（锁定期内）' };
  if (n > info.redeemable) return { ok: false, error: `超过可赎回份额（上限 ${formatShares(info.redeemable)} 份）` };
  const nav = latestNav(fund);
  const minRedemption = Number(fund.minRedemption) > 0 ? Number(fund.minRedemption) : 0;
  if (minRedemption > 0 && n < info.redeemable && round2(n * nav) < minRedemption) {
    return { ok: false, error: `单笔赎回预估金额不得低于 ${holding.currency} ${formatExactAmount(minRedemption, holding.currency)}（全额赎回不受限）` };
  }

  const now = formatNow();
  // 货基 T+0（2026-12-06）：赎回提交即按最新净值确认并回款，不生成待确认单
  const isInstantRedeem = fund?.dealing?.instantRedeem === true;
  const redeemRate = fundFeeRates(fund).redeem;
  const order = {
    id: `fo${Date.now()}`,
    type: 'redeem',
    fundId: fund.id,
    fundName: fund.name,
    userId: holding.userId,
    holdingId: holding.id,
    currency: holding.currency,
    shares: n,
    nav,                       // 提交时参考净值；确认时按确认日净值重算
    amount: round2(n * nav * (1 - redeemRate)),   // 预估回款=净额（毛额×(1−赎回费)）；确认后以 order.netAmount 为准
    feeRate: redeemRate,
    status: FUND_ORDER_STATUS.PENDING,
    createdAt: now,
    updatedAt: now,
    history: [{ type: 'submitted', timestamp: now, actor: 'user', note: `提交赎回申请（冻结 ${n} 份）` }],
  };
  holding.frozenShares = Math.max(0, (holding.frozenShares || 0) + n);
  holding.updatedAt = now;
  fundOrders.unshift(order);
  if (!isInstantRedeem) {
    pushNotification({
      type: 'fund',
      title: '赎回申请已提交',
      body: '{fund} 赎回 {shares} 份已提交，财务确认后回款至可用余额。', args: { fund: fund.name, shares: formatShares(n) },
    }, holding.userId);
  }
  Storage.save();
  if (isInstantRedeem) {
    const conf = confirmRedemptionOrder(order.id, { operator: '系统（T+0 即时到账）' });
    if (!conf.ok) {
      // 即时回款失败：释放冻结并撤单，不能让份额卡在一张失败的单里
      holding.frozenShares = Math.max(0, (holding.frozenShares || 0) - n);
      holding.updatedAt = formatNow();
      order.status = FUND_ORDER_STATUS.CANCELLED;
      order.history = [...(order.history || []), { type: 'cancelled', timestamp: formatNow(), actor: 'system', note: conf.error || '即时回款失败' }];
      Storage.save();
      return { ok: false, error: conf.error || '即时回款失败' };
    }
    return { ok: true, order: conf.order, instant: true };
  }
  return { ok: true, order };
}

// 后台确认赎回：扣份额 → 按比例冲减成本 → 记已实现收益 → 回款到钱包 → 出结单
export function confirmRedemptionOrder(orderId, { nav = null, operator = '运营专员' } = {}) {
  const order = fundOrders.find(o => o.id === orderId && o.type === 'redeem');
  if (!order) return { ok: false, error: '单据不存在' };
  if (order.status !== FUND_ORDER_STATUS.PENDING) return { ok: false, error: '单据状态已变更，请刷新' };
  const holding = fundHoldings.find(h =>
    h.userId === order.userId && h.fundId === order.fundId && h.currency === order.currency);
  if (!holding) return { ok: false, error: '持仓不存在' };
  const shares = Number(order.shares) || 0;
  if (shares <= 0) return { ok: false, error: '份额异常，无法确认' };
  // 确认前重校验：期间可能已撤销/驳回，冻结份额不足说明单据已过期
  if ((holding.frozenShares || 0) + 0.00005 < shares) return { ok: false, error: '冻结份额不足，请刷新后重试' };
  if ((holding.shares || 0) + 0.00005 < shares) return { ok: false, error: '持仓份额不足，请刷新后重试' };

  const fund = funds.find(f => f.id === order.fundId);
  const confirmNav = Number(nav) > 0 ? Number(nav) : latestNav(fund);
  if (!(confirmNav > 0)) return { ok: false, error: '净值异常，无法计算回款' };

  const gross = round2(shares * confirmNav);
  const feeAmount = round2(gross * (order.feeRate ?? fundFeeRates(fund).redeem));
  const netAmount = round2(gross - feeAmount);
  // 先入账再改持仓：记账失败就不该动份额（否则钱和份额两边都不对）
  const moved = applyWalletDelta(order.userId, order.currency, netAmount);
  if (!moved.ok) return { ok: false, error: '回款记账失败' };

  const now = formatNow();
  const costOut = round2(shares * (holding.avgNav || 0));
  holding.frozenShares = Math.max(0, (holding.frozenShares || 0) - shares);
  holding.shares = Math.max(0, (holding.shares || 0) - shares);
  holding.redeemedShares = (holding.redeemedShares || 0) + shares;
  holding.costAmount = Math.max(0, round2((holding.costAmount || 0) - costOut));
  holding.realizedPnl = round2((holding.realizedPnl || 0) + (netAmount - costOut));
  holding.avgNav = holding.shares > 0 ? holding.costAmount / holding.shares : (holding.avgNav || 0);
  holding.updatedAt = now;
  if (moved.self) updateLatestTotal(toHkd(order.currency, netAmount));

  order.status = FUND_ORDER_STATUS.CONFIRMED;
  order.nav = confirmNav;
  order.navDate = now.slice(0, 10);
  order.grossAmount = gross;
  order.feeAmount = feeAmount;
  order.netAmount = netAmount;
  order.confirmedAt = now;
  order.confirmedBy = operator;
  order.updatedAt = now;
  order.history = [...(order.history || []), {
    type: 'confirmed', timestamp: now, actor: operator,
    note: `确认赎回 ${shares} 份 @ ${confirmNav} → 回款 ${order.currency} ${formatExactAmount(netAmount)}`,
  }];

  const statement = {
    id: `fst${Date.now()}`,
    orderId: order.id,
    userId: order.userId,
    fundId: order.fundId,
    fundName: order.fundName,
    type: 'trade',
    tradeType: '赎回',
    currency: order.currency,
    amount: netAmount,
    grossAmount: gross,
    feeAmount,
    shares,
    nav: confirmNav,
    navDate: order.navDate,
    statementNo: genOrderNo('FS', now),
    confirmedAt: now,
    date: now.slice(0, 10),
    settleDate: now.slice(0, 10),
  };
  order.statementId = statement.id;
  fundStatements.unshift(statement);

  transactions.unshift({
    id: `t${Date.now()}`,
    orderNo: genOrderNo('TX'),
    type: 'redeem',
    amount: netAmount,
    currency: order.currency,
    status: 'completed',
    createdAt: now,
    method: '基金赎回',
    projectName: order.fundName,
    reference: order.id,
  });

  logAudit({
    operator, category: 'fundProduct', action: '确认基金赎回', target: order.fundName, targetId: order.id,
    note: `${shares} 份 @ ${confirmNav} → 回款 ${order.currency} ${formatExactAmount(netAmount)}`,
  });
  pushNotification({
    type: 'fund',
    title: '赎回已确认',
    body: '{fund} 赎回 {shares} 份已确认，回款 {cur} {amt} 已进入可用余额。', args: { fund: order.fundName, shares: formatShares(shares), cur: order.currency, amt: formatExactAmount(netAmount) },
  }, order.userId);
  Storage.save();
  return { ok: true, order, statement };
}

// 释放赎回冻结（驳回 / 撤销共用）
function releaseRedemptionFreeze(order) {
  if (!order || order.type !== 'redeem') return;
  const holding = fundHoldings.find(h =>
    h.userId === order.userId && h.fundId === order.fundId && h.currency === order.currency);
  if (!holding) return;
  holding.frozenShares = Math.max(0, (holding.frozenShares || 0) - (order.shares || 0));
  holding.updatedAt = formatNow();
}

// ========== 闲置资金自动申购（2026-12-06） ==========
// 一句话口径：把「可用现金 − 保留金额 − 待缴款预留」按 1,000 向下取整后扫入货基。
// 为什么先扣待缴款：认购签约后钱还没扣，但已经名花有主；先扫走会让用户在确权扣款时
// 发现「钱买了基金、单子却等着扣款」。这是本功能唯一会伤到用户的失败模式。
export const MMF_FUND_ID = 'f7';
export const MMF_SWEEP_TERMS = { version: 'v1.0', updatedAt: '2026-12-06' };
// 授权状态（刷新保留）；授权的签署证据在 agreementRecords（type=mmf-sweep），两者分开：
// 开关可以关掉，签署记录不删——「曾经授权过」本身是审计事实。
export const mmfSweep = {
  enabled: false,
  threshold: 50000,
  enabledAt: null,
};

export function getMmfFund() {
  return funds.find(f => f.id === MMF_FUND_ID) || null;
}

export function hasAgreedMmfSweep(userId = currentUser.id) {
  return agreementRecords.some(r => r.userId === userId
    && r.type === 'mmf-sweep'
    && r.termsVersion === MMF_SWEEP_TERMS.version);
}

export function agreeMmfSweep(operator = '用户') {
  const rec = {
    id: `ar${Date.now()}`,
    userId: currentUser.id,
    type: 'mmf-sweep',
    agreementIds: ['mmf-sweep-authorization'],
    versions: [MMF_SWEEP_TERMS.version],
    termsVersion: MMF_SWEEP_TERMS.version,
    signedAt: formatNow(),
    signatureImage: null,
  };
  agreementRecords.unshift(rec);
  logAudit({
    operator,
    category: 'fundProduct',
    action: 'sign',
    target: `${currentUser.name || '用户'}`,
    targetId: rec.id,
    note: `闲置资金自动申购授权（${MMF_SWEEP_TERMS.version}）`,
  });
  Storage.save();
  return rec;
}

export function setMmfSweepEnabled(enabled, operator = '用户') {
  if (enabled && !hasAgreedMmfSweep()) return { ok: false, error: '请先签署授权' };
  mmfSweep.enabled = !!enabled;
  mmfSweep.enabledAt = enabled ? formatNow() : null;
  logAudit({
    operator,
    category: 'fundProduct',
    action: enabled ? 'enable' : 'disable',
    target: `${currentUser.name || '用户'}`,
    targetId: '',
    note: `闲置资金自动申购${enabled ? '开启' : '关闭'}`,
  });
  Storage.save();
  return { ok: true };
}

export function setMmfSweepThreshold(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return { ok: false, error: '保留金额无效' };
  mmfSweep.threshold = Math.round(n);
  Storage.save();
  return { ok: true };
}

/** 本次可扫入：可用现金 − 待缴款预留 − 保留金额，按 1,000 取整；低于起投额不扫。 */
export function getMmfSweepQuote(userId = currentUser.id) {
  const fund = getMmfFund();
  const available = getAvailableCash('HKD', userId);
  // getAvailableCash 已扣申购/提现/换汇冻结，但不含认购在途——这里补上「待缴款预留」。
  // 订单可能是 USD（种子里的 5 万美元单），按同一口径折 HKD 预留：确权时要么扣美元、
  // 要么先换汇，两种都会占用这笔港币现金，不能当它不存在。
  const inFlight = getProjectFundsInFlight(userId);
  const committed = ['HKD', 'USD', 'CNY']
    .reduce((s, c) => s + convertToHKD(inFlight[c] || 0, c), 0);
  const threshold = Math.max(0, Number(mmfSweep.threshold) || 0);
  const usable = Math.max(0, available - committed);
  const rounded = Math.floor(Math.max(0, usable - threshold) / 1000) * 1000;
  const min = Number(fund?.minInvestment) || 10000;
  return {
    fund,
    available,
    committed,
    threshold,
    min,
    // 低于起投不扫（不是「按起投额补齐」——那会动到保留金额）
    sweepable: rounded >= min ? rounded : 0,
    belowMin: rounded > 0 && rounded < min,
    raw: rounded,
  };
}

export function myMmfSweepOrders(userId = currentUser.id) {
  return fundOrders.filter(o => o.userId === userId
    && o.fundId === MMF_FUND_ID
    && o.source === 'mmf-sweep');
}

export function sweepToMmf({ amount = null, trigger = 'manual' } = {}) {
  const q = getMmfSweepQuote();
  if (!q.fund) return { ok: false, error: '产品未上架' };
  // PI 门控（2026-12-06）：基金申购在基金页由 PI 拦截，闲置资金页是第二个入口，
  // 不能在这里绕过去；非 PI 用户只能看额度，不能扫入。
  if (getPiStatusForUser(currentUser.id) !== PI_STATUS.APPROVED) {
    return { ok: false, error: '需完成 PI 认证方可申购' };
  }
  const amt = amount == null ? q.sweepable : Math.floor(Number(amount) / 1000) * 1000;
  if (!(amt > 0)) return { ok: false, error: '没有可扫入的闲置资金' };
  if (amt < q.min) return { ok: false, error: '低于起投金额' };
  if (amt > q.sweepable) return { ok: false, error: '超出本次可扫入金额' };
  const res = submitFundOrder({
    fundId: MMF_FUND_ID,
    currency: 'HKD',
    amount: amt,
    instant: true,
    source: 'mmf-sweep',
  });
  if (!res.ok) return res;
  logAudit({
    operator: trigger === 'auto' ? '系统' : '用户',
    category: 'fundProduct',
    action: '申购',
    target: q.fund.name,
    targetId: res.order?.id || '',
    note: `闲置资金${trigger === 'auto' ? '自动' : '手动'}扫入 HKD ${amt.toLocaleString()}`,
  });
  return { ok: true, order: res.order, amount: amt };
}

// 入金核销后自动扫入一次（approveDepositRequest 末尾调用）。只认演示账户 + HKD：
// 其他客户的钱不归本端管，其他币种不在货基的申购范围。
function maybeAutoSweepOnDeposit(userId) {
  if (!mmfSweep.enabled || userId !== currentUser.id) return null;
  const q = getMmfSweepQuote(userId);
  if (q.sweepable <= 0) return null;
  const res = sweepToMmf({ amount: q.sweepable, trigger: 'auto' });
  if (res.ok) {
    pushNotification({
      type: 'fund',
      title: '闲置资金已自动申购',
      body: '按授权将 {amt} 自动申购了货币市场基金，可随时赎回。',
      args: { amt: `HK$${Number(res.amount).toLocaleString()}` },
    }, userId);
  }
  return res;
}

// ========== 数币法币通道（VATP，2026-12-15 定稿） ==========
// 授权状态（刷新保留）；签署证据在 agreementRecords（type=vatp-auto-convert），两者分开——
// 与 mmf-sweep 同构：开关可以关掉，签署记录不删，「曾经授权过」本身是审计事实。
// 演示账户默认已授权开启（定稿）；自动兑换只对演示账户生效（同 mmf-sweep 先例，其他客户的钱不归本端管）。
export const VATP_AUTO_TERMS = { version: 'v1.0', updatedAt: '2026-12-15' };

export const vatpAutoConvert = {
  enabled: true,
  enabledAt: '2026-12-14 09:30:00',
};

export function hasAgreedVatp(userId = currentUser.id) {
  return agreementRecords.some(r => r.userId === userId
    && r.type === 'vatp-auto-convert'
    && r.termsVersion === VATP_AUTO_TERMS.version);
}

export function agreeVatpAutoConvert(operator = '用户') {
  if (!isFeatureLive('vatp')) return null;
  const rec = {
    id: `ar${Date.now()}`,
    userId: currentUser.id,
    type: 'vatp-auto-convert',
    agreementIds: ['vatp-auto-convert'],
    versions: [VATP_AUTO_TERMS.version],
    termsVersion: VATP_AUTO_TERMS.version,
    signedAt: formatNow(),
    signatureImage: null,
  };
  agreementRecords.unshift(rec);
  logAudit({
    operator,
    category: 'crypto',
    action: 'sign',
    target: `${currentUser.name || '用户'}`,
    targetId: rec.id,
    note: `数币充值自动兑换授权（${VATP_AUTO_TERMS.version}）`,
  });
  Storage.save();
  return rec;
}

export function setVatpAutoConvert(enabled, operator = '用户') {
  if (!isFeatureLive('vatp')) return { ok: false, error: '功能暂未开放' };
  if (enabled && !hasAgreedVatp()) return { ok: false, error: '请先签署授权' };
  vatpAutoConvert.enabled = !!enabled;
  vatpAutoConvert.enabledAt = enabled ? formatNow() : null;
  logAudit({
    operator,
    category: 'crypto',
    action: enabled ? 'enable' : 'disable',
    target: `${currentUser.name || '用户'}`,
    targetId: '',
    note: `数币充值自动兑换${enabled ? '开启' : '关闭'}`,
  });
  Storage.save();
  return { ok: true };
}

export function rejectFundOrder(orderId, reason = '', operator = '运营专员') {
  const order = fundOrders.find(o => o.id === orderId);
  if (!order) return { ok: false, error: '单据不存在' };
  if (order.status !== FUND_ORDER_STATUS.PENDING) return { ok: false, error: '单据状态已变更，请刷新' };
  const now = formatNow();
  order.status = FUND_ORDER_STATUS.REJECTED;
  order.rejectReason = reason;
  order.confirmedBy = operator;
  order.updatedAt = now;
  order.history = [...(order.history || []), { type: 'rejected', timestamp: now, actor: operator, note: reason || '驳回' }];
  releaseRedemptionFreeze(order);
  const isRedeem = order.type === 'redeem';
  logAudit({ operator, category: 'fundProduct', action: isRedeem ? '驳回基金赎回' : '驳回基金申购', target: order.fundName, targetId: order.id, note: reason });
  pushNotification({
    type: 'fund',
    title: isRedeem ? '赎回未通过' : '申购未通过',
    body: '{fund} {kind}申请未通过{reason}。', args: { fund: order.fundName, kind: isRedeem ? '赎回' : '申购', reason: reason ? `：${reason}` : '' },
  }, order.userId);
  Storage.save();
  return { ok: true, order };
}

// 用户撤销（仅本人、仅待确认）
export function cancelFundOrder(orderId, userId = currentUser.id) {
  const order = fundOrders.find(o => o.id === orderId);
  if (!order || order.userId !== userId) return { ok: false, error: '单据不存在' };
  if (order.status !== FUND_ORDER_STATUS.PENDING) return { ok: false, error: '仅待确认的申请可撤销' };
  const now = formatNow();
  order.status = FUND_ORDER_STATUS.CANCELLED;
  order.updatedAt = now;
  order.history = [...(order.history || []), { type: 'cancelled', timestamp: now, actor: 'user', note: '用户撤销' }];
  releaseRedemptionFreeze(order);
  Storage.save();
  return { ok: true, order };
}

export function myFundOrders(userId = currentUser.id) {
  return fundOrders
    .filter(o => o.userId === userId)
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function myFundStatements(userId = currentUser.id) {
  return fundStatements.filter(s => !s.userId || s.userId === userId);
}

// 资产聚合（只读）：现金 + 持仓市值 + 收益。跨币种一律折合 HKD 展示。
export function getFundPortfolio(userId = currentUser.id) {
  const rows = fundHoldings
    .filter(h => h.userId === userId && h.shares > 0)
    .map(h => {
      const fund = funds.find(f => f.id === h.fundId);
      const nav = latestNav(fund);
      const currency = h.currency
        || (Array.isArray(fund?.currency) ? fund.currency[0] : fund?.currency)
        || 'HKD';
      // 在途赎回份额仍计入市值：提交只冻结份额、钱还没到账，剔除会让总资产在提交瞬间掉一块
      // 行级先落到最小单位（2026-12-14）：份额 × 3 位净值会留下浮点尾数，明细四舍五入后求和与合计差一分。
      const marketValue = roundToMinor(h.shares * nav, currency);
      const unrealized = roundToMinor(marketValue - h.costAmount, currency);
      const realized = h.realizedPnl || 0;
      const pnl = unrealized + realized;
      return {
        ...h,
        currency,
        fundName: h.fundName || fund?.name || h.fundId,
        // 基金首页（2026-12-05）：净值日期是逐只基金的事实，净值频率不同（周频/月频），
        // 顶部不能用一个「昨日」盖住全部；source 用于「代销 / 自营」标签。
        navDate: fund?.navMeta?.lastNavDate || null,
        navCadence: fund?.navMeta?.cadence || 'weekly',
        source: fund?.source || 'external',
        nav,
        marketValue,
        unrealizedPnl: unrealized,
        realizedPnl: realized,
        pnl,
        pnlPct: h.costAmount > 0 ? (pnl / h.costAmount) * 100 : 0,
        redeemInfo: getHoldingRedeemInfo(h),
      };
    });

  // 顶部「净值更新至」取所有持仓里最近的一个公布日；全空时显示「待公布」。
  const latestNavDate = rows
    .map(r => r.navDate)
    .filter(Boolean)
    .sort()
    .slice(-1)[0] || null;

  const cash = ['HKD', 'USD', 'CNH'].map(cur => {
    // 冻结、可用与基金/项目/出金/换汇/数币转换同源；总额 = 余额 = 可用 + 冻结。
    return getCashPosition(cur, userId);
  });

  const availableHKD = cash.reduce((s, c) => s + convertToHKD(c.available, c.currency), 0);
  const frozenHKD = cash.reduce((s, c) => s + convertToHKD(c.frozen, c.currency), 0);
  // 合计 = 各行折 HKD 后再求和：保证明细里能看到的分位加起来等于合计（不是"先求和再折算"）。
  const marketValueHKD = roundToMinor(
    rows.reduce((s, r) => s + roundToMinor(convertToHKD(r.marketValue, r.currency), 'HKD'), 0),
    'HKD',
  );
  const costHKD = rows.reduce((s, r) => s + convertToHKD(r.costAmount, r.currency), 0);
  const realizedHKD = rows.reduce((s, r) => s + convertToHKD(r.realizedPnl || 0, r.currency), 0);
  const pnlHKD = (marketValueHKD - costHKD) + realizedHKD;
  const pendingRedeemShares = rows.reduce((s, r) => s + (r.frozenShares || 0), 0);
  const pendingRedeemHKD = rows.reduce((s, r) => s + convertToHKD((r.frozenShares || 0) * r.nav, r.currency), 0);

  return {
    rows,
    cash,
    availableHKD,
    frozenHKD,
    cashHKD: availableHKD + frozenHKD,
    marketValueHKD,
    costHKD,
    realizedHKD,
    pendingRedeemShares,
    pendingRedeemHKD,
    latestNavDate,
    pnlHKD,
    pnlPct: costHKD > 0 ? (pnlHKD / costHKD) * 100 : 0,
    totalHKD: availableHKD + frozenHKD + marketValueHKD,
  };
}

export const events = [
  {
    id: 'e1',
    projectId: null,
    projectName: 'OpenAI',
    sector: '量子计算',
    coverImage: 'images/e1-quantum-roadshow.jpg',
    type: 'online',
    title: 'QuantumCore 量子计算路演',
    date: seedShiftDate(EVENT_SEED_SHIFTS.e1),  // 演示用：始终为今天（相对化 2026-11-23）
    time: currentHourRange(),  // 演示用：始终为当前小时 → isEventLive 判「进行中」
    timezone: 'HKT',
    description: '本次路演將由QuantumCore CEO張振宇先生介紹公司最新技術進展、商業化規劃和本輪投資機會。活動設有Q&A環節，參會者可以實時提問。',
    agenda: [
      { time: '14:00', topic: '开场 & 公司简介' },
      { time: '14:15', topic: '室温量子比特原型机技术展示' },
      { time: '14:45', topic: '商业化路径与 IPO 时间表' },
      { time: '15:10', topic: 'Q&A 互动问答' },
    ],
    highlights: [
      '室温量子比特原型机首次面向投资人公开演示',
      'CEO 分享公司技术路线与最新经营进展',
      '会后可与管理层一对一交流尽调',
    ],
    speakerBio: '前 Google 量子计算研究员，主导室温量子比特路线研发，拥有多项核心专利。',
    joinNote: '线上会议 · 报名成功后，会议链接将在活动前 24 小时通过站内通知及邮件发送。',
    joinUrl: 'https://us06web.zoom.us/j/83852001177',
    status: 'upcoming',
    speaker: '張振宇 (CEO)',
    capacity: null,
    registered: 67,
  },
  {
    id: 'e2',
    projectId: null,
    projectName: 'SpaceX',
    sector: '生物医药',
    coverImage: 'images/e2-biotech-clinical.jpg',
    type: 'offline',   // 2026-12-01：改成「线下 · 进行中」样例（原来六种组合缺这一格）
    title: 'BioNova 临床数据解读会',
    date: seedShiftDate(EVENT_SEED_SHIFTS.e2),  // 今天（相对化 2026-11-23）
    time: currentHourRange(1, 1),  // 当前小时前后各留 1 小时 → isEventLive 判「进行中」
    timezone: 'HKT',
    description: 'BioNova CSO将详细解读核心管线BN-001的最新临床II期数据，并讨论PROTAC技术在肿瘤治疗领域的未来发展前景。',
    agenda: [
      { time: '15:00', topic: '开场 & 管线概览' },
      { time: '15:10', topic: 'BN-001 临床 II 期数据深度解读' },
      { time: '15:50', topic: 'PROTAC 平台技术壁垒讨论' },
      { time: '16:10', topic: 'Q&A 互动问答' },
    ],
    highlights: [
      'BN-001 最新临床数据首次公开解读',
      'CSO 现场回应市场关注的疗效与安全性问题',
      '会后可预约一对一尽调沟通',
    ],
    speakerBio: '前中科院上海药物所教授，PROTAC 平台核心技术创始人。',
    joinNote: '线下 · 请按活动地址前往。',
    joinUrl: null,
    location: '香港岛 中环 干诺道中 8 号 交易广场 2 座 38 楼 HighBlock 会议室',
    status: 'upcoming',
    speaker: 'Dr. 王思远 (CSO)',
    capacity: 40,   // 2026-12-01：线下场次给容量，列表与详情才显示「已报/总容纳」
    registered: 45,
  },
  {
    id: 'e3',
    projectId: null,
    projectName: 'OpenAI',
    sector: '量子计算',
    coverImage: 'images/e3-quantum-lab.jpg',
    type: 'offline',
    title: '参观日：QuantumCore 香港实验室',
    date: seedShiftDate(EVENT_SEED_SHIFTS.e3),  // -2 天 → 已超时（签到/归档/驳回重审分支）
    time: '10:00-12:00',
    timezone: 'HKT',
    location: '新界沙田 香港科学园 科技大道西 8 号 QuantumCore 量子计算中心 3 楼',
    description: '实地参观QuantumCore位于香港科学园的量子计算实验室，亲眼观看室温量子比特原型机的运行演示。名额有限，仅限已注册投资人。',
    agenda: [
      { time: '10:00', topic: '集合 & 安全须知' },
      { time: '10:20', topic: '实验室参观：室温量子比特原型机演示' },
      { time: '11:20', topic: '研发团队答疑' },
      { time: '11:50', topic: '自由交流 & 散场' },
    ],
    highlights: [
      '近距离观看室温量子比特原型机真实运行',
      'CTO 全程讲解核心技术与研发节奏',
      '可当面与技术团队深入交流尽调',
    ],
    speakerBio: 'MIT 物理学博士，主导量子比特芯片从原型到工程化的全过程。',
    joinNote: '线下 · 请于活动开始前 15 分钟凭报名手机号签到，凭预约名单入场。',
    streamUrl: 'https://live.example.com/quantumcore-lab-visit',
    status: 'upcoming',
    speaker: 'Dr. Lisa Wong (CTO)',
    capacity: 30,
    registered: 22,
  },
  {
    id: 'e4',
    projectId: null,
    projectName: '字節跳動',
    sector: '机器人',
    coverImage: 'images/e4-robot-demo.jpg',
    type: 'online',
    title: 'SkyNet 仓储自动化演示',
    date: seedShiftDate(EVENT_SEED_SHIFTS.e4),  // +14 天（相对化 2026-11-23）
    time: '14:00-15:00',
    timezone: 'HKT',
    description: 'SkyNet Robotics将进行AMR产品现场演示，展示其在真实仓储环境下的运行效果，并分享与头部物流企业的合作案例。',
    agenda: [
      { time: '14:00', topic: '开场 & 公司发展历程' },
      { time: '14:15', topic: 'AMR 实机运行演示' },
      { time: '14:40', topic: '头部物流客户合作案例' },
      { time: '15:00', topic: 'Q&A 互动问答' },
    ],
    highlights: [
      'AMR 实机在模拟仓储场景中的运行演示',
      'CEO 分享与大疆、头部物流的合作经验',
      '现场演示自研 SLAM 算法精度',
    ],
    speakerBio: '前大疆技术总监，主导 AMR 核心算法与产品架构设计。',
    joinNote: '线上会议 · 报名成功后，会议链接将在活动前 24 小时通过站内通知及邮件发送。',
    joinUrl: 'https://meeting.tencent.com/dm/SkyNet-Demo',
    status: 'upcoming',
    speaker: '林志远 (CEO)',
    capacity: null,
    registered: 88,
  },
  {
    id: 'e5',
    projectId: null,
    projectName: 'Aurora FinTech',
    sector: '金融科技',
    coverImage: 'images/e5-rwa-fintech.jpg',
    type: 'online',
    title: 'Aurora FinTech：RWA 与私募市场',
    date: seedShiftDate(EVENT_SEED_SHIFTS.e5),  // +21 天（相对化 2026-11-23）
    time: '16:00-17:30',
    timezone: 'HKT',
    description: 'Aurora FinTech CEO将分享RWA代币化的最新行业趋势、监管动态和平台的商业化策略。',
    agenda: [
      { time: '16:00', topic: 'RWA 代币化行业趋势与监管动态' },
      { time: '16:30', topic: '平台架构与合规路径' },
      { time: '17:00', topic: '商业化策略与展望' },
      { time: '17:15', topic: 'Q&A 互动问答' },
    ],
    highlights: [
      'RWA 代币化在私募二级市场的应用前景',
      '团队来自高盛、币安、腾讯的实战经验',
      '会后可预约一对一深入交流',
    ],
    speakerBio: '前高盛 VP，深谙数字资产与私募市场交叉领域。',
    joinNote: '线上会议 · 报名成功后，会议链接将在活动前 24 小时通过站内通知及邮件发送。',
    joinUrl: 'https://us06web.zoom.us/j/86523177409',
    status: 'upcoming',
    speaker: '黄天佑 (CEO)',
    capacity: null,
    registered: 92,
  },
  {
    id: 'e6',
    projectId: null,
    projectName: 'DeepSeek',
    sector: '新能源',
    coverImage: 'images/e6-energy-ipo.jpg',
    type: 'online',
    title: 'GreenCell 投资人交流会',
    date: seedShiftDate(EVENT_SEED_SHIFTS.e6),  // -40 天 → 已结束（相对化 2026-11-23）
    time: '14:00-15:30',
    timezone: 'HKT',
    description: 'GreenCell管理层介绍公司经营进展与未来发展战略。',
    agenda: [
      { time: '14:00', topic: '经营进展回顾' },
      { time: '14:30', topic: '未来发展战略' },
      { time: '15:00', topic: '公司治理与研发规划介绍' },
      { time: '15:15', topic: 'Q&A 互动问答' },
    ],
    highlights: [
      '管理层分享公司近期经营进展',
      '固态电池量产与客户订单最新进展',
      '回放可在活动后查看',
    ],
    speakerBio: '前宁德时代研究院副院长，固态电池领域专家。',
    status: 'past',
    speaker: 'Dr. 陈国栋 (CEO)',
    capacity: null, // 线上无容量（历史残留 100 已清，2026-08-12 线上统一 capacity: null）
    registered: 95,
  },
  {
    id: 'e7',
    projectId: null,
    projectName: "HighBlock",
    sector: '财富管理',
    coverImage: 'images/e7-market-outlook.jpg',
    type: 'offline',   // 2026-12-01：改成「线下 · 即将开始」样例
    title: '2026 夏季私募市场展望',
    date: seedShiftDate(EVENT_SEED_SHIFTS.e7),  // +30 天（相对化 2026-11-23）
    time: '19:00-20:30',
    timezone: 'HKT',
    description: 'HighBlock 研究院年度分享：解析下半年私募市场趋势、新经济赛道估值逻辑与高净值配置建议，并预告四季度上新项目。',
    agenda: [
      { time: '19:00', topic: '下半年私募市场趋势总览' },
      { time: '19:30', topic: '新经济赛道估值逻辑拆解' },
      { time: '20:00', topic: '高净值配置建议' },
      { time: '20:15', topic: '四季度上新项目预告 & Q&A' },
    ],
    highlights: [
      '研究院下半年配置策略首次公开',
      '四季度上新项目提前预告',
      '首席策略师在线答疑',
    ],
    speakerBio: '专注大中华区另类资产配置研究，十年私募市场从业经验。',
    joinNote: '线下 · 请按活动地址前往。',
    joinUrl: null,
    location: '香港岛 湾仔 博览道 1 号 香港会议展览中心 展览厅 3E',
    status: 'upcoming',
    speaker: 'HighBlock 研究院 · 首席策略师',
    capacity: 120,
    registered: 126,
  },
];

// ── 项目线上认购（2026-12-05）─────────────────────────────────────────────
// 项目档案（projects）保持「投研档案 + 咨询由头」不变；「开放认购」是独立的
// 业务事件，另开 projectOfferings：有记录且 open → 线上认购，wait → 额度意向，
// 无记录 → 咨询 / 已结束。这样 72 条档案的发布指纹不受影响（教训十三）。
export const projectOfferings = [
  {
    projectId: 'p2',
    status: 'open',
    currency: 'USD',
    minAmount: 50000,
    targetAmount: 5000000,       // 本轮总额度：进度环分母（后台可改）
    increment: 10000,
    nav: 1,                 // 认购成本净值：份额 = 金额 / nav
    shareClass: 'SPV 份额',
    type: 'SPV 直接持股',
    structure: '开曼 SPV · 单一项目',
    entryFee: '2%（认购时）',
    exitFee: '无',
    riskLevel: '中高风险',     // 与 getSuitability 的 riskRankOf 对齐
    openUntil: '2026-12-31',
  },
  {
    projectId: 'p9',
    status: 'open',
    currency: 'USD',
    minAmount: 100000,
    targetAmount: 10000000,       // 本轮总额度：进度环分母（后台可改）
    increment: 10000,
    nav: 1,
    shareClass: 'SPV 份额',
    type: 'SPV 直接持股',
    structure: '开曼 SPV · 单一项目',
    entryFee: '2%（认购时）',
    exitFee: '无',
    riskLevel: '高风险',     // 高于 u1 的进取型（4）→ 演示适当性错配与 RO 复核
    openUntil: '2027-01-31',
  },
  {
    projectId: 'p10',
    status: 'wait',          // 本轮额度已满，仍可登记意向
    currency: 'USD',
    minAmount: 100000,
    targetAmount: 8000000,       // 本轮总额度：进度环分母（后台可改）
    increment: 10000,
    nav: 1,
    shareClass: 'SPV 份额',
    type: 'SPV 直接持股',
    structure: '开曼 SPV · 单一项目',
    entryFee: '2%（认购时）',
    exitFee: '无',
    riskLevel: '高风险',
    openUntil: null,
  },
  {
    projectId: 'p4',
    status: 'wait',
    currency: 'USD',
    minAmount: 100000,
    targetAmount: 6000000,       // 本轮总额度：进度环分母（后台可改）
    increment: 10000,
    nav: 1,
    shareClass: 'SPV 份额',
    type: 'SPV 直接持股',
    structure: '开曼 SPV · 单一项目',
    entryFee: '2%（认购时）',
    exitFee: '无',
    riskLevel: '高风险',
    openUntil: null,
  },
];

// 认购订单：signed → frozen → pending_confirm → confirmed / refunded；cancelled = 用户撤销。
// 资金口径沿用基金申购：签约即占用可用余额，确认才扣款，退款只是解冻——
// 不落 wallet.frozen，避免与基金/换汇两个冻结位打架。
// 种子只留一条「待定价确权」，让订单卡与步骤条在默认演示里就有内容。
export const projectOrders = [
  {
    id: 'PO20261201-0001',
    userId: 'u1',
    userName: '张三',
    projectId: 'p10',
    amount: 50000,
    currency: 'USD',
    status: 'pending_confirm',
    signedAt: '2026-12-01 10:20',
    frozenAt: '2026-12-01 10:20',
    confirmedAt: null,
    refundedAt: null,
    cancelledAt: null,
    signature: null,          // 种子没有签名图，详情页按「已签署（演示）」处理
    agreementVersion: 'v1.0',
    riskLevel: '高风险',
    nav: 1,
  },
  // 演示分支：当前用户的一笔已撤销认购（2026-12-15）。只进「已结束」组，不占额度、
  // 不参与进度环与可用余额（PROJECT_ORDER_ACTIVE 不含 cancelled）。
  {
    id: 'PO20261204-0009',
    userId: 'u1',
    userName: '张三',
    projectId: 'p2',
    amount: 2000000,
    currency: 'USD',
    status: 'cancelled',
    signedAt: '2026-12-04 09:10',
    frozenAt: '2026-12-04 09:10',
    confirmedAt: null,
    refundedAt: null,
    cancelledAt: '2026-12-04 10:20',
    signature: null,
    agreementVersion: 'v1.0',
    riskLevel: '中高风险',
    nav: 1,
  },
  // 其他客户的在途认购（2026-12-10）：进度环的分母与分子都来自订单，
  // 只留 u1 一笔 5 万时环永远是 0–1%，看起来像「没做」。
  // 这些订单不改变 u1 的余额与「我的认购」，只让在售额度有真实进度。
  { id: 'PO20261118-0002', userId: 'u2', userName: '李四', projectId: 'p2', amount: 1800000, currency: 'USD', status: 'signed', signedAt: '2026-11-18 14:10', frozenAt: '2026-11-18 14:10', confirmedAt: null, refundedAt: null, cancelledAt: null, signature: null, agreementVersion: 'v1.0', riskLevel: '中高风险', nav: 1 },
  { id: 'PO20261122-0003', userId: 'u3', userName: '王五', projectId: 'p2', amount: 1300000, currency: 'USD', status: 'signed', signedAt: '2026-11-22 09:35', frozenAt: '2026-11-22 09:35', confirmedAt: null, refundedAt: null, cancelledAt: null, signature: null, agreementVersion: 'v1.0', riskLevel: '中高风险', nav: 1 },
  { id: 'PO20261202-0004', userId: 'u2', userName: '李四', projectId: 'p9', amount: 2500000, currency: 'USD', status: 'signed', signedAt: '2026-12-02 11:05', frozenAt: '2026-12-02 11:05', confirmedAt: null, refundedAt: null, cancelledAt: null, signature: null, agreementVersion: 'v1.0', riskLevel: '高风险', nav: 1 },
  { id: 'PO20261205-0005', userId: 'u3', userName: '王五', projectId: 'p9', amount: 1000000, currency: 'USD', status: 'signed', signedAt: '2026-12-05 16:40', frozenAt: '2026-12-05 16:40', confirmedAt: null, refundedAt: null, cancelledAt: null, signature: null, agreementVersion: 'v1.0', riskLevel: '高风险', nav: 1 },
  { id: 'PO20261128-0006', userId: 'u2', userName: '李四', projectId: 'p10', amount: 5000000, currency: 'USD', status: 'signed', signedAt: '2026-11-28 10:15', frozenAt: '2026-11-28 10:15', confirmedAt: null, refundedAt: null, cancelledAt: null, signature: null, agreementVersion: 'v1.0', riskLevel: '高风险', nav: 1 },
  { id: 'PO20261130-0007', userId: 'u3', userName: '王五', projectId: 'p10', amount: 2950000, currency: 'USD', status: 'signed', signedAt: '2026-11-30 15:20', frozenAt: '2026-11-30 15:20', confirmedAt: null, refundedAt: null, cancelledAt: null, signature: null, agreementVersion: 'v1.0', riskLevel: '高风险', nav: 1 },
  { id: 'PO20261125-0008', userId: 'u2', userName: '李四', projectId: 'p4', amount: 6000000, currency: 'USD', status: 'signed', signedAt: '2026-11-25 13:50', frozenAt: '2026-11-25 13:50', confirmedAt: null, refundedAt: null, cancelledAt: null, signature: null, agreementVersion: 'v1.0', riskLevel: '高风险', nav: 1 },
];

// ── 全景财富（2026-12-05）──────────────────────────────────────────────────
// 外部资产是用户自行填报的只读聚合，平台不核验、不托管、不计入交易可用余额。
// liquidity 三档对应「多久能调动」：t0 即时 / t30 一个月内 / locked 锁定期。
export const externalAssets = [
  {
    id: 'ea1', userId: 'u1', name: '滙豐銀行儲蓄', type: 'bank', currency: 'HKD',
    value: 2800000, liquidity: 't0', note: '活期', updatedAt: '2026-12-01',
  },
  {
    id: 'ea2', userId: 'u1', name: '友邦儲蓄保險', type: 'insurance', currency: 'HKD',
    value: 1500000, liquidity: 'locked', note: '2029 年到期', updatedAt: '2026-12-01',
  },
  {
    id: 'ea3', userId: 'u1', name: '西貢物業', type: 'property', currency: 'HKD',
    value: 6800000, liquidity: 'locked', note: '自住', updatedAt: '2026-12-01',
  },
];

// 质押提款意向（2026-12-05）：原型只登记意向，不做真实授信与放款。
export const pledgeDraws = [
  {
    id: 'PL20261120-0001', userId: 'u1', userName: '张三',
    amount: 200000, currency: 'HKD', status: 'requested',
    note: '短期周转', at: '2026-11-20 14:10',
  },
];

// ── 多主体视图（2026-12-05）────────────────────────────────────────────────
// 业务不开展阶段只做只读合并：个人账户走实时聚合，BVI / 信托用种子数字。
// 不并入资产页总资产——多主体之间还有划转、权限与受益人问题，那些是二期。
export const entityAccounts = [
  {
    id: 'ent-bvi', userId: 'u1', type: 'bvi',
    name: 'HighBlock Holdings (BVI) Ltd', short: 'BVI 公司',
    cashHKD: 1200000, fundHKD: 800000, projectHKD: 2500000,
    note: '投資控股平台',
  },
  {
    id: 'ent-trust', userId: 'u1', type: 'trust',
    name: '張氏家族信託', short: '家族信托',
    cashHKD: 3000000, fundHKD: 1500000, projectHKD: 0,
    note: '2024 年設立',
  },
];

// ── 税务状态（2026-12-05）────────────────────────────────────────────────────
// 只读展示，不接真实申报；字段按家办客群最常问的三项：税务居民、W-8BEN、CRS。
export const taxProfiles = [
  {
    userId: 'u1',
    residency: '香港',
    tinMasked: 'HK****1234',
    w8: { form: 'W-8BEN', status: 'submitted', effectiveFrom: '2024-01-01', expiresAt: '2027-12-31' },
    crs: { status: 'reported', year: '2025', jurisdiction: '香港' },
  },
];

// 适当性复核（2026-12-05）：RPQ 低于产品评级时，不冻结资金，转 RO 人工复核。
// 通过后（approved）才允许该用户认购该项目；驳回需重新提交。
// 种子留空：p9（高风险）打开时先看到「提交适当性复核」，提交后后台才出现记录。
export const suitabilityReviews = [];

// 后台问卷记录（2026-08-13 多用户化）：以项目为核心维度，每条记录带投资人身份（userId/investorNo/investorName）
// 用户侧消费时必须按 investorNo === getInvestorNo(currentUser.id) 过滤（ProjectDetail/ProjectMarket/Search/ProjectHeat/Subscriptions）
export const subscriptions = [
  // ── 当前用户（u1 张三 INV-0001）—— 用户侧演示数据 ──
  {
    id: 's1',
    userId: 'u1', investorNo: 'INV-0001', investorName: '张三',
    projectId: 'p4',
    projectName: 'DeepSeek',
    amount: 3000000,
    status: 'signed',
    createdAt: '2026-07-10 09:30:15',
    orderNo: 'SUB20260710093015',
    updatedAt: '2026-07-18 14:22:40',
    allocatedAt: '2026-07-12 11:00:00',
    freezeDeadline: '2026-07-13 11:00:00',
    notes: '已完成',
    shares: 375,
    frozenAmount: 3000000,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [],                  // 无合规标记
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-07-10 09:30:15',
      ipAddress: '192.168.1.100',
    },
    documentViewLogs: [            // 文件查看日志
      { documentType: 'agreement', viewedAt: '2026-07-18 14:18:00', duration: 120 },
    ],
    history: [
      { type: 'settled', timestamp: '2026-07-18 14:22:40', actor: 'system', note: '已标记完成', amount: -3000000 },
      { type: 'signed', timestamp: '2026-07-18 14:18:22', actor: 'platform', note: '已标记完成' },
      { type: 'allocated', timestamp: '2026-07-12 11:00:00', actor: 'platform', note: '已转客户经理跟进' },
      { type: 'submitted', timestamp: '2026-07-10 09:30:15', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's2',
    userId: 'u1', investorNo: 'INV-0001', investorName: '张三',
    projectId: 'p3',
    projectName: '字節跳動',
    amount: 1000000,
    status: 'allocated',
    createdAt: '2026-07-25 16:40:02',
    orderNo: 'SUB20260725164002',
    updatedAt: '2026-07-28 10:12:47',
    allocatedAt: '2026-07-28 10:12:47',
    freezeDeadline: null,
    notes: '客户经理跟进',
    shares: null,
    frozenAmount: 1000000,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [],                  // 无合规标记
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-07-25 16:40:02',
      ipAddress: '192.168.1.100',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'allocated', timestamp: '2026-07-28 10:12:47', actor: 'platform', note: '已转客户经理跟进' },
      { type: 'submitted', timestamp: '2026-07-25 16:40:02', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's3',
    userId: 'u1', investorNo: 'INV-0001', investorName: '张三',
    projectId: 'p2',
    projectName: 'SpaceX',
    amount: 3000000,
    status: 'submitted',
    createdAt: '2026-07-29 11:05:48',
    orderNo: 'SUB20260729110548',
    updatedAt: '2026-07-29 11:05:48',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [                    // 大额交易标记
      {
        type: 'large_transaction',
        status: 'pending',
        riskLevel: 'medium',
        reviewId: 'ltx2',
        createdAt: '2026-07-29 11:05:48',
      },
    ],
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-07-29 11:05:48',
      ipAddress: '192.168.1.100',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'submitted', timestamp: '2026-07-29 11:05:48', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's4',
    userId: 'u1', investorNo: 'INV-0001', investorName: '张三',
    projectId: 'p6',
    projectName: '可靈AI',
    amount: 500000,
    status: 'unallocated',
    createdAt: '2026-06-20 14:22:10',
    orderNo: 'SUB20260620142210',
    updatedAt: '2026-07-05 09:08:31',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '本轮已结束，如有需要可再次咨询',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [],                  // 无合规标记（金额较小）
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-06-20 14:22:10',
      ipAddress: '192.168.1.100',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'unallocated', timestamp: '2026-07-05 09:08:31', actor: 'platform', note: '本次提交暂无进一步安排' },
      { type: 'submitted', timestamp: '2026-06-20 14:22:10', actor: 'user', note: '提交咨询记录' },
    ],
  },

  // ── p1 QuantumCore（raising）：3 位投资人待协调（waitlist 3 人，演示排队） ──
  {
    id: 's5',
    userId: 'u11', investorNo: 'INV-5581', investorName: '陈伟强',
    projectId: 'p1',
    projectName: 'OpenAI',
    amount: 5000000,
    status: 'submitted',
    createdAt: '2026-08-01 10:20:00',
    orderNo: 'SUB20260801102000',
    updatedAt: '2026-08-01 10:20:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [                    // 大额交易标记（二级审查）
      {
        type: 'large_transaction',
        status: 'pending',
        riskLevel: 'medium',
        reviewId: 'ltx3',
        createdAt: '2026-08-01 10:20:00',
      },
    ],
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-08-01 10:20:00',
      ipAddress: '10.0.0.50',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'submitted', timestamp: '2026-08-01 10:20:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's6',
    userId: 'u12', investorNo: 'INV-3345', investorName: '刘雅婷',
    projectId: 'p1',
    projectName: 'OpenAI',
    amount: 3000000,
    status: 'submitted',
    createdAt: '2026-08-02 14:05:00',
    orderNo: 'SUB20260802140500',
    updatedAt: '2026-08-02 14:05:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [                    // 大额交易标记
      {
        type: 'large_transaction',
        status: 'pending',
        riskLevel: 'medium',
        reviewId: 'ltx4',
        createdAt: '2026-08-02 14:05:00',
      },
    ],
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-08-02 14:05:00',
      ipAddress: '10.0.0.51',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'submitted', timestamp: '2026-08-02 14:05:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's7',
    userId: 'u13', investorNo: 'INV-7721', investorName: '赵国强',
    projectId: 'p1',
    projectName: 'OpenAI',
    amount: 10000000,
    status: 'submitted',
    createdAt: '2026-08-03 09:45:00',
    orderNo: 'SUB20260803094500',
    updatedAt: '2026-08-03 09:45:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [                    // 大额交易标记（三级审查）
      {
        type: 'large_transaction',
        status: 'pending',
        riskLevel: 'high',
        reviewId: 'ltx5',
        createdAt: '2026-08-03 09:45:00',
      },
    ],
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-08-03 09:45:00',
      ipAddress: '10.0.0.52',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'submitted', timestamp: '2026-08-03 09:45:00', actor: 'user', note: '提交咨询记录' },
    ],
  },

  // ── p2 BioNova：2 位投资人待协调（含张三 s3） ──
  {
    id: 's8',
    userId: 'u14', investorNo: 'INV-9087', investorName: '林婉仪',
    projectId: 'p2',
    projectName: 'SpaceX',
    amount: 1000000,
    status: 'submitted',
    createdAt: '2026-08-05 16:30:00',
    orderNo: 'SUB20260805163000',
    updatedAt: '2026-08-05 16:30:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [],                  // 无合规标记
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-08-05 16:30:00',
      ipAddress: '10.0.0.53',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'submitted', timestamp: '2026-08-05 16:30:00', actor: 'user', note: '提交咨询记录' },
    ],
  },

  // ── p3 SkyNet：4 位投资人（1 signed + 2 allocated + 1 submitted 排队，演示顺延+上位） ──
  {
    id: 's9',
    userId: 'u15', investorNo: 'INV-6604', investorName: '周志远',
    projectId: 'p3',
    projectName: '字節跳動',
    amount: 2000000,
    status: 'allocated',
    createdAt: '2026-08-08 11:00:00',
    orderNo: 'SUB20260808110000',
    updatedAt: '2026-08-10 10:00:00',
    allocatedAt: '2026-08-10 10:00:00',
    freezeDeadline: '2026-08-11 10:00:00',
    notes: '客户经理跟进',
    shares: null,
    frozenAmount: 2000000,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [],                  // 无合规标记
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-08-08 11:00:00',
      ipAddress: '10.0.0.54',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'allocated', timestamp: '2026-08-10 10:00:00', actor: 'platform', note: '已转客户经理跟进' },
      { type: 'submitted', timestamp: '2026-08-08 11:00:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's10',
    userId: 'u16', investorNo: 'INV-2219', investorName: '吴美琪',
    projectId: 'p3',
    projectName: '字節跳動',
    amount: 1500000,
    status: 'signed',
    createdAt: '2026-07-20 15:10:00',
    orderNo: 'SUB20260720151000',
    updatedAt: '2026-07-26 09:40:00',
    allocatedAt: '2026-07-22 11:00:00',
    freezeDeadline: '2026-07-23 11:00:00',
    notes: '已完成',
    shares: 187,
    frozenAmount: 1500000,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [],                  // 无合规标记
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-07-20 15:10:00',
      ipAddress: '10.0.0.55',
    },
    documentViewLogs: [            // 文件查看日志
      { documentType: 'agreement', viewedAt: '2026-07-26 09:35:00', duration: 90 },
    ],
    history: [
      { type: 'settled', timestamp: '2026-07-26 09:40:00', actor: 'system', note: '已标记完成', amount: -1500000 },
      { type: 'signed', timestamp: '2026-07-26 09:35:00', actor: 'platform', note: '已标记完成' },
      { type: 'allocated', timestamp: '2026-07-22 11:00:00', actor: 'platform', note: '已转客户经理跟进' },
      { type: 'submitted', timestamp: '2026-07-20 15:10:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's11',
    userId: 'u17', investorNo: 'INV-1132', investorName: '郑嘉豪',
    projectId: 'p3',
    projectName: '字節跳動',
    amount: 10000000,
    status: 'submitted',
    createdAt: '2026-08-06 09:15:00',
    orderNo: 'SUB20260806091500',
    updatedAt: '2026-08-06 09:15:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [                    // 大额交易标记（三级审查）
      {
        type: 'large_transaction',
        status: 'pending',
        riskLevel: 'high',
        reviewId: 'ltx6',
        createdAt: '2026-08-06 09:15:00',
      },
    ],
    riskAcknowledgement: {         // 风险确认
      confirmed: true,             // 已确认
      confirmedAt: '2026-08-06 09:15:00',
      ipAddress: '10.0.0.56',
    },
    documentViewLogs: [],          // 暂无文件查看记录
    history: [
      { type: 'submitted', timestamp: '2026-08-06 09:15:00', actor: 'user', note: '提交咨询记录' },
    ],
  },

  // ── 扩充数据（2026-08-13：每个项目多造几条，提升后台列表/抽屉演示体验） ──
  {
    id: 's12',
    userId: 'u18', investorNo: 'INV-4405', investorName: '黄志明',
    projectId: 'p1',
    projectName: 'OpenAI',
    amount: 8000000,
    status: 'submitted',
    createdAt: '2026-08-04 13:40:00',
    orderNo: 'SUB20260804134000',
    updatedAt: '2026-08-04 13:40:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    // AML合规字段（2026-08-26 新增）
    amlFlags: [                    // 大额交易标记（三级审查）
      {
        type: 'large_transaction',
        status: 'pending',
        riskLevel: 'high',
        reviewId: 'ltx7',
        createdAt: '2026-08-04 13:40:00',
      },
    ],
    riskAcknowledgement: { confirmed: true, confirmedAt: '2026-08-04 13:40:00', ipAddress: '10.0.0.57' },
    documentViewLogs: [],
    history: [
      { type: 'submitted', timestamp: '2026-08-04 13:40:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's13',
    userId: 'u19', investorNo: 'INV-9032', investorName: '周淑怡',
    projectId: 'p1',
    projectName: 'OpenAI',
    amount: 2000000,
    status: 'submitted',
    createdAt: '2026-08-05 10:05:00',
    orderNo: 'SUB20260805100500',
    updatedAt: '2026-08-05 10:05:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    amlFlags: [],
    riskAcknowledgement: { confirmed: true, confirmedAt: '2026-08-05 10:05:00', ipAddress: '10.0.0.58' },
    documentViewLogs: [],
    history: [
      { type: 'submitted', timestamp: '2026-08-05 10:05:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's14',
    userId: 'u20', investorNo: 'INV-6618', investorName: '郭子豪',
    projectId: 'p2',
    projectName: 'SpaceX',
    amount: 4000000,
    status: 'submitted',
    createdAt: '2026-08-07 09:30:00',
    orderNo: 'SUB20260807093000',
    updatedAt: '2026-08-07 09:30:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    frozenAmount: 0,
    amlFlags: [
      { type: 'large_transaction', status: 'pending', riskLevel: 'medium', reviewId: 'ltx8', createdAt: '2026-08-07 09:30:00' },
    ],
    riskAcknowledgement: { confirmed: true, confirmedAt: '2026-08-07 09:30:00', ipAddress: '10.0.0.59' },
    documentViewLogs: [],
    history: [
      { type: 'submitted', timestamp: '2026-08-07 09:30:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's15',
    userId: 'u21', investorNo: 'INV-2254', investorName: '邓丽华',
    projectId: 'p2',
    projectName: 'SpaceX',
    amount: 3000000,
    status: 'allocated',
    createdAt: '2026-08-06 15:20:00',
    orderNo: 'SUB20260806152000',
    updatedAt: '2026-08-10 14:00:00',
    allocatedAt: '2026-08-10 14:00:00',
    freezeDeadline: '2026-08-11 14:00:00',
    notes: '客户经理跟进',
    shares: null,
    frozenAmount: 3000000,
    amlFlags: [
      { type: 'large_transaction', status: 'approved', riskLevel: 'medium', reviewId: 'ltx9', createdAt: '2026-08-06 15:20:00' },
    ],
    riskAcknowledgement: { confirmed: true, confirmedAt: '2026-08-06 15:20:00', ipAddress: '10.0.0.60' },
    documentViewLogs: [],
    history: [
      { type: 'allocated', timestamp: '2026-08-10 14:00:00', actor: 'platform', note: '已转客户经理跟进' },
      { type: 'submitted', timestamp: '2026-08-06 15:20:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's16',
    userId: 'u22', investorNo: 'INV-7743', investorName: '罗天宇',
    projectId: 'p3',
    projectName: '字節跳動',
    amount: 3000000,
    status: 'signed',
    createdAt: '2026-07-15 11:00:00',
    orderNo: 'SUB20260715110000',
    updatedAt: '2026-07-20 10:00:00',
    allocatedAt: '2026-07-17 09:00:00',
    freezeDeadline: '2026-07-18 09:00:00',
    notes: '已完成',
    shares: 375,
    frozenAmount: 3000000,
    history: [
      { type: 'settled', timestamp: '2026-07-20 10:00:00', actor: 'system', note: '已标记完成', amount: -3000000 },
      { type: 'signed', timestamp: '2026-07-20 09:55:00', actor: 'platform', note: '已标记完成' },
      { type: 'allocated', timestamp: '2026-07-17 09:00:00', actor: 'platform', note: '已转客户经理跟进' },
      { type: 'submitted', timestamp: '2026-07-15 11:00:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's17',
    userId: 'u23', investorNo: 'INV-3351', investorName: '梁静怡',
    projectId: 'p3',
    projectName: '字節跳動',
    amount: 1000000,
    status: 'unallocated',
    createdAt: '2026-07-22 10:00:00',
    orderNo: 'SUB20260722100000',
    updatedAt: '2026-07-28 16:00:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '本轮已结束，如有需要可再次咨询',
    shares: null,
    frozenAmount: 0,
    amlFlags: [],
    riskAcknowledgement: { confirmed: true, confirmedAt: '2026-07-22 10:00:00', ipAddress: '10.0.0.62' },
    documentViewLogs: [],
    history: [
      { type: 'unallocated', timestamp: '2026-07-28 16:00:00', actor: 'platform', note: '本次提交暂无进一步安排' },
      { type: 'submitted', timestamp: '2026-07-22 10:00:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's18',
    userId: 'u24', investorNo: 'INV-8809', investorName: '孙建华',
    projectId: 'p4',
    projectName: 'DeepSeek',
    amount: 2000000,
    status: 'signed',
    createdAt: '2026-07-08 14:00:00',
    orderNo: 'SUB20260708140000',
    updatedAt: '2026-07-15 10:30:00',
    allocatedAt: '2026-07-10 10:00:00',
    freezeDeadline: '2026-07-11 10:00:00',
    notes: '已完成',
    shares: 250,
    frozenAmount: 2000000,
    amlFlags: [],
    riskAcknowledgement: { confirmed: true, confirmedAt: '2026-07-08 14:00:00', ipAddress: '10.0.0.63' },
    documentViewLogs: [
      { documentType: 'agreement', viewedAt: '2026-07-15 10:25:00', duration: 80 },
    ],
    history: [
      { type: 'settled', timestamp: '2026-07-15 10:30:00', actor: 'system', note: '已标记完成', amount: -2000000 },
      { type: 'signed', timestamp: '2026-07-15 10:25:00', actor: 'platform', note: '已标记完成' },
      { type: 'allocated', timestamp: '2026-07-10 10:00:00', actor: 'platform', note: '已转客户经理跟进' },
      { type: 'submitted', timestamp: '2026-07-08 14:00:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
  {
    id: 's20',
    userId: 'u26', investorNo: 'INV-5562', investorName: '陈嘉敏',
    projectId: 'p6',
    projectName: '可靈AI',
    amount: 300000,
    status: 'unallocated',
    createdAt: '2026-06-25 09:30:00',
    orderNo: 'SUB20260625093000',
    updatedAt: '2026-07-08 15:00:00',
    allocatedAt: null,
    freezeDeadline: null,
    notes: '本轮已结束，如有需要可再次咨询',
    shares: null,
    frozenAmount: 0,
    history: [
      { type: 'unallocated', timestamp: '2026-07-08 15:00:00', actor: 'platform', note: '本次提交暂无进一步安排' },
      { type: 'submitted', timestamp: '2026-06-25 09:30:00', actor: 'user', note: '提交咨询记录' },
    ],
  },
];

// ── amlFlags 字段对齐迁移（T1）：统一 PRD 结构 {type, level, triggeredAt, resolvedAt, resolvedBy, resolutionNote} ──
// PRD 08-数据字典 §4.1：amlFlags = [{ type, level, triggeredAt, resolvedAt, resolvedBy, resolutionNote }]
// level 语义 = 标记层级（大额交易按金额派生 one/two/three；其他类型沿用风险等级低/中/高）
// 迁移为纯函数：模块加载 + Storage.load 恢复旧快照后各调用一次（旧快照绕过模块级迁移的修复点）

// 大额交易审查层级：按金额派生（300万=one / 500万=two / 800万=three）
function deriveLargeTxLevel(amount) {
  const amt = Number(amount) || 0;
  if (amt >= 8000000) return 'three';
  if (amt >= 5000000) return 'two';
  if (amt >= 3000000) return 'one';
  return null;
}

// 归一化单个 amlFlag（对象补齐 PRD 字段；兼容字符串旧格式）
function normalizeAmlFlag(flag, ctx) {
  if (typeof flag === 'string') return { type: flag, level: 'low', triggeredAt: ctx?.triggeredAt || null, resolvedAt: null, resolvedBy: null, resolutionNote: null };
  if (typeof flag !== 'object' || flag === null) return null;
  const f = { ...flag };
  // level：大额交易按金额派生审查层级；其余沿用 riskLevel（若存在）兜底 low
  if (!f.level) {
    const lv = deriveLargeTxLevel(ctx?.amount);
    if (lv) f.level = lv;
    else if (f.riskLevel) f.level = f.riskLevel;
    else f.level = 'low';
  }
  if (!f.triggeredAt) f.triggeredAt = f.createdAt || ctx?.triggeredAt || null;
  if (!f.resolvedAt) f.resolvedAt = null;
  if (!f.resolvedBy) f.resolvedBy = null;
  if (!f.resolutionNote) f.resolutionNote = f.resolvedNote || null;
  delete f.createdAt;
  delete f.resolvedNote;
  return f;
}

// subscription amlFlags 归一化
export function normalizeSubscriptionAmlFlags() {
  subscriptions.forEach(sub => {
    if (!Array.isArray(sub.amlFlags)) return;
    sub.amlFlags = sub.amlFlags
      .map(flag => normalizeAmlFlag(flag, { amount: sub.amount, triggeredAt: sub.createdAt }))
      .filter(Boolean);
  });
}

// transaction amlFlags 归一化（旧格式 string[] → object[]）
export function normalizeTransactionAmlFlags() {
  transactions.forEach(tx => {
    if (!Array.isArray(tx.amlFlags) || tx.amlFlags.length === 0) return;
    tx.amlFlags = tx.amlFlags
      .map(flag => normalizeAmlFlag(flag, { amount: tx.amount, triggeredAt: tx.createdAt || null }))
      .filter(Boolean);
    delete tx.amlNote;
  });
}

// 模块加载：对 mock 初始数据执行一次
normalizeSubscriptionAmlFlags();

/* 项目持仓（存量持仓由运营录入，APP 只回显，2026-12-03；含历史线下认购）。
   三档覆盖演示：浮盈 / 浮亏 / 有累计分红——只有一条时「亏损」与「分红」两个分支永远看不见。
   projectId 必须填：没它就无法链接到项目档案，退出分配与事件校验也匹配不到这条持仓。 */
export const holdings = [
  {
    id: 'h1',
    userId: 'u1',
    projectId: 'p4',
    projectName: 'DeepSeek',
    shares: 375,
    costBasis: 3000000,
    currentValue: 3600000,
    lastUpdated: '2026-07-29',
    valuationSource: '最近一轮融资估值',
    return: 20.0,
    dividendReceived: 0,   // 累计分红（投后分红发放回流，2026-08-14）
  },
  {
    id: 'h2',
    userId: 'u1',
    projectId: 'p1',
    projectName: 'OpenAI',
    shares: 1200,
    costBasis: 4800000,
    currentValue: 4200000,
    lastUpdated: '2026-09-30',
    valuationSource: '第三方估值',
    return: -12.5,
    dividendReceived: 0,
  },
  {
    id: 'h3',
    userId: 'u1',
    projectId: 'p18',
    projectName: '國星宇航',
    shares: 2500,
    costBasis: 2000000,
    currentValue: 2300000,
    lastUpdated: '2026-10-31',
    valuationSource: '管理人估值',
    return: 15.0,
    dividendReceived: 120000,   // 已发放分红，不进 return（那是市值涨幅）
  },
];

/** 项目持仓估值来源短名（2026-12-14）：摘要行空间有限，只显示短名；
    完整叫法在持仓详情页的「估值来源」。 */
export const VALUATION_SOURCE_SHORT = {
  '最近一轮融资估值': '融资估值',
  '第三方估值': '第三方估值',
  '管理人估值': '管理人估值',
};

/** 项目持仓汇总（2026-12-03）：投资页 hero 用。
    pnl = 市值 − 成本 + 累计分红；return 字段只做校验，不参与计算
    （种子里手写的百分比一旦与两个金额不一致，页面就会出现「+20% 但金额对不上」）。 */
export function getProjectPortfolio(userId = currentUser.id) {
  const rows = holdings.filter((h) => h.userId === userId && Number(h.shares) > 0);
  const cost = rows.reduce((n, h) => n + (Number(h.costBasis) || 0), 0);
  const value = rows.reduce((n, h) => n + (Number(h.currentValue) || 0), 0);
  const dividend = rows.reduce((n, h) => n + (Number(h.dividendReceived) || 0), 0);
  const pnl = value - cost + dividend;
  return { rows, cost, value, dividend, pnl, pnlPct: cost > 0 ? (pnl / cost) * 100 : 0 };
}

/* ── 资产总览（2026-12-07）──────────────────────────────────────────────────
   把财富页（项目 + 基金）与资金页（现金）合到一张屏上，只算平台内资产；
   外部自报（externalAssets）留给二期，不进总额。
   阶梯按「钱此刻是什么状态」拆，四档残差兜底，合计恒等于平台资产；
   分布按资产主题归桶（现金单列，基金按产品/类型，项目按赛道）；
   收益来源拆四项：项目市值变动 + 基金浮动盈亏 + 已发放分红 + 基金赎回收益。 */
const FUND_BUCKET = { f1: 'ai', 'f1-usd': 'ai', f2: 'us-ipo', f8: 'multi' };
const OVERVIEW_BUCKET_LABEL = {
  cash: '现金',
  ai: 'AI 与算力',
  'us-ipo': '美股 IPO',
  aerospace: '航空航天',
  multi: '多策略 FOF',
  money: '货币市场基金',
  fixed: '固定收益',
  other: '其他',
};

function overviewFundBucket(fund) {
  if (!fund) return 'other';
  if (FUND_BUCKET[fund.id]) return FUND_BUCKET[fund.id];
  if (fund.type === '货币市场') return 'money';
  if (fund.type === '固定收益') return 'fixed';
  if (fund.type === '多策略') return 'multi';
  return 'other';
}

function overviewSectorBucket(sector) {
  if (!sector || sector === '其他' || !SECTOR_NAMES.includes(sector)) return 'other';
  if (sector === 'AI') return 'ai';
  if (sector === '航空航天') return 'aerospace';
  return `sector:${sector}`;
}

// 百分比保留两位；最后一项吸收舍入残差，保证各段相加 = 100.00。
function overviewWithPct(rows, base) {
  if (!(base > 0) || rows.length === 0) return rows.map((r) => ({ ...r, pct: 0 }));
  const out = rows.map((r) => ({ ...r, pct: Math.round((r.value / base) * 10000) / 100 }));
  const diff = Math.round((100 - out.reduce((s, r) => s + r.pct, 0)) * 100) / 100;
  if (diff) out[out.length - 1].pct = Math.round((out[out.length - 1].pct + diff) * 100) / 100;
  return out;
}

export function getPlatformTotalHKD(userId = currentUser.id) {
  return getFundPortfolio(userId).totalHKD + getProjectPortfolio(userId).value;
}

export function getPlatformOverview(userId = currentUser.id) {
  const totalHKD = getPlatformTotalHKD(userId);
  if (!(totalHKD > 0)) {
    return { totalHKD: 0, ladder: [], distribution: [], pnl: 0, attribution: [] };
  }
  const fp = getFundPortfolio(userId);
  const pp = getProjectPortfolio(userId);

  const inFlight = getProjectFundsInFlight(userId);
  const inFlightHKD = ['HKD', 'USD', 'CNY']
    .reduce((s, c) => s + convertToHKD(inFlight[c] || 0, c), 0);
  const available = Math.max(0, fp.availableHKD - inFlightHKD);
  const redeemable = fp.rows.reduce(
    (s, r) => s + convertToHKD(roundToMinor((r.redeemInfo?.redeemable || 0) * r.nav, r.currency), r.currency), 0,
  );
  const lockedFund = fp.rows.reduce(
    (s, r) => s + convertToHKD(roundToMinor((r.redeemInfo?.locked || 0) * r.nav, r.currency), r.currency), 0,
  );
  const locked = lockedFund + pp.value;
  // 残差：冻结、在途认购/提现、待确认份额都落这里；四档相加必须等于总额。
  const frozen = Math.max(0, totalHKD - available - redeemable - locked);
  const ladder = overviewWithPct([
    { key: 'available', value: available },
    { key: 'redeemable', value: redeemable },
    { key: 'frozen', value: frozen },
    { key: 'locked', value: locked },
  ], totalHKD);

  const buckets = new Map();
  const addBucket = (key, value) => {
    if (!(value > 0)) return;
    buckets.set(key, (buckets.get(key) || 0) + value);
  };
  addBucket('cash', fp.cashHKD);
  fp.rows.forEach((r) => addBucket(
    overviewFundBucket(funds.find((f) => f.id === r.fundId)),
    convertToHKD(r.marketValue, r.currency),
  ));
  pp.rows.forEach((h) => addBucket(
    // 消费侧按 projectId join 项目主数据，不读发布快照里的旧赛道。
    overviewSectorBucket(projects.find((p) => p.id === h.projectId)?.sector),
    Number(h.currentValue) || 0,
  ));
  let distribution = [...buckets.entries()]
    .map(([key, value]) => ({
      key,
      label: key.startsWith('sector:') ? key.slice(7) : (OVERVIEW_BUCKET_LABEL[key] || '其他'),
      value,
    }))
    .sort((a, b) => b.value - a.value);
  if (distribution.length > 6) {
    const top = distribution.slice(0, 5);
    const tail = distribution.slice(5).reduce((s, b) => s + b.value, 0);
    const other = top.find((b) => b.key === 'other');
    if (other) other.value += tail;
    else top.push({ key: 'other', label: OVERVIEW_BUCKET_LABEL.other, value: tail });
    distribution = top;
  }
  distribution = overviewWithPct(distribution, totalHKD);

  const projectGain = pp.value - pp.cost;
  const dividend = pp.dividend;
  const fundNav = fp.pnlHKD - fp.realizedHKD;
  const fundRealized = fp.realizedHKD;
  const pnl = projectGain + dividend + fundNav + fundRealized;
  const raw = [
    { key: 'project', value: projectGain },
    { key: 'fund-nav', value: fundNav },
    { key: 'dividend', value: dividend },
    { key: 'fund-realized', value: fundRealized },
  ].filter((r) => Math.abs(r.value) >= 0.005);
  // 负收益时占比失去可读性：只给金额，不给份额。
  const attribution = pnl > 0 ? overviewWithPct(raw, pnl) : raw.map((r) => ({ ...r, pct: null }));

  return { totalHKD, ladder, distribution, pnl, attribution };
}

/** 后台登记 / 更新项目持仓（2026-12-04）：一期项目持仓为存量数据（含历史线下认购），
    此前运营没有任何录入入口，客户端只能看种子。同一用户 + 同一项目 = 一条持仓（覆盖更新）。 */
export function upsertProjectHolding(payload = {}, operator = '') {
  const userId = String(payload.userId || '').trim();
  const projectId = String(payload.projectId || '').trim();
  const project = projects.find((p) => p.id === projectId);
  if (!userId || !project) return { ok: false, error: '用户或项目不存在' };
  const shares = Number(payload.shares);
  const costBasis = Number(payload.costBasis);
  const currentValue = Number(payload.currentValue);
  const dividendReceived = Number(payload.dividendReceived) || 0;
  if (!(shares > 0)) return { ok: false, error: '份额必须大于 0' };
  if (!(costBasis >= 0) || !(currentValue >= 0)) return { ok: false, error: '成本与市值不能为负' };
  if (dividendReceived < 0) return { ok: false, error: '累计分红不能为负' };
  const idx = holdings.findIndex((h) => h.userId === userId && h.projectId === projectId);
  const prev = idx >= 0 ? holdings[idx] : null;
  const prevDividend = prev ? Number(prev.dividendReceived) || 0 : 0;
  const valuationSource = String(payload.valuationSource || prev?.valuationSource || '最近一轮融资估值').trim();
  if (!Object.prototype.hasOwnProperty.call(VALUATION_SOURCE_SHORT, valuationSource)) {
    return { ok: false, error: '估值来源不合法' };
  }
  // 合并保留旧字段（2026-12-15）：后台表单只编辑可见数字，不能把
  // valuationSource（估值来源）与确权时落下的原币快照（originalCurrency/Amount/fxRate/fxDate）抹掉。
  const rec = {
    ...(prev || {}),
    id: prev ? prev.id : `h${Date.now()}`,
    userId,
    projectId,
    projectName: project.title,
    shares,
    costBasis,
    currentValue,
    lastUpdated: payload.lastUpdated || formatNow().slice(0, 10),
    valuationSource,
    return: costBasis > 0 ? Math.round(((currentValue - costBasis) / costBasis) * 1000) / 10 : 0,
    dividendReceived,
  };
  if (idx >= 0) holdings[idx] = rec;
  else holdings.unshift(rec);
  // 累计分红增加时补一条发放记录：只改累计数会让「分红记录」与持仓对不上。
  const dividendDelta = dividendReceived - prevDividend;
  if (dividendDelta > 0) {
    dividendRecords.unshift({
      id: `dv${Date.now()}`,
      userId,
      projectId,
      projectName: project.title,
      shares,
      perShare: Math.round((dividendDelta / shares) * 100) / 100,
      amount: dividendDelta,
      payDate: rec.lastUpdated,
      status: 'paid',
    });
  }
  logAudit({
    operator: operator || '运营',
    category: 'holding',
    action: idx >= 0 ? 'update' : 'create',
    target: project.title,
    targetId: rec.id,
    note: `${shares} 份 · 成本 ${costBasis} · 市值 ${currentValue}`,
  });
  Storage.save();
  return { ok: true, holding: rec };
}

// ========== 投后分红记录（2026-12-03） ==========
// holdings.dividendReceived 是累计数，页面只能显示一行合计；这里补「哪一笔、哪天、每股多少」。
// 只读回显：发放动作在后台「投后分红」（data.js 已有 applyDividend），客户端不发起。
export const dividendRecords = [
  {
    id: 'dv1',
    userId: 'u1',
    projectId: 'p18',
    projectName: '國星宇航',
    shares: 2500,
    perShare: 48,
    amount: 120000,
    payDate: '2026-09-15',
    status: 'paid',
  },
  {
    id: 'dv2',
    userId: 'u1',
    projectId: 'p4',
    projectName: 'DeepSeek',
    shares: 375,
    perShare: 80,
    amount: 30000,
    payDate: '2026-12-20',
    status: 'pending',
  },
];

export function getProjectDividends(userId = currentUser.id) {
  return dividendRecords
    .filter((r) => r.userId === userId)
    .slice()
    .sort((a, b) => String(b.payDate).localeCompare(String(a.payDate)));
}

// ========== 风险测评 / 适当性（2026-12-03） ==========
// 产品侧已有 riskLevel（低/中低/中/中高/高），此前没有用户侧的风险承受等级，
// 申购前缺少「卖方尽责」的匹配结论。这里存最近一次测评结果（每人一条，重测覆盖）。
// 档位与评分口径是原型约定，正式档位以 P0-2（Jackson 审批）为准。
export const RISK_LEVELS = [
  { level: 1, label: '保守型', min: 6, max: 9, tone: 'plain' },
  { level: 2, label: '稳健型', min: 10, max: 13, tone: 'info' },
  { level: 3, label: '平衡型', min: 14, max: 17, tone: 'gold' },
  { level: 4, label: '进取型', min: 18, max: 21, tone: 'warn' },
  { level: 5, label: '激进型', min: 22, max: 24, tone: 'warn' },
];

const RISK_RANK = {
  低风险: 1,
  中低风险: 2,
  中风险: 3,
  中高风险: 4,
  高风险: 5,
};

export function riskRankOf(label) {
  return RISK_RANK[label] || 0;
}

// 种子里给当前用户一条「进取型」：f1（中高风险）仍可申购，高风险产品仍会被匹配结论拦住，
// 两个分支在演示里都能走到。
export const riskAssessments = [
  {
    userId: 'u1',
    level: 4,
    label: '进取型',
    score: 20,
    answers: [4, 3, 3, 3, 4, 3],
    at: '2026-09-12 10:00',
  },
];

export function getRiskAssessment(userId = currentUser.id) {
  return riskAssessments.find((r) => r.userId === userId) || null;
}

export function saveRiskAssessment({ score, level, label, answers }, userId = currentUser.id) {
  const rec = { userId, score, level, label, answers, at: formatNow() };
  const i = riskAssessments.findIndex((r) => r.userId === userId);
  if (i >= 0) riskAssessments[i] = rec;
  else riskAssessments.unshift(rec);
  logAudit({ operator: currentUser.name || '投资人', category: 'risk', action: 'assess', target: label, targetId: userId, note: `风险测评 ${score} 分` });
  Storage.save();
  return rec;
}

const RISK_ASSESSMENT_VALID_MONTHS = 12;

/** 风险测评有效期（12 个月，正式口径待 P0-2）；无测评返回 null。 */
export function riskAssessmentValidUntil(rec = getRiskAssessment()) {
  if (!rec?.at) return null;
  const d = new Date(String(rec.at).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + RISK_ASSESSMENT_VALID_MONTHS);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function riskAssessmentExpired(rec) {
  const until = riskAssessmentValidUntil(rec);
  if (!until) return true;
  return Date.now() > new Date(`${until}T23:59:59`).getTime();
}

/** 申购前的适当性结论。返回：
    - missing：未测评或测评已过期（expired 标记区分两者）
    - mismatch：用户等级低于产品风险等级
    - match：匹配 */
export function getSuitability(fund, userId = currentUser.id) {
  const assessment = getRiskAssessment(userId);
  const fundRank = riskRankOf(fund?.riskLevel);
  if (!assessment) return { state: 'missing', assessment: null, fundRank, expired: false };
  if (riskAssessmentExpired(assessment)) {
    return { state: 'missing', assessment, fundRank, expired: true };
  }
  if (fundRank > 0 && assessment.level < fundRank) return { state: 'mismatch', assessment, fundRank, expired: false };
  return { state: 'match', assessment, fundRank, expired: false };
}

export const transactions = [
  {
    id: 't21',
    orderNo: genOrderNo('TX', '2026-06-20 09:00:00'),
    type: 'withdraw',
    amount: 250000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-06-20',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T21-202606200900',
  },
  {
    id: 't22',
    orderNo: genOrderNo('TX', '2026-06-25 14:30:00'),
    type: 'deposit',
    amount: 1500000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-06-25',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T22-202606251430',
  },
  {
    id: 't1',
    orderNo: genOrderNo('TX', '2026-07-05 10:00:00'),
    type: 'deposit',
    amount: 5000000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-07-05',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T1-202607051000',
    // 合规标记（2026-08-26 新增）
    amlFlags: ['large_amount'],
    amlNote: '单笔大额存款，需人工审核',
  },
  {
    id: 't2',
    orderNo: genOrderNo('TX', '2026-07-10 09:30:15'),
    type: 'subscription',
    amount: 3000000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-07-10',
    projectName: 'DeepSeek',
    reference: 'T2-202607100930',
    // 合规标记（2026-08-26 新增）
    amlFlags: ['large_amount'],
    amlNote: '大额咨询，已完成风险评估',
  },
  {
    id: 't3',
    orderNo: genOrderNo('TX', '2026-07-15 14:00:00'),
    type: 'deposit',
    amount: 200000,
    currency: 'USD',
    status: 'completed',
    createdAt: '2026-07-15',
    method: '跨境电汇',
    bank: '星展银行（香港）',
    cardNo: '7810 4523 0091 2345',
    reference: 'T3-202607151400',
  },
  {
    id: 't5',
    orderNo: genOrderNo('TX', '2026-07-18 16:45:00'),
    type: 'withdraw',
    amount: 500000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-07-18',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T5-202607181645',
  },
  {
    id: 't6',
    orderNo: genOrderNo('TX', '2026-07-20 10:15:00'),
    type: 'deposit',
    amount: 1000000,
    currency: 'CNY',
    status: 'completed',
    createdAt: '2026-07-20',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T6-202607201015',
  },
  {
    id: 't7',
    orderNo: genOrderNo('TX', '2026-07-22 15:40:00'),
    type: 'subscription',
    amount: 1500000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-07-22',
    projectName: 'OpenAI',
    reference: 'T7-202607221540',
  },
  {
    id: 't8',
    orderNo: genOrderNo('TX', '2026-07-25 11:05:00'),
    type: 'exit',
    amount: 3600000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-07-25',
    projectName: 'DeepSeek',
    reference: 'T8-202607251105',
    // 合规标记（2026-08-26 新增）
    amlFlags: ['large_amount', 'frequent_exit'],
    amlNote: '大额退出，需确认资金来源',
  },
  {
    id: 't10',
    orderNo: genOrderNo('TX', '2026-07-28 17:20:00'),
    type: 'deposit',
    amount: 2000000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-07-28',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T10-202607281720',
    // 合规标记（2026-08-26 新增）
    amlFlags: ['large_amount'],
    amlNote: '大额存款',
  },
  {
    id: 't11',
    orderNo: genOrderNo('TX', '2026-07-30 10:35:00'),
    type: 'subscription',
    amount: 800000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-07-30',
    projectName: 'BioNova Biotech',
    reference: 'T11-202607301035',
  },
  {
    id: 't12',
    orderNo: genOrderNo('TX', '2026-08-01 14:10:00'),
    type: 'withdraw',
    amount: 300000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-08-01',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T12-202608011410',
  },
  {
    id: 't13',
    orderNo: genOrderNo('TX', '2026-08-03 09:25:00'),
    type: 'deposit',
    amount: 500000,
    currency: 'USD',
    status: 'completed',
    createdAt: '2026-08-03',
    method: '跨境电汇',
    bank: '星展银行（香港）',
    cardNo: '7810 4523 0091 2345',
    reference: 'T13-202608030925',
    // 合规标记（2026-08-26 新增）
    amlFlags: ['cross_border', 'suspicious'],
    amlNote: '跨境电汇，来源国高风险，需进一步调查',
  },
  {
    id: 't15',
    orderNo: genOrderNo('TX', '2026-08-05 11:45:00'),
    type: 'subscription',
    amount: 1000000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-08-05',
    projectName: '字節跳動',
    reference: 'T15-202608051145',
  },
  {
    id: 't16',
    orderNo: genOrderNo('TX', '2026-08-06 15:15:00'),
    type: 'exit',
    amount: 1200000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-08-06',
    projectName: 'BioNova Biotech',
    reference: 'T16-202608061515',
  },
  {
    id: 't17',
    orderNo: genOrderNo('TX', '2026-08-08 10:20:00'),
    type: 'withdraw',
    amount: 400000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-08-08',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T17-202608081020',
  },
  {
    id: 't18',
    orderNo: genOrderNo('TX', '2026-08-10 13:40:00'),
    type: 'deposit',
    amount: 600000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-08-10',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T18-202608101340',
    // 合规标记（2026-08-26 新增）
    amlFlags: ['structure_break'],
    amlNote: '疑似拆分交易，需核查',
  },
  {
    id: 't19',
    orderNo: genOrderNo('TX', '2026-08-12 09:55:00'),
    type: 'subscription',
    amount: 2000000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-08-12',
    projectName: '可靈AI',
    reference: 'T19-202608120955',
  },
  // 2026-11-11 港币入金（2026-11-18 补）：日结单的「当日变动」要有入金分支可演示。
  // 金额不另加进钱包余额——9,000,000 本来就是这些历史流水沉淀下来的总额，这笔是其中一段。
  // 日期选 11-11 而不是 11-12：两条日结单共用同一份当前余额（仓库没有日终快照），
  // 放在 11-12 就会出现「当天入金 20 万、差额却写 0.00」的自相矛盾。
  {
    id: 't23',
    orderNo: genOrderNo('TX', '2026-11-11 10:20:00'),
    type: 'deposit',
    amount: 200000,
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-11-11',
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    reference: 'T23-202611111020',
  },
  // 2026-12-08 换汇已完成样例（对应换汇申请 fx2）：列表的「已完成」只出流水、不出申请单，
  // reqId 回链申请详情，才有实际成交汇率与银行参考号可对账（卖出 USD 20,000 × 7.805 = 156,100）。
  {
    id: 't24',
    orderNo: genOrderNo('TX', `${seedShiftDate(-9)} 17:10:05`),
    type: 'exchange',
    amount: 156100,
    currency: 'HKD',
    status: 'completed',
    createdAt: seedShiftDate(-9),
    method: 'USD→HKD',
    reference: `FX${String(seedShiftDate(-9)).replace(/-/g, '')}171005`,
    reqId: 'fx2',
  },
];

// ── transaction amlFlags 归一化（T1）：string[] → object[]（模块加载执行一次） ──
normalizeTransactionAmlFlags();

export const assetHistory = [
  { date: '2025-08', total: 10500000 },
  { date: '2025-09', total: 11200000 },
  { date: '2025-10', total: 12100000 },
  { date: '2025-11', total: 11700000 },
  { date: '2025-12', total: 12600000 },
  { date: '2026-01', total: 13400000 },
  { date: '2026-02', total: 13800000 },
  { date: '2026-03', total: 14200000 },
  { date: '2026-04', total: 15300000 },
  { date: '2026-05', total: 14800000 },
  { date: '2026-06', total: 16200000 },
  { date: '2026-07', total: 18100000 },
];

export function getProjectById(id) {
  return projects.find(p => p.id === id);
}

export function getEventsByProject(projectId) {
  // 项目 ↔ 路演双关联方向（2026-08-12 后台勾选路演引入 project.events 聚合）：
  // ① project.events = 项目聚合的路演 id 数组（后台可编辑，多选）
  // ② event.projectId = 路演归属项目（mock 预置数据）
  // 两方向都命中则返回该项目的相关路演（去重）。
  const proj = getProjectById(projectId);
  const byIdArray = (proj?.events || []).map(id => events.find(e => e.id === id)).filter(Boolean);
  const byOwnership = events.filter(e => e.projectId === projectId);
  const seen = new Set();
  return [...byIdArray, ...byOwnership].filter(e => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

export function getUpcomingEvents() {
  return events.filter(e => e.status === 'upcoming');
}

export function getProjectSubscriptions(projectId) {
  return subscriptions.filter(s => s.projectId === projectId);
}

export const subscriptionStatusLabels = {
  // 2026-10-22 RO 整改：申购链路整体改为问卷口径（文件已提交 → 客户经理跟进 → 已结束）
  // 2026-12-03 修正：allocated 曾与 signed 合并显示「已完成」，与后台「跟进中」直接冲突——
  // 客户经理刚接手，客户看到的却是「已完成」；且同一标签下一个形成持仓、一个没有。
  // 现与后台对齐：allocated=跟进中 / signed=已结束。「已完成」不再用于咨询状态
  // （投资语境里它必被读成成交，而这一步只是线下跟进办结）。
  submitted: '文件已提交',
  allocated: '跟进中',
  signed: '已结束',
  unallocated: '暂无需推进',
};

export const historyTypeLabels = {
  submitted: '提交问卷',
  allocated: '转客户经理跟进',
  frozen: '资金冻结',
  unfrozen: '资金释放',
  signed: '标记完成',
  settled: '份额确认',
  unallocated: '暂无需推进',
};

export const actorLabels = {
  user: '本人',
  platform: '平台',
  system: '系统',
};

export const projectStageColors = {
  'B轮': '#f59e0b',
  'C轮': '#f97316',
  'C+轮': '#8b5cf6',
  '未上市': '#2E7D32',
};

export function getProjectStageSlug(stage) {
  if (stage === 'B轮') return 'b';
  if (stage === 'C轮') return 'c';
  if (stage === 'C+轮') return 'c-plus';
  if (stage === '未上市') return 'unlisted';
  return '';
}

export function getProjectHeroGradient(sector) {
  // 12 赛道各一档（无封面时的底色；有封面的项目走 coverImage，此表只服务后台预览与旧组件）
  const gradients = {
    AI: 'linear-gradient(135deg, #122D5E 0%, #3B5C8F 100%)',
    '互联网': 'linear-gradient(135deg, #1F4E79 0%, #4C86B0 100%)',
    '航空航天': 'linear-gradient(135deg, #0B1B33 0%, #3C5A7C 100%)',
    '机器人': 'linear-gradient(135deg, #243B55 0%, #5B7C99 100%)',
    '先进制造': 'linear-gradient(135deg, #2C3E50 0%, #607D8B 100%)',
    '芯片与算力': 'linear-gradient(135deg, #10233F 0%, #2F6B8F 100%)',
    '电子与材料': 'linear-gradient(135deg, #3B3B4F 0%, #7A6F5A 100%)',
    '新能源': 'linear-gradient(135deg, #14493F 0%, #4E8C6A 100%)',
    '医疗健康': 'linear-gradient(135deg, #16324F 0%, #4F7C9B 100%)',
    '交易与金融': 'linear-gradient(135deg, #1A1F36 0%, #4A5678 100%)',
    '企业服务': 'linear-gradient(135deg, #23324A 0%, #5A6E8C 100%)',
    '其他': 'linear-gradient(135deg, #2A2A33 0%, #5E6470 100%)',
  };
  return gradients[sector] || gradients['其他'];
}

export function getProjectHeroEmoji(sector) {
  const icons = {
    AI: '◈', '互联网': '◎', '航空航天': '◭', '机器人': '◲',
    '先进制造': '◰', '芯片与算力': '▤', '电子与材料': '◫', '新能源': '⌁',
    '医疗健康': '♡', '交易与金融': '◉', '企业服务': '▣', '其他': '○',
  };
  return icons[sector] || '○';
}

export const projectStatusLabels = {
  // 2026-10-22 RO 整改：raising 不再表达「开放申购」（募资语义），改为中性引导词；
  // closed/sold 同步中性化（分配/售罄同属卖方语义）
  raising: '了解详情',
  upcoming: '即将上线',
  closed: '已结束',
  sold: '已结束',
};

export const eventStatusLabels = {
  upcoming: '即将开始',
  past: '往期回顾',
};

export const registeredEventIds = new Set();
export const registeredEventIds_arr = []; // Array 镜像，用于 localStorage 序列化
export const eventRegistrations = {}; // { [eventId]: { accompanying: 0-3, registeredAt } }

// 报名名单（后台报名管理用）：结构化记录每位报名者信息
// 约定：event.registered 由本名单派生（口径单一真源，见 syncEventRegistered）
//   - 线下（offline）报名生成入场凭证码 checkInCode，状态 registered（未签到）/ checked-in（已签到）
//   - 线上（online）报名无凭证码（checkInCode: null，凭 joinUrl 加入），无签到维度，状态恒 registered
export const eventRegistrationsList = [
  // ---- e3 线下参观日（QuantumCore 香港实验室，2026-09-05）----
  {
    id: 'reg1',
    eventId: 'e3',
    eventName: '参观日：QuantumCore 香港实验室',
    userId: 'u9',
    investorNo: 'INV-9021',
    name: '吴世昌',
    phone: '+852 6222 3344',
    accompanying: 1,
    checkInCode: getCheckInCode('e3', 'u9', 1),
    registeredAt: '2026-08-01 10:22:33',
    status: 'registered', // registered | checked-in
    leadStatus: 'converted', // 线索跟进状态：已转化（演示）
  },
  {
    id: 'reg2',
    eventId: 'e3',
    eventName: '参观日：QuantumCore 香港实验室',
    userId: 'u10',
    investorNo: 'INV-8773',
    name: '郑婉仪',
    phone: '+852 9555 6677',
    accompanying: 0,
    checkInCode: getCheckInCode('e3', 'u10', 0),
    registeredAt: '2026-08-02 14:05:11',
    status: 'checked-in',
    checkedInAt: '2026-08-02 16:20:48',
    checkedInBy: '系统管理员',
  },
  {
    id: 'reg11',
    eventId: 'e3',
    eventName: '参观日：QuantumCore 香港实验室',
    userId: 'u12',
    investorNo: 'INV-7645',
    name: '陈嘉豪',
    phone: '+852 6333 2211',
    accompanying: 0,
    checkInCode: getCheckInCode('e3', 'u12', 0),
    registeredAt: '2026-08-05 09:15:02',
    status: 'registered',
  },
  {
    id: 'reg12',
    eventId: 'e3',
    eventName: '参观日：QuantumCore 香港实验室',
    userId: 'u13',
    investorNo: 'INV-7198',
    name: '梁美琪',
    phone: '+852 9777 1100',
    accompanying: 2,
    checkInCode: getCheckInCode('e3', 'u13', 2),
    registeredAt: '2026-08-08 15:40:19',
    status: 'registered',
    companions: [
      { name: '陈俊豪', phone: '+852 9011 2233' },
      { name: '周芷若' }, // 联系方式可选（后台补充）
    ],
  },
  {
    id: 'reg13',
    eventId: 'e3',
    eventName: '参观日：QuantumCore 香港实验室',
    userId: 'u14',
    investorNo: 'INV-6852',
    name: '罗志强',
    phone: '+852 6100 8877',
    accompanying: 0,
    checkInCode: getCheckInCode('e3', 'u14', 0),
    registeredAt: '2026-08-10 11:08:55',
    status: 'checked-in',
    checkedInAt: '2026-08-12 18:33:21',
    checkedInBy: '系统管理员',
  },
  // ---- e6 线下投资人交流会（GreenCell Energy，2026-07-20 · 往期）----
  {
    id: 'reg3',
    eventId: 'e6',
    eventName: 'GreenCell 投资人交流会',
    userId: 'u11',
    investorNo: 'INV-8230',
    name: '何俊杰',
    phone: '+852 6888 9900',
    accompanying: 0,
    checkInCode: null, // e6 为线上路演，无凭证码（历史残留已清）
    registeredAt: '2026-07-18 09:41:27',
    status: 'registered',
  },
  {
    id: 'reg20',
    eventId: 'e6',
    eventName: 'GreenCell 投资人交流会',
    userId: 'u15',
    investorNo: 'INV-6401',
    name: '周凯文',
    phone: '+852 9200 3300',
    accompanying: 1,
    checkInCode: null, // e6 为线上路演，无凭证码
    registeredAt: '2026-07-15 14:12:08',
    status: 'registered',
  },
  // ---- e1 线上路演（QuantumCore，2026-08-15）----
  {
    id: 'reg4',
    eventId: 'e1',
    eventName: 'QuantumCore 量子计算路演',
    userId: 'u16',
    investorNo: 'INV-5587',
    name: '黄俊杰',
    phone: '+852 9666 8800',
    accompanying: 0,
    checkInCode: null, // 线上无凭证码
    registeredAt: '2026-07-28 10:00:12',
    status: 'registered',
    leadStatus: 'contacted', // 已联系（演示）
  },
  {
    id: 'reg5',
    eventId: 'e1',
    eventName: 'QuantumCore 量子计算路演',
    userId: 'u17',
    investorNo: 'INV-5123',
    name: '刘倩',
    phone: '+852 9333 4477',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-07-30 16:22:45',
    status: 'registered',
    leadStatus: 'paused', // 暂不跟进（演示）
  },
  {
    id: 'reg6',
    eventId: 'e1',
    eventName: 'QuantumCore 量子计算路演',
    userId: 'u18',
    investorNo: 'INV-4790',
    name: '杨志明',
    phone: '+852 6555 8899',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-03 09:05:31',
    status: 'registered',
  },
  {
    id: 'reg7',
    eventId: 'e1',
    eventName: 'QuantumCore 量子计算路演',
    userId: 'u19',
    investorNo: 'INV-4312',
    name: '林晓彤',
    phone: '+852 9088 2233',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-07 19:44:02',
    status: 'registered',
  },
  // ---- e2 线上临床数据解读会（BioNova，2026-08-22）----
  {
    id: 'reg8',
    eventId: 'e2',
    eventName: 'BioNova 临床数据解读会',
    userId: 'u20',
    investorNo: 'INV-3998',
    name: '张伟明',
    phone: '+852 9222 6655',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-01 11:30:27',
    status: 'registered',
    leadStatus: 'invited', // 已邀约（演示）
  },
  {
    id: 'reg9',
    eventId: 'e2',
    eventName: 'BioNova 临床数据解读会',
    userId: 'u21',
    investorNo: 'INV-3564',
    name: '陈丽华',
    phone: '+852 6777 9900',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-06 14:18:53',
    status: 'registered',
  },
  {
    id: 'reg10',
    eventId: 'e2',
    eventName: 'BioNova 临床数据解读会',
    userId: 'u22',
    investorNo: 'INV-3109',
    name: '王浩然',
    phone: '+852 9455 7788',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-10 08:52:40',
    status: 'registered',
  },
  // ---- e4 线上产品演示会（SkyNet，2026-09-12）----
  {
    id: 'reg14',
    eventId: 'e4',
    eventName: 'SkyNet 仓储自动化演示',
    userId: 'u23',
    investorNo: 'INV-2875',
    name: '郑子谦',
    phone: '+852 9111 4477',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-03 13:25:16',
    status: 'registered',
  },
  {
    id: 'reg15',
    eventId: 'e4',
    eventName: 'SkyNet 仓储自动化演示',
    userId: 'u24',
    investorNo: 'INV-2451',
    name: '吴凯琳',
    phone: '+852 6888 2200',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-09 17:02:58',
    status: 'registered',
  },
  {
    id: 'reg16',
    eventId: 'e4',
    eventName: 'SkyNet 仓储自动化演示',
    userId: 'u25',
    investorNo: 'INV-2017',
    name: '黄思远',
    phone: '+852 9660 3344',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-11 10:47:21',
    status: 'registered',
  },
  // ---- e5 线上 RWA 分享（Aurora FinTech，2026-09-20）----
  {
    id: 'reg17',
    eventId: 'e5',
    eventName: 'Aurora FinTech：RWA 与私募市场',
    userId: 'u26',
    investorNo: 'INV-1768',
    name: '何秀英',
    phone: '+852 6000 9911',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-05 09:33:44',
    status: 'registered',
  },
  {
    id: 'reg18',
    eventId: 'e5',
    eventName: 'Aurora FinTech：RWA 与私募市场',
    userId: 'u27',
    investorNo: 'INV-1324',
    name: '许志宏',
    phone: '+852 9333 5566',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-10 15:20:09',
    status: 'registered',
  },
  // ---- e7 线上市场展望（HighBlock，2026-09-25）----
  {
    id: 'reg22',
    eventId: 'e7',
    eventName: '2026 夏季私募市场展望',
    userId: 'u28',
    investorNo: 'INV-0890',
    name: '苏慧敏',
    phone: '+852 9444 1177',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-06 12:11:35',
    status: 'registered',
  },
  {
    id: 'reg23',
    eventId: 'e7',
    eventName: '2026 夏季私募市场展望',
    userId: 'u29',
    investorNo: 'INV-0456',
    name: '谢志华',
    phone: '+852 6777 8833',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-09 18:26:50',
    status: 'registered',
  },
  {
    id: 'reg24',
    eventId: 'e7',
    eventName: '2026 夏季私募市场展望',
    userId: 'u30',
    investorNo: 'INV-0030',
    name: '邓美玲',
    phone: '+852 9200 6644',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-12 09:40:12',
    status: 'registered',
  },
  // reg25：与 reg4（黄俊杰 INV-5587）同手机号报名 e7 —— 演示"同客户多场报名"聚合（客户价值信号）
  {
    id: 'reg25',
    eventId: 'e7',
    eventName: '2026 夏季私募市场展望',
    userId: 'u16',
    investorNo: 'INV-5587',
    name: '黄俊杰',
    phone: '+852 9666 8800',
    accompanying: 0,
    checkInCode: null,
    registeredAt: '2026-08-05 20:15:40',
    status: 'registered',
    leadStatus: 'contacted', // 与 reg4 同客户：已联系
  },
  // reg26：当前演示账号 u1 报名 e7（线下 · 即将开始）。「我的路演」金刚区那一格、
  // 以及报名后的入场凭证码 / 取消报名两条状态，都靠这一条演示——删它那一格恒为 0
  {
    id: 'reg26',
    eventId: 'e7',
    eventName: '2026 夏季私募市场展望',
    userId: 'u1',
    investorNo: 'INV-0001',
    name: '张三',
    phone: '+852 9300 1122',
    accompanying: 0,
    checkInCode: getCheckInCode('e7', 'u1', 0),
    registeredAt: '2026-11-28 11:05:00',
    status: 'registered',
  },
];
// 专属客户经理池（账户级属性：每个 KYC 用户关联一位专属客户经理；报名通过 userId 派生，不冗余存储）
export const accountManagers = [
  { id: 'am1', name: '王慧敏', role: '专属客户经理', phone: '+852 9300 1122' },
  { id: 'am2', name: '陈志豪', role: '专属客户经理', phone: '+852 9188 5566' },
  { id: 'am3', name: '李雅婷', role: '专属客户经理', phone: '+852 9777 3344' },
];

// mock 用户 → 专属客户经理映射（顾问 = KYC 用户账户级属性；报名通过 userId 派生顾问，见 getManagerForUser）
// let + Storage 持久化：用户管理可分配专属客户经理（#38），接后端由账户体系管理
let userAccountManagers = {
  u1: 'am1', u2: 'am1', u3: 'am1', u9: 'am1', u10: 'am2', u11: 'am3', u12: 'am1', u13: 'am2', u14: 'am3',
  u15: 'am1', u16: 'am2', u17: 'am3', u18: 'am1', u19: 'am2', u20: 'am3',
  u21: 'am1', u22: 'am2', u23: 'am3', u24: 'am1', u25: 'am2', u26: 'am3',
  u27: 'am1', u28: 'am2', u29: 'am3', u30: 'am1',
};

// 报名关联的专属客户经理 = 该报名 KYC 用户（userId）的顾问（派生，不冗余存储）
export function getManagerForUser(userId) {
  return accountManagers.find(m => m.id === userAccountManagers[userId]) || null;
}

// 姓名/联系方式脱敏（PDPO：列表不暴露个人可识别信息；抽屉内授权查看全量）
export function maskName(name) {
  if (!name) return '';
  const s = String(name).trim();
  if (s.length <= 1) return s;
  if (s.length === 2) return `${s[0]}*`;
  return `${s[0]}**`;
}
export function maskPhone(phone) {
  if (!phone) return '';
  const s = String(phone).trim();
  if (s.length <= 8) return `${s.slice(0, 2)}****`;
  // 保留区号 + 首数字 + 尾 4 位：+852 6*** 3344
  return `${s.slice(0, 5)}${s.slice(5, 6)}***${s.slice(-4)}`;
}
export function maskEmail(email) {
  if (!email) return '';
  const [local, domain] = String(email).split('@');
  if (!domain) return String(email).replace(/./g, '*');
  const head = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${head}${'*'.repeat(local.length - head.length)}@${domain}`;
}

// 补充陪同人（仅后台维护：一人报名多人参加，陪同人也是潜在客户，维护姓名+可选联系方式）
export function addCompanion(regId, { name, phone = '', email = '' }) {
  const r = eventRegistrationsList.find(x => x.id === regId);
  if (!r || !name || !name.trim()) return false;
  r.companions = r.companions || [];
  r.companions.push({ name: name.trim(), phone: phone.trim(), email: email.trim() });
  Storage.save();
  return true;
}
export function removeCompanion(regId, index) {
  const r = eventRegistrationsList.find(x => x.id === regId);
  if (!r || !r.companions) return false;
  r.companions.splice(index, 1);
  Storage.save();
  return true;
}

// 问卷提交 → 当前用户报名线索自动"已转化"（报名客户进入跟进漏斗，与问卷记录语义联动）
export function convertLeadsToSubscribed() {
  let changed = false;
  eventRegistrationsList.forEach(r => {
    if (r.userId === currentUser.id && (r.leadStatus || 'new') !== 'converted') {
      r.leadStatus = 'converted';
      changed = true;
    }
  });
  if (changed) Storage.save();
  return changed;
}

// 报名线索跟进状态机（客户发掘 · 销售漏斗，2026-08-12 与业务对齐重定义）：
//   new 新线索（报名后待首联）→ contacted 已联系（客户经理已破冰）
//   → invited 已邀约（已邀进一步沟通：一对一尽调/下场活动）
//   → converted 已转化（【= 已提交问卷】报名客户进入项目跟进漏斗，与问卷记录语义联动）
//   ↘ paused 暂缓（客户婉拒/暂不参与）
// 待跟进 = new/contacted/invited（未转化未暂缓）；已转化后客户到「问卷记录」跟进
export const regLeadStatusLabels = {
  new: '新线索',
  contacted: '已联系',
  invited: '已邀约',
  converted: '已转化',
  paused: '暂缓',
};

// 客户跟进日志（CRM 核心留痕：状态是"当前快照"，动作是"历史"——
// updateClientLeadStatus 每次变更写入，客户经理可追溯"谁、何时、通过什么方式、聊了什么"）
// 预置 mock 日志供演示（与名单 leadStatus 状态对应；接后端由 CRM 跟进记录替换）
export const leadFollowups = [
  // 吴世昌（u9 · INV-9021，converted）——完整转化链
  { id: 'f1', userId: 'u9', at: '2026-08-01 11:20:00', operator: '王慧敏', from: 'new', to: 'contacted', note: '电话首联，客户对量子计算商业化路径感兴趣，约下期路演' },
  { id: 'f2', userId: 'u9', at: '2026-08-05 15:30:00', operator: '王慧敏', from: 'contacted', to: 'invited', note: '发送参观日邀请，客户确认出席并携带 1 人' },
  { id: 'f3', userId: 'u9', at: '2026-09-05 17:40:00', operator: '王慧敏', from: 'invited', to: 'converted', note: '参观日现场跟进，客户提交问卷（转化）' },
  // 刘倩（u17 · INV-5123，paused）——暂缓链
  { id: 'f4', userId: 'u17', at: '2026-08-02 14:45:00', operator: '陈志豪', from: 'new', to: 'contacted', note: '微信联系，对新能源方向有配置意愿' },
  { id: 'f5', userId: 'u17', at: '2026-08-06 10:00:00', operator: '陈志豪', from: 'contacted', to: 'paused', note: '客户近期资金安排变动，暂缓跟进，Q4 再联系' },
  // 张伟明（u20 · INV-3998，invited）——邀约链
  { id: 'f6', userId: 'u20', at: '2026-08-02 09:10:00', operator: '李雅婷', from: 'new', to: 'contacted', note: '电话首联，对生物医药临床数据感兴趣' },
  { id: 'f7', userId: 'u20', at: '2026-08-07 17:05:00', operator: '李雅婷', from: 'contacted', to: 'invited', note: '邀约临床数据解读会，客户已报名确认' },
  // 黄俊杰（u16 · INV-5587，contacted）
  { id: 'f8', userId: 'u16', at: '2026-08-05 10:30:00', operator: '陈志豪', from: 'new', to: 'contacted', note: '邮件首联，客户已报名夏季市场展望，兴趣一般待跟进' },
  // 梁美琪（u13 · INV-7198，new）
  { id: 'f9', userId: 'u13', at: '2026-08-05 16:40:00', operator: '陈志豪', from: 'new', to: 'contacted', note: '电话联系，客户带 2 位同行参与参观日' },
];

// 客户级跟进状态：更新该账户（userId）全部报名记录的 leadStatus（CRM「客户是实体，报名是事件」——
// 跟进动作发生在客户身上，改一次联动该客户所有报名，杜绝"同客户多条各自独立状态"）
// note/operator：跟进备注 + 操作人（写入 leadFollowups 留痕——CRM 核心：状态是快照，动作是历史）
export function updateClientLeadStatus(userId, status, note = '', operator = '') {
  if (!regLeadStatusLabels[status]) return false;
  const from = getLeadClients().find(c => c.userId === userId)?.leadStatus || 'new';
  let changed = false;
  eventRegistrationsList.forEach(r => {
    if (r.userId === userId && (r.leadStatus || 'new') !== status) {
      r.leadStatus = status;
      changed = true;
    }
  });
  if (changed) {
    leadFollowups.push({
      id: `f${Date.now()}`,
      userId,
      at: formatNow(),
      operator: operator || '系统',
      from,
      to: status,
      note,
    });
    logAudit({ operator: operator || '系统', category: 'lead', action: 'update', target: getLeadClients().find(c => c.userId === userId)?.name || '', targetId: userId, note: `客户跟进：${regLeadStatusLabels[from] || from} → ${regLeadStatusLabels[status]}` });
    Storage.save();
  }
  return changed;
}

// 客户线索 = 按账户（userId）聚合派生：客户是实体，报名是事件（CRM 标准）
// 每个客户 = 一份跟进状态 + N 条报名明细；列表按客户去重，抽屉看全部报名
export function getLeadClients() {
  const map = new Map();
  for (const r of eventRegistrationsList) {
    const key = r.userId || r.phone;
    if (!map.has(key)) {
      map.set(key, {
        userId: r.userId,
        investorNo: r.investorNo,
        name: r.name,
        phone: r.phone,
        email: r.email,
        leadStatus: r.leadStatus || 'new',
        regs: [],
        latestAt: '',
      });
    }
    const c = map.get(key);
    c.regs.push(r);
    // 展示信息 + 客户级跟进状态都取最新一条（registeredAt 最大，2026-08-15 修复：
    //   原实现按数组顺序最后一条覆盖，而 registerEvent unshift 让最新报名在数组头 → 取到最老一条的 bug）
    if (String(r.registeredAt) > String(c.latestAt)) {
      c.name = r.name; c.email = r.email; c.investorNo = r.investorNo;
      // 线上报名手机选填：空值不覆盖历史有效号码
      if (r.phone) c.phone = r.phone;
      c.latestAt = r.registeredAt;
      c.leadStatus = r.leadStatus || 'new';
    }
  }
  return [...map.values()].map(c => ({
    ...c,
    eventCount: c.regs.length,
    regIds: c.regs.map(x => x.id),
    companions: c.regs.flatMap(x => x.companions || []), // 全部报名陪同人
    followups: leadFollowups
      .filter(f => f.userId === c.userId)
      .sort((a, b) => String(b.at).localeCompare(String(a.at))), // 跟进日志倒序（最新在前）
  }));
}

// 名单派生总数：event.registered 与 eventRegistrationsList 数量严格一致（口径单一真源）
// 用户在用户侧报名/取消后，registerEvent/unregisterEvent 均调用本函数重算，杜绝"名单与总人数对不上账"
export function syncEventRegistered() {
  events.forEach(ev => {
    ev.registered = eventRegistrationsList.filter(r => r.eventId === ev.id && (r.reviewStatus || 'approved') !== 'rejected').length;
  });
}
syncEventRegistered();
// 报名人联系方式：mock email 按 investorNo 派生（避免手写 21 条；接后端由真实邮箱替换）
eventRegistrationsList.forEach(r => {
  if (!r.email) r.email = `investor${String(r.investorNo).replace('INV-', '')}@example.com`;
  // 审核态回填（2026-12-03）：旧种子/旧快照没有 reviewStatus 的，一律视为已通过；
  // 只有新提交的报名才是 pending。
  if (!r.reviewStatus) r.reviewStatus = 'approved';
});

// 用户报名：写入报名名单（后台报名管理可查）
// 2026-12-01 按业务方口径收敛表单：
//   · 邮箱不再采集——账号自带邮箱即联络邮箱（只读派生，不写回表单）
//   · 电话对所有场次均为选填：现场核验靠入场凭证码，电话只作顾问联络用
//   · 陪同不再填人数：勾选 followUp → 由专属客户经理跟进安排（人数由顾问线下确认）
export function registerEvent(id, { phone = '', followUp = false } = {}) {
  if (previewViewer) return false; // 预览会话防误写
  const evt = events.find(e => e.id === id);
  // PI 活动兜底（2026-12-06）：项目路演 / 参观日的报名是销售接触点。
  // 页面整页锁定之外，数据层再校验一次——直调 / 门控状态变化都绕不过。
  if (isPiEvent(evt) && getPiStatusForUser(currentUser.id) !== PI_STATUS.APPROVED) return false;
  const regPhone = String(phone || '').trim();
  const regEmail = String(currentUser.email || '').trim();
  const isOffline = evt && evt.type === 'offline';
  if (!regEmail) return false;
  registeredEventIds.add(id);
  registeredEventIds_arr.push(id);
  const registeredAt = new Date().toISOString();
  eventRegistrations[id] = { accompanying: 0, followUp, registeredAt };
  // 新报名跟进状态（2026-08-15 方案 C：中段继承 + 终态重置）
  //   CRM 客户级跟进不因新报名倒退：已联系/已邀约客户报新场 = 持续兴趣 → 继承当前状态；
  //   已转化/暂缓客户复报 = 新机会 → 重置"待联系"（重新激活）
  const existingLead = getLeadClients().find(c => c.userId === currentUser.id);
  const inheritStatus = existingLead && !['converted', 'paused'].includes(existingLead.leadStatus)
    ? existingLead.leadStatus
    : 'new';
  eventRegistrationsList.unshift({
    id: `reg${Date.now()}`,
    eventId: id,
    eventName: evt ? evt.title : id,
    userId: currentUser.id,
    investorNo: getInvestorNo(currentUser.id),
    name: currentUser.name || '',
    phone: regPhone,
    email: regEmail,
    accompanying: 0,
    followUp,              // 勾选「需携同亲友出席」→ 后台由客户经理跟进安排（不落具体人数）
    companions: [], // 陪同人姓名（仅后台维护：一人报名多人参加）
    // 凭证码仅线下生成（线上凭 joinUrl 加入会议，无入场签到概念）
    // userId 派生：同一手机号（家庭/公司共用）不会撞码
    checkInCode: isOffline ? getCheckInCode(id, currentUser.id) : null,
    registeredAt,
    status: 'registered',
    // 报名审核（2026-12-03）：新报名先待客户经理审核，后台通过后才可签到/进入会议
    reviewStatus: 'pending',
    reviewedAt: null,
    reviewedBy: '',
    leadStatus: inheritStatus,
    // 专属客户经理不冗余存储：通过 userId → KYC 用户 → accountManager 派生（getManagerForUser）
  });
  syncEventRegistered(); // 名单派生总数
  logAudit({ operator: currentUser.name || '投资人', category: 'registration', action: 'register', target: evt ? evt.title : id, targetId: id, note: followUp ? '报名活动（需客户经理跟进同行）' : '报名活动' });
  Storage.save();
  return true;
}

export function unregisterEvent(id) {
  registeredEventIds.delete(id);
  const idx = registeredEventIds_arr.indexOf(id);
  if (idx > -1) registeredEventIds_arr.splice(idx, 1);
  delete eventRegistrations[id];
  const li = eventRegistrationsList.findIndex(r => r.eventId === id && r.userId === currentUser.id);
  if (li > -1) eventRegistrationsList.splice(li, 1);
  syncEventRegistered(); // 名单派生总数
  logAudit({ operator: currentUser.name || '投资人', category: 'registration', action: 'unregister', target: events.find(e => e.id === id)?.title || id, targetId: id, note: '取消报名' });
  Storage.save();
}

// 按凭证码查找报名（后台签到核验）。eventId 可选：凭证码与路演绑定，核验时限定路演范围
export function getRegistrationByCode(code, eventId) {
  if (!code) return null;
  return eventRegistrationsList.find(r => r.checkInCode === code && (!eventId || r.eventId === eventId)) || null;
}

// 签到：registered → checked-in（记录留痕：谁、何时、对谁——老板 2026-08-06"全流程留痕审计"）
export function checkInRegistration(regId, operator = '') {
  const r = eventRegistrationsList.find(x => x.id === regId);
  if (!r || r.status !== 'registered') return false;
  r.status = 'checked-in';
  r.checkedInAt = formatNow();
  r.checkedInBy = operator || '系统';
  logAudit({ operator: operator || '系统', category: 'registration', action: 'checkin', target: r.name, targetId: regId, note: '现场签到核验' });
  Storage.save();
  return true;
}

// 撤销签到：checked-in → registered（现场误操作纠错，清留痕）
export function undoCheckInRegistration(regId) {
  const r = eventRegistrationsList.find(x => x.id === regId);
  if (!r || r.status !== 'checked-in') return false;
  r.status = 'registered';
  delete r.checkedInAt;
  delete r.checkedInBy;
  logAudit({ operator: '系统', category: 'registration', action: 'uncheckin', target: r.name, targetId: regId, note: '撤销签到（现场纠错）' });
  Storage.save();
  return true;
}

export function isEventRegistered(id) {
  return registeredEventIds.has(id);
}

/** 我的路演（2026-12-02）：当前用户的报名 + 活动对象，按活动开始倒序（最近/最近的往期在前）。
    已下架的场次不出现在这里——点进去只会是空页。 */
export function getMyRegistrations(userId = currentUser.id) {
  const live = getLiveEvents();
  return eventRegistrationsList
    .filter((r) => r.userId === userId)
    .map((r) => {
      const event = live.find((e) => e.id === r.eventId) || null;
      return event ? { ...r, event } : null;
    })
    .filter(Boolean)
    .sort((a, b) => String(`${b.event.date} ${b.event.time}`).localeCompare(String(`${a.event.date} ${a.event.time}`)));
}

export function getEventRegistration(id) {
  return eventRegistrations[id] || null;
}

/** 当前用户在某场活动的报名记录（含审核态）。
    与 getEventRegistration 分开：后者是旧 map（只有 accompanying/followUp），没有审核字段。 */
export function getMyEventRegistration(eventId, userId = currentUser.id) {
  return eventRegistrationsList.find((r) => r.eventId === eventId && r.userId === userId) || null;
}

/** 后台审核报名（2026-12-03）：approved 才可签到/进会议；rejected 保留记录，客户可自行取消后重报。 */
export function reviewEventRegistration(regId, approved, operator = '') {
  const r = eventRegistrationsList.find((x) => x.id === regId);
  if (!r) return false;
  r.reviewStatus = approved ? 'approved' : 'rejected';
  r.reviewedAt = formatNow();
  r.reviewedBy = operator || '系统';
  if (!approved) {
    // 拒绝的报名不占名额
    r.status = 'registered';
    delete r.checkInCode;
  }
  syncEventRegistered();
  logAudit({ operator: r.reviewedBy, category: 'registration', action: approved ? 'approve' : 'reject', target: r.name, targetId: regId, note: approved ? '报名审核通过' : '报名审核未通过' });
  Storage.save();
  return true;
}

// 报名表预填：取当前用户最近一条「非空」报名手机号（线上空值不覆盖）
export function getLastContactPhone(userId = currentUser.id) {
  const list = eventRegistrationsList
    .filter(r => r.userId === userId && r.phone)
    .sort((a, b) => String(b.registeredAt).localeCompare(String(a.registeredAt)));
  return list[0]?.phone || '';
}

// 判断事件是否正在进行（基于当前时间）
export function isEventLive(event) {
  if (event.status === 'past') return false;
  if (event.status !== 'upcoming') return false;
  if (!event.date || !event.time) return false; // 无日期/时间（如后台新建未填完整）→ 不判进行中
  const now = new Date();
  const [year, month, day] = event.date.split('-').map(Number);
  const timeParts = event.time.split('-');
  if (timeParts.length < 2) return false;
  const [startHour, startMin] = timeParts[0].split(':').map(Number);
  const [endHour, endMin] = timeParts[1].split(':').map(Number);
  if ([startHour, startMin, endHour, endMin].some(Number.isNaN)) return false;
  const start = new Date(year, month - 1, day, startHour, startMin);
  const end = new Date(year, month - 1, day, endHour, endMin);
  return now >= start && now <= end;
}

// 判断事件是否"已过结束时间但未归档"（upcoming + 结束时刻已过 → 辅助运营归档，不自动切换）
export function isEventOverdue(event) {
  if (!event || event.status !== 'upcoming') return false;
  if (!event.date || !event.time) return false;
  const [y, m, d] = event.date.split('-').map(Number);
  const parts = event.time.split('-');
  if (parts.length < 2) return false;
  const [eh, em] = parts[1].split(':').map(Number);
  if ([y, m, d, eh, em].some(Number.isNaN)) return false;
  return new Date(y, m - 1, d, eh, em) < new Date();
}

export function getCheckInCode(eventId, regKey, accompanying = 0) {
  const src = `${eventId}|${regKey || ''}|${accompanying}`;
  let h1 = 0;
  let h2 = 0;
  for (let i = 0; i < src.length; i++) {
    h1 = (h1 * 31 + src.charCodeAt(i)) >>> 0;
    h2 = (h2 * 17 + src.charCodeAt(i)) >>> 0;
  }
  const seg = (n) => {
    const s = n.toString(36).toUpperCase();
    return s.padStart(4, '0').slice(-4);
  };
  return `${seg(h1)}-${seg(h2)}`;
}

export const notifications = [
  {
    id: 'n1',
    type: 'subscription',
    title: '问卷进度更新',
    body: '您在 SkyNet Robotics 的问卷已转客户经理跟进，客户经理会与您联系。',
    createdAt: '2026-07-28 18:00',
    read: false,
  },
  {
    id: 'n2',
    type: 'event',
    title: '路演提醒',
    body: 'QuantumCore 线上路演将于 8 月 15 日 14:00 开始，会议链接将在活动前 24 小时通过站内通知及邮件发送。',
    createdAt: '2026-07-30 10:00',
    read: false,
  },
  {
    id: 'n3',
    type: 'event',
    title: '路演报名成功',
    body: '您已成功报名 SkyNet 产品演示会，请于活动前查收会议链接。',
    createdAt: '2026-07-24 16:40',
    read: true,
  },
  {
    id: 'n5',
    type: 'service',
    title: '专属客户经理服务',
    body: '您的专属客户经理王慧敏已为您服务，可在「我的」页面随时联系。',
    createdAt: '2026-07-01 09:00',
    read: true,
  },
];

// 收件箱口径单一出口（2026-12-15）：首页公告条 / 「我的」未读数 / 消息页共用。
// 全员通知（无 toUserId）+ 发给当前用户；unread 在集合上再过滤 !read。
export function notificationsOf(userId = currentUser.id) {
  return notifications.filter((n) => !n.toUserId || n.toUserId === userId);
}

export function unreadNotificationsOf(userId = currentUser.id) {
  return notificationsOf(userId).filter((n) => !n.read);
}

// 通知类型语义元数据（2026-08-14 广播台账化）：后台/用户侧统一语义
// subscription 主色蓝 / event 金 / wallet 绿 / service 橙（对齐用户侧 Notifications.jsx typeMeta）
export const NOTICE_TYPE_META = {
  subscription: { label: '问卷', cls: 'admin-status-notify-sub' },
  event: { label: '活动', cls: 'admin-status-notify-event' },
  wallet: { label: '资金', cls: 'admin-status-notify-wallet' },
  service: { label: '服务', cls: 'admin-status-notify-service' },
};

// 广播台账（2026-08-14 通知触达页广播台账化 · 方案 A）：
// 平台发送动作的独立实体——与用户侧 notifications（收件箱）解耦。
// 字段：orderNo 广播单号 / type 类型 / title 标题 / body 正文 / target 目标受众 / operator 发送人 / createdAt
//      / status 发送状态（sent 已发送 / scheduled 已排期·定时）/ scheduledAt 计划发送时间（定时才有）
// 预置 3 条演示广播（覆盖多类型 + 多发送人）；接后端由服务端广播记录替换
export const broadcastLogs = [
  {
    id: 'b1',
    orderNo: genOrderNo('BR', '2026-08-11 14:00:00'),
    type: 'event',
    title: 'QuantumCore 线上路演提醒',
    body: 'QuantumCore 线上路演将于 8 月 15 日 14:00 开始，会议链接将在活动前 24 小时通过站内通知及邮件发送。',
    target: '全部投资人',
    operator: '系统管理员',
    createdAt: '2026-08-11 14:00:00',
    status: 'sent',
    scheduledAt: null,
  },
  {
    id: 'b2',
    orderNo: genOrderNo('BR', '2026-08-12 10:30:00'),
    type: 'subscription',
    title: '问卷进度说明',
    body: '近期项目问卷已陆续转客户经理跟进，请留意「问卷记录」页面的状态更新。',
    target: '全部投资人',
    operator: '运营专员',
    createdAt: '2026-08-12 10:30:00',
    status: 'sent',
    scheduledAt: null,
  },
  {
    id: 'b3',
    orderNo: genOrderNo('BR', '2026-08-13 16:45:00'),
    type: 'service',
    title: '专属客户经理服务升级',
    body: '专属客户经理团队已全面升级服务，可在「我的」页面随时联系您的专属客户经理。',
    target: '全部投资人',
    operator: '客服专员',
    createdAt: '2026-08-13 16:45:00',
    status: 'sent',
    scheduledAt: null,
  },
];

// 平台公告（2026-12-15 首页二改）：公告条只放平台公告，不混入个人收件箱。
// 数据源 = 通知触达的广播台账：只取已发送的全员广播（定向广播 targetUserIds 非空，
// 属个人消息，留在消息中心）；按 createdAt 倒序。
export function platformAnnouncements() {
  return broadcastLogs
    .filter((l) => l.status === 'sent' && !(l.targetUserIds && l.targetUserIds.length))
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export function markNotificationRead(id) {
  const n = notifications.find(item => item.id === id);
  if (n) n.read = true;
}

export function pushNotification(item, userId) {
  // userId 为空 = 全员（系统自动通知/全员广播）；给定时写入 toUserId，收件箱侧按当前用户过滤
  notifications.unshift({
    id: `n${Date.now()}`,
    read: false,
    ...(userId ? { toUserId: userId } : {}),
    ...item,
  });
  Storage.save();
}

// 2026-11-30 测试裁决「不允许用户删除通知」：单条删除 / 清空入口已摘除（Notifications 只读 + 全部已读），
// removeNotification / clearNotifications 随 UI 一并移除，无残留消费方（grep 已核对）

// 实际派发广播（立即发送 / 定时到期共用）：推收件箱（定向按 userId 逐个推送；全员单次）+ 审计留痕 + 台账状态置已发送
function deliverBroadcast(log) {
  const payload = { type: log.type, title: log.title, body: log.body, fromAdmin: log.operator };
  if (log.targetUserIds && log.targetUserIds.length) {
    log.targetUserIds.forEach(uid => pushNotification(payload, uid));
  } else {
    pushNotification(payload);
  }
  logAudit({ operator: log.operator, category: 'admin', action: 'broadcast', target: log.title, note: `发送通知（${log.type}）${log.target ? `· ${log.target}` : ''}` });
  log.status = 'sent';
}

// 后台运营发广播（通知触达管理，2026-08-14 广播台账化 · 方案 A；同轮定时发送；2026-09-11 定向发送）：
// 立即发送 = 三写（broadcastLogs 台账 + notifications 收件箱 + logAudit 审计）；
// 定时发送（scheduledAt 晚于当前）= 先写台账（status scheduled 已排期），到点由 processDueBroadcasts 派发（收件箱 + 审计 + status sent）。
// target 显示文案（全部投资人 / 定向 N 人）；targetUserIds 数组非空 = 定向（空/缺省 = 全员）。
// 接后端：broadcastLogs 由服务端广播记录替换、notifications 由各用户收件箱替换（台账 vs 收件箱数据模型已分离，零返工）
export function sendBroadcastNotification({ type, title, body, target, targetUserIds, scheduledAt }, operator = '') {
  const createdAt = formatNow();
  const log = {
    id: `b${Date.now()}`,
    orderNo: genOrderNo('BR', createdAt),
    type, title, body,
    target: target || '全部投资人',
    targetUserIds: targetUserIds && targetUserIds.length ? [...new Set(targetUserIds)] : undefined,
    operator: operator || '系统',
    createdAt,
    status: 'sent',
    scheduledAt: null,
  };
  const scheduledTime = scheduledAt ? new Date(scheduledAt.replace(' ', 'T')).getTime() : 0;
  if (scheduledAt && scheduledTime > Date.now()) {
    log.status = 'scheduled';
    log.scheduledAt = scheduledAt;
    broadcastLogs.unshift(log);
    Storage.save();
  } else {
    broadcastLogs.unshift(log);
    deliverBroadcast(log); // deliverBroadcast 内 pushNotification 已 Storage.save
  }
  return { ok: true, orderNo: log.orderNo, status: log.status };
}

// 定时广播调度：把已到期的 scheduled 广播派发（模拟后端定时任务；接后端由服务端调度替换）
export function processDueBroadcasts() {
  const now = Date.now();
  let changed = false;
  broadcastLogs.forEach(l => {
    if (l.status === 'scheduled' && l.scheduledAt && new Date(l.scheduledAt.replace(' ', 'T')).getTime() <= now) {
      deliverBroadcast(l);
      changed = true;
    }
  });
  if (changed) Storage.save();
}

// mock 调度器：每 5 秒检查一次到期定时广播（.unref() 使 node 测试环境不阻塞进程退出；浏览器无影响）
setInterval(processDueBroadcasts, 5000)?.unref?.();

export function getInvestorNo(userId) {
  const n = parseInt(String(userId || 'u0').replace(/\D/g, ''), 10) || 0;
  return `INV-${String(n).padStart(4, '0')}`;
}

// 三语文本 helper（2026-10-19 自 agreements 区上移：KYC/法律文本等多处三语结构直接引用，避免 const TDZ；
// 2026-11-30 faqItems 已随帮助中心移除，本 helper 仍被 KYC_DECLARATION_TEXT / agreements 等消费）
const AG = (zhCN, zhHK, en) => ({ 'zh-CN': zhCN, 'zh-HK': zhHK, en });


export const companyPolicies = [
  {
    id: 'cp1',
    title: '公司简介',
    file: 'highblock-profile.pdf',
    date: '2026-06-30',
    size: '1.2 MB',
  },
  {
    id: 'cp2',
    title: '牌照及监管信息',
    file: 'license-info.pdf',
    date: '2026-06-30',
    size: '0.8 MB',
  },
  {
    id: 'cp3',
    title: '隐私政策',
    file: 'privacy-policy.pdf',
    date: '2026-06-30',
    size: '1.5 MB',
  },
  {
    id: 'cp4',
    title: 'HIGHBLOCK 用户协议',
    file: 'user-agreement.pdf',
    date: '2026-06-30',
    size: '2.1 MB',
  },
  {
    id: 'cp5',
    title: '风险披露声明及免责声明',
    file: 'risk-disclosure.pdf',
    date: '2026-06-30',
    size: '1.0 MB',
  },
];

// ========== 协议中心（2026-09-15 · 对齐公司协议签署实践案例） ==========
// 第一性原理：凡用户做出法律承诺/授权的节点，必须满足 ① 明示同意（默认不勾）② 同意对象可查（文档可达、版本可追溯）③ 同意行为留痕（版本+时间固化）。
// 协议全文（多语言）放本数据源，不进 i18n 对象——防止 I18N 大文件膨胀引发渲染 key 静默丢失（2026-08-31 教训八）。
// 结构：{ id, version, effectiveAt, titleKey(三语标题), sections: [{ h, p }] }；titleKey.i18n = i18n 对象中的标题 key（UI 标签），正文全在 sections。

// AG 已上移至本文件前段（2026-10-19；避免 const TDZ 与重复声明）

// ---- 法定声明文本（来源：公司协议签署实践案例 · YUiNQxqL/QDZq2ovV/TKCPH5Vk；主体名替换为本平台） ----
// 2026-09-20 上移至 agreements 之前：pi-declaration 协议条目直接引用，避免 const TDZ
// KYC「04 协议签署」步骤声明（零售版全文；PI 为独立审核流，其附加段见 PI_CONFIRM_EXTRA_TEXT）
export const KYC_DECLARATION_TEXT = AG(
  '本人特此无条件且不可撤销地声明，本人已阅读并同意遵守{{BRAND}}提供的隐私信息收集声明（PICS）、条款与条件、风险披露声明及其他所要求的相关文件。本人在此表格中提供的所有资料均真实、准确且完整。如{{BRAND}}提出要求，本人将提供{{BRAND}}可能需要验证上述资料的进一步补充信息或文件。如未能提供所需信息或文件，本人明白{{BRAND}}可能无法提供相关服务。本人同意并授权{{BRAND}}不时向本人索取进一步资料或文件，并承诺在资料发生变更时及时通知{{BRAND}}（或其继承人或受让人）。本人认可并同意，{{BRAND}}可进行反洗钱审查或为了解客户所需，将本人资料用于{{BRAND}}提供的产品和/或服务。',
  '本人特此無條件且不可撤銷地聲明，本人已閱讀並同意遵守{{BRAND}}提供的隱私信息收集聲明（PICS）、條款與條件、風險披露聲明及其他所要求的相關文件。本人在此表格中提供的所有資料均真實、準確且完整。如{{BRAND}}提出要求，本人將提供{{BRAND}}可能需要驗證上述資料的進一步補充信息或文件。如未能提供所需信息或文件，本人明白{{BRAND}}可能無法提供相關服務。本人同意並授權{{BRAND}}不時向本人索取進一步資料或文件，並承諾在資料發生變更時及時通知{{BRAND}}（或其繼承人或受讓人）。本人認可並同意，{{BRAND}}可進行反洗錢審查或為了解客戶所需，將本人資料用於{{BRAND}}提供的產品和/或服務。',
  'I hereby unconditionally and irrevocably declare that I have read and agree to abide by the Personal Information Collection Statement (PICS), Terms and Conditions, Risk Disclosure Statement and other required documents provided by {{BRAND}}. All information provided by me in this form is true, accurate, and complete. Upon request by {{BRAND}}, I will provide any additional information or documents that may be required to verify the aforementioned details. I understand that failure to provide the requested information or documents may result in {{BRAND}} being unable to offer the relevant services. I agree and authorize {{BRAND}} to request further information or documents from me from time to time and commit to promptly notifying {{BRAND}} (or its successors or assigns) of any changes to the provided information. I acknowledge and agree that {{BRAND}} may use my information for anti-money laundering checks or Know Your Customer (KYC) purposes as required for the provision of its products and/or services.'
);

// PI 认证附加确认段（在 KYC 声明基础上追加，对齐实践案例"个人专业投资者"版本）
export const PI_CONFIRM_EXTRA_TEXT = AG(
  '本人进一步确认：本人已知悉并理解成为专业投资者的身份及其适用的法律后果，并已同意接受专业投资者身份的权利、义务及风险。',
  '本人進一步確認：本人已知悉並理解成為專業投資者的身份及其適用的法律後果，並已同意接受專業投資者身份的權利、義務及風險。',
  'I further confirm that I am aware of and understand the identity of a professional investor and the legal consequences that apply, and I have agreed to accept the rights, obligations, and risks associated with the status of a professional investor.'
);

export const agreements = [
  // 2026-10-22：公司正式法务文本替换原型占位稿（正文见 mock/legalTexts.js，一段一条）
  {
    id: 'user-agreement',
    version: 'v1.2',
    effectiveAt: '2026-09-01',
    title: AG('HIGHBLOCK 用户协议', 'HIGHBLOCK 用戶協議', 'HighBlock User Agreement'),
    sections: termsOfUseSections,
  },
  {
    id: 'privacy-policy',
    version: 'v1.3',
    effectiveAt: '2026-11-25',
    title: AG('隐私政策', '隱私政策', 'Privacy Policy'),
    sections: privacyPolicySections,
  },
  {
    id: 'risk-disclosure',
    version: 'v1.1',
    effectiveAt: '2026-06-30',
    title: AG('风险披露声明及免责声明', '風險披露聲明及免責聲明', 'Risk Disclosure Statements and Disclaimers'),
    sections: riskDisclosureSections,
  },
  {
    id: 'pi-terms',
    version: 'v1.0',
    effectiveAt: '2026-09-01',
    title: AG('专业投资者业务条款及风险披露声明书', '專業投資者業務條款及風險披露聲明書', 'Professional Investor Terms and Risk Disclosure'),
    sections: [
      { h: AG('一、身份认定', '一、身份認定', '1. Determination of Status'), p: AG(
        '专业投资者指《证券及期货条例》附表 1 第 1 条所定义的专业投资者，含机构专业投资者及个人专业投资者（如持有不少于 HK$8,000,000 投资组合的个人）。',
        '專業投資者指《證券及期貨條例》附表 1 第 1 條所定義的專業投資者，含機構專業投資者及個人專業投資者（如持有不少於 HK$8,000,000 投資組合的個人）。',
        'Professional Investors are as defined in section 1 of Schedule 1 to the SFO, including institutional and individual PIs (e.g. individuals with a portfolio of not less than HK$8,000,000).'
      ) },
      { h: AG('二、监管保护差异', '二、監管保護差異', '2. Reduced Protections'), p: AG(
        '被认定为专业投资者后，部分适用于零售投资者的监管保障将不再适用（含部分产品审慎性审查、披露要求及冷静期安排）。您确认理解并接受该等差异。',
        '被認定為專業投資者後，部分適用於零售投資者的監管保障將不再適用（含部分產品審慎性審查、披露要求及冷靜期安排）。您確認理解並接受該等差異。',
        'Once treated as a Professional Investor, certain regulatory protections applicable to retail investors will not apply (including certain suitability assessments, disclosure requirements and cooling-off arrangements). You confirm you understand and accept such differences.'
      ) },
      { h: AG('三、复核与告知义务', '三、覆核與告知義務', '3. Review and Notification'), p: AG(
        '您的专业投资者资格将被定期复核。若您的资产状况不再符合资格标准，或身份信息发生变化，您应在 30 日内通知本平台。',
        '您的專業投資者資格將被定期覆核。若您的資產狀況不再符合資格標準，或身份信息發生變化，您應在 30 日內通知本平台。',
        'Your PI status will be periodically reviewed. You must notify the Platform within 30 days if you cease to meet the qualification criteria or if your information changes.'
      ) },
    ],
  },
  {
    id: 'bank-card-service',
    version: 'v1.0',
    effectiveAt: '2026-09-01',
    // 2026-11-04：由「服务协议」改为「条款」——原文只有三节规则，没有变更/终止/争议解决，
    // 叫「协议」会让人以为已是双方合意的定稿文本。本文本为原型自拟，确认事项见待确认清单 C-11。
    title: AG('银行户口及出入金条款', '銀行卡及出入金條款', 'Bank Card and Transfer Terms'),
    sections: [
      { h: AG('一、白名单机制', '一、白名單機制', '1. Whitelist Mechanism'), p: AG(
        '出入金仅限您名下已通过白名单验证的银行户口。新户口须由本人账户向平台收款账户完成指定金额验证转账，经财务核对到账后方可加入白名单。',
        '出入金僅限您名下已通過白名單驗證的銀行卡。新户口須由本人賬戶向平台收款賬戶完成指定金額驗證轉賬，經財務核對到賬後方可加入白名單。',
        'Transfers are allowed only via your own whitelisted bank cards. A new card must pass a verification transfer from your own account, confirmed by the Platform, before being whitelisted.'
      ) },
      { h: AG('二、账户同名要求', '二、賬戶同名要求', '2. Same-Name Requirement'), p: AG(
        '出入金户口持有人必须与您在本平台实名身份一致。第三方代付/代收将被拒绝入账并触发合规审查。',
        '出入金銀行卡户口持有人必須與您在本平台實名身份一致。第三方代付/代收將被拒絕入賬並觸發合規審查。',
        'Cards must be held in your own verified name. Third-party payments will be rejected and may trigger compliance review.'
      ) },
      { h: AG('三、信息保管', '三、信息保管', '3. Data Handling'), p: AG(
        '您提供的户口信息仅用于出入金处理与合规核验，平台将依法加密存储并按隐私政策限制使用。',
        '您提供的銀行卡信息僅用於出入金處理與合規核驗，平台將依法加密存儲並按隱私政策限制使用。',
        'Card information is used solely for transfer processing and compliance checks, stored encrypted and used in accordance with the Privacy Policy.'
      ) },
      { h: AG('四、条款变更', '四、條款變更', '4. Changes'), p: AG(
        '本平台可因监管要求或业务调整更新本条款，更新后在应用内提示；继续使用银行户口相关服务即视为接受更新后的条款。',
        '本平台可因監管要求或業務調整更新本條款，更新後在應用內提示；繼續使用銀行卡相關服務即視為接受更新後的條款。',
        'These Terms may be updated for regulatory or business reasons and will be notified in the app; continued use of card services constitutes acceptance of the updated Terms.'
      ) },
    ],
  },
  {
    // 2026-09-20：PI 声明全文抽屉化——与 pi-terms / privacy-policy 同走 AgreementModal，三链接交互一致
    id: 'pi-declaration',
    version: 'v1.0',
    effectiveAt: '2026-09-01',
    title: AG('专业投资者声明', '專業投資者聲明', 'Professional Investor Declaration'),
    sections: [
      { h: AG('一、声明全文', '一、聲明全文', '1. Declaration'), p: KYC_DECLARATION_TEXT },
      { h: AG('二、专业投资者附加确认', '二、專業投資者附加確認', '2. PI Additional Confirmation'), p: PI_CONFIRM_EXTRA_TEXT },
    ],
  },
  // 2026-10-22 RO 整改：路演报名框「专业投资者定义」解释链接的正文——
  // 采用与 pi-terms §1 同一法律表述，走 AgreementModal（与关于页政策文件、PI 声明同一交互），不新造口径
  {
    id: 'pi-definition',
    version: 'v1.0',
    effectiveAt: '2026-09-01',
    title: AG('专业投资者定义', '專業投資者定義', 'Professional Investor Definition'),
    sections: [
      { h: AG('一、定义', '一、定義', '1. Definition'), p: AG(
        '专业投资者指《证券及期货条例》附表 1 第 1 条所定义的专业投资者，含机构专业投资者及个人专业投资者（如持有不少于 HK$8,000,000 投资组合的个人）。',
        '專業投資者指《證券及期貨條例》附表 1 第 1 條所定義的專業投資者，含機構專業投資者及個人專業投資者（如持有不少於 HK$8,000,000 投資組合的個人）。',
        'Professional investors are as defined in section 1 of Schedule 1 to the SFO, including institutional and individual professional investors (e.g. individuals with a portfolio of not less than HK$8,000,000).'
      ) },
      { h: AG('二、资格核验', '二、資格核驗', '2. Verification'), p: AG(
        '资格核验以香港证监会持牌人及注册机构登记册的公开记录为准，核验结果作为能否参与平台服务与活动的依据。',
        '資格核驗以香港證監會持牌人及註冊機構登記冊的公開記錄為準，核驗結果作為能否參與平台服務與活動的依據。',
        'Eligibility is verified against the public registers of the SFC, and the outcome determines whether you may use the platform services and attend its events.'
      ) },
    ],
  },
  // 2026-10-22：cp1/cp2 由占位模板替换为正式内容（依据 SFC 牌照证书 2026-08-31）。
  //   官网 highblockhk.com 当前只有邮件 MX、无 A 记录（www 为 NXDOMAIN），先不展示官网链接；
  //   注册编号 / 注册地址 / 董事名单仍未提供，暂不写入。
  {
    id: 'company-profile',
    version: 'v1.2',          // 2026-12-05：删「HKBTC 为母公司注册之品牌」句（APP 名称回退 HighBlock；合规裁定名称须与持牌主体一致）
    effectiveAt: '2026-12-05',
    title: AG('公司简介', '公司簡介', 'Company Profile'),
    sections: [
      { h: AG('一、公司概况', '一、公司概況', '1. Overview'), p: AG(
        '证券服务供应主体为 HighBlock Securities Limited（「本公司」），为根据香港《公司条例》注册成立的有限公司，持有香港证券及期货事务监察委员会第 1、4、9 类牌照（中央编号 BWW124）。本平台现阶段面向专业投资者提供私募市场资讯、项目研究及路演活动等服务。平台所载资料仅供一般参考，不构成投资建议、要约或招揽。任何投资机会及相关安排（如有）均以适用的正式文件为准。本 APP 目前不提供虚拟资产买卖、托管或交易服务。本公司提供的受规管活动，以上述牌照范围为限。',
        '證券服務供應主體為 HighBlock Securities Limited（「本公司」），為根據香港《公司條例》註冊成立的有限公司，持有香港證券及期貨事務監察委員會第 1、4、9 類牌照（中央編號 BWW124）。本平台現階段面向專業投資者提供私募市場資訊、項目研究及路演活動等服務。平台所載資料僅供一般參考，不構成投資建議、要約或招攬。任何投資機會及相關安排（如有）均以適用的正式文件為準。本 APP 目前不提供虛擬資產買賣、託管或交易服務。本公司提供的受規管活動，以上述牌照範圍為限。',
        'Securities services are provided by HighBlock Securities Limited (the "Company"), a limited company incorporated in Hong Kong under the Companies Ordinance, holding SFC Type 1, 4 and 9 licences (Central Entity No. BWW124). At this stage, the platform provides private market information, deal research and roadshow events to professional investors. Information contained on the platform is for general reference only and does not constitute investment advice, an offer or solicitation. Any investment opportunities and related arrangements (if any) are subject to the applicable formal documents. This App does not currently provide virtual asset dealing, custody or trading services. The regulated activities undertaken by the Company are limited to the licence scope stated above.'
      ) },
      { h: AG('二、监管资料', '二、監管資料', '2. Regulatory Status'), p: AG(
        '本公司获发牌照日期为 2026 年 8 月 31 日（首次发牌日期为 2026 年 8 月 5 日）。按牌照条件，第 4 类（就证券提供意见）及第 9 类（提供资产管理）受规管活动仅可向专业投资者提供服务。有关牌照资料、状态及条件，请以香港证券及期货事务监察委员会持牌人及注册机构公众纪录册为准。',
        '本公司獲發牌照日期為 2026 年 8 月 31 日（首次發牌日期為 2026 年 8 月 5 日）。按牌照條件，第 4 類（就證券提供意見）及第 9 類（提供資產管理）受規管活動僅可向專業投資者提供服務。有關牌照資料、狀態及條件，請以香港證券及期貨事務監察委員會持牌人及註冊機構公眾紀錄冊為準。',
        'The licence was issued on 31 August 2026 (first granted on 5 August 2026). Under the licence conditions, Type 4 (advising on securities) and Type 9 (asset management) services may only be provided to professional investors. For licence details, status and conditions, please refer to the public Register of Licensed Persons and Registered Institutions of the Securities and Futures Commission of Hong Kong.'
      ) },
      { h: AG('', '', ''), p: AG(
        '本网站资料仅供一般参考，不构成投资建议、要约、招揽或任何投资承诺。',
        '本網站資料僅供一般參考，不構成投資建議、要約、招攬或任何投資承諾。',
        'The information on this website is for general reference only and does not constitute investment advice, an offer, solicitation or any investment commitment.'
      ) },
    ],
  },
  {
    id: 'license-info',
    version: 'v1.2',          // 2026-12-05：删「HKBTC 为母公司注册之品牌」句（APP 名称回退 HighBlock；合规裁定名称须与持牌主体一致）
    effectiveAt: '2026-12-05',
    title: AG('牌照及监管信息', '牌照及監管信息', 'Licence & Regulatory Information'),
    sections: [
      { h: AG('一、监管牌照', '一、監管牌照', '1. Licence'), p: AG(
        '证券服务供应主体为 HighBlock Securities Limited（「本公司」），为香港证券及期货事务监察委员会持牌法团，中央编号（CE No.）与平台展示的牌照编号（SFC NO）同为 BWW124。发牌日期为 2026 年 8 月 31 日，首次发牌日期为 2026 年 8 月 5 日。持牌信息可于香港证监会持牌人及注册机构登记册（apps.sfc.hk）公开核实。本 APP 目前不提供虚拟资产买卖、托管或交易服务。本公司提供的受规管活动，以上述牌照范围为限。',
        '證券服務供應主體為 HighBlock Securities Limited（「本公司」），為香港證券及期貨事務監察委員會持牌法團，中央編號（CE No.）與平台展示的牌照編號（SFC NO）同為 BWW124。發牌日期為 2026 年 8 月 31 日，首次發牌日期為 2026 年 8 月 5 日。持牌信息可於香港證監會持牌人及註冊機構登記冊（apps.sfc.hk）公開核實。本 APP 目前不提供虛擬資產買賣、託管或交易服務。本公司提供的受規管活動，以上述牌照範圍為限。',
        'Securities services are provided by HighBlock Securities Limited (the "Company"), a licensed corporation with the Securities and Futures Commission of Hong Kong. The Central Entity Number (CE No.) and the licence number shown on the platform (SFC NO) are both BWW124. The licence was issued on 31 August 2026 and first granted on 5 August 2026. Licence status is publicly verifiable via the SFC Register of Licensed Persons and Registered Institutions (apps.sfc.hk). This App does not currently provide virtual asset dealing, custody or trading services. The regulated activities undertaken by the Company are limited to the licence scope stated above.'
      ) },
      { h: AG('二、受监管活动', '二、受監管活動', '2. Regulated Activities'), p: AG(
        '第 1 类：证券交易；第 4 类：就证券提供意见；第 9 类：提供资产管理。按牌照条件，第 4 类及第 9 类受规管活动仅可向专业投资者提供服务；「专业投资者」的定义见《证券及期货条例》及其附属法例。',
        '第 1 類：證券交易；第 4 類：就證券提供意見；第 9 類：提供資產管理。按牌照條件，第 4 類及第 9 類受規管活動僅可向專業投資者提供服務；「專業投資者」的定義見《證券及期貨條例》及其附屬法例。',
        'Type 1: dealing in securities; Type 4: advising on securities; Type 9: asset management. Under the licence conditions, Type 4 and Type 9 services may only be provided to professional investors, as defined in the Securities and Futures Ordinance and its subsidiary legislation.'
      ) },
    ],
  },
  // 全权委托协议正文（2026-11-16）：由「前端 KV 重排字段」改为纯文本章节——
  // 条款文字归法务（后台「协议文案维护」可编辑），前端只渲染；
  // 本人参数（经理/持牌代表/费率/限额/最低额）由 getAgreementById 的 params 注入 {{占位符}}。
  {
    id: 'mandate-agreement',
    version: 'v1.0',
    effectiveAt: '2026-11-05',
    title: AG('全权委托投资管理协议', '全權委託投資管理協議', 'Discretionary Investment Management Agreement'),
    sections: mandateAgreementSections,
  },
];

export function getAgreementById(id, translate = (s) => s, params = null) {
  // 返回时做品牌插值（浅拷贝 sections）：协议 mock 源以 {{BRAND*}}/{{LICENSE_TYPE}} 占位，
  // 展示为 Admin 配置的真实主体名。version/effectiveAt 元数据原样保留（固化语义）。
  // params（2026-11-16）：本人协议参数（经理/持牌代表/费率/限额/最低额），
  // 供 {{占位符}} 注入——委托协议正文由法务维护，前端不写死数字。
  const found = agreements.find(a => a.id === id);
  if (!found) return null;
  return {
    ...found,
    // 递归插值：h/p 可能是字符串、三语字典，或段落数组（正式法务文本一段一条）
    sections: (found.sections || []).map(s => ({
      ...s,
      h: resolveNode(s.h, translate, params),
      p: resolveNode(s.p, translate, params),
    })),
  };
}

// 递归品牌插值：字符串 / 三语字典 / 段落数组
function resolveNode(node, translate, params) {
  if (typeof node === 'string') return fillParams(resolveBrand(node, translate), params);
  if (Array.isArray(node)) return node.map(x => resolveNode(x, translate, params));
  if (node && typeof node === 'object') {
    const out = {};
    Object.keys(node).forEach(k => { out[k] = resolveNode(node[k], translate, params); });
    return out;
  }
  return node;
}

// 本人参数注入：未提供的占位符保持原样（宁可在页面上露出 {{X}}，也不要静默变成空串）
function fillParams(text, params) {
  if (!params || typeof text !== 'string' || text.indexOf('{{') === -1) return text;
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (
    Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : m
  ));
}

// （2026-09-20：KYC_DECLARATION_TEXT / PI_CONFIRM_EXTRA_TEXT 上移至 agreements 数组之前——
//   pi-declaration 协议条目需引用两常量，原定义在数组之后会触发 const TDZ ReferenceError）

// 电子签名法律提示（对齐实践案例 §3.7）
export const E_SIGNATURE_NOTICE_TEXT = AG(
  '通过在上方提供本人的电子签名，本人确认并同意此电子签名构成本人手写签名的合法且有约束力的表示。该等电子签署的文件将具有有效性和法律效力，与用笔和纸签署的实体合同具有同等有效性。在电子签署前，本人已经仔细审阅了{{BRAND}}的有关条款和条件，并且完全理解并同意受其所载之权利和义务的约束。',
  '通過在上方提供本人的電子簽名，本人確認並同意此電子簽名構成本人手寫簽名的合法且有約束力的表示。該等電子簽署的文件將具有有效性和法律效力，與用筆和紙簽署的實體合同具有同等有效性。在電子簽署前，本人已經仔細審閱了{{BRAND}}的有關條款和條件，並且完全理解並同意受其所載之權利和義務的約束。',
  'By providing my electronic signature above, I confirm and agree that such electronic signature constitutes a legal and binding representation of my handwritten signature. Electronically signed documents shall be valid and enforceable to the same effect as a contract executed by pen and paper. Before electronically signing, I have carefully reviewed the relevant terms and conditions of {{BRAND}} and fully understand and agree to be bound by the rights and obligations contained therein.'
);

// ---- 协议签署留痕（2026-09-15 · 全局统一台账） ----
// type: register(注册) / pi(PI 声明) / bank-card(银行户口协议) / terms-update(条款更新重同意)
//       / digital-asset(数字资产服务) / mmf-sweep(闲置资金自动申购授权，2026-12-06)
// （2026-09-15 裁决：KYC 内声明/电子签署移除，KYC 不再产生签署留痕）
export const agreementRecords = [
  // 预置：approved 账号已完成注册留痕
  { id: 'ar1', userId: 'u1', type: 'register', agreementIds: ['user-agreement', 'privacy-policy', 'risk-disclosure'], versions: ['v1.2', 'v1.2', 'v1.1'], signedAt: '2026-05-09 11:20:00', signatureImage: null },
  // 预置：数币法币通道「充值自动兑换」授权（VATP，2026-12-15）——演示账户默认已授权开启（定稿）
  { id: 'ar2', userId: 'u1', type: 'vatp-auto-convert', agreementIds: ['vatp-auto-convert'], versions: [VATP_AUTO_TERMS.version], termsVersion: VATP_AUTO_TERMS.version, signedAt: '2026-12-14 09:30:00', signatureImage: null },
];

export function recordAgreement({ type, agreementIds = [], signatureImage = null, userId = null }, operator = '系统') {
  const versions = agreementIds.map(id => getAgreementById(id)?.version || '—');
  const rec = {
    id: `ar${Date.now()}`,
    userId: userId || currentUser.id,
    type,
    agreementIds,
    versions,
    signedAt: formatNow(),
    signatureImage,
  };
  agreementRecords.unshift(rec);
  logAudit({
    operator: operator || '用户',
    category: type === 'pi' ? 'pi' : 'kyc',
    action: 'sign',
    target: `${(currentUser.name || '用户')}`,
    targetId: rec.id,
    note: `协议签署留痕（${type}）：${agreementIds.join(', ')} · 版本 ${versions.join('/')}${signatureImage ? ' · 含电子签名' : ''}`,
  });
  Storage.save();
  return rec;
}

// 开户协议签署判定（2026-10-15 · UC 对齐）：基金业务协议（三件套）后置到 KYC 通过后首次进 APP
// 的开户闸门签署——注册=集团 UC 身份层开户，不再承载业务协议。判定按 userId 查 agreementRecords，
// 快照持久化（Storage.save），签一次终身有效；条款更新重同意走 termsState/TermsUpdateGate 既有机制。
export function hasAgreedOnboarding(userId = null) {
  const uid = userId || currentUser.id;
  return agreementRecords.some(r => r.userId === uid && r.type === 'onboarding');
}

// 条款版本与重新同意（对齐实践案例"条款更新 → 弹窗通知 → 重新勾选"） ----
export const termsState = {
  currentVersion: 'v1.5',      // 当前生效条款版本（2026-12-01：隐私政策法务定稿修正版（共享/40 自然日/客服邮箱 support@）→ 条款包 v1.5，老用户登录后重同意）
  agreedVersion: 'v1.5',       // 当前用户已同意的版本（< currentVersion 时登录后弹重同意弹窗；默认一致不弹，后台「发布新版」后触发——2026-09-15 拍板）
  updatedAt: '2026-12-01 09:00:00',
};

export function bumpTermsVersion(operator = '系统管理员') {
  const n = Number(termsState.currentVersion.replace('v', '')) + 0.1;
  termsState.currentVersion = `v${n.toFixed(1)}`;
  termsState.updatedAt = formatNow();
  logAudit({ operator, category: 'config', action: 'update', target: '条款版本', targetId: '', note: `发布新版条款 ${termsState.currentVersion}（用户端将重新征求同意）` });
  Storage.save();
  return termsState.currentVersion;
}

// 协议文案维护（2026-11-03 · 后台法务维护入口原型）：按 id 原地替换 sections（保引用，用户端协议页即时可读）
export function updateAgreementSections(id, sections, operator = '系统管理员') {
  const doc = agreements.find(a => a.id === id);
  if (!doc) return false;
  doc.sections.length = 0;
  sections.forEach(s => doc.sections.push(s));
  logAudit({ operator, category: 'config', action: 'update', target: doc.title['zh-CN'], targetId: id, note: `更新协议文案（${doc.sections.length} 个小节，简/繁/EN 三语）` });
  Storage.save();
  return true;
}

export function agreeTermsUpdate(operator = '用户') {
  termsState.agreedVersion = termsState.currentVersion;
  recordAgreement({ type: 'terms-update', agreementIds: ['user-agreement', 'privacy-policy', 'risk-disclosure'] }, operator);
}

// 数字资产服务同意（2026-12-02）：与持牌平台条款包分开，各自升版、各自重弹——
// 钱包协议改版不该逼全部持牌用户重签，反之亦然。
// 记录仍写入 agreementRecords（审计可查），用 termsVersion 固化同意时的服务版本。
export function hasAgreedDigitalAssets(userId = null) {
  const uid = userId || currentUser.id;
  return agreementRecords.some(r => r.userId === uid
    && r.type === 'digital-asset'
    && r.termsVersion === digitalAssetTerms.currentVersion);
}

export function agreeDigitalAssets(operator = '用户') {
  const rec = {
    id: `ar${Date.now()}`,
    userId: currentUser.id,
    type: 'digital-asset',
    agreementIds: digitalAssetTerms.docs.map(d => d.id),
    versions: digitalAssetTerms.docs.map(d => d.version),
    termsVersion: digitalAssetTerms.currentVersion,
    signedAt: formatNow(),
    signatureImage: null,
  };
  agreementRecords.unshift(rec);
  logAudit({
    operator,
    category: 'config',
    action: 'sign',
    target: `${currentUser.name || '用户'}`,
    targetId: rec.id,
    note: `数字资产服务同意（${digitalAssetTerms.currentVersion}）：${rec.agreementIds.join(', ')}`,
  });
  Storage.save();
  return rec;
}

function formatNow() {
  return formatDeadlineFrom(Date.now());
}

// 业务单号生成（2026-08-14）：类型前缀 + 日期时间数字，如 DR20260812091522
// 前缀约定：DR 充值 / WR 提现 / SUB 申购 / EXT 退出 / DIV 投后分红 / TX 资金流水 / BR 广播通知
// datetime 缺省用当前时间；预置数据按 createdAt 派生保证单号稳定
export function genOrderNo(prefix, datetime) {
  const d = (datetime || formatNow()).replace(/[-: ]/g, '');
  return `${prefix}${d}`;
}

// 毫秒时间戳 → 本地 'YYYY-MM-DD HH:mm:ss'（时间格式工具）
function formatDeadlineFrom(ms) {
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function toHkd(currency, amount) {
  if (currency === 'HKD') return amount;
  const rate = exchangeRates[`${currency.toLowerCase()}-hkd`];
  return rate ? amount * rate.rate : amount;
}
export { toHkd };

function updateLatestTotal(deltaHkd) {
  const last = assetHistory[assetHistory.length - 1];
  last.total = Math.round(last.total + deltaHkd);
}

export function depositFunds({ currency, amount, method }) {
  const key = walletKeyOf(currency) || currency.toLowerCase();
  const w = wallet[key];
  if (!w || !amount || amount <= 0) return false;
  w.balance += amount;
  if (currentUser.account[key] !== undefined) currentUser.account[key] = w.balance;
  updateLatestTotal(toHkd(currency, amount));
  transactions.unshift({
    id: `t${Date.now()}`,
    orderNo: genOrderNo('TX'),
    type: 'deposit',
    amount,
    currency,
    status: 'completed',
    createdAt: formatNow(),
    method: method || '银行转账',
    reference: `REF${Date.now()}`,
  });
  pushNotification({
    type: 'wallet',
    title: '入金到账',
    body: '您的{label}入金 {sym}{amt} 已到账，可用资金已更新。', args: { label: w.label, sym: w.symbol, amt: amount.toLocaleString() },
  });
  Storage.save();
  return true;
}

export function withdrawFunds({ currency, amount, method }) {
  if (getFreezeState().frozen) return false; // INV-5 凡动必冻：安全冻结期内阻断出金（数据层兜底）
  const key = walletKeyOf(currency) || currency.toLowerCase();
  const w = wallet[key];
  if (!w || !amount || amount <= 0) return false;
  if (amount > w.balance) return false;
  w.balance -= amount;
  if (currentUser.account[key] !== undefined) currentUser.account[key] = w.balance;
  updateLatestTotal(-toHkd(currency, amount));
  transactions.unshift({
    id: `t${Date.now()}`,
    orderNo: genOrderNo('TX'),
    type: 'withdraw',
    amount,
    currency,
    status: 'completed',
    createdAt: formatNow(),
    method: method || '银行转账',
    reference: `REF${Date.now()}`,
  });
  pushNotification({
    type: 'wallet',
    title: '提现成功',
    body: '您的{label}提现 {sym}{amt} 已发起，资金将在 1-2 个工作日到账。', args: { label: w.label, sym: w.symbol, amt: amount.toLocaleString() },
  });
  Storage.save();
  return true;
}

// ========== 平台品牌信息（后台系统配置页可维护；About 页/登录页消费，2026-08-14 配置页清单化时纳入） ==========
export const platformBrand = {
  nameZh: 'HighBlock',              // 对外品牌名（登录页品牌区 / About 品牌卡主名；2026-12-05 合规裁定：名称须与持牌主体一致，撤销 12-02 HKBTC 改名；后台只读）
  nameFullZh: 'HighBlock Securities Limited', // 全称（About 版权 / 上架·持牌主体）
  nameEn: 'HighBlock Securities Limited',
  licenseNo: 'BWW124',              // 牌照编号（SFC NO；2026-10-22 RO 整改：不用 CE No. 措辞）
  licenseType: '香港证监会持牌法团',            // 牌照定性（About 品牌卡首行；2026-12-02 文案优化：定性 + 编号一行）
  licenseDesc: '第 1、4、9 类：证券交易 · 就证券提供意见 · 资产管理', // 受规管活动（类别号与活动名同行对应；2026-10-22 定版：以正式《风险披露声明》所载 1/4/9 类为准）
  appVersion: '2.0.0',             // 应用版本号（About 版本行；与应用市场注册版本保持一致）
};

// 法定文本品牌插值（2026-10-19）：协议/基金名 mock 源以 {{BRAND_FULL}}/{{BRAND}} 占位，
// 渲染时替换为 Admin 配置的真实主体名——改真实主体只需后台改品牌信息，不动法务文案源。
// 2026-12-05：{{BRAND}} 回绑 nameZh——APP 名称回退 HighBlock（合规裁定：名称须与持牌主体一致），
// 协议签署文本主体与平台品牌重新统一为单一品牌模型，不再维护 entityShort。
// 语义注记：替换发生在渲染时，协议文本随品牌配置变化；「版本固化」指 version/effectiveAt
// 元数据，正文主体名以当前配置为准（原型阶段无签署时文本快照，真实接入时由后端固化）。
export function resolveBrand(text, translate = (s) => s) {
  if (!text || text.indexOf('{{') === -1) return text;
  // 2026-10-22：translate 供三语渲染传入 t()——牌照类型/业务描述本身是词条源文，
  // 内联在法务文本里也要随界面语言切换（否则英文协议里夹中文牌照类型）
  return String(text)
    .split('{{BRAND_FULL}}').join(platformBrand.nameFullZh)
    .split('{{BRAND}}').join(platformBrand.nameZh)
    .split('{{LICENSE_TYPE}}').join(translate(platformBrand.licenseType))
    .split('{{LICENSE_DESC}}').join(translate(platformBrand.licenseDesc))
    .split('{{LICENSE_NO}}').join(platformBrand.licenseNo);
}

export function updatePlatformBrand(fields, operator) {
  const clean = {
    // 2026-12-05：App 名称属合规常量，锁定只读——忽略表单提交值，改名须走合规流程 + 数据迁移
    nameZh: platformBrand.nameZh,
    nameFullZh: String(fields.nameFullZh || '').trim(),
    nameEn: String(fields.nameEn || '').trim(),
    licenseNo: String(fields.licenseNo || '').trim(),
    licenseType: String(fields.licenseType || '').trim(),
    licenseDesc: String(fields.licenseDesc || '').trim(),
    appVersion: String(fields.appVersion || '').trim(),
  };
  if (!clean.nameFullZh || !clean.nameEn || !clean.licenseNo) return { ok: false, error: '请完整填写品牌信息（全称/英文名/牌照编号）' };
  if (!clean.licenseType || !clean.appVersion) return { ok: false, error: '请完整填写牌照类型与应用版本号' };
  Object.assign(platformBrand, clean);
  logAudit({ operator, category: 'config', action: 'update', target: '平台品牌信息', targetId: '', note: `更新平台品牌（${clean.nameZh} / SFC NO ${clean.licenseNo} / ${clean.licenseType} / v${clean.appVersion}）` });
  Storage.save();
  return { ok: true };
}

// ========== 商务合作联系方式（对外公开，游客可见） ==========
export const businessContact = {
  intro: '如有意向将项目提交至本平台路演、寻求机构合作或其他业务合作，请通过以下方式联系我们。',
  // 2026-11-30 测试清单「商务中心邮箱去掉」：email 字段保留仅停渲染（BusinessContact 摘行，恢复可逆）；
  // phone/whatsapp 由后台展示开关控制（showPhone/showWhatsapp，AdminConfig 可配）
  email: 'partners@highblockhk.com',
  phone: '+852 3568 8888',
  whatsapp: '+852 3568 8888',
  showPhone: true,
  showWhatsapp: true,
};

// ========== 平台资金账户（后台系统配置页可维护；充值入金/提现出金的账户载体，接后端为必要配置） ==========
// 2026-08-19 老板确认：未来业务银行统一使用星展银行（DBS）
// 2026-10-29：收款账户补齐国际电汇字段（bankNameEn / swift / bankCode / bankAddress）。
// 依据：用户的下一步动作是照着这张卡去填「另一家银行的汇款单」，字段集由汇款单决定，
// 不由我们的内部数据模型决定——少一个 SWIFT，用户就填不到底。
// 户名同时改为 HighBlock 客户资金账户口径（旧 HKBTC Limited 为 2.0 代号，品牌已定版）。
export const platformAccounts = {
  deposit: {
    bank: '星展银行（香港）',
    bankNameEn: 'DBS Bank (Hong Kong) Limited',
    accountName: 'HighBlock Securities Limited Client AC',
    accountNo: '016-456-000-1234',
    currency: 'HKD',
    bankCode: '016',
    swift: 'DHBKHKHH',
    bankAddress: "11/F, 248 Queen's Road East, Wan Chai, Hong Kong",
    // 转数快（FPS）识别码（2026-12-03）：仅 HKD；演示值，接后端由收款行确认
    fpsId: '16888888',
  },
  // 美元收款账户（2026-11-03 多币种闭环）：币种封闭，USD 资金只进美元基金，不做换汇。
  // 账号为 mock 演示值；接后端由银行开户文件提供。
  depositUsd: {
    bank: '星展银行（香港）',
    bankNameEn: 'DBS Bank (Hong Kong) Limited',
    accountName: 'HighBlock Securities Limited Client AC',
    accountNo: '016-456-000-5678',
    currency: 'USD',
    bankCode: '016',
    swift: 'DHBKHKHH',
    bankAddress: "11/F, 248 Queen's Road East, Wan Chai, Hong Kong",
  },
  withdraw: { bank: '星展银行（香港）', accountName: 'HighBlock Securities Limited', accountNo: '016-456-000-1234', currency: 'HKD' },
  // 美元打款账户（2026-11-03）：出金按币种从对应账户汇出，不做换汇。
  // 用同一个客户资金账户的美元子账户号（mock），银行侧事实待确认。
  withdrawUsd: { bank: '星展银行（香港）', accountName: 'HighBlock Securities Limited', accountNo: '016-456-000-5678', currency: 'USD' },
};

// 收款账户按币种取（2026-11-03）：HKD 走主账户，USD 走美元账户。
// 没有对应账户的币种返回 null —— 页面上不出现 = 不邀请用户汇这一笔。
export function platformDepositAccount(currency) {
  const cur = String(currency || '').toUpperCase();
  if (cur === 'HKD') return platformAccounts.deposit || null;
  if (cur === 'USD') return platformAccounts.depositUsd || null;
  return null;
}

// 打款账户按币种取（2026-11-03）：财务必须从与单据同币种的账户汇出，
// 否则银行会在打款环节做一次换汇——金额与到账币种都不再由平台控制。
export function platformWithdrawAccount(currency) {
  const cur = String(currency || '').toUpperCase();
  if (cur === 'HKD') return platformAccounts.withdraw || null;
  if (cur === 'USD') return platformAccounts.withdrawUsd || null;
  return null;
}

// 入金参考代码（2026-10-29）：用户在汇款备注里必须填写、财务据此把银行入账对上账户的 6 位代码。
// 由 userId 稳定派生（FNV-1a 播种 + LCG 展开）：不落库、不随会话/设备变化——
// 若每次进页面随机生成，用户第二次进来看到的码和已汇出去的那笔不一致，等于没有参考代码。
// 字母表去掉 I/O/0/1：银行备注栏手抄时这几个字符最容易认错。
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function depositRefCode(userId) {
  const seed = String(userId || currentUser.id || currentUser.name || 'highblock');
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    out += REF_ALPHABET[h % REF_ALPHABET.length];
  }
  return out;
}

// 2026-10-29 二轮（产品口径）：首期只有银行转账，eDDA 快捷入金整条链路下线——
// eddaAuth 授权状态 / authorizeEdda / 页面入口 / 种子单据 dr8 一并移除。

export function updatePlatformAccounts(kind, account, operator) {
  if (!platformAccounts[kind]) return { ok: false, error: '未知账户类型' };
  // 币种由账户类型决定，不允许后台改：deposit=HKD / depositUsd=USD / withdraw=HKD / withdrawUsd=USD。
  // 放开改会让「账户类型」与「账户币种」出现两种事实，页面按哪边取都可能错。
  const fixedCurrency = kind === 'deposit' || kind === 'withdraw' ? 'HKD'
    : kind === 'depositUsd' || kind === 'withdrawUsd' ? 'USD' : null;
  const clean = { bank: String(account.bank || '').trim(), accountName: String(account.accountName || '').trim(), accountNo: String(account.accountNo || '').trim(), currency: fixedCurrency || account.currency || 'HKD' };
  // 电汇字段只对已存在的键做保留（收款账户有、打款账户没有）：normalize 是白名单重建，
  // 漏掉这几个键的话后台保存一次就会把 SWIFT / 银行地址静默清空。
  ['bankNameEn', 'bankCode', 'swift', 'bankAddress'].forEach((k) => {
    if (account[k] !== undefined) clean[k] = String(account[k] || '').trim();
  });
  if (!clean.bank || !clean.accountName || !clean.accountNo) return { ok: false, error: '请完整填写银行 / 户名 / 账号' };
  platformAccounts[kind] = clean;
  const label = kind === 'deposit' ? '收款（港币）'
    : kind === 'depositUsd' ? '收款（美元）'
      : kind === 'withdrawUsd' ? '打款（美元）' : '打款（港币）';
  logAudit({ operator, category: 'config', action: 'update', target: '平台资金账户', targetId: kind, note: `更新${label}账户：${clean.bank} ${clean.accountNo}（${clean.currency}）` });
  Storage.save();
  return { ok: true };
}


// ========== 内容发布审批域（2026-11-27 · 内部闭环串行两节点 · 07 §3.13 / 08 §3.7.6）==========
// 职责划分（2026-11-26 会议拍板 + 2026-11-27 会签语义拍板；BPM 对接整体作废销账，见 07 §3.13.5）：
//   审批执行 → 本地审批单（publishApprovals）：法务 → RO 串行两节点，RO 终签即发布，零外部依赖
//   版本模型 → 本地发布档案（publishRecords，07 §3.13.3）：live / prevLive（回滚源）/ archived（下架存证）
// 状态机（08 §4.1.11）：draft（无在审单，可编辑）/ reviewing（子态 legal_reviewing → ro_reviewing 串行，
//   锁定编辑）/ published（RO 签发即发布，无独立待发布态）/ rejected（一驳即驳终态，含发布门指纹失效退回）/
//   revoked（撤销终态，内容回 draft）。无自动通过通道：所有发布必经两节点人工审批。
// 两实体形态（2026-11-27 拍板）：每轮提交生成一张新审批单（HB-PA-YYYY-NNN，timeline 天然冻结可回看）；
//   档案只管版本链（live/prevLive/archived），内容维度业务态实时派生不落库。
// 合规铁律（07 §3.13.2）：
//   ① Maker-Checker 数据层硬校验：提交人不可审自己单，同一单两节点必须不同账号
//     （边界：按账号 username 校验；一人持 legal+ro 双账号的人级同源性生产靠 SSO 统一身份，原型无法校验）
//   ② 轨迹 append-only 不可删改：每步落 {at, account, role, action, comment 全文, contentFingerprint}，
//     动作字典 submit/legal_approve/legal_reject/ro_sign/ro_reject/revoke/rollback；发布即冻结，按单导出
//   ③ 发布门前移至 RO 签发动作：指纹(工作副本) vs contentFingerprint，不一致 → rejected
//     （内容在审期间被改，多 tab 滞后是真实触发源）
//   ④ 内容指纹：CONTENT_FIELDS 白名单 canonicalize 后 FNV-1a 双 seed 64bit；status 与运行时数据不进指纹
//     → 纯状态变更免审实时生效（免审边界 = 仅指纹外字段）
// 角色权限：ops 可提交/撤销；legal/ro 各限审本节点（角色制可绑多账号，任一持有该角色的账号可审当前节点，
//   RO 单点休假/离职不阻塞发布）；super 只做运维（撤销提交/回滚），无发布按钮——RO 签发即上线。
// BPM 退役（2026-11-27）：bpmClient 适配层 / 事件队列 / eventId 幂等表 / bpmStateBucket(instanceState) /
//   IndexedDB 快照附件 / public/bpm.html 模拟页全部删除；老浏览器残留存储在模块加载时一次性清理。

// 内容维度业务态（实时派生，不落库：见 publishStateOf）
export const PUBLISH_BIZ_STATE = {
  DRAFT: 'draft',
  REVIEWING: 'reviewing',
  PUBLISHED: 'published',
};

// 审批单状态（08 §3.7.6 status；reviewing 以两个子态落库表达串行节点位）
export const PUBLISH_APPROVAL_STATUS = {
  LEGAL_REVIEWING: 'legal_reviewing',
  RO_REVIEWING: 'ro_reviewing',
  PUBLISHED: 'published',
  REJECTED: 'rejected',
  REVOKED: 'revoked', // 撤销终态（08 §4.1.11 补注：revoke 动作的单级归宿；内容回 draft 可编辑）
};

// timeline 动作字典（08 §4.1.11 PUBLISH_TIMELINE_ACTION；append-only 不可删改）
export const PUBLISH_TIMELINE_ACTION = {
  SUBMIT: 'submit',               // 提交审批（ops/super）
  LEGAL_APPROVE: 'legal_approve', // 法务通过（节点 1 → 转 RO）
  LEGAL_REJECT: 'legal_reject',   // 法务驳回（一驳即驳）
  RO_SIGN: 'ro_sign',             // RO 签发 = 发布动作（发布门指纹复验通过才生效）
  RO_REJECT: 'ro_reject',         // RO 驳回（含发布门指纹失效退回）
  REVOKE: 'revoke',               // 撤销提交（ops/super）
  ROLLBACK: 'rollback',           // 回滚上一版（super）
};

// 进指纹 / 冻结快照的前台可见内容字段（payload 边界）。
// 不含：status（纯状态变更免审实时生效，见 mergeLive）、investorCount/recentInvestors/waitlist/
// registered（运行时数据，渲染时从活数组回填）、allocationDate（退出分配运行时）。
export const CONTENT_FIELDS = {
  // 2026-12-01 项目模型重建：dossier 进指纹——研究资料改动要重审，与「发布审批管内容」一致。
  // 代价是本地快照体积翻倍（72 条档案约 300KB，快照里存两份：发布档案 + 审批单）。
  project: ['id', 'title', 'titleEn', 'sector', 'note', 'featured', 'rank', 'coverImage', 'coverIsSector', 'dossier'],
  event: ['id', 'projectId', 'projectName', 'sector', 'coverImage', 'type', 'title', 'date', 'time', 'timezone', 'description', 'agenda', 'highlights', 'speakerBio', 'joinNote', 'joinUrl', 'location', 'streamUrl', 'status', 'speaker', 'capacity'],
};

const PREVIEW_TOKEN_KEY = 'zhifu-preview-tokens';
const PREVIEW_TOKEN_TTL = 10 * 60 * 1000;
const PROJECT_DRAFT_KEY = 'zhifu-project-drafts'; // 维护人自查预览：AI 草稿（2026-12-14 试点第二批；resetPublishDemo 清除）
const APPROVAL_NO_KEY = 'zhifu-pa-no'; // 审批单号计数器 {year, seq}（HB-PA-YYYY-NNN 年内递增；resetPublishDemo 清除）

// ---- 内容指纹（canonicalize 后 hash；status 剔除 = 纯状态变更免审）----
function canonicalizeValue(v) {
  if (v === undefined) return null;
  if (Array.isArray(v)) return v.map(canonicalizeValue);
  if (v && typeof v === 'object') {
    const out = {};
    Object.keys(v).sort().forEach(k => { out[k] = canonicalizeValue(v[k]); });
    return out;
  }
  return v;
}

export function fingerprintContent(payload) {
  const clean = canonicalizeValue({ ...payload, status: undefined });
  const s = JSON.stringify(clean);
  // FNV-1a 双 seed（64bit 位宽拼接；指纹用途是同域内容变化检测，此位宽足够）
  const fnv = (seed) => {
    let h = seed;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  return fnv(0x811c9dc5) + fnv(0x193a1c81);
}

function pickContentFields(contentType, obj) {
  const keys = CONTENT_FIELDS[contentType] || [];
  return Object.fromEntries(keys.map(k => [k, obj ? obj[k] : undefined]));
}

// ---- localStorage 基建 + BPM 残留清理（readJson/writeJson 依赖；须在 ensurePublishSeed() 之前声明）----
const memoryStore = {}; // localStorage 不可用时兜底（node 直连单测 / 浏览器隐私模式；仅会话内存活）
// 启动时探测一次：node ≥26 存在全局 localStorage 但未配 --localstorage-file 时读写静默失败，
// typeof 检查会误判可用，必须真实读写探针验证。
let localStorageWorks = false;
try {
  if (typeof localStorage !== 'undefined') {
    const probe = '__zhifu_storage_probe__';
    localStorage.setItem(probe, '1');
    localStorageWorks = localStorage.getItem(probe) === '1';
    localStorage.removeItem(probe);
  }
} catch (e) { localStorageWorks = false; }

// BPM 退役清理（2026-11-27 本地闭环改版）：老浏览器残留的 BPM 工单/事件/幂等表与 IndexedDB 快照库，
// 模块加载时一次性清除（不只等「重置演示」）；node 直连环境无 localStorage/indexedDB，静默跳过。
if (localStorageWorks) {
  ['zhifu-bpm-state', 'zhifu-bpm-events', 'zhifu-bpm-processed'].forEach((k) => {
    try { localStorage.removeItem(k); } catch (e) { /* 忽略 */ }
  });
}
if (typeof indexedDB !== 'undefined') {
  try { indexedDB.deleteDatabase('zhifu-bpm-files'); } catch (e) { /* 忽略 */ }
}

// ---- 只读预览 token（未发布内容不裸奔：一次性语义 + 10 分钟 TTL + 绑定版本）----
// 声明位置在 ensurePublishSeed() 之前（readJson 依赖）；token 由审批抽屉「预览」按钮实时创建（绑 payloadSnapshot）
let previewTokens = readJson(PREVIEW_TOKEN_KEY, {});
function persistPreviewTokens() { writeJson(PREVIEW_TOKEN_KEY, previewTokens); }
let projectDrafts = readJson(PROJECT_DRAFT_KEY, {}); // { projectId: { patch, savedAt } }
function persistProjectDrafts() { writeJson(PROJECT_DRAFT_KEY, projectDrafts); }

export function createPublishPreviewToken(contentType, contentId, payload, versionId) {
  const token = `pt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  previewTokens[token] = { contentType, contentId, versionId, payload, expiresAt: Date.now() + PREVIEW_TOKEN_TTL };
  // 惰性清理过期 token
  Object.keys(previewTokens).forEach(k => {
    if (previewTokens[k].expiresAt < Date.now()) delete previewTokens[k];
  });
  persistPreviewTokens();
  return token;
}

export function resolvePublishPreviewToken(token) {
  previewTokens = readJson(PREVIEW_TOKEN_KEY, {});
  const hit = token && previewTokens[token];
  if (!hit) return { ok: false, reason: 'invalid' };
  if (hit.expiresAt < Date.now()) {
    delete previewTokens[token];
    persistPreviewTokens();
    return { ok: false, reason: 'expired' };
  }
  return { ok: true, data: hit };
}
// ---- 维护人自查预览（2026-12-14 内容块试点第二批 · 原型级 API 替身）----
// 真实链路：运营 AI 调 API 存草稿 → API 按块模型校验 → 返回带时效 token 的预览链接。
// 原型里 saveProjectDraft 就是这个 API：校验（validateBlocks）→ 草稿落盘 →
// 以「线上内容 + 草稿叙述段」的完整 payload 建预览 token（复用 PREVIEW_TOKEN，10 分钟 TTL）。
// 预览链接 #project/<id>?preview=<token>，ProjectDetail 挂载时解析注入，直达「分析」页签。
const NARRATIVE_DRAFT_FIELDS = ['business', 'financial', 'pastDeal'];
export function saveProjectDraft(projectId, dossierPatch) {
  const patch = dossierPatch || {};
  const errors = [];
  NARRATIVE_DRAFT_FIELDS.forEach((f) => {
    if (!Array.isArray(patch[f])) return; // 只校验以块/行数组形态提交的叙述段；骨架字段不在草稿范围
    const res = validateBlocks(patch[f]);
    if (!res.ok) errors.push(...res.errors.map((e) => `${f}: ${e}`));
  });
  if (errors.length) return { ok: false, error: '块校验未通过', errors };
  const base = getLiveProjectById(projectId) || projects.find((p) => p.id === projectId);
  if (!base) return { ok: false, error: '项目不存在' };
  // 完整 payload（其余段落取线上现值），预览页整页可渲染；深拷贝与内存态解耦后进 localStorage
  const payload = JSON.parse(JSON.stringify({ ...base, dossier: { ...(base.dossier || {}), ...patch } }));
  const token = createPublishPreviewToken('project', projectId, payload);
  projectDrafts[projectId] = { patch: JSON.parse(JSON.stringify(patch)), savedAt: Date.now() };
  persistProjectDrafts();
  return { ok: true, token, hash: `#project/${projectId}?preview=${token}`, savedAt: projectDrafts[projectId].savedAt };
}
export function getProjectDraft(projectId) {
  projectDrafts = readJson(PROJECT_DRAFT_KEY, {});
  return projectDrafts[projectId] || null;
}
export function clearProjectDraft(projectId) {
  projectDrafts = readJson(PROJECT_DRAFT_KEY, {});
  if (!projectDrafts[projectId]) return;
  delete projectDrafts[projectId];
  persistProjectDrafts();
}

// ---- 发布档案（每条对外内容一条；版本模型 = 07 §3.13.3：live / prevLive / archived）----
// 档案只管版本链，不含审批语义（轨迹/状态在审批单上）；内容维度业务态实时派生（publishStateOf）。
export const publishRecords = [];

// ---- 审批单（每轮提交一张；append-only timeline 内嵌；字段契约 = 08 §3.7.6）----
// no=HB-PA-YYYY-NNN / targetType-targetId-targetTitle / status(含子态) / submissionSeq /
// payloadSnapshot + contentFingerprint / timeline / submittedBy(-Name)-submittedAt / prevLiveRef / publishedAt
export const publishApprovals = [];

function pubIdOf(contentType, contentId) { return `pub-${contentType}-${contentId}`; }
function versionIdOf(contentType, contentId, seq) { return `pub-${contentType}-${contentId}-v${seq}`; }

function liveSourceOf(contentType) { return contentType === 'project' ? projects : events; }
function findLiveSourceObj(contentType, contentId) { return liveSourceOf(contentType).find(x => x.id === contentId) || null; }

// 审批单号（08 §4.2）：提交审批时生成，序号年内递增；种子播种时对齐计数器基线（见 ensurePublishSeed）
function nextApprovalNo() {
  const year = new Date().getFullYear();
  const st = readJson(APPROVAL_NO_KEY, null) || { year: 2026, seq: 0 };
  const seq = st.year === year ? Number(st.seq || 0) + 1 : 1;
  writeJson(APPROVAL_NO_KEY, { year, seq });
  return `HB-PA-${year}-${String(seq).padStart(3, '0')}`;
}

// timeline 条目（append-only；每条带账号/角色/动作/意见全文/当时指纹）
function makeTimelineEntry(account, role, action, comment, fingerprint, at) {
  return { at: at || formatNow(), account, role, action, comment: comment || '', contentFingerprint: fingerprint || null };
}

// ---- 派生 helpers：审批单 ↔ 档案（bizState 不落库，实时派生，撤销/驳回后语义自动正确）----
// 在审单（至多一张：legal_reviewing 或 ro_reviewing 子态）
export function getActiveApproval(contentType, contentId) {
  return publishApprovals.find(a => a.targetType === contentType && a.targetId === contentId
    && (a.status === PUBLISH_APPROVAL_STATUS.LEGAL_REVIEWING || a.status === PUBLISH_APPROVAL_STATUS.RO_REVIEWING)) || null;
}
// 同内容全部审批单（历史轮，按提交时间正序 = 轮次序）
export function getApprovalsByTarget(contentType, contentId) {
  return publishApprovals
    .filter(a => a.targetType === contentType && a.targetId === contentId)
    .sort((x, y) => (x.submittedAt || '').localeCompare(y.submittedAt || ''));
}
export function getApprovalByNo(no) { return publishApprovals.find(a => a.no === no) || null; }
// 内容维度业务态（07 §3.13.1）：在审单存在 → reviewing；否则 live → published；否则 draft。
// rejected/revoked 不是内容态：驳回/撤销后内容即回 draft（可编辑），事实保留在审批单流水。
export function publishStateOf(contentType, contentId) {
  if (getActiveApproval(contentType, contentId)) return PUBLISH_BIZ_STATE.REVIEWING;
  const rec = getPublishRecord(contentType, contentId);
  return rec && rec.live ? PUBLISH_BIZ_STATE.PUBLISHED : PUBLISH_BIZ_STATE.DRAFT;
}

// 内容列表行副行口径（AdminProjects/AdminEvents 共用；权威事实在审批单流水，这里只给一行摘要）
export function contentBizBadge(contentType, contentId) {
  const act = getActiveApproval(contentType, contentId);
  if (act) {
    return {
      text: act.status === PUBLISH_APPROVAL_STATUS.LEGAL_REVIEWING ? '审批中 · 法务审阅' : '审批中 · RO 签发',
      cls: 'col-status-sub--info',
    };
  }
  const rec = getPublishRecord(contentType, contentId);
  if (rec && rec.live) {
    if (rec.pendingChanges) return { text: '有修改待重审', cls: 'col-status-sub--warn' };
    return null; // 已发布且无修改：无副行
  }
  const hist = getApprovalsByTarget(contentType, contentId);
  const last = hist[hist.length - 1];
  if (last && last.status === PUBLISH_APPROVAL_STATUS.REJECTED) {
    return { text: '已驳回 · 照意见修改后重提', cls: 'col-status-sub--err' };
  }
  return { text: '未发布', cls: 'col-status-sub--muted' };
}

// 种子（2026-11-27 本地闭环版）：全量存量内容 = 已发布 v1（前台演示现状不变）；审批分支用 v2 审批单覆盖——
//   e4 v2 RO 待签（法务已过，意见互见）/ e5 v2 已签发（prevLive=v1 可回滚）/ e3 v2 RO 驳回 / p3 v2 撤销。
// draft 分支不占种子：由「新建内容」动线演示（零破坏现状）。
// 审批时间戳写死（审批是历史事实，不随跨天重锚；内容日期重锚见 reanchorSeedDates——审批单快照同步刷新）。
function seedTimelineV1(fp, t) {
  return [
    { at: t.submitAt, account: 'ops', role: 'ops', action: 'submit', comment: '首次发布送审。', contentFingerprint: fp },
    { at: t.legalAt, account: 'legal', role: 'legal', action: 'legal_approve', comment: '表述合规，未见收益承诺与保本表述。', contentFingerprint: fp },
    { at: t.roAt, account: 'ro', role: 'ro', action: 'ro_sign', comment: '风险披露充分，与发售文件一致，签发上线。', contentFingerprint: fp },
  ];
}

function ensurePublishSeed() {
  if (publishRecords.length) return;
  let noSeq = 0;
  const nextNo = () => `HB-PA-2026-${String(++noSeq).padStart(3, '0')}`;

  // 全量 v1：已发布单 + 档案 live（每内容一张单 + 一份档案；publishedBy = RO 签发人）
  const seedV1 = (contentType, obj, t) => {
    const snapshot = pickContentFields(contentType, obj);
    const fp = fingerprintContent(snapshot);
    const no = nextNo();
    publishRecords.push({
      id: pubIdOf(contentType, obj.id), contentType, contentId: obj.id,
      submissionSeq: 1, pendingChanges: false,
      live: { versionId: versionIdOf(contentType, obj.id, 1), fingerprint: fp, payloadSnapshot: snapshot, publishedAt: t.publishedAt, publishedBy: '陈主任', approvalNo: no },
      prevLive: null, archived: null,
    });
    publishApprovals.push({
      no, targetType: contentType, targetId: obj.id, targetTitle: snapshot.title || '',
      status: 'published', submissionSeq: 1,
      payloadSnapshot: snapshot, contentFingerprint: fp,
      timeline: seedTimelineV1(fp, t),
      submittedBy: 'ops', submittedByName: '王运营', submittedAt: t.submitAt,
      changeSummary: '首次发布', prevLiveRef: null, publishedAt: t.publishedAt,
    });
  };
  projects.forEach(p => seedV1('project', p, { submitAt: '2026-11-10 09:30:00', legalAt: '2026-11-10 14:05:12', roAt: '2026-11-10 16:41:37', publishedAt: '2026-11-10 16:41:40' }));
  events.forEach(e => seedV1('event', e, { submitAt: '2026-11-10 09:40:00', legalAt: '2026-11-10 14:18:22', roAt: '2026-11-10 15:52:09', publishedAt: '2026-11-10 15:52:12' }));

  // v2 分支：追加第二轮审批单（live=v1 继续在线，除非 v2 已签发；patch 造出「待审的修改」）
  const seedV2 = (contentType, id, cfg) => {
    const rec = getPublishRecord(contentType, id);
    const obj = findLiveSourceObj(contentType, id);
    if (!rec || !obj) return null;
    // 待审修改同步落工作副本（活数组）：审批期编辑已锁，工作副本 = 提交时的待审内容；
    // 前台读 live 快照不受影响，且 RO 签发时发布门指纹复验天然通过（种子不自带多 tab 竞态坑）。
    // e3 驳回场景同理：被驳的那版留在工作副本，运营照驳回意见改内容后才能重提（指纹门自洽）。
    Object.assign(obj, cfg.patch || {});
    const snap = pickContentFields(contentType, obj);
    const fp = fingerprintContent(snap);
    const no = nextNo();
    publishApprovals.push({
      no, targetType: contentType, targetId: id, targetTitle: snap.title || '',
      status: cfg.status, submissionSeq: 2,
      payloadSnapshot: snap, contentFingerprint: fp,
      timeline: (cfg.timeline || []).map(t => ({ ...t, contentFingerprint: fp })),
      submittedBy: 'ops', submittedByName: '王运营', submittedAt: cfg.submittedAt,
      changeSummary: cfg.changeSummary || '', prevLiveRef: cfg.prevLiveRef || null,
      publishedAt: cfg.publishedAt || null,
    });
    rec.submissionSeq = 2;
    return no;
  };

  // e4 v2 RO 待签：法务已过（先审者意见后审者天然可见），RO 签发主动线演示
  if (events.some(e => e.id === 'e4')) seedV2('event', 'e4', {
    status: 'ro_reviewing',
    submittedAt: '2026-11-19 10:21:44',
    changeSummary: '更新产品演示描述与议程第三项（新增 SLAM 精度指标表述）。',
    patch: { description: `${(events.find(e => e.id === 'e4') || {}).description || ''}\n\n本轮更新：现场演示新增 SLAM 精度指标实测环节，议程第三项同步调整。` },
    timeline: [
      { at: '2026-11-19 10:21:44', account: 'ops', role: 'ops', action: 'submit', comment: '更新产品演示描述与议程第三项（新增 SLAM 精度指标表述）。' },
      { at: '2026-11-19 11:32:05', account: 'legal', role: 'legal', action: 'legal_approve', comment: '更新表述未见收益承诺，同意。' },
    ],
  });

  // e5 v2 已签发：RO 签发即发布，v2 在线、v1 留 prevLive 可回滚（prevLiveRef 指向 v1 单）
  {
    const rec5 = getPublishRecord('event', 'e5');
    const e5obj = events.find(e => e.id === 'e5');
    if (rec5 && rec5.live && e5obj) {
      const e5Patch = { description: `${e5obj.description || ''}\n\n本轮更新：RWA 表述调整为与对外口径一致的中性措辞，风险披露同步更新。` };
      const no5 = seedV2('event', 'e5', {
        status: 'published',
        submittedAt: '2026-11-18 15:03:10',
        changeSummary: '更新 RWA 表述与风险披露措辞。',
        patch: e5Patch,
        prevLiveRef: rec5.live.approvalNo || null,
        publishedAt: '2026-11-18 17:44:05',
        timeline: [
          { at: '2026-11-18 15:03:10', account: 'ops', role: 'ops', action: 'submit', comment: '更新 RWA 表述与风险披露措辞。' },
          { at: '2026-11-18 16:20:31', account: 'legal', role: 'legal', action: 'legal_approve', comment: 'RWA 表述中性，同意。' },
          { at: '2026-11-18 17:44:03', account: 'ro', role: 'ro', action: 'ro_sign', comment: '已核对与对外口径一致，签发上线。' },
        ],
      });
      // 档案版本链：v2 在线、v1 留 prevLive（回滚源）
      rec5.prevLive = rec5.live;
      const snap5 = pickContentFields('event', e5obj); // e5obj 已含 e5Patch（seedV2 内 Object.assign）
      rec5.live = {
        versionId: versionIdOf('event', 'e5', 2),
        fingerprint: fingerprintContent(snap5),
        payloadSnapshot: snap5,
        publishedAt: '2026-11-18 17:44:05',
        publishedBy: '陈主任',
        approvalNo: no5,
      };
    }
  }

  // e3 v2 RO 驳回：一驳即驳终态（v1 继续在线；驳回意见提交人可见，照单修改后重提——
  // patch 即被驳回的那版内容，活数组未改 → 重提会被「指纹一致」拒绝，语义自洽）
  if (events.some(e => e.id === 'e3')) seedV2('event', 'e3', {
    status: 'rejected',
    submittedAt: '2026-11-17 11:11:00',
    changeSummary: '新增实验室参观名额与签到流程说明。',
    patch: { description: `${(events.find(e => e.id === 'e3') || {}).description || ''}\n\n新增：实验室参观环节可亲眼观看原型机运行演示，名额有限。` },
    timeline: [
      { at: '2026-11-17 11:11:00', account: 'ops', role: 'ops', action: 'submit', comment: '新增实验室参观名额与签到流程说明。' },
      { at: '2026-11-17 13:40:00', account: 'legal', role: 'legal', action: 'legal_approve', comment: '参观流程描述无合规问题，同意。' },
      { at: '2026-11-17 15:05:44', account: 'ro', role: 'ro', action: 'ro_reject', comment: '「亲眼观看原型机运行演示」属业绩暗示表述，请改为中性描述后重新提交；另请补充名额有限的风险提示。' },
    ],
  });

  // p3 v2 撤销：撤销终态（单 revoked，内容回 draft 可编辑；审批流水保留撤销事实）
  if (projects.some(p => p.id === 'p3')) seedV2('project', 'p3', {
    status: 'revoked',
    submittedAt: '2026-11-24 09:12:30',
    changeSummary: '更新估值与意向截止说明（后撤销）。',
    timeline: [
      { at: '2026-11-24 09:12:30', account: 'ops', role: 'ops', action: 'submit', comment: '更新估值与意向截止说明。' },
      { at: '2026-11-24 10:05:10', account: 'ops', role: 'ops', action: 'revoke', comment: '内容需再打磨，撤销提交回编辑。' },
    ],
  });

  // 种子单号计数器基线：仅 key 不存在（首次播种/演示重置后）时写；load 恢复快照后按最大序号校准
  if (!readJson(APPROVAL_NO_KEY, null)) writeJson(APPROVAL_NO_KEY, { year: 2026, seq: noSeq });
}

ensurePublishSeed();

// ---- localStorage KV 基建（readJson/writeJson：预览 token / 审批单号计数器等独立 key 共用）----
function readJson(key, fallback) {
  try {
    const raw = localStorageWorks ? localStorage.getItem(key) : (key in memoryStore ? memoryStore[key] : null);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function writeJson(key, val) {
  try {
    const raw = JSON.stringify(val);
    if (localStorageWorks) localStorage.setItem(key, raw);
    else memoryStore[key] = raw;
  } catch (e) { /* 存储不可用 */ }
}

// 演示用「进行中」场次：一场线上、一场线下（六种组合都要有样例）
const LIVE_DEMO_EVENT_IDS = ['e1', 'e2'];

// ---- 种子日期跨天重锚（2026-11-23）----
// 路演/项目种子日期已相对化（见 EVENT_SEED_SHIFTS 注释）。快照会把播种那天的日期固化，
// 跨天后在此重锚回「今天 + 偏移」，保证进行中/已超时/已截止等演示分支永远有活样例。
let seedAnchor = seedShiftDate(0);   // 播种锚点日，随快照持久化（save/load）；旧快照缺此键 → 视为需重锚

// 种子条目改期后，各版本 payloadSnapshot 与指纹必须同步刷新——live 对象日期一变，
// 指纹不一致会把全部种子条目误判成「有修改待重审」（pendingChanges 判定 = 工作副本指纹 vs 快照指纹）。
// 审批单快照也要同步刷新（漏了会把种子审批单的指纹与档案/工作副本错开，签发门误拦）。
function bumpSeedSnapshot(rec, patch) {
  if (!rec) return;
  ['live', 'prevLive', 'archived'].forEach(k => {
    const ver = rec[k];
    if (ver && ver.payloadSnapshot) {
      Object.assign(ver.payloadSnapshot, patch);
      ver.fingerprint = fingerprintContent(ver.payloadSnapshot);
    }
  });
  publishApprovals.forEach((a) => {
    if (a.targetType !== rec.contentType || a.targetId !== rec.contentId) return;
    Object.assign(a.payloadSnapshot, patch);
    a.contentFingerprint = fingerprintContent(a.payloadSnapshot);
    a.timeline.forEach((t) => { t.contentFingerprint = a.contentFingerprint; });
  });
}

function reanchorSeedDates(today) {
  Object.entries(EVENT_SEED_SHIFTS).forEach(([id, days]) => {
    const e = events.find(x => x.id === id);
    if (!e) return;
    const patch = { date: seedShiftDate(days) };
    if (LIVE_DEMO_EVENT_IDS.includes(id)) patch.time = liveWindowOf(id); // 「进行中」依赖当前小时
    Object.assign(e, patch);
    bumpSeedSnapshot(getPublishRecord('event', id), patch);
  });
}

// 「进行中」样例每次 load 都按当前时刻重算，不只在跨天时。
// 原因：同一天里上午打开时它的时间窗是 10:00–11:00，下午再打开就落在窗外，
// 整页看不到「進行中」这个状态——而演示要求状态随时都在。
// 值没变就跳过，避免每次 load 白刷一遍指纹。
function refreshLiveDemoEvent() {
  LIVE_DEMO_EVENT_IDS.forEach((id) => {
    const e = events.find(x => x.id === id);
    if (!e) return;
    const patch = { date: seedShiftDate(0), time: liveWindowOf(id) };
    if (e.date === patch.date && e.time === patch.time) return;
    Object.assign(e, patch);
    bumpSeedSnapshot(getPublishRecord('event', id), patch);
  });
}

// ---- 发布档案 API ----
export function getPublishRecords() { return publishRecords; }
export function getPublishRecord(contentType, contentId) {
  return publishRecords.find(r => r.contentType === contentType && r.contentId === contentId) || null;
}
export function getPublishStats() {
  const by = { reviewing: 0, published: 0, draft: 0 };
  publishRecords.forEach((r) => {
    const st = publishStateOf(r.contentType, r.contentId);
    if (st === PUBLISH_BIZ_STATE.REVIEWING) by.reviewing += 1;
    else if (st === PUBLISH_BIZ_STATE.PUBLISHED) by.published += 1;
    else by.draft += 1;
  });
  return by;
}

// 编辑锁：审批中锁定编辑（改了也白发，先撤销提交）
export function canEditContent(contentType, contentId) {
  if (getActiveApproval(contentType, contentId)) {
    return { ok: false, reason: '审批进行中，编辑已锁定；如需修改请先撤销提交' };
  }
  return { ok: true };
}

// 内容保存（录入/编辑统一入口）：锁定校验 + published 编辑打 pendingChanges 标记
export function upsertContent(contentType, payload, { operator = '' } = {}) {
  const isNew = !findLiveSourceObj(contentType, payload.id);
  if (!isNew) {
    const guard = canEditContent(contentType, payload.id);
    if (!guard.ok) return { ok: false, error: guard.reason };
  }
  const arr = liveSourceOf(contentType);
  if (isNew) {
    arr.unshift(payload);
    // 新内容：draft 档案（无 live 无审批单，提交审批时才建单）
    publishRecords.push({
      id: pubIdOf(contentType, payload.id), contentType, contentId: payload.id,
      submissionSeq: 0, pendingChanges: false, live: null, prevLive: null, archived: null,
    });
    logAudit({ operator, category: contentType, action: 'create', target: payload.title || payload.id, targetId: payload.id, note: `新建${contentType === 'project' ? '项目' : '路演'}（草稿，未发布）` });
  } else {
    const idx = arr.findIndex(x => x.id === payload.id);
    arr[idx] = { ...arr[idx], ...payload };
    const rec = getPublishRecord(contentType, payload.id);
    logAudit({ operator, category: contentType, action: 'update', target: payload.title || payload.id, targetId: payload.id, note: '编辑内容' });
    if (rec && rec.live && publishStateOf(contentType, payload.id) === PUBLISH_BIZ_STATE.PUBLISHED) {
      // 线上保留旧版：编辑只动工作副本，指纹变了 → 标记待重审（提交后走 v(n+1)）
      rec.pendingChanges = fingerprintContent(pickContentFields(contentType, arr[idx])) !== rec.live.fingerprint;
    }
  }
  Storage.save();
  return { ok: true };
}

// 提交审批（v(n+1)）：冻结快照 + 指纹 + 新建审批单（legal_reviewing 起，07 §3.13.2 串行两节点）
export function submitForReview(contentType, contentId, { operator = '', operatorUsername = 'ops', changeSummary = '' } = {}) {
  const rec = getPublishRecord(contentType, contentId);
  const liveObj = findLiveSourceObj(contentType, contentId);
  if (!liveObj) return { ok: false, error: '内容不存在' };
  if (!rec) return { ok: false, error: '发布档案缺失' };
  if (getActiveApproval(contentType, contentId)) return { ok: false, error: '已有版本在审，请先撤销提交' };
  const snapshot = pickContentFields(contentType, liveObj);
  if (!snapshot.title || !String(snapshot.title).trim()) return { ok: false, error: '标题必填' };
  const fp = fingerprintContent(snapshot);
  if (rec.live && fp === rec.live.fingerprint) {
    return { ok: false, error: '内容无实质变更（指纹一致），无需重新审批' };
  }
  const seq = (rec.submissionSeq || 0) + 1;
  const approval = {
    no: nextApprovalNo(),
    targetType: contentType,
    targetId: contentId,
    targetTitle: snapshot.title || '',
    status: PUBLISH_APPROVAL_STATUS.LEGAL_REVIEWING,
    submissionSeq: seq,
    payloadSnapshot: snapshot,
    contentFingerprint: fp,
    timeline: [makeTimelineEntry(operatorUsername, roleOfUsername(operatorUsername) || 'ops', PUBLISH_TIMELINE_ACTION.SUBMIT, changeSummary || '内容更新', fp)],
    submittedBy: operatorUsername,
    submittedByName: operator || operatorUsername,
    submittedAt: formatNow(),
    changeSummary: changeSummary || '内容更新',
    prevLiveRef: rec.live ? (rec.live.approvalNo || null) : null, // 发布后可回滚到本单记录的上一在线版
    publishedAt: null,
  };
  publishApprovals.push(approval);
  rec.submissionSeq = seq;
  rec.pendingChanges = false;
  logAudit({ operator: operator || '运营', category: contentType, action: 'submitReview', target: snapshot.title, targetId: contentId, note: `提交审批 v${seq}（${approval.no}）` });
  Storage.save();
  return { ok: true, no: approval.no };
}

// 撤销提交（在审单 → revoked 终态，内容回 draft 可编辑；append-only 落 revoke 轨迹）
export function withdrawSubmission(contentType, contentId, { operator = '', operatorUsername = 'ops' } = {}) {
  const act = getActiveApproval(contentType, contentId);
  if (!act) return { ok: false, error: '当前无在审审批单' };
  act.status = PUBLISH_APPROVAL_STATUS.REVOKED;
  act.timeline.push(makeTimelineEntry(operatorUsername, roleOfUsername(operatorUsername) || 'ops', PUBLISH_TIMELINE_ACTION.REVOKE, '撤销提交，内容回草稿', act.contentFingerprint));
  logAudit({ operator: operator || '运营', category: contentType, action: 'withdraw', target: act.targetTitle, targetId: contentId, note: `撤销提交（${act.no}）` });
  Storage.save();
  return { ok: true };
}

// 发布（无独立手动发布动作：RO 签发即发布，见 signOffRo——发布门指纹复验内嵌在签发动作里）

// 下架（published → 隐藏；在审单自动撤销）
export function unpublishContent(contentType, contentId, { operator = '' } = {}) {
  const rec = getPublishRecord(contentType, contentId);
  if (!rec || !rec.live) return { ok: false, error: '当前无在线版本' };
  if (getActiveApproval(contentType, contentId)) {
    withdrawSubmission(contentType, contentId, { operator, operatorUsername: 'ops' }); // 在审版本随下架自动撤销
  }
  rec.archived = { ...rec.live, unpublishedAt: formatNow() }; // 下架时间：列表「下架 · 时间」动词列的数据源（2026-11-24）
  rec.live = null;
  logAudit({ operator: operator || 'super', category: contentType, action: 'unpublish', target: rec.archived.payloadSnapshot.title, targetId: contentId, note: '下架（前台已隐藏，可回滚恢复）' });
  Storage.save();
  return { ok: true };
}

// 回滚上一版（prevLive/archived 恢复上线）——档案版本链操作 + rollback 轨迹落当前在线版审批单（08 铁律：轨迹不可缺步）
export function rollbackLive(contentType, contentId, { operator = '', operatorUsername = 'super' } = {}) {
  const rec = getPublishRecord(contentType, contentId);
  if (!rec) return { ok: false, error: '发布档案缺失' };
  if (getActiveApproval(contentType, contentId)) return { ok: false, error: '审批进行中，不可回滚' };
  const restore = rec.prevLive || rec.archived;
  if (!restore) return { ok: false, error: '无可回滚的历史版本' };
  // 轨迹落在被回退版本（当前在线版）的审批单上：该单已 published，rollback 是对它发布结果的档案操作
  if (rec.live && rec.live.approvalNo) {
    const act = getApprovalByNo(rec.live.approvalNo);
    if (act) act.timeline.push(makeTimelineEntry(operatorUsername, roleOfUsername(operatorUsername) || 'super', PUBLISH_TIMELINE_ACTION.ROLLBACK, `回滚上线 ${restore.versionId}（回退 ${rec.live.versionId}）`, act.contentFingerprint));
  }
  rec.live = { ...restore };
  rec.prevLive = null;
  rec.archived = null;
  rec.pendingChanges = false;
  logAudit({ operator: operator || 'super', category: contentType, action: 'rollback', target: rec.live.payloadSnapshot.title, targetId: contentId, note: `回滚上线（${rec.live.versionId}）` });
  Storage.save();
  return { ok: true };
}

// 演示重置（仅 super；清审批单/单号计数器/预览 token，发布档案与审批单回种子）
export function resetPublishDemo({ operator = '' } = {}) {
  publishRecords.length = 0;
  publishApprovals.length = 0;
  [APPROVAL_NO_KEY, PREVIEW_TOKEN_KEY, PROJECT_DRAFT_KEY].forEach(k => {
    delete memoryStore[k];
    if (localStorageWorks) { try { localStorage.removeItem(k); } catch (e) { /* 忽略 */ } }
  });
  ensurePublishSeed();
  logAudit({ operator: operator || 'super', category: 'publish', action: 'reset', target: '发布审批演示数据', targetId: '', note: '重置到初始演示态（含种子审批记录）' });
  Storage.save();
  return { ok: true };
}

// ---- 审批动作 API（本地闭环串行两节点；Maker-Checker 数据层硬校验，07 §3.13.2 ①）----
// 角色按账号实时查表（adminUsers 支持后台增改账号）——不信任调用方自称的角色
function roleOfUsername(username) {
  const u = adminUsers.find(x => x.username === username);
  return u ? u.role : null;
}
// 通用前置：单在审 + 账号角色匹配当前节点 + 提交人不可审自己单；RO 节点另校验与法务节点不同账号
function assertApprovalAction(act, username) {
  if (!act) return { ok: false, error: '审批单不存在' };
  const atLegal = act.status === PUBLISH_APPROVAL_STATUS.LEGAL_REVIEWING;
  const atRo = act.status === PUBLISH_APPROVAL_STATUS.RO_REVIEWING;
  if (!atLegal && !atRo) return { ok: false, error: '该审批单已终态，不可再审批' };
  const role = roleOfUsername(username);
  if (atLegal && role !== 'legal') return { ok: false, error: '当前为法务审阅节点，仅法务角色账号可审' };
  if (atRo && role !== 'ro') return { ok: false, error: '当前为 RO 签发节点，仅 RO 角色账号可操作' };
  if (act.submittedBy && act.submittedBy === username) return { ok: false, error: 'Maker-Checker：提交人不可审批自己的单' };
  return { ok: true };
}
// RO 节点附加校验：法务节点账号 ≠ RO 节点账号（同单两节点必须不同人）
function assertDistinctAccounts(act, username) {
  const legalEntry = act.timeline.find(t => t.action === PUBLISH_TIMELINE_ACTION.LEGAL_APPROVE);
  if (legalEntry && legalEntry.account && legalEntry.account === username) {
    return { ok: false, error: 'Maker-Checker：同一审批单两节点须为不同账号' };
  }
  return { ok: true };
}

// 法务通过（legal_reviewing → ro_reviewing；先审者意见后审者天然可见 = timeline 顺序）
export function approveLegalNode(no, { operator = '', operatorUsername = '', comment = '' } = {}) {
  const act = getApprovalByNo(no);
  const guard = assertApprovalAction(act, operatorUsername);
  if (!guard.ok) return guard;
  act.status = PUBLISH_APPROVAL_STATUS.RO_REVIEWING;
  act.timeline.push(makeTimelineEntry(operatorUsername, 'legal', PUBLISH_TIMELINE_ACTION.LEGAL_APPROVE, comment || '同意', act.contentFingerprint));
  logAudit({ operator: operator || operatorUsername, category: 'publish', action: 'legalApprove', target: act.targetTitle, targetId: act.targetId, note: `法务通过，转 RO 签发（${act.no}）` });
  Storage.save();
  return { ok: true };
}

// 法务驳回（→ rejected 终态；一驳即驳，意见为退回修改依据）
export function rejectLegalNode(no, { operator = '', operatorUsername = '', comment = '' } = {}) {
  const act = getApprovalByNo(no);
  const guard = assertApprovalAction(act, operatorUsername);
  if (!guard.ok) return guard;
  if (!comment || !String(comment).trim()) return { ok: false, error: '驳回必须附意见（作为退回修改依据）' };
  act.status = PUBLISH_APPROVAL_STATUS.REJECTED;
  act.timeline.push(makeTimelineEntry(operatorUsername, 'legal', PUBLISH_TIMELINE_ACTION.LEGAL_REJECT, comment, act.contentFingerprint));
  logAudit({ operator: operator || operatorUsername, category: 'publish', action: 'legalReject', target: act.targetTitle, targetId: act.targetId, note: `法务驳回（${act.no}）` });
  Storage.save();
  return { ok: true };
}

// RO 签发 = 发布动作（07 §3.13.2 ③：发布门前移至签发，指纹复验不过即拦截退回）
export function signOffRo(no, { operator = '', operatorUsername = '', comment = '' } = {}) {
  const act = getApprovalByNo(no);
  const guard = assertApprovalAction(act, operatorUsername);
  if (!guard.ok) return guard;
  const distinct = assertDistinctAccounts(act, operatorUsername);
  if (!distinct.ok) return distinct;
  const rec = getPublishRecord(act.targetType, act.targetId);
  if (!rec) return { ok: false, error: '发布档案缺失' };
  // 发布门：指纹(工作副本) === contentFingerprint；不一致 = 内容在审期间被改（多 tab 滞后是真实触发源）
  const liveObj = findLiveSourceObj(act.targetType, act.targetId);
  const fpNow = liveObj ? fingerprintContent(pickContentFields(act.targetType, liveObj)) : null;
  if (!liveObj || fpNow !== act.contentFingerprint) {
    act.status = PUBLISH_APPROVAL_STATUS.REJECTED;
    act.timeline.push(makeTimelineEntry(operatorUsername, 'ro', PUBLISH_TIMELINE_ACTION.RO_REJECT,
      '签发拦截：内容与审批版本指纹不一致（审批期间内容已被修改），审批失效退回', act.contentFingerprint));
    logAudit({ operator: operator || operatorUsername, category: 'publish', action: 'roReject', target: act.targetTitle, targetId: act.targetId, note: `签发拦截：指纹不一致（${act.no}）` });
    Storage.save();
    return { ok: false, error: '发布门拦截：内容与审批版本指纹不一致（审批期间内容已被修改），本单已退回' };
  }
  // 签发即发布：新版本上线，旧 live 留 prevLive 可回滚（prevLive 留档保证回滚不静默失效）
  if (rec.live) rec.prevLive = { ...rec.live };
  rec.live = {
    versionId: versionIdOf(act.targetType, act.targetId, act.submissionSeq),
    fingerprint: act.contentFingerprint,
    payloadSnapshot: act.payloadSnapshot,
    publishedAt: formatNow(),
    publishedBy: operator || operatorUsername,
    approvalNo: act.no,
  };
  rec.pendingChanges = false;
  act.status = PUBLISH_APPROVAL_STATUS.PUBLISHED;
  act.publishedAt = rec.live.publishedAt;
  act.timeline.push(makeTimelineEntry(operatorUsername, 'ro', PUBLISH_TIMELINE_ACTION.RO_SIGN, comment || '签发上线', act.contentFingerprint));
  logAudit({ operator: operator || operatorUsername, category: act.targetType, action: 'publish', target: act.targetTitle, targetId: act.targetId, note: `RO 签发上线（${act.no} · ${rec.live.versionId}）` });
  Storage.save();
  return { ok: true };
}

// RO 驳回（→ rejected 终态；含签发拦截外的主动驳回，意见为退回修改依据）
export function rejectRoNode(no, { operator = '', operatorUsername = '', comment = '' } = {}) {
  const act = getApprovalByNo(no);
  const guard = assertApprovalAction(act, operatorUsername);
  if (!guard.ok) return guard;
  const distinct = assertDistinctAccounts(act, operatorUsername);
  if (!distinct.ok) return distinct;
  if (!comment || !String(comment).trim()) return { ok: false, error: '驳回必须附意见（作为退回修改依据）' };
  act.status = PUBLISH_APPROVAL_STATUS.REJECTED;
  act.timeline.push(makeTimelineEntry(operatorUsername, 'ro', PUBLISH_TIMELINE_ACTION.RO_REJECT, comment, act.contentFingerprint));
  logAudit({ operator: operator || operatorUsername, category: 'publish', action: 'roReject', target: act.targetTitle, targetId: act.targetId, note: `RO 驳回（${act.no}）` });
  Storage.save();
  return { ok: true };
}

// ---- 前台 live 读取（getLive*：只返回已发布版本；status 免审实时 = 合并时取活数组）----
function mergeLiveRecord(rec) {
  const liveObj = findLiveSourceObj(rec.contentType, rec.contentId);
  const merged = { ...rec.live.payloadSnapshot };
  if (rec.contentType === 'project' && !SECTOR_NAMES.includes(merged.sector)) {
    // 项目主数据赛道是封闭枚举：历史发布快照里的自由文本在读取时归「其他」。
    merged.sector = '其他';
  }
  if (liveObj) {
    // 项目已无 status/名额等交易态字段（2026-12-01 模型重建），只有路演的报名人数属于
    //「运行时数据、不进指纹」，仍然免审实时生效。
    if (rec.contentType === 'event') {
      merged.status = liveObj.status; // 纯状态变更免审实时生效
      merged.registered = liveObj.registered;
    }
  }
  return merged;
}

// ---- 预览注入（#publish-preview 会话专用）：审批页用快照 payload + 固定 viewer 渲染前台组件 ----
// 生命周期：预览页 mount 时 beginPublishPreview，unmount 时 clearPublishPreview；仅内存，不持久化。
const previewOverrideById = {}; // 内容 id → 审批版本 payload 快照（getLive*ById 优先命中）
let previewViewer = null;       // 标准专业投资人画像（预览期替代 currentUser 参与门控判定）
// 标准专业投资人画像（预览期固定 viewer：KYC 已过 + PI 已认证未过期）。
// 维护人自查预览（2026-12-14）与审批预览共用——两种预览都代表「标准合格投资人实见效果」。
export const PREVIEW_VIEWER = {
  id: 'preview-viewer',
  name: '预览 · 专业投资人',
  kyc_status: KYC_STATUS.APPROVED,
  pi: { status: 'verified', expiresAt: '2027-12-31 23:59:59' },
};
export function beginPublishPreview(payload, viewer) {
  clearPublishPreview();
  if (payload && payload.id) previewOverrideById[payload.id] = payload;
  previewViewer = viewer || null;
}
export function clearPublishPreview() {
  Object.keys(previewOverrideById).forEach(k => delete previewOverrideById[k]);
  previewViewer = null;
}

export function getLiveProjects() {
  // 前台可见性 = live 存在（v2 在审/被驳不影响 v1 在线；下架后 live=null 即隐藏）
  return publishRecords
    .filter(r => r.contentType === 'project' && r.live)
    .map(mergeLiveRecord);
}
export function getLiveProjectById(id) {
  if (previewOverrideById[id]) return previewOverrideById[id]; // 预览会话：命中审批快照
  const rec = getPublishRecord('project', id);
  return rec && rec.live ? mergeLiveRecord(rec) : undefined;
}
// 活动分级（2026-12-06）：围绕具体项目的路演/参观日属于 PI 层；
// 平台自办的市场展望（projectName = HighBlock）属于公开市场活动。
// 不改 events 字段：derived rule 避免发布指纹与 STATE_VERSION 迁移。
export function isPiEvent(event) {
  return Boolean(event && event.projectName) && event.projectName !== 'HighBlock';
}

export function getLiveEvents() {
  return publishRecords
    .filter(r => r.contentType === 'event' && r.live)
    .map(mergeLiveRecord);
}
export function getLiveEventById(id) {
  if (previewOverrideById[id]) return previewOverrideById[id]; // 预览会话：命中审批快照
  const rec = getPublishRecord('event', id);
  return rec && rec.live ? mergeLiveRecord(rec) : undefined;
}
export function getLiveEventsByProject(projectId) {
  return getLiveEvents().filter(e => e.projectId === projectId);
}

// ========== 项目行业分类（2026-08-07 从 Search.jsx 迁入；2026-12-15 收敛为封闭枚举） ==========
// 项目主数据契约：sector 必须是这 12 类之一（与 src/lib/sectors.js 同源）。
// 赛道驱动筛选、赛道图与 slug；新增赛道须同时补 slug / 图片 / 词条，后台不再自由增删。
export const sectors = [...SECTOR_NAMES];


// ========== 后台管理系统（2026-08-12 · P0 核心闭环） ==========

// 后台登录账号与角色（简版；页面/菜单命名"后台账号"——本集合含全部角色，非仅"管理员"super）
// role: super 超级管理员 / ops 运营 / compliance 合规 / service 客服 / finance 财务 / advisor 专属客户经理
export let adminUsers = [
  { id: 'ad1', username: 'admin', password: 'admin123', name: '系统管理员', role: 'super', roleLabel: '超级管理员', email: 'admin@highblockhk.com' },
  { id: 'ad2', username: 'ops', password: 'ops123', name: '王运营', role: 'ops', roleLabel: '运营专员', email: 'ops@highblockhk.com' },
  { id: 'ad3', username: 'compliance', password: 'compliance123', name: '李合规', role: 'compliance', roleLabel: '合规专员', email: 'compliance@highblockhk.com' },
  { id: 'ad4', username: 'service', password: 'service123', name: '张客服', role: 'service', roleLabel: '客服专员', email: 'service@highblockhk.com' },
  // 财务专员（2026-08-24 上线沟通简报待拍板项落地·方案 A）：只关注资金进出（充值/提现/换汇审核 + 流水对账）
  { id: 'ad8', username: 'fin1', password: 'fin123456', name: '王财务', role: 'finance', roleLabel: '财务专员', email: 'finance@highblockhk.com' },
  // 专属客户经理账号（线索池核心使用者：客户分散给各顾问跟进，各自只看自己的客户；managerId 关联 accountManagers）
  { id: 'ad5', username: 'advisor1', password: 'advisor123', name: '王慧敏', role: 'advisor', roleLabel: '专属客户经理', managerId: 'am1', email: 'wanghuimin@highblockhk.com' },
  { id: 'ad6', username: 'advisor2', password: 'advisor123', name: '陈志豪', role: 'advisor', roleLabel: '专属客户经理', managerId: 'am2', email: 'chenzhihao@highblockhk.com' },
  { id: 'ad7', username: 'advisor3', password: 'advisor123', name: '李雅婷', role: 'advisor', roleLabel: '专属客户经理', managerId: 'am3', email: 'liyating@highblockhk.com' },
  // 法务 / RO（2026-11-27 本地审批两节点）：legal=节点1 法务审阅、ro=节点2 RO 签发（签发即发布）；
  // 各预留第二账号（legal2/ro2）演示「角色制可绑多账号、单点休假不阻塞」+ Maker-Checker 换人审
  { id: 'ad9', username: 'legal', password: 'legal123', name: '李法务', role: 'legal', roleLabel: '法务专员', email: 'legal@highblockhk.com' },
  { id: 'ad11', username: 'legal2', password: 'legal123', name: '周法务', role: 'legal', roleLabel: '法务专员', email: 'zhoulegal@highblockhk.com' },
  { id: 'ad10', username: 'ro', password: 'ro123456', name: '陈主任', role: 'ro', roleLabel: 'RO 代表', email: 'ro@highblockhk.com' },
  { id: 'ad12', username: 'ro2', password: 'ro123456', name: '吴代表', role: 'ro', roleLabel: 'RO 代表', email: 'wuro@highblockhk.com' },
];

// ===== 角色权限管理（2026-08-24 · 预置角色可配置）=====
// 角色集合固定 6 个预置岗位（不开放自定义角色）：行内逻辑绑定具体角色（advisor 需 managerId、
// compliance 有 PI 到期预警等），自定义角色会产出"能配置但配不出正确行为"的假功能。
// 可配置的是"角色→菜单"映射：代码默认值（roleMenuKeys）+ localStorage 覆盖层，
// 与密码 override 同构模式；读取一律走 getRoleMenuKeys()，勿直连 roleMenuKeys。

// 角色单一真源（AdminAdmins 表单下拉/筛选、AdminRoles 角色列表共用；roleLabel 快照由此派生）
export const ADMIN_ROLES = [
  { key: 'super', label: '超级管理员' },
  { key: 'ops', label: '运营专员' },
  { key: 'legal', label: '法务专员' },
  { key: 'ro', label: 'RO 代表' },
  { key: 'compliance', label: '合规专员' },
  { key: 'service', label: '客服专员' },
  { key: 'finance', label: '财务专员' },
  { key: 'advisor', label: '专属客户经理' },
];

// 功能开关覆盖层（2026-12-10）：默认值仍在 mock/features.js，后台只写「上线 / 即将开放 / 隐藏」。
// 2026-12-16：覆盖对象与上架兜底开关移到 featureStore.js（data / features 共用，避免循环 import）。
export { featureOverrides, featureStoreConfig };
export function setFeatureFlag(key, state, operator = '系统管理员') {
  if (!key || !['live', 'locked', 'hidden'].includes(state)) {
    return { ok: false, error: '功能状态不合法' };
  }
  const meta = FEATURES[key];
  if (!meta) return { ok: false, error: '功能不存在' };
  // 依赖校验（2026-12-16）：牌照类能力依赖的基础能力未上线时，不允许把依赖项设为上线。
  // 反向操作（把基础能力降级）允许——依赖项的有效状态由 features.js 自动降到同档或更低。
  if (state === FEATURE_STATE.LIVE && Array.isArray(meta.requires)) {
    const blocked = meta.requires.find((dep) => featureState(dep) !== FEATURE_STATE.LIVE);
    if (blocked) {
      const depTitle = FEATURES[blocked]?.title || blocked;
      return { ok: false, error: `依赖「${depTitle}」未上线，无法设为上线` };
    }
  }
  featureOverrides[key] = state;
  logAudit({
    operator,
    category: 'config',
    action: 'update',
    target: '功能开关',
    targetId: key,
    note: `状态改为 ${state}`,
  });
  Storage.save();
  return { ok: true, state };
}
// 上架合规兜底（2026-12-16）：一键隐藏全部牌照类能力（覆盖单功能设置，关闭后恢复原设置）。
export function setStoreSafeAllHidden(enabled, operator = '系统管理员') {
  featureStoreConfig.storeSafeAllHidden = !!enabled;
  logAudit({
    operator,
    category: 'config',
    action: 'update',
    target: '功能开关',
    targetId: 'store-safe-all-hidden',
    note: enabled ? '开启上架兜底：一键隐藏全部牌照类功能' : '关闭上架兜底：恢复各功能设置',
  });
  Storage.save();
  return { ok: true, storeSafeAllHidden: !!enabled };
}
// 后台菜单清单（key/label/hash/group 数据真源；icon 属 UI 层由 AdminSidebar 映射，AdminRoles 分组勾选共用）
// 排序 = 业务联动性配对 + 生命周期（详见 AdminSidebar 头注）
// 2026-11-24 菜单分组重构（用户拍板）：路演/项目/内容三组合并为「资讯业务」——三者同属资讯·咨询
// 业务域：发布审批本就是项目+路演共用审批域；报名/问卷分别是路演/项目的用户参与与意向记录，
// 同类工作不拆两组。只改 group 值，key 集合不变，不升 ROLE_MENUS_KEY。
export const ADMIN_MENUS = [
  { key: 'kyc', label: 'KYC 审核', hash: '#admin/kyc', group: '用户' },
  { key: 'pi', label: 'PI 认证', hash: '#admin/pi', group: '用户' },
  { key: 'users', label: '用户管理', hash: '#admin/users', group: '用户' },
  { key: 'my-clients', label: '我的客户', hash: '#admin/my-clients', group: '用户' },
  // 咨询线索（2026-12-06）：立即咨询/项目咨询的留资队列。此前只写不读，提交即黑洞；
  // 线索不是客户账户，不并入用户管理（后者是 KYC/账户视图）。
  { key: 'leads', label: '咨询线索', hash: '#admin/leads', group: '用户' },
  // 投资移民配套（2026-12-10 立；2026-12-15 收敛）：只出本平台资产与交易的证明文件。
  // 不是案件工作台——入境申请与净资产审查都不在平台内发生。
  { key: 'cies', label: '投资移民', hash: '#admin/cies', group: '用户' },
  { key: 'events', label: '路演管理', hash: '#admin/events', group: '资讯业务' },
  { key: 'registrations', label: '报名管理', hash: '#admin/registrations', group: '资讯业务' },
  { key: 'projects', label: '项目管理', hash: '#admin/projects', group: '资讯业务' },
  // 2026-12-10：问卷/意向记录下线。线上认购走「项目认购」，咨询由提问与线索承接；
  // 旧数据保留只读，不再提供工作台入口。
  // 项目认购（2026-12-05 · 项目线上认购）：问卷是意向、认购是订单，两张表两个工作面，
  // 状态与金额口径都不同（问卷没有资金，订单有在途/扣款/退款），不并入问卷记录。
  { key: 'project-orders', label: '项目认购', hash: '#admin/project-orders', group: '资讯业务' },
  // 资料申请（2026-12-06 → 2026-12-15 下线）：项目资料改为 PI 直接查看已投放的受控文件，
  // 用户端不再产生申请；菜单撤下，materialRequests 数据与旧通知保留兼容旧快照。
  // 受控文件（2026-12-15）：项目材料 / 基金文件的正文、事实表与投放位置维护；
  // 用户端 #doc 只读这里维护的文件，基金文件下拉也引用它。
  { key: 'documents', label: '受控文件', hash: '#admin/documents', group: '资讯业务' },
  // 发布审批（2026-11-27 本地闭环）：外发内容审批单流水（项目+路演共用一个审批域）。
  // 提交/撤销在 projects/events 页；审批动作（法务/RO）与发布/回滚在本页抽屉。
  // 2026-11-24 并入「资讯业务」组：审批对象本就是本组的路演与项目，不再独立成组。
  // 研报管理（2026-12-14）：研报内容由投研部门提供，后台只做 PDF 上传/替换，
  // 用户侧「发送到邮箱」读取这里的文件，以附件形式投递。
  { key: 'insights', label: '研报管理', hash: '#admin/insights', group: '资讯业务' },
  { key: 'publish', label: '发布审批', hash: '#admin/publish', group: '资讯业务' },
  // 2026-10-28 基金一期闭环：基金交易（申购/赎回人工确认）+ 资金审核（充值/提现/换汇核销）恢复。
  // 前者是交易域（钱换份额），后者是资金域（银行 ↔ 平台），两者不合并。
  // 基金产品（2026-10-28）：条款/文件/净值的填写入口。与 fund-trades（成交确认）分属不同动作，
  // 也不并入 funds（资金审核）——三者常被混为「基金后台」，实际是三件事。
  // 2026-10-29 独立「基金」组：基金与项目数据零耦合（funds 无 projectId），组名须与组内容一致；
  // 项目模块未来若下线，删「项目」组即可，基金不受牵连。
  { key: 'fund-products', label: '基金产品', hash: '#admin/fund-products', group: '基金' },
  { key: 'fund-trades', label: '基金交易', hash: '#admin/fund-trades', group: '基金' },
  { key: 'convert', label: '数法转换', hash: '#admin/convert', group: '基金' },
  // 特殊申购（2026-11-13 会议 §3）：前端不放开降档，例外只在这里留痕并代下单。
  // 2026-11-17 IA 收敛（方案 A）：异常通道与常规交易同域，降级为基金交易第 3 个页签
  //（#admin/fund-trades/special），不再占一级菜单。
  // 2026-11-13 RO 补充会议：委托账户（B 号）独立成组——它是 9 号牌下的全权委托业务，
  // 与基金（C 号）和资金审核（A 号）分属三本账，组不与基金/资金合并。
  // 2026-11-17 IA 收敛（方案 A）：组内 4 菜单收成一页多签（#admin/mandate/{accounts|trades|reports}），
  // 协议台账并入账户签（协议是开户流程第一步，不是独立管理域）——按运营任务切，不按数据表切。
  { key: 'mandate', label: '委托业务', hash: '#admin/mandate', group: '委托' },
  // 2026-11-20 IA 二次拆分：日结/月报是周期性文档（一个按天批量作业、一个按月末出具），
  // 与协议/账户/交易/估值的日常台账不是同一类工作面，拆成独立菜单；委托业务只留四签。
  { key: 'mandate-daily', label: '委托日结', hash: '#admin/mandate-daily', group: '委托' },
  { key: 'mandate-monthly', label: '委托月报', hash: '#admin/mandate-monthly', group: '委托' },
  // 2026-11-25：日结改为回算视图后，月结成为全用户唯一的冻结凭证；出具是财务作业，不放委托组
  { key: 'statement-issue', label: '结单出具', hash: '#admin/statement-issue', group: '资金' },
  { key: 'funds', label: '资金审核', hash: '#admin/funds', group: '资金' },
  // 数字资产（2026-12-06 · crypto 开闸）：提现审批 / 地址白名单 / 异常充值三条任务队列。
  // 托管账户的钱不能没有运营面——否则提现单永远挂在待审批。
  { key: 'crypto', label: '数字资产', hash: '#admin/crypto', group: '资金' },
  { key: 'broadcast', label: '通知触达', hash: '#admin/broadcast', group: '运营' },
  { key: 'messages', label: '客户消息', hash: '#admin/messages', group: '运营' }, // 客服工作台（2026-08-24）：响应式 1v1 咨询，与广播（主动触达）相邻成对；service+super
  { key: 'audit', label: '审计日志', hash: '#admin/audit', group: '系统' },
  { key: 'roles', label: '角色权限', hash: '#admin/roles', group: '系统' }, // 仅 super 可见可配（见 DEFAULT_ROLE_MENUS.super 锁定）
  { key: 'admins', label: '后台账号', hash: '#admin/admins', group: '系统' },
  // 功能开关（2026-12-10）：上线 / 即将开放 / 隐藏三态，后台可配；入口、路由、后台菜单统一读。
  { key: 'features', label: '功能开关', hash: '#admin/features', group: '系统' },
  { key: 'config', label: '系统配置', hash: '#admin/config', group: '系统' },
];

// 角色 → 可见后台菜单 key 默认值（AdminSidebar/AdminRoles 经 getRoleMenuKeys 读，App.jsx 路由守卫同源）
// users：账户视图（所有人靠这份数据工作——运营管账户、合规看认证、客服看客户）
// audit：审计日志（合规审计角色；super 系统负责）
export const roleMenuKeys = {
  // 超级管理员 = 最高权限：全部菜单（2026-08-15 用户确认"所有页面所有功能都有"——my-clients 原 advisor 专属，补上）；锁定不可编辑
  // 2026-10-16 口径修订：问卷记录恢复（意向收集链），其余资金/交易/投后 10 key 保持摘除
  // 2026-11-17 IA 收敛：mandate-* 四 key + special-subs → mandate / fund-trades
  super: ['kyc', 'pi', 'users', 'my-clients', 'leads', 'cies', 'projects', 'events', 'registrations', 'publish', 'insights', 'documents', 'fund-products', 'fund-trades', 'convert', 'mandate', 'mandate-daily', 'mandate-monthly', 'statement-issue', 'funds', 'crypto', 'broadcast', 'messages', 'audit', 'roles', 'admins', 'features', 'config', 'project-orders'],
  ops: ['projects', 'events', 'registrations', 'publish', 'insights', 'documents', 'fund-products', 'fund-trades', 'convert', 'mandate', 'mandate-daily', 'mandate-monthly', 'statement-issue', 'funds', 'broadcast', 'users', 'leads', 'cies', 'features', 'config', 'project-orders'],
  // 法务 / RO（2026-11-27 本地闭环）：各限审本节点（legal=节点1 审阅、ro=节点2 签发即发布），
  // 审批动作在发布审批页抽屉；提交/撤销/编辑仍归 ops/super
  legal: ['publish'],
  ro: ['publish'],
  // 合规角色：KYC审核 + PI认证 + 用户管理 + 问卷记录 + 审计日志（交易监控类 7 key 随资金流下线摘除）
  // 2026-11-13：委托协议归合规（协议档案由合规登记、super 复核）+ 委托账户授权复核（Maker-Checker 的 Checker）
  // 2026-11-17：委托域收成一页（mandate），协议台账在账户签内，合规仍管登记与授权复核
  compliance: ['kyc', 'pi', 'users', 'mandate', 'audit', 'project-orders', 'crypto', 'cies'],
  // 客服：看问卷 + 客户账户 + 通知触达（主动）+ 客户消息（响应式 1v1 咨询，2026-08-24）；不跟进线索（线索是顾问的职责）
  service: ['users', 'broadcast', 'messages'],
  // 财务专员：资金核销（充值到账/提现打款/换汇确认）+ 基金交易确认（2026-10-28 一期闭环恢复）
  // 2026-11-13：委托交易与估值、日结单与月报归财务（估值留痕 + 费用扣减 + 每日快照）→ 2026-11-17 收进 mandate 一页
  finance: ['funds', 'fund-trades', 'convert', 'mandate', 'mandate-daily', 'mandate-monthly', 'statement-issue', 'crypto'],
  // 专属客户经理：「我的客户」单一工作视图（2026-08-15 方案 A——顾问工作单元 = 客户而非模块，
  // 名下客户列表 + 跨模块任务聚合 + 客户详情；替代报名管理，线索跟进并入我的客户「跟进」）
  advisor: ['my-clients', 'leads'],
};

// 权限覆盖持久化（localStorage 快照优先于默认值；"恢复默认"按钮清覆盖逃生——防代码更新默认值被旧快照屏蔽）
// 2026-10-28：key 升 v3。v2 快照缺少新增的 fund-products（getRoleMenuKeys 只做 VALID 过滤、不补默认值），
// 沿用会让新菜单在存过角色配置的浏览器里整片消失——与 v1→v2 同源事故，新菜单必须升版。
// 2026-11-13：key 升 v6（新增 mandate-* 四菜单 + special-subs）。
// 2026-11-17：key 升 v7（IA 收敛：mandate-* 四 key + special-subs 合并为 mandate/fund-trades——
// 旧覆盖表只含旧 key，VALID 过滤后 mandate 消失，与 v3/v6 同源，升 key 让覆盖失效回默认值）。
// 2026-11-20：key 升 v8（日结/月报拆独立菜单 mandate-daily / mandate-monthly，同源原因）。
// 2026-11-25：key 升 v9（新增 statement-issue，同源原因）。
// 2026-11-20：key 升 v9（发布审批 publish 菜单 + legal/ro 新角色默认表，同源原因）。
// 2026-12-06：key 升 v11（新增咨询线索 leads / 数字资产 crypto / 资料申请 material-requests，同源原因）。
// 与 v1→v2、v2→v3、v3→v4 同源：getRoleMenuKeys 只做 VALID 过滤、不补默认值，
// 老浏览器里存过的覆盖表不含新 key，不升版新菜单会整片消失。
const ROLE_MENUS_KEY = 'zhifu-admin-role-menus-v14'; // v14：新增受控文件 documents（2026-12-15）；v13 为研报管理 insights
// 2026-12-10：key 升 v12（新增投资移民 cies，同源原因：旧覆盖表没有该 key，不升版新菜单整片消失）。
// 2026-12-14：key 升 v13（新增研报管理 insights，同源原因）。
function getRoleMenuOverrides() {
  try {
    const raw = localStorage.getItem(ROLE_MENUS_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    return saved && typeof saved === 'object' ? saved : {};
  } catch (e) { return {}; }
}

// 读角色生效菜单（唯一入口；未知角色 fallback super 全量——沿用原 roleMenuKeys[role] || super 语义）
// 2026-10-16：返回前过滤 VALID_MENU_KEYS——localStorage 旧快照可能存有已下线模块的 key
//（首期裁剪前勾选过），不过滤会让 App.jsx 路由守卫放行死路由
export function getRoleMenuKeys(role) {
  const overrides = getRoleMenuOverrides();
  return (overrides[role] || roleMenuKeys[role] || roleMenuKeys.super).filter(k => VALID_MENU_KEYS.has(k));
}

const VALID_MENU_KEYS = new Set(ADMIN_MENUS.map(m => m.key));

// 保存角色菜单配置（保护规则防自锁：super 锁定 / 至少 1 菜单 / advisor 的 my-clients 不可取消）
// 全量校验后才写入——不做部分保存（半生效状态比拒绝更难排查）
export function updateRoleMenus(role, keys, operator = '') {
  if (role === 'super') return { ok: false, error: '超级管理员为最高权限，不可修改' };
  const roleDef = ADMIN_ROLES.find(r => r.key === role);
  if (!roleDef) return { ok: false, error: '角色不存在' };
  const unique = [...new Set(Array.isArray(keys) ? keys : [])];
  if (!unique.length) return { ok: false, error: '至少保留一个可见菜单' };
  if (unique.some(k => !VALID_MENU_KEYS.has(k))) return { ok: false, error: '包含未知的菜单项' };
  if (role === 'advisor' && !unique.includes('my-clients')) return { ok: false, error: '「我的客户」是专属客户经理唯一工作页，不可取消' };
  try {
    const map = getRoleMenuOverrides();
    map[role] = unique;
    localStorage.setItem(ROLE_MENUS_KEY, JSON.stringify(map));
  } catch (e) { return { ok: false, error: '保存失败（存储不可用）' }; }
  logAudit({ operator, category: 'admin', action: 'update', target: roleDef.label, targetId: `role:${role}`, note: `调整「${roleDef.label}」角色权限（${unique.length} 个菜单）` });
  return { ok: true };
}

// 恢复角色默认权限（清该角色 localStorage 覆盖，逃生舱）
export function resetRoleMenus(role, operator = '') {
  if (role === 'super') return { ok: false, error: '超级管理员为最高权限，无自定义配置可恢复' };
  const roleDef = ADMIN_ROLES.find(r => r.key === role);
  if (!roleDef) return { ok: false, error: '角色不存在' };
  try {
    const map = getRoleMenuOverrides();
    if (!map[role]) return { ok: false, error: '该角色为默认配置，无需恢复' };
    delete map[role];
    localStorage.setItem(ROLE_MENUS_KEY, JSON.stringify(map));
  } catch (e) { return { ok: false, error: '操作失败（存储不可用）' }; }
  logAudit({ operator, category: 'admin', action: 'update', target: roleDef.label, targetId: `role:${role}`, note: `恢复「${roleDef.label}」角色为默认权限` });
  return { ok: true };
}

// 角色是否有自定义覆盖（AdminRoles 标记"已自定义"徽标）
export function hasRoleMenuOverride(role) {
  return !!getRoleMenuOverrides()[role];
}

// ========== 在线客服会话（2026-08-24 · 双端最小闭环：APP #support ↔ 后台「客户消息」）==========
// 两级服务模型：智能助手秒答常见问题（status:'bot' 自助层，后台不可见）→「转人工」进客服工作台
// （status:'open'）→ 客服关闭（'closed'）。后台只承接转过人工的会话，避免自助闲聊噪音。
// badge 口径 = "球在客服这边"：open 且最后一条消息来自投资人（客服回复即消角标，追问再亮起）。
// 接后端：supportTickets 由服务端会话表替换，通道可换第三方 SDK，工作台/台账零返工。
export let supportTickets = [
  {
    id: 'st1',
    userId: 'u1', name: '张三',
    status: 'open',            // 已转人工，待客服回复（badge 演示 + 双端回复闭环）
    staffName: null,
    createdAt: '2026-08-24 09:41:00',
    updatedAt: '2026-08-24 09:43:26',
    messages: [
      // 2026-12-01：bot 自助层已于 11-30 下线，种子里的 bot 消息一并移除——
      // 对客界面出现「我是平台智能助手…轉人工」与当前产品自相矛盾。
      { from: 'user', text: '想了解下一期項目研究什麼時候發布？需要提前準備什麼材料？', time: '09:41' },
      { from: 'user', text: '另外想確認一下路演的報名方式。', time: '09:43' },
    ],
  },
  {
    id: 'st2',
    userId: 'u16', name: '黄俊杰',
    status: 'closed',
    staffName: '张客服',
    createdAt: '2026-08-22 14:02:11',
    updatedAt: '2026-08-22 14:20:47',
    messages: [
      { from: 'user', text: '問卷提交後，我的資料誰會跟進？', time: '14:02' },
      { from: 'staff', text: '您好，問卷提交後由您的專屬客戶經理接手跟進，會盡快與您聯繫確認進一步需求。如有疑問歡迎隨時聯繫。', time: '14:18' },
      { from: 'user', text: '明白了，謝謝！', time: '14:20' },
    ],
  },
];

const nowHM = () => new Date().toTimeString().slice(0, 5);
const nowFull = () => formatNow();

// 当前用户的客服会话（活跃优先取最近一条非 closed；无则 null 由调用方按需创建）
export function getSupportTicketsForUser(userId) {
  return supportTickets.filter(t => t.userId === userId);
}
export function getLatestUserTicket(userId) {
  const list = getSupportTicketsForUser(userId);
  return list.length ? list[list.length - 1] : null;
}

// 后台工作台全量视图：直达人工后新会话即 open；bot 态仅存于旧快照历史数据（不进队列，兼容保留过滤）
export function getStaffTickets() {
  return supportTickets.filter(t => t.status !== 'bot');
}
function persistTickets() {
  Storage.save();
}
// 投资人发消息（APP #support）：无会话则自动创建并直接进入人工队列（2026-11-30 测试裁决「去掉机器人自动回复」：
// 用户进入后直接留言，不再有 bot 自助层）；返回目标会话
export function sendUserMessage(userId, userName, text) {
  let ticket = getLatestUserTicket(userId);
  if (!ticket || ticket.status === 'closed') {
    ticket = {
      id: `st${Date.now()}`,
      userId,
      name: userName, // 与种子数据字段一致（后台列表渲染 t.name）
      status: 'open',
      staffName: null,
      createdAt: nowFull(),
      updatedAt: nowFull(),
      messages: [{ from: 'staff', text: '您好，请描述您的问题，客服将尽快回复。', time: nowHM() }],
    };
    supportTickets.push(ticket);
  }
  ticket.messages.push({ from: 'user', text, time: nowHM() });
  ticket.updatedAt = nowFull();
  persistTickets();
  return ticket;
}
// 待回复判定（单一真源：getMenuBadges 角标与后台工作台标签共用）
// 口径：open 且"球在客服这边"——最后一条来自投资人，或客服从未回复（忽略历史 bot 消息，旧快照兼容）
export function isTicketPendingReply(t) {
  if (t.status !== 'open') return false;
  const humanMsgs = t.messages.filter(m => m.from !== 'bot');
  if (!humanMsgs.length) return true;
  return humanMsgs[humanMsgs.length - 1].from === 'user';
}
// 客服回复（后台工作台）：记录接待人；球交还投资人
export function sendStaffReply(ticketId, text, staffName = '') {
  const t = supportTickets.find(x => x.id === ticketId);
  if (!t) return { ok: false, error: '会话不存在' };
  if (t.status !== 'open') return { ok: false, error: '仅进行中的会话可回复' };
  if (!text.trim()) return { ok: false, error: '回复内容不能为空' };
  t.messages.push({ from: 'staff', text: text.trim(), time: nowHM() });
  if (!t.staffName) t.staffName = staffName;
  t.updatedAt = nowFull();
  logAudit({ operator: staffName, category: 'service', action: 'reply', target: t.name, targetId: t.id, note: `回复客户咨询：${text.trim().slice(0, 30)}${text.length > 30 ? '…' : ''}` });
  return { ok: true };
}

// 客服关闭会话（closed 只读；投资人再咨询将开新会话）
export function closeSupportTicket(ticketId, operator = '') {
  const t = supportTickets.find(x => x.id === ticketId);
  if (!t) return { ok: false, error: '会话不存在' };
  if (t.status !== 'open') return { ok: false, error: '仅进行中的会话可关闭' };
  t.status = 'closed';
  t.updatedAt = nowFull();
  logAudit({ operator, category: 'service', action: 'close', target: t.name, targetId: t.id, note: '关闭客服会话' });
  return { ok: true };
}

// 侧边栏菜单待办 Badge（2026-08-14：工作台移除，待办信号下沉到各菜单角标——AntD Sider Badge 惯例）
// 单一真源：与各模块页头计数同源（同 AdminDashboard 既有计算）；角色过滤由 getRoleMenuKeys 承担，本函数只算数。
// 调用时机：AdminSidebar 每次渲染时计算（路由切换/刷新/登录后更新；抽屉内操作后滞后到下次导航——mock 阶段可接受，接后端由轮询/WebSocket 承载）。
export function getMenuBadges(role, admin) {
  const now = Date.now();

  const pendingKyc = kycSubmissions.filter(k => k.status === 'PENDING_REVIEW').length;
  // 待办含 requires_evidence（2026-11-02：待补凭证同样是「球在财务侧跟进」的待办，不再只认 pending）
  const pendingDeposits = depositRequests.filter(r => r.status === 'pending' || r.status === 'requires_evidence').length;
  const pendingWithdraws = withdrawRequests.filter(r => r.status === 'pending').length;
  // dividends/exits 待办计数已删（2026-11-24）：投后域菜单 2026-10-22 随 RO 整改摘除，角标无消费方。
  // 客服待回复："球在客服这边"的会话数（isTicketPendingReply 单一真源）
  const pendingTickets = supportTickets.filter(isTicketPendingReply).length;

  // 客户线索待跟进：advisor 统计自己客户，其余角色全量
  const allLeads = getLeadClients();
  const isPendingLead = c => !['converted', 'paused'].includes(c.leadStatus || 'new');
  const leadPendingCount = role === 'advisor'
    ? allLeads.filter(c => getManagerForUser(c.userId)?.id === admin?.managerId && isPendingLead(c)).length
    : allLeads.filter(isPendingLead).length;

  // 待协调（submitted）+ 待签（allocated）
  const pendingAlloc = subscriptions.filter(s => s.status === 'submitted').length;
  const pendingSignSubs = subscriptions.filter(s => s.status === 'allocated').length;

  // PI 认证到期预警（compliance 专属，30 天内到期并入 PI badge——2026-08-14 独立审核流后归 PI 菜单）
  const piExpiresAt = currentUser?.pi?.expiresAt || null;
  const piDaysLeft = piExpiresAt ? Math.ceil((new Date(piExpiresAt).getTime() - now) / 86400000) : null;
  const piExpiring = role === 'compliance' && piDaysLeft !== null && piDaysLeft >= 0 && piDaysLeft <= 30 ? 1 : 0;

  // PI 认证待审核（独立审核队列，2026-08-14）
  const pendingPi = piSubmissions.filter(s => s.status === PI_STATUS.PENDING_REVIEW).length;

  // 咨询线索（2026-12-06）：待跟进 = new。顾问只看「未分配 + 分配给自己」的，
  // 其余角色看全量——与「我的客户」的顾问视角同构。
  const pendingLeads = consultLeads.filter(l => l.status === CONSULT_LEAD_STATUS.NEW
    && (role !== 'advisor' || !l.managerId || l.managerId === admin?.managerId)).length;

  // 数字资产待办（2026-12-06）：提现待审批/人工执行 + 地址审核 + 异常充值。
  const pendingCrypto = cryptoWithdrawals.filter(w => ['pending_approval', 'manual_pending'].includes(w.status)).length
    + cryptoAddresses.filter(a => ['reviewing', 'whitelist_pending'].includes(a.status)).length
    + cryptoDeposits.filter(d => ['unmatched', 'wrong_asset', 'under_min'].includes(d.status)).length;

  // 资料申请（2026-12-06 → 2026-12-15 下线）：菜单已撤下，不再计算待办角标。

  // 我的客户任务（advisor 专属，2026-08-15）：名下客户待办合计——顾问待办口径
  // （待跟进 + 跟进中待办；资金/退出审批属运营/合规职责，非顾问任务不计）
  const myClientsBadge = (() => {
    if (role !== 'advisor' || !admin?.managerId) return 0;
    let n = 0;
    getMyClientUserIds(admin.managerId).forEach(uid => {
      const t = getClientTasks(uid);
      n += t.pendingLead + t.pendingSign;
    });
    return n;
  })();

  return {
    kyc: pendingKyc,
    pi: pendingPi + piExpiring,
    funds: pendingDeposits + pendingWithdraws,
    // 基金交易待确认（2026-10-28）：申购/赎回单据，财务/运营的日常待办；
    // 2026-11-17 IA 收敛：特殊申购待复核并入（特殊申购降级为本页第 3 个页签）
    'fund-trades': fundOrders.filter(o => o.status === FUND_ORDER_STATUS.PENDING).length
      + specialSubscriptionApprovals.filter(r => r.status === SPECIAL_SUB_STATUS.PENDING).length,
    // 委托业务待办（2026-11-17 IA 收敛；2026-11-19 估值/费用拆签后补全口径）：
    // 账户待授权 + 提取待办 + 交易待复核 + 费用待复核 + 未估值标的。
    // 日结未生成不计入侧边栏——它是每日例行作业，不是「球停在某人手里」的异常，
    // 每天恒亮一个 N 会让 badge 失去告警含义；进「日结」签即见。
    mandate: mandateAccounts.filter(a => a.status === MANDATE_ACCOUNT_STATUS.PENDING).length
      + mandateWithdrawals.filter(w =>
        w.status === MANDATE_WITHDRAWAL_STATUS.PENDING || w.status === MANDATE_WITHDRAWAL_STATUS.IN_PROGRESS).length
      + mandateTrades.filter(t => t.status === MANDATE_TRADE_STATUS.PENDING).length
      + mandateFees.filter(f => f.status === 'pending').length
      + getMandateValuationBoard().filter(v => !v.valued).length,
    subscriptions: pendingAlloc + pendingSignSubs,
    // 发布审批待办（2026-11-23 简化）：只数审批中（双过/自动通过即自动发布，无待发布态）
    publish: publishApprovals.filter(a => a.status === 'legal_reviewing' || a.status === 'ro_reviewing').length,
    messages: pendingTickets,
    registrations: leadPendingCount,
    'my-clients': myClientsBadge,
    leads: pendingLeads,
    crypto: pendingCrypto,
    // 2026-12-15：新队列补待办角标——待确权订单/适当性复核、数法转换待复核、CIES 待签发。
    'project-orders': projectOrders.filter(o => o.status === 'pending_confirm').length
      + suitabilityReviews.filter(r => r.status === 'pending').length,
    convert: conversionOrders.filter(o => o.status === CONVERSION_STATUS.PENDING).length,
    cies: ciesDocRequests.filter(r => r.status === CIES_DOC_STATUS.PENDING).length,
    // large-tx/anomaly/str/edd 待办计数已删（2026-11-24）：合规监控菜单 2026-10-16 随资金流摘除，
    // 对应 key 不在 ADMIN_MENUS，badge 每次渲染白算（角标只按可见菜单 key 消费）。
  };
}

export function verifyAdmin(username, password) {
  const list = getAdminUsers();
  const u = list.find(a => a.username === username);
  if (!u) return null;
  if (u.disabled) return null; // 被禁用的后台账号不可登录（2026-08-13 后台账号管理）
  const effectivePwd = getAdminPwdOverride(u.username) || u.password;
  return effectivePwd === password ? { ...u } : null;
}

// 管理员密码持久化覆盖：adminUsers 为 mock 初始密码，修改后的密码存 localStorage
// （登录态 zhifu-admin-login 已持久化，密码修改若只在内存，刷新后新密码失效 = 演示闭环断裂）
const ADMIN_PWD_KEY = 'zhifu-admin-passwords';
function getAdminPwdOverride(username) {
  try {
    const raw = localStorage.getItem(ADMIN_PWD_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    return map[username] || null;
  } catch (e) { return null; }
}

// 修改管理员密码（mock：覆盖写 localStorage 持久化，刷新后新密码仍有效；接后端时改服务端）
// 返回 { ok: true } 或 { ok: false, error: '...' }
export function changeAdminPassword(username, oldPassword, newPassword) {
  const list = getAdminUsers();
  const u = list.find(a => a.username === username);
  if (!u) return { ok: false, error: '账号不存在' };
  const effectiveOld = getAdminPwdOverride(username) || u.password;
  if (effectiveOld !== oldPassword) return { ok: false, error: '原密码错误' };
  if (!newPassword || newPassword.length < 6) return { ok: false, error: '新密码至少 6 位' };
  try {
    const raw = localStorage.getItem(ADMIN_PWD_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[username] = newPassword;
    localStorage.setItem(ADMIN_PWD_KEY, JSON.stringify(map));
  } catch (e) { return { ok: false, error: '密码保存失败' }; }
  return { ok: true };
}

// ===== 管理员账号管理（2026-08-13 P1 板块 B）=====
// adminUsers 持久化：增/删/改/禁用/重置密码全量写 localStorage（zhifu-admin-users），
// 刷新后保持（接后端时改服务端，adminUsers 为 mock 初始集合）。
// 写函数一律以 getAdminUsers() 为基础（localStorage 快照优先），改后同步 adminUsers + persist。
const ADMIN_USERS_KEY = 'zhifu-admin-users';
// 角色标签快照来源 = ADMIN_ROLES 单一真源（新增角色只改 ADMIN_ROLES，addAdmin/updateAdmin 自动生效）
const ADMIN_ROLE_LABELS = Object.fromEntries(ADMIN_ROLES.map(r => [r.key, r.label]));

// 当前管理员集合：localStorage 快照（上次会话增删改）> mock 初始
// 缺省兼容：旧快照（绑定邮箱字段加入前）无 email，补空串（编辑时必填校验兜底）
// 迁移补丁（2026-08-24 复盘）：旧版快照（finance 角色加入前的增删改）不含 fin1——快照优先会导致
// 财务演示账号消失、无法登录（演示翻车）。检测缺失则补入 mock 新增账号；只补新增、不触碰其余
// 快照内容（用户自建/删除的账号不受影响；fin1 若被手动删除后刷新会复活，mock 阶段可接受）。
const MOCK_ADDED_ADMIN_IDS = ['ad8']; // 本次版本新增的 mock 初始账号 id
export function getAdminUsers() {
  try {
    const raw = localStorage.getItem(ADMIN_USERS_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved) && saved.length) {
        const list = saved.map(a => ({ email: '', ...a }));
        MOCK_ADDED_ADMIN_IDS.forEach(id => {
          const seed = adminUsers.find(a => a.id === id);
          if (seed && !list.some(a => a.id === id)) list.push({ email: '', ...seed });
        });
        return list;
      }
    }
  } catch (e) { /* 快照损坏则回退 mock 初始 */ }
  return [...adminUsers];
}

const EMAIL_RE = /^\S+@\S+\.\S+$/;

function persistAdminUsers(list) {
  adminUsers = list; // 同步模块变量（后续 changeAdminPassword / verifyAdmin 读最新集合）
  try { localStorage.setItem(ADMIN_USERS_KEY, JSON.stringify(list)); } catch (e) { /* 隐私模式等不可用则静默 */ }
}

// 新增后台账号（角色专属校验：advisor 需 managerId 关联专属客户经理）
// 绑定联系方式（2026-08-14 · 方案 A）：email 必填（找回密码/安全通知/审计唯一化主通道）
export function addAdmin({ username, password, name, role, managerId, email }, operator = '') {
  const list = getAdminUsers();
  if (!username || !name) return { ok: false, error: '请填写用户名和姓名' };
  if (list.some(a => a.username === username)) return { ok: false, error: '用户名已存在' };
  if (!password || password.length < 6) return { ok: false, error: '密码至少 6 位' };
  if (role === 'advisor' && !managerId) return { ok: false, error: '专属客户经理需指定关联客户经理' };
  if (!email || !EMAIL_RE.test(email)) return { ok: false, error: '请填写有效邮箱（找回密码/安全通知主通道）' };
  const newAdmin = { id: `ad${Date.now()}`, username, password, name, role, roleLabel: ADMIN_ROLE_LABELS[role] || role, email, ...(managerId ? { managerId } : {}) };
  list.push(newAdmin);
  persistAdminUsers(list);
  logAudit({ operator, category: 'admin', action: 'create', target: name, targetId: newAdmin.id, note: `新增后台账号 ${username}（${newAdmin.roleLabel}）` });
  return { ok: true, id: newAdmin.id };
}

export function updateAdmin(id, patch, operator = '') {
  const list = getAdminUsers();
  const idx = list.findIndex(a => a.id === id);
  if (idx < 0) return { ok: false, error: '账号不存在' };
  const cur = list[idx];
  if (patch.username && patch.username !== cur.username && list.some(a => a.username === patch.username)) return { ok: false, error: '用户名已存在' };
  if (patch.email !== undefined && !patch.email) return { ok: false, error: '请填写有效邮箱（找回密码/安全通知主通道）' };
  if (patch.email && !EMAIL_RE.test(patch.email)) return { ok: false, error: '请填写有效邮箱' };
  const next = { ...cur, ...patch };
  if (next.role) next.roleLabel = ADMIN_ROLE_LABELS[next.role] || next.role;
  if (next.role !== 'advisor') delete next.managerId;
  list[idx] = next;
  persistAdminUsers(list);
  logAudit({ operator, category: 'admin', action: 'update', target: cur.name, targetId: id, note: `更新后台账号 ${next.username}` });
  return { ok: true };
}

export function deleteAdmin(id, operator = '') {
  const list = getAdminUsers();
  const cur = list.find(a => a.id === id);
  if (!cur) return { ok: false, error: '账号不存在' };
  const activeSupers = list.filter(a => a.role === 'super' && !a.disabled);
  if (cur.role === 'super' && activeSupers.length <= 1) return { ok: false, error: '至少保留一名启用状态的超级管理员' };
  persistAdminUsers(list.filter(a => a.id !== id));
  logAudit({ operator, category: 'admin', action: 'delete', target: cur.name, targetId: id, note: `删除后台账号 ${cur.username}` });
  return { ok: true };
}

export function toggleAdminDisabled(id, operator = '') {
  const list = getAdminUsers();
  const cur = list.find(a => a.id === id);
  if (!cur) return { ok: false, error: '账号不存在' };
  if (!cur.disabled) {
    const activeSupers = list.filter(a => a.role === 'super' && !a.disabled);
    if (cur.role === 'super' && activeSupers.length <= 1) return { ok: false, error: '至少保留一名启用状态的超级管理员' };
  }
  const next = list.map(a => a.id === id ? { ...a, disabled: !a.disabled } : a);
  persistAdminUsers(next);
  const after = next.find(a => a.id === id);
  logAudit({ operator, category: 'admin', action: after.disabled ? 'disable' : 'enable', target: cur.name, targetId: id, note: `${after.disabled ? '禁用' : '启用'}后台账号 ${cur.username}` });
  return { ok: true };
}

// 重置密码：直接写 adminUsers.password + 清除该用户 localStorage 密码覆盖（新密码立即生效）
export function resetAdminPassword(id, newPassword, operator = '') {
  const list = getAdminUsers();
  const cur = list.find(a => a.id === id);
  if (!cur) return { ok: false, error: '账号不存在' };
  if (!newPassword || newPassword.length < 6) return { ok: false, error: '密码至少 6 位' };
  persistAdminUsers(list.map(a => a.id === id ? { ...a, password: newPassword } : a));
  try {
    const raw = localStorage.getItem(ADMIN_PWD_KEY);
    if (raw) {
      const map = JSON.parse(raw);
      delete map[cur.username];
      localStorage.setItem(ADMIN_PWD_KEY, JSON.stringify(map));
    }
  } catch (e) { /* 无覆盖则忽略 */ }
  logAudit({ operator, category: 'admin', action: 'reset_password', target: cur.name, targetId: id, note: `重置 ${cur.username} 密码` });
  return { ok: true };
}

// KYC 审核队列（多用户 mock，后台审核工作台用）
export const kycSubmissions = [
  {
    id: 'k1',
    userId: 'u35',
    name: '陈美琪',
    email: 'chen.meiqi@example.com',
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: '2026-08-10 10:12:33',
    rejectReason: null,
    history: [{ at: '2026-08-10 10:12:33', operator: '系统', action: 'submitted', note: '用户提交认证资料' }],
    profile: {
      fullName: '陈美琪',
      fullNameEn: 'CHAN MEI KI',
      gender: 'F',
      birthDate: '1988-03-12',
      nationality: '中国香港',
      piType: 'professional',
      piCertified: true,
      idDocType: 'HK_ID',
      idDocNumber: 'R345678(2)',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: 'images/demo-id-back.jpg',
      idDocHandheld: null,
      ekycResult: {               // eKYC 核验结果（T3 · PRD §3.10 技术证据层）
        status: 'passed',
        score: 0.91,
        vendorRef: 'EKYC202608101013002',
        livenessPass: true,
        ocrPass: true,
        verifiedAt: '2026-08-10 10:13:02',
        failReason: null,
      },
      addressProofType: 'utility',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港九龙尖沙咀弥敦道 132 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.FOREIGN,
    riskLevel: RISK_LEVEL.HIGH,
    lastRiskAssessment: '2026-08-20',
    sanctionsScreening: {
      status: 'flagged',         // 'clear' | 'flagged' | 'pending'
      screenedAt: '2026-08-20 10:00:00',
      screenedBy: '系统',
      hits: [
        { list: '某国制裁名单', matchScore: 0.92, matchType: 'name', note: '姓名高度匹配' },
        { list: 'PEP数据库', matchScore: 0.85, matchType: 'identity', note: '前政府部长关联' },
      ],
    },
  },
  {
    id: 'k2',
    userId: 'u4',
    name: '林大伟',
    email: 'lin.dawei@example.com',
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: '2026-08-11 09:45:02',
    rejectReason: null,
    history: [{ at: '2026-08-11 09:45:02', operator: '系统', action: 'submitted', note: '用户提交认证资料' }],
    profile: {
      fullName: '林大伟',
      fullNameEn: 'LAM TAI WAI',
      gender: 'M',
      birthDate: '1975-07-25',
      nationality: '中国大陆',
      piType: 'asset',
      piCertified: true,
      idDocType: 'PASSPORT',
      idDocNumber: 'E9988776',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: null,
      idDocHandheld: null,
      addressProofType: 'bank',
      addressProof: 'images/demo-address.jpg',
      addressLine: '深圳市南山区科技园路 88 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-21',
    sanctionsScreening: {
      status: 'clear',
      screenedAt: '2026-08-21 09:45:02',
      screenedBy: '系统',
      hits: [],
    },
  },
  {
    id: 'k3',
    userId: 'u5',
    name: '周芷若',
    email: 'zhou.zhiruo@example.com',
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: '2026-08-12 08:30:15',
    rejectReason: null,
    history: [{ at: '2026-08-12 08:30:15', operator: '系统', action: 'submitted', note: '用户提交认证资料' }],
    profile: {
      fullName: '周芷若',
      fullNameEn: 'CHAU CHI YEUK',
      gender: 'F',
      birthDate: '1990-11-08',
      nationality: '中国香港',
      piType: 'professional',
      piCertified: true,
      idDocType: 'HK_ID',
      idDocNumber: 'M765432(1)',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: 'images/demo-id-back.jpg',
      idDocHandheld: null,
      addressProofType: 'utility',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港湾仔告士打道 200 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-22',
    sanctionsScreening: {
      status: 'clear',
      screenedAt: '2026-08-22 08:30:15',
      screenedBy: '系统',
      hits: [],
    },
  },
  {
    id: 'k4',
    userId: 'u6',
    name: '吴世昌',
    email: 'wu.shichang@example.com',
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: '2026-08-12 14:05:41',
    rejectReason: null,
    history: [{ at: '2026-08-12 14:05:41', operator: '系统', action: 'submitted', note: '用户提交认证资料' }],
    profile: {
      fullName: '吴世昌',
      fullNameEn: 'NG SAI CHEONG',
      gender: 'M',
      birthDate: '1972-01-15',
      nationality: '中国香港',
      piType: 'professional',
      piCertified: true,
      idDocType: 'PASSPORT',
      idDocNumber: 'K5566778',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: null,
      idDocHandheld: null,
      addressProofType: 'bank',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港铜锣湾希慎道 33 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-22',
    sanctionsScreening: {
      status: 'clear',
      screenedAt: '2026-08-22 14:05:41',
      screenedBy: '系统',
      hits: [],
    },
  },
  {
    id: 'k5',
    userId: 'u7',
    name: '刘倩',
    email: 'liu.qian@example.com',
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: '2026-08-13 09:20:17',
    rejectReason: null,
    history: [{ at: '2026-08-13 09:20:17', operator: '系统', action: 'submitted', note: '用户提交认证资料' }],
    profile: {
      fullName: '刘倩',
      fullNameEn: 'LAU SIN',
      gender: 'F',
      birthDate: '1986-09-28',
      nationality: '中国香港',
      piType: 'asset',
      piCertified: true,
      idDocType: 'HK_ID',
      idDocNumber: 'R1122334(2)',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: 'images/demo-id-back.jpg',
      idDocHandheld: null,
      addressProofType: 'gov',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港荃湾大河道 88 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-23',
    sanctionsScreening: {
      status: 'clear',
      screenedAt: '2026-08-23 09:20:17',
      screenedBy: '系统',
      hits: [],
    },
  },
  {
    id: 'k6',
    userId: 'u8',
    name: '赵明轩',
    email: 'zhao.mingxuan@example.com',
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: '2026-08-13 11:45:03',
    rejectReason: null,
    history: [{ at: '2026-08-13 11:45:03', operator: '系统', action: 'submitted', note: '用户提交认证资料' }],
    profile: {
      fullName: '赵明轩',
      fullNameEn: 'CHIU MING HIN',
      gender: 'M',
      birthDate: '1991-03-02',
      nationality: '中国台湾',
      piType: 'professional',
      piCertified: true,
      idDocType: 'CMNH',
      idDocNumber: 'Q12345678',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: 'images/demo-id-back.jpg',
      idDocHandheld: null,
      addressProofType: 'utility',
      addressProof: 'images/demo-address.jpg',
      addressLine: '台北市信义区松寿路 1 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-23',
    sanctionsScreening: {
      status: 'pending',
      screenedAt: null,
      screenedBy: null,
      hits: [],
    },
  },
  {
    id: 'k7',
    userId: 'u9',
    name: '孙雅婷',
    email: 'sun.yating@example.com',
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: '2026-08-13 15:30:52',
    rejectReason: null,
    history: [{ at: '2026-08-13 15:30:52', operator: '系统', action: 'submitted', note: '用户提交认证资料' }],
    profile: {
      fullName: '孙雅婷',
      fullNameEn: 'SUEN NGA TING',
      gender: 'F',
      birthDate: '1988-12-19',
      nationality: '中国香港',
      piType: 'professional',
      piCertified: true,
      idDocType: 'HK_ID',
      idDocNumber: 'N8877665(3)',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: 'images/demo-id-back.jpg',
      idDocHandheld: null,
      addressProofType: 'bank',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港九龙观塘开源道 55 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-23',
    sanctionsScreening: {
      status: 'clear',
      screenedAt: '2026-08-23 15:30:52',
      screenedBy: '系统',
      hits: [],
    },
  },
  {
    id: 'k8',
    userId: 'u10',
    name: '郑国豪',
    email: 'zheng.guohao@example.com',
    status: KYC_STATUS.APPROVED,
    submittedAt: '2026-08-11 10:08:29',
    rejectReason: null,
    history: [
      { at: '2026-08-11 10:08:29', operator: '系统', action: 'submitted', note: '用户提交认证资料' },
      { at: '2026-08-11 16:44:10', operator: '合规专员', action: 'approved', note: '审核通过' },
    ],
    profile: {
      fullName: '郑国豪',
      fullNameEn: 'CHENG KWOK HO',
      gender: 'M',
      birthDate: '1978-06-08',
      nationality: '中国香港',
      piType: 'asset',
      piCertified: true,
      idDocType: 'HK_ID',
      idDocNumber: 'P3344556(4)',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: 'images/demo-id-back.jpg',
      idDocHandheld: null,
      addressProofType: 'utility',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港沙田银城街 100 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-11',
    sanctionsScreening: {
      status: 'clear',
      screenedAt: '2026-08-11 10:08:29',
      screenedBy: '系统',
      hits: [],
    },
  },
  {
    id: 'k9',
    userId: 'u31', // 何嘉欣独立账户（不与 subscriptions u11 陈伟强冲突，2026-08-13 用户管理聚合发现）
    name: '何嘉欣',
    email: 'ho.kayan@example.com',
    status: KYC_STATUS.REJECTED,
    submittedAt: '2026-08-10 13:22:36',
    rejectReason: '证件照片不清晰，请重新上传',
    history: [
      { at: '2026-08-10 13:22:36', operator: '系统', action: 'submitted', note: '用户提交认证资料' },
      { at: '2026-08-11 09:51:20', operator: '合规专员', action: 'rejected', note: '证件照片不清晰，请重新上传' },
    ],
    profile: {
      fullName: '何嘉欣',
      fullNameEn: 'HO KA YAN',
      gender: 'F',
      birthDate: '1994-07-30',
      nationality: '中国香港',
      piType: 'professional',
      piCertified: true,
      idDocType: 'PASSPORT',
      idDocNumber: 'L9988776',
      idDocFront: 'images/demo-id-front.jpg',
      idDocBack: null,
      idDocHandheld: null,
      addressProofType: 'utility',
      addressProof: 'images/demo-address.jpg',
      addressLine: '香港将军澳唐贤街 9 号',
    },
    // 制裁/PEP筛查字段（2026-08-26 任务5新增）
    pepStatus: PEP_STATUS.NONE,
    riskLevel: RISK_LEVEL.LOW,
    lastRiskAssessment: '2026-08-10',
    sanctionsScreening: {
      status: 'clear',
      screenedAt: '2026-08-10 13:22:36',
      screenedBy: '系统',
      hits: [],
    },
  },
];

// ========== PI 认证审核队列（2026-08-14 · 独立 PI 审核流） ==========
// 独立于 kycSubmissions：PI = 资格认证（资产证明 ≥800 万 / 持牌资质），KYC = 实名认证。
// 结构对齐 kycSubmissions（userId 关联 + history 留痕 + 通知 + 审计），后台 AdminPI 独立审核页消费。
export const piSubmissions = [
  {
    id: 'pi1',
    userId: 'u35',
    name: '陈美琪',
    email: 'chen.meiqi@example.com',
    status: PI_STATUS.PENDING_REVIEW,
    piType: 'asset',
    piProof: 'images/demo-pi-proof.jpg',
    piCertified: true,
    submittedAt: '2026-08-12 15:20:44',
    rejectReason: null,
    history: [{ at: '2026-08-12 15:20:44', operator: '系统', action: 'submitted', note: '用户提交 PI 资格声明与资产证明' }],
  },
  {
    id: 'pi2',
    userId: 'u6',
    name: '吴世昌',
    email: 'wu.shichang@example.com',
    status: PI_STATUS.PENDING_REVIEW,
    piType: 'professional',
    piProof: null,
    piCertified: true,
    submittedAt: '2026-08-13 09:10:18',
    rejectReason: null,
    history: [{ at: '2026-08-13 09:10:18', operator: '系统', action: 'submitted', note: '用户提交 PI 资格声明（持牌人士）' }],
  },
  {
    id: 'pi3',
    userId: 'u13',
    name: '郑国豪',
    email: 'cheng.kokho@example.com',
    status: PI_STATUS.APPROVED,
    piType: 'asset',
    piProof: 'images/demo-pi-proof.jpg',
    piCertified: true,
    submittedAt: '2026-08-05 10:05:00',
    rejectReason: null,
    verifiedAt: '2026-08-06 11:00:00',
    history: [
      { at: '2026-08-05 10:05:00', operator: '系统', action: 'submitted', note: '用户提交 PI 资格声明与资产证明' },
      { at: '2026-08-06 11:00:00', operator: '合规专员', action: 'approved', note: '资产证明核验通过（≥800 万港币）' },
    ],
  },
  {
    id: 'pi4',
    userId: 'u21',
    name: '赵明轩',
    email: 'zhao.mingxuan@example.com',
    status: PI_STATUS.REJECTED,
    piType: 'asset',
    piProof: 'images/demo-pi-proof.jpg',
    piCertified: true,
    submittedAt: '2026-08-08 14:30:00',
    rejectReason: '资产证明文件日期过期，请提供近 3 个月内账单',
    history: [
      { at: '2026-08-08 14:30:00', operator: '系统', action: 'submitted', note: '用户提交 PI 资格声明与资产证明' },
      { at: '2026-08-09 10:20:00', operator: '合规专员', action: 'rejected', note: '资产证明文件日期过期，请提供近 3 个月内账单' },
    ],
  },
];

// PI 认证到期派生：APPROVED 且 expiresAt 已过 → EXPIRED（激活死状态，重认证走重新提交）
export function getPiStatusForUser(userId) {
  // 预置 approved 账号（张三 u1；u3 已改为 PI 未认证体验账号走 piSubmissions 派生）直接读 testAccounts.pi（已认证，含到期派生）
  // 不再依赖 currentUser 单例——后台/跨账号查询时也能得到正确状态
  const seed = Object.values(testAccounts).find(u => u.id === userId);
  if (seed?.isPI && seed.pi?.status === 'verified') {
    const expiresAt = seed.pi.expiresAt;
    if (expiresAt && new Date(expiresAt).getTime() < Date.now()) return PI_STATUS.EXPIRED;
    return PI_STATUS.APPROVED;
  }
  const sub = piSubmissions.filter(s => s.userId === userId).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
  if (!sub) return PI_STATUS.NOT_SUBMITTED;
  return sub.status;
}

// 用户侧 KYCPI 提交 PI 申请：写入 piSubmissions（userId 关联）+ 当前用户 pi 状态 pending + 通知 + 审计
// 幂等：已有 PENDING/APPROVED 申请时不允许重复提交（REJECTED/EXPIRED 可重新提交）
export function submitPiCertification({ piType, piProof, piCertified, piLicenseNo = null, piLicenseOrg = null }, operator = '系统') {
  const existing = piSubmissions.filter(s => s.userId === currentUser.id);
  const active = existing.find(s => [PI_STATUS.PENDING_REVIEW, PI_STATUS.APPROVED].includes(s.status));
  if (active) return { ok: false, error: '已有待审核或已认证的 PI 申请' };
  const submittedAt = formatNow();
  piSubmissions.unshift({
    id: `pi${Date.now()}`,
    userId: currentUser.id,
    name: currentUser.name,
    email: currentUser.email,
    status: PI_STATUS.PENDING_REVIEW,
    piType, piProof, piCertified,
    // 持牌信息（2026-09-20：professional 类型凭 SFC 牌照编号在 SFC 公开记录核验；asset 类型为 null）
    piLicenseNo, piLicenseOrg,
    // PI 声明签署留痕（2026-09-15 · 对齐协议签署实践）：声明全文版本随申请固化
    piAgreementVersion: getAgreementById('pi-terms')?.version || 'v1.0',
    submittedAt,
    rejectReason: null,
    history: [{ at: submittedAt, operator, action: 'submitted', note: '用户提交 PI 资格声明' }],
  });
  // 同步用户侧（mock 单真实用户；接后端按真实账户同步）
  if (currentUser.pi) {
    currentUser.pi.status = 'pending';
    currentUser.pi.verifiedAt = null;
    currentUser.pi.expiresAt = null;
    currentUser.pi.category = null;
    currentUser.pi.basis = null;
  }
  pushNotification({ type: 'service', title: 'PI 认证审核中', body: '您的专业投资者认证申请已提交，我们将在 1-3 个工作日内完成审核。' });
  logAudit({ operator, category: 'pi', action: 'submit', target: currentUser.name, targetId: currentUser.id, note: '用户提交 PI 资格认证申请' });
  Storage.save();
  return { ok: true, id: piSubmissions[0].id };
}

// 后台 PI 审核通过：核验资格（资产证明/持牌）达标 → isPI=true + pi.status=verified + 到期时间
// checks：核验判定结果 { '核验项': 'pass' | 'fail' }（2026-08-14 方案 A 逐项三态判定——
// 全部判定 pass 才可调用通过；数据层防御：含 fail 或未判定项时拒绝通过，防前端绕过）
const PI_CHECKLISTS = {
  asset: ['资产证明文件真实有效（银行月结单 / 投资组合账单）', '投资组合 ≥ HK$8,000,000（专业投资者门槛）', '文件日期为近 3 个月内（非过期账单）', '文件持有人姓名与申请人一致'],
  professional: ['申请人身份为香港证监会持牌人士或注册机构', '持牌/注册资格在有效期内（SFC NO 可查询）'],
};
export function approvePiSubmission(pid, operator = '系统', checks = null) {
  const s = piSubmissions.find(x => x.id === pid);
  if (!s || s.status !== PI_STATUS.PENDING_REVIEW) return false;
  // 数据层防御（方案 A）：全量判定且全 pass 才通过（前端已拦截，此层兜底防绕过）
  const fullList = PI_CHECKLISTS[s.piType] || [];
  if (!checks || typeof checks !== 'object' || Object.keys(checks).length !== fullList.length) return false;
  const vals = Object.values(checks);
  if (vals.some(v => v !== 'pass')) return false;
  s.status = PI_STATUS.APPROVED;
  s.verifiedAt = formatNow();
  s.history = s.history || [];
  const checkNote = buildPiCheckNote(checks);
  s.history.push({ at: formatNow(), operator, action: 'approved', note: checkNote ? `PI 资格核验通过 · ${checkNote}` : 'PI 资格核验通过', checks });
  if (s.userId && currentUser.id === s.userId) {
    currentUser.isPI = true;
    currentUser.piVerified = true;
    currentUser.pi.status = 'verified';
    currentUser.pi.verifiedAt = formatNow();
    currentUser.pi.expiresAt = '2027-08-14'; // mock 一年期，接后端按策略设置
    currentUser.pi.category = s.piType === 'asset' ? '专业投资者' : '专业投资者';
    currentUser.pi.basis = s.piType === 'asset' ? '持有至少 HK$8,000,000 的投资组合' : '持牌人士或注册机构';
  }
  pushNotification({ type: 'service', title: 'PI 认证通过', body: '{name} 的专业投资者资格已核验通过，可使用平台资讯与咨询服务。', args: { name: s.name } });
  logAudit({ operator, category: 'pi', action: 'approve', target: s.name, targetId: pid, note: checkNote ? `PI 资格审核通过（核验：${checkNote}）` : 'PI 资格审核通过（专业投资者认证）' });
  Storage.save();
  return true;
}

// 后台 PI 审核拒绝：资质未达标/材料不符 → isPI=false，原因通知用户侧（可重新提交）
export function rejectPiSubmission(pid, reason, operator = '系统') {
  const s = piSubmissions.find(x => x.id === pid);
  if (!s || s.status !== PI_STATUS.PENDING_REVIEW) return false;
  if (!reason || !reason.trim()) return false;
  s.status = PI_STATUS.REJECTED;
  s.rejectReason = reason.trim();
  s.history = s.history || [];
  s.history.push({ at: formatNow(), operator, action: 'rejected', note: s.rejectReason });
  if (s.userId && currentUser.id === s.userId) {
    currentUser.isPI = false;
    currentUser.piVerified = false;
    currentUser.pi.status = 'rejected'; // 用户侧状态页区分 rejected（KYC 拒绝用 kyc_status，PI 独立）
    currentUser.kyc_profile.rejectReason = s.rejectReason;
  }
  pushNotification({ type: 'service', title: 'PI 认证未通过', body: '{name} 的专业投资者资格未通过审核，原因：{reason}', args: { name: s.name, reason: s.rejectReason } });
  logAudit({ operator, category: 'pi', action: 'reject', target: s.name, targetId: pid, note: `PI 拒绝原因：${s.rejectReason}` });
  Storage.save();
  return true;
}

// 核验判定明细 → 留痕文本（方案 A 三态：pass 符合 ✓ / fail 不符合 ✗）
// 如「✓ 文件有效 / ✗ 资产门槛未达 800 万」，未判定项不出现（未核验 = 无留痕）
function buildPiCheckNote(checks) {
  if (!checks || typeof checks !== 'object') return '';
  const entries = Object.entries(checks);
  if (entries.length === 0) return '';
  return entries.map(([k, v]) => `${v === 'pass' ? '✓' : '✗'} ${k.split('（')[0].trim()}`).join(' / ');
}

export function getPendingPi() {
  return piSubmissions.filter(s => s.status === PI_STATUS.PENDING_REVIEW);
}

// ========== 用户管理（2026-08-13 · 后台 P0：投资人账户统一视图） ==========
// 账户是"人"的载体，所有资产/资金/申购/持仓都挂账户下——此前投资人数据分散在
// testAccounts（注册）/ kycSubmissions（KYC 申请人）/ eventRegistrationsList（报名客户）
// / subscriptions（申购者）5 处，后台无统一档案。本函数聚合为统一投资人账户视图。

// 账户状态：禁用集合（mock 持久化；禁用 = 风控冻结账户，接后端由服务端校验登录/操作）
export const disabledUserIds = new Set();

export function getInvestorUsers() {
  const map = new Map();
  const put = (u) => map.set(u.userId, { ...(map.get(u.userId) || {}), ...u, sources: (map.get(u.userId)?.sources || []).concat(u.sources || []) });

  // PI 状态派生（2026-08-14 独立审核流）：precompute 每 userId 的 PI 状态（piSubmissions 最新一条）
  const piStatusByUser = new Map();
  piSubmissions.forEach(s => {
    const prev = piStatusByUser.get(s.userId);
    // 保留最新提交（按 submittedAt 排序取后）+ 若非 rejected/not-submitted 以已认证/待审优先
    if (!prev || s.submittedAt > prev.submittedAt) piStatusByUser.set(s.userId, s.status);
  });

  // 1. 注册账户（testAccounts：最完整的账户档案）
  Object.values(testAccounts).forEach(a => {
    put({
      userId: a.id, name: a.name, email: a.email,
      investorNo: a.pi?.investorNo || getInvestorNo(a.id),
      kycStatus: a.kyc_status,
      // 2026-08-14：PI 独立审核流——预置 approved 账号读 pi.status（已认证），其余按 piSubmissions 派生
      piStatus: (a.pi?.status === 'verified' ? PI_STATUS.APPROVED : null) || (piStatusByUser.get(a.id) || PI_STATUS.NOT_SUBMITTED),
      piExpiry: a.pi?.expiresAt || '',
      registeredAt: '2026-01-15 10:00:00',
      account: { hkd: a.account?.hkd ?? 0, frozen: a.account?.frozen ?? 0 },
      sources: ['registered'],
    });
  });

  // 2. KYC 申请人（认证状态 + 档案；testAccounts 已含的覆盖认证状态）
  // 2026-08-14：piStatus 不再由 KYC 状态派生（独立审核流），改按 piSubmissions 派生
  kycSubmissions.forEach(k => {
    put({
      userId: k.userId, name: k.name, email: k.email,
      investorNo: getInvestorNo(k.userId),
      kycStatus: k.status,
      rejectReason: k.status === KYC_STATUS.REJECTED ? k.rejectReason : null,
      piStatus: piStatusByUser.get(k.userId) || PI_STATUS.NOT_SUBMITTED,
      registeredAt: k.submittedAt,
      sources: ['kyc'],
    });
  });

  // 3. 报名客户（获客来源：报名数——只补计数，不覆盖身份；身份唯一来源 = 账户档案
  //    [testAccounts / kycSubmissions]，业务记录不承载身份，避免 mock 数据 userId 冲突污染账户名）
  const regByUser = new Map();
  eventRegistrationsList.forEach(r => {
    if (!r.userId) return;
    if (!regByUser.has(r.userId)) regByUser.set(r.userId, []);
    regByUser.get(r.userId).push(r);
  });
  regByUser.forEach((regs, uid) => {
    const exist = map.get(uid);
    put({
      userId: uid,
      regCount: regs.length,
      // 仅当该用户无账户档案时才用报名信息兜底身份（如仅报名的游客）
      ...(exist ? {} : { name: regs[0].name, email: regs[0].email, investorNo: regs[0].investorNo || getInvestorNo(uid), kycStatus: KYC_STATUS.NOT_STARTED, piStatus: PI_STATUS.NOT_SUBMITTED }),
      sources: ['registration'],
    });
  });

  // 4. 申购者（投资维度：申购笔数 + 累计咨询金额——只补计数，不覆盖身份）
  const subByUser = new Map();
  subscriptions.forEach(s => {
    if (!s.userId) return;
    if (!subByUser.has(s.userId)) subByUser.set(s.userId, []);
    subByUser.get(s.userId).push(s);
  });
  subByUser.forEach((subs, uid) => {
    const exist = map.get(uid);
    put({
      userId: uid,
      subCount: subs.length,
      subTotal: subs.reduce((acc, s) => acc + (s.amount || 0), 0),
      ...(exist ? {} : { name: subs[0].investorName, investorNo: subs[0].investorNo || getInvestorNo(uid), kycStatus: KYC_STATUS.NOT_STARTED, piStatus: PI_STATUS.NOT_SUBMITTED }),
      sources: ['subscription'],
    });
  });

  // 5. 持仓（2026-12-03：按 userId 归属计数，不再假设只有当前用户有持仓）
  holdings.forEach(h => {
    const cur = map.get(h.userId);
    if (cur) cur.holdingCount = (cur.holdingCount || 0) + 1;
  });

  return [...map.values()].map(u => {
    const mgr = getManagerForUser(u.userId);
    // 2026-08-14：PI EXPIRED 派生——已认证但 expiresAt 已过 → 过期（需重认证）
    let piStatus = u.piStatus || PI_STATUS.NOT_SUBMITTED;
    if (piStatus === PI_STATUS.APPROVED && u.piExpiry) {
      const t = new Date(u.piExpiry.replace(' ', 'T')).getTime();
      if (!Number.isNaN(t) && t < Date.now()) piStatus = PI_STATUS.EXPIRED;
    }
    return {
      ...u,
      piStatus,
      regCount: u.regCount || 0,
      subCount: u.subCount || 0,
      subTotal: u.subTotal || 0,
      holdingCount: u.holdingCount || 0,
      managerId: mgr?.id || null,
      managerName: mgr?.name || '—',
      disabled: disabledUserIds.has(u.userId),
      registeredAt: u.registeredAt || '—',
    };
  });
}

// ========== 我的客户（2026-08-15 · 专属客户经理工作视图） ==========
// 顾问的工作单元 = 客户（人），不是模块——名下客户跨模块任务聚合（服务断点：客户从线索进入
// 申购/资金/投后阶段后，顾问看不到自己客户在干什么/有什么要催。本视图 = 顾问的客户工作台）
export function getClientTasks(userId) {
  const subs = subscriptions.filter(s => s.userId === userId);
  const pendingSign = subs.filter(s => s.status === 'allocated').length; // 客户经理跟进阶段
  // 退出分配（事件驱动）：事件为项目级无 userId，按该客户自己的持仓项目关联
  const myProjectIds = new Set(holdings.filter(h => h.userId === userId).map(h => h.projectId));
  const pendingFunds = [
    ...depositRequests.filter(r => r.userId === userId && r.status === 'pending'),
    ...withdrawRequests.filter(r => r.userId === userId && r.status === 'pending'),
    ...exitEvents.filter(ev => (ev.status === 'announced' || ev.status === 'paying') && myProjectIds.has(ev.projectId)),
  ].length; // 资金/退出分配待办（平台审核职责，非顾问任务）
  const lead = getLeadClients().find(c => c.userId === userId); // 线索跟进状态（仅报名过的客户有）
  const leadStatus = lead ? (lead.leadStatus || 'new') : null;
  const pendingLead = lead && leadStatus && !['converted', 'paused'].includes(leadStatus) ? 1 : 0; // 待跟进线索
  return {
    pendingSign, pendingFunds, leadStatus, pendingLead,
    // 顾问待办口径（资金审批由运营/合规处理，非顾问任务）
    hasTask: pendingSign > 0 || pendingLead > 0,
  };
}

// 名下客户 userId 集合（专属客户经理 = 分配了该顾问的账户；单一真源 userAccountManagers）
export function getMyClientUserIds(managerId) {
  if (!managerId) return new Set();
  return new Set(getInvestorUsers().filter(u => u.managerId === managerId).map(u => u.userId));
}

// 分配专属客户经理（账户级属性：用户管理入口；报名通过 userId 派生自动跟随）
export function assignAccountManager(userId, managerId, operator = '') {
  const u = getInvestorUsers().find(x => x.userId === userId);
  if (!u || !accountManagers.some(m => m.id === managerId)) return { ok: false, error: '用户或客户经理不存在' };
  const oldMgr = getManagerForUser(userId)?.name || '未分配';
  const newMgr = accountManagers.find(m => m.id === managerId).name;
  userAccountManagers[userId] = managerId;
  logAudit({ operator: operator || '系统', category: 'user', action: 'assign', target: u.name, targetId: userId, note: `专属客户经理：${oldMgr} → ${newMgr}` });
  Storage.save();
  return { ok: true };
}

// 禁用 / 启用账户（风控动作：确认态执行；禁用 = 冻结登录与操作，接后端服务端校验）
export function toggleUserDisabled(userId, operator = '') {
  const u = getInvestorUsers().find(x => x.userId === userId);
  if (!u) return { ok: false, error: '用户不存在' };
  const disabled = disabledUserIds.has(userId);
  if (disabled) disabledUserIds.delete(userId); else disabledUserIds.add(userId);
  logAudit({ operator: operator || '系统', category: 'user', action: disabled ? 'enable' : 'disable', target: u.name, targetId: userId, note: disabled ? '恢复启用账户' : '禁用账户（风控冻结）' });
  Storage.save();
  return { ok: true, disabled: !disabled };
}

export function getPendingKyc() {
  return kycSubmissions.filter(k => k.status === KYC_STATUS.PENDING_REVIEW);
}

export function approveKycSubmission(kid, operator = '系统') {
  const k = kycSubmissions.find(x => x.id === kid);
  if (!k || k.status !== KYC_STATUS.PENDING_REVIEW) return { ok: false, error: '单据状态已变化' };
  // 2026-11-04 开户闭环（会议纪要「KYC 最后一步转账验证，开户成功时首个户口可用」）：
  // 有首个户口但未完成首充加白时，不允许开户成功——否则用户开户后没有可用出入金卡，
  // 与 RO 口径矛盾。系统校验，不靠演示顺序兜底。
  const firstCard = bankCards.find(c => c.userId === k.userId && c.firstCard);
  if (firstCard && firstCard.whitelistStatus !== BANK_CARD_STATUS.VERIFIED) {
    return { ok: false, error: '首个户口首充尚未确认到账，暂不能完成开户（请先在资金审核确认首充）' };
  }
  k.status = KYC_STATUS.APPROVED;
  k.history = k.history || [];
  k.history.push({ at: formatNow(), operator, action: 'approved', note: '审核通过' });
  // 同步用户侧（userId 关联；mock 下 currentUser 是唯一真实用户，接后端按真实账户同步）
  // 2026-08-14：KYC 通过只代表实名认证，不再自动置 PI——PI 是独立审核流（AdminPI），需单独申报+核验
  if (k.userId && currentUser.id === k.userId) {
    currentUser.kyc_status = KYC_STATUS.APPROVED;
  }
  pushNotification({
    type: 'service',
    title: 'KYC 审核通过',
    body: '{name} 的专业投资者认证已通过，可正常使用平台服务。', args: { name: k.name },
  });
  logAudit({ operator, category: 'kyc', action: 'approve', target: k.name, targetId: kid, note: 'KYC 审核通过（专业投资者认证）' });
  Storage.save();
  return { ok: true };
}

export function rejectKycSubmission(kid, reason, operator = '系统') {
  const k = kycSubmissions.find(x => x.id === kid);
  if (!k || k.status !== KYC_STATUS.PENDING_REVIEW) return false;
  k.status = KYC_STATUS.REJECTED;
  k.rejectReason = reason || '资料不完整';
  k.history = k.history || [];
  k.history.push({ at: formatNow(), operator, action: 'rejected', note: k.rejectReason });
  // 同步用户侧（userId 关联；接后端按真实账户同步）
  if (k.userId && currentUser.id === k.userId) {
    currentUser.kyc_status = KYC_STATUS.REJECTED;
    currentUser.kyc_profile.rejectReason = k.rejectReason;
  }
  pushNotification({
    type: 'service',
    title: 'KYC 审核未通过',
    body: '{name} 的认证资料未通过审核，原因：{reason}。', args: { name: k.name, reason: k.rejectReason },
  });
  logAudit({ operator, category: 'kyc', action: 'reject', target: k.name, targetId: kid, note: `拒绝原因：${k.rejectReason}` });
  Storage.save();
  return true;
}

// 退回补件（2026-08-13 P1 补件状态机）：PENDING_REVIEW → REQUIRES_ACTION，原因必填；
// 用户侧 KYCSubmitted 显示"材料需补充 + 原因 + 重新提交"，重提后回 PENDING_REVIEW
export function requireKycAction(kid, reason, operator = '系统') {
  const k = kycSubmissions.find(x => x.id === kid);
  if (!k || k.status !== KYC_STATUS.PENDING_REVIEW) return false;
  if (!reason || !reason.trim()) return false;
  k.status = KYC_STATUS.REQUIRES_ACTION;
  k.rejectReason = reason.trim(); // 补件原因（复用 rejectReason 字段：拒绝/补件共用"未通过原因"展示位）
  k.history = k.history || [];
  k.history.push({ at: formatNow(), operator, action: 'requires_action', note: k.rejectReason });
  // 同步用户侧（mock 单真实用户；接后端按真实账户同步）
  if (k.userId && currentUser.id === k.userId) {
    currentUser.kyc_status = KYC_STATUS.REQUIRES_ACTION;
    currentUser.kyc_profile.rejectReason = k.rejectReason;
  }
  pushNotification({
    type: 'service',
    title: 'KYC 材料需补充',
    body: '{name} 的认证资料需补充：{reason}。请登录后在认证状态页查看并重新提交。', args: { name: k.name, reason: k.rejectReason },
  });
  logAudit({ operator, category: 'kyc', action: 'requires_action', target: k.name, targetId: kid, note: `补件原因：${k.rejectReason}` });
  Storage.save();
  return true;
}

// 模拟银行转账回单 SVG（2026-08-20 凭证可查看：财务审核需核对回单金额/参考号，原型阶段用 SVG 模拟回单；接后端由真实上传文件 URL 替换）
export function makeReceiptSvg({ bank = '汇丰银行', orderNo = '', refNo = '', amount = 0, currency = 'HKD', time = '' } = {}) {
  const fmt = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sym = currency === 'USD' ? '$' : currency === 'CNY' ? '¥' : 'HK$';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="460" viewBox="0 0 760 460">
  <rect width="760" height="460" fill="#ffffff"/>
  <rect x="14" y="14" width="732" height="432" fill="none" stroke="#d8dee6" stroke-width="1.5"/>
  <text x="34" y="52" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="22" font-weight="700" fill="#14171f">${bank}</text>
  <text x="726" y="52" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="12" fill="#8a919c" text-anchor="end">电子转账回单</text>
  <text x="34" y="92" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#8a919c">回单号</text>
  <text x="726" y="92" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#14171f" text-anchor="end">${refNo}</text>
  <line x1="34" y1="108" x2="726" y2="108" stroke="#eceff3" stroke-width="1"/>
  <text x="380" y="196" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="14" fill="#8a919c" text-anchor="middle">到账金额</text>
  <text x="380" y="248" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="40" font-weight="700" fill="#14171f" text-anchor="middle">${sym}${fmt(amount)}</text>
  <text x="380" y="282" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#8a919c" text-anchor="middle">交易时间 ${time}</text>
  <line x1="34" y1="304" x2="726" y2="304" stroke="#eceff3" stroke-width="1"/>
  <text x="34" y="336" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#8a919c">付款人</text>
  <text x="150" y="336" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#14171f">申请人（投资人）</text>
  <text x="420" y="336" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#8a919c">收款人</text>
  <text x="530" y="336" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#14171f">${platformBrand.nameZh}（持牌平台）</text>
  <text x="34" y="368" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#8a919c">币种</text>
  <text x="150" y="368" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#14171f">${currency}</text>
  <text x="420" y="368" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#8a919c">关联单号</text>
  <text x="530" y="368" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="13" fill="#14171f">${orderNo}</text>
  <g transform="rotate(-28 680 84)">
    <text x="680" y="84" font-family="Arial, 'Helvetica Neue', sans-serif" font-size="34" font-weight="700" fill="#e8ecf1">DEMO</text>
  </g>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// 凭证预览兜底：老快照 evidence 无 preview 字段时按请求数据动态生成（渲染层统一使用，保证任何历史数据可查看）
export function getEvidencePreview(req) {
  if (!req || !req.evidence) return '';
  if (req.evidence.preview) return req.evidence.preview;
  return makeReceiptSvg({ bank: req.bank, orderNo: req.orderNo, refNo: req.bankRef, amount: req.amount, currency: req.currency, time: req.createdAt });
}

// 充值申请（入金）：前台提交申请 → 后台确认到账
export const depositRequests = [
  {
    id: 'dr1',
    orderNo: genOrderNo('DR', '2026-08-12 09:15:22'),
    userId: 'u1',
    userName: '张三',
    currency: 'HKD',
    amount: 3000000,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20260812091522001',
    refCode: depositRefCode('u1'),
    payerRef: 'HSBC2608A0915221',
    transferDate: '2026-08-12 09:12',
    evidence: { name: '转账凭证_20260812.png', size: '1.2 MB', uploadedAt: '2026-08-12 09:16:01', preview: makeReceiptSvg({ bank: '汇丰银行', orderNo: genOrderNo('DR', '2026-08-12 09:15:22'), refNo: 'BK20260812091522001', amount: 3000000, currency: 'HKD', time: '2026-08-12 09:15:22' }) },   // 转账凭证（2026-08-19 线下充值凭证核销）
    status: 'pending',
    createdAt: '2026-08-12 09:15:22',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    requestEvidenceReason: null,
  },
  {
    id: 'dr5',
    orderNo: genOrderNo('DR', '2026-08-12 11:40:33'),
    userId: 'u1',
    userName: '张三',
    currency: 'HKD',
    amount: 1500000,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20260812114033001',
    refCode: depositRefCode('u1'),
    transferDate: '2026-08-12 11:38',
    evidence: { name: '转账凭证_20260812.png', size: '0.8 MB', uploadedAt: '2026-08-12 11:41:05', preview: makeReceiptSvg({ bank: '汇丰银行', orderNo: genOrderNo('DR', '2026-08-12 11:40:33'), refNo: 'BK20260812114033001', amount: 1500000, currency: 'HKD', time: '2026-08-12 11:40:33' }) },
    status: 'requires_evidence',   // 异常态：财务核对时凭证模糊，要求补传（2026-08-19）
    createdAt: '2026-08-12 11:40:33',
    handledAt: '2026-08-12 14:02:11',
    handledBy: '系统管理员',
    rejectReason: null,
    requestEvidenceReason: '凭证模糊，请补传清晰的转账凭证',
  },
  {
    id: 'dr2',
    orderNo: genOrderNo('DR', '2026-08-11 14:32:08'),
    userId: 'u13',
    userName: '吴世昌',
    currency: 'USD',
    amount: 200000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20260811143208001',
    status: 'approved',
    createdAt: '2026-08-11 14:32:08',
    handledAt: '2026-08-11 15:02:11',
    handledBy: '系统管理员',
    rejectReason: null,
  },
  {
    id: 'dr3',
    orderNo: genOrderNo('DR', '2026-08-10 10:05:44'),
    userId: 'u17',
    userName: '刘倩',
    currency: 'CNY',
    amount: 1000000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20260810100544001',
    status: 'approved',
    createdAt: '2026-08-10 10:05:44',
    handledAt: '2026-08-10 10:18:30',
    handledBy: '系统管理员',
    rejectReason: null,
  },
  {
    id: 'dr4',
    orderNo: genOrderNo('DR', '2026-08-09 16:48:20'),
    userId: 'u21',
    userName: '赵明轩',
    currency: 'HKD',
    amount: 500000,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20260809164820001',
    status: 'rejected',
    createdAt: '2026-08-09 16:48:20',
    handledAt: '2026-08-10 09:30:00',
    handledBy: '系统管理员',
    rejectReason: '未查询到该笔入账，金额或参考号不符',
  },
  // ===== 2026-08-20 入金核销体验数据（会议纪要增量①：修改实际到账金额）=====
  // 6 条待处理覆盖多币种/多通道/多银行，供后台财务现场核销改实际到账金额；2 条已通过含 actualAmount 展示差异留痕
  {
    id: 'dr6',
    orderNo: genOrderNo('DR', '2026-08-20 09:08:41'),
    userId: 'u31',
    userName: '陈志远',
    currency: 'HKD',
    amount: 5000000,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20260820090841001',
    refCode: depositRefCode('u31'),
    transferDate: '2026-08-20 09:05',
    evidence: { name: '转账凭证_20260820.png', size: '1.8 MB', uploadedAt: '2026-08-20 09:09:12', preview: makeReceiptSvg({ bank: '汇丰银行', orderNo: genOrderNo('DR', '2026-08-20 09:08:41'), refNo: 'BK20260820090841001', amount: 5000000, currency: 'HKD', time: '2026-08-20 09:08:41' }) },
    status: 'pending',
    createdAt: '2026-08-20 09:08:41',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    requestEvidenceReason: null,
  },
  {
    id: 'dr7',
    orderNo: genOrderNo('DR', '2026-08-20 10:22:15'),
    userId: 'u32',
    userName: '林雅婷',
    currency: 'USD',
    amount: 150000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20260820102215001',
    refCode: depositRefCode('u32'),
    evidence: { name: '转账凭证_20260820.jpg', size: '0.9 MB', uploadedAt: '2026-08-20 10:22:48', preview: makeReceiptSvg({ bank: '中国银行（香港）', orderNo: genOrderNo('DR', '2026-08-20 10:22:15'), refNo: 'BK20260820102215001', amount: 150000, currency: 'USD', time: '2026-08-20 10:22:15' }) },
    status: 'pending',
    createdAt: '2026-08-20 10:22:15',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    requestEvidenceReason: null,
  },
  {
    id: 'dr9',
    orderNo: genOrderNo('DR', '2026-08-20 13:30:56'),
    userId: 'u34',
    userName: '周慧敏',
    currency: 'CNY',
    amount: 2000000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20260820133056001',
    evidence: { name: '转账凭证_20260820.png', size: '1.1 MB', uploadedAt: '2026-08-20 13:31:20', preview: makeReceiptSvg({ bank: '中国银行（香港）', orderNo: genOrderNo('DR', '2026-08-20 13:30:56'), refNo: 'BK20260820133056001', amount: 2000000, currency: 'CNY', time: '2026-08-20 13:30:56' }) },
    status: 'pending',
    createdAt: '2026-08-20 13:30:56',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    requestEvidenceReason: null,
  },
  {
    id: 'dr10',
    orderNo: genOrderNo('DR', '2026-08-19 15:12:40'),
    userId: 'u9',
    userName: '吴世昌',
    currency: 'HKD',
    amount: 6000000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20260819151240001',
    evidence: { name: '转账凭证_20260819.png', size: '1.5 MB', uploadedAt: '2026-08-19 15:13:02', preview: makeReceiptSvg({ bank: '中国银行（香港）', orderNo: genOrderNo('DR', '2026-08-19 15:12:40'), refNo: 'BK20260819151240001', amount: 6000000, currency: 'HKD', time: '2026-08-19 15:12:40' }) },
    status: 'approved',
    actualAmount: 6000000,   // 金额一致：直接确认，无需修改（历史核销留痕）
    createdAt: '2026-08-19 15:12:40',
    handledAt: '2026-08-19 16:02:11',
    handledBy: '系统管理员',
    rejectReason: null,
    requestEvidenceReason: null,
  },
  {
    id: 'dr11',
    orderNo: genOrderNo('DR', '2026-08-19 14:08:33'),
    userId: 'u17',
    userName: '刘倩',
    currency: 'USD',
    amount: 300000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20260819140833001',
    evidence: { name: '转账凭证_20260819.jpg', size: '1.0 MB', uploadedAt: '2026-08-19 14:09:05', preview: makeReceiptSvg({ bank: '中国银行（香港）', orderNo: genOrderNo('DR', '2026-08-19 14:08:33'), refNo: 'BK20260819140833001', amount: 300000, currency: 'USD', time: '2026-08-19 14:08:33' }) },
    status: 'approved',
    actualAmount: 298750,    // 实际到账与登记金额有差异（汇率差/手续费）：核销时修改后上账（历史差异留痕）
    createdAt: '2026-08-19 14:08:33',
    handledAt: '2026-08-19 15:30:22',
    handledBy: '系统管理员',
    rejectReason: null,
    requestEvidenceReason: null,
  },
  {
    // 2026-11-03 多币种闭环：当前登录账户（u1）的美元入金待核销单。
    // 这不只是演示数据——资金审核的「币种纠错」是财务的强制动作，
    // 没有一笔 USD 待处理单，这条分支在验收和演示里永远走不到。
    id: 'dr12',
    orderNo: genOrderNo('DR', '2026-11-03 10:12:08'),
    userId: 'u1',
    userName: '张三',
    currency: 'USD',
    amount: 50000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20261103101208001',
    refCode: depositRefCode('u1'),
    payerRef: 'BOCHK2611A1012081',
    transferDate: '2026-11-03 10:08',
    evidence: { name: '转账凭证_20261103.png', size: '1.1 MB', uploadedAt: '2026-11-03 10:13:40', preview: makeReceiptSvg({ bank: '中国银行（香港）', orderNo: genOrderNo('DR', '2026-11-03 10:12:08'), refNo: 'BK20261103101208001', amount: 50000, currency: 'USD', time: '2026-11-03 10:12:08' }) },
    status: 'pending',
    createdAt: '2026-11-03 10:12:08',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    requestEvidenceReason: null,
  },
];

// ========== KYC 中间态演示种子（2026-11-05） ==========
// 银行转账认证（KYC 第 4 步）落地后，种子里没有任何「已提交 KYC + 首个户口待首充」的中间态：
// 后台 KYC 列表的「待首充」标识、抽屉的「银行转账认证」区块、以及「首个户口未加白拒绝开户」
// 这条门控分支在演示里恒空。此种子补一个完整链路：
//   KYC 待审核（郑嘉文）→ 首个户口 bc-k8 待验证 → 首充单 dr-k8 待确认到账
// 演示路径：后台资金审核确认 dr-k8 到账 → bc-k8 自动加白 → 后台 KYC 审核可正常通过；
// 不确认直接点通过 → 被数据层门控拒绝并给出原因。
const KYC_MID_CARD = {
  id: 'bc-mid',
  userId: 'u36',
  bank: '汇丰银行',
  branch: '香港',
  holder: 'CHENG KA MAN',
  maskedNo: '**** 8821',
  cardNo: '6222 0234 5678 8821',
  type: '香港账户',
  accountType: 'personal',
  region: 'HK',
  proofImage: DEMO_CARD_PROOF,
  currency: 'HKD',
  whitelistStatus: 'unverified',
  firstCard: true,
  verifiedAt: null,
  verifiedAmount: null,
};

const KYC_MID_DEPOSIT = {
  id: 'dr-mid',
  orderNo: genOrderNo('DR', '2026-11-04 15:18:40'),
  userId: 'u36',
  userName: '郑嘉文',
  currency: 'HKD',
  amount: 20000,
  method: '银行转账',
  cardId: 'bc-mid',
  bank: '汇丰银行',
  cardNo: '6222 0234 5678 8821',
  bankRef: 'BK20261104151840001',
  refCode: 'ZK8F3Q',
  payerRef: 'HSBC2611A151840',
  transferDate: '2026-11-04 15:12',
  evidence: { name: '转账凭证_20261104.png', size: '1.1 MB', uploadedAt: '2026-11-04 15:18:12', preview: makeReceiptSvg({ bank: '汇丰银行', orderNo: genOrderNo('DR', '2026-11-04 15:18:40'), refNo: 'BK20261104151840001', amount: 20000, currency: 'HKD', time: '2026-11-04 15:18:12' }) },
  status: 'pending',
  createdAt: '2026-11-04 15:18:40',
  handledAt: null,
  handledBy: null,
  rejectReason: null,
  requestEvidenceReason: null,
};

const KYC_MID_SUBMISSION = {
  id: 'k10',
  userId: 'u36',
  name: '郑嘉文',
  email: 'cheng.ka.man@example.com',
  status: KYC_STATUS.PENDING_REVIEW,
  submittedAt: '2026-11-04 15:20:11',
  rejectReason: null,
  history: [{ at: '2026-11-04 15:20:11', operator: '系统', action: 'submitted', note: '用户提交认证资料（含首个户口与首充登记）' }],
  profile: {
    fullName: '郑嘉文',
    fullNameEn: 'CHENG KA MAN',
    gender: 'M',
    birthDate: '1985-09-21',
    nationality: '中国香港',
    piType: 'asset',
    piCertified: true,
    piProof: 'images/demo-pi-proof.jpg',
    idDocType: 'HK_ID',
    idDocNumber: 'M765432(1)',
    idDocExpiry: 'permanent',
    idDocFront: 'images/demo-id-front.jpg',
    idDocBack: 'images/demo-id-back.jpg',
    idDocHandheld: 'images/demo-id-handheld.jpg',
    ekycResult: { status: 'passed', score: 0.95, vendorRef: 'EKYC20261104151800', livenessPass: true, ocrPass: true, verifiedAt: '2026-11-04 15:18:00', failReason: null },
    addressProofType: 'bank',
    addressProof: 'images/demo-address.jpg',
    addressLine: '香港九龙弥敦道 132 号',
    submittedAt: '2026-11-04 15:20:11',
    rejectReason: null,
    pepDeclared: 'no',
    pepPositionType: '',
    pepOrganization: '',
    pepTenure: '',
    taxResidencies: ['HK'],
    taxDetails: { HK: { tin: 'M765432(1)', noTinReason: '', noTinNote: '' } },
    employmentStatus: 'employed',
    incomeSources: ['salary', 'investment'],
    usPerson: false,
    tin: '',
    crsDeclared: true,
    // 第 4 步完成标记：首个户口已提交、首充单待确认（加白前不能开户）
    bankTransferSubmitted: true,
    firstCardId: 'bc-mid',
  },
};

bankCards.push(KYC_MID_CARD);
depositRequests.push(KYC_MID_DEPOSIT);
kycSubmissions.push(KYC_MID_SUBMISSION);

// 充值申请（入金）：用户线下转账到平台收款账户 → 上传凭证 → 财务核对后上账（2026-08-19 老板确认线下充值闭环）
// 通道：仅银行转账（2026-10-29 二轮：eDDA 整条下线）
// 2026-11-04 验证并入充值（会议纪要「首次充值 1万…专员确认到账后加白」+ 集团白名单数量限制文档）：
//   - 付款卡不再要求「已验证」：未验证卡正是用首充完成验证的对象（此前先去验证才能充值，顺序相反）；
//   - 付款卡只需属于本人且未停用/未拒绝；
//   - 首充 ≥1万 HKD 等值 → 财务确认到账时自动加白（见 approveDepositRequest）；
//   - 独立「白名单验证单」下线，验证款 = 充值款（本来就是上账的，只是换了单据形态）。
export function submitDepositRequest({ currency, amount, method, cardId, bank, cardNo, evidence, refNo, refCode, transferDate, accountType = 'cash', mandateAccountId = '' }) {
  const key = walletKeyOf(currency) || currency.toLowerCase();
  const w = wallet[key];
  if (!w || !amount || amount <= 0) return false;
  // 付款卡校验：本人 + 非停用（未验证可充，首充即验证）
  const card = bankCards.find(c => c.id === cardId && c.userId === currentUser.id);
  if (!card || card.whitelistStatus === BANK_CARD_STATUS.SUSPENDED) return false;
  // 资金去向（2026-11-13 RO 补充会议）：A 现金账户 / B 委托账户，后台核销按去向入账。
  // 委托账户必须是本人、已生效且已授权的账户——未授权账户连入金都不该进得去。
  const toMandate = accountType === 'mandate';
  const mandateAccount = toMandate
    ? mandateAccounts.find(a => a.id === mandateAccountId && a.userId === currentUser.id
      && a.status === MANDATE_ACCOUNT_STATUS.ACTIVE && a.visibleInApp)
    : null;
  if (toMandate && !mandateAccount) return false;
  // 凭证选填（2026-12-14）：无凭证也允许提交，财务可在后台「要求补传」；
  // 单据缺凭证时 evidence 为 null，后台按 requires_evidence 流程跟进。
  const hasEvidence = !!(evidence && evidence.name);
  const orderNo = genOrderNo('DR');
  const genRef = 'BK' + Date.now();   // 外部单号：银行参考号（mock 演示值，接后端由银行回执替换）
  const req = {
    id: `dr${Date.now()}`,
    orderNo,
    userId: currentUser.id,
    userName: currentUser.name,
    cardId: card.id,             // 2026-11-04：首充加白要回链到卡；户口号码仍存快照（后台核对）
    currency,
    amount,
    method: '银行转账',
    bank: card.bank || '',
    cardNo: card.cardNo || '',   // 完整户口号码（用户侧从 bankCards 选择传完整号；审核抽屉授权查看）
    bankRef: genRef,
    accountType: toMandate ? 'mandate' : 'cash',   // 资金去向（2026-11-13）：cash = A 现金账户；mandate = B 委托账户
    mandateAccountId: mandateAccount ? mandateAccount.id : '',
    mandateAccountNo: mandateAccount ? mandateAccount.no : '',
    // 2026-10-29 对账三元组：refCode = 我们在页面上给出的 6 位码（用户已写进汇款备注，是最强的匹配键）；
    // payerRef = 用户从银行回单抄来的参考号（可空，第二匹配键）；transferDate = 用户声明的汇款时间。
    // 三者与金额一起构成财务核销时的匹配依据，此前只有金额 + 姓名 + 时间的弱信号。
    refCode: refCode || depositRefCode(),
    payerRef: String(refNo || '').trim(),
    transferDate: transferDate || '',
    evidence: hasEvidence ? { ...evidence, preview: evidence.preview || makeReceiptSvg({ bank: card.bank, orderNo, refNo: genRef, amount, currency, time: formatNow() }) } : null,   // 转账凭证：用户真实上传的 dataURL 优先保留，无预览时用模拟回单兜底（2026-11-05：KYC 首充页已接真实上传，此前无条件覆盖会让后台看不到原件）
    status: 'pending',
    createdAt: formatNow(),
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    requestEvidenceReason: null,
  };
  depositRequests.unshift(req);
  pushNotification({
    type: 'wallet',
    title: '入金申请已提交',
    body: '{label}入金 {sym}{amt} 已提交，待财务核对后上账。', args: { label: w.label, sym: w.symbol, amt: amount.toLocaleString() },
  });
  logAudit({ operator: currentUser.name || '投资人', category: 'fundProduct', action: 'apply', target: '', targetId: req.id, note: `提交入金申请 ${w.symbol}${amount.toLocaleString()}（银行转账）` });
  Storage.save();
  return true;
}

// 后台确认到账：更新余额 + 交易记录 + 通知
// 后台确认入金到账：实际到账金额为强制审核点（2026-08-19 会议纪要增量 → 2026-08-20 方案 B 定稿）：
// 财务必须显式确认银行实际到账金额（UI 不预填登记金额，按银行流水/回单手工录入，配「与登记一致」快捷按钮），不允许留空兜底登记金额——防账实不符与内控空转
export function approveDepositRequest(reqId, { actualAmount, actualCurrency, bankRef } = {}, operator = '') {
  const req = depositRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  // 2026-10-29：币种以财务核对的实际到账为准。用户可能汇错币种，银行换汇入账后
  // 金额和币种都变了；只改金额不改币种，等于把钱加到用户申报的那个钱包里。
  const cur = actualCurrency || req.currency;
  const w = walletAccountOf(cur);
  if (!w) return false;
  const credited = Number(actualAmount);
  if (!Number.isFinite(credited) || credited <= 0) return { ok: false, error: '实际到账金额无效' }; // 实际到账必须为有效正数，拒绝无效/缺失值
  // 2026-11-04 首充加白（会议纪要 + 集团白名单数量限制）：
  // 未验证卡的首充是验证动作本身——≥1万 HKD 等值 → 确认到账时自动加白；
  // 不足门槛 → 不确认上账（PRD：异常充值流程，退款），由财务走拒绝=原路退回。
  const depositCard = req.cardId
    ? bankCards.find(c => c.id === req.cardId)
    : bankCards.find(c => c.userId === req.userId && c.cardNo && c.cardNo === req.cardNo);
  const pendingVerify = depositCard && depositCard.whitelistStatus === BANK_CARD_STATUS.UNVERIFIED;
  if (pendingVerify && toHkd(cur, credited) < CARD_VERIFY_THRESHOLD_HKD) {
    return { ok: false, error: `该户口首次充值未达加白门槛（≥1万 HKD 或等值），请拒绝并原路退回` };
  }
  // 按单据归属记账：演示账户走全局钱包，其他客户只更各自账户（护栏见 applyWalletDelta）
  // 资金去向（2026-11-13 RO 补充会议）：委托账户 B 的钱进流水账本，不进 wallet——
  // 两个资金池分开结算，混记会让 A/B 两边余额同时失真。
  const toMandate = req.accountType === 'mandate';
  if (toMandate) {
    const mandateAccount = mandateAccounts.find(a => a.id === req.mandateAccountId);
    if (!mandateAccount) return { ok: false, error: '委托账户不存在，无法入账' };
    if (mandateAccount.status === MANDATE_ACCOUNT_STATUS.CLOSED) return { ok: false, error: '委托账户已关闭，无法入账' };
    const booked = addMandateCashEntry({
      accountId: mandateAccount.id,
      type: MANDATE_LEDGER_TYPES.DEPOSIT,
      currency: cur,
      amount: credited,
      note: `入金核销 ${req.orderNo}`,
      refType: 'deposit',
      refId: req.id,
    }, operator || '运营后台');
    if (!booked.ok) return booked;
    req.mandateAccountNo = mandateAccount.no;
  }
  const moved = toMandate ? { ok: true, self: false } : applyWalletDelta(req.userId, cur, credited);
  if (!moved.ok) return { ok: false, error: '记账失败' };
  if (!toMandate && moved.self) updateLatestTotal(toHkd(cur, credited));
  const ref = bankRef || `REF${Date.now()}`;
  req.actualAmount = credited;
  req.actualCurrency = cur;
  req.bankRef = ref;
  req.status = 'approved';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  // 首充加白：钱已上账，卡置白名单（单据与卡双向留痕）
  let cardVerified = false;
  if (pendingVerify) {
    depositCard.whitelistStatus = BANK_CARD_STATUS.VERIFIED;
    depositCard.verifiedAt = formatNow();
    depositCard.verifiedAmount = credited;
    depositCard.verifiedByReqId = req.id;              // 加白来源单据（台账可追溯：哪笔首充批的这张卡）
    depositCard.verifiedBy = operator || '运营后台';    // 加白核销人（白名单审批责任落到具体人）
    cardVerified = true;
    pushNotification({
      type: 'wallet',
      title: '首充验证通过 · 卡已加白',
      body: '{bank}（{no}）已加入资金白名单，可用于出入金。', args: { bank: depositCard.bank, no: depositCard.maskedNo },
    }, req.userId);
  }
  const diffNote = credited !== req.amount || cur !== req.currency
    ? `（登记 ${req.currency} ${req.amount.toLocaleString()} → 实际 ${cur} ${credited.toLocaleString()}）`
    : '';
  if (!toMandate && moved.self) {
    transactions.unshift({
      id: `t${Date.now()}`,
      orderNo: genOrderNo('TX'),
      type: 'deposit',
      amount: credited,
      currency: cur,
      status: 'completed',
      createdAt: formatNow(),
      method: req.method,
      reference: ref,
      reqId: req.id, // 用户侧资金明细的流水行凭此回链申请详情（已到账单据详情入口）
    });
  }
  // T10 异常检测：入金核销事件触发（R001 单笔大额入金 / R004 频繁入金）
  runAnomalyDetection(req.userId, 'deposit', { amount: credited, date: formatNow() });
  // T11 PEP 交易监控：PEP 客户入金自动标记（含跨境入金）
  runPepMonitoring(req.userId, 'deposit', { amount: credited, currency: cur, crossBorder: req.method === '跨境电汇' });
  pushNotification({
    type: 'wallet',
    title: '入金到账',
    body: '{label}入金 {sym}{amt} 已确认到账，可用资金已更新。', args: { label: w.label, sym: w.symbol, amt: credited.toLocaleString() },
  }, req.userId);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'approve', target: req.userName, targetId: reqId, note: `充值确认到账 ${w.symbol}${credited.toLocaleString()}${toMandate ? `（委托账户 ${req.mandateAccountNo || req.mandateAccountId}）` : ''}${diffNote}${cardVerified ? `；首充加白 ${depositCard.maskedNo}` : ''}` });
  // 闲置资金自动扫入（2026-12-06）：钱到账后立刻按授权扫一次；只对演示账户的 HKD 入金生效。
  const sweep = !toMandate && cur === 'HKD' ? maybeAutoSweepOnDeposit(req.userId) : null;
  Storage.save();
  return { ok: true, cardVerified, sweep: sweep?.ok ? sweep : null };
}

export function rejectDepositRequest(reqId, reason, operator = '') {
  const req = depositRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  req.status = 'rejected';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  req.rejectReason = reason || '未说明原因';
  pushNotification({
    type: 'wallet',
    title: '入金申请未通过',
    body: '您的入金申请未通过审核：{reason}', args: { reason: req.rejectReason },
  }, req.userId);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'reject', target: req.userName, targetId: reqId, note: `充值申请拒绝：${req.rejectReason}` });
  Storage.save();
  return true;
}

// 财务要求补传凭证（异常态：凭证模糊/缺失/金额不符待核实 → requires_evidence，2026-08-19 线下充值异常处理）
export function requestDepositEvidence(reqId, reason, operator = '') {
  const req = depositRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  req.status = 'requires_evidence';
  req.requestEvidenceReason = reason || '请补传清晰的转账凭证';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  pushNotification({
    type: 'wallet',
    title: '入金凭证待补传',
    body: '您的入金申请需补传凭证：{reason}', args: { reason: req.requestEvidenceReason },
  }, req.userId);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'reject', target: req.userName, targetId: reqId, note: `要求补传入金凭证：${req.requestEvidenceReason}` });
  Storage.save();
  return true;
}

// 用户补传凭证（requires_evidence → pending，回到财务核对队列）
export function submitDepositEvidence(reqId, evidence) {
  const req = depositRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'requires_evidence') return false;
  if (!evidence || !evidence.name) return false;
  req.evidence = { ...evidence, preview: makeReceiptSvg({ bank: req.bank, orderNo: req.orderNo, refNo: req.bankRef, amount: req.amount, currency: req.currency, time: req.createdAt }) };
  req.requestEvidenceReason = null;
  req.status = 'pending';
  req.handledAt = null;
  req.handledBy = null;
  pushNotification({
    type: 'wallet',
    title: '凭证已补传',
    body: '入金 {cur} {amt} 凭证已补传，等待财务核对。', args: { cur: req.currency, amt: req.amount.toLocaleString() },
  }, req.userId);
  logAudit({ operator: currentUser.name || '投资人', category: 'fundProduct', action: 'apply', target: '', targetId: req.id, note: `补传入金凭证：${evidence.name}` });
  Storage.save();
  return true;
}

// 提现申请（出金）：前台提交申请 → 后台审核 → 打款
export const withdrawRequests = [
  {
    // 2026-11-04：由「待审核」改为「已打款」——演示数据里三张已验证卡（bc1/bc2/bc14）原本都挂着
    // 在途提现，导致「停用」在演示时永远失败、看起来像功能坏了。把本单落为已打款历史单后：
    // bc1 汇丰闲置（可演示停用成功），bc2 / bc14 仍各有在途单（可演示「有在途不能停用」），两条路径都走得到。
    // HKD 待审核分支由 wr7（跨境 100,000，费率 0.5%）承担。
    id: 'wr1',
    orderNo: genOrderNo('WR', '2026-08-12 10:05:47'),
    userId: 'u1',
    userName: '张三',
    cardId: 'bc1',
    region: 'HK',
    currency: 'HKD',
    amount: 500000,
    feeRate: 0,
    feeAmount: 0,
    netAmount: 500000,
    isCrossBorder: false,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20260812100547001',
    status: 'approved',
    createdAt: '2026-08-12 10:05:47',
    handledAt: '2026-08-12 15:20:00',
    handledBy: '系统管理员',
    rejectReason: null,
  },
  {
    // 2026-11-03 多币种闭环：当前登录账户（u1）的美元提现待处理单，20,000。
    // 美元余额 150,000 - 本单在途 20,000 = 可用 130,000，正好等于美元基金起投额，
    // 所以「USD 出金审核」与「满额申购」两条分支可以同时演示。
    // 收款卡必须是美元白名单卡（bc4 · 中国银行 **** 8901）——出金按币种筛卡，不做跨币种打款。
    id: 'wr5',
    orderNo: genOrderNo('WR', '2026-11-03 11:20:15'),
    userId: 'u1',
    userName: '张三',
    cardId: 'bc2',
    region: 'HK',
    currency: 'USD',
    amount: 20000,
    feeRate: 0,
    feeAmount: 0,
    netAmount: 20000,
    isCrossBorder: false,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20261103112015001',
    status: 'pending',
    createdAt: '2026-11-03 11:20:15',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
  },
  {
    id: 'wr2',
    orderNo: genOrderNo('WR', '2026-08-11 11:22:36'),
    userId: 'u13',
    userName: '吴世昌',
    currency: 'HKD',
    amount: 800000,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20260811112236001',
    status: 'approved',
    createdAt: '2026-08-11 11:22:36',
    handledAt: '2026-08-11 13:40:00',
    handledBy: '系统管理员',
    rejectReason: null,
  },
  {
    id: 'wr3',
    orderNo: genOrderNo('WR', '2026-08-10 09:11:52'),
    userId: 'u17',
    userName: '刘倩',
    currency: 'HKD',
    amount: 2000000,
    method: '银行转账',
    bank: '中国银行（香港）',
    cardNo: '6217 8501 2345 8901',
    bankRef: 'BK20260810091152001',
    status: 'approved',
    createdAt: '2026-08-10 09:11:52',
    handledAt: '2026-08-10 09:45:20',
    handledBy: '系统管理员',
    rejectReason: null,
  },
  {
    id: 'wr4',
    orderNo: genOrderNo('WR', '2026-08-09 15:37:10'),
    userId: 'u25',
    userName: '郑国豪',
    currency: 'HKD',
    amount: 300000,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20260809153710001',
    status: 'rejected',
    createdAt: '2026-08-09 15:37:10',
    handledAt: '2026-08-09 17:00:00',
    handledBy: '系统管理员',
    rejectReason: '收款账户信息不符',
  },
  {
    // 2026-11-04 跨境费率演示：新加坡开户卡（bc14）× HKD 100,000 → 0.5% 手续费 500，净到账 99,500。
    // 本地卡（bc1）费率 0，同一份后台配置下两种口径都能在审核抽屉里看到。
    id: 'wr7',
    orderNo: genOrderNo('WR', '2026-11-04 09:30:00'),
    userId: 'u1',
    userName: '张三',
    cardId: 'bc14',
    region: 'SG',
    currency: 'HKD',
    amount: 100000,
    feeRate: 0.5,
    feeAmount: 500,
    netAmount: 99500,
    isCrossBorder: true,
    method: '跨境电汇',
    bank: '星展银行（新加坡）',
    cardNo: '6222 7701 8890 9012',
    bankRef: 'BK20261104093000001',
    status: 'pending',
    createdAt: '2026-11-04 09:30:00',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
  },
  {
    // 2026-11-04：已撤单种子——撤单是终态，冻结按 pending 派生所以自动释放；
    // 没有这条数据，「已撤销」筛选与用户端撤单结果在演示里永远看不到。
    id: 'wr6',
    orderNo: genOrderNo('WR', '2026-11-01 14:05:00'),
    userId: 'u1',
    userName: '张三',
    cardId: 'bc1',
    region: 'HK',
    currency: 'HKD',
    amount: 60000,
    feeRate: 0,
    feeAmount: 0,
    netAmount: 60000,
    isCrossBorder: false,
    method: '银行转账',
    bank: '汇丰银行',
    cardNo: '6222 0234 5678 4567',
    bankRef: 'BK20261101140500001',
    status: 'cancelled',
    createdAt: '2026-11-01 14:05:00',
    cancelledAt: '2026-11-01 14:20:00',
    handledAt: '2026-11-01 14:20:00',
    handledBy: '张三',
    rejectReason: null,
  },
];

// ========== 出金费用（2026-11-04 会议纪要 + 集团 FR-13） ==========
// 会议纪要：本地出金（如港币）少收/不收，跨境汇款高收；后台可配置固定费率，出金时从金额中扣除；
// 最低出金门槛 HKD 100 / USD 10；费率对用户公示。
// 本地/跨境判定按卡的开户地区：香港 = 本地清算，其他 31 个合资格司法管辖区 = 跨境汇款。
// 集团真实粒度是「汇出行 × 渠道 × 币种」+ 平台/渠道两段费率；原型无银行账户体系，
// 收敛为两档百分比（可配置），通道接入后按集团口径细化。
export const withdrawalFeeConfig = {
  localRate: 0,      // 本地（香港卡）费率 %，0 = 不收（会议纪要「本地可少收或不收」）
  crossRate: 0.5,    // 跨境（31 地区卡）费率 %
  minAmount: { HKD: 100, USD: 10, CNH: 100 }, // 最低出金金额（CNH 为等值 10 USD 取整，待财务确认）
};

// 出金报价：费率 / 手续费 / 净到账 / 是否跨境。费率版本化在单据快照（feeRate/feeAmount），
// 后台改费率只影响新单，在途单按下单时版本计算（集团 FR-13）。
export function getWithdrawQuote(currency, amount, card) {
  const cur = String(currency || '').toUpperCase();
  const isCross = (card?.region || 'HK') !== 'HK';
  const rate = isCross ? Number(withdrawalFeeConfig.crossRate) || 0 : Number(withdrawalFeeConfig.localRate) || 0;
  const num = Number(amount) || 0;
  const fee = Math.round(num * rate) / 100; // rate 是百分数：0.5 → 0.5%
  return { isCross, rate, fee: Math.round(fee * 100) / 100, net: Math.round((num - fee) * 100) / 100 };
}

export function getMinWithdraw(currency) {
  return withdrawalFeeConfig.minAmount[String(currency || '').toUpperCase()] ?? 0;
}

// 后台配置出金费率（ops+ 可见，与汇率配置同级；改费率只影响新单，历史单已快照）
export function updateWithdrawalFeeConfig({ localRate, crossRate, minHKD, minUSD, minCNH }, operator = '') {
  const lr = Number(localRate);
  const cr = Number(crossRate);
  const hk = Number(minHKD);
  const us = Number(minUSD);
  const cn = Number(minCNH);
  if (![lr, cr, hk, us, cn].every(n => Number.isFinite(n) && n >= 0)) return { ok: false, error: '费率与门槛需为不小于 0 的数字' };
  if (lr > 100 || cr > 100) return { ok: false, error: '费率需在 0~100 之间（百分数）' };
  withdrawalFeeConfig.localRate = lr;
  withdrawalFeeConfig.crossRate = cr;
  withdrawalFeeConfig.minAmount = { HKD: hk, USD: us, CNH: cn };
  logAudit({ operator, category: 'config', action: 'update', target: '出金费率配置', targetId: '', note: `本地 ${lr}% / 跨境 ${cr}%；门槛 HKD ${hk} / USD ${us} / CNH ${cn}` });
  Storage.save();
  return { ok: true };
}

// 提现申请（出金）：用户申请 → 后台审核 → 打款（2026-08-19 白名单前置：收款卡须已过白名单验证）
export function submitWithdrawRequest({ currency, amount, method, cardId, bank, cardNo, source = '' }) {
  if (getFreezeState().frozen) return false; // INV-5 凡动必冻：安全冻结期内阻断出金（数据层兜底）
  const key = walletKeyOf(currency) || currency.toLowerCase();
  const w = wallet[key];
  if (!w || !amount || amount <= 0) return false;
  // 可用口径（2026-11-02 口径 B）：余额 - 申购冻结 - 在途提现；本单入队后自身计入在途提现
  if (amount > getAvailableCash(currency)) return false;
  // 最低出金门槛（2026-11-04）：按申请金额校验（不是净到账）
  if (Number(amount) < getMinWithdraw(currency)) return false;
  // 白名单校验：提现收款卡必须是已验证白名单卡
  const card = bankCards.find(c => c.id === cardId);
  if (!card || card.whitelistStatus !== BANK_CARD_STATUS.VERIFIED) return false;
  // 费用从金额内扣（集团 FR-13）：冻结/扣减均为申请全额，净到账 = 全额 - 手续费
  const quote = getWithdrawQuote(currency, amount, card);
  const req = {
    id: `wr${Date.now()}`,
    orderNo: genOrderNo('WR'),
    userId: currentUser.id,
    userName: currentUser.name,
    cardId: card.id,
    region: card.region || 'HK',
    currency,
    amount,
    feeRate: quote.rate,           // 下单时费率快照（后台改费率不回改历史单）
    feeAmount: quote.fee,
    netAmount: quote.net,
    isCrossBorder: quote.isCross,
    method: method || '银行转账',
    bank: card.bank || '',
    cardNo: card.cardNo || '',
    bankRef: `BK${Date.now()}`,   // 外部单号：银行打款参考号（mock 演示值）
    status: 'pending',
    createdAt: formatNow(),
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    source,               // 来源标记（vatp-cashout；空 = 常规出金）
  };
  withdrawRequests.unshift(req);
  pushNotification({
    type: 'wallet',
    title: '提现申请已提交',
    body: '{label}提现 {sym}{amt} 已提交，待平台审核。', args: { label: w.label, sym: w.symbol, amt: amount.toLocaleString() },
  });
  logAudit({ operator: currentUser.name || '投资人', category: 'fundProduct', action: 'apply', target: '', targetId: req.id, note: `提交提现申请 ${w.symbol}${amount.toLocaleString()}` });
  Storage.save();
  return req;
}

export function approveWithdrawRequest(reqId, operator = '') {
  const req = withdrawRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  const key = walletKeyOf(req.currency) || String(req.currency).toLowerCase();
  const w = wallet[key];
  if (!w) return false;
  // 余额校验按单据归属账户：其他客户不看演示账户余额；未建档客户不拦截（mock 无钱包）
  const owner = walletOwnerView(req.userId);
  const ownerBalance = owner.self ? w.balance : (owner.tracked ? (owner.account?.[key] ?? 0) : null);
  // 审批校验基数 = 余额 - 申购冻结（2026-11-02 口径 B）：本单金额提交时已冻结、通过即「冻结转实扣」，
  // 不得再减在途提现（双计会错杀手头钱足够的单）。通过后 余额' = 余额 - amount、在途' = 在途 - amount。
  const ownerFundFrozen = getFundFrozen(req.userId, req.currency);
  if (ownerBalance !== null && req.amount > ownerBalance - ownerFundFrozen) {
    req.status = 'rejected';
    req.rejectReason = '可用余额不足';
    req.handledAt = formatNow();
    req.handledBy = '运营后台';
    // 自动拒绝同样通知 + 留痕（2026-11-02 修复：此前静默，用户与审计均无感知）
    pushNotification({
      type: 'wallet',
      title: '提现申请未通过',
      body: '您的提现申请未通过审核：{reason}', args: { reason: req.rejectReason },
    }, req.userId);
    logAudit({ operator: '运营后台', category: 'fundProduct', action: 'reject', target: req.userName, targetId: reqId, note: '提现打款失败自动拒绝：打款时可用余额不足' });
    Storage.save();
    return false;
  }
  const moved = applyWalletDelta(req.userId, req.currency, -req.amount);
  if (!moved.ok) return false;
  if (moved.self) updateLatestTotal(-toHkd(req.currency, req.amount));
  if (moved.self) {
    transactions.unshift({
      id: `t${Date.now()}`,
      orderNo: genOrderNo('TX'),
      type: 'withdraw',
      amount: req.amount,
      feeAmount: req.feeAmount || 0,
      netAmount: req.netAmount != null ? req.netAmount : req.amount,
      currency: req.currency,
      status: 'completed',
      createdAt: formatNow(),
      method: req.method,
      reference: `REF${Date.now()}`,
      reqId: req.id, // 用户侧资金明细的流水行凭此回链申请详情（已打款单据详情入口）
    });
  }
  req.status = 'approved';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  // T10 异常检测：出金事件触发（R006 入出金倒挂）
  runAnomalyDetection(req.userId, 'withdraw', { amount: req.amount, date: formatNow() });
  pushNotification({
    type: 'wallet',
    title: '提现成功',
    body: '{label}提现 {sym}{amt} 已处理，手续费 {sym2}{fee}，实际到账 {sym3}{net}，1-2 个工作日到账。', args: { label: w.label, sym: w.symbol, amt: req.amount.toLocaleString(), sym2: w.symbol, fee: formatExactAmount(req.feeAmount || 0), sym3: w.symbol, net: formatExactAmount(req.netAmount != null ? req.netAmount : req.amount) },
  }, req.userId);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'approve', target: req.userName, targetId: reqId, note: `提现打款 ${w.symbol}${req.amount.toLocaleString()}（手续费 ${w.symbol}${formatExactAmount(req.feeAmount || 0)}）` });
  Storage.save();
  return true;
}

export function rejectWithdrawRequest(reqId, reason, operator = '') {
  const req = withdrawRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  req.status = 'rejected';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  req.rejectReason = reason || '未说明原因';
  pushNotification({
    type: 'wallet',
    title: '提现申请未通过',
    body: '您的提现申请未通过审核：{reason}', args: { reason: req.rejectReason },
  }, req.userId);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'reject', target: req.userName, targetId: reqId, note: `提现申请拒绝：${req.rejectReason}` });
  Storage.save();
  return true;
}

// 用户撤销出金（2026-11-04 · 集团 FR-05「审批通过前可撤单」）：
// 仅本人、仅 pending；终态 cancelled 释放全部冻结（冻结按 pending 实时派生，无需手工释放）。
// 守恒：撤销前后总资产不变（本单从未实扣）。
export function cancelWithdrawRequest(reqId) {
  const req = withdrawRequests.find(r => r.id === reqId);
  if (!req || req.userId !== currentUser.id) return false;
  if (req.status !== 'pending') return false;
  req.status = 'cancelled';
  req.cancelledAt = formatNow();
  req.handledAt = formatNow();
  req.handledBy = currentUser.name || '投资人';
  pushNotification({
    type: 'wallet',
    title: '提现申请已撤销',
    body: '{cur} {amt} 提现申请已撤销，冻结金额已释放。', args: { cur: req.currency, amt: formatExactAmount(req.amount) },
  }, req.userId);
  logAudit({ operator: currentUser.name || '投资人', category: 'fundProduct', action: 'cancel', target: req.userName, targetId: reqId, note: `用户撤销提现申请 ${req.currency} ${formatExactAmount(req.amount)}` });
  Storage.save();
  return true;
}

// ========== 换汇申请（2026-08-19 老板确认：换汇由人工在银行内处理，不对客承诺时效与汇率） ==========
// 流程：用户提交申请（记录参考汇率）→ 后台确认银行换汇完成（按实际成交汇率上账）
// 提交时冻结卖出金额；处理完成解冻并划转；拒绝则解冻
// 换汇申请（2026-12-08 补演示样例，替换 10-29 的空数组）
//
// 换汇是「提交申请（占用卖出额）→ 银行人工成交 → 按实际成交汇率上账 / 驳回」三段链路，
// 样例必须三段都在，且已完成的卖出额 × 实际汇率 = 到账额，才谈得上对账。
// 列表归并规则是互斥的（Transactions.jsx）：未成功的申请单走申请形态、已完成的走 transactions 流水形态，
// 所以 fx2 另配了一条 t24 流水（reqId 回链），否则「换汇」筛选里的「已完成」永远不出现。
// 日期用相对偏移：近 7 天筛出 1 条、近 30 天 3 条；处理中那笔只做「可用 → 冻结」的状态搬移，现金总额不变。
export const exchangeRequests = [
  {
    // 处理中：占用 HKD 可用余额 30 万（资金页「冻结」同步 +30 万，总额不变）；
    // 同时是后台「资金审核 → 换汇审核」队列里唯一一条待处理单。
    id: 'fx1',
    orderNo: genOrderNo('ER', `${seedShiftDate(-2)} 10:24:00`),
    kind: 'exchange',
    userId: 'u1',
    userName: '张三',
    fromCurrency: 'HKD',
    toCurrency: 'USD',
    amount: 300000,
    refRate: 0.128,
    expectedAmount: 38400,
    actualRate: null,
    actualAmount: null,
    bankRef: null,
    status: 'pending',
    createdAt: `${seedShiftDate(-2)} 10:24:00`,
    handledAt: null,
    handledBy: null,
    rejectReason: null,
  },
  {
    // 已完成：参考汇率与实际成交汇率故意不同（7.81 → 7.805），演示「估算仅供参考」这一层；
    // 对应流水 t24，列表行点进本详情可核实际汇率、实际到账与银行参考号。
    id: 'fx2',
    orderNo: genOrderNo('ER', `${seedShiftDate(-9)} 15:42:18`),
    kind: 'exchange',
    userId: 'u1',
    userName: '张三',
    fromCurrency: 'USD',
    toCurrency: 'HKD',
    amount: 20000,
    refRate: 7.81,
    expectedAmount: 156200,
    actualRate: 7.805,
    actualAmount: 156100,
    bankRef: `FX${String(seedShiftDate(-9)).replace(/-/g, '')}171005`,
    status: 'approved',
    createdAt: `${seedShiftDate(-9)} 15:42:18`,
    handledAt: `${seedShiftDate(-9)} 17:10:05`,
    handledBy: '系統管理員',
    rejectReason: null,
  },
  {
    // 未通过：驳回即释放占用，不产生资金腿；原因直接上屏，种子里写繁體。
    id: 'fx3',
    orderNo: genOrderNo('ER', `${seedShiftDate(-18)} 09:12:40`),
    kind: 'exchange',
    userId: 'u1',
    userName: '张三',
    fromCurrency: 'CNH',
    toCurrency: 'HKD',
    amount: 50000,
    refRate: 1.07,
    expectedAmount: 53500,
    actualRate: null,
    actualAmount: null,
    bankRef: null,
    status: 'rejected',
    createdAt: `${seedShiftDate(-18)} 09:12:40`,
    handledAt: `${seedShiftDate(-17)} 10:05:00`,
    handledBy: '系統管理員',
    rejectReason: '銀行當日未能完成兌換，請重新提交',
  },
];

// 提交换汇申请：校验卖出可用余额（2026-12-06 接回；冻结由 exchangeRequests 派生，不落 wallet.frozen）
export function submitExchangeRequest({ from, to, amount }) {
  const fk = walletKeyOf(from) || String(from).toLowerCase();
  const tk = walletKeyOf(to) || String(to).toLowerCase();
  const wf = wallet[fk];
  const rate = exchangeRates[`${fk}-${tk}`];
  if (!wf || !rate || !amount || amount <= 0) return false;
  // 与资金页同口径：余额 − 申购冻结 − 在途提现 − 在途换汇。已在途的换汇不能再卖一次。
  if (amount > getAvailableCash(from)) return false;
  const expected = Math.round(amount * rate.rate * 100) / 100;
  const req = {
    id: `er${Date.now()}`,
    orderNo: genOrderNo('ER'),
    kind: 'exchange',
    userId: currentUser.id,
    userName: currentUser.name,
    fromCurrency: from.toUpperCase(),
    toCurrency: to.toUpperCase(),
    amount,
    refRate: rate.rate,
    expectedAmount: expected,
    actualRate: null,
    actualAmount: null,
    bankRef: null,
    status: 'pending',
    createdAt: formatNow(),
    handledAt: null,
    handledBy: null,
    rejectReason: null,
  };
  exchangeRequests.unshift(req);
  pushNotification({
    type: 'wallet',
    title: '换汇申请已提交',
    body: '{from} {amt} → {to} 换汇申请已提交，由人工在银行内处理，以实际成交汇率上账。', args: { from: from.toUpperCase(), amt: amount.toLocaleString(), to: to.toUpperCase() },
  });
  logAudit({ operator: currentUser.name || '投资人', category: 'fundProduct', action: 'apply', target: '', targetId: req.id, note: `提交换汇申请 ${from.toUpperCase()} ${amount.toLocaleString()} → ${to.toUpperCase()}` });
  Storage.save();
  return true;
}

// 后台确认银行换汇完成：按实际成交汇率上账（from 解冻扣减、to 增加）+ 交易记录 + 通知
export function approveExchangeRequest(reqId, { actualRate, bankRef }, operator = '') {
  const req = exchangeRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  const rate = Number(actualRate);
  if (!Number.isFinite(rate) || rate <= 0) return false;
  const fk = walletKeyOf(req.fromCurrency) || String(req.fromCurrency).toLowerCase();
  const tk = walletKeyOf(req.toCurrency) || String(req.toCurrency).toLowerCase();
  const wf = wallet[fk];
  const wt = wallet[tk];
  if (!wf || !wt) return false;
  // 处理时二次校验：可用余额足够（冻结仅防重复动用，不锁余额）
  if (req.amount > wf.balance) {
    req.status = 'rejected';
    req.rejectReason = '卖出币种余额不足，请重新申请';
    req.handledAt = formatNow();
    req.handledBy = operator || '运营后台';
    Storage.save();
    return false;
  }
  const actual = Math.round(req.amount * rate * 100) / 100;
  const ref = bankRef || `FX${Date.now()}`;
  req.actualRate = rate;
  req.actualAmount = actual;
  req.bankRef = ref;
  req.status = 'approved';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  // 资金划转
  wf.balance -= req.amount;
  wt.balance += actual;
  if (currentUser.account[fk] !== undefined) currentUser.account[fk] = wf.balance;
  if (currentUser.account[tk] !== undefined) currentUser.account[tk] = wt.balance;
  updateLatestTotal(-toHkd(req.fromCurrency, req.amount) + toHkd(req.toCurrency, actual));
  transactions.unshift({
    id: `t${Date.now()}`,
    orderNo: genOrderNo('TX'),
    type: 'exchange',
    amount: actual,
    currency: req.toCurrency,
    status: 'completed',
    createdAt: formatNow(),
    method: `${req.fromCurrency}→${req.toCurrency}`,
    reference: ref,
    // 2026-12-08：回链申请单——资金明细的已完成行据此进「换汇申请详情」，
    // 否则会落到只认充值/提现的交易详情页，看不到实际成交汇率与银行参考号。
    reqId: req.id,
  });
  pushNotification({
    type: 'wallet',
    title: '换汇已完成',
    body: '{from} {amt} → {to} {actual} 已按银行实际成交汇率上账。', args: { from: req.fromCurrency, amt: req.amount.toLocaleString(), to: req.toCurrency, actual: actual.toLocaleString() },
  });
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'approve', target: req.userName, targetId: reqId, note: `换汇完成：${req.fromCurrency} ${req.amount.toLocaleString()} → ${req.toCurrency} ${actual.toLocaleString()}（汇率 ${rate}）` });
  Storage.save();
  return true;
}

export function rejectExchangeRequest(reqId, reason, operator = '') {
  const req = exchangeRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  // 2026-12-06：冻结由 exchangeRequests 派生，状态改成 rejected 即自动释放，无需解冻动作。
  req.status = 'rejected';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  req.rejectReason = reason || '未说明原因';
  pushNotification({
    type: 'wallet',
    title: '换汇申请未通过',
    body: '您的换汇申请未通过：{reason}', args: { reason: req.rejectReason },
  });
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'reject', target: req.userName, targetId: reqId, note: `换汇申请拒绝：${req.rejectReason}` });
  Storage.save();
  return true;
}

// ========== 银行户口白名单验证（2026-08-19 老板确认：≥1万 HKD 或等值 USD 转账白名单前置） ==========
// 用户向平台收款账户转账验证款（附言标记）→ 财务核对到账 → 户口置白名单（验证款计入可用余额）
// ========== 银行户口管理（2026-11-04 重构：四态 + 首充加白） ==========
// 链路：添加户口（账户类型仅个人 + 开户地区 + 开户证明）→ 立即生效（待验证）→
//       用该户口充值 ≥1万 HKD 等值 → 财务确认到账时自动加白。上限已取消（2026-12-14）。
// 独立白名单验证单已下线：验证款就是充值款（见 submitDepositRequest / approveDepositRequest）。

// 添加银行户口：数据层单口（冻结兜底 + 归属当前用户 + 三条校验 + 快照提交）
// 校验：①仅个人单名账户（联名拒绝）②开户地区在 SFC 合资格名单（含香港）
//       ③开户证明必传
export function addBankCard({ bank, branch, holder, cardNo, type, currency, accountType, region, proofImage } = {}) {
  if (getFreezeState().frozen) return { ok: false, error: '安全冻结生效中，暂不能变更出金账户' };
  const digits = String(cardNo || '').replace(/\D/g, '');
  if (!bank || !holder || digits.length < 8) return { ok: false, error: '请填写有效的户口信息' };
  if (accountType !== 'personal') return { ok: false, error: '仅接受个人单名账户，联名账户不支持' };
  if (!JURISDICTION_CODES.has(region)) return { ok: false, error: '开户国家/地区不在合资格名单内' };
  if (!proofImage) return { ok: false, error: '请上传开户证明（月结单或开户文件）' };
  const cur = String(currency || 'HKD').toUpperCase();
  // 同一个户口不允许重复绑定（2026-11-04）：重复户口会把同一笔钱记到两个户口上，
  // 后台按卡核对首充时无法判断该给哪张加白。已拒绝的卡仍算占用，需先移除。
  if (bankCards.some(c => c.userId === currentUser.id && String(c.cardNo || '').replace(/\D/g, '') === digits)) {
    return { ok: false, error: '这个户口已添加过，请勿重复提交' };
  }
  bankCards.push({
    id: `bc${Date.now()}`,
    userId: currentUser.id,
    bank,
    branch: branch || '香港',
    holder,
    maskedNo: `**** ${digits.slice(-4)}`,
    cardNo: String(cardNo).trim(),
    type: type || (region === 'HK' ? '香港账户' : '海外账户'),
    accountType: 'personal',
    region,
    proofImage,
    currency: cur,
    whitelistStatus: BANK_CARD_STATUS.UNVERIFIED,
    verifiedAt: null,
    verifiedAmount: null,
  });
  pushNotification({
    type: 'wallet',
    title: '银行户口已添加',
    body: '{bank}（**** {digits}）已生效，可直接用于充值打款。用该户口充值 ≥1万 HKD 等值并在平台登记，财务确认到账后即加入白名单。', args: { bank, digits: digits.slice(-4) },
  });
  logAudit({ operator: currentUser.name || '投资人', category: 'fundProduct', action: 'apply', target: '银行户口', targetId: '', note: `添加银行户口：${bank}（**** ${digits.slice(-4)}）· ${region} · ${cur}` });
  Storage.save();
  return { ok: true };
}

// 后台风控停用 / 恢复（2026-11-09 定版）：加白由首充核销自动完成，后台不再有「审核通过」动作，
// 唯一人工动作 = 风控停用（涉案/冒用/资料造假）与误停用恢复，责任角色为合规 / 运营。
// 停用保留户口与历史数据（用户需移除后重新添加并重新首充）；suspendedFrom 记录停用前状态用于恢复。
export function suspendBankCard(cardId, operator = '', reason = '') {
  const card = bankCards.find(c => c.id === cardId);
  if (!card || card.whitelistStatus === BANK_CARD_STATUS.SUSPENDED) return { ok: false, error: '户口不存在或已停用' };
  if (!String(reason || '').trim()) return { ok: false, error: '请填写停用原因' };
  card.suspendedFrom = card.whitelistStatus;   // verified | unverified（恢复时还原）
  card.whitelistStatus = BANK_CARD_STATUS.SUSPENDED;
  card.suspendedAt = formatNow();
  card.suspendedBy = operator || '运营后台';
  card.reviewReason = String(reason).trim();   // 沿用 reviewReason 存停用原因（不搬字段，减少迁移风险）
  pushNotification({
    type: 'wallet',
    title: '银行户口已停用',
    body: '{bank}（{no}）已被停用：{reason}。该户口不可用于出入金；如需继续使用，请移除后重新添加本人银行户口并完成首充验证。',
    args: { bank: card.bank, no: card.maskedNo, reason: card.reviewReason },
  }, card.userId);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'reject', target: card.holder, targetId: card.id, note: `风控停用银行户口：${card.reviewReason}` });
  Storage.save();
  return { ok: true };
}

export function restoreBankCard(cardId, operator = '', reason = '') {
  const card = bankCards.find(c => c.id === cardId);
  if (!card || card.whitelistStatus !== BANK_CARD_STATUS.SUSPENDED) return { ok: false, error: '户口不存在或未停用' };
  if (!String(reason || '').trim()) return { ok: false, error: '请填写恢复原因' };
  card.whitelistStatus = card.suspendedFrom === BANK_CARD_STATUS.VERIFIED
    ? BANK_CARD_STATUS.VERIFIED
    : BANK_CARD_STATUS.UNVERIFIED;
  card.restoredAt = formatNow();
  card.restoredBy = operator || '运营后台';
  pushNotification({
    type: 'wallet',
    title: '银行户口已恢复',
    body: '{bank}（{no}）已恢复使用（{reason}）。',
    args: { bank: card.bank, no: card.maskedNo, reason: String(reason).trim() },
  }, card.userId);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'update', target: card.holder, targetId: card.id, note: `恢复银行户口：${String(reason).trim()}` });
  Storage.save();
  return { ok: true };
}

// 移除银行户口（2026-11-05 起唯一的下卡动作：INV-5「删」冻结期数据层兜底；有在途出金的卡不可移除）
// 移除 = 从用户银行户口列表移除，历史单据仍保留户口号码快照（后台可查）。
// 重新添加同一个户口需要重新首充加白（无需再走人工审核，2026-11-09 起）。
export function removeBankCard(cardId) {
  if (getFreezeState().frozen) return { ok: false, error: '安全冻结生效中，暂不能变更出金账户' };
  const idx = bankCards.findIndex(c => c.id === cardId && c.userId === currentUser.id);
  if (idx < 0) return { ok: false, error: '户口不存在' };
  const pendingW = countPendingWithdrawOnCard(bankCards[idx]);
  if (pendingW > 0) return { ok: false, error: `该户口有 ${pendingW} 笔在途提现，打款完成后再移除` };
  const card = bankCards[idx];
  bankCards.splice(idx, 1);
  logAudit({ operator: currentUser.name || '投资人', category: 'fundProduct', action: 'update', target: '银行户口', targetId: card.id, note: `移除银行户口：${card.bank} ${card.maskedNo}` });
  Storage.save();
  return { ok: true };
}

// ========== KYC 第 4 步：银行转账认证（2026-11-04 · 集团《个人KYC-银行转账认证》） ==========
// 交易所口径：KYC 末步用本人借记账户首充 ≥1万 HKD → 首充卡自动加白，开户完成即可出入金。
// 原型实现：创建首个户口（审核直通——KYC 材料已背书，等同集团「人工审核」校验方式）→ 创建首充单
// （待财务确认到账）→ 提交 KYC 进入审核。财务确认首充时走 approveDepositRequest 的自动加白。
export function submitKycBankTransfer({ currency, accountType, region, bank, cardNo, proofImage, amount, evidence, refNo, transferDate } = {}) {
  if (getFreezeState().frozen) return { ok: false, error: '安全冻结生效中' };
  const cur = String(currency || 'HKD').toUpperCase();
  if (!['HKD', 'USD'].includes(cur)) return { ok: false, error: '首充币种仅支持 HKD / USD' };
  const regionCode = accountType === 'overseas' ? region : 'HK';
  if (!JURISDICTION_CODES.has(regionCode)) return { ok: false, error: '开户国家/地区不在合资格名单内' };
  if (!proofImage) return { ok: false, error: '请上传开户证明（月结单或开户文件）' };
  const digits = String(cardNo || '').replace(/\D/g, '');
  if (digits.length < 8) return { ok: false, error: '请输入有效的户口号码' };
  const num = Number(amount) || 0;
  if (num <= 0) return { ok: false, error: '请输入首充金额' };
  if (toHkd(cur, num) < CARD_VERIFY_THRESHOLD_HKD) {
    return { ok: false, error: '首充需 ≥1万 HKD 或等值美元' };
  }
  const card = {
    id: `bc${Date.now()}`,
    userId: currentUser.id,
    bank: bank || '汇丰银行',
    branch: regionCode === 'HK' ? '香港' : jurisdictionLabel(regionCode),
    holder: currentUser.name || '—',
    maskedNo: `**** ${digits.slice(-4)}`,
    cardNo: String(cardNo).trim(),
    type: regionCode === 'HK' ? '香港账户' : '海外账户',
    accountType: 'personal',
    region: regionCode,
    proofImage,
    currency: cur,
    whitelistStatus: BANK_CARD_STATUS.UNVERIFIED,
    firstCard: true,
    verifiedAt: null,
    verifiedAmount: null,
  };
  bankCards.push(card);
  const ok = submitDepositRequest({
    currency: cur,
    amount: num,
    method: '银行转账',
    cardId: card.id,
    bank: card.bank,
    cardNo: card.cardNo,
    evidence: evidence || { name: 'KYC 首充声明', size: '—', uploadedAt: '' },
    refNo,
    transferDate,
  });
  if (!ok) {
    bankCards.splice(bankCards.findIndex(c => c.id === card.id), 1);
    return { ok: false, error: '首充登记提交失败' };
  }
  // 标记 KYC 第 4 步完成（KYCSubmitted 页据此展示开户进度）
  if (currentUser.kyc_profile) {
    currentUser.kyc_profile.bankTransferSubmitted = true;
    currentUser.kyc_profile.firstCardId = card.id;
  }
  const submitted = submitKyc();
  if (!submitted) return { ok: false, error: 'KYC 提交失败（可能已在审核中）' };
  Storage.save();
  return { ok: true, cardId: card.id };
}

// 退出申请（持仓）：前台提交申请 → 后台审批 → 回款
// ========== 持仓退出 · 事件驱动分配（2026-08-21 重构）==========
// 第一性原理：PE 封闭式运作，LP 不存在"随时赎回"——份额变现的唯一路径是 GP/运营主导的退出事件
// （并购 / IPO 减持 / 股权回购 / 清算分配），LP 从"申请方"变为"确认方"。
// 状态机：announced(已公告·待投资人确认收款明细) → paying(打款中·LP已确认) → completed(已到账)
// 定价：运营录入每份对价；每份成本恒为 8000（shares=floor(amount/8000) 的既定事实），
//       收益 = max(0, 对价−8000)，Carry = 收益 × carryRate（缺省 20%），净回款 = 对价 − Carry。
const EXIT_COST_PER_SHARE = 8000;

export const EXIT_TYPE_META = {
  trade_sale: { label: '并购退出' },
  ipo: { label: 'IPO 减持' },
  buyback: { label: '股权回购' },
  liquidation: { label: '清算分配' },
};

// 盈亏拆分计算（本金 / 毛收益 / Carry / 净回款）
export function calcExitSplit(pricePerShare, shares, carryRate = '20%') {
  const gainPerShare = Math.max(0, pricePerShare - EXIT_COST_PER_SHARE);
  const rate = parseFloat(carryRate) / 100 || 0;
  const carryPerShare = gainPerShare * rate;
  return {
    costAmount: EXIT_COST_PER_SHARE * shares,
    grossAmount: pricePerShare * shares,
    gainAmount: gainPerShare * shares,
    carryAmount: Math.round(carryPerShare * shares),
    netAmount: Math.round((pricePerShare - carryPerShare) * shares),
  };
}

export const exitEvents = [
  {
    id: 'ee0', // 历史已完成事件（列表归档展示；对应持仓早已退出清空）
    orderNo: genOrderNo('EXT', '2026-06-30 10:20:00'),
    projectId: null,
    projectName: 'Aurora FinTech',
    exitType: 'ipo',
    pricePerShare: 9000,
    totalShares: 400,
    grossAmount: 3600000,
    costAmount: 3200000,    // 8000 × 400
    gainAmount: 400000,     // (9000−8000) × 400
    carryRate: '20%',
    carryAmount: 80000,     // 40万 × 20%
    netAmount: 3520000,     // 360万 − 8万
    currency: 'HKD',
    status: 'completed',
    createdAt: '2026-06-30 10:20:00',
    confirmedAt: '2026-07-02 09:15:00',
    completedAt: '2026-07-09 14:30:00',
    handledBy: '王慧敏',
  },
  {
    id: 'ee1', // 进行中：DeepSeek 并购退出，待张三确认收款明细
    orderNo: genOrderNo('EXT', '2026-08-19 15:40:00'),
    projectId: 'p4',
    projectName: 'DeepSeek',
    exitType: 'trade_sale',
    pricePerShare: 9600,
    totalShares: 375,
    grossAmount: 3600000,   // 9600 × 375
    costAmount: 3000000,    // 8000 × 375
    gainAmount: 600000,     // (9600−8000) × 375
    carryRate: '20%',
    carryAmount: 120000,    // 60万 × 20%
    netAmount: 3480000,     // 360万 − 12万
    currency: 'HKD',
    status: 'announced',
    createdAt: '2026-08-19 15:40:00',
    confirmedAt: null,
    completedAt: null,
    handledBy: '王慧敏',
  },
];

// 运营发起退出分配（GP 主导；项目下全部持仓一次性纳入分配）
export function createExitEvent({ projectId, exitType, pricePerShare }, operator = '') {
  const project = getProjectById(projectId);
  const hlds = holdings.filter(h => h.projectId === projectId);
  if (!project || hlds.length === 0) return { ok: false, error: '该项目暂无持仓，无法发起退出分配' };
  const price = Number(pricePerShare);
  if (!Number.isFinite(price) || price <= 0) return { ok: false, error: '请填写有效的每份退出对价' };
  if (!EXIT_TYPE_META[exitType]) return { ok: false, error: '请选择退出方式' };
  const totalShares = hlds.reduce((s, h) => s + h.shares, 0);
  const carryRate = '20%';
  const split = calcExitSplit(price, totalShares, carryRate);
  const ev = {
    id: `ee${Date.now()}`,
    orderNo: genOrderNo('EXT'),
    projectId,
    projectName: project.title,
    exitType,
    pricePerShare: price,
    totalShares,
    grossAmount: split.grossAmount,
    costAmount: split.costAmount,
    gainAmount: split.gainAmount,
    carryRate,
    carryAmount: split.carryAmount,
    netAmount: split.netAmount,
    currency: 'HKD',
    status: 'announced',
    createdAt: formatNow(),
    confirmedAt: null,
    completedAt: null,
    handledBy: operator || '运营后台',
  };
  exitEvents.unshift(ev);
  pushNotification({
    type: 'wallet',
    title: '退出分配公告',
    body: '{fund} 发起{exitType}：每份对价 HK${price}，预计净回款 HK${net}（已计提 Carry {carry}），请在持仓页确认收款明细。', args: { fund: ev.projectName, exitType: EXIT_TYPE_META[exitType].label, price: formatExactAmount(price, 'HKD'), net: formatExactAmount(split.netAmount, 'HKD'), carry: carryRate },
  });
  logAudit({ operator: operator || '运营后台', category: 'exit', action: 'announce', target: ev.projectName, targetId: ev.id, note: `发起${EXIT_TYPE_META[exitType].label}：每份 HK$ ${formatExactAmount(price, 'HKD')} × ${totalShares} 份，净回款 HK$ ${formatExactAmount(split.netAmount, 'HKD')}（Carry ${carryRate}）` });
  Storage.save();
  return { ok: true, event: ev };
}

// 投资人确认收款明细（announced → paying；打款时效文案挂载点）
// 2026-12-06 投后闭环：返回值统一为 { ok, error }——此前 return false，调用方拿不到原因。
export function confirmExitEvent(eventId) {
  const ev = exitEvents.find(e => e.id === eventId);
  if (!ev) return { ok: false, error: '退出事件不存在' };
  if (ev.status === 'paying') return { ok: false, error: '收款明细已确认，等待平台打款' };
  if (ev.status !== 'announced') return { ok: false, error: '该退出分配已完成' };
  // 本人持有校验（mock 单用户视角：holdings 即 currentUser 持仓）
  if (!holdings.some(h => h.projectId === ev.projectId)) return { ok: false, error: '您在该项目没有持仓' };
  ev.status = 'paying';
  ev.confirmedAt = formatNow();
  pushNotification({
    type: 'wallet',
    title: '退出分配已确认',
    body: '{fund} {exitType}收款明细已确认，平台将发起打款，预计 5-10 个工作日到账。', args: { fund: ev.projectName, exitType: EXIT_TYPE_META[ev.exitType].label },
  });
  logAudit({ operator: currentUser.name || '投资人', category: 'exit', action: 'confirm', target: ev.projectName, targetId: ev.id, note: `确认收款明细（净回款 HK$ ${formatExactAmount(ev.netAmount, 'HKD')}）` });
  Storage.save();
  return { ok: true, event: ev };
}

// 运营确认到账并完成分配（paying → completed；回款 + 持仓移除 + 交易留痕 + 清算收尾联动）
// 2026-12-06 投后闭环：完成退出会移除持仓，故先卡「该项目尚有未发放分红」——
// 一旦持仓被删，pending 分红记录再没有可入账的持有人，等于永久挂在「待发放」。
export function completeExitEvent(eventId, operator = '') {
  const ev = exitEvents.find(e => e.id === eventId);
  if (!ev) return { ok: false, error: '退出事件不存在' };
  if (ev.status !== 'paying') {
    return { ok: false, error: ev.status === 'announced' ? '客户尚未确认收款明细' : '该退出分配已完成' };
  }
  const hlds = holdings.filter(h => h.projectId === ev.projectId);
  if (hlds.length === 0) return { ok: false, error: '该项目已无持仓，无法完成分配' };
  const pendingDiv = dividendRecords.filter(r => r.projectId === ev.projectId && r.status !== 'paid');
  if (pendingDiv.length) {
    return { ok: false, error: `该项目还有 ${pendingDiv.length} 笔分红未发放，请先结清分红再完成退出（退出会移除持仓）` };
  }
  let paidTotal = 0;
  let selfPaid = 0;
  hlds.forEach(h => {
    // 按登记册逐户结算（mock 仅当前用户有持仓；真实后端按项目登记册分发各持有人）
    const split = calcExitSplit(ev.pricePerShare, h.shares, ev.carryRate);
    paidTotal += split.netAmount;
    // 2026-12-06：钱按持有人分流（applyWalletDelta 护栏）——原先所有持仓一律写演示账户钱包，
    // 多客户演示时会把别人的退出款加进 u1。
    const self = h.userId === currentUser.id || !h.userId;
    if (self) selfPaid += split.netAmount;
    applyWalletDelta(h.userId, 'HKD', split.netAmount);
    if (!self) return;
    transactions.unshift({
      id: `t${Date.now()}-${h.id}`,
      orderNo: genOrderNo('TX'),
      type: 'exit',
      amount: split.netAmount,
      currency: h.currency || 'HKD',
      status: 'completed',
      createdAt: formatNow(),
      projectName: ev.projectName,
      method: `${EXIT_TYPE_META[ev.exitType].label} · 份额分配`,
      reference: ev.orderNo,
      note: `本金 HK$ ${formatExactAmount(split.costAmount, 'HKD')} · 收益 HK$ ${formatExactAmount(split.gainAmount, 'HKD')} · Carry(${ev.carryRate}) −HK$ ${formatExactAmount(split.carryAmount, 'HKD')}`,
    });
  });
  if (selfPaid) updateLatestTotal(selfPaid);
  for (let i = holdings.length - 1; i >= 0; i--) {
    if (holdings[i].projectId === ev.projectId) holdings.splice(i, 1);
  }
  ev.status = 'completed';
  ev.completedAt = formatNow();
  ev.handledBy = operator || '运营后台';
  pushNotification({
    type: 'wallet',
    title: '退出分配已完成',
    body: '{fund} 退出分配已完成，净回款 HK${amt} 已到账（本金及收益明细见交易记录）。', args: { fund: ev.projectName, amt: formatExactAmount(paidTotal, 'HKD') },
  });
  logAudit({ operator: operator || '运营后台', category: 'exit', action: 'complete', target: ev.projectName, targetId: ev.id, note: `确认到账并完成分配，净回款 HK$ ${formatExactAmount(paidTotal, 'HKD')}（含 Carry 计提 HK$ ${formatExactAmount(ev.carryAmount, 'HKD')}）` });
  Storage.save();
  return { ok: true, event: ev, paidTotal, selfPaid };
}

// ========== 投后分红（2026-08-14 · 项目盈利分配：平台发起 → 按份额分配 → 审批发放回流账户） ==========
// 2026-10-22 RO 整改：分红粒度由 SPV 改为项目（去 SPV 概念）
// mock 单用户简化：发放对象 = currentUser 在该项目的持仓份额（接后端由真实账户体系按份额入账）
// ⚠ 2026-12-06 起本表与下面三个函数已废弃（全站零引用）：前台读的是 dividendRecords，
//    新链路见文件末尾 issueProjectDividend / payDividendRecord。保留仅为历史数据与审计引用，勿再接。
export const dividendRequests = [
  {
    id: 'dv1',
    orderNo: genOrderNo('DIV', '2026-08-13 10:00:00'),
    projectId: null,
    projectName: 'DeepSeek',
    perShare: 1000,        // 每份分红金额（HKD）
    currency: 'HKD',
    status: 'pending',
    createdAt: '2026-08-13 10:00:00',
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    bankRef: 'BK20260813100000001',
  },
];

export function submitDividendRequest({ projectId, perShare, currency = 'HKD' }, operator = '') {
  const per = Number(perShare);
  if (!projectId || !per || per <= 0) return false;
  const projectName = holdings.find(h => h.projectId === projectId)?.projectName || projectId;
  const req = {
    id: `dv${Date.now()}`,
    orderNo: genOrderNo('DIV'),
    projectId,
    projectName,
    perShare: per,
    currency,
    status: 'pending',
    createdAt: formatNow(),
    handledAt: null,
    handledBy: null,
    rejectReason: null,
    bankRef: `BK${Date.now()}`,   // 外部单号：分红发放银行参考号（mock 演示值）
  };
  dividendRequests.unshift(req);
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'apply', target: projectName, targetId: req.id, note: `发起分红（每份 HK$ ${per.toLocaleString()}）` });
  Storage.save();
  return true;
}

// 该项目当前可分配总额 = perShare × 该项目全部持仓份额
export function getDividendTotal(req) {
  const shares = holdings.filter(h => h.projectId === req.projectId).reduce((s, h) => s + (h.shares || 0), 0);
  return (req.perShare || 0) * shares;
}

export function approveDividendRequest(reqId, operator = '') {
  const req = dividendRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  // 发放 = 按份额回流投资人资金账户（mock 单用户：currentUser 在该项目的持仓应得；接后端按真实账户体系逐投资人入账）
  const holders = holdings.filter(h => h.projectId === req.projectId);
  if (!holders.length) return false;
  const due = holders.reduce((s, h) => s + (h.shares || 0), 0) * req.perShare;
  req.status = 'approved';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  const w = wallet.hkd;
  w.balance += due;
  currentUser.account.hkd = w.balance;
  updateLatestTotal(due);
  holders.forEach(h => { h.dividendReceived = (h.dividendReceived || 0) + h.shares * req.perShare; });
  transactions.unshift({
    id: `t${Date.now()}`,
    orderNo: genOrderNo('TX'),
    type: 'dividend',
    amount: due,
    currency: req.currency || 'HKD',
    status: 'completed',
    createdAt: formatNow(),
    projectName: req.projectName,
    method: '项目分红',
    reference: `DIV${Date.now()}`,
  });
  pushNotification({
    type: 'wallet',
    title: '分红到账',
    body: '{fund} 分红 HK${amt} 已发放至资金账户。', args: { fund: req.projectName, amt: due.toLocaleString() },
  });
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'approve', target: req.projectName, targetId: reqId, note: `分红发放：每份 HK$ ${req.perShare.toLocaleString()} × ${holders.reduce((s, h) => s + (h.shares || 0), 0)} 份 = HK$ ${due.toLocaleString()}` });
  Storage.save();
  return true;
}

export function rejectDividendRequest(reqId, reason, operator = '') {
  const req = dividendRequests.find(r => r.id === reqId);
  if (!req || req.status !== 'pending') return false;
  req.status = 'rejected';
  req.handledAt = formatNow();
  req.handledBy = operator || '运营后台';
  req.rejectReason = reason || '未说明原因';
  pushNotification({
    type: 'wallet',
    title: '分红发放未通过',
    body: '{fund} 分红发放未通过审核：{reason}', args: { fund: req.projectName, reason: req.rejectReason },
  });
  logAudit({ operator: operator || '运营后台', category: 'fundProduct', action: 'reject', target: req.projectName, targetId: reqId, note: `分红发放拒绝：${req.rejectReason}` });
  Storage.save();
  return true;
}

// ========== 投后分红 · 运营发起与发放（2026-12-06 · 单一事实源：dividendRecords）==========
// 收敛背景：前台 5 处（持仓详情 / 分配通知单 / 简报 / 年度足迹 / 资金日历）读的都是
// dividendRecords，而上面这条 dividendRequests 审批链全站零引用（死代码）——两边各写各的，
// 结果「钱从哪发、记录什么时候变成已发放」没有一处对得上。
// 现约定：dividendRecords 是唯一展示与资金事实；运营按项目发起（每位持有人一条，份额取快照），
// 逐条发放即入账。dividendRequests 及其三个函数保留只做历史存档，新代码不要再接。
/** 某项目的分红记录（后台抽屉按项目看） */
export function getProjectDividendRecords(projectId) {
  return dividendRecords
    .filter(r => r.projectId === projectId)
    .slice()
    .sort((a, b) => String(b.payDate || '').localeCompare(String(a.payDate || '')));
}
/** 运营发起分红：按项目全体持有人生成待发放记录（份额在此刻快照，之后改持仓不影响已发起记录） */
export function issueProjectDividend({ projectId, perShare, payDate } = {}, operator = '') {
  const project = getProjectById(projectId);
  if (!project) return { ok: false, error: '项目不存在' };
  const per = Number(perShare);
  if (!Number.isFinite(per) || per <= 0) return { ok: false, error: '请填写每份分红金额' };
  const holders = holdings.filter(h => h.projectId === projectId && (h.shares || 0) > 0);
  if (!holders.length) return { ok: false, error: '该项目暂无持仓，无法发起分红' };
  const at = formatNow();
  const batchId = `dvb${Date.now()}`;
  const day = String(payDate || '').trim() || at.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: '发放日格式应为 YYYY-MM-DD' };
  const created = holders.map((h, i) => ({
    id: `${batchId}-${i + 1}`,
    batchId,
    userId: h.userId || null,
    projectId,
    projectName: h.projectName || project.title,
    shares: h.shares,
    perShare: per,
    amount: Math.round(h.shares * per),
    payDate: day,
    status: 'pending',
    issuedAt: at,
    issuedBy: operator || '运营后台',
    paidAt: null,
    paidBy: null,
  }));
  dividendRecords.unshift(...created);
  logAudit({
    operator: operator || '运营后台', category: 'fundProduct', action: 'apply',
    target: project.title, targetId: batchId,
    note: `发起分红：每份 HK$ ${per.toLocaleString()} × ${holders.reduce((s, h) => s + h.shares, 0)} 份，${created.length} 位持有人待发放`,
  });
  Storage.save();
  return { ok: true, batchId, records: created };
}
/** 发放单条分红记录：写钱包（按持有人分流）+ 流水 + 持仓累计分红 + 状态 */
export function payDividendRecord(recordId, operator = '') {
  const rec = dividendRecords.find(r => r.id === recordId);
  if (!rec) return { ok: false, error: '分红记录不存在' };
  if (rec.status === 'paid') return { ok: false, error: '这笔分红已发放' };
  const holding = holdings.find(h => h.projectId === rec.projectId && (h.userId || null) === (rec.userId || null));
  if (!holding) return { ok: false, error: '该持有人已无此项目持仓，请先核对份额' };
  const amount = Math.round((rec.shares || 0) * (rec.perShare || 0));
  if (!amount) return { ok: false, error: '分红金额为 0，无法发放' };
  const self = !rec.userId || rec.userId === currentUser.id;
  applyWalletDelta(rec.userId, 'HKD', amount);
  if (self) {
    updateLatestTotal(amount);
    transactions.unshift({
      id: `t${Date.now()}`,
      orderNo: genOrderNo('TX'),
      type: 'dividend',
      amount,
      currency: 'HKD',
      status: 'completed',
      createdAt: formatNow(),
      projectName: rec.projectName,
      method: '项目分红',
      reference: `DIV${recordId}`,
    });
  }
  holding.dividendReceived = (holding.dividendReceived || 0) + amount;
  rec.status = 'paid';
  rec.paidAt = formatNow();
  rec.paidBy = operator || '运营后台';
  pushNotification({
    type: 'wallet',
    title: '分红到账',
    body: '{fund} 分红 HK${amt} 已发放至资金账户。',
    args: { fund: rec.projectName, amt: amount.toLocaleString() },
  }, self ? currentUser.id : rec.userId);
  logAudit({
    operator: operator || '运营后台', category: 'fundProduct', action: 'approve',
    target: rec.projectName, targetId: rec.id, note: `分红发放：每份 HK$ ${rec.perShare.toLocaleString()} × ${rec.shares} 份 = HK$ ${amount.toLocaleString()}`,
  });
  Storage.save();
  return { ok: true, record: rec, amount };
}

// ========== 工具函数（2026-08-07 从各页面去重抽离） ==========

/* 精确金额（核对档 · 2026-08-14 立，2026-12-14 接币种）
 * 单据 / 订单 / 回执 / 汇总卡 / 错误提示用它：千分位 + 固定「该币种最小单位」位，不缩写。
 * 第二位参数 currency 必传（HKD / USD / CNY / CNH = 2 位，JPY = 0，KWD = 3）。
 * 不传时按 HKD 兜底 = 2 位，与 2026-12-14 之前的行为逐字节一致——存量 190 处调用可分批迁。
 * null/undefined/NaN 兜底返回 '—'：历史数据（旧流程已通过的充值/换汇请求）无 actualAmount 字段，不能崩（2026-08-20 修复） */
export function formatExactAmount(v, currency) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  const d = minorUnitOf(currency);
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/* 屏幕概览金额（2026-12-06 立，2026-12-14 接币种）：全零小数位不显示，真有分位才补满。
   只用于「孤立的大数字」（hero、卡片主数值、图表轴）；同一组里并排比较的数字用 formatExactAmount，
   否则 1,234,567 与 462.75 并排时小数点不成线、读者无法扫读。
   单据、订单、输入框一律 formatExactAmount——对账必须看到分位，同一事实不能在一处省掉。 */
export function formatMoney(v, currency) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  const n = Number(v);
  const d = minorUnitOf(currency);
  if (d === 0) return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const unit = 10 ** d;
  const cents = Math.round(Math.abs(n) * unit) % unit;
  return n.toLocaleString('en-US', {
    minimumFractionDigits: cents === 0 ? 0 : d,
    maximumFractionDigits: 2,
  });
}

/* 份额精确显示（2026-11-19 整数化）：份额是计数，一律整数千分位。
   金额才走 formatExactAmount（固定 2 位）。若按金额口径格式化，
   整数份额会多出 .00，与输入框里填的数对不上——同一事实两处不同写法。 */
export function formatShares(v) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
}

/* 2026-12-14 口径定版（取代 11-19 的「金额一律 2 位」）：
   精度 = 该币种的 ISO 4217 minimal unit，由 minorUnitOf() 决定，不再写死 2。
   两个显式函数按用途分工，调用点必须自己选：
   - formatExactAmount(v, currency) → 核对档：单据 / 订单 / 回执 / 汇总卡 / 错误提示
   - formatMoney(v, currency)       → 展示档：孤立大数字（hero / 卡片主数值 / 图表轴）
   份额是计数，永远整数（formatShares）；金额是定点数，永远按币种最小单位。
   「按页面自动变精度」的第三个函数已删除（旧 formatExact），语言驱动的缩写函数也已删除
   （旧 formatCurrency：12,000 会渲染成「1萬」，误差 16.7%，且同一数字随界面语言变形）。 */

/* 币种符号（2026-12-14 对齐交付规范 §8.4）：屏卡片用 HK$ / US$ / CN¥，符号与金额间一个空格。
   单据内不用符号，统一 ISO 代码。 */
export function getCurrencySymbol(currency) {
  if (currency === 'USD') return 'US$';
  if (currency === 'CNY') return 'CN¥';
  return 'HK$'; // HKD 与默认兜底
}

export function formatISODateTime(str) {
  const s = String(str || '').trim();
  if (!s) return '—';
  const [datePart, timePart] = s.split(' ');
  const [y, m, d] = datePart.split('-');
  const date = `${String(y).padStart(4, '0')}-${String(Number(m)).padStart(2, '0')}-${String(Number(d)).padStart(2, '0')}`;
  if (!timePart) return `${date} 00:00:00`;
  const [hh, mm, ss] = timePart.split(':');
  const time = `${String(Number(hh)).padStart(2, '0')}:${String(Number(mm)).padStart(2, '0')}:${String(Number(ss || 0)).padStart(2, '0')}`;
  return `${date} ${time}`;
}

export function formatListDateTime(str) {
  const s = String(str || '').trim();
  if (!s) return '—';
  const [datePart, timePart] = s.split(' ');
  const [, m, d] = datePart.split('-');
  const mm = String(Number(m)).padStart(2, '0');
  const dd = String(Number(d)).padStart(2, '0');
  if (!timePart) return `${mm}-${dd}`;
  const [hh, min] = timePart.split(':');
  return `${mm}-${dd} ${String(Number(hh)).padStart(2, '0')}:${String(Number(min || 0)).padStart(2, '0')}`;
}

export function formatDateCN(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const wd = weekdays[new Date(`${dateStr}T00:00:00`).getDay()];
  return `${m}月${d}日 ${wd}`;
}

// ========== 资金闭环：状态机 + 冻结/解冻/扣款（2026-08-07） ==========

// 24h 宽限期 = mock 30s（演示用）；仅作为 freezeDeadline 字段写入基准，无到期自动顺延逻辑（2026-09-20 机制下线）
export let FREEZE_GRACE_MS = 30000;

// 问卷金额档位（2026-10-22 RO 整改：删 300 万档——档位越低越避免「挑额度」暗示；
// 新增「无意向」固定项 value=0，不进后台增删池，提交时按「无投资意向」处理）
export const NO_INTENT_VALUE = 0;
export const noIntentOption = { value: NO_INTENT_VALUE, label: '无意向' };

export const amountPresets = [
  { value: 1000000, label: '100万' },
  { value: 5000000, label: '500万' },
];

// 档位增删（后台系统配置页可配置；2026-12-10 起用户侧意向弹层已删除，配置仅供历史数据展示）
// 校验 + 审计 + 持久化（logAudit/Storage 为文件后部定义，运行时已就绪）
export function addAmountPreset(value, operator) {
  const v = Math.round(Number(value));
  if (!Number.isFinite(v) || v <= 0) return { ok: false, error: '请输入大于 0 的整数金额' };
  if (amountPresets.some(p => p.value === v)) return { ok: false, error: '该金额档位已存在' };
  const label = `${v / 10000}万`;
  amountPresets.push({ value: v, label });
  amountPresets.sort((a, b) => a.value - b.value);
  logAudit({ operator, category: 'config', action: 'update', target: '系统配置', targetId: '', note: `新增问卷金额档位 ${label}（${v.toLocaleString()} HKD）` });
  Storage.save();
  return { ok: true };
}

export function removeAmountPreset(value, operator) {
  const idx = amountPresets.findIndex(p => p.value === value);
  if (idx === -1) return { ok: false, error: '档位不存在' };
  if (amountPresets.length <= 1) return { ok: false, error: '至少保留一个档位' };
  const removed = amountPresets[idx];
  amountPresets.splice(idx, 1);
  logAudit({ operator, category: 'config', action: 'update', target: '系统配置', targetId: '', note: `删除问卷金额档位 ${removed.label}（${removed.value.toLocaleString()} HKD）` });
  Storage.save();
  return { ok: true };
}

function addHistory(sub, entry) {
  sub.history = sub.history || [];
  sub.history.unshift({ timestamp: formatNow(), ...entry });
  sub.updatedAt = formatNow();
}

// waitlist 上位（手动顺延 + 自动超时共用）：从 subscriptions 派生"项目下最早 submitted 排队者"（FIFO）
// 2026-08-17 修复：上位后停在 allocated（不再自动签署）——签署动作由客户在 APP 内电子签署完成（2026-09-15 对齐公司实践），
// 2026-10-22 RO 整改：签署证据台账随 SPV 概念一并移除——线下事项完成情况由运营在「问卷记录」页登记。
// 同时补启动冻结定时器：上位用户同样享有宽限期，逾期未签继续顺延下一位（否则会卡死无出口）。
// 注：mock 单钱包简化，上位用户资金操作走当前演示钱包；接后端由真实账户体系驱动
export function promoteWaitlist(project, operator = '') {
  if (!project) return false;
  const waiting = subscriptions
    .filter(s => s.projectId === project.id && s.status === 'submitted')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const next = waiting[0];
  if (!next) return false;
  next.allocatedAt = formatNow();
  // 2026-10-16 口径修订：线下交割——原 freezeDeadline/freezeFunds 钱包冻结摘除
  next.frozenAmount = next.amount || 0;
  next.status = 'allocated';
  addHistory(next, {
    type: 'allocated',
    actor: 'platform',
    note: '已转客户经理跟进（运营协调）',
  });
  logAudit({ operator: operator || '系统', category: 'subscription', action: 'promote', target: project.title, targetId: project.id, note: `跟进队列上位：${next.investorName}（${next.investorNo}）已转客户经理跟进` });
  return true;
}

// ========== 资金操作函数 ==========

// ========== 业务层包装：状态变更 ==========

// 演示用：重置订阅状态到 allocated（刷新页面后可重新体验完整签署流程）
export function resetSubscriptionForDemo(subscriptionId) {
  const sub = subscriptions.find(s => s.id === subscriptionId);
  if (!sub) return false;
  const project = projects.find(p => p.id === sub.projectId);
  sub.status = 'allocated';
  sub.allocatedAt = formatNow();
  // 2026-10-16 口径修订：线下交割——freezeDeadline（24h 签署宽限期）随冻结语义摘除
  sub.frozenAmount = sub.amount || 0;
  // 清除 signed 相关历史，保留 allocated 历史
  sub.history = sub.history.filter(h => h.type !== 'signed');
  Storage.save();
  return true;
}

// T8：获取申购的"待解除"大额交易标记（二级/三级 pending）
// PRD 04 §3.8 + 测试计划 TC004/TC005：二级/三级大额审查未通过前，配额分配与扣款均被拦截
// 一级（300万-500万）不拦截（compliance 专员即可审，流程可控）；二级/三级需主管/MLRO 终审，未解除前拦截
export function getBlockingAmlFlags(sub) {
  if (!sub || !Array.isArray(sub.amlFlags)) return [];
  return sub.amlFlags.filter(f =>
    f && f.type === 'large_transaction'
    && (f.level === 'two' || f.level === 'three')
    && f.status === COMPLIANCE_STATUS.PENDING
  );
}

// submitted → allocated：业务层包装（仅 mock 演示）
// 实际配额（2026-08-21）：默认全额获配；超募时可削减（allocatedAmount < 问卷金额，不可高于）——
// 冻结/宽限期/签署扣款/份额换算全部跟随 frozenAmount（settleFunds 取 frozenAmount），下游零改动
// submitted → allocated：转客户经理跟进
// 2026-10-22 RO 整改：去「配额/冻结/超募削额」卖方语义——咨询平台口径下平台不分配额度，
// 运营动作 = 客户经理接手跟进；金额仅作客户经理沟通参考
export function markSubscriptionAllocated(subscriptionId, operator = '') {
  const sub = subscriptions.find(s => s.id === subscriptionId);
  if (!sub || sub.status !== 'submitted') return false;
  const project = projects.find(p => p.id === sub.projectId);
  if (!project) return false;
  // T8 amlFlags 拦截（PRD 04 §3.8 大额交易审查）：二级/三级大额标记未解除 → 拒绝转跟进
  const blocking = getBlockingAmlFlags(sub);
  if (blocking.length > 0) {
    return { ok: false, error: `大额交易审查未完成，无法转客户经理跟进（${blocking.map(f => f.level === 'three' ? '三级' : '二级').join('、')}标记待解除）` };
  }
  sub.allocatedAt = formatNow();
  sub.status = 'allocated';
  addHistory(sub, {
    type: 'allocated',
    actor: 'platform',
    note: '已转客户经理跟进',
  });
  pushNotification({
    type: 'subscription',
    title: '客户经理已接手',
    body: '{fund} 已由客户经理接手跟进，如需进一步了解可直接联系您的专属客户经理。', args: { fund: sub.projectName },
  });
  logAudit({ operator: operator || '系统', category: 'subscription', action: 'allocate', target: sub.projectName, targetId: sub.id, note: '转客户经理跟进' });
  Storage.save();
  return true;
}

// allocated → signed（内部状态名保留 signed 以免大范围改数据；对外展示=已完成）
// 2026-10-22 RO 整改：去 SPV 签署与份额语义——线上无签署动作，运营仅登记「线下事项已完成」
export function markSubscriptionCompleted(subscriptionId, note, operator = '') {
  const sub = subscriptions.find(s => s.id === subscriptionId);
  if (!sub || sub.status !== 'allocated') return { ok: false, error: '状态不符，仅客户经理跟进阶段的记录可标记完成' };
  // T8 amlFlags 拦截（PRD 04 §3.8）：二级/三级大额标记未解除 → 拒绝标记完成
  const blocking = getBlockingAmlFlags(sub);
  if (blocking.length > 0) {
    return { ok: false, error: `大额交易审查未完成，无法标记完成（${blocking.map(f => f.level === 'three' ? '三级' : '二级').join('、')}标记待解除）` };
  }
  sub.status = 'signed';
  addHistory(sub, {
    type: 'signed',
    actor: 'platform',
    note: note || '已完成（线下事项已办结）',
  });
  pushNotification({
    type: 'subscription',
    title: '已标记完成',
    body: '{fund} 的相关事项已办结，如需进一步了解请联系您的专属客户经理。', args: { fund: sub.projectName },
  });
  logAudit({ operator: operator || '系统', category: 'subscription', action: 'complete', target: sub.projectName, targetId: sub.id, note: '标记完成' });
  Storage.save();
  return { ok: true };
}

// submitted → unallocated（暂无需推进）
export function markSubscriptionUnallocated(subscriptionId, note, operator = '') {
  const sub = subscriptions.find(s => s.id === subscriptionId);
  if (!sub || sub.status !== 'submitted') return false;
  sub.status = 'unallocated';
  addHistory(sub, {
    type: 'unallocated',
    actor: 'platform',
    note: note || '本次提交暂无进一步安排',
  });
  pushNotification({
    type: 'subscription',
    title: '本次提交暂无进一步安排',
    body: '{fund} 本轮已结束，如后续有进一步意向可重新填写问卷。', args: { fund: sub.projectName },
  });
  logAudit({ operator: operator || '系统', category: 'subscription', action: 'unallocate', target: sub.projectName, targetId: sub.id, note: '标记暂无需推进' });
  Storage.save();
  return true;
}

// allocated → unallocated（暂缓跟进）：客户确认暂不推进 → 后续由客户经理重新联系
export function markSubscriptionForfeit(subscriptionId, reason, operator = '') {
  const sub = subscriptions.find(s => s.id === subscriptionId);
  if (!sub || sub.status !== 'allocated') return false;
  const project = projects.find(p => p.id === sub.projectId);
  if (project) promoteWaitlist(project, operator);
  logAudit({ operator: operator || '系统', category: 'subscription', action: 'forfeit', target: sub.projectName, targetId: sub.id, note: `暂缓跟进：${reason || '运营确认暂不推进'}` });
  Storage.save();
  return true;
}

// 兼容旧版 updateStatus：内部路由到 markSubscription* 包装
export function updateSubscriptionStatus(subscriptionId, status, note) {
  if (status === 'allocated') return markSubscriptionAllocated(subscriptionId);
  if (status === 'signed') return markSubscriptionCompleted(subscriptionId, note);
  if (status === 'unallocated') return markSubscriptionUnallocated(subscriptionId, note);
  return false;
}

// ========== KYC 操作函数 ==========

export function getKycStatus() {
  return currentUser.kyc_status;
}

export function getKycProfile() {
  return currentUser.kyc_profile;
}

export function updateKycProfile(updates) {
  Object.assign(currentUser.kyc_profile, updates);
  return currentUser.kyc_profile;
}

export function submitKyc() {
  // 2026-09-20 修复：NOT_STARTED 账号走完流程后提交被静默丢弃——
  // 原 allowed 不含 NOT_STARTED（advanceKycStep 从未被流程页调用，死代码），submitKyc return false
  // 但 KYCAddressProof 无脑 navigate('kyc-submitted')，造成"审核中"假象；后台队列无记录、快照不落、刷新即丢。
  // 新语义：除"已通过"（无需重提）与"审核中"（防重复提交）外均可提交。
  const blocked = [KYC_STATUS.APPROVED, KYC_STATUS.PENDING_REVIEW];
  if (blocked.includes(currentUser.kyc_status)) return false;
  currentUser.kyc_status = KYC_STATUS.PENDING_REVIEW;
  currentUser.kyc_profile.submittedAt = formatNow();
  // 写入后台审核队列（userId 关联，闭环：用户侧提交 → 后台可见）
  const p = currentUser.kyc_profile;
  kycSubmissions.unshift({
    id: `k${Date.now()}`,
    userId: currentUser.id,
    name: currentUser.name,
    email: currentUser.email,
    status: KYC_STATUS.PENDING_REVIEW,
    submittedAt: currentUser.kyc_profile.submittedAt,
    rejectReason: null,
    history: [{
      at: currentUser.kyc_profile.submittedAt,
      operator: '系统',
      action: 'submitted',
      note: '用户提交认证资料',
    }],
    profile: {
      fullName: p.fullName,
      fullNameEn: p.fullNameEn,
      gender: p.gender,
      birthDate: p.birthDate,
      nationality: p.nationality,
      piType: p.piType,
      piCertified: p.piCertified,
      idDocType: p.idDocType,
      idDocNumber: p.idDocNumber || '—',
      idDocExpiry: p.idDocExpiry,
      idDocFront: p.idDocFront,
      idDocBack: p.idDocBack,
      idDocHandheld: p.idDocHandheld,
      addressProofType: p.addressProofType,
      addressProof: p.addressProof,
      addressLine: p.addressLine,
      // 2026-10-16 C 组：财务信息 + 逐地税务随快照入队，后台审核抽屉可见
      employmentStatus: p.employmentStatus,
      incomeSources: p.incomeSources,
      taxResidencies: p.taxResidencies,
      taxDetails: p.taxDetails,
      crsDeclared: p.crsDeclared,
    },
  });
  Storage.save();
  return true;
}

export function approveKyc() {
  // 2026-08-14：仅置 KYC 实名认证通过，不再自动 PI（PI 独立审核流，见 AdminPI）
  currentUser.kyc_status = KYC_STATUS.APPROVED;
  return true;
}

// 设置全局 currentUser（同步 React state ↔ mock data 层的桥梁）
export function setMockCurrentUser(user) {
  currentUser = user;
}

// 登录时从提交记录回读 KYC 状态（2026-09-20）：
// testAccounts 预设状态是内存态，刷新即重置为 NOT_STARTED；而 kycSubmissions 走 localStorage 快照持久化——
// 不回读会导致「后台待审核列表有此人、APP 侧却让他重填空白表」的脱节（门控分桶也会错弹 kyc-start）。
// kycSubmissions 用 unshift 插入（最新在前），find 即最新一条；rejectReason 一并回读（KYCSubmitted 状态页消费）。
export function restoreKycStatus(userId) {
  const last = kycSubmissions.find(k => k.userId === userId);
  if (!last) return null;
  currentUser.kyc_status = last.status;
  if (last.rejectReason) currentUser.kyc_profile.rejectReason = last.rejectReason;
  return last.status;
}

// 新注册用户骨架：模块加载时从 pending 账号（"未认证用户"模板）冻结一份空白快照。
// 冻结的意义：此后运行时的表单填写 / 2FA 绑定 / 卡绑定只会改 testAccounts.pending 本体，
// 不会污染这个模板（模板若跟着变，新注册用户会继承上一个演示账号填过的资料）。
const BLANK_USER_SKELETON = JSON.parse(JSON.stringify(testAccounts.pending));

// 造一个"刚注册、尚未认证"的用户（2026-10-12）：
// 注册成功后必须用它切 data.js 单例——否则合规门控读到的仍是模块默认账号 u1（已通过），
// 注册后 navigate('kyc-start') 会被「已通过 + 访问 KYC 流程」那段门控打回资产页：
// 新用户既进不了 KYC 流程，又看到上一个账号的余额（2026-10-12 实测复现）。
export function createFreshUser({ id, email, name, referrer = null } = {}) {
  const base = JSON.parse(JSON.stringify(BLANK_USER_SKELETON));
  base.id = id || `user-${Date.now()}`;
  base.email = email || '';
  base.name = name || (email ? String(email).split('@')[0] : '新用户');
  base.account = { hkd: 0, usd: 0, frozen: 0 };      // 新用户零余额
  base.kyc_status = KYC_STATUS.NOT_STARTED;
  base.kyc_profile.submittedAt = null;
  base.kyc_profile.rejectReason = null;
  // 推荐人归因（2026-12-02）：{ type: 'invite' | 'name', value } 或 null（勾选「无推荐人」）
  base.referrer = referrer;
  return base;
}

export function rejectKyc(reason) {
  currentUser.kyc_status = KYC_STATUS.REJECTED;
  currentUser.kyc_profile.rejectReason = reason;
  return true;
}

// ========== 验证码发送开关（2026-11-30 配置位）==========
// 测试清单「验证码发送开关」：原型仅做后台配置位（AdminConfig → 系统配置）演示后台能力；
// 真实短信/邮件发送开关由后端承接，mock 固定验证码 123456 不受本开关影响（演示流程不打断）。
export const verifyCodeConfig = { emailEnabled: true };
export function updateVerifyCodeConfig(patch, operator = '') {
  Object.assign(verifyCodeConfig, patch);
  logAudit({ operator, category: 'config', action: 'update', target: '验证码发送开关', targetId: '', note: `邮箱验证码${verifyCodeConfig.emailEnabled ? '开' : '关'}（配置位；真实发送开关由后端承接）` });
  Storage.save();
  return { ok: true };
}
export function sendEmailVerifyCode() {
  // Mock 演示：固定验证码 123456
  const code = '123456';
  currentUser.emailVerifyCode = code;
  console.log(`[Mock] 邮箱验证码: ${code}`);
  return code;
}

export function verifyEmailCode(code) {
  if (currentUser.emailVerifyCode === code) {
    currentUser.emailVerified = true;
    return true;
  }
  return false;
}

// ========== 密码重置验证码（2026-08-26 新增） ==========
// 密码重置专用验证码存储（独立于 KYC 验证码）
// ---- 验证码服务（2026-10-15 UC §5.6 对齐：6位/5min有效/60s重发/5次错锁15min/24h上限10条）----
// 注册与密码重置共用同一口径、独立存储（验证码不跨场景通用，防一码多用）
const resetCodeStore = {};   // { account: { code, expiresAt, attempts, lockedAt, verified, lastSentAt, dayStart, dayCount } }
const registerCodeStore = {}; // 结构同上，注册场景（UC §9.2：验证通过才建号 C14）

const DAILY_CODE_LIMIT = 10; // UC §5.6：24h 发送上限 10 条

// 24h 滑动窗口计数：跨天重置；达上限拒绝下发（UC-00102 口径）
function codeDailyLimit(entry, now) {
  if (!entry) return true;
  if (now - (entry.dayStart || 0) > 24 * 3600 * 1000) { entry.dayStart = now; entry.dayCount = 0; return true; }
  return (entry.dayCount || 0) < DAILY_CODE_LIMIT;
}

function sendSceneCode(store, account) {
  const key = account.trim().toLowerCase();
  const now = Date.now();
  const existing = store[key];
  // 速率限制：60s 重发间隔
  if (existing && existing.lastSentAt && (now - existing.lastSentAt) < 60000) {
    return { success: false, message: '请60秒后重试' };
  }
  // 24h 发送上限
  if (!codeDailyLimit(existing, now)) {
    return { success: false, message: '今日验证码发送次数已达上限，请24小时后重试' };
  }
  // 固定演示码 123456（2026-11-18 Apple 审核口径：注册/密码重置场景审核员无法读取
  // 随机码邮件，与全因子演示码 DEMO_OTP 对齐；先例：GA 演示码 123456，测试指南 §3.1）
  const code = '123456';
  store[key] = {
    ...existing,
    code,
    expiresAt: now + 5 * 60 * 1000, // 5分钟有效期
    attempts: 0,
    lockedAt: null,
    verified: false,
    lastSentAt: now,
    dayStart: existing?.dayStart || now,
    dayCount: (existing?.dayCount || 0) + 1,
  };
  // Mock 模式直接返回验证码（正式环境不返回，仅通过邮件发送）
  return { success: true, message: '验证码已发送', code };
}

function verifySceneCode(store, account, code) {
  const key = account.trim().toLowerCase();
  const now = Date.now();
  const entry = store[key];

  // 验证码不存在
  if (!entry) {
    return { success: false, message: '请先获取验证码' };
  }

  // 检查是否锁定（5次失败锁15分钟）
  if (entry.lockedAt && (now - entry.lockedAt) < 15 * 60 * 1000) {
    const remainMin = Math.ceil((15 * 60 * 1000 - (now - entry.lockedAt)) / 60000);
    return { success: false, message: `已锁定，请${remainMin}分钟后重试` };
  }

  // 解锁（如果锁定期已过）
  if (entry.lockedAt && (now - entry.lockedAt) >= 15 * 60 * 1000) {
    entry.lockedAt = null;
    entry.attempts = 0;
  }

  // 检查是否过期
  if (now > entry.expiresAt) {
    return { success: false, message: '验证码已过期，请重新获取' };
  }

  // 检查尝试次数
  if (entry.attempts >= 5) {
    entry.lockedAt = now;
    return { success: false, message: '尝试次数过多，已锁定15分钟' };
  }

  // 验证码比对
  if (entry.code !== code.trim()) {
    entry.attempts += 1;
    const remain = 5 - entry.attempts;
    return { success: false, message: `验证码错误，还剩${remain}次机会` };
  }

  // 验证成功
  entry.verified = true;
  return { success: true, message: '验证成功' };
}

/**
 * 发送密码重置验证码
 * @param {string} account - 登录邮箱
 * @returns {{ success: boolean, message: string, code?: string }}
 */
export function sendResetCode(account) {
  const result = sendSceneCode(resetCodeStore, account);
  if (result.success) console.log(`[Mock] 密码重置验证码 → ${account}: ${result.code}`);
  return result;
}

/**
 * 验证密码重置验证码
 * @param {string} account - 登录邮箱
 * @param {string} code - 用户输入的验证码
 * @returns {{ success: boolean, message: string }}
 */
export function verifyResetCode(account, code) {
  return verifySceneCode(resetCodeStore, account, code);
}

/**
 * 重置密码
 * @param {string} account - 登录邮箱
 * @param {string} newPassword - 新密码
 * @returns {{ success: boolean, message: string }}
 */
export function resetPassword(account, newPassword) {
  const key = account.trim().toLowerCase();
  const store = resetCodeStore[key];

  // 检查验证码是否已验证
  if (!store || !store.verified) {
    return { success: false, message: '请先完成验证码验证' };
  }

  // 密码策略（2026-10-15 与注册口径统一：至少8位，含字母和数字）
  if (!newPassword || newPassword.length < 8) {
    return { success: false, message: '密码至少需要 8 个字符' };
  }
  if (!/(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) {
    return { success: false, message: '密码需同时包含字母和数字' };
  }

  // 真实落库（mock 持久化）：demo/test 账号走全局密码覆盖；本轮注册账号更新内存账号表
  const demoLike = key === 'demo@example.com'
    || Object.values(testAccounts).some(u => String(u.email || '').toLowerCase() === key);
  if (demoLike) {
    try {
      localStorage.setItem(USER_PWD_KEY, JSON.stringify({ password: newPassword }));
    } catch (e) {
      return { success: false, message: '保存失败，请稍后重试' };
    }
  }
  if (key in registeredAccounts) registeredAccounts[key] = newPassword;
  console.log(`[Mock] 密码重置成功: ${account}`);

  // 清理验证码存储
  delete resetCodeStore[key];

  return { success: true, message: '密码重置成功' };
}

// ========== 注册验证码与账号判重（2026-10-15 UC §9.2 对齐）==========
// UC 口径：验证码校验通过才建号（C14 验证未通过不建号、无残留）；集团维度全局判重（R3 命中仅提示「已注册」）

/**
 * 发送注册验证码（与密码重置同口径：6位/5min/60s重发/24h上限10条）
 */
export function sendRegisterCode(account) {
  const result = sendSceneCode(registerCodeStore, account);
  if (result.success) console.log(`[Mock] 注册验证码 → ${account}: ${result.code}`);
  return result;
}

/**
 * 校验注册验证码（与密码重置同口径：5次错锁15分钟）
 */
export function verifyRegisterCode(account, code) {
  return verifySceneCode(registerCodeStore, account, code);
}

// ========== 登录验证码（2026-12-08）==========
// 登录场景独立存储：不复用注册码（注册发码前判重，已注册账号会被拦），
// 也不复用重置码（一码多用），底层仍走 sendSceneCode/verifySceneCode 同一口径。
const loginCodeStore = {};
/**
 * 发送登录验证码（6位/5min/60s重发/24h上限10条）。
 * 不判重、不校验账号是否存在——登录才校验密码，避免被用来枚举账号。
 */
export function sendLoginCode(account) {
  const result = sendSceneCode(loginCodeStore, account);
  if (result.success) console.log(`[Mock] 登录验证码 → ${account}: ${result.code}`);
  return result;
}
/**
 * 校验登录验证码（5次错锁15分钟）；成功后消费该码，防同码重复登录。
 */
export function verifyLoginCode(account, code) {
  const result = verifySceneCode(loginCodeStore, account, code);
  if (result.success) delete loginCodeStore[account.trim().toLowerCase()];
  return result;
}

// ========== 注册邀请码闸门（2026-11-05）==========
// 前期准入闸门：仅持有效邀请码可进入注册流程（RegisterPage 首步 invite → form → success）。
// 后期系统完善后将降级——置 INVITE_GATE_ENABLED=false 即整体跳过闸门，无需删代码。
// ⚠️ 演示层闸门：码清单硬编码于前端源码，仅演示交互口径；真实防线必须在后端（服务端校验）。
// 2026-11-30 测试清单「邀请码关闭」：置 false 整体跳过闸门（代码保留，恢复开放改回 true 即可）
export const INVITE_GATE_ENABLED = false;
export const INVITE_CODES = ['HB2026'];

/**
 * 校验注册邀请码（trim + 大小写不敏感；返回结构与 verifyRegisterCode 同构，message 为 i18n key）
 */
export function validateInviteCode(input) {
  const code = String(input || '').trim().toUpperCase();
  if (!code) return { success: false, message: '请输入邀请码' };
  if (!INVITE_CODES.includes(code)) return { success: false, message: '邀请码无效，请核对后重试' };
  return { success: true, message: '邀请码验证通过' };
}

// ---- mock 注册账号表：支持「注册成功 → 去登录」全链路演示 ----
// 仅内存（刷新即失，与验证码 store 同级演示语义）；真实环境由 UC 建号，登录走 UC 登录接口
const registeredAccounts = {}; // { account(小写): password }
export function registerAccount(account, password) {
  registeredAccounts[account.trim().toLowerCase()] = password;
}
export function findRegisteredAccount(account) {
  const key = account.trim().toLowerCase();
  return key in registeredAccounts ? { account: key, password: registeredAccounts[key] } : null;
}

/**
 * 全局判重（UC §9.2/R3）：集团维度唯一；本轮已注册的 mock 账号同样计为已注册。
 * 账号为邮箱，统一小写比较；demo@example.com 为演示别名，保留不可注册。
 */
export function isAccountRegistered(account) {
  if (findRegisteredAccount(account)) return true;
  const norm = account.trim().toLowerCase();
  if (norm === 'demo@example.com') return true;
  return Object.values(testAccounts).some(u =>
    String(u.email || '').toLowerCase() === norm
  );
}

export function advanceKycStep(step) {
  const validSteps = ['basic-info', 'id-upload', 'address-proof', 'submitted'];
  if (!validSteps.includes(step)) return false;
  if (currentUser.kyc_status === KYC_STATUS.NOT_STARTED) {
    currentUser.kyc_status = KYC_STATUS.IN_PROGRESS;
  }
  return true;
}

// ========== 2FA 双重验证体系（2026-09-22 · 复刻交易所 2FA 实践规格） ==========
// 规格：验证矩阵（INV-9 KYC 分层）+ 降级链（INV-3）+ 验证会话 S-1~S-5 + 凡动必冻（INV-5）
// 原型语义：真 TOTP（RFC6238）+ mock 邮箱验证码/Passkey/人脸；规则状态机严格按规格，后端可直接照抄。
// 演示约定（非规格）：快捷登录 __loginWithTestAccount 豁免 2FA；邮箱验证码固定 123456。

// ---- 演示环境开关（紧急登录动态冻结：默认常用环境 24h；置 true 模拟异地 48h）----
export let __emergencyEnvUnfamiliar = false;
export function setEmergencyEnvUnfamiliar(v) { __emergencyEnvUnfamiliar = !!v; }

// ---- 用户安全档案（按 userId 覆盖层：store 持久化 > testAccounts 预设）----
// v2：剥离短信后的存储键，避免旧档案中的「短信验证」历史随刷新复活
const SECURITY_STORE_KEY = 'zhifu-user-security-v2';
let userSecurityStore = {}; // { [userId]: { ga, passkeys, freezeUntil, history, gaResetLog, emergency, lockedUntil } }

function loadSecurityStore() {
  try {
    const raw = localStorage.getItem(SECURITY_STORE_KEY);
    if (raw) userSecurityStore = JSON.parse(raw) || {};
  } catch (e) { userSecurityStore = {}; }
}
function persistSecurityStore() {
  try { localStorage.setItem(SECURITY_STORE_KEY, JSON.stringify(userSecurityStore)); } catch (e) { /* 隐私模式静默 */ }
}

// 演示种子（内存预设，store 未覆盖时生效）：u1 有 GA+Passkey（KYC1 强因子态）、u3 仅邮箱（KYC1 降级态）、u2 无强因子（走注册邮箱验证码兜底）
const SECURITY_SEEDS = {
  u1: {
    ga: { bound: true, secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', boundAt: '2026-06-01 10:00:00' },
    passkeys: [{ id: 'pk-seed-1', name: 'iPhone 15 Pro', createdAt: '2026-06-01 10:05:00' }],
  },
  u3: { ga: { bound: false, secret: null, boundAt: null }, passkeys: [] },
  u2: { ga: { bound: false, secret: null, boundAt: null }, passkeys: [] },
};

export function getUserSecurity(userId) {
  const uid = userId || currentUser.id;
  const seed = SECURITY_SEEDS[uid] || {};
  const base = {
    ga: { bound: false, secret: null, boundAt: null },
    passkeys: [],
    freezeUntil: null,
    freezeReason: null,
    history: [],
    gaResetLog: [],
    emergency: null,       // 紧急登录中间态：{ stage: 'rebind-required', at, dynamicHours }
    lockedUntil: null,     // 验证失败 5 次锁安全中心修改权限 2h
  };
  const stored = userSecurityStore[uid] || {};
  const merged = {
    ...base,
    ...seed,
    ...stored,
    ga: { ...base.ga, ...(seed.ga || {}), ...(stored.ga || {}) },
    passkeys: stored.passkeys || seed.passkeys || [],
    history: stored.history || seed.history || [],
    gaResetLog: stored.gaResetLog || [],
  };
  return merged;
}

function saveUserSecurity(userId, sec) {
  const uid = userId || currentUser.id;
  userSecurityStore[uid] = sec;
  persistSecurityStore();
  Storage.save(); // 双通道同步：主快照也含 userSecurityStore（L7378），漏写会被旧快照在刷新时回滚
}
// ── 交易密码（2026-12-05 · 项目线上认购）──────────────────────────────────
// 6 位数字，存 userSecurityStore（随主快照同步，见 saveUserSecurity）。
// 原型存明文；真实环境必须服务端校验 + 哈希，不能沿用这份实现。
export const DEFAULT_TRADE_PIN = '123456';
export function getTradePinState(userId) {
  const sec = getUserSecurity(userId);
  return { set: !!sec.tradePin?.value, setAt: sec.tradePin?.setAt || null };
}
export function setTradePin(pin, userId) {
  const uid = userId || currentUser.id;
  const v = String(pin || '').trim();
  if (!/^\d{6}$/.test(v)) return { ok: false, error: '交易密码须为 6 位数字' };
  const sec = getUserSecurity(uid);
  saveUserSecurity(uid, { ...sec, tradePin: { value: v, setAt: formatNow() } });
  return { ok: true };
}
export function verifyTradePin(pin, userId) {
  const sec = getUserSecurity(userId);
  const stored = sec.tradePin?.value || DEFAULT_TRADE_PIN;  // 未设置时走演示默认值
  return String(pin || '') === stored;
}

// 是否有任一 2FA 因子（决定登录是否强制 2FA / 资金流是否放行）
export function hasAnyFactor(userId) {
  const sec = getUserSecurity(userId);
  return sec.ga.bound || sec.passkeys.length > 0 || !!currentUser.email;
}

// ---- KYC 分层（INV-9）：KYC1 = 已完成 KYC；KYC0 降级仅邮箱验证码 ----
export function isKyc1(userId) {
  const u = userId ? null : currentUser;
  return !!u && u.kyc_status === KYC_STATUS.APPROVED;
}

// ---- TOTP（RFC 6238，30s 窗口，±1 容错；WebCrypto 主路径 + 纯 JS HMAC-SHA1 fallback）----
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret() {
  const bytes = new Uint8Array(20);
  (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(bytes) : bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  let bits = 0, value = 0; const out = [];
  for (const c of str.toUpperCase().replace(/=+$/, '')) {
    const idx = BASE32_ALPHABET.indexOf(c);
    if (idx === -1) continue;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}

// 纯 JS HMAC-SHA1（secure context 之外的兜底：file:// / http 内网 IP 下 crypto.subtle 不可用）
function hmacSha1Js(keyBytes, msgBytes) {
  const block = 64;
  let key = keyBytes.length > block ? sha1Js(keyBytes) : keyBytes;
  const padded = new Uint8Array(block);
  padded.set(key);
  const oKey = new Uint8Array(block), iKey = new Uint8Array(block);
  for (let i = 0; i < block; i++) { oKey[i] = padded[i] ^ 0x5c; iKey[i] = padded[i] ^ 0x36; }
  return sha1Js(concatBytes(oKey, sha1Js(concatBytes(iKey, msgBytes))));
}
function concatBytes(a, b) { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; }
function sha1Js(bytes) {
  const ml = bytes.length;
  const withPad = new Uint8Array((((ml + 8) >> 6) + 1) << 6);
  withPad.set(bytes); withPad[ml] = 0x80;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 4, ml << 3, false);
  let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
  const w = new Uint32Array(80);
  for (let off = 0; off < withPad.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 80; i++) w[i] = ((w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]) << 1) | ((w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]) >>> 31);
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
      const k = i < 20 ? 0x5A827999 : i < 40 ? 0x6ED9EBA1 : i < 60 ? 0x8F1BBCDC : 0xCA62C1D6;
      const tmp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = tmp;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  const out = new Uint8Array(20), odv = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((h, i) => odv.setUint32(i * 4, h, false));
  return out;
}

async function totpAt(secretBase32, counter) {
  const key = base32Decode(secretBase32);
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setUint32(4, counter, false);
  let hmac;
  if (window.crypto && crypto.subtle) {
    try {
      const keyObj = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      hmac = new Uint8Array(await crypto.subtle.sign('HMAC', keyObj, msg));
    } catch (e) { hmac = hmacSha1Js(key, msg); }
  } else {
    hmac = hmacSha1Js(key, msg);
  }
  const offset = hmac[hmac.length - 1] & 0xf;
  const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(bin % 1000000).padStart(6, '0');
}

// 演示便利模式（2026-09-23）：GA 验证码降级为固定演示码，与邮箱验证码对齐——演示免装 App/免算码。
// 切回真 TOTP：置 false 即恢复 RFC 6238 真码校验（totp.mjs 工具可算码），代码零改动。
export const GA_DEMO_MODE = true; // UI 按此切换 GA 提示文案
const DEMO_OTP = '123456'; // 全因子统一演示码（邮箱/GA），与 UI 提示文案对齐

export async function verifyTotp(secretBase32, code) {
  if (!secretBase32 || !/^\d{6}$/.test(code || '')) return false;
  if (GA_DEMO_MODE) return code === DEMO_OTP;
  const counter = Math.floor(Date.now() / 30000);
  for (const drift of [0, -1, 1]) { // ±1 窗口容错（时钟偏移）
    if ((await totpAt(secretBase32, counter + drift)) === code) return true;
  }
  return false;
}

// ---- 验证会话引擎（S-1~S-5：10min 会话 / 一次性 token / 只接受最新）----
const VERIFY_SESSION_TTL = 10 * 60 * 1000;
const AUTH_TOKEN_TTL = 10 * 60 * 1000;
const verifySessions = new Map(); // id -> session
let latestToken = null; // S-3：只接受最新 token

export function createVerifySession(itemTypes) {
  const sec = getUserSecurity();
  if (sec.lockedUntil && new Date(String(sec.lockedUntil).replace(' ', 'T')) > new Date()) {
    return { ok: false, locked: true, until: sec.lockedUntil };
  }
  const items = itemTypes.map(type => ({ type, done: false }));
  const session = {
    id: `vs${Date.now()}${Math.floor(Math.random() * 1000)}`,
    items,
    createdAt: Date.now(),
    expiresAt: Date.now() + VERIFY_SESSION_TTL,
    failures: 0,
  };
  verifySessions.set(session.id, session);
  return { ok: true, sessionId: session.id, items, expiresAt: session.expiresAt };
}

function getSession(id) {
  const s = verifySessions.get(id);
  if (!s) return null;
  if (Date.now() > s.expiresAt) { verifySessions.delete(id); return null; } // S-2 超时全作废
  return s;
}

// 校验单项。passkey/face 由组件动画完成后调 completeVerifyItem 免 code 标记。
export async function submitVerifyItem(sessionId, type, code) {
  const s = getSession(sessionId);
  if (!s) return { ok: false, reason: 'expired' };
  const sec = getUserSecurity();
  if (sec.lockedUntil && new Date(String(sec.lockedUntil).replace(' ', 'T')) > new Date()) {
    return { ok: false, reason: 'locked', until: sec.lockedUntil };
  }
  const item = s.items.find(i => i.type === type && !i.done);
  if (!item) return { ok: false, reason: 'invalid_item' };

  let passed = false;
  if (type === 'email') {
    passed = code === DEMO_OTP; // 演示码（全因子统一，见 verifyTotp 上方常量）
  } else if (type === 'ga') {
    passed = sec.ga.bound ? await verifyTotp(sec.ga.secret, code) : false;
  }
  if (passed) {
    item.done = true;
    return { ok: true, progress: `${s.items.filter(i => i.done).length}/${s.items.length}`, allDone: s.items.every(i => i.done) };
  }
  s.failures += 1;
  if (s.failures >= 5) { // X-5：失败 5 次锁安全中心修改权限 2h（冲突 #1 裁决值）
    sec.lockedUntil = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    saveUserSecurity(currentUser.id, sec);
    return { ok: false, reason: 'too_many_failures' };
  }
  return { ok: false, reason: type === 'ga' ? 'ga_code_error' : 'code_error', remain: 5 - s.failures };
}

// passkey / 人脸模拟因子：动画完成即通过（原型语义，无真实生物特征）
export function completeVerifyItem(sessionId, type) {
  const s = getSession(sessionId);
  if (!s) return { ok: false, reason: 'expired' };
  const item = s.items.find(i => i.type === type && !i.done);
  if (!item) return { ok: false, reason: 'invalid_item' };
  item.done = true;
  return { ok: true, progress: `${s.items.filter(i => i.done).length}/${s.items.length}`, allDone: s.items.every(i => i.done) };
}

// S-1：最终放行逐一重校验 + 发放一次性授权 token（S-3/S-4/S-5）
export function finalizeVerifySession(sessionId) {
  const s = verifySessions.get(sessionId);
  if (!s) return { ok: false, reason: 'expired' };
  if (Date.now() > s.expiresAt) { verifySessions.delete(sessionId); return { ok: false, reason: 'expired' }; }
  if (!s.items.every(i => i.done)) return { ok: false, reason: 'incomplete' }; // 防流程逃逸
  verifySessions.delete(sessionId);
  latestToken = {
    token: `at${Date.now()}${Math.floor(Math.random() * 100000)}`,
    expiresAt: Date.now() + AUTH_TOKEN_TTL,
    used: false,
  };
  return { ok: true, token: latestToken.token };
}

export function consumeAuthToken(token) {
  if (!latestToken || latestToken.token !== token) return { ok: false, reason: 'stale' }; // S-3 只接受最新
  if (latestToken.used) return { ok: false, reason: 'used' }; // S-5 一次性
  if (Date.now() > latestToken.expiresAt) return { ok: false, reason: 'expired' }; // S-4
  latestToken.used = true;
  return { ok: true };
}

// ---- 登录选路矩阵（2026-10-15 UC §9.4 对齐：注册通道即强制因子，不存在免验证登录）----
// GA/Passkey 延迟绑定（可后补），但登录验证不可免：无强因子时走注册邮箱验证码兜底；
// KYC1 叠加人脸（INV-9）。空数组 = 无任何可达通道（异常态），LoginPage 阻断并联系客服。
export function resolveLoginFactors() {
  const sec = getUserSecurity();
  const kyc1 = isKyc1();
  const items = [];
  if (sec.passkeys.length > 0) {
    items.push('passkey'); // 第一级：Passkey 生物识别
  } else if (sec.ga.bound) {
    items.push('ga');
  }
  if (items.length === 0) {
    if (currentUser.email) {
      items.push('email');
      if (kyc1) items.push('face');
    }
  }
  return items;
}

// ---- 敏感操作验证矩阵（规格 5.2）----
export function resolveSensitiveFactors() {
  // 首期未对接 2FA / Passkey（2026-12-02）：敏感操作只走邮箱验证。
  // 账号里即便留着 GA / Passkey 的绑定记录也不进因子矩阵——弹层里列一项
  // 产品没开放、用户也做不到的验证，比少一项更糟（删除账户那一步就卡在这里）。
  if (!currentUser.email) return []; // 无任何可达通道 → 调用方阻断并联系客服
  return isKyc1() ? ['email', 'face'] : ['email'];
}

// ---- 凡动必冻（INV-5 / X-1）：KYC1 冻结出金 24h，KYC0 不实际生效 ----
export function triggerSecurityFreeze(hours, reason) {
  if (!isKyc1()) return false; // KYC0 无交易权限，冻结不实际生效（规格 5.3.2 风险决策）
  const sec = getUserSecurity();
  const until = new Date(Date.now() + hours * 3600 * 1000).toISOString();
  sec.freezeUntil = until;
  sec.freezeReason = reason || '安全项变更';
  saveUserSecurity(currentUser.id, sec);
  return true;
}

export function getFreezeState() {
  const sec = getUserSecurity();
  if (!sec.freezeUntil) return { frozen: false };
  const until = new Date(String(sec.freezeUntil).replace(' ', 'T'));
  if (until <= new Date()) return { frozen: false };
  return { frozen: true, until: sec.freezeUntil, reason: sec.freezeReason, hoursLeft: Math.ceil((until - new Date()) / 3600000) };
}

// ---- 安全历史 / 警报 / 审计（X-2/X-4/X-7）----
export function pushSecurityHistory(type, method) {
  const sec = getUserSecurity();
  sec.history.unshift({ time: formatNow(), type, device: navigator.userAgent.includes('iPhone') ? 'iPhone' : 'Desktop', ip: 'demo-ip', method });
  sec.history = sec.history.slice(0, 20);
  saveUserSecurity(currentUser.id, sec);
  logAudit({ operator: currentUser.name || '投资人', category: 'security', action: type, target: currentUser.name, targetId: currentUser.id, note: `${type}（验证方式：${method}）` });
}

// 安全项变更全渠道警报：站内通知 + console 邮件
export function pushSecurityAlert(what, extraArgs = {}) {
  // extraArgs：what 模板串的内插值（如通行密钥名），随 args 透传给渲染层二次替换
  pushNotification({ type: 'security', title: '安全提醒：{what}', body: '您的{what}。若非本人操作，请立即冻结账户并联络客服。', args: { what, ...extraArgs } });
  console.log(`[Mock 邮件→${currentUser.email}] 安全警报：您的${what}。若非本人操作，请立即冻结账户。`);
}

// ---- GA 生命周期（规格 5.3.2）----
// secret 由调用方先展示给用户（GaSetupFlow），GA 出码验证通过后原样落库——保证「验证的密钥 = 绑定的密钥」
export function bindGa(secret) {
  const sec = getUserSecurity();
  if (sec.ga.bound) return { ok: false, message: 'GA 已绑定' };
  if (!secret) secret = generateTotpSecret();
  sec.ga = { bound: true, secret, boundAt: formatNow() };
  saveUserSecurity(currentUser.id, sec);
  pushSecurityHistory('绑定 GA', '安全验证');
  pushSecurityAlert('GA 绑定成功');
  triggerSecurityFreeze(24, '绑定安全项');
  return { ok: true, secret: sec.ga.secret };
}

export function unbindGaCurrent() { // 紧急登录强制移除用
  const sec = getUserSecurity();
  const had = sec.ga.bound;
  sec.ga = { bound: false, secret: null, boundAt: null };
  saveUserSecurity(currentUser.id, sec);
  return had;
}

export function requestGaReset() { // 频控：24h ≤ 2 次
  const sec = getUserSecurity();
  const dayAgo = Date.now() - 24 * 3600 * 1000;
  const recent = sec.gaResetLog.filter(t => new Date(t).getTime() > dayAgo);
  if (recent.length >= 2) return { ok: false, message: '重置次数已达上限（24小时内最多 2 次）' };
  sec.gaResetLog = [...recent, new Date().toISOString()];
  saveUserSecurity(currentUser.id, sec);
  return { ok: true };
}

export function confirmGaReset(secret) { // 新密钥通过验证瞬间生效，旧密钥作废
  const sec = getUserSecurity();
  if (!secret) secret = generateTotpSecret();
  sec.ga = { bound: true, secret, boundAt: formatNow() };
  saveUserSecurity(currentUser.id, sec);
  pushSecurityHistory('重置 GA', '降级链验证');
  pushSecurityAlert('GA 已重置');
  triggerSecurityFreeze(24, '重置安全项');
  return { ok: true, secret: sec.ga.secret };
}

// ---- Passkey 生命周期（规格 5.3.1：上限 3 / 自动命名 / 删除需验证 + 冻结 + 通知）----
export function listPasskeys() { return getUserSecurity().passkeys; }

export function addPasskey(deviceName) {
  // UC §4.4（V1.2 定稿）：绑定 Passkey 前置 KYC 核验，未通过拒绝——数据层兜底（入口 UI 另有 gate，防越权）
  if (!isKyc1()) return { ok: false, message: '完成身份认证后可绑定通行密钥' };
  const sec = getUserSecurity();
  if (sec.passkeys.length >= 3) return { ok: false, message: '通行密钥数量已达上限 (3/3)。请删除旧密钥后重试。' };
  const name = deviceName || (navigator.userAgent.includes('iPhone') ? 'iPhone' : navigator.userAgent.includes('Mac') ? 'Mac' : '此设备');
  const pk = { id: `pk${Date.now()}`, name, createdAt: formatNow() };
  sec.passkeys.push(pk);
  saveUserSecurity(currentUser.id, sec);
  pushSecurityHistory('添加通行密钥', '安全验证');
  pushSecurityAlert('新通行密钥（{pkName}）已添加', { pkName: name });
  console.log(`[Mock 邮件→${currentUser.email}] 您的账户新增了一枚通行密钥：${name}`);
  return { ok: true, passkey: pk };
}

export function removePasskey(pkId) {
  const sec = getUserSecurity();
  const pk = sec.passkeys.find(p => p.id === pkId);
  if (!pk) return { ok: false, message: '通行密钥不存在' };
  sec.passkeys = sec.passkeys.filter(p => p.id !== pkId);
  saveUserSecurity(currentUser.id, sec);
  pushSecurityHistory('删除通行密钥', '安全验证');
  pushSecurityAlert('通行密钥（{pkName}）已删除', { pkName: pk.name });
  triggerSecurityFreeze(24, '删除安全项');
  const lastOne = sec.passkeys.length === 0 && !sec.ga.bound;
  return { ok: true, lastFactorRemoved: lastOne, hint: lastOne ? '删除后将使用邮箱验证码登录' : null };
}

// ---- 紧急登录（规格 5.5：Passkey+GA 双失效）----
export function startEmergencyLogin() {
  const sec = getUserSecurity();
  sec.emergency = { stage: 'verifying', at: formatNow() };
  saveUserSecurity(currentUser.id, sec);
  return { ok: true };
}

// 全部验证项完成瞬间：强制移除 + 动态冻结 + 进入阻断式重绑中间态（持久化，刷新不丢）
// 注意：getUserSecurity() 每次返回新 merged 对象——本函数全程单 get 单 save，禁止中途调用
// 其它 get+save 型函数（如 triggerSecurityFreeze），否则外层 save 会把内部写入回滚
export function completeEmergencyUnbind() {
  const sec = getUserSecurity();
  const kyc1 = isKyc1();
  sec.ga = { bound: false, secret: null, boundAt: null };
  sec.passkeys = [];
  const dynamicHours = (!kyc1 || __emergencyEnvUnfamiliar) ? 48 : 24; // 常用环境 24h / 异常 48h
  if (kyc1) {
    sec.freezeUntil = new Date(Date.now() + dynamicHours * 3600 * 1000).toISOString();
    sec.freezeReason = '紧急登录重置';
  }
  sec.emergency = { stage: 'rebind-required', at: formatNow(), dynamicHours, kyc1 };
  saveUserSecurity(currentUser.id, sec);
  pushSecurityAlert('账户安全项已紧急重置（GA 与通行密钥已移除）');
  pushSecurityHistory('紧急重置：移除 GA/通行密钥', '紧急登录');
  return { ok: true, dynamicHours, kyc1 };
}

export function getEmergencyState() { return getUserSecurity().emergency; }

// 阻断式重绑完成：清除中间态
export function finishEmergencyRebind() {
  const sec = getUserSecurity();
  sec.emergency = null;
  saveUserSecurity(currentUser.id, sec);
  pushSecurityHistory('紧急重置：绑定新安全项', '重绑流程');
  return { ok: true };
}

// ---- C 端修改登录密码（规格 5.2 敏感操作清单第一项）----
// 密码覆盖持久化（同后台 ADMIN_PWD_KEY 模式）：zhifu-user-pwd；LoginPage 校验时优先读覆盖
const USER_PWD_KEY = 'zhifu-user-pwd';
export function getUserPasswordOverride() {
  try { return JSON.parse(localStorage.getItem(USER_PWD_KEY) || 'null'); } catch (e) { return null; }
}

export function changeUserPassword(newPassword) {
  // 密码策略（2026-10-15 与注册口径统一：至少8位，含字母和数字）
  if (!newPassword || newPassword.length < 8) return { ok: false, message: '密码至少需要 8 个字符' };
  if (!/(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) return { ok: false, message: '密码需同时包含字母和数字' };
  try { localStorage.setItem(USER_PWD_KEY, JSON.stringify({ password: newPassword })); } catch (e) { return { ok: false, message: '保存失败' }; }
  pushSecurityHistory('修改登录密码', '安全验证');
  pushSecurityAlert('登录密码已被修改');
  triggerSecurityFreeze(24, '修改密码');
  // UC 事件④（§9.8）：改密全端失效（总 Token+RT）；原型单设备，以提示语义演示「已注销所有端会话」，
  // 本端强制重新登录由 SecurityCenter 固定文案页执行
  console.log('[Mock] 已注销该账户所有端的会话（UC 事件④ 全端失效）');
  return { ok: true, message: '密码已修改' };
}

// ---- 演示重置钩子：恢复被紧急登录/测试改动的安全档案 ----
export function resetUserSecurityDemo(userId) {
  const uid = userId || currentUser.id;
  delete userSecurityStore[uid];
  persistSecurityStore();
  Storage.save(); // 双通道同步：只清独立 key 时，主快照里的旧 userSecurityStore 会在刷新后复活
  return { ok: true };
}

// ---- 账号删除（2026-10-21 上架合规：Apple 5.1.1(v) 支持注册即须支持 app 内删除）----
// 数据层校验：有进行中问卷/未办结事项（非 rejected/cancelled）→ 拒绝，须客服处理。
// 演示边界：内置演示账号（u1–u3）为登录矩阵锚点，不真删——demo:true 由 UI 以「演示模式」文案收尾；
// 本轮注册账号的删除与持久化语义由研发正式 build 承接。
export function deleteUserAccount(userId) {
  const uid = userId || currentUser.id;
  const holding = subscriptions.find(s =>
    s.investorNo === getInvestorNo(uid) && s.status !== 'rejected' && s.status !== 'cancelled');
  if (holding) return { ok: false, message: '您有进行中的问卷或未办结事项，暂无法删除账户，请联系客服处理' };
  return { ok: true, demo: /^u\d+$/.test(uid) };
}

// ========== 问卷提交（含 waitlist 自动入队） ==========

// ========== 问卷提交资格校验（2026-08-17 · 强制 PI/KYC 资格，香港 SFC 私募仅限专业投资者） ==========
// 提交前必须：KYC 实名认证通过 + PI 专业投资者资格有效（未认证/审核中/被拒/过期均不可提交）。
// 返回 { ok: true } 通过；{ ok: false, target, labelKey } 未通过——target=应跳转的认证页路径，
// labelKey=引导文案（简体中文原文即 i18n key）。2026-11-30 问卷退场：UI 消费方清零
// （ProjectDetail CTA 改顾问咨询不设门；SubscribeSheet 弃用无挂载），保留作未来投资类动作的数据层防御
export function getSubscriptionGate(user) {
  // 预览会话（发布审批）：viewer 固定为标准专业投资人画像，门控恒通过（审投资人实见效果）
  const u = previewViewer || user || currentUser;
  if (u.kyc_status !== KYC_STATUS.APPROVED) {
    return { ok: false, target: 'kyc-start', labelKey: '完成实名认证后再提交问卷' };
  }
  const pi = u.pi || {};
  const status = pi.status || 'none';
  if (status === 'pending') {
    return { ok: false, target: 'pi-submitted', labelKey: 'PI 认证审核中，暂不可提交问卷' };
  }
  if (status === 'verified' && pi.expiresAt) {
    const ts = new Date(String(pi.expiresAt).replace(' ', 'T')).getTime();
    if (!Number.isNaN(ts) && ts < Date.now()) {
      return { ok: false, target: 'kyc-pi', labelKey: 'PI 认证已过期，请重新认证' };
    }
  }
  if (status !== 'verified') {
    // none（未申报）/ rejected（被拒）/ 其他未认证态
    return { ok: false, target: 'kyc-pi', labelKey: '完成专业投资者认证后再提交问卷' };
  }
  return { ok: true };
}

export function submitSubscription({ project, amount, currency = 'HKD' }) {
  if (previewViewer) return { ok: false, error: '审批预览模式为只读，不可提交' }; // 预览会话防误写
  const now = formatNow();
  const newSub = {
    id: `s${Date.now()}`,
    orderNo: genOrderNo('SUB', now),
    userId: currentUser.id,
    investorNo: getInvestorNo(currentUser.id),
    investorName: currentUser.name,
    projectId: project.id,
    projectName: project.title,
    amount: amount || 0,
    currency,
    status: 'submitted',
    createdAt: now,
    updatedAt: now,
    allocatedAt: null,
    freezeDeadline: null,
    frozenAmount: 0,
    notes: '咨询已登记，客户经理将跟进',
    shares: null,
    // 合规字段（2026-08-26）：风险确认 + 文件查看追踪 + amlFlags（T9 大额自动触发填充）
    riskAcknowledgement: { confirmed: true, confirmedAt: now, ipAddress: '127.0.0.1' },
    documentViewLogs: [],
    amlFlags: [],
    history: [
      { type: 'submitted', timestamp: now, actor: 'user', note: (amount || 0) > 0 ? `提交问卷 · 咨询金额 HK$ ${formatExactAmount(amount || 0, 'HKD')}` : '提交问卷 · 无投资意向' },
    ],
  };
  subscriptions.unshift(newSub);
  // T9 大额交易自动触发（PRD 04 §3.8）：问卷金额 ≥300万 → 自动创建大额审查记录 + 打 amlFlags
  // 三级阈值：300万=一级 / 500万=二级 / 800万=三级（与 REVIEW_LEVEL 对齐）
  if ((amount || 0) >= 3000000) {
    const review = createLargeTransactionReview({ subscriptionId: newSub.id, userId: currentUser.id, amount: amount || 0 });
    if (review) {
      newSub.amlFlags.push({
        type: 'large_transaction',
        level: review.reviewLevel === REVIEW_LEVEL.LEVEL_3 ? 'three' : review.reviewLevel === REVIEW_LEVEL.LEVEL_2 ? 'two' : 'one',
        status: COMPLIANCE_STATUS.PENDING,
        reviewId: review.id,
        triggeredAt: now,
        resolvedAt: null,
        resolvedBy: null,
        resolutionNote: null,
      });
      pushNotification({
        type: 'subscription',
        title: '大额交易审查',
        body: '您填写的金额触发大额交易审查（{level}），审查通过后方可转客户经理跟进。', args: { level: review.reviewLevel === REVIEW_LEVEL.LEVEL_3 ? '三级' : review.reviewLevel === REVIEW_LEVEL.LEVEL_2 ? '二级' : '一级' },
        createdAt: now,
      });
    }
  }
  // waitlist = 项目下 submitted 问卷的派生视图（FIFO by createdAt），无需冗余入队
  // 2026-10-22 RO 整改：申购热度（投资人名单/位次）随 SPV 口径一并移除
  // investorCount 语义 = mock 生成基数（其他投资人），新提交（当前用户）不改变它
  // T10 异常检测：申购事件触发规则扫描（R001 单笔大额 / R002 大额集中 / R003 频繁申购）
  runAnomalyDetection(currentUser.id, 'subscription', { amount: amount || 0, date: now });
  // T11 PEP 交易监控：PEP 客户申购自动标记
  runPepMonitoring(currentUser.id, 'subscription', { amount: amount || 0, currency });
  pushNotification({
    type: 'subscription',
    title: '问卷已提交',
    body: (amount || 0) > 0
      ? `您已成功提交 ${project.title} 问卷（咨询金额 HK$ ${formatExactAmount(amount || 0, 'HKD')}），客户经理将与您联系。`
      : `您已成功提交 ${project.title} 问卷（本次未表达投资意向），如需进一步了解，客户经理将与您联系。`,
    createdAt: now,
  });
  logAudit({ operator: currentUser.name || '投资人', category: 'subscription', action: 'submit', target: project.title, targetId: project.id, note: (amount || 0) > 0 ? `提交问卷（HK$ ${formatExactAmount(amount || 0, 'HKD')}）` : '提交问卷（无投资意向）' });
  Storage.save();
  return newSub;
}

// ========== 持久化层（2026-08-10） ==========
// 演示阶段：localStorage 持久化核心业务数据，刷新不丢失进度
// 接后端时替换为 API 调用

// 3：2026-08-12 报名管理重构——eventRegistrationsList 扩充（线上无凭证码）+ event.registered 名单派生 + e6 capacity 清理
//   旧快照（2）的名单结构与新口径不兼容，强制重置以便演示完整名单
// 4：2026-08-13 KYC 审核队列扩充（k4-k9 覆盖多状态/多证件，测试/演示素材）——旧快照（3）仅含 k1-k3，重置展示新数据
// 5：2026-08-13 申购记录多用户化扩充（11→19 条，p1/p2/p3/p4/p6 各增 2 条，覆盖各状态）——旧快照（4）仅含 11 条，重置展示完整数据
// 6：2026-08-13 用户管理 + 审计日志（新增 getInvestorUsers / disabledUserIds / auditLogs / userAccountManagers 持久化）——旧快照（5）缺新字段，重置展示完整 mock
// 7：2026-08-14 资金运营重构（dr1/wr1 预置数据补 currency 字段——数据结构变更）——旧快照（6）dr1 无 currency 导致 approveDepositRequest 的 req.currency.toLowerCase() 崩溃，重置展示完整字段
// 8：2026-08-14 资金功能补单号（各实体加 orderNo 业务单号 + bankRef 外部银行参考号 + genOrderNo 生成函数——数据结构变更）——旧快照（7）缺单号字段，重置展示完整 mock
// 9：2026-08-14 资金审核抽屉整改（dr1/wr1 拆 bank/cardNo 字段 + bankCards 补 cardNo 完整户口号码 + 提交函数拆参——数据结构变更）——旧快照（8）bankCard 单字符串不兼容，重置
// 10：2026-08-14 资金审核体验（deposit/withdrawRequests 扩充至各 4 条覆盖 pending/approved/rejected 多用户多币种——数据集合变更）——旧快照（9）仅各 1 条，重置体验筛选 4 态
// 11：2026-08-14 资金流水查询体验（transactions 4→22 条覆盖 5 类型 + 06-08 月多日期区间——数据集合变更）——旧快照（10）仅 4 条，重置体验类型/时间/搜索/分页
// 12：2026-08-14 投后分红（新增 dividendRequests + holdings.dividendReceived + transactions type dividend——数据结构变更）——旧快照（11）无分红实体，重置展示新功能
// 13：2026-08-14 SPV 管理（新增 spvs 投后资产档案实体——数据结构变更）——旧快照（12）无 SPV 档案，重置展示新功能
// 14：2026-08-14 通知触达广播台账化（新增 broadcastLogs 广播台账实体 + NOTICE_TYPE_META——数据结构变更）——旧快照（13）无广播台账，重置展示新功能
// 15：2026-08-14 PI 认证独立审核流（新增 piSubmissions 独立实体 + PI_STATUS + KYC 不再自动置 PI——数据结构变更）——旧快照（14）无 PI 审核队列且 isPI 与 KYC 捆绑，重置展示独立审核
// 16：2026-08-14 系统配置页整改（amountPresets 可配置化 + 新增 platformAccounts 平台资金账户——数据结构变更）——旧快照（15）无档位配置/资金账户，重置展示新功能
// 17：2026-08-14 配置页清单化（新增 platformBrand 平台品牌信息——数据结构变更）——旧快照（16）无品牌信息，重置展示新配置项
// 18：2026-08-15 SPV 签署证据台账（新增 signingEvidence 实体 + spvs 加 agreementDocUrl/agreementVersion/agreementHash 协议引用——数据结构变更）——旧快照（17）无签署证据/协议字段，重置展示合规留痕
// 19：2026-08-19 线下资金闭环（平台账户改星展 + bankCards 白名单字段 + depositRequests 凭证/requires_evidence 态 + 新增 exchangeRequests/verificationRequests/eddaAuth + usd/cny frozen——数据结构变更）——旧快照（18）缺新字段，重置展示新功能
// 20：2026-08-20 入金核销体验数据扩充（depositRequests 新增 dr6-dr9 待处理覆盖多币种/多通道/多银行 + dr10/dr11 已通过带 actualAmount 差异留痕——数据集合变更）——旧快照（19）缺体验数据，重置展示核销场景
// 21：2026-08-20 凭证可查看 + 实际到账改手工录入（evidence 增加 preview 模拟银行回单字段 + 上传/补传自动生成；approveDepositRequest 注释更新为方案 B——数据结构变更）——旧快照（20）凭证无预览且核销预填，重置展示新流程
// 21：2026-08-20 凭证可查看 + 实际到账改手工录入（evidence 增加 preview 模拟银行回单字段 + 上传/补传自动生成；approveDepositRequest 注释更新为方案 B——数据结构变更）——旧快照（20）凭证无预览且核销预填，重置展示新流程
// 22：2026-08-21 SPV 计划募集金额 + 获配实际配额（spvs 加 planAmount 字段——数据结构变更）——旧快照（21）SPV 无计划募集锚点无法展示认缴进度，重置展示新字段
// 23：2026-08-21 冲刷开发期 HMR 竞态脏快照（v22 改动过程中旧闭包把无 planAmount 的 spvs 以 v23 落盘）——仅开发环境影响，重置后 mock 为权威初始态
// 24：2026-08-21 持仓退出事件驱动重构（exitRequests 审批域删除，新增 exitEvents 分配事件实体 + 盈亏拆分/Carry 计算——数据结构变更）——旧快照（23）为"随时赎回"旧模型，重置展示新流程
// 26：2026-08-24 在线客服双端闭环（新增 supportTickets 会话实体 + 角色权限管理——数据结构变更）——旧快照（25）无客服会话，重置展示双端对话
// 27：2026-08-27 合规功能 T1-T11（amlFlags 统一 PRD 结构 {type,level,triggeredAt,resolvedAt,resolvedBy,resolutionNote}；transaction amlFlags string→object；
//     新增大额交易审查/异常检测/STR/EDD mock 数据；新增 ekycResult 字段——数据结构变更）——旧快照（26）amlFlags 字段不齐且缺合规实体演示数据，重置展示完整合规工作台
// 28：2026-09-15 协议签署实践对齐（signingEvidence 字段改造 envelopeId→signedRef + signatureImage/source；
//     新增 agreementRecords 协议签署留痕 / termsState 条款版本——数据结构变更）——旧快照（27）签署证据无签名图/来源，重置展示 APP 内签署闭环
// 30：2026-09-15 KYC 回归纯 CDD（用户裁决：KYC 内「用户声明」「电子签名法律效力」模块移除——签署责任收敛到注册/PI/SPV 三节点；
//     预置 kycSubmissions 快照与 submitKyc 写入的 signatureImage/kycAgreementVersion/kycAgreedAt 字段删除、agreementRecords 预置 ar2 删除——数据结构变更）
//     ——旧快照（29）KYC 数据含幽灵签名字段，重置后 KYC 链路无签署残留
// 31：2026-09-22 2FA 双重验证体系（新增 userSecurityStore 用户安全档案持久化：GA/Passkey/冻结/安全历史/紧急登录中间态
//     ——数据结构变更）——旧快照（30）无安全档案，重置展示完整 2FA 矩阵
// 32：2026-10-15 集团品牌令：APP 名称统一 HKBTC（platformBrand/基金名/活动/后台账号邮箱/法务文本全量替换
//     ——数据内容变更）——旧快照（31）持久化层带「财富/Wealth Capital」旧品牌，重置后以 HKBTC mock 为权威初始态
// 33：2026-10-19 帮助 FAQ 三语化 + 后台可配置（faqItems 结构升级为 AG 三语对象——数据结构变更）——旧快照（32）FAQ 为纯字符串，重置后用新结构
// 34：2026-10-19 清理配置走查期间的 FAQ 测试条目（走查新增数据经 Storage 落盘后，reset 钩子按设计不还原配置类数据，以版本递进恢复出厂）
// 35：2026-10-21 首期上架命名定版：APP 名称 HighBlock（platformBrand/基金名/研究院/账号邮箱/附件名/ics 全量替换；上架主体 HighBlock Securities Limited
//     ——数据内容变更）——旧快照（34）持久化层带 HKBTC 品牌，重置后以 HighBlock mock 为权威初始态
// 36：2026-10-21 牌照号回填真实值 (F)256390（platformBrand.licenseNo，BLA1234 为 mock 假号）——数据内容变更。
//     ⚠ 教训：platformBrand 属快照恢复范围，改其任何字段必须同步升 STATE_VERSION——35 升版先于牌照号修改，
//     老会话 v35 快照的旧 licenseNo 复活，About 页显示回 BLA1234（用户实测发现）
// 37：2026-10-21 剥离短信通道（登录/注册/找回/2FA/敏感操作改邮箱；账户级手机移除；活动报名手机保留
//     ——数据内容与结构变更）——旧快照（36）含手机号与短信文案，重置后以邮箱单通道 mock 为权威初始态
// 38：2026-10-21 上架/持牌主体全称定稿 HighBlock Securities Limited（platformBrand.nameFullZh/nameEn +
//     上架材料/会议材料全量替换）——platformBrand 属快照恢复范围，必须升版，避免旧主体名复活
// 39：2026-10-21 修复 PI 队列错挂（pi1 陈美琪不再挂 u3）+ PI 状态派生不再依赖 currentUser 单例
// 40：2026-10-21 陈美琪 KYC k1 + PI pi1 统一到独立账号 u35（避免与 u8 赵明轩重复 userId）
// 41：2026-10-21 补 u2/u3 专属客户经理映射（testAccounts.accountManager 与后台投资人视图对齐）
// 42：2026-10-22 RO 合规整改 10 条一次性落地——① 牌照号 (F)256390 → BWW124 且全端统一 SFC NO 措辞（无 CE No.）；
//     ② 登录页「登录您的账户」→「登录专属账户」，开户闸门去「基金服务」措辞；③ 申购热度（投资人名单 + 我的位次）
//     与热度页整块移除；④ 申购链路改问卷口径（了解详情 / 问卷调查 / 文件已提交 / 新增「无意向」档位、删 300 万档）；
//     ⑤ SPV 概念整体移除（spvs 档案 / 签署证据台账 / APP 内签署页 / 投后分红 SPV 粒度 / 冻结扣款残留一并下线）；
//     ⑥ 合规报告（页面 + 数据 + FAQ）移除；⑦ 后台「申购记录」→「问卷记录」，状态展示改 文件已提交 / 客户经理跟进中 / 已完成
//     ——数据结构与数据内容变更，旧快照（41）含 SPV 档案与旧牌照号，重置后以新口径 mock 为权威初始态
// 44：2026-10-22 牌照范围 9 类 → 1/4/9 类（正式风险披露声明载明 Type 1/4/9，platformBrand 属快照范围须升版）
// 43：2026-10-22 问卷档位定版（仅保留 无意向 / 100万 / 500万 / 自定义，删 1000 万档）
//     ——amountPresets 属快照恢复范围，必须升版，否则老会话（42）恢复旧五档数组，界面仍显示 1000 万
// 45：2026-10-29 充值页重构——platformAccounts 增国际电汇字段（bankNameEn/swift/bankCode/bankAddress），
//     户名改客户资金账户口径；入金申请增对账三元组（refCode/payerRef/transferDate）。
//     ——platformAccounts 属快照恢复范围，不升版则老会话（44）恢复成只有 4 个字段的账户，
//     APP 侧 SWIFT / 银行地址渲染为「—」（与 v36 牌照号复活同类事故）
// 47：2026-10-29 资金明细归并（资金申请页并入资金记录 → 「资金明细」；同一笔钱只出一次：
//     未成功的申请单走申请形态、已记账走流水形态）+ 首期下线换汇（exchangeRequests 清空、
//     4 条 exchange 流水移除、后台换汇 tab 摘除）
//     ——exchangeRequests / transactions 均属快照恢复范围，不升版老快照会复活换汇单与流水
// 48：2026-11-02 bankCards 补 bc9（吴世昌 ****7711，vr1 白名单验证单引用的卡）+ 白名单抽屉批准校验返回值。
//     ——bankCards 属快照恢复范围（本日刚入快照），升版前旧快照（无 bc9）恢复后 vr1 审批仍因找不到卡静默失败
// 49：2026-11-02 vr1/bc9 归属 u13 → u6（吴世昌用户档案 INV-0006 = u6；u13 为种子幽灵 id，用户页银行户口归档与
//     定向通知按 userId 过滤时对不上人）——verificationRequests/bankCards 属快照恢复范围，须升版
// 49→50（2026-11-02）：资金流水新增 reqId（审批流水 → 用户侧资金申请详情回链）；旧快照的流水无该字段，升版重置业务数据使新链路生效（语言/登录态保留）
// 50→51（2026-11-02）：fo-seed-4 驳回理由改现行流程口径（合规复核未通过）；fundOrders 属快照恢复范围，不升版旧快照保留旧文案
// 51→52（2026-11-02）：fo-seed-4 驳回理由定稿「产品方调整募集安排，本笔申购未能配售」（资金来源审查归入金环节、
//     申购不再二审；撤销类理由与 cancelFundOrder 的「已撤销」状态语义混淆）；fundOrders 属快照恢复范围
// 52→53（2026-11-02）：历史导入流水（deposit/withdraw 共 11 条）补 bank/cardNo，TransactionDetail 加「付款/收款账户」行
//     与申请单页公共字段对齐——transactions 属快照恢复范围，不升版旧快照的流水无该字段，账户行不显示
// 53→54（2026-11-03）：多币种闭环——platformAccounts 增美元收款账户 depositUsd，funds 增美元份额 f1-usd。
//     两者都在快照恢复范围；platformAccounts 的 restore 是「删光当前键再按快照重建」，
//     不升版老快照会把 depositUsd 直接删掉，APP 侧美元入金账户消失。
// 54→55（2026-11-03）：钱包种入美元演示余额 130,000——wallet 属快照恢复范围，
//     不升版旧快照会把 usd.balance 读回 0，出金 USD 与美元基金仍然演示不了。
// 55→56（2026-11-03）：后台多币种同步——platformAccounts 增 withdrawUsd（打款账户按币种取），
//     usd 余额 130,000→150,000 并种入 USD 待处理充值单 dr12 / 提现单 wr5。
//     platformAccounts 的 restore 是「删光当前键再按快照重建」，不升版会把 withdrawUsd 删掉；
//     单据数组同属恢复范围，不升版旧快照里没有这两条 USD 待办，审核分支在后台恒空。
// 56→57（2026-11-03）：白名单验证单补 cardNo 完整户口号码快照（vr1/vr2 + submitCardVerification），
//     验证抽屉「户口号码」对齐充值/出金单显示明文——此前只有验证单显示脱敏 ****，审核口径不一致；
//     verificationRequests 属快照恢复范围，不升版旧快照的验证单无该字段，抽屉兜底回退 maskedNo。
// 57→58（2026-11-04）：银行户口四态 + 卡审核 + 首充加白 + 出金费用 + 撤单。
//     bankCards 新增 accountType/region/proofImage/reviewStatus（属快照恢复范围，旧快照缺字段会让
//     地区空白、名额计数异常、审核列表错乱）；verificationRequests 下线（验证并入充值链路）；
//     withdrawRequests 新增 feeRate/feeAmount/netAmount/cardId/region 快照与 cancelled 终态。
//     load 时为旧快照逐条补默认字段（「默认值为底 + 快照覆盖」不作废）。
// 58→59（2026-11-04）：wr1 由待审核改为已打款（见种子注释：三张已验证卡都挂在途单会让「停用」
//     在演示里永远失败）。withdrawRequests 属快照恢复范围，不升版旧快照里 wr1 仍是 pending。
// 59→60（2026-11-05）：取消「已停用」态（只留移除），种子 bc12（已停用卡）移除。
//     bankCards 属快照恢复范围，不升版旧快照里仍会读到 whitelistStatus='disabled' 的卡，
//     而代码已无该状态分支——这类卡会以「未知状态」出现在列表里。
// 60→61（2026-11-05）：补 KYC 中间态演示种子（郑嘉文 k8 + 首个户口 bc-k8 + 首充单 dr-k8）。
//     kycSubmissions / bankCards / depositRequests 均属快照恢复范围，不升版旧快照里没有这条链路，
//     后台「待首充」标识与「银行转账认证」抽屉区块在老浏览器里恒空。迁移为追加（按 id 去重），不清空现有数据。
// 61→62（2026-11-09）：银行户口取消前置人工审核。新添加卡直通「已通过、待首充」，户口资料随首充核销
//     一并核对（参考代码 + 到账付款人姓名与客户实名一致 + 户口资料），后台改事后复核（仅拒绝）。
//     bankCards 属快照恢复范围，旧快照里 reviewStatus='pending' 的卡在新链路下没有审核队列可进，
//     会永远卡在「审核中」且不可用于充值——迁移统一转 approved（待首充）。
// 69→70（2026-12-01）：演示数据补齐「状态 × 参与方式」六种组合（验收时发现线下只有已过期一场）。
//     e2 改线下 + 今天当前小时（进行中），e7 改线下（即将开始）；两场的 joinUrl 置空。
//     type / location / joinUrl 均在 CONTENT_FIELDS 内，旧快照的活数据、各版本快照与审批单同步改写。
// 70→71（2026-12-01）：线下场次补容量（e2 = 40、e7 = 120）。
//     原来只有 e3 有容量，e2/e7 的列表只能显示「N 人報名」，详情页的余位进度条也不出现。
//     capacity 在 CONTENT_FIELDS 内，旧快照的活数据、各版本快照与审批单同步改写并重算指纹。
// 73→74（2026-12-05）：APP 名称回退 HighBlock（合规裁定：名称须与持牌主体一致，撤销 12-02 的 HKBTC 改名）。
//     快照 platformBrand.nameZh 回退并删 entityShort；《公司简介》《牌照及监管信息》换 v1.2 新种子。
//     platformBrand 属快照恢复范围，不升版旧会话继续显示 HKBTC（35 号版本同类教训）。
// 77→78（2026-12-14）：咨询线索新增 source（rwa / project / direct）与 RWA 的 email / message / ref。
//     旧快照里的线索没有 source，后台「来源」列会全部落到兜底；迁移按 projectId 回填，幂等。
// 79→80（2026-12-15）：数币法币通道（VATP）——新增充币自动兑换授权（vatp-auto-convert）。
//     旧快照 agreementRecords 没有 u1 的签署记录，恢复后 hasAgreedVatp() 为 false，
//     会把代码默认 enabled 的开关强制关掉（与 mmfSweep 同款判据）；迁移补一条幂等签署种子。
const STATE_VERSION = 80;

// ========== 快照迁移（2026-11-05） ==========
// 机制：load 时按版本逐级跑迁移函数，跑不到 STATE_VERSION 才整体丢弃。
// 目的：升版不再等于「用户数据清零」。此前 load 只比较版本号是否相等，不等就 return false——
// 每次改种子或状态机，用户已填的 KYC、已提交的单据、协议同意记录、后台 CRUD 内容全部回到默认。
// 边界：只给「结构变化可逆推」的版本补迁移函数；没补的版本仍按旧行为丢弃（安全兜底，
// 宁可重来也不要用半新半旧的数据）。迁移函数必须是纯数据变换（不读写 localStorage、不 push 通知）。
const SNAPSHOT_MIGRATIONS = {
  // 79 → 80（2026-12-15）：补 u1 的「充币自动兑换」签署种子（ar-vatp-seed），幂等。
  79: (data) => {
    const rows = Array.isArray(data.agreementRecords) ? data.agreementRecords : [];
    const has = rows.some((r) => r && r.userId === 'u1' && r.type === 'vatp-auto-convert');
    if (!has) rows.unshift({
      id: 'ar-vatp-seed', userId: 'u1', type: 'vatp-auto-convert',
      agreementIds: ['vatp-auto-convert'], versions: [VATP_AUTO_TERMS.version],
      termsVersion: VATP_AUTO_TERMS.version,
      signedAt: '2026-12-14 09:30:00', signatureImage: null,
    });
    data.agreementRecords = rows;
    return data;
  },
  // 78 → 79（2026-12-15）：基金详情极简化——删除不再展示/不再维护的字段：
  // manager / managerNote / parties / underlyingAssets / strategy。
  // 产品介绍与投资策略合并为一个 description；旧种子描述精确映射为新文案（自定义描述保留）。
  78: (data) => {
    const drop = ['manager', 'managerNote', 'parties', 'underlyingAssets', 'strategy'];
    const DESC = {
      '聚焦人工智能、数据中心及算力基础设施等AI产业链投资机会。': '聚焦人工智能、数据中心及算力基础设施等 AI 产业链投资机会，主动管理并围绕 AI 产业链配置。',
      '通过合规渠道参与一级/优先配置等机会，具体安排以基金文件及客户经理沟通为准。': '通过合规渠道参与美股 IPO 一级配置与优先配售，分散打新；具体安排以基金文件及客户经理沟通为准。',
      'AIDC 基金的美元计价份额，仅接受美元资金申购，不与其他币种互转。': 'AIDC 基金的美元计价份额，聚焦人工智能、数据中心及算力基础设施等 AI 产业链投资机会；仅接受美元资金申购，不与其他币种互转。',
      '主要投资于短期存款、存款证及高流动性货币市场工具，为闲置资金提供低风险的停泊选择。': '主要投资于短期存款、存款证及高流动性货币市场工具；以本金稳定与流动性为先，收益按净值体现，不另计利息。',
      '配置于股票多空、事件驱动、宏观与相对价值等多策略子基金，按月度开放申赎。': '配置于股票多空、事件驱动、宏观与相对价值等多策略子基金；由管理人挑选并动态调整子基金权重，控制单一策略与单一管理人的集中度，按月度开放申赎。',
    };
    (data.funds || []).forEach((f) => {
      if (!f || typeof f !== 'object') return;
      drop.forEach((k) => delete f[k]);
      if (DESC[f.description]) f.description = DESC[f.description];
    });
    return data;
  },
  // 77 → 78（2026-12-14）：咨询线索补 source；旧行按 projectId 推导（项目咨询 / 立即咨询）。
  77: (data) => {
    (data.consultLeads || []).forEach((l) => {
      if (!l || typeof l !== 'object') return;
      if (!CONSULT_LEAD_SOURCES.includes(l.source)) l.source = l.projectId ? 'project' : 'direct';
    });
    return data;
  },
  // 76 → 77（2026-12-14）：最短持有期确认是历史遗留字段，从基金产品模型删除。
  // 旧快照里的 fund.minHoldMonths 一并清掉；该字段从未参与赎回判定（判定只读 lockMonths）。
  76: (data) => {
    (data.funds || []).forEach((f) => { if (f && typeof f === 'object') delete f.minHoldMonths; });
    return data;
  },
  // 75 → 76（2026-12-10）：新增数法转换配置与订单；旧快照保留原样，缺 key 用种子。
  75: (data) => data,
  // 74 → 75（2026-12-10）：新增功能开关覆盖层；基金货架收窄到 5 只自营私募，
  // 旧快照里 f3–f6（合作代销）的订单/持仓/对账单一并清掉，避免详情页找不到产品。
  74: (data) => {
    const removed = new Set(['f3', 'f4', 'f5', 'f6']);
    ['fundOrders', 'fundHoldings', 'fundStatements'].forEach((key) => {
      if (Array.isArray(data[key])) {
        data[key] = data[key].filter((row) => !removed.has(row?.fundId));
      }
    });
    delete data.interests;
    return data;
  },
  // 71 → 72：项目模型重建（2026-12-01）。项目由「申购标的」改为「投研档案」，72 条整批替换，
  // p1..p6 的语义已变（旧 QuantumCore 等虚构公司不再存在），旧快照里的项目内容、咨询记录、
  // 项目发布档案与新种子不同源——留着会拼出「旧公司内容 + 新审批单」的混合体。
  // 处理：整批回种子重建；路演与项目移除。基金持仓/委托等其它域不受影响。
  71: (data) => {
    delete data.projects;
    delete data.subscriptions;
    delete data.publishRecords;
    delete data.publishApprovals;
    (data.events || []).forEach((e) => { if (e) e.projectId = null; });
    return data;
  },
  // 72 → 73：品牌改名 HighBlock → HKBTC（2026-12-02 RO 确认）。平台对外品牌名改 HKBTC，
  // 持牌主体 HighBlock Securities Limited 不变；法务签署文本 {{BRAND}} 改由 entityShort 插值（保持 HighBlock）。
  // 处理：旧快照 brand 改名并补 entityShort；《公司简介》《牌照及监管信息》替换为新种子（v1.1）；
  // 基金产品 manager 旧值 'HighBlock Asset Management' 精确映射为持牌主体全称。幂等。
  72: (data) => {
    if (data.platformBrand) {
      data.platformBrand = {
        ...data.platformBrand,
        nameZh: 'HKBTC',
        entityShort: data.platformBrand.entityShort || 'HighBlock',
      };
    }
    if (Array.isArray(data.agreements)) {
      data.agreements = data.agreements.map((a) => {
        if (!a || (a.id !== 'company-profile' && a.id !== 'license-info')) return a;
        const seed = agreements.find((x) => x && x.id === a.id);
        return seed || a;
      });
    }
    if (Array.isArray(data.funds)) {
      data.funds = data.funds.map((f) => (f && f.manager === 'HighBlock Asset Management')
        ? { ...f, manager: 'HighBlock Securities Limited' }
        : f);
    }
    return data;
  },
  // 73 → 74：撤销 HKBTC 改名（2026-12-05 合规裁定：APP 名称不可改，须与持牌主体一致）。
  // 处理：旧快照平台名回 HighBlock 并删 entityShort；两份公司文件替换为 v1.2 种子（删「母公司品牌」句）。幂等。
  73: (data) => {
    if (data.platformBrand) {
      data.platformBrand = { ...data.platformBrand, nameZh: 'HighBlock' };
      delete data.platformBrand.entityShort;
    }
    if (Array.isArray(data.agreements)) {
      data.agreements = data.agreements.map((a) => {
        if (!a || (a.id !== 'company-profile' && a.id !== 'license-info')) return a;
        const seed = agreements.find((x) => x && x.id === a.id);
        return seed || a;
      });
    }
    return data;
  },
  // 59 → 60：取消「已停用」态（只留移除）。
  // 旧快照里 whitelistStatus='disabled' 的卡在新代码里没有任何分支会处理，会以未定义状态
  // 出现在列表且状态为空。这类卡转为「已拒绝」（用户可见、可自行移除重加）。
  59: (data) => {
    if (Array.isArray(data.bankCards)) {
      data.bankCards = data.bankCards.map(c => (c && c.whitelistStatus === 'disabled')
        ? { ...c, whitelistStatus: 'rejected', reviewStatus: 'rejected', reviewReason: '该户口已移除（历史数据迁移）' }
        : c);
    }
    return data;
  },
  // 60 → 61：追加 KYC 中间态演示种子（按 id 去重，不覆盖用户已有数据）
  60: (data) => {
    const addOnce = (arr, item) => (Array.isArray(arr) && !arr.some(x => x && x.id === item.id)) ? [...arr, item] : arr;
    data.kycSubmissions = addOnce(data.kycSubmissions, KYC_MID_SUBMISSION);
    data.bankCards = addOnce(data.bankCards, KYC_MID_CARD);
    data.depositRequests = addOnce(data.depositRequests, KYC_MID_DEPOSIT);
    return data;
  },
  // 61 → 62：银行户口取消前置人工审核。旧快照里 reviewStatus='pending' 的卡统一转「已通过、待首充」
  // （新链路下户口资料随首充核销核对）。纯数据变换：只改 reviewStatus，不动 whitelistStatus / 验证字段。
  61: (data) => {
    if (Array.isArray(data.bankCards)) {
      data.bankCards = data.bankCards.map(c => (c && c.reviewStatus === 'pending')
        ? { ...c, reviewStatus: 'approved' }
        : c);
    }
    return data;
  },
  // 62 → 63：银行户口状态机收敛（2026-11-09）。「已拒绝」改为「已停用」（平台侧风控停用，可恢复），
  // 删除 reviewStatus 子态（单一事实源 = whitelistStatus）。suspendedFrom 供恢复还原：
  // 原卡验证过（verifiedAt 有值）→ verified，否则 → unverified。
  62: (data) => {
    if (Array.isArray(data.bankCards)) {
      data.bankCards = data.bankCards.map(c => {
        if (!c) return c;
        const next = { ...c };
        delete next.reviewStatus;
        if (next.whitelistStatus === 'rejected') {
          next.whitelistStatus = 'suspended';
          if (!next.suspendedFrom) next.suspendedFrom = c.verifiedAt ? 'verified' : 'unverified';
          if (!next.suspendedAt) next.suspendedAt = c.reviewedAt || null;
          if (!next.suspendedBy) next.suspendedBy = c.reviewedBy || null;
        }
        return next;
      });
    }
    return data;
  },
  // 63 → 64：委托协议取消「草稿」（2026-11-20）。协议是线下签署后录入，系统里不存在未签草稿；
  // 旧 draft 统一转 active，缺签署日用 createdAt 的日期补、生效日取签署日。
  // 缺 CE 的记录保留（列表已标「未填，不能开户」），不编造 CE。
  63: (data) => {
    if (Array.isArray(data.mandateAgreements)) {
      data.mandateAgreements = data.mandateAgreements.map(ag => {
        if (!ag || ag.status !== 'draft') return ag;
        const signedAt = ag.signedAt
          || (ag.createdAt ? `${String(ag.createdAt).slice(0, 10)} 00:00:00` : '');
        return { ...ag, status: 'active', signedAt, effectiveAt: ag.effectiveAt || signedAt };
      });
    }
    return data;
  },
  // 64 → 65：日结单不再持久化（2026-11-25）。旧快照里的 dailyStatements 是「用当天持仓
  // 生成的历史快照」——留着只会继续印错数，直接丢弃；之后任一天都按结算日回算。
  64: (data) => {
    if (data && Object.prototype.hasOwnProperty.call(data, 'dailyStatements')) {
      delete data.dailyStatements;
    }
    return data;
  },
  // 65 → 66：文案合规中性化（邀请码放开前统一口径，2026-11-30）。
  // ① stage 枚举 'Pre-IPO轮' → '未上市'（法务/RO 正式口径，原占位「成熟期」弃用）；② 项目/路演/意向种子去卖方分发语与上市时间表
  //（roundNote 六条、ipoPlan 置 null、e6 去 IPO 语、p4 去「分配完成」叙事）；
  // ③ 发布审批 payloadSnapshot / live 快照同步映射——否则指纹失配，发布页全量误报「待重审」。
  // 全部整串精确映射（不做子串替换），不碰审批批注等其他文案。
  65: (data) => {
    const MAP = new Map([
      ['Pre-IPO轮', '未上市'],
      ['公司释放少量老股供专业投资者参与，额度有限，以平台与项目方协调结果为准。', '项目资料可供专业投资者参考；如需进一步了解，请联系客户经理。'],
      ['公司开放少量新增份额给专业投资者，额度优先分配。', '项目资料持续更新中；如需进一步了解，请联系客户经理。'],
      ['公司定向释放少量份额供专业投资者参与。', '项目资料供专业投资者参考；如有兴趣请登记意向，客户经理将线下跟进。'],
      ['本轮份额已全部完成分配，项目处于上市筹备阶段。', '项目资料已归档，仅供查阅参考。'],
      ['本项目尚未正式开放份额，平台正在收集投资人意向，随后与项目方协调额度。', '项目资料整理中，意向登记尚未开放。'],
      ['公司释放少量份额，优先满足已有意向的投资人。', '项目资料供专业投资者参考；已登记意向者将由客户经理线下跟进。'],
      ['目标港股 / 美股 IPO，预计 2028 年递交上市申请', null],
      ['目标港股 18A 上市，预计 2027 年递交上市申请', null],
      ['目标港股 IPO，预计 2028 年启动上市筹备', null],
      ['已启动港股上市筹备，预计 2027 年递交 A1，目标港股主板', null],
      ['目标港股 IPO，预计 2028-2029 年', null],
      ['目标港股 IPO，预计 2028 年递交上市申请', null],
      ['GreenCell Energy 专注于下一代固态电池的研发与生产。其半固态电池产品已于2025年实现量产，获得3家主流车企订单。公司计划于2027年在香港联交所主板上市，本轮为Pre-IPO轮融资。', 'GreenCell Energy 专注于下一代固态电池的研发与生产。其半固态电池产品已于2025年实现量产，获得3家主流车企订单。'],
      ['GreenCell 上市前投资人交流会', 'GreenCell 投资人交流会'],
      ['GreenCell管理层介绍上市筹备进展、未来发展战略及Pre-IPO轮投资条款。', 'GreenCell管理层介绍公司经营进展与未来发展战略。'],
      ['上市筹备进展汇报', '经营进展回顾'],
      ['Pre-IPO 轮投资条款解读', '公司治理与研发规划介绍'],
      ['管理层首次披露上市筹备细节', '管理层分享公司近期经营进展'],
      ['CEO 亲自拆解本轮投资机会与份额分配机制', 'CEO 分享公司技术路线与最新经营进展'],
      ['意向已登记，等待线下协调额度', '咨询已登记，客户经理将跟进'],
      // p4 highlight（数组条目无法删除，映射为事实性中性句）
      ['已启动港股上市筹备，预计2027年提交A1', '产品量产与客户合作进展持续更新'],
    ]);
    const walk = (node) => {
      if (typeof node === 'string') return MAP.has(node) ? MAP.get(node) : node;
      if (Array.isArray(node)) return node.map(walk);
      if (node && typeof node === 'object') {
        for (const k of Object.keys(node)) node[k] = walk(node[k]);
      }
      return node;
    };
    walk(data);
    // p4 尽调材料：删「招股书草案」（发售文件语义，RO 平台不得展示）
    (data.projects || []).forEach((p) => {
      if (Array.isArray(p.documents)) p.documents = p.documents.filter((d) => d && d.name !== '招股书草案.pdf');
    });
    // 指纹同步重算（手法同 reanchorSeedDates 先例）：快照文案已变，live/prevLive/archived
    // 与审批单指纹不重算，会把全部内容误判「有修改待重审」、种子在审单过不了签发门复验。
    (data.publishRecords || []).forEach((rec) => {
      if (!rec) return;
      ['live', 'prevLive', 'archived'].forEach((k) => {
        const ver = rec[k];
        if (ver && ver.payloadSnapshot) ver.fingerprint = fingerprintContent(ver.payloadSnapshot);
      });
    });
    (data.publishApprovals || []).forEach((a) => {
      if (!a || !a.payloadSnapshot) return;
      a.contentFingerprint = fingerprintContent(a.payloadSnapshot);
      (a.timeline || []).forEach((t) => { t.contentFingerprint = a.contentFingerprint; });
    });
    return data;
  },
  // 66 → 67：法务/RO 正式口径落位（2026-11-30）。
  // ① stage 占位「成熟期」→ 正式口径「未上市」——v66 从未发布但本机 dev server 快照已是 v66，
  //    故 65→66 的 MAP 目标值同步直达「未上市」，本迁移承接已是 v66 的快照（幂等）；
  // ② 审计日志种子「上市计划」→「发展阶段说明」（上轮漏网，日志进快照恢复范围）；
  // ③ SpaceX 交易 note 死数据「上市前老股受让」→「未上市股份受让」（零渲染，防未来渲染踩线）。
  // 指纹同步重算照抄 65→66（快照文案变了，不重算 = 发布页全量误报「待重审」）。
  66: (data) => {
    const MAP = new Map([
      ['成熟期', '未上市'],
      ['编辑项目资料（估值/上市计划）', '编辑项目资料（估值/发展阶段说明）'],
      ['上市前老股受让（按成本估值）', '未上市股份受让（按成本估值）'],
    ]);
    const walk = (node) => {
      if (typeof node === 'string') return MAP.has(node) ? MAP.get(node) : node;
      if (Array.isArray(node)) return node.map(walk);
      if (node && typeof node === 'object') {
        for (const k of Object.keys(node)) node[k] = walk(node[k]);
      }
      return node;
    };
    walk(data);
    (data.publishRecords || []).forEach((rec) => {
      if (!rec) return;
      ['live', 'prevLive', 'archived'].forEach((k) => {
        const ver = rec[k];
        if (ver && ver.payloadSnapshot) ver.fingerprint = fingerprintContent(ver.payloadSnapshot);
      });
    });
    (data.publishApprovals || []).forEach((a) => {
      if (!a || !a.payloadSnapshot) return;
      a.contentFingerprint = fingerprintContent(a.payloadSnapshot);
      (a.timeline || []).forEach((t) => { t.contentFingerprint = a.contentFingerprint; });
    });
    return data;
  },
  // 67 → 68：路演标题压缩（2026-12-01）。封面标题 17px 只能放一行，四条标题在 390px 上折行，
  // 逐条改短；报名名单里的 eventName 是标题的冗余副本，一并映射（同 65→66 的手法）。
  // 指纹同步重算：快照里 live/prevLive/archived 与审批单的 payloadSnapshot.title 变了，
  // 不重算 = 发布页全量误报「有修改待重审」、种子在审单过不了签发门复验。
  67: (data) => {
    const MAP = new Map([
      ['QuantumCore 线上路演 — 量子计算的商业化路径', 'QuantumCore 量子计算路演'],
      ['SkyNet 产品演示会 — AMR 仓储自动化解决方案', 'SkyNet 仓储自动化演示'],
      ['Aurora FinTech — RWA 代币化如何改变私募市场', 'Aurora FinTech：RWA 与私募市场'],
      ['2026 夏季私募市场展望 — 新经济赛道投资策略', '2026 夏季私募市场展望'],
    ]);
    const walk = (node) => {
      if (typeof node === 'string') return MAP.has(node) ? MAP.get(node) : node;
      if (Array.isArray(node)) return node.map(walk);
      if (node && typeof node === 'object') {
        for (const k of Object.keys(node)) node[k] = walk(node[k]);
      }
      return node;
    };
    walk(data);
    (data.publishRecords || []).forEach((rec) => {
      if (!rec) return;
      ['live', 'prevLive', 'archived'].forEach((k) => {
        const ver = rec[k];
        if (ver && ver.payloadSnapshot) ver.fingerprint = fingerprintContent(ver.payloadSnapshot);
      });
    });
    (data.publishApprovals || []).forEach((a) => {
      if (!a || !a.payloadSnapshot) return;
      a.contentFingerprint = fingerprintContent(a.payloadSnapshot);
      (a.timeline || []).forEach((t) => { t.contentFingerprint = a.contentFingerprint; });
    });
    return data;
  },
  // 68 → 69：线下活动地址补区域（2026-12-01）。香港地址写法是「区 → 街道门牌 → 大厦 → 楼层」，
  // 种子里原来缺了最前面的区域，地图与快递识别都依赖它。只补前缀，不重排顺序。
  // 指纹同步重算照抄 67→68（location 在 CONTENT_FIELDS 白名单里，进发布快照）。
  68: (data) => {
    const MAP = new Map([
      ['香港科学园 科技大道西 8 号 QuantumCore 量子计算中心 3 楼', '新界沙田 香港科学园 科技大道西 8 号 QuantumCore 量子计算中心 3 楼'],
    ]);
    const walk = (node) => {
      if (typeof node === 'string') return MAP.has(node) ? MAP.get(node) : node;
      if (Array.isArray(node)) return node.map(walk);
      if (node && typeof node === 'object') {
        for (const k of Object.keys(node)) node[k] = walk(node[k]);
      }
      return node;
    };
    walk(data);
    (data.publishRecords || []).forEach((rec) => {
      if (!rec) return;
      ['live', 'prevLive', 'archived'].forEach((k) => {
        const ver = rec[k];
        if (ver && ver.payloadSnapshot) ver.fingerprint = fingerprintContent(ver.payloadSnapshot);
      });
    });
    (data.publishApprovals || []).forEach((a) => {
      if (!a || !a.payloadSnapshot) return;
      a.contentFingerprint = fingerprintContent(a.payloadSnapshot);
      (a.timeline || []).forEach((t) => { t.contentFingerprint = a.contentFingerprint; });
    });
    return data;
  },
  // 69 → 70：演示数据补齐「状态 × 参与方式」六种组合（2026-12-01 验收反馈）。
  // 原来七个场次里线下只有 e3 一场且已过期——即将开始与进行中都没有线下样例可看。
  // 改 e2（线下 · 进行中）与 e7（线下 · 即将开始），线上样例仍是 e1 / e5 / e6。
  // type / location / joinUrl / joinNote 都在 CONTENT_FIELDS 白名单里，进发布快照，
  // 所以活数据、live/prevLive/archived 快照与审批单要一起改并重算指纹（照抄 68→69）。
  69: (data) => {
    const PATCH = {
      e2: {
        type: 'offline',
        location: '香港岛 中环 干诺道中 8 号 交易广场 2 座 38 楼 HighBlock 会议室',
        joinUrl: null,
        joinNote: '线下 · 请按活动地址前往。',
      },
      e7: {
        type: 'offline',
        location: '香港岛 湾仔 博览道 1 号 香港会议展览中心 展览厅 3E',
        joinUrl: null,
        joinNote: '线下 · 请按活动地址前往。',
      },
    };
    (data.events || []).forEach((e) => {
      if (e && PATCH[e.id]) Object.assign(e, PATCH[e.id]);
    });
    (data.publishRecords || []).forEach((rec) => {
      const patch = rec && PATCH[rec.contentId];
      if (!patch) return;
      ['live', 'prevLive', 'archived'].forEach((k) => {
        const ver = rec[k];
        if (ver && ver.payloadSnapshot) {
          Object.assign(ver.payloadSnapshot, patch);
          ver.fingerprint = fingerprintContent(ver.payloadSnapshot);
        }
      });
    });
    (data.publishApprovals || []).forEach((a) => {
      const patch = a && PATCH[a.targetId];
      if (!patch || !a.payloadSnapshot) return;
      Object.assign(a.payloadSnapshot, patch);
      a.contentFingerprint = fingerprintContent(a.payloadSnapshot);
      (a.timeline || []).forEach((t) => { t.contentFingerprint = a.contentFingerprint; });
    });
    return data;
  },
  // 70 → 71：线下场次补容量（2026-12-01）。只有 e3 有容量时，e2/e7 的列表只能显示
  // 「N 人報名」（没有分母），详情页的余位进度条也不出现——容量本身就缺失。
  // capacity 属于 CONTENT_FIELDS，活数据 / 各版本快照 / 审批单一起改并重算指纹。
  70: (data) => {
    const CAP = { e2: 40, e7: 120 };
    (data.events || []).forEach((e) => {
      if (e && CAP[e.id] != null) e.capacity = CAP[e.id];
    });
    (data.publishRecords || []).forEach((rec) => {
      const cap = rec && CAP[rec.contentId];
      if (cap == null) return;
      ['live', 'prevLive', 'archived'].forEach((k) => {
        const ver = rec[k];
        if (ver && ver.payloadSnapshot) {
          ver.payloadSnapshot.capacity = cap;
          ver.fingerprint = fingerprintContent(ver.payloadSnapshot);
        }
      });
    });
    (data.publishApprovals || []).forEach((a) => {
      const cap = a && CAP[a.targetId];
      if (cap == null || !a.payloadSnapshot) return;
      a.payloadSnapshot.capacity = cap;
      a.contentFingerprint = fingerprintContent(a.payloadSnapshot);
      (a.timeline || []).forEach((t) => { t.contentFingerprint = a.contentFingerprint; });
    });
    return data;
  },
};
const STORAGE_KEY = 'zhifu-app-state';

// ========== 数字资产钱包（2026-11-04 · 集团托管钱包接入，对客页面由基金 APP 承担） ==========
// 定位（已定稿）：只做托管划转——充值 / 提现，不兑换、不申购。
// 口径：
//   · 用户账本按「资产」记（托管 §9.1 余额是币种维度），链只作为出金通道；
//   · 状态一律以托管结果为准，UI 不自造状态；未到账的充值不进余额；
//   · 数字资产不计入基金资产总览、不计入申购可用余额。
// 演示说明：本段全部为 mock。五个待确认项集中在 cryptoAssumptions，
// 页面只读开关/假设后的结果，不直接读托管字段——接口文档到位只改适配层。
export const cryptoModuleEnabled = true;

// 托管能力开关（依据：托管总方案 v1.0 2026-11-02 + 详细设计 05 系列；多项「需适配 / 建设中」，开放范围以验收为准）
export const cryptoCapabilities = [
  { key: 'addressApi', label: '充值地址分配', available: true, note: '每个用户按链申请，地址长期使用' },
  { key: 'depositWebhook', label: '入金 Webhook', available: true, note: '核心资金 Webhook 必发；确认中状态可能只能查询' },
  { key: 'whitelistApi', label: '提现白名单 API', available: true, note: '受理 ≠ 启用，以启用状态为准' },
  { key: 'withdrawApi', label: '提现 API', available: false, note: '文档标注需适配；本期演示走人工处理通道' },
  { key: 'preExecutionConfirm', label: '执行前确认', available: false, note: '托管侧首版强制逐笔，不提供关闭/金额豁免/钱包例外，Webhook 接收成功不是执行批准；平台确认接口为必建项，本期演示走人工通道' },
  { key: 'chainLiquidity', label: '网络可出金资金查询', available: false, note: '文档只提示「可能需要整理或补充资金」' },
];

// 我们要的接口契约（反向给钱包组）：字段名待他们的接口文档确认，语义依据托管总方案 v1.0（2026-11-02）；详细章节以 05 系列文档为准
export const cryptoApiContract = [
  { method: 'requestDepositAddress', request: 'userId · chain', response: 'requestNo · addressId · address · status', note: '同一 requestNo 幂等' },
  { method: 'listDepositFlows', request: 'userId · from · to · cursor', response: 'flowId · chain · asset · amount · txHash · transferIndex · status', note: '逐笔识别，同一 tx 可多笔' },
  { method: 'getAssetBalance', request: 'asset', response: 'total · available · frozen · asOf', note: '按币种，不按网络' },
  { method: 'applyWhitelist', request: 'addressId · chain · asset · address', response: 'applicationId · status · reason', note: '受理 ≠ 启用' },
  { method: 'createWithdrawal', request: 'businessNo · addressId · amount · feeCap', response: 'orderNo · status', note: '同号不同内容拒绝' },
  { method: 'queryWithdrawal', request: 'businessNo', response: 'status · custodyOrderNo · txHash · fee · reason', note: '超时只查原单' },
  { method: 'confirmExecution', request: '托管回调：businessNo · wallet · asset · amount · targetAddress', response: 'approved / rejected(reason)', note: '托管→平台反向回调；平台逐笔核对原始订单后返回；拒绝/超时/无效/不可用均不执行，首版强制不可关闭' },
];

// 待确认项：值 = 当前假设（已有答案的标「已确认/部分确认」），basis = 依据章节，impact = 答案不同会改什么；依据：托管总方案 v1.0（2026-11-02）
export const cryptoAssumptions = [
  {
    key: 'evmAddressShared',
    label: 'EVM 一址多币',
    value: '假设：一个 EVM 地址同时接收 USDT 与 USDC',
    basis: '§5.2 ETH 普通转账用不同充值地址区分归属（未明示是否按币种）',
    impact: '若按币种分地址，地址表加 asset 维度，充值页要把「选资产」放在「取地址」之前',
  },
  {
    key: 'depositHasFromAddress',
    label: '入账带发送方地址',
    value: '假设：不带（仅订单 / 地址 / 金额 / 流水）',
    basis: '§5.3 要求关联订单、地址、币种网络、金额、链上转账、入账流水；未列发送方',
    impact: '不带则来源筛查与第三方充值监控走人工/托管风控，合规方案要改',
  },
  {
    key: 'networkFeeMode',
    label: '网络费扣减方式',
    value: '假设：从提现金额里扣（到账 = 金额 − 费）',
    basis: '§6.4 本金、网络费、托管费、平台费分别说明；未写扣减方式',
    impact: '若余额另扣，「全部」算法、到账金额、账本公式全变',
  },
  {
    key: 'oldAddressPolicy',
    label: '旧地址充值归属',
    value: '部分确认：原有地址长期继续使用、归属不变；停用/替换后的识别语义仍待详细文档',
    basis: '总方案 §3.1「原有地址继续使用」；详细文档 §5.1 停用或替换后「按约定继续识别或进入异常处理」',
    impact: '若默认进异常，未匹配队列与客服流程要按量级设计',
  },
  {
    key: 'withdrawRecall',
    label: '提现撤回语义',
    value: '已确认：提交托管后不可撤回，取消请求不等于取消成功',
    basis: '总方案 §3.4/§4.3：取消提交附带提现签名；超时先查原单，不能重复出金',
    impact: '决定了提现页是否给「撤回」按钮——当前设计为不给',
  },
];

// 链配置：确认数 / 预计到账 / 最小充提 / 网络费（费用单位与资产同币种）
export const cryptoChains = {
  tron: {
    id: 'tron', label: 'Tron', standard: 'TRC20', confirmations: 20, etaMin: 1,
    minDeposit: 0.1, minWithdraw: 1, fee: 1,
    addressPattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    addressHint: '以 T 开头的 34 位地址',
  },
  ethereum: {
    id: 'ethereum', label: 'Ethereum', standard: 'ERC20', confirmations: 12, etaMin: 7,
    minDeposit: 0.01, minWithdraw: 10, fee: 2,
    addressPattern: /^0x[0-9a-fA-F]{40}$/,
    addressHint: '0x 开头的 42 位地址',
  },
  bitcoin: {
    id: 'bitcoin', label: 'Bitcoin', standard: 'BTC', confirmations: 3, etaMin: 40,
    minDeposit: 0.0002, minWithdraw: 0.001, fee: 0.00005,
    addressPattern: /^(bc1[0-9a-z]{25,62}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/,
    addressHint: 'bc1 开头或 1/3 开头的地址',
  },
};

// 资产：hkdRate 为「参考估值」用，接后端换行情源；chainIds 决定可在哪些链充提
// decimals = 展示精度（2026-11-25 RO 会议：数量不得四舍五入，BTC 需 5–9 位）。
// 做成配置而不是写死：杨青确认后改这里，不动渲染代码。BTC 协议层 1 satoshi = 1e-8。
export const cryptoAssets = [
  { code: 'USDT', name: 'Tether USD', chainIds: ['tron', 'ethereum'], hkdRate: 7.8, color: '#26A17B', glyph: '₮', decimals: 2 },
  { code: 'USDC', name: 'USD Coin', chainIds: ['ethereum'], hkdRate: 7.8, color: '#2775CA', glyph: '$', decimals: 2 },
  { code: 'BTC', name: 'Bitcoin', chainIds: ['bitcoin'], hkdRate: 620000, color: '#F7931A', glyph: '₿', decimals: 8 },
  { code: 'ETH', name: 'Ethereum', chainIds: ['ethereum'], hkdRate: 20000, color: '#627EEA', glyph: 'Ξ', decimals: 6 },
];

/* 数字资产数量：按资产精度**截断**（不四舍五入）。
   四舍五入会把 0.000000009 BTC 显示成 0.00000001——数量是计数，末位不能因为显示被改大。
   至少保留 2 位小数（金额感），超过精度的部分直接截掉。 */
export function formatCryptoQty(code, n) {
  const dec = cryptoAssets.find(a => a.code === code)?.decimals ?? 8;
  const num = Number(n) || 0;
  if (!Number.isFinite(num)) return '0.00';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  // 先多取 2 位再做字符串截断，避免 toFixed 自身的进位传到目标位
  const raw = abs.toFixed(Math.min(dec + 2, 12));
  const dot = raw.indexOf('.');
  let out = dot < 0 ? raw : raw.slice(0, dot + dec + 1);
  if (out.includes('.')) out = out.replace(/(\.\d{2}\d*?)0+$/, '$1');
  return sign + out;
}

// 用户余额：total = available + locked(T+1 待解锁) + frozen(在途提现)
export const cryptoBalances = {
  u1: {
    USDT: { total: 12500, locked: 1500, frozen: 3500 },
    USDC: { total: 2000, locked: 0, frozen: 0 },
    BTC: { total: 0.15, locked: 0, frozen: 0 },
  },
};

// 充值地址（托管下发，长期使用；status: active / requesting / failed）
export const inboundAddresses = [
  {
    id: 'cia1', userId: 'u1', chain: 'tron',
    address: 'TXk9mQ4vW2sB7nR3pL8cY6dF1gH5jK0aZe',
    status: 'active', assignedAt: '2026-10-28 10:12:00', custodyAddressId: 'ADDR-88213', requestNo: 'REQ-20261028-01',
  },
  {
    id: 'cia2', userId: 'u1', chain: 'ethereum',
    address: '0x7a3F9c2B4d8E1f6A0b5C9d3E7f2A8b4C6d1E9f3A',
    status: 'active', assignedAt: '2026-10-28 10:12:00', custodyAddressId: 'ADDR-88214', requestNo: 'REQ-20261028-02',
  },
  {
    id: 'cia3', userId: 'u1', chain: 'bitcoin',
    address: '', status: 'requesting', assignedAt: '2026-11-04 09:40:00',
    custodyAddressId: '', requestNo: 'REQ-20261104-03', reason: null,
  },
];

// 提现地址簿（白名单粒度 = 币种 × 网络 × 地址，见 §6.2）
export const cryptoAddresses = [
  {
    id: 'coa1', userId: 'u1', chain: 'ethereum', address: '0x9F2b7C4d1E8a3B6c0D5f9A2e7C4b8D1f6A3e0C9b',
    label: '我的 Ledger', status: 'active', verifyMethod: 'signature',
    addedAt: '2026-10-20 14:22:00', verifiedAt: '2026-10-20 14:26:00', activatesAt: '2026-10-21 14:26:00',
    whitelist: { USDT: 'active', USDC: 'active' }, whitelistId: 'WL-2291', firstCapUsed: true, lastUsedAt: '2026-10-30 11:02:00',
  },
  {
    id: 'coa2', userId: 'u1', chain: 'tron', address: 'TW8nR3pL6cY1dF4gH7jK0aZe2sB5mQ9vX',
    label: '交易所账户', status: 'cooling', verifyMethod: 'review',
    addedAt: '2026-11-04 09:10:00', verifiedAt: null, activatesAt: cryptoStamp(18),
    whitelist: { USDT: 'active' }, whitelistId: 'WL-2302', firstCapUsed: false, lastUsedAt: null,
  },
  {
    id: 'coa3', userId: 'u1', chain: 'bitcoin', address: 'bc1q4k7m2n9p5r1s8t3u6w0y4z7a2b5c9d1e6f',
    label: '冷钱包', status: 'whitelist_pending', verifyMethod: 'review',
    addedAt: '2026-11-04 08:05:00', verifiedAt: null, activatesAt: null,
    whitelist: { BTC: 'pending' }, whitelistId: 'WL-2303', firstCapUsed: false, lastUsedAt: null,
  },
  {
    id: 'coa4', userId: 'u1', chain: 'ethereum', address: '0xAb3c5D7e9F1a2B4c6D8e0F2a4B6c8D0e2F4a6B8c',
    label: '朋友的地址', status: 'rejected', verifyMethod: 'review',
    addedAt: '2026-11-02 16:00:00', verifiedAt: null, activatesAt: null,
    whitelist: { USDT: 'rejected' }, whitelistId: 'WL-2288', firstCapUsed: false, lastUsedAt: null,
    reason: '地址归属说明不完整，请补充本人控制证明',
  },
  {
    id: 'coa5', userId: 'u1', chain: 'tron', address: 'TQ6cY1dF4gH7jK0aZe2sB5mQ9vX8nR3pL6',
    label: '备用钱包', status: 'active', verifyMethod: 'review',
    addedAt: '2026-10-26 12:00:00', verifiedAt: '2026-10-26 15:20:00', activatesAt: '2026-10-27 15:20:00',
    whitelist: { USDT: 'active' }, whitelistId: 'WL-2296', firstCapUsed: false, lastUsedAt: null,
  },
];

// 入金记录（status: confirming / credited / reversed / unmatched / wrong_asset / under_min）
export const cryptoDeposits = [
  {
    id: 'cd1', userId: 'u1', asset: 'USDT', chain: 'tron', addressId: 'cia1',
    createdAt: cryptoStamp(-6),
    amount: 1500, txHash: '0x8f2c1a9b4d7e3f6a0c5b2d8e1f4a7c9b3d6e0f2a8c5b1d4e7f9a2c6b0d3e8f1a',
    transferIndex: 0, fromAddress: 'TQ8m2N5p9R3sB7vL1cY6dF4gH0jK2aZe8',
    confirmations: 20, required: 20, status: 'credited',
    creditedAt: cryptoStamp(-6), availableAt: cryptoStamp(18), custodyFlowId: 'FL-90012', rate: 7.8,
  },
  {
    id: 'cd2', userId: 'u1', asset: 'USDT', chain: 'tron', addressId: 'cia1',
    createdAt: cryptoStamp(-0.08),
    amount: 1200, txHash: '0x2a7d9e4c1f6b8d3a5c0e7f2a4b9d6c1e8f3a0b5d7c2e9f4a6b1d8c3e5f0a2b7d',
    transferIndex: 1, fromAddress: 'TX4p8L2m6N0q5R7s1B3v9C6dY4gH2jK8a',
    confirmations: 8, required: 20, status: 'confirming',
    creditedAt: null, availableAt: null, custodyFlowId: null, rate: 7.8,
  },
  {
    id: 'cd3', userId: 'u1', asset: 'USDT', chain: 'tron', addressId: 'cia1',
    createdAt: '2026-10-30 09:40:00',
    amount: 8000, txHash: '0x5c1e8a3d7f2b9c4e6a0d5f1b8c3e7a2d9f4b6c1e0a5d8f2b7c3e9a4d6f1b0c5e',
    transferIndex: 0, fromAddress: 'TQ8m2N5p9R3sB7vL1cY6dF4gH0jK2aZe8',
    confirmations: 20, required: 20, status: 'credited',
    creditedAt: '2026-10-30 10:20:00', availableAt: null, custodyFlowId: 'FL-90008', rate: 7.8,
  },
  {
    id: 'cd4', userId: 'u1', asset: 'USDT', chain: 'tron', addressId: 'cia1',
    createdAt: '2026-10-22 09:12:00',
    amount: 800, txHash: '0x9d4b2e7f1a6c3e8b0d5f2a7c4e9b1d6f3a8c0e5b2d7f4a9c1e6b3d8f0a5c2e7b',
    transferIndex: 0, fromAddress: 'TT3k7M1p5R9s2B6v0C4d8Y1gH5jK9aZe3',
    confirmations: 20, required: 20, status: 'reversed',
    creditedAt: '2026-10-22 09:12:00', availableAt: '2026-10-23 09:12:00', custodyFlowId: 'FL-89981', rate: 7.8,
    reason: '托管扣回：来源核查未通过',
  },
  {
    id: 'cd5', userId: 'u1', asset: 'USDT', chain: 'ethereum', addressId: 'cia2',
    createdAt: '2026-11-03 18:40:00',
    amount: 2000, txHash: '0x3f8a1c5e9b2d7f4a0c6e1b8d3f9a5c2e7b4d0f6a1c8e3b9d5f2a7c0e4b1d8f6a',
    transferIndex: 0, fromAddress: '0x4B7d1F3a6C9e2B5d8F0a3C6e9B2d5F7a0C3e6B9d',
    confirmations: 12, required: 12, status: 'unmatched',
    creditedAt: null, availableAt: null, custodyFlowId: null, rate: 7.8,
    reason: '来源地址无法归属，待核实',
  },
  {
    id: 'cd6', userId: 'u1', asset: 'USDC', chain: 'ethereum', addressId: 'cia2',
    createdAt: '2026-11-01 12:10:00',
    amount: 300, txHash: '0x7b2e5f8a1c4d9e3b6f0a2c5e8b1d4f7a9c3e6b0d2f5a8c1e4b7d0f3a6c9e2b5d',
    transferIndex: 0, fromAddress: '0x8E2c5A9f1B4d7F0a3C6e9B2d5F8a1C4e7B0d3F6a',
    confirmations: 12, required: 12, status: 'wrong_asset',
    creditedAt: null, availableAt: null, custodyFlowId: null, rate: 7.8,
    reason: '收到非白名单代币，未入账',
  },
  {
    id: 'cd7', userId: 'u1', asset: 'BTC', chain: 'bitcoin', addressId: 'cia3',
    createdAt: '2026-10-26 11:30:00',
    amount: 0.15, txHash: 'b7f2c9a4e1d8b5f0a3c6e9d2b7f4a1c8e5d0b3f6a9c2e7d4b1f8a5c0e3d6b9f2',
    transferIndex: 0, fromAddress: 'bc1q8m2n5p9r3s7v1c6d4y0g8h2j5k9a3z6',
    confirmations: 3, required: 3, status: 'credited',
    creditedAt: '2026-10-26 11:30:00', availableAt: null, custodyFlowId: 'FL-90001', rate: 620000,
  },
];

// 出金记录（status: pending_approval / manual_pending / submitted / broadcasting / confirmed / failed / returned / unknown / rejected）
export const cryptoWithdrawals = [
  {
    id: 'cw1', businessNo: 'CW20261104093012', userId: 'u1', asset: 'USDT', chain: 'ethereum', addressId: 'coa1',
    toAddress: '0x9F2b7C4d1E8a3B6c0D5f9A2e7C4b8D1f6A3e0C9b',
    amount: 3000, fee: 2, netAmount: 2998, status: 'pending_approval',
    frozenHeld: true,
    createdAt: cryptoStamp(-1), approvedAt: null, custodyOrderNo: null, txHash: null, autoApproved: false,
  },
  {
    id: 'cw2', businessNo: 'CW20261103164520', userId: 'u1', asset: 'USDT', chain: 'tron', addressId: 'coa5',
    toAddress: 'TQ6cY1dF4gH7jK0aZe2sB5mQ9vX8nR3pL6',
    amount: 500, fee: 1, netAmount: 499, status: 'manual_pending',
    frozenHeld: true,
    createdAt: cryptoStamp(-5), approvedAt: cryptoStamp(-4), custodyOrderNo: null, txHash: null, autoApproved: false,
    note: '提现 API 未开放，运营在托管页面手工执行',
  },
  {
    id: 'cw3', businessNo: 'CW20261030110233', userId: 'u1', asset: 'USDT', chain: 'ethereum', addressId: 'coa1',
    toAddress: '0x9F2b7C4d1E8a3B6c0D5f9A2e7C4b8D1f6A3e0C9b',
    amount: 1200, fee: 2, netAmount: 1198, status: 'unknown',
    createdAt: '2026-10-30 11:02:33', approvedAt: '2026-10-30 11:05:00', custodyOrderNo: 'CW-ORD-77120', txHash: null,
    autoApproved: false, note: '接口超时，只能查询原单',
  },
  {
    id: 'cw4', businessNo: 'CW20261028101544', userId: 'u1', asset: 'USDT', chain: 'tron', addressId: 'coa5',
    toAddress: 'TQ6cY1dF4gH7jK0aZe2sB5mQ9vX8nR3pL6',
    amount: 800, fee: 1, netAmount: 799, status: 'failed',
    createdAt: '2026-10-28 10:15:44', approvedAt: '2026-10-28 10:18:00', custodyOrderNo: 'CW-ORD-77088', txHash: null,
    autoApproved: false, note: '目标网络资金不足，已退回',
  },
  {
    id: 'cw5', businessNo: 'CW20261024142008', userId: 'u1', asset: 'USDT', chain: 'ethereum', addressId: 'coa4',
    toAddress: '0xAb3c5D7e9F1a2B4c6D8e0F2a4B6c8D0e2F4a6B8c',
    amount: 2500, fee: 2, netAmount: 2498, status: 'rejected',
    createdAt: '2026-10-24 14:20:08', approvedAt: null, custodyOrderNo: null, txHash: null,
    autoApproved: false, note: '收款地址未通过白名单审核',
  },
  {
    id: 'cw6', businessNo: 'CW20261020150021', userId: 'u1', asset: 'USDT', chain: 'ethereum', addressId: 'coa1',
    toAddress: '0x9F2b7C4d1E8a3B6c0D5f9A2e7C4b8D1f6A3e0C9b',
    amount: 2000, fee: 2, netAmount: 1998, status: 'confirmed',
    createdAt: '2026-10-20 15:00:21', approvedAt: '2026-10-20 15:04:00', custodyOrderNo: 'CW-ORD-76910',
    txHash: '0x1c6e9a4d7f2b5c8e0a3d6f1b4c7e9a2d5f8b0c3e6a1d4f7b9c2e5a8d0f3b6c1e',
    autoApproved: false,
  },
];

export const CRYPTO_DEPOSIT_STATUS = {
  CONFIRMING: 'confirming', CREDITED: 'credited', REVERSED: 'reversed',
  UNMATCHED: 'unmatched', WRONG_ASSET: 'wrong_asset', UNDER_MIN: 'under_min',
};
export const CRYPTO_WITHDRAW_STATUS = {
  PENDING_APPROVAL: 'pending_approval', MANUAL_PENDING: 'manual_pending',
  SUBMITTED: 'submitted', BROADCASTING: 'broadcasting', CONFIRMED: 'confirmed',
  FAILED: 'failed', RETURNED: 'returned', UNKNOWN: 'unknown', REJECTED: 'rejected',
};
export const CRYPTO_ADDRESS_STATUS = {
  REVIEWING: 'reviewing', WHITELIST_PENDING: 'whitelist_pending', COOLING: 'cooling',
  ACTIVE: 'active', REJECTED: 'rejected', DISABLED: 'disabled',
};

// 状态文案（UI 唯一来源；tone 对应 .crypto-chip 的四种底色）
export const cryptoDepositStatusMeta = {
  confirming: { label: '链上确认中', tone: 'warn' },
  credited: { label: '已入账', tone: 'ok' },
  reversed: { label: '已冲正', tone: 'bad' },
  unmatched: { label: '待核实来源', tone: 'warn' },
  wrong_asset: { label: '非白名单资产', tone: 'bad' },
  under_min: { label: '低于最小充币额', tone: 'bad' },
};
export const cryptoWithdrawStatusMeta = {
  pending_approval: { label: '待审批', tone: 'warn' },
  manual_pending: { label: '人工处理中', tone: 'warn' },
  submitted: { label: '已提交托管', tone: 'info' },
  broadcasting: { label: '广播中', tone: 'info' },
  confirmed: { label: '已汇出', tone: 'ok' },
  failed: { label: '失败，已退回', tone: 'bad' },
  returned: { label: '链上退回', tone: 'warn' },
  unknown: { label: '结果待核实', tone: 'warn' },
  rejected: { label: '已驳回', tone: 'bad' },
};
export const cryptoAddressStatusMeta = {
  reviewing: { label: '平台审核中', tone: 'warn' },
  whitelist_pending: { label: '托管审核中', tone: 'warn' },
  cooling: { label: '冷却中', tone: 'info' },
  active: { label: '已启用', tone: 'ok' },
  rejected: { label: '已拒绝', tone: 'bad' },
  disabled: { label: '已停用', tone: 'muted' },
};

// ---- 工具函数 ----
function cryptoStamp(offsetHours = 0) {
  return formatDeadlineFrom(Date.now() + offsetHours * 3600 * 1000);
}

export function cryptoTimeLeft(stamp) {
  if (!stamp) return null;
  const ms = new Date(String(stamp).replace(' ', 'T')).getTime() - Date.now();
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return { expired: true, ms: 0, h: 0, m: 0, text: '已到期' };
  // 先取总分钟再拆时/分：先取余再四舍五入会算出「17 小时 60 分」
  const totalMin = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return { expired: false, ms, h, m, text: h > 0 ? `${h} 小时 ${m} 分` : `${m} 分钟` };
}

/* 待解锁余额的释放时间（按币种）。
   钱包页要在「待解锁 1,500.00」旁写「约 X 后」——这个时间只能来自入金单的 availableAt。
   取最晚的一个：到那一刻 locked 才归零，写「约 X 后」才是真的；取最早的会只覆盖首批。 */
export function cryptoLockedUntil(asset, userId = currentUser.id) {
  const now = Date.now();
  const stamps = cryptoDeposits
    .filter(d => d.userId === userId && d.asset === asset
      && d.status === 'credited' && d.availableAt
      && new Date(String(d.availableAt).replace(' ', 'T')).getTime() > now)
    .map(d => String(d.availableAt));
  if (!stamps.length) return null;
  return stamps.sort().pop();
}

export function cryptoAssetOf(code) {
  return cryptoAssets.find(a => a.code === String(code || '').toUpperCase()) || null;
}
export function cryptoChainOf(id) { return cryptoChains[id] || null; }
export function cryptoAssetsOnChain(chainId) {
  return cryptoAssets.filter(a => a.chainIds.includes(chainId));
}
export function cryptoIsChainSupported(assetCode, chainId) {
  const a = cryptoAssetOf(assetCode);
  return !!a && a.chainIds.includes(chainId);
}

// 余额：返回 { USDT: { total, locked, frozen, available, hkd }, ... }
export function cryptoBalanceOf(userId = currentUser.id) {
  const raw = cryptoBalances[userId] || {};
  const out = {};
  cryptoAssets.forEach(a => {
    const b = raw[a.code] || { total: 0, locked: 0, frozen: 0 };
    out[a.code] = {
      ...b,
      available: Math.max(0, Number(b.total || 0) - Number(b.locked || 0) - Number(b.frozen || 0)),
      hkd: Number(b.total || 0) * a.hkdRate,
    };
  });
  return out;
}

export function cryptoPortfolioOf(userId = currentUser.id) {
  const balances = cryptoBalanceOf(userId);
  const rows = cryptoAssets
    .map(a => ({ ...a, ...balances[a.code] }))
    .filter(r => r.total > 0);
  return {
    rows,
    totalHKD: rows.reduce((s, r) => s + r.hkd, 0),
    updatedAt: formatNow(),
  };
}

export function inboundAddressOf(userId = currentUser.id, chain) {
  return inboundAddresses.find(a => a.userId === userId && a.chain === chain) || null;
}

// 演示：把「申请中」的地址推进为已分配（真实环境由托管回调）
export function simulateAssignInboundAddress(chain) {
  const row = inboundAddressOf(currentUser.id, chain);
  if (!row || row.status !== 'requesting') return { ok: false };
  const demo = {
    tron: 'TXk9mQ4vW2sB7nR3pL8cY6dF1gH5jK0aZe',
    ethereum: '0x7a3F9c2B4d8E1f6A0b5C9d3E7f2A8b4C6d1E9f3A',
    bitcoin: 'bc1q9x2v7k4m8n3p6r0s5t1u4w7y2z8a3b6c9d0e5f',
  };
  row.address = demo[chain] || row.address;
  row.status = 'active';
  row.assignedAt = formatNow();
  row.custodyAddressId = `ADDR-${String(Date.now()).slice(-5)}`;
  logCryptoCall('请求地址分配（模拟回调）', { userId: currentUser.id, chain, requestNo: row.requestNo }, '托管分配完成后回填地址');
  Storage.save();
  return { ok: true, address: row.address };
}

export function outboundAddressesOf(userId = currentUser.id) {
  return cryptoAddresses.filter(a => a.userId === userId);
}

export function cryptoAddressOf(id) {
  return cryptoAddresses.find(a => a.id === id) || null;
}

// 新增提现地址：先平台审核，再托管白名单；两边都通过才进入 24h 冷却
export function submitCryptoAddress({ chain, address, label, verifyMethod = 'review' }) {
  if (!isFeatureLive('crypto')) return { ok: false, error: '功能暂未开放' };
  const code = String(address || '').trim();
  const conf = cryptoChains[chain];
  if (!conf) return { ok: false, error: '请选择网络' };
  if (!conf.addressPattern.test(code)) return { ok: false, error: `地址格式与 ${conf.label} 不匹配` };
  if (cryptoAddresses.some(a => a.address.toLowerCase() === code.toLowerCase() && a.userId !== currentUser.id)) {
    return { ok: false, error: '该地址已被其他用户使用' };
  }
  if (cryptoAddresses.some(a => a.address.toLowerCase() === code.toLowerCase() && a.userId === currentUser.id && a.status !== 'disabled')) {
    return { ok: false, error: '该地址已在地址簿中' };
  }
  const row = {
    id: `coa${Date.now()}`,
    userId: currentUser.id,
    chain,
    address: code,
    label: String(label || '').trim() || '未命名地址',
    status: 'reviewing',
    verifyMethod,
    addedAt: formatNow(),
    verifiedAt: null,
    activatesAt: null,
    whitelist: {},
    whitelistId: null,
    firstCapUsed: false,
    lastUsedAt: null,
  };
  cryptoAddresses.unshift(row);
  logCryptoCall('提交提现地址审核', { chain, address: code, label: row.label, verifyMethod }, '平台审核 → 托管白名单申请');
  Storage.save();
  return { ok: true, id: row.id };
}

// 演示：推进地址状态（真实环境由运营审核 / 托管回调驱动）
export function advanceCryptoAddress(id) {
  const row = cryptoAddressOf(id);
  if (!row) return { ok: false };
  if (row.status === 'reviewing') {
    row.status = 'whitelist_pending';
    row.whitelist = Object.fromEntries(cryptoAssetsOnChain(row.chain).map(a => [a.code, 'pending']));
    row.whitelistId = `WL-${String(Date.now()).slice(-4)}`;
    logCryptoCall('申请白名单（模拟）', { addressId: row.id, chain: row.chain, assets: Object.keys(row.whitelist) }, '受理 ≠ 启用');
  } else if (row.status === 'whitelist_pending') {
    row.status = 'cooling';
    row.verifiedAt = formatNow();
    row.activatesAt = cryptoStamp(24);
    row.whitelist = Object.fromEntries(Object.keys(row.whitelist).map(k => [k, 'active']));
    logCryptoCall('白名单已启用（模拟）', { addressId: row.id, whitelistId: row.whitelistId }, '进入 24 小时冷却');
  } else if (row.status === 'cooling') {
    row.status = 'active';
    row.activatesAt = formatNow();
  } else {
    return { ok: false };
  }
  Storage.save();
  return { ok: true, status: row.status };
}

export function removeCryptoAddress(id) {
  if (!isFeatureLive('crypto')) return { ok: false, error: '功能暂未开放' };
  const row = cryptoAddressOf(id);
  if (!row) return { ok: false };
  if (cryptoWithdrawals.some(w => w.addressId === id && ['pending_approval', 'manual_pending', 'submitted', 'broadcasting'].includes(w.status))) {
    return { ok: false, error: '该地址有在途提币，暂不能停用' };
  }
  row.status = 'disabled';
  logCryptoCall('停用提现地址', { addressId: id, address: row.address }, '已发出的链上交易不能靠停用撤回');
  Storage.save();
  return { ok: true };
}

// 后台地址审核（2026-12-06）：平台审核 → 托管白名单 → 24 小时冷却 → 可用。
// 与演示用的 advanceCryptoAddress 分开：审核动作必须能驳回、能留原因、能写审计。
export function reviewCryptoAddress(id, pass, { reason = '', operator = '运营后台' } = {}) {
  const row = cryptoAddressOf(id);
  if (!row) return { ok: false, error: '地址不存在' };
  if (!['reviewing', 'whitelist_pending'].includes(row.status)) {
    return { ok: false, error: '该地址当前不在审核中' };
  }
  const before = row.status;
  if (!pass) {
    row.status = 'rejected';
    row.reason = String(reason || '').trim() || '审核未通过';
  } else if (row.status === 'reviewing') {
    row.status = 'whitelist_pending';
    row.whitelist = Object.fromEntries(cryptoAssetsOnChain(row.chain).map(a => [a.code, 'pending']));
    row.whitelistId = row.whitelistId || `WL-${String(Date.now()).slice(-4)}`;
  } else {
    // 白名单已获批：托管回调只负责把地址置为 active 前进入 24h 冷却
    row.status = 'cooling';
    row.verifiedAt = formatNow();
    row.activatesAt = cryptoStamp(24);
    row.whitelist = Object.fromEntries(Object.keys(row.whitelist || {}).map(k => [k, 'active']));
  }
  logCryptoCall(pass ? '地址审核通过' : '地址审核驳回', { addressId: id, status: row.status }, reason || '');
  logAudit({
    operator, category: 'crypto', action: pass ? 'approve' : 'reject',
    target: `${row.label || '提现地址'} · ${cryptoChains[row.chain]?.label || row.chain}`,
    targetId: row.id,
    note: `地址 ${before} → ${row.status}${reason ? ` · ${reason}` : ''}`,
  });
  Storage.save();
  return { ok: true, status: row.status };
}

export function cryptoDepositsOf(userId = currentUser.id) {
  return cryptoDeposits.filter(d => d.userId === userId);
}
export function cryptoWithdrawalsOf(userId = currentUser.id) {
  return cryptoWithdrawals.filter(w => w.userId === userId);
}
export function latestCryptoDeposit(userId, asset, chain) {
  // 按 createdAt 倒序：地址页的状态区要显示「最近这一笔」，而不是数组顺序
  return cryptoDeposits
    .filter(d => d.userId === userId && d.asset === asset && d.chain === chain)
    .slice()
    .sort((a, b) => String(b.createdAt || b.creditedAt || '').localeCompare(String(a.createdAt || a.creditedAt || '')))[0] || null;
}

// 提现前置校验 + 冻结（2026-11-04）：校验顺序 = 地址 → 冷却 → 冻结期 → 金额 → 首笔限额
export function submitCryptoWithdrawal({ asset, chain, addressId, amount }) {
  if (!isFeatureLive('crypto')) return { ok: false, error: '功能暂未开放' };
  const conf = cryptoChains[chain];
  const addr = cryptoAddressOf(addressId);
  const a = cryptoAssetOf(asset);
  if (!conf || !a || !a.chainIds.includes(chain)) return { ok: false, error: '资产与网络不匹配' };
  if (!addr || addr.status !== 'active') return { ok: false, error: '请选择已启用的提币地址' };
  if (addr.chain !== chain) return { ok: false, error: '地址与网络不匹配' };
  const wl = addr.whitelist && addr.whitelist[asset];
  if (wl !== 'active') return { ok: false, error: '该地址的托管白名单未启用' };
  const left = cryptoTimeLeft(addr.activatesAt);
  if (addr.status === 'cooling' || (left && !left.expired)) return { ok: false, error: `地址冷却中，${left ? left.text : '24 小时'}后可用` };
  if (getFreezeState().frozen) return { ok: false, error: '安全冻结生效中：安全项变更后 24 小时内无法提币' };

  const bal = cryptoBalanceOf(currentUser.id)[asset];
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) return { ok: false, error: '请输入有效金额' };
  if (amt < conf.minWithdraw) return { ok: false, error: `最小提币额 ${conf.minWithdraw} ${asset}` };
  if (amt > bal.available) return { ok: false, error: '超出可提余额' };

  // 首笔限额：未做签名验证的地址，首笔 ≤ 等值 5,000 USD（demo 口径，接后端按风控配置）
  const firstCap = 5000;
  if (addr.verifyMethod !== 'signature' && !addr.firstCapUsed && amt > firstCap) {
    return { ok: false, error: `该地址首笔提币上限 ${firstCap} ${asset}，可先完成签名验证或分笔提取` };
  }

  const fee = conf.fee;
  const row = {
    id: `cw${Date.now()}`,
    businessNo: `CW${formatNow().replace(/[-: ]/g, '')}`,
    userId: currentUser.id,
    asset, chain, addressId,
    toAddress: addr.address,
    amount: amt,
    fee,
    netAmount: Math.max(0, amt - fee),
    status: 'pending_approval',
    frozenHeld: true,
    createdAt: formatNow(),
    approvedAt: null,
    custodyOrderNo: null,
    txHash: null,
    autoApproved: false,
  };
  cryptoWithdrawals.unshift(row);
  const bucket = cryptoBalances[currentUser.id] && cryptoBalances[currentUser.id][asset];
  if (bucket) bucket.frozen = Number(bucket.frozen || 0) + amt;   // 提交即冻（含费，费从金额扣）
  logCryptoCall('创建提现单', { businessNo: row.businessNo, asset, chain, amount: amt, fee, addressId }, '等待运营审批；审批通过才签名提交');
  pushNotification({
    type: 'wallet',
    title: '提币申请已提交',
    body: '{asset} {amt} 提币申请已提交，审核通过后提交托管执行。', args: { asset, amt: String(amt) },
  });
  Storage.save();
  return { ok: true, id: row.id, businessNo: row.businessNo };
}


// ========== 数币 ↔ 法币转换（2026-12-10） ==========
// 口径（2026-12-14 收敛）：转换是独立业务单，不是提币的附属字段。
//   数币→法币：冻结数币 → 运营复核 → 按成交价卖出 → 法币入平台法币钱包；
//   法币→数币：占用可用法币 → 运营复核 → 买入 → 转出到白名单地址。
// 卖出的法币腿落在平台钱包（不是银行户口）：要出金走资金页提现，两个动作不合并。
// 报价 = 参考汇率 × (1 − 点差)；手续费按换得金额计；网络费按资产固定额。
// 报价只在页面有效 30 秒，提交时按提交时刻重算，不信任客户端传来的数字。
export const CONVERT_DIRECTION = {
  CRYPTO_TO_FIAT: 'crypto_to_fiat',
  FIAT_TO_CRYPTO: 'fiat_to_crypto',
};

export const CONVERSION_STATUS = {
  PENDING: 'pending_review',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
};

export const conversionConfig = {
  enabled: true,
  assets: ['USDT', 'USDC'],
  fiats: ['HKD', 'USD'],
  spreadPct: 0.3,     // 点差（%）
  feePct: 0.1,        // 转换手续费（%）
  quoteTtlSec: 30,
  networkFee: { USDT: 2, USDC: 1.5 },
  minCrypto: { USDT: 100, USDC: 100 },
  maxCrypto: { USDT: 100000, USDC: 100000 },
  minFiat: { HKD: 1000, USD: 100 },
  maxFiat: { HKD: 800000, USD: 100000 },
  rates: {
    'USDT-HKD': 7.78, 'USDC-HKD': 7.78,
    'USDT-USD': 1, 'USDC-USD': 1,
  },
};

function conversionRate(asset, fiat) {
  return Number(conversionConfig.rates[`${asset}-${fiat}`]) || 0;
}

/** 报价：amount 在 crypto_to_fiat 时是币数，fiat_to_crypto 时是法币金额。 */
export function getConversionQuote({ direction, asset, fiat, amount }) {
  const conf = conversionConfig;
  const amt = Number(amount);
  const rate = conversionRate(asset, fiat);
  if (!conf.enabled) return { ok: false, error: '转换功能暂未开放' };
  if (![CONVERT_DIRECTION.CRYPTO_TO_FIAT, CONVERT_DIRECTION.FIAT_TO_CRYPTO].includes(direction)) {
    return { ok: false, error: '转换方向不合法' };
  }
  if (!conf.assets.includes(asset)) return { ok: false, error: '该资产暂不支持转换' };
  if (!conf.fiats.includes(fiat)) return { ok: false, error: '该法币暂不支持转换' };
  if (!(rate > 0)) return { ok: false, error: '该币对暂无报价' };
  if (!Number.isFinite(amt) || amt <= 0) return { ok: false, error: '请输入有效金额' };

  const isCryptoIn = direction === CONVERT_DIRECTION.CRYPTO_TO_FIAT;
  const networkFee = Number(conf.networkFee[asset]) || 0;
  if (isCryptoIn) {
    if (amt < conf.minCrypto[asset]) return { ok: false, error: '最小兑换额 {n} {c}', errorVars: { n: conf.minCrypto[asset], c: asset } };
    if (amt > conf.maxCrypto[asset]) return { ok: false, error: '单笔最大 {n} {c}', errorVars: { n: conf.maxCrypto[asset], c: asset } };
    if (amt <= networkFee) return { ok: false, error: '金额不足以覆盖网络费' };
  } else {
    if (amt < conf.minFiat[fiat]) return { ok: false, error: '最小兑换额 {n} {c}', errorVars: { n: conf.minFiat[fiat], c: fiat } };
    if (amt > conf.maxFiat[fiat]) return { ok: false, error: '单笔最大 {n} {c}', errorVars: { n: conf.maxFiat[fiat], c: fiat } };
  }

  const effectiveRate = rate * (1 - conf.spreadPct / 100);
  let feeAmount;
  let feeUnit;
  let receive;
  if (isCryptoIn) {
    const convertible = amt - networkFee;
    const gross = convertible * effectiveRate;
    feeAmount = gross * (conf.feePct / 100);
    feeUnit = fiat;
    receive = Math.max(0, gross - feeAmount);
  } else {
    const gross = amt / effectiveRate;
    feeAmount = gross * (conf.feePct / 100);
    feeUnit = asset;
    receive = Math.max(0, gross - feeAmount - networkFee);
  }

  return {
    ok: true,
    direction,
    asset,
    fiat,
    amount: amt,
    rate,
    effectiveRate,
    spreadPct: conf.spreadPct,
    feePct: conf.feePct,
    feeAmount,
    feeUnit,
    networkFee,
    receive,
    receiveUnit: isCryptoIn ? fiat : asset,
    expiresAt: Date.now() + conf.quoteTtlSec * 1000,
  };
}

export function conversionOrdersOf(userId = myUid()) {
  return conversionOrders
    .filter((o) => o.userId === userId)
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function submitConversionOrder({
  direction, asset, fiat, amount, addressId = '',
  userId = myUid(), operator = '', source = '', notify = true,
}) {
  // 能力校验（2026-12-16）：常规转换入口要求 convert live；VATP 复用的两条来源单归属 vatp 能力，
  // 只看 vatp live——不能用 convert 开关把 vatp 流程误杀（依赖方向是 vatp → crypto，不是 → convert）。
  const isVatpSource = source === 'vatp-cashout' || source === 'vatp-auto-convert';
  if (isVatpSource ? !isFeatureLive('vatp') : !isFeatureLive('convert')) {
    return { ok: false, error: '功能暂未开放' };
  }
  const q = getConversionQuote({ direction, asset, fiat, amount });
  if (!q.ok) return q;
  const isCryptoIn = direction === CONVERT_DIRECTION.CRYPTO_TO_FIAT;
  let address = null;

  if (isCryptoIn) {
    const bucket = cryptoBalances[userId] && cryptoBalances[userId][asset];
    if (!bucket) return { ok: false, error: '该资产暂无可转余额' };
    const available = Math.max(0, (bucket.total || 0) - (bucket.locked || 0) - (bucket.frozen || 0));
    if (q.amount > available) return { ok: false, error: '超出可转余额' };
  } else {
    address = outboundAddressesOf(userId).find((a) => a.id === addressId);
    if (!address || address.status !== 'active') return { ok: false, error: '请选择已启用的提币地址' };
    if (address.whitelist?.[asset] !== 'active') return { ok: false, error: '该地址的资产白名单未启用' };
    if (q.amount > getAvailableCash(fiat, userId)) return { ok: false, error: '超出可用法币余额' };
  }

  const now = formatNow();
  const rec = {
    id: `cv${Date.now()}`,
    businessNo: `CV${now.replace(/[-: ]/g, '')}`,
    userId,
    direction,
    asset,
    fiat,
    amount: q.amount,
    receive: q.receive,
    receiveUnit: q.receiveUnit,
    rate: q.rate,
    effectiveRate: q.effectiveRate,
    spreadPct: q.spreadPct,
    feePct: q.feePct,
    feeAmount: q.feeAmount,
    feeUnit: q.feeUnit,
    networkFee: q.networkFee,
    cardId: '',
    cardLabel: '',
    addressId: address ? address.id : '',
    addressLabel: address ? address.label : '',
    addressText: address ? address.address : '',
    status: CONVERSION_STATUS.PENDING,
    createdAt: now,
    updatedAt: now,
    source,               // 来源标记（vatp-cashout / vatp-auto-convert；空 = 常规转换）
    operator: operator || (isVatpSource ? '数币法币通道' : ''), // 执行者（VATP 来源单由数币法币通道执行）
    history: [{ type: 'submitted', timestamp: now, actor: operator || 'user', note: '提交数法转换申请' }],
  };

  if (isCryptoIn) {
    const bucket = cryptoBalances[userId][asset];
    bucket.frozen = Number(bucket.frozen || 0) + q.amount;
  }
  conversionOrders.unshift(rec);
  logAudit({
    operator: operator || currentUser.name || userId,
    category: 'crypto',
    action: 'convert',
    target: `${asset} ↔ ${fiat}`,
    targetId: rec.id,
    note: `${direction} ${q.amount} ${isCryptoIn ? asset : fiat}`,
  });
  if (notify) {
    pushNotification({
      type: 'wallet',
      title: '转换申请已提交',
      body: '{asset} 与 {fiat} 的转换申请已提交，审核通过后执行。',
      args: { asset, fiat },
    }, userId);
  }
  Storage.save();
  return { ok: true, order: rec };
}

export function approveConversionOrder(id, { operator = '运营后台' } = {}) {
  const rec = conversionOrders.find((o) => o.id === id);
  if (!rec || rec.status !== CONVERSION_STATUS.PENDING) return { ok: false, error: '订单状态不允许通过' };
  const isCryptoIn = rec.direction === CONVERT_DIRECTION.CRYPTO_TO_FIAT;
  if (isCryptoIn) {
    const bucket = cryptoBalances[rec.userId] && cryptoBalances[rec.userId][rec.asset];
    if (bucket) {
      bucket.total = Math.max(0, Number(bucket.total || 0) - rec.amount);
      bucket.frozen = Math.max(0, Number(bucket.frozen || 0) - rec.amount);
    }
    applyWalletDelta(rec.userId, rec.fiat, rec.receive);
  } else {
    applyWalletDelta(rec.userId, rec.fiat, -rec.amount);
    if (!cryptoBalances[rec.userId]) cryptoBalances[rec.userId] = {};
    const bucket = cryptoBalances[rec.userId][rec.asset] || { total: 0, locked: 0, frozen: 0 };
    bucket.total = Number(bucket.total || 0) + rec.receive;
    cryptoBalances[rec.userId][rec.asset] = bucket;
  }
  rec.status = CONVERSION_STATUS.COMPLETED;
  rec.operator = operator;
  rec.updatedAt = formatNow();
  rec.history.push({ type: 'completed', timestamp: rec.updatedAt, actor: operator, note: '运营复核通过并执行' });
  logAudit({ operator, category: 'crypto', action: 'convert-approve', target: rec.businessNo, targetId: rec.id, note: '转换执行完成' });
  pushNotification({
    type: 'wallet',
    title: '转换已完成',
    body: '{asset} 与 {fiat} 的转换已完成。',
    args: { asset: rec.asset, fiat: rec.fiat },
  }, rec.userId);
  Storage.save();
  return { ok: true, order: rec };
}

// 数币法币通道·出金到银行户口（2026-12-15 · VATP 诉求①）：一次提交落两张单——
// ① 兑换单（数币→法币）即时执行，汇率提交时锁定（operator='数币法币通道'）；
// ② 出金单走 submitWithdrawRequest 既有资金审核流程（source='vatp-cashout'）。
// 双向回链：conv.linkedWithdrawId ⇄ wd.linkedConversionId。
// 兑换腿已完成、出金腿失败时法币已入平台钱包，可从出金页重新发起，不回滚兑换。
export function submitVatpCashout({ asset, amount, cardId, userId = myUid() }) {
  if (!isFeatureLive('vatp')) return { ok: false, error: '功能暂未开放' };
  const card = bankCards.find((c) => c.id === cardId);
  if (!card || card.whitelistStatus !== BANK_CARD_STATUS.VERIFIED) return { ok: false, error: '请选择已认证的银行户口' };
  const fiat = card.currency;
  if (!conversionConfig.fiats.includes(fiat)) return { ok: false, error: '该户口币种暂不支持' };
  if (!conversionConfig.assets.includes(asset)) return { ok: false, error: '该资产暂不支持兑换' };

  const conv = submitConversionOrder({
    direction: CONVERT_DIRECTION.CRYPTO_TO_FIAT, asset, fiat, amount,
    userId, operator: '数币法币通道', source: 'vatp-cashout', notify: false,
  });
  if (!conv.ok) return conv;
  const done = approveConversionOrder(conv.order.id, { operator: '数币法币通道' });
  if (!done.ok) return { ok: false, error: done.error || '兑换执行失败' };

  // 出金按兑换净入账落额（minor unit 向下截断）；round 会超出已入账 receive，可用校验会失败
  const wd = submitWithdrawRequest({
    currency: fiat, amount: Math.floor(conv.order.receive * 100) / 100,
    method: '银行转账', cardId, source: 'vatp-cashout',
  });
  if (!wd) return { ok: false, error: '兑换已完成，出金提交失败；法币已入平台钱包，请从出金页重新发起', order: conv.order };

  conv.order.linkedWithdrawId = wd.id;
  wd.linkedConversionId = conv.order.id;
  Storage.save();
  return { ok: true, conversion: conv.order, withdraw: wd };
}

export function rejectConversionOrder(id, { operator = '运营后台', reason = '' } = {}) {
  const rec = conversionOrders.find((o) => o.id === id);
  if (!rec || rec.status !== CONVERSION_STATUS.PENDING) return { ok: false, error: '订单状态不允许驳回' };
  if (!String(reason || '').trim()) return { ok: false, error: '请填写驳回原因' };
  if (rec.direction === CONVERT_DIRECTION.CRYPTO_TO_FIAT) {
    const bucket = cryptoBalances[rec.userId] && cryptoBalances[rec.userId][rec.asset];
    if (bucket) bucket.frozen = Math.max(0, Number(bucket.frozen || 0) - rec.amount);
  }
  rec.status = CONVERSION_STATUS.REJECTED;
  rec.rejectReason = String(reason || '').trim();
  rec.operator = operator;
  rec.updatedAt = formatNow();
  rec.history.push({ type: 'rejected', timestamp: rec.updatedAt, actor: operator, note: rec.rejectReason });
  logAudit({ operator, category: 'crypto', action: 'convert-reject', target: rec.businessNo, targetId: rec.id, note: rec.rejectReason });
  pushNotification({
    type: 'wallet',
    title: '转换申请未通过',
    body: '转换申请未通过：{reason}',
    args: { reason: rec.rejectReason },
  }, rec.userId);
  Storage.save();
  return { ok: true, order: rec };
}

export function updateConversionConfig(patch = {}, { operator = '运营后台' } = {}) {
  const num = (v, min, max) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const next = { ...conversionConfig };
  if (patch.spreadPct !== undefined) {
    const v = num(patch.spreadPct, 0, 10);
    if (v === null) return { ok: false, error: '点差需在 0–10% 之间' };
    next.spreadPct = v;
  }
  if (patch.feePct !== undefined) {
    const v = num(patch.feePct, 0, 10);
    if (v === null) return { ok: false, error: '手续费需在 0–10% 之间' };
    next.feePct = v;
  }
  if (patch.quoteTtlSec !== undefined) {
    const v = num(patch.quoteTtlSec, 10, 300);
    if (v === null) return { ok: false, error: '报价有效期需在 10–300 秒' };
    next.quoteTtlSec = v;
  }
  if (patch.rates && typeof patch.rates === 'object') {
    next.rates = { ...next.rates, ...patch.rates };
    for (const [key, value] of Object.entries(next.rates)) {
      if (!(Number(value) > 0)) return { ok: false, error: `汇率 ${key} 必须大于 0` };
    }
  }
  if (patch.enabled !== undefined) next.enabled = Boolean(patch.enabled);
  Object.assign(conversionConfig, next);
  logAudit({ operator, category: 'config', action: 'update', target: '数法转换配置', targetId: 'conversion', note: `点差 ${next.spreadPct}% · 手续费 ${next.feePct}%` });
  Storage.save();
  return { ok: true, config: conversionConfig };
}

// 种子：待复核 / 执行中 / 已完成 / 已驳回各一条，四态在记录页与详情页都看得到。
(function seedConversionOrders() {
  const now = formatNow();
  const addr = outboundAddressesOf('u1').find((a) => a.status === 'active' && a.whitelist?.USDT === 'active');
  {
    const q1 = getConversionQuote({ direction: CONVERT_DIRECTION.CRYPTO_TO_FIAT, asset: 'USDT', fiat: 'HKD', amount: 500 });
    if (q1.ok) {
      conversionOrders.push({
        id: 'cv-seed-1', businessNo: 'CV202612100001', userId: 'u1',
        direction: CONVERT_DIRECTION.CRYPTO_TO_FIAT, asset: 'USDT', fiat: 'HKD',
        amount: 500, receive: q1.receive, receiveUnit: 'HKD', rate: q1.rate, effectiveRate: q1.effectiveRate,
        spreadPct: q1.spreadPct, feePct: q1.feePct, feeAmount: q1.feeAmount, feeUnit: 'HKD', networkFee: q1.networkFee,
        cardId: '', cardLabel: '',
        addressId: '', addressLabel: '', addressText: '',
        status: CONVERSION_STATUS.PENDING, createdAt: now, updatedAt: now,
        history: [{ type: 'submitted', timestamp: now, actor: 'user', note: '提交数法转换申请' }],
      });
      if (cryptoBalances.u1?.USDT) cryptoBalances.u1.USDT.frozen = Number(cryptoBalances.u1.USDT.frozen || 0) + 500;
    }
  }
  if (addr) {
    const q2 = getConversionQuote({ direction: CONVERT_DIRECTION.FIAT_TO_CRYPTO, asset: 'USDT', fiat: 'HKD', amount: 10000 });
    if (q2.ok) {
      conversionOrders.push({
        id: 'cv-seed-2', businessNo: 'CV202612090002', userId: 'u1',
        direction: CONVERT_DIRECTION.FIAT_TO_CRYPTO, asset: 'USDT', fiat: 'HKD',
        amount: 10000, receive: q2.receive, receiveUnit: 'USDT', rate: q2.rate, effectiveRate: q2.effectiveRate,
        spreadPct: q2.spreadPct, feePct: q2.feePct, feeAmount: q2.feeAmount, feeUnit: 'USDT', networkFee: q2.networkFee,
        cardId: '', cardLabel: '', addressId: addr.id, addressLabel: addr.label, addressText: addr.address,
        status: CONVERSION_STATUS.COMPLETED, createdAt: '2026-12-09 10:20:00', updatedAt: '2026-12-09 11:05:00',
        history: [
          { type: 'submitted', timestamp: '2026-12-09 10:20:00', actor: 'user', note: '提交数法转换申请' },
          { type: 'completed', timestamp: '2026-12-09 11:05:00', actor: '运营后台', note: '运营复核通过并执行' },
        ],
      });
    }
  }
  const q3 = getConversionQuote({ direction: CONVERT_DIRECTION.CRYPTO_TO_FIAT, asset: 'USDC', fiat: 'HKD', amount: 300 });
  if (q3.ok) {
    conversionOrders.push({
      id: 'cv-seed-3', businessNo: 'CV202612080003', userId: 'u1',
      direction: CONVERT_DIRECTION.CRYPTO_TO_FIAT, asset: 'USDC', fiat: 'HKD',
      amount: 300, receive: q3.receive, receiveUnit: 'HKD', rate: q3.rate, effectiveRate: q3.effectiveRate,
      spreadPct: q3.spreadPct, feePct: q3.feePct, feeAmount: q3.feeAmount, feeUnit: 'HKD', networkFee: q3.networkFee,
      cardId: '', cardLabel: '',
      addressId: '', addressLabel: '', addressText: '',
      status: CONVERSION_STATUS.REJECTED, rejectReason: '資金來源核驗未通過', createdAt: '2026-12-08 15:30:00', updatedAt: '2026-12-08 16:10:00',
      history: [
        { type: 'submitted', timestamp: '2026-12-08 15:30:00', actor: 'user', note: '提交数法转换申请' },
        { type: 'rejected', timestamp: '2026-12-08 16:10:00', actor: '运营后台', note: '資金來源核驗未通過' },
      ],
    });
  }
  const q4 = getConversionQuote({ direction: CONVERT_DIRECTION.FIAT_TO_CRYPTO, asset: 'USDC', fiat: 'HKD', amount: 4000 });
  if (q4.ok) {
    conversionOrders.push({
      id: 'cv-seed-4', businessNo: 'CV202612110004', userId: 'u1',
      direction: CONVERT_DIRECTION.FIAT_TO_CRYPTO, asset: 'USDC', fiat: 'HKD',
      amount: 4000, receive: q4.receive, receiveUnit: 'USDC', rate: q4.rate, effectiveRate: q4.effectiveRate,
      spreadPct: q4.spreadPct, feePct: q4.feePct, feeAmount: q4.feeAmount, feeUnit: 'USDC', networkFee: q4.networkFee,
      cardId: '', cardLabel: '',
      addressId: addr ? addr.id : '', addressLabel: addr ? addr.label : '', addressText: addr ? addr.address : '',
      status: CONVERSION_STATUS.PROCESSING, createdAt: '2026-12-11 09:40:00', updatedAt: '2026-12-11 10:15:00',
      history: [
        { type: 'submitted', timestamp: '2026-12-11 09:40:00', actor: 'user', note: '提交数法转换申请' },
        { type: 'processing', timestamp: '2026-12-11 10:15:00', actor: '运营后台', note: '复核通过，执行中' },
      ],
    });
  }
})();

// ============================================================================
// CIES 投資移民配套（2026-12-10 立；2026-12-15 收敛为「证明清单」）
// ---------------------------------------------------------------------------
// 平台不开设 CIES 指定账户、不主张受委聘金融中介身份——
// 只出具「本平台资产与交易」的证明文件，供客户交给执业会计师 / 顾问：
//   平台资产证明、交易记录、资金流水（按抬头、语种出具，1–2 个工作日）。
// 不做：指定账户、净资产证明、获许资产合规判断、入境申请、HKIC 组合。
// 金额只写「本平台持有」；是否属于 CIES 获许资产由执业会计师判断。
// ============================================================================

export const CIES_DOC_STATUS = {
  PENDING: 'pending',   // 已提交，待簽發
  ISSUED: 'issued',     // 已簽發，可下載
  SENT: 'sent',         // 正本已寄出
  VOID: 'void',         // 作廢（保留痕跡，不刪除）
};

export const ciesConfig = {
  netAssetMin: 30000000,
  investmentRequired: 27000000,
  hkicAmount: 3000000,
  residentialEligibleFrom: '2025-09-17',
  processingDays: '1–2',
  caps: {
    fund: 10000000,
    non_residential: 15000000,
    residential: 10000000,
  },
  // 可出具的三类证明：只覆盖本平台持有的资产与交易（2026-12-15 改名，key 不变）
  docTypes: [
    { key: 'statement', label: '平台资产证明', note: '本平台持有的基金、项目与现金' },
    { key: 'contract_note', label: '交易记录', note: '基金申赎、项目认购与分红' },
    { key: 'cash_flow', label: '资金流水证明', note: '入金、出金与兑换' },
  ],
  recipients: ['入境处', '执业会计师', '移民顾问', '本人'],
  languages: ['zh-HK', 'en'],
};

// 證明文件申請單：申請 → 簽發 → 寄送 / 作廢
export const ciesDocRequests = [
  {
    id: 'cdr-seed-1', userId: 'u1', type: 'statement',
    periodLabel: '截至 2026-12-08', basisDate: '2026-12-08',
    recipient: '入境处', language: 'zh-HK', delivery: 'download', address: '',
    status: CIES_DOC_STATUS.ISSUED, docNo: 'CIES-20261208-001',
    createdAt: '2026-12-08 09:40', issuedAt: '2026-12-08 15:20', issuedBy: '合规 · 陈敏',
    history: [
      { type: 'submitted', timestamp: '2026-12-08 09:40', actor: '用户', note: '提交申请' },
      { type: 'issued', timestamp: '2026-12-08 15:20', actor: '合规 · 陈敏', note: '签发 CIES-20261208-001' },
    ],
  },
  {
    id: 'cdr-seed-2', userId: 'u1', type: 'contract_note',
    periodLabel: '2026-11-01 至 2026-12-09', basisDate: '',
    periodFrom: '2026-11-01', periodTo: '2026-12-09',
    recipient: '执业会计师', language: 'zh-HK', delivery: 'download', address: '',
    status: CIES_DOC_STATUS.PENDING, docNo: '',
    createdAt: '2026-12-09 16:05', issuedAt: '', issuedBy: '',
    history: [{ type: 'submitted', timestamp: '2026-12-09 16:05', actor: '用户', note: '提交申请' }],
  },
];

/** 近 N 个月窗口起点（YYYY-MM-DD）。 */
function ciesWindowStart(months = 12) {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 平台资产证明（2026-12-15）：只列本平台持有的现金、基金与项目。
    · 现金与基金按基准日回算（钱包 / 净值 as-of）；
    · 项目持仓没有历史估值，按最近一次估值并逐行标估值日（lastUpdated）。
    不做 CIES 获许资产判断——是否属于获许资产由执业会计师核证。 */
export function getCiesAssetStatement(userId = myUid(), basisDate = todayStr()) {
  const d = String(basisDate || todayStr()).slice(0, 10);
  const fp = fundPortfolioAsOf(userId, d);
  const pp = getProjectPortfolio(userId);
  const rows = [];
  fp.cash.forEach((c) => {
    const amount = Number(c.balance) || 0;
    if (!(amount > 0)) return;
    rows.push({
      kind: 'cash', name: c.currency, currency: c.currency,
      shares: 0,
      valueHKD: roundToMinor(convertToHKD(amount, c.currency), 'HKD'),
      valueDate: d,
    });
  });
  fp.rows.forEach((r) => {
    const fund = funds.find((f) => f.id === r.fundId);
    const navDate = fund ? navPointAsOf(fund, d).navDate : d;
    rows.push({
      kind: 'fund', name: r.fundName, currency: r.currency,
      shares: r.shares,
      valueHKD: roundToMinor(convertToHKD(r.marketValue, r.currency), 'HKD'),
      valueDate: navDate || d,
    });
  });
  pp.rows.forEach((h) => {
    rows.push({
      kind: 'project', name: h.projectName, currency: 'HKD',
      shares: h.shares,
      valueHKD: roundToMinor(Number(h.currentValue) || 0, 'HKD'),
      valueDate: h.lastUpdated || d,
    });
  });
  const totalHKD = roundToMinor(rows.reduce((s, r) => s + r.valueHKD, 0), 'HKD');
  return { date: d, rows, totalHKD };
}

/** 交易记录行（基金申赎 + 已确权项目认购 + 已发放分红），按日期倒序。 */
export function getCiesTradeRows(userId = myUid(), from = ciesWindowStart(12), to = todayStr()) {
  const lo = String(from).slice(0, 10);
  const hi = String(to).slice(0, 10);
  const inRange = (day) => {
    const x = String(day || '').slice(0, 10);
    return Boolean(x) && x >= lo && x <= hi;
  };
  const rows = [];
  fundStatements
    .filter((s) => s.userId === userId && inRange(s.confirmedAt || s.date))
    .forEach((s) => rows.push({
      id: s.id, date: String(s.confirmedAt || s.date).slice(0, 10),
      kind: 'fund', label: s.tradeType || '认购',
      detail: s.fundName || s.fundId,
      amount: Number(s.amount) || 0, currency: s.currency || 'HKD',
    }));
  projectOrders
    .filter((o) => o.userId === userId && o.status === 'confirmed' && inRange(o.confirmedAt))
    .forEach((o) => {
      const project = getLiveProjectById(o.projectId);
      rows.push({
        id: o.id, date: String(o.confirmedAt).slice(0, 10),
        kind: 'project', label: '项目认购',
        detail: project ? projectTitle(project, 'zh-HK') : o.projectId,
        amount: Number(o.amount) || 0, currency: o.currency || 'HKD',
      });
    });
  dividendRecords
    .filter((dv) => dv.userId === userId && dv.status === 'paid' && inRange(dv.payDate))
    .forEach((dv) => rows.push({
      id: dv.id, date: dv.payDate, kind: 'dividend', label: '分红',
      detail: dv.projectName,
      amount: Number(dv.amount) || 0, currency: 'HKD',
    }));
  return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/** 资金流水行（平台钱包的已完成流水）。钱包是单实例演示账户，只对其归属用户返回。 */
export function getCiesCashFlowRows(userId = myUid(), from = ciesWindowStart(12), to = todayStr()) {
  if (userId !== 'u1') return [];
  const lo = String(from).slice(0, 10);
  const hi = String(to).slice(0, 10);
  return transactions
    .filter((tx) => {
      const d = String(tx.createdAt || '').slice(0, 10);
      return tx.status === 'completed' && d && d >= lo && d <= hi;
    })
    .map((tx) => ({
      id: tx.id, date: String(tx.createdAt).slice(0, 10),
      type: tx.type, amount: Number(tx.amount) || 0, currency: tx.currency || 'HKD',
    }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/** 页面三行证明的摘要：金额只写本平台持有；笔数取近 12 个月。 */
export function getCiesProofSummary(userId = myUid()) {
  const stmt = getCiesAssetStatement(userId, todayStr());
  const trades = getCiesTradeRows(userId);
  const flows = getCiesCashFlowRows(userId);
  return {
    totalHKD: stmt.totalHKD,
    tradeCount: trades.length,
    flowCount: flows.length,
  };
}

export function ciesDocRequestsOf(userId = myUid()) {
  return ciesDocRequests
    .filter((r) => r.userId === userId)
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function ciesDocTypeOf(key) {
  return ciesConfig.docTypes.find((d) => d.key === key) || null;
}

export function submitCiesDocRequest({
  type, basisDate = '', periodFrom = '', periodTo = '', periodLabel = '',
  recipient, language, delivery, address = '', userId = myUid(),
}) {
  const conf = ciesConfig;
  if (!conf.docTypes.some((d) => d.key === type)) return { ok: false, error: '该文件类型暂不可出具' };
  if (!conf.recipients.includes(recipient)) return { ok: false, error: '请选择抬头' };
  if (!conf.languages.includes(language)) return { ok: false, error: '请选择语言' };
  if (!['download', 'mail'].includes(delivery)) return { ok: false, error: '请选择交付方式' };
  if (delivery === 'mail' && !String(address).trim()) return { ok: false, error: '请填写邮寄地址' };
  if (type === 'statement' && !basisDate) return { ok: false, error: '请选择基准日' };
  const pFrom = String(periodFrom || '').slice(0, 10);
  const pTo = String(periodTo || '').slice(0, 10);
  if (type !== 'statement') {
    if (!pFrom || !pTo) return { ok: false, error: '请选择完整的起止期间' };
    if (pFrom > pTo) return { ok: false, error: '结束日期不能早于开始日期' };
  }
  const label = type === 'statement'
    ? `截至 ${basisDate}`
    : (String(periodLabel).trim() || `${pFrom} 至 ${pTo}`);

  const now = formatNow();
  const rec = {
    id: `cdr${Date.now()}`,
    userId, type,
    periodLabel: label,
    basisDate: type === 'statement' ? basisDate : '',
    periodFrom: type === 'statement' ? '' : pFrom,
    periodTo: type === 'statement' ? '' : pTo,
    recipient, language, delivery, address,
    status: CIES_DOC_STATUS.PENDING, docNo: '',
    createdAt: now, issuedAt: '', issuedBy: '',
    history: [{ type: 'submitted', timestamp: now, actor: '用户', note: '提交申请' }],
  };
  ciesDocRequests.unshift(rec);
  logAudit({ operator: '用户', category: 'cies', action: 'submit', target: rec.id, targetId: rec.id, note: `申请${ciesDocTypeOf(type)?.label || type} · 抬头 ${recipient}` });
  Storage.save();
  return { ok: true, request: rec };
}

export function issueCiesDocRequest(id, { operator = '运营后台' } = {}) {
  const rec = ciesDocRequests.find((r) => r.id === id);
  if (!rec || rec.status !== CIES_DOC_STATUS.PENDING) return { ok: false, error: '仅待签发的申请可签发' };
  const now = formatNow();
  const seq = String(ciesDocRequests.filter((r) => r.docNo).length + 1).padStart(3, '0');
  rec.docNo = `CIES-${String(now).slice(0, 10).replace(/-/g, '')}-${seq}`;
  rec.status = CIES_DOC_STATUS.ISSUED;
  rec.issuedAt = now;
  rec.issuedBy = operator;
  rec.history.push({ type: 'issued', timestamp: now, actor: operator, note: `签发 ${rec.docNo}` });
  logAudit({ operator, category: 'cies', action: 'issue', target: rec.docNo, targetId: rec.id, note: `签发${ciesDocTypeOf(rec.type)?.label || rec.type}` });
  Storage.save();
  return { ok: true, request: rec };
}

export function sendCiesDocRequest(id, { operator = '运营后台', tracking = '' } = {}) {
  const rec = ciesDocRequests.find((r) => r.id === id);
  if (!rec || rec.status !== CIES_DOC_STATUS.ISSUED) return { ok: false, error: '仅已签发的申请可寄送' };
  const now = formatNow();
  rec.status = CIES_DOC_STATUS.SENT;
  rec.mailedAt = now;
  rec.tracking = tracking;
  rec.history.push({ type: 'sent', timestamp: now, actor: operator, note: tracking ? `已寄出 · ${tracking}` : '已寄出' });
  logAudit({ operator, category: 'cies', action: 'send', target: rec.docNo, targetId: rec.id, note: '正本已寄出' });
  Storage.save();
  return { ok: true, request: rec };
}

export function voidCiesDocRequest(id, { operator = '运营后台', reason = '' } = {}) {
  const rec = ciesDocRequests.find((r) => r.id === id);
  if (!rec || rec.status === CIES_DOC_STATUS.VOID) return { ok: false, error: '该申请已作废' };
  if (!String(reason).trim()) return { ok: false, error: '请填写作废原因' };
  const now = formatNow();
  rec.status = CIES_DOC_STATUS.VOID;
  rec.voidReason = reason;
  rec.voidedAt = now;
  rec.history.push({ type: 'void', timestamp: now, actor: operator, note: reason });
  logAudit({ operator, category: 'cies', action: 'void', target: rec.docNo || rec.id, targetId: rec.id, note: `作废：${reason}` });
  Storage.save();
  return { ok: true, request: rec };
}

export function updateCiesConfig(patch = {}, { operator = '运营后台' } = {}) {
  const next = { ...ciesConfig, ...patch };
  next.caps = { ...ciesConfig.caps, ...(patch.caps || {}) };
  if (!(Number(next.netAssetMin) > 0)) return { ok: false, error: '净资产要求必须大于 0' };
  if (!(Number(next.investmentRequired) > 0)) return { ok: false, error: '投资额必须大于 0' };
  if (!(Number(next.hkicAmount) >= 0)) return { ok: false, error: 'HKIC 组合金额不能为负' };
  Object.assign(ciesConfig, next);
  logAudit({ operator, category: 'config', action: 'update', target: 'CIES 配置', targetId: 'cies', note: `投资额 ${next.investmentRequired} · 上限 ${Object.values(next.caps).join('/')}` });
  Storage.save();
  return { ok: true, config: ciesConfig };
}

// 研报交付（2026-12-14 收敛）：PDF 一律以邮件附件发送，不再生成阅读链接。
// 内容由投研部门提供，原型只负责「后台上传 → 邮件附件投递」这条管道。
export const researchDeliveryConfig = {
  attachMaxMb: 20, // 邮件附件硬上限：超过直接失败，不自动改发链接
  sender: 'research@highblockhk.com',
  senderLabel: 'HighBlock 投研',
};

export const researchDeliveries = [];

// 研报 PDF 文件映射：insightId → { name, sizeMb, uploadedAt, uploadedBy }
// 内容层（insights.js）不持有文件；上传入口在后台「研报管理」。
export const researchFiles = {
  i1: { name: '算力链的下一段.pdf', sizeMb: 2.4, uploadedAt: '2026-11-28', uploadedBy: '投研部' },
  i2: { name: 'Pre-IPO 定价的锚在哪里.pdf', sizeMb: 12.8, uploadedAt: '2026-11-12', uploadedBy: '投研部' },
};

export function getResearchFile(insightId) {
  return researchFiles[insightId] || null;
}

export function uploadResearchFile(insightId, { name, sizeMb } = {}, { operator = '运营后台' } = {}) {
  if (!insightId) return { ok: false, error: '缺少研报' };
  const fileName = String(name || '').trim();
  if (!fileName) return { ok: false, error: '请选择 PDF 文件' };
  const size = Number(sizeMb) || 0;
  if (!size) return { ok: false, error: '文件大小无效' };
  if (size > Number(researchDeliveryConfig.attachMaxMb)) {
    return { ok: false, error: '文件超过邮件附件上限' };
  }
  const file = { name: fileName, sizeMb: size, uploadedAt: formatNow().slice(0, 10), uploadedBy: operator };
  researchFiles[insightId] = file;
  logAudit({
    operator, category: 'research', action: 'upload', target: insightId, targetId: insightId,
    note: `上传研报 PDF · ${fileName}（${size.toFixed(1)} MB）`,
  });
  Storage.save();
  return { ok: true, file };
}

export function researchDeliveriesOf(userId = myUid()) {
  return researchDeliveries.filter((d) => d.userId === userId);
}

export function sendResearchEmail({ insightId, title, email, userId = myUid() }) {
  const to = String(email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: '请输入有效的邮箱地址' };
  if (!insightId) return { ok: false, error: '缺少文章' };
  const file = researchFiles[insightId];
  if (!file) return { ok: false, error: '该研报尚未上传 PDF 文件' };
  if (Number(file.sizeMb) > Number(researchDeliveryConfig.attachMaxMb)) {
    return { ok: false, error: '文件超过邮件附件上限' };
  }
  const now = formatNow();
  const rec = {
    id: `rd${Date.now()}`,
    userId, insightId, title: title || '', email: to,
    mode: 'pdf',
    pdfSizeMb: Number(file.sizeMb) || 0,
    fileName: file.name,
    status: 'sent',
    createdAt: now,
  };
  researchDeliveries.unshift(rec);
  logAudit({ operator: '用户', category: 'research', action: 'send', target: insightId, targetId: rec.id, note: `发送${title || insightId}至 ${to}（PDF 附件）` });
  Storage.save();
  return { ok: true, delivery: rec };
}

// 审批（演示：运营一人审批；大额需第二人——本期不建重复审批 UI，依赖托管风控）
export function approveCryptoWithdrawal(id, { operator = '运营后台' } = {}) {
  const row = cryptoWithdrawals.find(w => w.id === id);
  if (!row || row.status !== 'pending_approval') return { ok: false };
  row.approvedAt = formatNow();
  row.approvedBy = operator;
  const cap = cryptoCapabilities.find(c => c.key === 'withdrawApi');
  row.status = cap && cap.available ? 'submitted' : 'manual_pending';
  logCryptoCall(cap && cap.available ? '签名并提交托管' : '转人工执行（API 未开放）',
    { businessNo: row.businessNo, amount: row.amount, feeCap: row.fee },
    '签名服务只签「审批记录与指令哈希一致」的指令');
  logAudit({
    operator, category: 'crypto', action: 'approve', target: row.businessNo, targetId: row.id,
    note: `提现审批通过 · ${row.asset} ${row.amount} → ${row.status}`,
  });
  Storage.save();
  return { ok: true, status: row.status };
}

export function rejectCryptoWithdrawal(id, reason, { operator = '运营后台' } = {}) {
  const row = cryptoWithdrawals.find(w => w.id === id);
  if (!row || row.status !== 'pending_approval') return { ok: false };
  row.status = 'rejected';
  row.note = reason || '审批未通过';
  row.rejectedBy = operator;
  releaseCryptoWithdrawal(row);
  logAudit({
    operator, category: 'crypto', action: 'reject', target: row.businessNo, targetId: row.id,
    note: `提现驳回 · ${row.asset} ${row.amount} · ${row.note}`,
  });
  Storage.save();
  return { ok: true };
}

function releaseCryptoWithdrawal(row) {
  if (!row.frozenHeld) return;
  const bucket = cryptoBalances[row.userId] && cryptoBalances[row.userId][row.asset];
  if (bucket) bucket.frozen = Math.max(0, Number(bucket.frozen || 0) - Number(row.amount || 0));
  row.frozenHeld = false;
}

// 演示：推进提现状态（真实环境由审批 / 托管 Webhook 驱动）
export function advanceCryptoWithdrawal(id) {
  const row = cryptoWithdrawals.find(w => w.id === id);
  if (!row) return { ok: false };
  if (row.status === 'pending_approval') return approveCryptoWithdrawal(id);
  if (row.status === 'manual_pending' || row.status === 'submitted') {
    row.status = 'broadcasting';
    row.custodyOrderNo = row.custodyOrderNo || `CW-ORD-${String(Date.now()).slice(-5)}`;
    logCryptoCall('托管执行中', { businessNo: row.businessNo, custodyOrderNo: row.custodyOrderNo });
  } else if (row.status === 'broadcasting' || row.status === 'unknown') {
    row.status = 'confirmed';
    row.txHash = `0x${String(Date.now()).padStart(16, '0')}a3f6c9e2b7d4f1a8c5e0b3d6f9a2c7e4b1d8f0a5c3e6b9d2f7a4c1e8b5d0f3a6`;
    if (row.frozenHeld) {
      const bucket = cryptoBalances[row.userId] && cryptoBalances[row.userId][row.asset];
      if (bucket) {
        bucket.frozen = Math.max(0, Number(bucket.frozen || 0) - Number(row.amount || 0));
        bucket.total = Math.max(0, Number(bucket.total || 0) - Number(row.amount || 0));
      }
      row.frozenHeld = false;
    }
    const addr = cryptoAddressOf(row.addressId);
    if (addr) addr.firstCapUsed = true;
    pushNotification({ type: 'wallet', title: '提币已汇出', body: '{asset} {amt} 已汇出，可在记录中查看链上交易。', args: { asset: row.asset, amt: String(row.netAmount) } });
  } else if (row.status === 'failed') {
    return { ok: false };
  } else {
    return { ok: false };
  }
  Storage.save();
  return { ok: true, status: row.status };
}

// 演示：入金状态推进（真实环境由托管 Webhook 驱动）
export function advanceCryptoDeposit(id) {
  const row = cryptoDeposits.find(d => d.id === id);
  if (!row) return { ok: false };
  if (row.status === 'confirming') {
    row.status = 'credited';
    row.confirmations = row.required;
    row.creditedAt = formatNow();
    row.availableAt = cryptoStamp(24);
    row.custodyFlowId = `FL-${String(Date.now()).slice(-5)}`;
    const bucket = cryptoBalances[row.userId] && cryptoBalances[row.userId][row.asset];
    if (bucket) {
      bucket.total = Number(bucket.total || 0) + Number(row.amount || 0);
      bucket.locked = Number(bucket.locked || 0) + Number(row.amount || 0);
    }
    pushNotification({ type: 'wallet', title: '充币已入账', body: '{asset} {amt} 已入账，24 小时后可提。', args: { asset: row.asset, amt: String(row.amount) } });
    maybeAutoConvertOnCryptoDeposit(row);   // 充币自动兑换（VATP 诉求②，已授权时）
  } else {
    return { ok: false };
  }
  Storage.save();
  return { ok: true, status: row.status };
}

// 异常充值处置（2026-12-06）：unmatched 可人工确认入账，wrong_asset / under_min 只能退回；
// 处理完保留原状态与原因，不删除记录——它是对账与合规的证据。
export function resolveCryptoDeposit(id, action, { reason = '', operator = '运营后台' } = {}) {
  const row = cryptoDeposits.find(d => d.id === id);
  if (!row) return { ok: false, error: '记录不存在' };
  if (!['unmatched', 'wrong_asset', 'under_min'].includes(row.status)) {
    return { ok: false, error: '该记录不在异常队列' };
  }
  if (action === 'credit') {
    if (row.status === 'wrong_asset') return { ok: false, error: '非白名单资产不能直接入账，请退回' };
    if (row.status === 'under_min') return { ok: false, error: '低于最小充币额不能直接入账，请退回' };
    row.status = 'credited';
    row.confirmations = row.required;
    row.creditedAt = formatNow();
    row.availableAt = cryptoStamp(24);
    row.custodyFlowId = row.custodyFlowId || `FL-${String(Date.now()).slice(-5)}`;
    const bucket = cryptoBalances[row.userId] && cryptoBalances[row.userId][row.asset];
    if (bucket) {
      bucket.total = Number(bucket.total || 0) + Number(row.amount || 0);
      bucket.locked = Number(bucket.locked || 0) + Number(row.amount || 0);
    }
    pushNotification({
      type: 'wallet', title: '充币已入账',
      body: '{asset} {amt} 经核实后已入账，24 小时后可提。',
      args: { asset: row.asset, amt: String(row.amount) },
    });
    maybeAutoConvertOnCryptoDeposit(row);   // 充币自动兑换（VATP 诉求②，已授权时）
  } else if (action === 'return') {
    row.status = 'reversed';
    row.reason = String(reason || '').trim() || '运营退回（未入账）';
  } else {
    return { ok: false, error: '未知处置动作' };
  }
  row.handledBy = operator;
  row.handledAt = formatNow();
  row.handleNote = String(reason || '').trim();
  logAudit({
    operator, category: 'crypto', action: action === 'credit' ? 'approve' : 'reject',
    target: `${row.asset} 充值 · ${row.txHash ? row.txHash.slice(0, 12) : row.id}`,
    targetId: row.id,
    note: `异常充值处置：${action === 'credit' ? '人工入账' : '退回'}${reason ? ` · ${reason}` : ''}`,
  });
  logCryptoCall(action === 'credit' ? '异常充值人工入账' : '异常充值退回', { id: row.id, asset: row.asset, amount: row.amount }, reason || '');
  Storage.save();
  return { ok: true, status: row.status };
}

// 充币自动兑换（2026-12-15 · VATP 诉求②）：已授权自动兑换的演示账户，充币入账后
// 自动换成 HKD——先释放本笔的 24h 锁定再提交（否则可用校验失败）；失败时原样恢复
// 锁定（整笔留回数币）。只对当前演示账户生效（同 mmf-sweep 先例）；超限额整笔跳过，
// 不做部分兑换。
export function maybeAutoConvertOnCryptoDeposit(row) {
  if (!isFeatureLive('vatp')) return { ok: false };
  if (!row || row.status !== 'credited') return { ok: false };
  if (!vatpAutoConvert.enabled || !hasAgreedVatp(row.userId)) return { ok: false };
  if (row.userId !== currentUser.id) return { ok: false };
  const asset = row.asset;
  const amount = Number(row.amount || 0);
  if (!asset || !amount) return { ok: false };
  if (!conversionConfig.assets.includes(asset)) return { ok: false };
  if (amount < (conversionConfig.minCrypto[asset] || 0) || amount > (conversionConfig.maxCrypto[asset] || Infinity)) {
    pushNotification({
      type: 'wallet', title: '充币未自动兑换',
      body: '{asset} {amt} 超出自动兑换限额，已保留为数币余额。',
      args: { asset, amt: String(amount) },
    }, row.userId);
    return { ok: false };
  }
  const bucket = cryptoBalances[row.userId] && cryptoBalances[row.userId][asset];
  if (!bucket) return { ok: false };

  const prevLocked = Number(bucket.locked || 0);
  const prevAvailableAt = row.availableAt;
  bucket.locked = Math.max(0, prevLocked - amount);
  row.availableAt = null;

  const conv = submitConversionOrder({
    direction: CONVERT_DIRECTION.CRYPTO_TO_FIAT, asset, fiat: 'HKD', amount,
    userId: row.userId, operator: '数币法币通道', source: 'vatp-auto-convert', notify: false,
  });
  if (!conv.ok) {
    bucket.locked = prevLocked;      // 失败原样恢复：整笔留回数币（含 24h 锁定）
    row.availableAt = prevAvailableAt;
    return conv;
  }
  const done = approveConversionOrder(conv.order.id, { operator: '数币法币通道' });
  if (!done.ok) {
    bucket.frozen = Math.max(0, Number(bucket.frozen || 0) - amount);  // 解冻兜底：钱不悬在冻结位
    return done;
  }
  return { ok: true, conversion: conv.order };
}

export function sweepCryptoUnlocks(userId = currentUser.id) {
  const now = Date.now();
  cryptoDeposits
    .filter(d => d.userId === userId && d.status === 'credited' && d.availableAt)
    .forEach(d => {
      if (new Date(String(d.availableAt).replace(' ', 'T')).getTime() <= now) {
        const bucket = cryptoBalances[userId] && cryptoBalances[userId][d.asset];
        // 只在「这笔确实还挂在 locked 里」时释放：历史种子可能 availableAt 已过期但 locked 未计
        if (bucket && bucket.locked > 0 && Number(d.amount) <= Number(bucket.locked)) {
          bucket.locked = Math.max(0, Number(bucket.locked) - Number(d.amount));
        }
        d.availableAt = null;
      }
    });
}

// ---- 接口调用日志（原型演示用：让钱包组看到每一步会调什么） ----
const cryptoCallLog = [];
export function logCryptoCall(method, payload, note) {
  cryptoCallLog.unshift({ at: formatNow().slice(11), method, payload, note });
  if (cryptoCallLog.length > 20) cryptoCallLog.pop();
}
export function getCryptoCalls() { return cryptoCallLog.slice(); }

/**
 * 持久化状态快照（不含 Set，因为 Set 不可 JSON 序列化）
 * registeredEventIds 用 Array 代替 Set
 */
const PERSIST_KEYS = ['wallet', 'subscriptions', 'holdings', 'transactions', 'notifications', 'registeredEventIds_arr'];

export const Storage = {
  save() {
    try {
      const snapshot = {
        version: STATE_VERSION,
        savedAt: Date.now(),
        wallet: wallet,
        assetHistory: assetHistory,
        subscriptions: subscriptions,
        // 基金一期（2026-10-28）：追加型实体，旧快照缺 key 时保持默认空数组，
        // 因此不需要升 STATE_VERSION（升版会把 KYC/PI/协议/审计整包重置）
        fundOrders: fundOrders,
        fundHoldings: fundHoldings,
        fundStatements: fundStatements,
        // 结单接收邮箱 + 导出记录（2026-11-12）：旧快照无这两个 key 时保留代码默认（空邮箱 + 种子记录）
        statementMailbox: statementMailbox,
        statementExports: statementExports,
        // 委托账户（2026-11-13 批 1a）：全部追加型，旧快照缺 key 时保留代码种子。
        // cashLedger 是账户余额的唯一事实源，必须持久化；账户上不存余额。
        mandateConfig: mandateConfig,
        mandateAgreements: mandateAgreements,
        mandateAccounts: mandateAccounts,
        cashLedger: cashLedger,
        // 委托账户批 1b（2026-11-13）：交易 / 估值标记 / 费用 / 常设授权 / 日结单。
        // 持仓仍是派生视图，不持久化；日结单是唯一允许持久化的快照。
        mandateTrades: mandateTrades,
        mandatePriceMarks: mandatePriceMarks,
        mandateFees: mandateFees,
        mandateStandingAuth: mandateStandingAuth,
        // 委托提取（2026-11-16）：追加型，旧快照缺 key 时保留代码种子，不升 STATE_VERSION
        mandateWithdrawals: mandateWithdrawals,
        // 日结单不再入快照（2026-11-25）：它是回算视图，存下来只会与流水脱节
        // 委托月报出具记录（2026-11-20）：追加型，旧快照缺 key 时保留默认空表
        mandateReports: mandateReports,
        // 月结单出具记录（2026-11-25）：追加型
        monthlyStatements: monthlyStatements,
        // 外部申购（2026-11-25）：追加型
        mandateSubscriptions: mandateSubscriptions,
        specialSubscriptionApprovals: specialSubscriptionApprovals,
        // 基金产品（2026-10-28）：后台「基金产品管理」改了条款/文件/净值必须刷新保留。
        // 只存产品本体，不存由它派生的展示文案（那边已经改成按数字生成）。
        funds: funds,
        // 删过的产品 id（2026-10-29）：删除必须让「下次 load 不再复活」，
        // 又不能为了删除把合并规则改成「集合以快照为准」（那会抹掉代码新增的条目）
        deletedFundIds_arr: Array.from(deletedFundIds),
        holdings: holdings,
        // 投后分红记录 / 风险测评（2026-12-03）：追加型；旧快照缺 key 时保留种子，不升 STATE_VERSION
        dividendRecords: dividendRecords,
        riskAssessments: riskAssessments,
        transactions: transactions,
        notifications: notifications,
        registeredEventIds_arr: Array.from(registeredEventIds),
        eventRegistrationsList: eventRegistrationsList,
        leadFollowups: leadFollowups,   // 客户跟进日志（CRM 留痕持久化，2026-08-12）
        depositRequests: depositRequests,
        withdrawRequests: withdrawRequests,
        // 数字资产（2026-11-04）：追加型实体，旧快照缺 key 时保留代码种子，无需升 STATE_VERSION
        cryptoBalances: cryptoBalances,
        inboundAddresses: inboundAddresses,
        cryptoAddresses: cryptoAddresses,
        cryptoDeposits: cryptoDeposits,
        cryptoWithdrawals: cryptoWithdrawals,
        conversionOrders: conversionOrders,
        conversionConfig: conversionConfig,
        // CIES 证明文件（2026-12-15）：只留申请单；配置只存运营可改的数字，
        // docTypes / recipients / languages 是代码契约，不进快照（旧快照的旧标签会盖掉新标签）。
        ciesConfig: {
          netAssetMin: ciesConfig.netAssetMin,
          investmentRequired: ciesConfig.investmentRequired,
          hkicAmount: ciesConfig.hkicAmount,
          residentialEligibleFrom: ciesConfig.residentialEligibleFrom,
          processingDays: ciesConfig.processingDays,
          caps: { ...ciesConfig.caps },
        },
        ciesDocRequests: ciesDocRequests,
        // 受控文件（2026-12-15）：后台补录/编辑的项目材料与基金文件；旧快照缺 key 保留种子并按 id 合并。
        documentAssets: documentAssets,
        // 多主体与税务（2026-12-15）：后台维护；旧快照缺 key 保留种子。
        entityAccounts: entityAccounts,
        taxProfiles: taxProfiles,
        // 研究报告交付（2026-12-14）：只持久化投递记录与后台上传的 PDF 映射。
        // 配置（附件上限 / 发件人）是代码契约，不随用户快照走——旧快照里的 8MB 上限
        // 会在加载后覆盖新值，导致 12.8MB 的研报发不出去。
        researchDeliveries: researchDeliveries,
        researchFiles: researchFiles,
        exchangeRequests: exchangeRequests,       // 换汇申请（2026-08-19 人工换汇）
        withdrawalFeeConfig: withdrawalFeeConfig, // 出金费率配置（2026-11-04：后台可配，刷新保留）
        fundFeeConfig: fundFeeConfig,             // 基金申赎费率配置（2026-11-20：后台可配，刷新保留；与 FUND_FEE_RATE 同对象，序列化只落此键）
        verifyCodeConfig: verifyCodeConfig,       // 验证码发送开关（2026-11-30 配置位，刷新保留）
        bankCards: bankCards,                    // 银行户口持久化（2026-11-02 修复：此前缺键，加卡/移除刷新即回滚；
                                                 // 旧快照缺此键时恢复守卫跳过、保留代码默认值，故无需升快照版本）
        exitEvents: exitEvents,                   // 持仓退出·事件驱动分配（2026-08-21 重构，替代 exitRequests）
        dividendRequests: dividendRequests,   // 投后分红（2026-08-14）
        agreementRecords: agreementRecords,   // 协议签署留痕（2026-09-15 · 注册/KYC/PI/银行户口/条款重同意）
        // 闲置资金自动申购（2026-12-06）：开关与保留金额刷新保留；签署证据在 agreementRecords
        mmfSweep: mmfSweep,
        // 充币自动兑换（2026-12-15 · VATP）：开关刷新保留；签署证据在 agreementRecords
        vatpAutoConvert: vatpAutoConvert,
        agreements: agreements,               // 协议文案（2026-11-03 · 后台法务维护协议内容，保存刷新保留）
        termsState: termsState,               // 条款版本与用户已同意版本（2026-09-15 · 条款更新重新同意）
        broadcastLogs: broadcastLogs,         // 广播台账（2026-08-14 通知触达广播台账化）
        supportTickets: supportTickets,       // 在线客服会话（2026-08-24 双端闭环）
        kycSubmissions: kycSubmissions,
        piSubmissions: piSubmissions,         // PI 认证审核队列（2026-08-14 独立审核流）
        projects: projects,   // 后台 CRUD 内容持久化（2026-08-12）
        events: events,       // 后台 CRUD 内容持久化（2026-08-12）
        seedAnchor: seedAnchor,   // 种子日期锚点日（2026-11-23 相对化；跨天 load 时重锚）
        // 系统配置持久化（2026-08-12 规范审查 P1-④：配置中心"已保存"需刷新保留）
        exchangeRates: exchangeRates,
        businessContact: businessContact,
        amountPresets: amountPresets,       // 问卷金额档位可配置化（2026-08-14）
        platformAccounts: platformAccounts, // 平台资金账户（2026-08-14）
        platformBrand: platformBrand,       // 平台品牌信息（2026-08-14 配置页清单化）
        // 用户管理 + 审计日志持久化（2026-08-13 P0）
        auditLogs: auditLogs,
        disabledUserIds_arr: Array.from(disabledUserIds),
        userAccountManagers: userAccountManagers,
        // 合规数据持久化（2026-08-26 新增）
        enhancedDueDiligence: enhancedDueDiligence,
        strReports: strReports,
        anomalyDetectionLogs: anomalyDetectionLogs,
        largeTransactionReviews: largeTransactionReviews,
        pepRecords: pepRecords,
        nomineeRisks: nomineeRisks,
        crossBorderTransactions: crossBorderTransactions,
        // 2FA 用户安全档案（2026-09-22 · GA/Passkey/冻结/历史/紧急登录中间态）
        userSecurityStore: userSecurityStore,
        // 内容发布审批域（2026-11-27 本地闭环）：发布档案 + 审批单 + 预览 token。档案/审批单按 id 合并恢复
        //（快照有 → 快照版；快照缺的 id（代码新种子）→ 追加），旧 BPM 结构快照在 load 侧检测丢弃，不升 STATE_VERSION
        // 关注（2026-12-02）：追加型，旧快照缺 key 时保持种子，不升 STATE_VERSION
        projectFavorites: projectFavorites,
        // 详情页动作（2026-12-02）：同一策略——追加型，缺 key 保留空种子
        compareList: compareList,
        // 浏览记录（2026-12-02）：同策略——追加型，缺 key 保留空种子
        projectViews: projectViews,
        materialRequests: materialRequests,
        projectQuestions: projectQuestions,
        // 项目线上认购（2026-12-05）：配置表按 projectId 合并、订单按 id 合并，
        // 旧快照缺 key 时保留代码种子，故不需要升 STATE_VERSION。
        projectOfferings: projectOfferings,
        projectOrders: projectOrders,
        suitabilityReviews: suitabilityReviews,
        externalAssets: externalAssets,
        pledgeDraws: pledgeDraws,
        entityAccounts: entityAccounts,
        taxProfiles: taxProfiles,
        // 立即咨询留资（2026-12-02）：同一追加型策略
        consultLeads: consultLeads,
        featureOverrides: featureOverrides,
        featureStoreConfig: featureStoreConfig,
        publishRecords: publishRecords,
        publishApprovals: publishApprovals,
        publishPreviewTokens_arr: Object.entries(previewTokens),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (e) {
      // localStorage 不可用（隐私模式/满/SSR）时静默忽略；序列化/配额异常必须暴露——
      // 静默吞掉会让「页面显示成功、刷新即回滚」（2026-11-27 发布审批联调实测踩坑后加）
      console.error('[storage] 快照保存失败', e && e.message, e);
    }
  },

  load(resetTarget) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      let data = JSON.parse(raw);
      if (!data || typeof data.version !== 'number') return false;
      // 逐级迁移：有迁移函数的版本平滑升级，缺一环就整体丢弃（与旧行为一致）
      let v = data.version;
      let guard = 0;
      while (v < STATE_VERSION && SNAPSHOT_MIGRATIONS[v] && guard < 20) {
        data = SNAPSHOT_MIGRATIONS[v](data) || data;
        v += 1;
        guard += 1;
      }
      if (v !== STATE_VERSION) return false;

      // 功能开关覆盖层（2026-12-10）：旧快照没有该 key → 保留默认值
      if (data.featureOverrides && typeof data.featureOverrides === 'object') {
        Object.assign(featureOverrides, data.featureOverrides);
      }
      // 上架兜底（2026-12-16）：旧快照缺键 → 保持 false（不上兜底）
      if (data.featureStoreConfig && typeof data.featureStoreConfig === 'object') {
        featureStoreConfig.storeSafeAllHidden = data.featureStoreConfig.storeSafeAllHidden === true;
      } else {
        featureStoreConfig.storeSafeAllHidden = false;
      }

      // wallet：只恢复余额；冻结全部由订单/申请派生，不再读旧快照的 wallet.frozen。
      if (data.wallet) {
        wallet.hkd.balance = data.wallet.hkd?.balance ?? wallet.hkd.balance;
        wallet.usd.balance = data.wallet.usd?.balance ?? wallet.usd.balance;
        wallet.cny.balance = data.wallet.cny?.balance ?? wallet.cny.balance;
      }
      // 数字资产（2026-11-04）：追加型实体，旧快照缺 key 时保留种子（无需升版本）
      if (data.cryptoBalances && typeof data.cryptoBalances === 'object') {
        Object.keys(cryptoBalances).forEach(k => delete cryptoBalances[k]);
        Object.entries(data.cryptoBalances).forEach(([uid, v]) => { cryptoBalances[uid] = v; });
      }
      const restoreCryptoArray = (target, source) => {
        if (!Array.isArray(source)) return;
        target.length = 0;
        source.forEach(item => target.push(item));
      };
      restoreCryptoArray(inboundAddresses, data.inboundAddresses);
      restoreCryptoArray(cryptoAddresses, data.cryptoAddresses);
      restoreCryptoArray(cryptoDeposits, data.cryptoDeposits);
      restoreCryptoArray(cryptoWithdrawals, data.cryptoWithdrawals);
      if (Array.isArray(data.conversionOrders)) {
        conversionOrders.length = 0;
        data.conversionOrders.forEach((r) => { if (r && r.id) conversionOrders.push(r); });
      }
      if (data.conversionConfig && typeof data.conversionConfig === 'object') {
        Object.assign(conversionConfig, data.conversionConfig);
      }
      // CIES 证明文件（2026-12-15）：只回填申请单与运营可改的数字；
      // docTypes / recipients / languages 来自代码，旧快照里的旧标签不会覆盖它们。
      if (Array.isArray(data.ciesDocRequests)) {
        ciesDocRequests.length = 0;
        data.ciesDocRequests.forEach((r) => { if (r && r.id) ciesDocRequests.push(r); });
      }
      if (data.ciesConfig && typeof data.ciesConfig === 'object') {
        ['netAssetMin', 'investmentRequired', 'hkicAmount', 'residentialEligibleFrom', 'processingDays'].forEach((k) => {
          if (data.ciesConfig[k] !== undefined) ciesConfig[k] = data.ciesConfig[k];
        });
        if (data.ciesConfig.caps && typeof data.ciesConfig.caps === 'object') {
          ciesConfig.caps = { ...ciesConfig.caps, ...data.ciesConfig.caps };
        }
      }
      // 受控文件 / 多主体 / 税务（2026-12-15）：旧快照缺 key 保留种子；同 id 字段级覆盖，
      // 快照里的新增条目追加（无删除入口），避免整表替换把代码新增的种子抹掉。
      if (Array.isArray(data.documentAssets)) {
        data.documentAssets.forEach((row) => {
          if (!row || !row.id) return;
          const idx = documentAssets.findIndex((a) => a.id === row.id);
          if (idx >= 0) documentAssets[idx] = { ...documentAssets[idx], ...row };
          else documentAssets.push(row);
        });
      }
      if (Array.isArray(data.entityAccounts)) {
        data.entityAccounts.forEach((row) => {
          if (!row || !row.id) return;
          const idx = entityAccounts.findIndex((e) => e.id === row.id);
          if (idx >= 0) entityAccounts[idx] = { ...entityAccounts[idx], ...row };
          else entityAccounts.push(row);
        });
      }
      if (Array.isArray(data.taxProfiles)) {
        data.taxProfiles.forEach((row) => {
          if (!row || !row.userId) return;
          const idx = taxProfiles.findIndex((t) => t.userId === row.userId);
          if (idx >= 0) taxProfiles[idx] = { ...taxProfiles[idx], ...row, w8: { ...(taxProfiles[idx].w8 || {}), ...(row.w8 || {}) }, crs: { ...(taxProfiles[idx].crs || {}), ...(row.crs || {}) } };
          else taxProfiles.push(row);
        });
      }
      // 研究报告交付（2026-12-10）：投递记录按 id 合并；2026-12-14 起不再从快照恢复
      // researchDeliveryConfig（代码契约），避免旧快照的 8MB 上限覆盖新值。
      if (Array.isArray(data.researchDeliveries)) {
        researchDeliveries.length = 0;
        data.researchDeliveries.forEach((r) => { if (r && r.id) researchDeliveries.push(r); });
      }
      // 研报 PDF 映射（2026-12-14）：按报告 id 覆盖；快照缺的 key 保留代码种子
      if (data.researchFiles && typeof data.researchFiles === 'object') {
        Object.assign(researchFiles, data.researchFiles);
      }
      // assetHistory：restore 最新 total（每月一条记录，mock 数据共 12 条）
      if (Array.isArray(data.assetHistory) && data.assetHistory.length > 0) {
        assetHistory.length = 0;
        data.assetHistory.forEach(m => assetHistory.push(m));
      }
      // 关注（2026-12-02）：追加型，旧快照无此 key → 保留种子
      if (Array.isArray(data.projectFavorites)) {
        projectFavorites.length = 0;
        data.projectFavorites.forEach((f) => projectFavorites.push(f));
      }
      // 详情页动作（2026-12-02）：同上，缺 key 时留空（不是错误态，是「还没做过」）
      for (const [arr, key] of [
        [compareList, 'compareList'],
        [projectViews, 'projectViews'],
      ]) {
        if (!Array.isArray(data[key])) continue;
        arr.length = 0;
        data[key].forEach((r) => arr.push(r));
      }
      // 投资台账三表（2026-12-03）：按复合键「叠加」而不是清空重建。
      // 旧快照里这三个 key 都是空数组，整体替换会把新加的种子整片抹掉——只在无痕窗口看得见。
      // 同键用快照版（用户改过的档位/时间），快照缺的追加种子；这三表没有删除入口，不会复活已删数据。
      const mergeActionArray = (arr, key, keyOf) => {
        if (!Array.isArray(data[key])) return;
        const at = new Map(arr.map((r, i) => [keyOf(r), i]));
        data[key].forEach((r) => {
          const k = keyOf(r);
          if (at.has(k)) arr[at.get(k)] = r;
          else { at.set(k, arr.length); arr.push(r); }
        });
      };
      mergeActionArray(materialRequests, 'materialRequests', (r) => `${r.userId}|${r.projectId}|${r.type}`);
      mergeActionArray(projectQuestions, 'projectQuestions', (r) => r.id);
      // 咨询线索（2026-12-06）：后台工作台上线后改为按 id 叠加——旧快照里是空数组，
      // 整体替换会把新种子整片抹掉，演示时线索队列永远为空。
      mergeActionArray(consultLeads, 'consultLeads', (r) => r.id);
      // 项目线上认购（2026-12-05）：配置按 projectId、订单按 id。
      // 订单没有删除入口，复活已删数据不成问题；同 id 用快照版（用户确权/撤销后的状态）。
      // 2026-12-10 修正：offering 改为「种子打底 + 快照覆盖」的字段级合并——
      // 旧快照里的 offering 是 targetAmount 引入前保存的，整体替换会把该字段抹成 undefined，
      // 进度环在用户自己的浏览器里会整片消失（本地实测「没看到进度环」即此因）。
      if (Array.isArray(data.projectOfferings)) {
        const at = new Map(projectOfferings.map((o, i) => [o.projectId, i]));
        data.projectOfferings.forEach((r) => {
          if (!r || !r.projectId) return;
          if (at.has(r.projectId)) Object.assign(projectOfferings[at.get(r.projectId)], r);
          else { at.set(r.projectId, projectOfferings.length); projectOfferings.push(r); }
        });
      }
      mergeActionArray(projectOrders, 'projectOrders', (r) => r.id);
      mergeActionArray(suitabilityReviews, 'suitabilityReviews', (r) => r.id);
      mergeActionArray(externalAssets, 'externalAssets', (r) => r.id);
      mergeActionArray(pledgeDraws, 'pledgeDraws', (r) => r.id);
      mergeActionArray(entityAccounts, 'entityAccounts', (r) => r.id);
      mergeActionArray(taxProfiles, 'taxProfiles', (r) => r.userId);
      // subscriptions：替换引用（保留 mock 默认值作为 fallback）
      // resetTarget 时跳过该 subscription，恢复时它留在 mock 初始状态（allocated）
      if (Array.isArray(data.subscriptions)) {
        subscriptions.length = 0;
        data.subscriptions.forEach(s => {
          if (s.id !== resetTarget) subscriptions.push(s);
        });
      }
      // holdings（2026-12-03：加 userId 归属；旧快照没有该字段，补成 u1——那批演示持仓本来
      // 就属于 u1，且此刻 currentUser 尚未切换，写常量比写 currentUser.id 更能表达这个口径）
      if (Array.isArray(data.holdings)) {
        // 字段级合并（2026-12-14）：holdings 是固定 id 的种子实体，整条替换会让
        // 老快照丢失后加的 valuationSource，摘要行与详情页显示 undefined。
        const seedById = new Map(holdings.map((h) => [h.id, h]));
        const next = data.holdings.map((h) => ({ ...(seedById.get(h.id) || {}), ...h }));
        holdings.length = 0;
        next.forEach(h => holdings.push(h.userId ? h : { ...h, userId: 'u1' }));
      }
      // 投后分红记录 / 风险测评（2026-12-03）：旧快照缺 key → 保留代码种子
      if (Array.isArray(data.dividendRecords)) {
        dividendRecords.length = 0;
        data.dividendRecords.forEach(r => dividendRecords.push(r));
      }
      if (Array.isArray(data.riskAssessments)) {
        riskAssessments.length = 0;
        data.riskAssessments.forEach(r => riskAssessments.push(r));
      }
      // 基金实体（2026-10-28 一期 + P2）：旧快照无这些 key → 保持 mock 种子值。
      // P2 的迁移判据是 holding.redeemedShares 缺失：那时持仓是「26 周前确认」的口径，
      // 而赎回要求锁定期（24 个月）已过，旧种子会永远显示「锁定期至 2028-04」——
      // 直接跳过旧快照、回到模块种子（26 个月前），演示才走得通。
      const legacyFundSnapshot = Array.isArray(data.fundHoldings)
        && data.fundHoldings.some(h => h.redeemedShares === undefined);
      if (Array.isArray(data.fundOrders) && !legacyFundSnapshot) {
        fundOrders.length = 0;
        data.fundOrders.forEach(o => fundOrders.push(o));
      }
      if (Array.isArray(data.fundHoldings) && !legacyFundSnapshot) {
        fundHoldings.length = 0;
        data.fundHoldings.forEach(h => fundHoldings.push(h));
      }
      if (Array.isArray(data.fundStatements) && !legacyFundSnapshot) {
        fundStatements.length = 0;
        data.fundStatements.forEach(s => fundStatements.push(s));
      }
      // 结单邮箱 + 导出记录（2026-11-12）：旧快照缺 key → 保留代码默认；有则整表恢复
      if (data.statementMailbox && typeof data.statementMailbox === 'object') {
        statementMailbox.email = String(data.statementMailbox.email || '');
        statementMailbox.updatedAt = data.statementMailbox.updatedAt || null;
      }
      // 内容发布审批域（2026-11-27 本地闭环改版）：
      // ① 旧结构检测：BPM 时代的档案带 rec.current（bpm/instanceState/tasks/trail 内嵌），
      //   无法可逆迁移（current 里的审批轨迹没有独立单号/账号模型）→ 整体丢弃回种子（D3 拍板，不升 STATE_VERSION）
      // ② 新结构：发布档案按 id 合并——快照有 → 快照版；快照缺的 id（代码新增种子内容）→ 保留种子追加
      const isLegacyPublishRec = (rec) => !!rec && !!(rec.current?.bpm || rec.current?.instanceState || rec.bizState);
      if (Array.isArray(data.publishRecords)) {
        if (data.publishRecords.some(isLegacyPublishRec)) {
          console.error('[publish] 检测到 BPM 时代旧结构发布域快照，整体丢弃回种子重建');
          publishRecords.length = 0;
          publishApprovals.length = 0;
          delete memoryStore[APPROVAL_NO_KEY];
          if (localStorageWorks) { try { localStorage.removeItem(APPROVAL_NO_KEY); } catch (e) { /* 忽略 */ } }
          ensurePublishSeed();
        } else {
          data.publishRecords.forEach(rec => {
            if (!rec || !rec.id) return;
            const idx = publishRecords.findIndex(r => r.id === rec.id);
            if (idx > -1) publishRecords[idx] = rec;
            else publishRecords.push(rec);
          });
        }
      }
      // 审批单恢复（新结构；旧快照无此键 → 保留种子单）。恢复后校准单号计数器基线，
      // 防止「快照已有 HB-PA-2026-005，计数器却是种子基线 4」导致新单重号
      if (Array.isArray(data.publishApprovals) && data.publishApprovals.length) {
        data.publishApprovals.forEach(a => {
          if (!a || !a.no) return;
          const idx = publishApprovals.findIndex(x => x.no === a.no);
          if (idx > -1) publishApprovals[idx] = a;
          else publishApprovals.push(a);
        });
        const m = /^(HB-PA-(\d{4}))-(\d+)$/.exec(publishApprovals.reduce((best, a) => {
          if (!best) return a.no;
          return a.no > best ? a.no : best; // 同前缀下字符串序 = 序号序（定宽 3 位；历史手改超长号也单调）
        }, null) || '');
        if (m) writeJson(APPROVAL_NO_KEY, { year: Number(m[2]), seq: Math.max(Number(m[3]), readJson(APPROVAL_NO_KEY, { seq: 0 }).seq || 0) });
      }
      // 预览 token（短 TTL）：有则恢复，resolvePublishPreviewToken 会惰性清过期
      if (Array.isArray(data.publishPreviewTokens_arr)) {
        previewTokens = Object.fromEntries(data.publishPreviewTokens_arr.filter(([k]) => k));
      }
      // 委托账户（2026-11-13 批 1a）：追加型实体，旧快照缺 key → 保留代码种子。
      // 逐字段恢复配置（对象整体替换会让以后新增的配置项在旧快照里消失），数组整表替换。
      if (data.mandateConfig && typeof data.mandateConfig === 'object') {
        const cfg = data.mandateConfig;
        if (cfg.entryCard && typeof cfg.entryCard === 'object') Object.assign(mandateConfig.entryCard, cfg.entryCard);
        if (cfg.fees && typeof cfg.fees === 'object') Object.assign(mandateConfig.fees, cfg.fees);
        if (cfg.limits && typeof cfg.limits === 'object') Object.assign(mandateConfig.limits, cfg.limits);
        if (Number.isFinite(Number(cfg.minInvestment))) mandateConfig.minInvestment = Number(cfg.minInvestment);
        if (typeof cfg.adviceEmail === 'boolean') mandateConfig.adviceEmail = cfg.adviceEmail;
        if (cfg.applyChannel) mandateConfig.applyChannel = cfg.applyChannel;
        // 提取参数（2026-11-16）：旧快照缺 key → 保留代码默认（10 营业日 / 禁售期未启用）
        if (Number.isFinite(Number(cfg.withdrawalNoticeDays))) mandateConfig.withdrawalNoticeDays = Number(cfg.withdrawalNoticeDays);
        if (typeof cfg.lockUpEnabled === 'boolean') mandateConfig.lockUpEnabled = cfg.lockUpEnabled;
      }
      // 按 id 覆盖，**不整表重建**（2026-11-17）：先清空再按快照回填，会把代码后来新增的种子条目
      // 从所有「有旧快照」的浏览器里抹掉——协议正文曾因此渲染成空卡（当时只修了 agreements）。
      // 规则见 AGENTS.md「持久化快照只叠加不重建」。委托域这些表没有删除入口，复活旧行不成问题。
      const restoreMandateArray = (target, source) => {
        if (!Array.isArray(source)) return;
        const byId = new Map(source.filter(i => i && i.id).map(i => [i.id, i]));
        target.forEach((item, i) => { if (byId.has(item.id)) target[i] = byId.get(item.id); });
        const known = new Set(target.map(i => i.id));
        byId.forEach(item => { if (!known.has(item.id)) target.push(item); });
      };
      restoreMandateArray(mandateAgreements, data.mandateAgreements);
      restoreMandateArray(mandateAccounts, data.mandateAccounts);
      restoreMandateArray(cashLedger, data.cashLedger);
      restoreMandateArray(mandateTrades, data.mandateTrades);
      restoreMandateArray(mandatePriceMarks, data.mandatePriceMarks);
      restoreMandateArray(mandateFees, data.mandateFees);
      restoreMandateArray(mandateStandingAuth, data.mandateStandingAuth);
      restoreMandateArray(mandateWithdrawals, data.mandateWithdrawals);
      restoreMandateArray(mandateReports, data.mandateReports);
      restoreMandateArray(monthlyStatements, data.monthlyStatements);
      restoreMandateArray(mandateSubscriptions, data.mandateSubscriptions);
      restoreMandateArray(specialSubscriptionApprovals, data.specialSubscriptionApprovals);
      if (Array.isArray(data.statementExports)) {
        statementExports.length = 0;
        data.statementExports.forEach(r => {
          if (r && r.id) statementExports.push(r);
        });
      }
      // 基金产品（2026-10-28 / 10-29）：**按 id 叠加**，不做整表替换。
      // 理由（项目规则「持久化快照只叠加不重建」）：代码以后给产品新增字段时，
      // 整表替换会让老快照把它抹掉，且只在「有旧快照」的浏览器里复现。
      //
      // 新增/删除落地后，「快照里没有」有两种含义，必须分开处理：
      //   ①代码里也没有 → 后台新建的产品，补进来（以 FUND_DEFAULTS 打底，防旧版本快照缺字段）
      //   ②代码里有、墓碑里也有 → 被删除的产品，合并后滤掉
      // 只按「保持代码默认」处理的话，删掉的种子产品每次刷新都会复活。
      if (Array.isArray(data.deletedFundIds_arr)) {
        deletedFundIds.clear();
        data.deletedFundIds_arr.forEach(id => { if (id) deletedFundIds.add(id); });
      }
      if (Array.isArray(data.funds)) {
        data.funds.forEach(sf => {
          if (!sf || !sf.id) return;
          const target = funds.find(f => f.id === sf.id);
          if (!target) {
            funds.push({
              ...FUND_DEFAULTS,
              ...sf,
              navSeries: Array.isArray(sf.navSeries) ? sf.navSeries : [],
              navMeta: { ...FUND_DEFAULTS.navMeta, ...(sf.navMeta || {}) },
            });
            return;
          }
          // 嵌套对象字段级合并（2026-12-14 · 教训十六）：economics / dealing / navMeta
          // 是种子实体上的固定结构，后续新增的子字段（如 redeemFeePct、instantRedeem）不能被
          // 旧快照的整对象覆盖抹掉；同名字段仍以快照为准。
          const NESTED_MERGE_KEYS = ['economics', 'dealing', 'navMeta'];
          Object.keys(sf).forEach(k => {
            if (k === 'id') return;
            // 默认值是数组、快照却不是数组 → 跳过。这条兜底专治「数组被对象展开后存进快照」
            // 这类已写坏的数据：不清库也能自愈，否则该产品页一开就抛 TypeError。
            if (Array.isArray(target[k]) && !Array.isArray(sf[k])) return;
            if (NESTED_MERGE_KEYS.includes(k) && sf[k] && typeof sf[k] === 'object' && !Array.isArray(sf[k])) {
              target[k] = { ...(target[k] || {}), ...sf[k] };
              return;
            }
            target[k] = sf[k];
          });
        });
      }
      // 墓碑最后生效（原地删除，各页面 import 的是同一个数组引用）
      for (let i = funds.length - 1; i >= 0; i -= 1) {
        if (deletedFundIds.has(funds[i].id)) funds.splice(i, 1);
      }
      // transactions（2026-12-08）：改为按 id 合并——旧快照里没有换汇样例流水 t24，
      // 整体替换会让「换汇 → 记录」的已完成分支在已有快照的浏览器里永远为空。
      // 流水没有删除入口；同 id 用快照版，快照缺的 id 追加种子。
      mergeActionArray(transactions, 'transactions', t => t.id);
      // T1：旧快照可能含字符串/旧字段 amlFlags，恢复后重新归一化（模块级迁移被 load 覆盖的兜底）
      normalizeSubscriptionAmlFlags();
      normalizeTransactionAmlFlags();
      // notifications
      if (Array.isArray(data.notifications)) {
        notifications.length = 0;
        data.notifications.forEach(n => notifications.push(n));
      }
      // registeredEventIds
      if (Array.isArray(data.registeredEventIds_arr)) {
        registeredEventIds_arr.length = 0;
        data.registeredEventIds_arr.forEach(id => {
          registeredEventIds_arr.push(id);
          registeredEventIds.add(id);
        });
      }
      // 报名名单 / 资金申请 / 退出申请 / KYC 审核队列
      if (Array.isArray(data.eventRegistrationsList)) {
        eventRegistrationsList.length = 0;
        data.eventRegistrationsList.forEach(r => eventRegistrationsList.push(r));
        // 旧快照没有 reviewStatus：回填 approved，避免老报名全部变成「待审核」
        eventRegistrationsList.forEach((r) => { if (!r.reviewStatus) r.reviewStatus = 'approved'; });
      }
      syncEventRegistered(); // 名单恢复后重算 event.registered（口径单一真源）
      // 客户跟进日志（缺省 = mock 预置，向后兼容旧快照）
      if (Array.isArray(data.leadFollowups)) {
        leadFollowups.length = 0;
        data.leadFollowups.forEach(f => leadFollowups.push(f));
      }
      if (Array.isArray(data.depositRequests)) {
        depositRequests.length = 0;
        data.depositRequests.forEach(r => depositRequests.push(r));
      }
      if (Array.isArray(data.withdrawRequests)) {
        withdrawRequests.length = 0;
        data.withdrawRequests.forEach(r => withdrawRequests.push(r));
      }
      // 换汇申请（2026-12-08）：与流水同策略按 id 合并——旧快照里 exchangeRequests 是空数组，
      // 整体替换会把新补的演示样例整片抹掉，只剩无痕窗口看得见。
      // 换汇没有删除入口；同 id 用快照版（用户提交 / 后台处理后的状态）。
      mergeActionArray(exchangeRequests, 'exchangeRequests', r => r.id);
      // 出金费率配置（2026-11-04）：只覆盖存在的字段，代码新增的门槛币种不被旧快照抹掉
      if (data.withdrawalFeeConfig) {
        const f = data.withdrawalFeeConfig;
        if (Number.isFinite(Number(f.localRate))) withdrawalFeeConfig.localRate = Number(f.localRate);
        if (Number.isFinite(Number(f.crossRate))) withdrawalFeeConfig.crossRate = Number(f.crossRate);
        if (f.minAmount && typeof f.minAmount === 'object') {
          withdrawalFeeConfig.minAmount = { ...withdrawalFeeConfig.minAmount, ...f.minAmount };
        }
      }
      // 基金申赎费率配置（2026-11-20）：只覆盖存在的字段，缺字段保留代码默认值
      if (data.fundFeeConfig) {
        const f = data.fundFeeConfig;
        if (Number.isFinite(Number(f.subscribe))) fundFeeConfig.subscribe = Number(f.subscribe);
        if (Number.isFinite(Number(f.redeem))) fundFeeConfig.redeem = Number(f.redeem);
      }
      // 验证码发送开关（2026-11-30 配置位）：只覆盖存在的字段，缺字段保留代码默认值
      if (data.verifyCodeConfig && typeof data.verifyCodeConfig.emailEnabled === 'boolean') {
        verifyCodeConfig.emailEnabled = data.verifyCodeConfig.emailEnabled;
      }
      if (Array.isArray(data.bankCards)) {
        bankCards.length = 0;
        // 2026-11-04 字段迁移：旧快照的卡没有四态/地区/审核字段——按「默认值为底」补齐，
        // 否则已白卡会以 undefined 状态出现在列表与审核队列。
        data.bankCards.forEach(c => bankCards.push({
          accountType: 'personal',
          region: 'HK',
          proofImage: 'images/demo-bank-card.jpg',
          reviewStatus: 'approved', // 历史卡：加审核流之前已存在，视为已通过（否则已白卡会落进审核队列）
          ...c,
        }));
      }
      if (Array.isArray(data.exitEvents)) {
        exitEvents.length = 0;
        data.exitEvents.forEach(r => exitEvents.push(r));
      }
      if (Array.isArray(data.dividendRequests)) {
        dividendRequests.length = 0;
        data.dividendRequests.forEach(r => dividendRequests.push(r));
      }
      // 协议签署留痕 + 条款版本（2026-09-15 · 协议签署实践对齐）
      if (Array.isArray(data.agreementRecords)) {
        agreementRecords.length = 0;
        data.agreementRecords.forEach(r => agreementRecords.push(r));
      }
      // 闲置资金授权（2026-12-06）：开关/阈值刷新保留；授权记录不在快照里就视为未授权，
      // 开关必须跟着关掉——否则会出现「开着自动申购，却查不到任何签署」的状态。
      if (data.mmfSweep) {
        if (Number.isFinite(Number(data.mmfSweep.threshold))) {
          mmfSweep.threshold = Math.max(0, Number(data.mmfSweep.threshold));
        }
        mmfSweep.enabledAt = data.mmfSweep.enabledAt || null;
        mmfSweep.enabled = data.mmfSweep.enabled === true && hasAgreedMmfSweep();
      }
      // 充币自动兑换授权（2026-12-15 · VATP）：同 mmfSweep 判据——快照里有开关但没有
      // 有效签署时强制关掉；旧快照缺键时按签署状态回填（迁移已补种子 → 开关可用）。
      if (data.vatpAutoConvert) {
        vatpAutoConvert.enabledAt = data.vatpAutoConvert.enabledAt || null;
        vatpAutoConvert.enabled = data.vatpAutoConvert.enabled === true && hasAgreedVatp();
      } else if (hasAgreedVatp()) {
        vatpAutoConvert.enabledAt = vatpAutoConvert.enabledAt || '2026-12-14 09:30:00';
        vatpAutoConvert.enabled = true;
      }
      // agreements：协议文案恢复（2026-11-03 · 后台法务维护；旧快照缺键 → 保持代码种子值，无需升版）
      // 2026-11-16 修复：按 id 合并，不再整体重建。原先 `length = 0` + 全量 push 会把
      // 「代码新增、快照里没有」的协议整条抹掉——委托协议正文因此在有旧快照的浏览器里渲染成空卡。
      // 规范即「持久化快照只叠加不重建」：旧快照覆盖同名条目，代码新增的条目保留。
      if (Array.isArray(data.agreements)) {
        // 版本感知合并（2026-11-25）：代码种子升版后（隐私政策 v1.2→v1.3），旧快照里的
        // 旧版本文案不得回盖种子——否则有旧快照的浏览器永远看旧文本。快照版本 < 种子版本
        // 时种子胜出；快照版本 ≥ 种子（后台「发布新版」产生的只会更高）→ 快照覆盖，原行为不变。
        const parseV = (s) => Number(String(s || '').replace('v', '')) || 0;
        data.agreements.forEach(saved => {
          if (!saved || !saved.id) return;
          const live = agreements.find(a => a.id === saved.id);
          if (!live) { agreements.push(saved); return; }
          if (saved.version && live.version && parseV(saved.version) < parseV(live.version)) return;
          Object.assign(live, saved);
        });
      }
      if (data.termsState) {
        // 版本感知（2026-11-25）：代码种子升版后，旧快照的旧版本号不得回盖 currentVersion——
        // 否则 agreedVersion 与回盖后的 currentVersion 相等，`!== currentVersion` 永不成立，
        // 重同意闸门在有旧快照的浏览器里永不弹（构建全绿、新会话测不出的盲区）。
        // 快照版本 ≥ 种子版本（含后台「发布新版」）→ 快照胜出，原行为不变。
        const parseV = (s) => Number(String(s || '').replace('v', '')) || 0;
        if (parseV(data.termsState.currentVersion) >= parseV(termsState.currentVersion)) {
          termsState.currentVersion = data.termsState.currentVersion || termsState.currentVersion;
          termsState.agreedVersion = data.termsState.agreedVersion ?? termsState.agreedVersion;
          termsState.updatedAt = data.termsState.updatedAt || termsState.updatedAt;
        } else {
          // 种子胜出（代码升版）：currentVersion/updatedAt 保持种子；agreedVersion 采用快照值——
          // 用户对旧版（如 v1.3）的同意事实保留，旧版 < 种子新版 → !== 成立 → 登录后弹重同意闸门。
          // 快照无此键（从未记录过）→ ?? 保持种子，视为同意种子版，不弹。
          termsState.agreedVersion = data.termsState.agreedVersion ?? termsState.agreedVersion;
        }
      }
      if (Array.isArray(data.broadcastLogs)) {
        broadcastLogs.length = 0;
        data.broadcastLogs.forEach(l => broadcastLogs.push(l));
      }
      if (Array.isArray(data.supportTickets)) {
        supportTickets.length = 0;
        data.supportTickets.forEach(t => supportTickets.push(t));
      }
      if (Array.isArray(data.kycSubmissions)) {
        kycSubmissions.length = 0;
        data.kycSubmissions.forEach(r => kycSubmissions.push(r));
      }
      if (Array.isArray(data.piSubmissions)) {
        piSubmissions.length = 0;
        data.piSubmissions.forEach(r => piSubmissions.push(r));
      }
      // 项目/路演内容（后台 CRUD 持久化，2026-08-12）
      if (Array.isArray(data.projects)) {
        projects.length = 0;
        data.projects.forEach(p => projects.push({
          ...p,
          // 赛道是封闭枚举：旧快照/旧后台留下的未知值归到「其他」，不把自由文本放回筛选与分布。
          sector: SECTOR_NAMES.includes(p.sector) ? p.sector : '其他',
        }));
      }
      if (Array.isArray(data.events)) {
        events.length = 0;
        data.events.forEach(e => events.push(e));
      }
      // 行业分类是代码契约（12 赛道固定表），不再从快照恢复自由文本。
      if (data.exchangeRates) {
        // 2026-10-28 修复：原实现先删光再按快照重建 —— 代码里新增的币种对（如 cnh-hkd）
        // 会被旧快照整体抹掉，换汇页永远少一对。改为「增量合并」：代码默认值保留，快照值覆盖同名。
        Object.keys(data.exchangeRates).forEach(k => {
          exchangeRates[k] = { ...(exchangeRates[k] || {}), ...data.exchangeRates[k] };
        });
      }
      if (data.businessContact) {
        Object.keys(businessContact).forEach(k => delete businessContact[k]);
        Object.keys(data.businessContact).forEach(k => { businessContact[k] = data.businessContact[k]; });
      }
      // 申购金额档位恢复（可配置化，2026-08-14；缺省 = mock 初始）
      if (Array.isArray(data.amountPresets) && data.amountPresets.length > 0) {
        amountPresets.length = 0;
        data.amountPresets.forEach(p => amountPresets.push(p));
      }
      // 平台资金账户恢复（2026-08-14；缺省 = mock 初始）
      if (data.platformAccounts) {
        Object.keys(platformAccounts).forEach(k => delete platformAccounts[k]);
        Object.keys(data.platformAccounts).forEach(k => { platformAccounts[k] = data.platformAccounts[k]; });
      }
      // 平台品牌信息恢复（2026-08-14 配置页清单化；缺省 = mock 初始）
      // 2026-10-19 改 merge：旧快照无新增字段（licenseType 等）时保留 mock 缺省，防「先删后拷」丢字段渲染 undefined
      if (data.platformBrand) {
        Object.keys(data.platformBrand).forEach(k => { platformBrand[k] = data.platformBrand[k]; });
      }
      // 用户管理 + 审计日志恢复（缺省 = mock 预置，向后兼容）
      if (Array.isArray(data.auditLogs)) {
        auditLogs.length = 0;
        data.auditLogs.forEach(l => auditLogs.push(l));
      }
      if (Array.isArray(data.disabledUserIds_arr)) {
        disabledUserIds.clear();
        data.disabledUserIds_arr.forEach(id => disabledUserIds.add(id));
      }
      if (data.userAccountManagers) {
        userAccountManagers = {};
        Object.assign(userAccountManagers, data.userAccountManagers);
      }
      // 2FA 用户安全档案恢复（2026-09-22；缺省 = 演示种子，向后兼容）
      if (data.userSecurityStore) {
        userSecurityStore = data.userSecurityStore;
      }
      // 合规数据恢复（2026-08-26 新增；缺省 = mock 预置，向后兼容）
      if (Array.isArray(data.enhancedDueDiligence)) {
        enhancedDueDiligence.length = 0;
        data.enhancedDueDiligence.forEach(r => enhancedDueDiligence.push(r));
      }
      if (Array.isArray(data.strReports)) {
        strReports.length = 0;
        data.strReports.forEach(r => strReports.push(r));
      }
      if (Array.isArray(data.anomalyDetectionLogs)) {
        anomalyDetectionLogs.length = 0;
        data.anomalyDetectionLogs.forEach(r => anomalyDetectionLogs.push(r));
      }
      if (Array.isArray(data.largeTransactionReviews)) {
        largeTransactionReviews.length = 0;
        data.largeTransactionReviews.forEach(r => largeTransactionReviews.push(r));
      }
      if (Array.isArray(data.pepRecords)) {
        pepRecords.length = 0;
        data.pepRecords.forEach(r => pepRecords.push(r));
      }
      if (Array.isArray(data.nomineeRisks)) {
        nomineeRisks.length = 0;
        data.nomineeRisks.forEach(r => nomineeRisks.push(r));
      }
      if (Array.isArray(data.crossBorderTransactions)) {
        crossBorderTransactions.length = 0;
        data.crossBorderTransactions.forEach(r => crossBorderTransactions.push(r));
      }
      // 种子日期跨天重锚（2026-11-23）：放恢复末尾——events/projects/publishRecords 都已就位。
      // 锚点不同（含旧快照缺 seedAnchor 键）才重锚；同一天内反复 load 幂等跳过，手动改的日期得以保留。
      const today = seedShiftDate(0);
      if (data.seedAnchor !== today) {
        reanchorSeedDates(today);
        seedAnchor = today;
      }
      // 同一天内也要刷「进行中」样例的时间窗（演示要求该状态随时可见）
      refreshLiveDemoEvent();
      return true;
    } catch (e) {
      // 静默吞错会让「数据没恢复」无从定位（本次迁移就踩了 const 重赋值被吞），至少留一条控制台记录
      if (typeof console !== 'undefined') console.error('[storage] 快照恢复失败', e);
      return false;
    }
  },

  clear() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) { /* ignore */ }
  },
};

/**
 * App 渲染前调用一次，从 localStorage 恢复状态
 * resetTarget: 若为 subscription id，则跳过恢复该 subscription（保留 mock 初始状态）
 * 返回是否成功加载了持久化数据
 */
// 演示数据重置（2026-10-28）：清掉所有 zhifu-* 持久化键，回到模块种子状态。
// 保留语言、后台登录态、记住的邮箱——重置的是"业务数据"，不该顺手把语言和登录也清掉。
// 2026-12-02：UI 入口（#demo 演示工具页）已整页删除，唯一调用方是控制台钩子
// `window.__resetDemo()`（App.jsx），给演示/测试用，不占客户界面。
const DEMO_KEEP_KEYS = new Set(['zhifu-lang', 'zhifu-admin-login', 'zhifu-remember-email', 'mock-logged-in', 'zhifu-theme', 'zhifu-last-home']);

export function resetDemoData() {
  try {
    const drop = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith('zhifu-') && !DEMO_KEEP_KEYS.has(k)) drop.push(k);
    }
    drop.forEach(k => localStorage.removeItem(k));
    return { ok: true, cleared: drop.length };
  } catch (e) {
    return { ok: false, cleared: 0 };
  }
}

export function initState(resetTarget) {
  migrateContactKeys(); // 旧手机/短信持久化键清理（一次性）
  loadSecurityStore(); // 2FA 安全档案独立 key，先于快照恢复（2026-09-22）
  return Storage.load(resetTarget);
}

// 一次性迁移：清理短信时代遗留的独立 localStorage 键（快照版本升级不会清它们）
const CONTACT_MIGRATION_KEY = 'zhifu-contact-migration-v37';
function migrateContactKeys() {
  try {
    if (localStorage.getItem(CONTACT_MIGRATION_KEY)) return;
    localStorage.removeItem('zhifu-user-security');
    localStorage.removeItem('zhifu-admin-users');
    const remembered = localStorage.getItem('zhifu-remember-email');
    if (remembered && !remembered.includes('@')) localStorage.removeItem('zhifu-remember-email');
    localStorage.setItem(CONTACT_MIGRATION_KEY, '1');
  } catch (e) { /* 隐私模式静默 */ }
}

// ========== 审计日志（2026-08-13 · 后台 P0：全局统一留痕） ==========
// 老板 2026-08-06 拍板"全流程留痕"——此前留痕散落各模块（申购 history / KYC 审核记录 /
// 客户跟进日志 / 签到留痕），无全局视图。本模块 = 统一审计日志：谁、何时、对什么、做了什么。
// category: 业务域（project/event/registration/lead/kyc/fund/subscription/exit/user/admin/service/config）
// action:   create/update/delete/approve/reject/checkin/allocate/forfeit/promote/sign/assign/disable/enable/submit/register...
export const auditCategoryLabels = {
  project: '项目', event: '路演', registration: '报名', lead: '客户线索', kyc: '认证',
  pi: 'PI 认证', 'pi-view': 'PI 内容访问', fund: '资金', fundProduct: '基金产品', crypto: '数字资产', mandate: '委托账户', subscription: '申购', exit: '退出', user: '用户', admin: '后台账号', service: '客服服务', config: '系统配置',
  document: '受控文件', research: '研报',
  cies: '投资移民', holding: '项目持仓', publish: '发布审批',
  compliance: '合规检查', security: '账户安全', risk: '风险测评',
};

// 预置 mock 日志（覆盖各类型供演示筛选；接后端由真实操作记录替换）
export const auditLogs = [
  { id: 'a1', at: '2026-08-12 09:15:22', operator: '王运营', category: 'kyc', action: 'approve', target: '陈美琪', targetId: 'k1', note: 'KYC 审核通过（专业投资者认证）' },
  { id: 'a2', at: '2026-08-12 10:05:47', operator: '李合规', category: 'fundProduct', action: 'approve', target: '张三', targetId: 'dr1', note: '充值确认到账 HK$ 300万' },
  { id: 'a3', at: '2026-08-12 11:30:00', operator: '系统管理员', category: 'project', action: 'update', target: 'QuantumCore Technologies', targetId: 'p1', note: '编辑项目资料（估值/发展阶段说明）' },
  { id: 'a4', at: '2026-08-12 14:20:15', operator: '王运营', category: 'subscription', action: 'allocate', target: 'SkyNet Robotics', targetId: 's2', note: '转客户经理跟进（线下协调）' },
  { id: 'a5', at: '2026-08-12 16:45:00', operator: '张客服', category: 'lead', action: 'update', target: '吴世昌', targetId: 'u9', note: '客户跟进：新线索 → 已联系' },
  { id: 'a6', at: '2026-08-13 09:10:00', operator: '王运营', category: 'event', action: 'update', target: 'QuantumCore 线上路演', targetId: 'e1', note: '编辑路演资料（议程/看点）' },
  { id: 'a7', at: '2026-08-13 10:00:00', operator: '李合规', category: 'kyc', action: 'reject', target: '林大伟', targetId: 'k2', note: '拒绝原因：证件照片不清晰' },
  { id: 'a8', at: '2026-08-13 11:25:00', operator: '系统管理员', category: 'config', action: 'update', target: '系统配置', targetId: '', note: '签署宽限期 30s → 60s' },
  { id: 'a9', at: '2026-08-13 14:05:00', operator: '王运营', category: 'registration', action: 'checkin', target: '量子计算实验室参观', targetId: 'reg3', note: '现场签到核验（凭证码核验通过）' },
  { id: 'a10', at: '2026-08-13 15:40:00', operator: '张客服', category: 'user', action: 'assign', target: '黄俊杰', targetId: 'u16', note: '专属客户经理：王慧敏 → 陈志豪' },
  { id: 'a11', at: '2026-08-13 16:00:00', operator: '系统管理员', category: 'exit', action: 'approve', target: 'GreenCell Energy', targetId: 'er1', note: '退出审批通过并回款 HK$ 360万' },
];

// 统一留痕入口：所有业务操作（后台审核/协调 + 用户侧关键动作）在数据层落审计日志
export function logAudit({ operator = '系统', category = '', action = '', target = '', targetId = '', note = '' }) {
  auditLogs.push({ id: `a${Date.now()}`, at: formatNow(), operator, category, action, target, targetId, note });
  Storage.save();
}

// PI 内容访问留痕（2026-12-06 RO 口径）：证明「只向已确认 PI 展示了 PI 内容」。
// 复用既有审计日志（AdminAuditLogs 的「PI 内容访问」分类），不新增独立存储。
// 同一会话同一内容只记一次：页面重渲染不该刷出十几条同样的记录。
const piViewDedupe = new Set();
export function logPiContentView({ contentId = '', contentName = '', section = '' } = {}) {
  if (!currentUser?.id || !contentId) return;
  const key = `${currentUser.id}|${contentId}|${section}`;
  if (piViewDedupe.has(key)) return;
  piViewDedupe.add(key);
  const pi = getPiStatusForUser(currentUser.id);
  const expiry = currentUser.pi?.expiresAt || '';
  logAudit({
    operator: currentUser.name || currentUser.id,
    category: 'pi-view',
    action: 'view',
    target: contentName || contentId,
    targetId: `${contentId}${section ? `/${section}` : ''}`,
    note: `PI=${pi}${expiry ? ` · 至 ${expiry}` : ''}${section ? ` · ${section}` : ''}`,
  });
}

// ========== 系统配置（后台系统配置页可改；置于文件末尾确保依赖已初始化） ==========

// （systemConfig 聚合对象已于 2026-10-19 删除：全仓零引用的死代码，各配置真源以独立导出为准）

// ========== 合规数据模型（2026-08-26 · PRD §4.5 合规数据模型） ==========
// 基于PRD 08-数据字典 §4.5 合规数据模型设计，新增7个合规实体
// 监管依据：AMLO (Cap.615) §25A、SFC《打击洗钱及恐怖分子资金筹集指引》

// ========== 合规状态枚举 ==========
export const COMPLIANCE_STATUS = {
  PENDING: 'pending',           // 待处理
  IN_PROGRESS: 'in_progress',   // 处理中
  APPROVED: 'approved',         // 已通过
  REJECTED: 'rejected',         // 已拒绝
  CLOSED: 'closed',             // 已关闭
};

export const STR_ASSESSMENT_STATUS = {
  PENDING: 'pending',           // 待评估
  IN_PROGRESS: 'in_progress',   // 评估中
  SUSPICIOUS: 'suspicious',     // 可疑
  NOT_SUSPICIOUS: 'not_suspicious', // 不可疑
};

export const STR_REPORT_STATUS = {
  DRAFT: 'draft',               // 草稿
  PENDING_APPROVAL: 'pending_approval', // 待审批
  APPROVED: 'approved',         // 已审批
  SUBMITTED: 'submitted',       // 已提交JFIU
};

export const REVIEW_LEVEL = {
  LEVEL_1: 'level_1',           // 一级（300万-500万）
  LEVEL_2: 'level_2',           // 二级（500万-800万）
  LEVEL_3: 'level_3',           // 三级（≥800万）
};

// ========== 1. EDD记录（增强尽调） ==========
export const enhancedDueDiligence = [];

/**
 * 创建EDD记录
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {string} params.triggerType - 触发类型：'pep' | 'sanctions' | 'high_risk' | 'large_transaction'
 * @param {number} params.triggerAmount - 触发金额（可选）
 * @returns {Object} 创建的EDD记录
 */
export function createEnhancedDueDiligence({ userId, triggerType, triggerAmount = 0 }) {
  const record = {
    id: `edd${Date.now()}`,
    userId,
    triggerType,
    triggerAmount,
    proofFiles: [],              // 证明文件列表
    status: COMPLIANCE_STATUS.PENDING,
    reviewNotes: '',             // 审查备注
    reviewerId: null,            // 审查人ID
    reviewTime: null,            // 审查时间
    createdAt: formatNow(),
    updatedAt: formatNow(),
  };
  enhancedDueDiligence.push(record);
  logAudit({ operator: '系统', category: 'compliance', action: 'create', target: 'EDD记录', targetId: record.id, userId, note: `触发类型：${triggerType}` });
  Storage.save();
  return record;
}

/**
 * 更新EDD记录状态
 * @param {string} eddId - EDD记录ID
 * @param {string} status - 新状态
 * @param {string} reviewerId - 审查人ID
 * @param {string} reviewNotes - 审查备注
 * @returns {boolean} 是否成功
 */
export function updateEnhancedDueDiligence(eddId, status, reviewerId, reviewNotes = '') {
  const record = enhancedDueDiligence.find(r => r.id === eddId);
  if (!record) return false;
  
  record.status = status;
  record.reviewerId = reviewerId;
  record.reviewNotes = reviewNotes;
  record.reviewTime = formatNow();
  record.updatedAt = formatNow();
  
  logAudit({ operator: reviewerId, category: 'compliance', action: 'update', target: 'EDD记录', targetId: eddId, note: `状态更新为：${status}` });
  Storage.save();
  return true;
}

// ========== 2. STR报告记录 ==========
export const strReports = [];

/**
 * 创建STR报告
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {string} params.triggerSource - 触发来源：'sanctions' | 'pep' | 'anomaly' | 'manual'
 * @param {string} params.severity - 严重程度：'standard' | 'urgent'（对齐 AdminSTR SEVERITY_META 值域；2026-08-27 修正：原注释 low/medium/high 与实际调用不符）
 * @returns {Object} 创建的STR记录
 */
export function createStrReport({ userId, triggerSource, severity = 'medium' }) {
  const record = {
    id: `str${Date.now()}`,
    userId,
    triggerSource,
    severity,
    assessmentStatus: STR_ASSESSMENT_STATUS.PENDING,
    reportStatus: STR_REPORT_STATUS.DRAFT,
    assessmentNotes: '',         // 评估备注
    reportContent: '',           // 报告内容
    submittedAt: null,           // 提交JFIU时间
    jfiuReference: null,         // JFIU参考号
    createdAt: formatNow(),
    updatedAt: formatNow(),
  };
  strReports.push(record);
  logAudit({ operator: '系统', category: 'compliance', action: 'create', target: 'STR报告', targetId: record.id, userId, note: `触发来源：${triggerSource}，严重程度：${severity}` });
  Storage.save();
  return record;
}

/**
 * 更新STR评估状态
 * @param {string} strId - STR记录ID
 * @param {string} assessmentStatus - 评估状态
 * @param {string} assessmentNotes - 评估备注
 * @returns {boolean} 是否成功
 */
export function updateStrAssessment(strId, assessmentStatus, assessmentNotes = '') {
  const record = strReports.find(r => r.id === strId);
  if (!record) return false;
  
  record.assessmentStatus = assessmentStatus;
  record.assessmentNotes = assessmentNotes;
  record.updatedAt = formatNow();
  
  logAudit({ operator: 'compliance', category: 'compliance', action: 'update', target: 'STR评估', targetId: strId, note: `评估状态更新为：${assessmentStatus}` });
  Storage.save();
  return true;
}

/**
 * 更新STR报告状态
 * @param {string} strId - STR记录ID
 * @param {string} reportStatus - 报告状态
 * @param {string} reportContent - 报告内容
 * @returns {boolean} 是否成功
 */
export function updateStrReport(strId, reportStatus, reportContent = '') {
  const record = strReports.find(r => r.id === strId);
  if (!record) return false;
  
  record.reportStatus = reportStatus;
  record.reportContent = reportContent;
  if (reportStatus === STR_REPORT_STATUS.SUBMITTED) {
    record.submittedAt = formatNow();
    record.jfiuReference = `JFIU${Date.now()}`;
  }
  record.updatedAt = formatNow();
  
  logAudit({ operator: 'MLRO', category: 'compliance', action: 'update', target: 'STR报告', targetId: strId, note: `报告状态更新为：${reportStatus}` });
  Storage.save();
  return true;
}

// ========== 3. 异常检测日志 ==========
export const anomalyDetectionLogs = [];

// 7条核心检测规则定义
export const ANOMALY_RULES = {
  R001: { id: 'R001', name: '单笔大额交易', description: '单笔申购/入金 ≥ 300万港币', riskLevel: RISK_LEVEL.MEDIUM },
  R002: { id: 'R002', name: '大额集中', description: '同一用户90天内累计申购 ≥ 3000万港币', riskLevel: RISK_LEVEL.HIGH },
  R003: { id: 'R003', name: '频繁申购', description: '同一用户30天内申购次数 ≥ 3笔', riskLevel: RISK_LEVEL.MEDIUM },
  R004: { id: 'R004', name: '频繁入金', description: '同一用户7天内入金次数 ≥ 3笔', riskLevel: RISK_LEVEL.MEDIUM },
  R005: { id: 'R005', name: '频繁获配顺延', description: '同一用户30天内 ≥ 2次 allocated → unallocated', riskLevel: RISK_LEVEL.MEDIUM },
  R006: { id: 'R006', name: '入出金倒挂', description: '同一用户90天内出金 > 入金', riskLevel: RISK_LEVEL.HIGH },
  R007: { id: 'R007', name: '关联账户', description: '不同用户使用相同银行户口/IP/地址', riskLevel: RISK_LEVEL.HIGH },
};

/**
 * 创建异常检测日志
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {string} params.ruleId - 规则ID（R001-R007）
 * @returns {Object} 创建的日志记录
 */
export function createAnomalyDetectionLog({ userId, ruleId }) {
  const rule = ANOMALY_RULES[ruleId];
  if (!rule) return null;
  
  const record = {
    id: `anomaly${Date.now()}`,
    userId,
    ruleId,
    ruleName: rule.name,
    riskLevel: rule.riskLevel,
    status: COMPLIANCE_STATUS.PENDING,
    detectionTime: formatNow(),
    resolutionNotes: '',         // 处理备注
    resolvedBy: null,            // 处理人
    resolvedAt: null,            // 处理时间
    createdAt: formatNow(),
  };
  anomalyDetectionLogs.push(record);
  logAudit({ operator: '系统', category: 'compliance', action: 'create', target: '异常检测日志', targetId: record.id, userId, note: `规则：${rule.name}，风险等级：${rule.riskLevel}` });
  Storage.save();
  return record;
}

/**
 * 异常交易检测引擎（T10 · PRD 04 §3.9 异常交易检测制度）
 * 7 条核心规则的事件触发扫描：在申购/入金/出金/获配顺延等业务事件后调用，
 * 命中规则则创建 anomalyDetectionLog（pending 入 compliance 待审队列）。
 * @param {string} userId - 用户ID
 * @param {'subscription'|'deposit'|'withdraw'|'freeze_release'} eventType - 事件类型
 * @param {Object} eventData - 事件数据（{ amount, date }）
 * @returns {Array} 命中的规则日志列表（未命中返回 []）
 */
export function runAnomalyDetection(userId, eventType, eventData = {}) {
  const hits = [];
  const now = formatNow();
  const date = eventData.date || now.slice(0, 10);
  const parse = (s) => { if (!s) return null; const t = new Date(s.replace(' ', 'T')).getTime(); return Number.isNaN(t) ? null : t; };

  // 当前用户最近交易（按时间倒序）
  const userTx = transactions
    .filter(t => t.userId === userId)
    .sort((a, b) => (parse(b.createdAt) || 0) - (parse(a.createdAt) || 0));
  const userSubs = subscriptions.filter(s => s.userId === userId);
  const daysAgo = (d) => {
    const t = parse(d);
    return t ? Math.floor((Date.now() - t) / 86400000) : 9999;
  };

  // 规则命中判定（避免重复记录：同规则同用户存在 pending 时不再重复触发）
  const alreadyPending = (ruleId) => anomalyDetectionLogs.some(l => l.userId === userId && l.ruleId === ruleId && l.status === COMPLIANCE_STATUS.PENDING);
  const fire = (ruleId) => {
    if (alreadyPending(ruleId)) return;
    const log = createAnomalyDetectionLog({ userId, ruleId });
    if (log) hits.push(log);
  };

  // R001 单笔大额交易：单笔申购/入金 ≥ 300万港币
  if ((eventType === 'subscription' || eventType === 'deposit') && (eventData.amount || 0) >= 3000000) {
    fire('R001');
  }

  // R002 大额集中：90 天内累计申购 ≥ 3000万港币
  if (eventType === 'subscription') {
    const sum90 = userSubs
      .filter(s => daysAgo(s.createdAt) <= 90)
      .reduce((acc, s) => acc + (s.amount || 0), 0);
    if (sum90 >= 30000000) fire('R002');
  }

  // R003 频繁申购：30 天内申购次数 ≥ 3 笔
  if (eventType === 'subscription') {
    const count30 = userSubs.filter(s => daysAgo(s.createdAt) <= 30).length;
    if (count30 >= 3) fire('R003');
  }

  // R004 频繁入金：7 天内入金次数 ≥ 3 笔
  if (eventType === 'deposit') {
    const count7 = userTx.filter(t => t.type === 'deposit' && daysAgo(t.createdAt) <= 7).length;
    if (count7 >= 3) fire('R004');
  }

  // R006 入出金倒挂：90 天内出金 > 入金
  if (eventType === 'withdraw') {
    const in90 = userTx.filter(t => t.type === 'deposit' && daysAgo(t.createdAt) <= 90).reduce((a, t) => a + t.amount, 0);
    const out90 = userTx.filter(t => t.type === 'withdraw' && daysAgo(t.createdAt) <= 90).reduce((a, t) => a + t.amount, 0);
    if (out90 > in90) fire('R006');
  }

  // R005 频繁冻结释放（30 天内 ≥ 2 次 allocated → unallocated）：由业务侧在 unallocated 事件点显式触发
  if (eventType === 'freeze_release') {
    const count30 = userSubs.filter(s => s.status === 'unallocated' && daysAgo(s.updatedAt) <= 30).length;
    if (count30 >= 2) fire('R005');
  }

  // R007 关联账户（相同银行户口/IP/地址）：由入金/出金事件在存在关联线索时显式触发
  if (eventType === 'deposit' || eventType === 'withdraw') {
    if (eventData.relatedAccounts) fire('R007');
  }

  return hits;
}

/**
 * PEP 交易监控（T11 · PRD 01 §3.15.4 PEP 交易监控规则）
 * PEP 客户（pepStatus ≠ none）交易时自动标记：
 *  - 单笔交易 ≥ 100万港币 → 自动标记，compliance 审核
 *  - 30 天内累计 ≥ 300万港币 → 自动标记
 *  - 任何跨境交易 → 自动标记
 * 命中后创建 pending 异常日志（pep_monitor 伪规则），进入 compliance 待审队列。
 * @param {string} userId - 用户ID
 * @param {'subscription'|'deposit'|'exchange'} eventType - 事件类型
 * @param {Object} eventData - 事件数据（{ amount, currency, crossBorder }）
 * @returns {Array} 命中的 PEP 监控标记日志
 */
export function runPepMonitoring(userId, eventType, eventData = {}) {
  // 非 PEP 客户不监控（testAccounts 全量账号 + pepRecords 双源判定）
  const userAccount = Object.values(testAccounts).find(a => a && a.id === userId);
  const isPep = userAccount?.pepStatus && userAccount.pepStatus !== PEP_STATUS.NONE;
  const pep = pepRecords.find(r => r.userId === userId);
  if (!isPep && !pep) return [];

  const hits = [];
  const now = formatNow();
  const amount = eventData.amount || 0;
  // 折合港币（mock：USD/CNY 简单汇率近似；HKD 原值）
  const hkdAmount = eventData.currency === 'USD' ? amount * 7.8 : eventData.currency === 'CNY' ? amount * 1.08 : amount;
  const parse = (s) => { if (!s) return null; const t = new Date(s.replace(' ', 'T')).getTime(); return Number.isNaN(t) ? null : t; };

  // 已存在未处理的 PEP 监控标记则跳过（防重复）
  const alreadyPending = anomalyDetectionLogs.some(l => l.userId === userId && l.ruleId === 'PEP01' && l.status === COMPLIANCE_STATUS.PENDING);

  const firePep = () => {
    if (alreadyPending) return;
    const record = {
      id: `anomaly${Date.now()}`,
      userId,
      ruleId: 'PEP01',
      ruleName: 'PEP 交易监控',
      riskLevel: RISK_LEVEL.HIGH,
      status: COMPLIANCE_STATUS.PENDING,
      detectionTime: now,
      resolutionNotes: '',
      resolvedBy: null,
      resolvedAt: null,
      createdAt: now,
    };
    anomalyDetectionLogs.push(record);
    logAudit({ operator: '系统', category: 'compliance', action: 'create', target: 'PEP 交易监控', targetId: record.id, userId, note: 'PEP 客户交易触发自动标记' });
    Storage.save();
    hits.push(record);
  };

  // 单笔 ≥ 100万港币
  if (hkdAmount >= 1000000) firePep();
  // 30 天累计 ≥ 300万港币（PEP 客户申购/入金）
  else if (eventType === 'subscription' || eventType === 'deposit') {
    const sum30 = transactions
      .filter(t => t.userId === userId && parse(t.createdAt) && (Date.now() - parse(t.createdAt)) <= 30 * 86400000)
      .reduce((acc, t) => acc + t.amount, 0) + hkdAmount;
    if (sum30 >= 3000000) firePep();
  }
  // 任何跨境交易
  if (eventData.crossBorder) firePep();

  return hits;
}

/**
 * 更新异常检测日志状态
 * @param {string} logId - 日志ID
 * @param {string} status - 新状态
 * @param {string} resolvedBy - 处理人
 * @param {string} resolutionNotes - 处理备注
 * @param {string} [strReportId] - 上报 STR 后关联的报告ID（可选，闭环溯源用）
 * @returns {boolean} 是否成功
 */
export function updateAnomalyDetectionLog(logId, status, resolvedBy, resolutionNotes = '', strReportId = null) {
  const record = anomalyDetectionLogs.find(r => r.id === logId);
  if (!record) return false;
  
  record.status = status;
  record.resolvedBy = resolvedBy;
  record.resolutionNotes = resolutionNotes;
  record.resolvedAt = formatNow();
  if (strReportId) record.strReportId = strReportId;
  
  logAudit({ operator: resolvedBy, category: 'compliance', action: 'update', target: '异常检测日志', targetId: logId, note: `状态更新为：${status}` });
  Storage.save();
  return true;
}

// ========== 4. 大额交易审查记录 ==========
export const largeTransactionReviews = [];

/**
 * 创建大额交易审查记录
 * @param {Object} params - 参数
 * @param {string} params.subscriptionId - 申购记录ID
 * @param {string} params.userId - 用户ID
 * @param {number} params.amount - 交易金额
 * @returns {Object} 创建的审查记录
 */
export function createLargeTransactionReview({ subscriptionId, userId, amount }) {
  // 根据金额确定审查层级
  let reviewLevel;
  if (amount >= 8000000) {
    reviewLevel = REVIEW_LEVEL.LEVEL_3;
  } else if (amount >= 5000000) {
    reviewLevel = REVIEW_LEVEL.LEVEL_2;
  } else {
    reviewLevel = REVIEW_LEVEL.LEVEL_1;
  }
  
  const record = {
    id: `ltx${Date.now()}`,
    subscriptionId,
    userId,
    amount,
    reviewLevel,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: formatNow(),
    updatedAt: formatNow(),
  };
  largeTransactionReviews.push(record);
  logAudit({ operator: '系统', category: 'compliance', action: 'create', target: '大额交易审查', targetId: record.id, userId, note: `金额：HK$${amount.toLocaleString()}，审查层级：${reviewLevel}` });
  Storage.save();
  return record;
}

/**
 * 更新大额交易审查状态
 * @param {string} reviewId - 审查记录ID
 * @param {string} status - 新状态
 * @param {string} reviewerId - 审查人ID
 * @param {string} reviewNotes - 审查备注
 * @returns {boolean} 是否成功
 */
export function updateLargeTransactionReview(reviewId, status, reviewerId, reviewNotes = '') {
  const record = largeTransactionReviews.find(r => r.id === reviewId);
  if (!record) return false;
  
  record.status = status;
  record.reviewerId = reviewerId;
  record.reviewNotes = reviewNotes;
  record.reviewTime = formatNow();
  record.updatedAt = formatNow();
  
  logAudit({ operator: reviewerId, category: 'compliance', action: 'update', target: '大额交易审查', targetId: reviewId, note: `状态更新为：${status}` });
  Storage.save();
  return true;
}

// ========== 5. PEP记录 ==========
export const pepRecords = [];

/**
 * 创建PEP记录
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {string} params.pepType - PEP类型：'domestic' | 'foreign' | 'international' | 'associate'
 * @param {string} params.pepCategory - PEP类别：'political' | 'government' | 'military' | 'judicial' | 'enterprise'
 * @param {string} params.position - 职务
 * @param {string} params.organization - 组织
 * @param {string} params.country - 国家
 * @returns {Object} 创建的PEP记录
 */
export function createPepRecord({ userId, pepType, pepCategory, position, organization, country }) {
  const record = {
    id: `pep${Date.now()}`,
    userId,
    pepType,
    pepCategory,
    position,
    organization,
    country,
    startDate: null,             // 任职开始日期
    endDate: null,               // 任职结束日期
    isCurrent: true,             // 是否现任
    source: 'self_declaration',  // 来源：'self_declaration' | 'third_party' | 'manual_review'
    confidenceLevel: 'high',     // 置信度：'low' | 'medium' | 'high'
    verifiedBy: null,
    verifiedAt: null,
    notes: '',
    createdAt: formatNow(),
    updatedAt: formatNow(),
  };
  pepRecords.push(record);
  logAudit({ operator: '系统', category: 'compliance', action: 'create', target: 'PEP记录', targetId: record.id, userId, note: `PEP类型：${pepType}，职务：${position}` });
  Storage.save();
  return record;
}

/**
 * 更新PEP记录
 * @param {string} pepId - PEP记录ID
 * @param {Object} updates - 更新字段
 * @returns {boolean} 是否成功
 */
export function updatePepRecord(pepId, updates) {
  const record = pepRecords.find(r => r.id === pepId);
  if (!record) return false;
  
  Object.assign(record, updates, { updatedAt: formatNow() });
  
  logAudit({ operator: 'compliance', category: 'compliance', action: 'update', target: 'PEP记录', targetId: pepId, note: 'PEP记录更新' });
  Storage.save();
  return true;
}

// ========== 6. 代持风险记录 ==========
export const nomineeRisks = [];

/**
 * 创建代持风险记录
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {string} params.projectId - 项目ID
 * @returns {Object} 创建的风险记录
 */
export function createNomineeRisk({ userId, projectId }) {
  const record = {
    id: `nr${Date.now()}`,
    userId,
    projectId,
    riskLevel: RISK_LEVEL.LOW,
    riskFeatures: [],            // 风险特征列表
    detectionTime: formatNow(),
    resolutionNotes: '',
    resolvedBy: null,
    resolvedAt: null,
    createdAt: formatNow(),
    updatedAt: formatNow(),
  };
  nomineeRisks.push(record);
  logAudit({ operator: '系统', category: 'compliance', action: 'create', target: '代持风险记录', targetId: record.id, userId, note: `项目：${projectId}` });
  Storage.save();
  return record;
}

/**
 * 更新代持风险记录
 * @param {string} riskId - 风险记录ID
 * @param {Object} updates - 更新字段
 * @returns {boolean} 是否成功
 */
export function updateNomineeRisk(riskId, updates) {
  const record = nomineeRisks.find(r => r.id === riskId);
  if (!record) return false;
  
  Object.assign(record, updates, { updatedAt: formatNow() });
  
  logAudit({ operator: 'compliance', category: 'compliance', action: 'update', target: '代持风险记录', targetId: riskId, note: '代持风险记录更新' });
  Storage.save();
  return true;
}

// ========== 7. 跨境交易记录 ==========
export const crossBorderTransactions = [];

/**
 * 创建跨境交易记录
 * @param {Object} params - 参数
 * @param {string} params.userId - 用户ID
 * @param {string} params.transactionType - 交易类型：'deposit' | 'withdraw' | 'exchange'
 * @param {string} params.countryFrom - 来源国家
 * @param {string} params.countryTo - 目标国家
 * @param {number} params.amount - 交易金额
 * @returns {Object} 创建的记录
 */
export function createCrossBorderTransaction({ userId, transactionType, countryFrom, countryTo, amount }) {
  // 高风险国家列表（FATF灰名单/黑名单）
  const highRiskCountries = ['AF', 'IR', 'KP', 'MM', 'PK'];
  const riskLevel = highRiskCountries.includes(countryFrom) || highRiskCountries.includes(countryTo) 
    ? RISK_LEVEL.HIGH 
    : RISK_LEVEL.LOW;
  
  const record = {
    id: `cbt${Date.now()}`,
    userId,
    transactionType,
    countryFrom,
    countryTo,
    amount,
    riskLevel,
    detectionTime: formatNow(),
    resolutionNotes: '',
    resolvedBy: null,
    resolvedAt: null,
    createdAt: formatNow(),
  };
  crossBorderTransactions.push(record);
  logAudit({ operator: '系统', category: 'compliance', action: 'create', target: '跨境交易记录', targetId: record.id, userId, note: `交易类型：${transactionType}，${countryFrom}→${countryTo}，金额：HK$${amount.toLocaleString()}` });
  Storage.save();
  return record;
}

/**
 * 更新跨境交易记录
 * @param {string} recordId - 记录ID
 * @param {Object} updates - 更新字段
 * @returns {boolean} 是否成功
 */
export function updateCrossBorderTransaction(recordId, updates) {
  const record = crossBorderTransactions.find(r => r.id === recordId);
  if (!record) return false;
  
  Object.assign(record, updates);
  
  logAudit({ operator: 'compliance', category: 'compliance', action: 'update', target: '跨境交易记录', targetId: recordId, note: '跨境交易记录更新' });
  Storage.save();
  return true;
}

// ========== 预置合规Mock数据 ==========
// 为演示目的预置一些合规数据

// 预置PEP记录（u3用户为PEP）
export const mockPepRecords = [
  {
    id: 'pep1',
    userId: 'u3',
    pepType: PEP_STATUS.FOREIGN,
    pepCategory: 'political',
    position: '前政府部长',
    organization: '某外国政府',
    country: '某国',
    startDate: '2020-01-01',
    endDate: '2024-12-31',
    isCurrent: false,
    source: 'third_party',
    confidenceLevel: 'high',
    verifiedBy: '李合规',
    verifiedAt: '2026-08-20 10:00:00',
    notes: '通过第三方PEP数据库筛查发现',
    createdAt: '2026-08-20 10:00:00',
    updatedAt: '2026-08-20 10:00:00',
  },
];

// 预置异常检测日志
export const mockAnomalyLogs = [
  {
    id: 'anomaly1',
    userId: 'u1',
    ruleId: 'R001',
    ruleName: '单笔大额交易',
    riskLevel: RISK_LEVEL.MEDIUM,
    status: COMPLIANCE_STATUS.APPROVED,
    detectionTime: '2026-08-15 14:30:00',
    resolutionNotes: '已确认为正常大额投资，资金来源清晰',
    resolvedBy: '李合规',
    resolvedAt: '2026-08-15 16:00:00',
    createdAt: '2026-08-15 14:30:00',
  },
  // pending 待审记录（T2：异常检测工作台待审队列演示）
  {
    id: 'anomaly2',
    userId: 'u11',
    ruleId: 'R003',
    ruleName: '频繁申购',
    riskLevel: RISK_LEVEL.MEDIUM,
    status: COMPLIANCE_STATUS.PENDING,
    detectionTime: '2026-08-20 10:15:00',
    resolutionNotes: '',
    resolvedBy: null,
    resolvedAt: null,
    createdAt: '2026-08-20 10:15:00',
  },
  {
    id: 'anomaly3',
    userId: 'u17',
    ruleId: 'R002',
    ruleName: '大额集中',
    riskLevel: RISK_LEVEL.HIGH,
    status: COMPLIANCE_STATUS.PENDING,
    detectionTime: '2026-08-22 18:40:00',
    resolutionNotes: '',
    resolvedBy: null,
    resolvedAt: null,
    createdAt: '2026-08-22 18:40:00',
  },
];

// 预置大额交易审查记录
export const mockLargeTransactionReviews = [
  {
    id: 'ltx1',
    subscriptionId: 's1',
    userId: 'u1',
    amount: 3000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_1,
    status: COMPLIANCE_STATUS.APPROVED,
    reviewerId: '李合规',
    reviewNotes: '一级审查通过，资金来源清晰',
    reviewTime: '2026-07-11 10:00:00',
    createdAt: '2026-07-10 09:30:15',
    updatedAt: '2026-07-11 10:00:00',
  },
  // pending 待审记录（T2：大额交易审查工作台待审队列演示，对应各 subscription.reviewId）
  {
    id: 'ltx2',
    subscriptionId: 's3',
    userId: 'u1',
    amount: 3000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_1,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: '2026-07-29 11:05:48',
    updatedAt: '2026-07-29 11:05:48',
  },
  {
    id: 'ltx3',
    subscriptionId: 's5',
    userId: 'u11',
    amount: 5000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_2,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: '2026-08-01 10:20:00',
    updatedAt: '2026-08-01 10:20:00',
  },
  {
    id: 'ltx4',
    subscriptionId: 's6',
    userId: 'u12',
    amount: 3000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_1,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: '2026-08-02 14:05:00',
    updatedAt: '2026-08-02 14:05:00',
  },
  {
    id: 'ltx5',
    subscriptionId: 's7',
    userId: 'u13',
    amount: 10000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_3,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: '2026-08-03 09:45:00',
    updatedAt: '2026-08-03 09:45:00',
  },
  {
    id: 'ltx6',
    subscriptionId: 's11',
    userId: 'u17',
    amount: 10000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_3,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: '2026-08-06 09:15:00',
    updatedAt: '2026-08-06 09:15:00',
  },
  {
    id: 'ltx7',
    subscriptionId: 's12',
    userId: 'u18',
    amount: 8000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_3,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: '2026-08-05 10:05:00',
    updatedAt: '2026-08-05 10:05:00',
  },
  {
    id: 'ltx8',
    subscriptionId: 's14',
    userId: 'u20',
    amount: 4000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_1,
    status: COMPLIANCE_STATUS.PENDING,
    reviewerId: null,
    reviewNotes: null,
    reviewTime: null,
    createdAt: '2026-08-07 09:30:00',
    updatedAt: '2026-08-07 09:30:00',
  },
  {
    id: 'ltx9',
    subscriptionId: 's15',
    userId: 'u21',
    amount: 3000000,
    reviewLevel: REVIEW_LEVEL.LEVEL_1,
    status: COMPLIANCE_STATUS.APPROVED,
    reviewerId: '李合规',
    reviewNotes: '一级审查通过，资金来源清晰',
    reviewTime: '2026-08-10 13:30:00',
    createdAt: '2026-08-06 15:20:00',
    updatedAt: '2026-08-10 13:30:00',
  },
];

// 预置 STR 报告（T2：STR 流程工作台演示，覆盖不同阶段）
export const mockStrReports = [
  {
    id: 'str1',
    userId: 'u17',
    triggerSource: 'sanctions',
    severity: 'urgent',
    assessmentStatus: STR_ASSESSMENT_STATUS.PENDING,
    reportStatus: STR_REPORT_STATUS.DRAFT,
    assessmentNotes: '',
    reportContent: '',
    submittedAt: null,
    jfiuReference: null,
    createdAt: '2026-08-22 18:40:00',
    updatedAt: '2026-08-22 18:40:00',
  },
  {
    id: 'str2',
    userId: 'u13',
    triggerSource: 'anomaly',
    severity: 'standard',
    assessmentStatus: STR_ASSESSMENT_STATUS.SUSPICIOUS,
    reportStatus: STR_REPORT_STATUS.PENDING_APPROVAL,
    assessmentNotes: '大额集中且资金来源无法解释，初步判定可疑',
    reportContent: '',
    submittedAt: null,
    jfiuReference: null,
    createdAt: '2026-08-20 16:20:00',
    updatedAt: '2026-08-21 10:00:00',
  },
  {
    id: 'str3',
    userId: 'u3',
    triggerSource: 'pep',
    severity: 'standard',
    assessmentStatus: STR_ASSESSMENT_STATUS.NOT_SUSPICIOUS,
    reportStatus: STR_REPORT_STATUS.DRAFT,
    assessmentNotes: 'PEP 客户交易符合业务逻辑，已排除可疑',
    reportContent: '',
    submittedAt: null,
    jfiuReference: null,
    createdAt: '2026-08-18 09:30:00',
    updatedAt: '2026-08-19 15:00:00',
  },
];

// 预置 EDD 记录（T2：EDD 审核工作台演示；结构与 createEnhancedDueDiligence 对齐）
export const mockEddRecords = [
  {
    id: 'edd1',
    userId: 'u3',
    triggerType: 'pep',
    triggerAmount: 0,
    proofFiles: [
      { fileName: '资金来源证明-银行月结单.pdf', fileType: 'bank_statement', uploadedAt: '2026-08-21 11:00:00', reviewStatus: 'pending' },
      { fileName: '职务证明-任命文件.pdf', fileType: 'employment_proof', uploadedAt: '2026-08-21 11:05:00', reviewStatus: 'pending' },
    ],
    status: COMPLIANCE_STATUS.PENDING,
    reviewNotes: '',
    reviewerId: null,
    reviewTime: null,
    seniorApproval: null,        // 仅三级触发（高风险PEP）需要高管审批
    createdAt: '2026-08-20 10:00:00',
    updatedAt: '2026-08-20 10:00:00',
  },
  {
    id: 'edd2',
    userId: 'u13',
    triggerType: 'large_transaction',
    triggerAmount: 10000000,
    proofFiles: [],
    status: COMPLIANCE_STATUS.PENDING,
    reviewNotes: '',
    reviewerId: null,
    reviewTime: null,
    seniorApproval: null,
    createdAt: '2026-08-03 09:45:00',
    updatedAt: '2026-08-03 09:45:00',
  },
];

// 将预置数据填充到数组中
pepRecords.push(...mockPepRecords);
anomalyDetectionLogs.push(...mockAnomalyLogs);
largeTransactionReviews.push(...mockLargeTransactionReviews);
strReports.push(...mockStrReports);
enhancedDueDiligence.push(...mockEddRecords);

// ========== 合规工具函数 ==========

/**
 * 获取用户的合规状态摘要
 * @param {string} userId - 用户ID
 * @returns {Object} 合规状态摘要
 */
export function getUserComplianceSummary(userId) {
  const pep = pepRecords.find(r => r.userId === userId);
  const edd = enhancedDueDiligence.filter(r => r.userId === userId);
  const str = strReports.filter(r => r.userId === userId);
  const anomalies = anomalyDetectionLogs.filter(r => r.userId === userId);
  
  return {
    pepStatus: pep ? pep.pepType : PEP_STATUS.NONE,
    hasEdd: edd.length > 0,
    eddStatus: edd.length > 0 ? edd[edd.length - 1].status : null,
    hasStr: str.length > 0,
    strStatus: str.length > 0 ? str[str.length - 1].assessmentStatus : null,
    anomalyCount: anomalies.length,
    pendingAnomalies: anomalies.filter(a => a.status === COMPLIANCE_STATUS.PENDING).length,
  };
}

/**
 * 获取用户的amlFlags
 * @param {string} userId - 用户ID
 * @returns {Array} amlFlags数组
 */
export function getUserAmlFlags(userId) {
  const flags = [];
  
  // 检查PEP状态
  const pep = pepRecords.find(r => r.userId === userId);
  if (pep) {
    flags.push({
      type: 'pep',
      status: 'flagged',
      riskLevel: RISK_LEVEL.HIGH,
      createdAt: pep.createdAt,
    });
  }
  
  // 检查异常检测
  const anomalies = anomalyDetectionLogs.filter(r => r.userId === userId && r.status === COMPLIANCE_STATUS.PENDING);
  if (anomalies.length > 0) {
    flags.push({
      type: 'anomaly',
      status: 'flagged',
      riskLevel: anomalies[0].riskLevel,
      count: anomalies.length,
      createdAt: anomalies[0].createdAt,
    });
  }
  
  return flags;
}

/**
 * 检查用户是否可以进行申购
 * @param {string} userId - 用户ID
 * @param {number} amount - 申购金额
 * @returns {Object} 检查结果 { canProceed, reason }
 */
export function checkUserCanSubscribe(userId, amount) {
  const flags = getUserAmlFlags(userId);
  
  // 检查是否有高风险标记
  const highRiskFlags = flags.filter(f => f.riskLevel === RISK_LEVEL.HIGH);
  if (highRiskFlags.length > 0) {
    return {
      canProceed: false,
      reason: '用户存在高风险合规标记，需要compliance审核',
      flags: highRiskFlags,
    };
  }
  
  // 检查是否有中风险标记且金额较大
  const mediumRiskFlags = flags.filter(f => f.riskLevel === RISK_LEVEL.MEDIUM);
  if (mediumRiskFlags.length > 0 && amount >= 3000000) {
    return {
      canProceed: false,
      reason: '用户存在中风险合规标记且交易金额较大，需要compliance审核',
      flags: mediumRiskFlags,
    };
  }
  
  return {
    canProceed: true,
    reason: null,
    flags: [],
  };
}

// ========== 委托账户（2026-11-13 批 1a · 11-13 会议 + RO 补充会议） ==========
//
// 术语：界面统一「委托账户」（不用「全权委托」做账户名），法律文本保留《全權委託投資管理協議》原题，
// 代码一律 mandate*。英文用 Discretionary Account（与协议一致，不用 Mandate Account 造成两套叫法）。
//
// 三本账（结构图 149）：
//   现金账户 A（A00001）= 现有 wallet，不建新表；入金/出金/换汇/数字资产都归它。
//   委托账户 B（B00001）= 本段 mandateAccounts + cashLedger，有独立资金池。
//   基金账户 C（C00001）= fundHoldings + 在途标识，资金直付基金公司（原型仍走钱包扣款），无资金池。
//
// 两条硬规则（对抗性审查 E1/E5 的落地）：
//   ① 资金流水是 B 账户余额的唯一事实源——账户上不存 balance 字段，余额一律现算。
//      存一份余额就会和流水漂移，漂移之后没有任何一处能判断谁对。
//   ② 开户闸门在数据层，不在按钮上：协议未登记 / 未生效 / 缺持牌代表 CE 号，一律开户失败。
//      UI 灰按钮只是提示，绕过 UI 直调函数同样拒绝。
//
// 本轮（1a）不含：交易与持仓（1b）、日结单（1b）、APP 展示（批 2）。

export const MANDATE_ACCOUNT_STATUS = {
  PENDING: 'pending',     // 已开户，待合规复核授权（APP 不可见）
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CLOSED: 'closed',
};

// 单据链的账户边界（2026-11-25）：待授权账户不进任何单据。
// 未授权 = APP 不可见 = 客户手里不该出现这个账户；而已暂停/已关闭要留在历史单据里
// （资产还在，或关闭期间的流水必须能追），空账户由调用方的「无资产无流水」过滤兜掉。
const BILLABLE_ACCOUNT_STATUSES = [
  MANDATE_ACCOUNT_STATUS.ACTIVE,
  MANDATE_ACCOUNT_STATUS.SUSPENDED,
  MANDATE_ACCOUNT_STATUS.CLOSED,
];
function billableAccountsOf(userId, date) {
  const d = String(date || '').slice(0, 10);
  return mandateAccounts.filter(a => a.userId === userId
    && BILLABLE_ACCOUNT_STATUSES.includes(a.status)
    && String(a.openedAt || '').slice(0, 10) <= d);
}

// 资金流水类型。正负号由金额本身承载（deposit +、withdraw −），不靠类型推断符号——
// 费用与分红都可能是正负（费用冲正/分红代扣税），让类型只管语义。
export const MANDATE_LEDGER_TYPES = {
  DEPOSIT: 'deposit',            // 外部入金
  TRANSFER_IN: 'transfer_in',    // 现金账户 A → 委托账户 B
  TRANSFER_OUT: 'transfer_out',  // 委托账户 B → 现金账户 A
  WITHDRAW: 'withdraw',          // 出金到银行户口（法规待 RO 确认，本轮只记账不开放入口）
  TRADE: 'trade',                // 交易结算（1b 起由交易复核自动生成）
  FEE: 'fee',                    // 管理费/设立费/表现费（协议 12，从组合扣减）
  DIVIDEND: 'dividend',          // 股息/分红（协议 11.5(d)，按已收估值）
  // 外部券商申购（2026-11-25 RO 会议）：IPO/配售打款与退款。
  // 钱在打款当天离开委托账户，成交时只加持仓、不再扣现金——否则同一笔钱扣两次。
  SUBSCRIPTION_OUT: 'subscription_out',
  SUBSCRIPTION_REFUND: 'subscription_refund',
};

export const MANDATE_LEDGER_LABELS = {
  deposit: '入金',
  transfer_in: '转入',
  transfer_out: '转出',
  withdraw: '出金',
  trade: '交易结算',
  fee: '费用',
  dividend: '股息',
  subscription_out: '申购打款',
  subscription_refund: '申购退款',
};

// 提取申请状态机（协议 10 · 2026-11-16 定稿）：
//   pending（待审核）→ in_progress（已通过，管理人变现中）→ completed（已划入现金账户 A）
//   pending → rejected（仅 pending 可拒；in_progress 钱已变现，只能走完或线下处理）
// 命名纪律：「提取」= 委托 B → 现金 A（协议 10 用词）；「出金」= 现金 A → 银行，两者不得混用。
export const MANDATE_WITHDRAWAL_STATUS = {
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
};

export const MANDATE_WITHDRAWAL_LABELS = {
  pending: '待审核',
  in_progress: '提取中',
  completed: '已划入现金账户',
  rejected: '未通过',
};

// 后台可配项（协议里所有 [ ] 空值 + 入口卡文案 + 成交通知邮件开关，全部落这里）。
// 用「配置为底 + 协议逐份覆盖」：新建协议时带出默认值，单份协议仍可改（费率可能谈不同）。
export const mandateConfig = {
  // 入口卡（对所有 PI 展示，只做介绍与联系经理；不出现「立即投资」类行动词，不承诺收益）
  entryCard: {
    title: { 'zh-CN': '委托账户', 'zh-HK': '委託帳戶', en: 'Discretionary Account' },
    desc: {
      'zh-CN': '由持牌基金经理按约定策略全权管理，适合希望委托专业团队操作的投资者。须签署委托协议并经授权后开通。',
      'zh-HK': '由持牌基金經理按約定策略全權管理，適合希望委託專業團隊操作的投資者。須簽署委託協議並經授權後開通。',
      en: 'Professionally managed by a licensed fund manager under an agreed mandate. A signed discretionary agreement and authorisation are required.',
    },
    cta: { 'zh-CN': '联系客户经理', 'zh-HK': '聯絡客戶經理', en: 'Contact your manager' },
  },
  // 协议 Fee Schedule 默认值（百分比；0 = 待合规填写，不当作免费）
  fees: { managementPct: 1.5, inceptionPct: 0, performancePct: 20, hurdlePct: 8, minimumValue: 1000000 },
  // 附录 A 投资限制（% of NAV；0 = 不校验）
  limits: { singleCompanyPct: 20, singleIssuerPct: 30, borrowingPct: 0 },
  minInvestment: 0,       // 开账户最低投资额（0 = 不校验）
  adviceEmail: true,      // 成交通知单复核生效后发邮件（协议 11.2 义务）
  applyChannel: 'manager', // 入口卡按钮去向：manager 客户经理 / service 客服
  // 提取（协议 10）参数：
  // withdrawalNoticeDays = 10.1「禁售期规限下 ≥10 个营业日事先书面通知」。附录 [ ] 空位 =
  // 禁售期未填 → 合规确认前按无禁售期处理（lockUpEnabled: false），通知期 10 营业日先行。
  // 表现费 Acquisition Amount 不按提取重算——协议允许按提取比例调整，属上线前置（后端重算），原型不做。
  withdrawalNoticeDays: 10,
  lockUpEnabled: false,
};

// 协议档案（不只是「一个 id」：签署见证、持牌代表 CE、语言版本、费率、附录限制都在这里）
export const mandateAgreements = [
  {
    id: 'mag1',
    no: 'HB-DA-2026-001',
    userId: 'u1',
    userName: '张三',
    status: 'active',              // draft 草稿 / active 生效 / terminated 已终止
    signedAt: '2026-11-04 15:20:00',
    effectiveAt: '2026-11-05 00:00:00',
    terminatedAt: null,
    clientWitness: '陈大文',        // 客户方见证人
    managerDirector: '黎国基',      // 公司方董事/负责人员
    licensedRepName: '林景湖',
    licensedRepCE: 'BJW123',       // 持牌代表 CE 号（缺失不允许开户）
    language: 'zh-HK',             // 客户选择的协议语言版本（协议 33：英文版优先）
    scanUrl: null,                  // 扫描件（原型不存文件，正式环境由后端上传）
    version: 'v1.0',
    fees: { managementPct: 1.5, inceptionPct: 0, performancePct: 20, hurdlePct: 8, minimumValue: 1000000 },
    strategy: {
      objectives: '以美股 IPO 及上市后证券为主，追求中长期资本增值。',
      policy: '由持牌基金经理全权决定买入、持有与卖出。',
      limits: { singleCompanyPct: 20, singleIssuerPct: 30, borrowingPct: 0 },
    },
    valuationCurrency: 'HKD',
    valuationCycle: 'monthly',      // 协议 11.1：至少每月估值
    reportingPeriod: 'monthly',     // 协议 11.3：月报，期末 15 个营业日内
    createdAt: '2026-11-04 15:20:00',
    createdBy: '李合规',
  },
  // 第二份协议（2026-11-17 月报索引拍板）：黄志诚为委托域演示客户（仅存在于本域种子，
  // 不在 getInvestorUsers 名单，不进 APP）。月报索引需要第二个账户演示「已汇总 / 未出具」两态：
  // 他名下无日结单（buildMandateMonthlyReport 按 userId 过滤）→ days=0 → 未出具。
  {
    id: 'mag2',
    no: 'HB-DA-2026-002',
    userId: 'u20',
    userName: '黄志诚',
    status: 'active',
    signedAt: '2026-11-16 14:30:00',
    effectiveAt: '2026-11-17 00:00:00',
    terminatedAt: null,
    clientWitness: '区家盛',
    managerDirector: '黎国基',
    licensedRepName: '林景湖',
    licensedRepCE: 'BJW789',
    language: 'zh-HK',
    scanUrl: null,
    version: 'v1.0',
    fees: { managementPct: 1.5, inceptionPct: 0, performancePct: 20, hurdlePct: 8, minimumValue: 500000 },
    strategy: {
      objectives: '以港股及亚太上市证券为主，追求稳健收益。',
      policy: '由持牌基金经理全权决定买入、持有与卖出。',
      limits: { singleCompanyPct: 20, singleIssuerPct: 30, borrowingPct: 0 },
    },
    valuationCurrency: 'HKD',
    valuationCycle: 'monthly',
    reportingPeriod: 'monthly',
    createdAt: '2026-11-16 14:30:00',
    createdBy: '李合规',
  },
  // 第三份协议（2026-11-20）：李四，已终止。覆盖「已终止」筛选分支；
  // 终止后不建户，因此不影响任何资金/持仓/月报数字。
  {
    id: 'mag3',
    no: 'HB-DA-2026-003',
    userId: 'u2',
    userName: '李四',
    status: 'terminated',
    signedAt: '2026-10-20 15:00:00',
    effectiveAt: '2026-10-21 00:00:00',
    terminatedAt: '2026-11-02 10:00:00',
    clientWitness: '陈大文',
    managerDirector: '黎国基',
    licensedRepName: '林景湖',
    licensedRepCE: 'BJW456',
    language: 'zh-HK',
    scanUrl: null,
    version: 'v1.0',
    fees: { managementPct: 1.5, inceptionPct: 0, performancePct: 20, hurdlePct: 8, minimumValue: 1000000 },
    strategy: {
      objectives: '以港股上市证券为主，追求中长期资本增值。',
      policy: '由持牌基金经理全权决定买入、持有与卖出。',
      limits: { singleCompanyPct: 20, singleIssuerPct: 30, borrowingPct: 0 },
    },
    valuationCurrency: 'HKD',
    valuationCycle: 'monthly',
    reportingPeriod: 'monthly',
    createdAt: '2026-10-20 15:00:00',
    createdBy: '李合规',
  },
  // 第四份协议（2026-11-25）：李四终止旧协议后重新登记，配套三个状态分支账户。
  // 同一客户只允许一份生效协议——mag3 已终止，所以这里可以再生效。
  {
    id: 'mag4',
    no: 'HB-DA-2026-004',
    userId: 'u2',
    userName: '李四',
    status: 'active',
    signedAt: '2026-11-05 15:00:00',
    effectiveAt: '2026-11-06 00:00:00',
    terminatedAt: null,
    clientWitness: '陈大文',
    managerDirector: '黎国基',
    licensedRepName: '林景湖',
    licensedRepCE: 'BJW456',
    language: 'zh-HK',
    scanUrl: null,
    version: 'v1.0',
    fees: { managementPct: 1.5, inceptionPct: 0, performancePct: 20, hurdlePct: 8, minimumValue: 1000000 },
    strategy: {
      objectives: '以港股上市证券为主，追求中长期资本增值。',
      policy: '由持牌基金经理全权决定买入、持有与卖出。',
      limits: { singleCompanyPct: 20, singleIssuerPct: 30, borrowingPct: 0 },
    },
    valuationCurrency: 'HKD',
    valuationCycle: 'monthly',
    reportingPeriod: 'monthly',
    createdAt: '2026-11-05 15:00:00',
    createdBy: '李合规',
  },
  // 第五份协议（2026-11-25）：老板账户（RO 会议造数），一笔 IPO 申购走完三段式
  {
    id: 'mag5',
    no: 'HB-DA-2026-005',
    userId: 'u21',
    userName: '陈丽华',
    status: 'active',
    signedAt: '2026-11-10 15:00:00',
    effectiveAt: '2026-11-11 00:00:00',
    terminatedAt: null,
    clientWitness: '陈大文',
    managerDirector: '黎国基',
    licensedRepName: '林景湖',
    licensedRepCE: 'BJW456',
    language: 'zh-HK',
    scanUrl: null,
    version: 'v1.0',
    fees: { managementPct: 1.5, inceptionPct: 0, performancePct: 20, hurdlePct: 8, minimumValue: 1000000 },
    strategy: {
      objectives: '以美股与港股为主，兼顾一级半市场机会。',
      policy: '由持牌基金经理全权决定买入、持有与卖出。',
      limits: { singleCompanyPct: 20, singleIssuerPct: 30, borrowingPct: 0 },
    },
    valuationCurrency: 'HKD',
    valuationCycle: 'monthly',
    reportingPeriod: 'monthly',
    createdAt: '2026-11-10 15:00:00',
    createdBy: '李合规',
  },
];

// 委托账户 B 号。auth 双人：ops 发起授权、compliance 复核，两人不得同一人（Maker-Checker）。
export const mandateAccounts = [
  {
    id: 'mb1',
    no: 'B00001',
    userId: 'u1',
    userName: '张三',
    agreementId: 'mag1',
    managerName: '林景湖',
    custodian: 'HighBlock Securities Limited',
    status: MANDATE_ACCOUNT_STATUS.ACTIVE,
    visibleInApp: true,            // 额外授权：授权后 APP 才显示（未授权时资产页只有入口卡）
    authRequestedBy: '王运营',
    authReviewedBy: '李合规',
    authReviewedAt: '2026-11-05 10:30:00',
    openedAt: '2026-11-05 09:40:00',
    createdBy: '王运营',
  },
  // 第二账户（2026-11-17）：与 mag2 配对。无现金流水、无交易、无提取——
  // 账户表余额显示「—」，月报索引显示「未出具」。已授权但 APP 显示关闭（未注资不显示），
  // 顺带覆盖「APP 不显示」次行分支。
  {
    id: 'mb2',
    no: 'B00002',
    userId: 'u20',
    userName: '黄志诚',
    agreementId: 'mag2',
    managerName: '林景湖',
    custodian: 'HighBlock Securities Limited',
    status: MANDATE_ACCOUNT_STATUS.ACTIVE,
    visibleInApp: false,
    authRequestedBy: '王运营',
    authReviewedBy: '李合规',
    authReviewedAt: '2026-11-17 09:30:00',
    openedAt: '2026-11-17 09:00:00',
    createdBy: '王运营',
  },
  // 状态分支种子（2026-11-25）：单据链只认「已授权 / 已暂停 / 已关闭」，待授权不进单据。
  // 三户均无资产与流水，只用于点亮筛选分支；动它们之前先确认不改变任何结单数字。
  {
    id: 'mb3',
    no: 'B00003',
    userId: 'u2',
    userName: '李四',
    agreementId: 'mag4',
    managerName: '林景湖',
    custodian: 'HighBlock Securities Limited',
    status: MANDATE_ACCOUNT_STATUS.PENDING,
    visibleInApp: false,
    authRequestedBy: '王运营',
    openedAt: '2026-11-22 10:00:00',
    createdBy: '王运营',
  },
  {
    id: 'mb4',
    no: 'B00004',
    userId: 'u2',
    userName: '李四',
    agreementId: 'mag4',
    managerName: '林景湖',
    custodian: 'HighBlock Securities Limited',
    status: MANDATE_ACCOUNT_STATUS.SUSPENDED,
    visibleInApp: false,
    suspendedAt: '2026-11-10 09:00:00',
    suspendedReason: '客户资料更新中，暂停新增交易',
    authRequestedBy: '王运营',
    authReviewedBy: '李合规',
    authReviewedAt: '2026-11-06 10:00:00',
    openedAt: '2026-11-06 09:30:00',
    createdBy: '王运营',
  },
  {
    id: 'mb5',
    no: 'B00005',
    userId: 'u2',
    userName: '李四',
    agreementId: 'mag4',
    managerName: '林景湖',
    custodian: 'HighBlock Securities Limited',
    status: MANDATE_ACCOUNT_STATUS.CLOSED,
    visibleInApp: false,
    closedAt: '2026-11-15 16:00:00',
    authRequestedBy: '王运营',
    authReviewedBy: '李合规',
    authReviewedAt: '2026-09-02 10:00:00',
    openedAt: '2026-09-02 09:30:00',
    createdBy: '王运营',
  },
  // 老板账户（2026-11-25 RO 会议造数）：一笔已中签的 IPO + 一笔待确认的打款，
  // 覆盖「打款 → 结果」两个分支；不动 u1 的任何数字。
  {
    id: 'mb6',
    no: 'B00006',
    userId: 'u21',
    userName: '陈丽华',
    agreementId: 'mag5',
    managerName: '林景湖',
    custodian: 'HighBlock Securities Limited',
    status: MANDATE_ACCOUNT_STATUS.ACTIVE,
    visibleInApp: true,
    authRequestedBy: '王运营',
    authReviewedBy: '李合规',
    authReviewedAt: '2026-11-12 10:00:00',
    openedAt: '2026-11-12 09:30:00',
    createdBy: '王运营',
  },
];

// 委托账户资金流水（余额由本表派生，账户本身不存余额）
export const cashLedger = [
  // B00006（2026-11-25 RO 会议造数）：入金 → 打款 → 余款退回 → 第二笔待确认打款。
  // 恒等式：200,012.34 − 150,000 + 8,400 − 30,000 = 28,412.34
  {
    id: 'cl8', accountId: 'mb6', no: 'B00006', userId: 'u21',
    type: 'deposit', currency: 'USD', amount: 200012.34,
    note: '外部入金（美元）', refType: 'deposit', refId: 'd6',
    at: '2026-11-18 10:00:00', createdBy: '王财务',
  },
  {
    id: 'cl9', accountId: 'mb6', no: 'B00006', userId: 'u21',
    type: 'subscription_out', currency: 'USD', amount: -150000,
    note: '申购打款 CRWV（华盛）· CoreWeave IPO', refType: 'subscription', refId: 'msub1',
    at: '2026-11-19 10:00:00', createdBy: '王运营',
  },
  {
    id: 'cl10', accountId: 'mb6', no: 'B00006', userId: 'u21',
    type: 'subscription_refund', currency: 'USD', amount: 8400,
    note: '申购余款退回 CRWV', refType: 'subscription', refId: 'msub1',
    at: '2026-11-21 16:00:00', createdBy: '王运营',
  },
  {
    id: 'cl11', accountId: 'mb6', no: 'B00006', userId: 'u21',
    type: 'subscription_out', currency: 'USD', amount: -30000,
    note: '申购打款 RDDT（华盛）· 待出结果', refType: 'subscription', refId: 'msub2',
    at: '2026-11-24 10:00:00', createdBy: '王运营',
  },
  {
    id: 'cl1',
    accountId: 'mb1',
    no: 'B00001',
    userId: 'u1',
    type: MANDATE_LEDGER_TYPES.DEPOSIT,
    currency: 'HKD',
    amount: 300000,
    note: '客户银行转账入金（凭证核销）',
    refType: 'manual',
    refId: '',
    at: '2026-11-05 11:20:00',
    createdBy: '王财务',
  },
  {
    id: 'cl2',
    accountId: 'mb1',
    no: 'B00001',
    userId: 'u1',
    type: MANDATE_LEDGER_TYPES.FEE,
    currency: 'HKD',
    amount: -1200,
    note: '2026-11 管理费（手录，按协议 12）',
    refType: 'fee',
    refId: 'mf1',
    at: '2026-11-06 09:00:00',
    createdBy: '王财务',
  },
  // 交易结算流水（1b 起由交易复核自动生成；种子与 mandateTrades 的 mt1/mt2 对齐）
  {
    id: 'cl3', accountId: 'mb1', no: 'B00001', userId: 'u1',
    type: MANDATE_LEDGER_TYPES.TRADE, currency: 'HKD', amount: -14047.8,
    note: '买入 AAPL 10 股 @ USD 180（含费 USD 1，汇率 7.8）',
    refType: 'trade', refId: 'mt1', at: '2026-11-06 15:05:00', createdBy: '王运营',
  },
  {
    id: 'cl4', accountId: 'mb1', no: 'B00001', userId: 'u1',
    type: MANDATE_LEDGER_TYPES.TRADE, currency: 'HKD', amount: -4699.82,
    note: '买入 NVDA 5 股 @ USD 120（含费 USD 1，汇率 7.82）',
    refType: 'trade', refId: 'mt2', at: '2026-11-10 15:05:00', createdBy: '王运营',
  },
  // 买入 SpaceX（2026-11-16）：第二类资产的资金腿。无佣金，故无 fee 行。
  // 恒等式：现金 −28,080、持仓 +28,080，委托资产总额不变（199,534.00）。
  {
    id: 'cl6', accountId: 'mb1', no: 'B00001', userId: 'u1',
    type: MANDATE_LEDGER_TYPES.TRADE, currency: 'HKD', amount: -28080,
    note: '买入 SpaceX 30 股 @ USD 120（无佣金，汇率 7.8）',
    refType: 'trade', refId: 'mt4', at: '2026-11-07 15:05:00', createdBy: '王运营',
  },
  // 委托提取划出（2026-11-16）：mw1 已完成单的 B→A 记账腿，与 wallet.hkd 的入账腿对齐
  // （mock wallet 为演示口径，种子 9,000,000 已含该笔划入 100,000，不做历史精确对账）。
  {
    id: 'cl5', accountId: 'mb1', no: 'B00001', userId: 'u1',
    type: MANDATE_LEDGER_TYPES.TRANSFER_OUT, currency: 'HKD', amount: -100000,
    note: '提取 MW20261112113000 划转至现金账户（已审核通过并完成划转）',
    refType: 'mandate-withdrawal', refId: 'mw1', at: '2026-11-13 10:05:00', createdBy: '王运营',
  },
  // 买入 TSLA 的资金腿（2026-11-20 补）：mt5 是上一轮为演示「未估值」加的种子，
  // 当时只加了持仓、漏了扣款——持仓凭空多出 7,495.80，账户总额从 199,534.00 虚增到 207,029.80。
  // 结单一算「期初 + 流水 = 期末」就会暴露这笔无来源的钱。
  {
    id: 'cl7', accountId: 'mb1', no: 'B00001', userId: 'u1',
    type: MANDATE_LEDGER_TYPES.TRADE, currency: 'HKD', amount: -7495.8,
    note: '买入 TSLA 4 股 @ USD 240（含费 USD 1，汇率 7.8）',
    refType: 'trade', refId: 'mt5', at: '2026-11-05 15:05:00', createdBy: '王运营',
  },
];

// 委托提取申请（协议 10 · 2026-11-16）：状态机见 MANDATE_WITHDRAWAL_STATUS。
// 钱只动两腿且必须同批发生：completed 时 B 户 cashLedger 记负流水（transfer_out）、
// A 户钱包入账（wallet + transactions），恒等式「委托资产 −X、可用现金 +X、总资产不变」。
// 种子自洽：mw1 为 completed 历史单，配套 cl5 划出流水；mw2 为 rejected，不涉资金移动。
// 外部申购记录（2026-11-25 RO 会议）：一笔打款一个实体，结果为「待确认 / 已成交 / 已退款」。
// 钱在打款日离开委托账户（subscription_out），成交只加持仓（settleMode='external'），
// 余款退回记 subscription_refund——三段式才和现金余额对得上。
export const MANDATE_SUBSCRIPTION_STATUS = {
  PENDING: 'pending',
  FILLED: 'filled',
  REFUNDED: 'refunded',
};
export const mandateSubscriptions = [
  // B00006 造数（2026-11-25）：一笔已中签、一笔待确认，覆盖「打款 → 结果」两个分支
  {
    id: 'msub1', accountId: 'mb6', no: 'B00006', userId: 'u21',
    symbol: 'CRWV', name: 'CoreWeave', broker: '华盛', currency: 'USD',
    amount: 150000, paidAt: '2026-11-19 10:00:00',
    status: MANDATE_SUBSCRIPTION_STATUS.FILLED, tradeId: 'mt6',
    fillQty: 1200, fillPrice: 118, refundAmount: 8400, refundedAt: '2026-11-21 16:00:00',
    remark: 'CoreWeave IPO 申购', createdBy: '王运营', createdAt: '2026-11-19 10:00:00',
  },
  {
    id: 'msub2', accountId: 'mb6', no: 'B00006', userId: 'u21',
    symbol: 'RDDT', name: 'Reddit', broker: '华盛', currency: 'USD',
    amount: 30000, paidAt: '2026-11-24 10:00:00',
    status: MANDATE_SUBSCRIPTION_STATUS.PENDING, tradeId: '',
    fillQty: 0, fillPrice: 0, refundAmount: 0, refundedAt: '',
    remark: '等回执', createdBy: '王运营', createdAt: '2026-11-24 10:00:00',
  },
];

export const mandateWithdrawals = [
  {
    // 待审核一单（2026-11-17）：其余两条是终态，若没有在途单，「可提取 = 余额 − 在途」这个核心口径
    // 在演示里永远看不见（两个数恒等），hero 的第二行也永远不出现。金额刻意小于余额，方便演示差额。
    id: 'mw3',
    no: 'MW20261116093000',
    accountId: 'mb1',
    userId: 'u1',
    userName: '张三',
    currency: 'HKD',
    amount: 30000,
    status: MANDATE_WITHDRAWAL_STATUS.PENDING,
    expectedDate: '2026-11-30',   // 提交日 11-16 起 D+10 个营业日（工作日近似）
    completedAt: null,
    rejectReason: null,
    createdAt: '2026-11-16 09:30:00',
    handledAt: null,
    handledBy: null,
  },
  {
    id: 'mw1',
    no: 'MW20261112113000',
    accountId: 'mb1',
    userId: 'u1',
    userName: '张三',
    currency: 'HKD',
    amount: 100000,
    status: MANDATE_WITHDRAWAL_STATUS.COMPLETED,
    expectedDate: '2026-11-26',   // 提交日 11-12 起 D+10 个营业日（工作日近似）
    completedAt: '2026-11-13 10:05:00',
    rejectReason: null,
    createdAt: '2026-11-12 11:30:00',
    handledAt: '2026-11-12 14:10:00',
    handledBy: '李合规',
  },
  {
    id: 'mw2',
    no: 'MW20261110091500',
    accountId: 'mb1',
    userId: 'u1',
    userName: '张三',
    currency: 'HKD',
    amount: 50000,
    status: MANDATE_WITHDRAWAL_STATUS.REJECTED,
    expectedDate: null,
    completedAt: null,
    rejectReason: '申请金额与书面通知不符，请重新提交',
    createdAt: '2026-11-10 09:15:00',
    handledAt: '2026-11-10 11:40:00',
    handledBy: '李合规',
  },
];

// ---- 读 ----

export function getMandateAccounts() {
  return mandateAccounts.slice();
}

// APP 侧唯一读取入口：只有「已生效 + 已授权可见」的账户才返回。
// 未授权的账户不是被藏起来，是查询层就不返回——UI 藏字段迟早会被某个页面漏出来。
export function getMandateAccountForUser(userId = currentUser.id) {
  return mandateAccounts.find(a =>
    a.userId === userId
    && a.status === MANDATE_ACCOUNT_STATUS.ACTIVE
    && a.visibleInApp) || null;
}

export function getMandateAgreementForUser(userId = currentUser.id) {
  return mandateAgreements.find(a => a.userId === userId && a.status === 'active') || null;
}

export function getMandateCashBalance(accountId, currency = null) {
  const cur = currency ? String(currency).toUpperCase() : null;
  return cashLedger
    .filter(e => e.accountId === accountId && (!cur || e.currency === cur))
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
}

export function getMandateCashByCurrency(accountId) {
  const map = new Map();
  cashLedger
    .filter(e => e.accountId === accountId)
    .forEach(e => map.set(e.currency, (map.get(e.currency) || 0) + Number(e.amount || 0)));
  return Array.from(map.entries()).map(([currency, balance]) => ({ currency, balance }));
}

// 资金记录（2026-11-16）：客户侧可见的 B 户流水，新→旧，逐行带余额。
// 余额由流水派生（同 getMandateCashBalance），因此「最新一行的余额」必然等于 hero 的现金。
// 同一笔资金动作在 B 户只记一条（买入记 −成交额含费），不按费用/成交拆成两行。
export function getMandateCashLedger(accountId) {
  const asc = cashLedger
    .filter(e => e.accountId === accountId)
    .slice()
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  // 余额按币种分别累计：跨币种直接相加会把 1 USD 当成 1 HKD（当前种子全是 HKD，
  // 但一旦出现外币流水，逐行余额必须仍是原币口径，卡片总额才是折合口径）
  const byCur = new Map();
  return asc.map(e => {
    const cur = String(e.currency || 'HKD').toUpperCase();
    const balance = (byCur.get(cur) || 0) + Number(e.amount || 0);
    byCur.set(cur, balance);
    return { ...e, balance };
  }).reverse();
}

// ---- 提取（协议 10 · B→A 两段式的第一段；第二段走现有现金提现，零新增） ----
// 恒等式（动手前立据，改动不得破坏）：
//   ① 提交申请：总资产不变（在途提取仍计入委托资产，仅标注「提取处理中」）；
//   ② completed：委托资产 −X、可用现金 +X、总资产不变（平台内部两户记账，无真实出银行）；
//   ③ 任何时刻 可提取 = 派生余额 − 在途合计（pending + in_progress）≥ 0。

export function getMandateWithdrawals(accountId) {
  return mandateWithdrawals.filter(w => w.accountId === accountId);
}

// 本人视角（APP 侧）：按时间倒序
export function getMandateWithdrawalsForUser(userId = currentUser.id) {
  return mandateWithdrawals
    .filter(w => w.userId === userId)
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// 在途合计（pending + in_progress）。多单在途口径：可用 = 余额 − 全部在途，不是单查最新一单。
export function getMandateWithdrawFrozen(accountId, currency = null) {
  const cur = currency ? String(currency).toUpperCase() : null;
  return mandateWithdrawals
    .filter(w => w.accountId === accountId
      && (w.status === MANDATE_WITHDRAWAL_STATUS.PENDING || w.status === MANDATE_WITHDRAWAL_STATUS.IN_PROGRESS)
      && (!cur || w.currency === cur))
    .reduce((s, w) => s + Number(w.amount || 0), 0);
}

// 可提取余额 = 派生余额 − 在途合计。余额本身仍是唯一事实源（cashLedger），冻结不落库。
export function getMandateAvailableCash(accountId, currency) {
  const cur = String(currency || '').toUpperCase();
  return getMandateCashBalance(accountId, cur) - getMandateWithdrawFrozen(accountId, cur);
}

// 14.2 常设授权校验：平台转移客户款项须有书面常设授权（transfer scope、active、未过期）。
// 校验按账户查证，不依赖种子巧合——没有授权就拒绝，UI 入口同步禁用。
export function hasMandateTransferAuth(accountId) {
  const today = formatNow().slice(0, 10);
  return mandateStandingAuth.some(a =>
    a.accountId === accountId
    && a.status === 'active'
    && Array.isArray(a.scope) && a.scope.includes('transfer')
    && String(a.grantedAt || '') <= today
    && String(a.expiresAt || '') >= today);
}

// 预计到账日期 = 提交日起 D+N 个营业日（不含提交当日）。
// 近似声明：按周一至周五计算、不排公众假期；接后端由假期表修正，前端不维护假期数据。
function addBusinessDays(days) {
  const n = Number(days) > 0 ? Math.floor(Number(days)) : 0;
  const d = new Date(formatNow().slice(0, 10) + 'T00:00:00');
  let added = 0;
  while (added < n) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  const p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 提取资格四层拦截的数据层兜底（① 路由门控见 router；② 入口 UI 见 MandateDetail；
// ③ 这里；④ 后台审核侧复核在 reviewMandateWithdrawal）。返回 { ok, error } 供 UI 直接展示。
export function canRequestMandateWithdrawal(accountId) {
  if (getFreezeState().frozen) return { ok: false, error: '安全冻结生效中，暂不能发起提取' };
  const account = mandateAccounts.find(a => a.id === accountId);
  if (!account) return { ok: false, error: '委托账户不存在' };
  // 越权兜底：与 APP 读取入口同一条件（active + 已授权可见），不是只查「存在」
  if (account.status !== MANDATE_ACCOUNT_STATUS.ACTIVE || !account.visibleInApp) {
    return { ok: false, error: '委托账户未授权，不能发起提取' };
  }
  if (!hasMandateTransferAuth(accountId)) {
    return { ok: false, error: '缺少资金划转常设授权，请联系客户经理补签' };
  }
  // 禁售期：协议附录 [ ] 空位，合规确认前不启用（mandateConfig.lockUpEnabled）。
  // 启用时在此加「禁售期内不能提取」拦截，UI 同步隐藏入口。
  return { ok: true, account };
}

// 提交提取申请（协议 10.1：禁售期规限下 ≥10 营业日事先书面通知 → 平台内即本单申请）。
// 金额口径定版：可提取上限 = B 户现金余额。协议 10.1 的「变现适当部分」是管理人义务条款，
// 不是客户权利上限——持仓不进可提取范围（无滑点、无估值风险），大额变现线下联系客户经理。
export function requestMandateWithdrawal({ accountId, currency, amount }) {
  const gate = canRequestMandateWithdrawal(accountId);
  if (!gate.ok) return { ok: false, error: gate.error };
  const account = gate.account;
  if (account.userId !== currentUser.id) return { ok: false, error: '只能对本人委托账户发起提取' };
  const cur = String(currency || '').toUpperCase();
  if (!CURRENCY_META[cur]) return { ok: false, error: '不支持的币种' };
  const amt = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(amt) || amt <= 0) return { ok: false, error: '请输入有效金额' };
  if (amt > getMandateAvailableCash(accountId, cur)) {
    return { ok: false, error: '超过可提取金额（余额减去在途提取）' };
  }
  const req = {
    id: `mw${Date.now()}`,
    no: genOrderNo('MW'),
    accountId,
    userId: currentUser.id,
    userName: currentUser.name,
    currency: cur,
    amount: amt,
    status: MANDATE_WITHDRAWAL_STATUS.PENDING,
    expectedDate: addBusinessDays(mandateConfig.withdrawalNoticeDays),
    completedAt: null,
    rejectReason: null,
    createdAt: formatNow(),
    handledAt: null,
    handledBy: null,
  };
  mandateWithdrawals.unshift(req);
  pushNotification({
    type: 'wallet',
    title: '提取申请已提交',
    body: '委托账户 {cur} {amt} 提取申请已提交，按协议约定不少于 {days} 个营业日处理，预计 {date} 前划入现金账户。',
    args: { cur, amt: formatExactAmount(amt), days: mandateConfig.withdrawalNoticeDays, date: req.expectedDate },
  });
  logAudit({
    operator: currentUser.name || '投资人',
    category: 'mandate',
    action: 'apply',
    target: account.userName,
    targetId: req.id,
    note: `提交委托提取申请 ${req.no} ${cur} ${formatExactAmount(amt)}（预计到账 ${req.expectedDate}）`,
  });
  Storage.save();
  return { ok: true, request: req };
}

// 后台审核：approve → in_progress（管理人变现）；reject → rejected（仅 pending 可拒）。
// 通过时复核余额与常设授权（④ 后台审核侧兜底）：变现期间余额可能已被手录流水改动。
export function reviewMandateWithdrawal(id, action, { reason } = {}, operator = '') {
  const req = mandateWithdrawals.find(w => w.id === id);
  if (!req) return { ok: false, error: '提取申请不存在' };
  if (req.status !== MANDATE_WITHDRAWAL_STATUS.PENDING) {
    return { ok: false, error: '该申请已处理，不能重复审核' };
  }
  const op = operator || '运营后台';
  if (action === 'reject') {
    req.status = MANDATE_WITHDRAWAL_STATUS.REJECTED;
    req.rejectReason = String(reason || '').trim() || '未说明原因';
    req.handledAt = formatNow();
    req.handledBy = op;
    pushNotification({
      type: 'wallet',
      title: '提取申请未通过',
      body: '您的委托提取申请未通过审核：{reason}', args: { reason: req.rejectReason },
    }, req.userId);
    logAudit({ operator: op, category: 'mandate', action: 'reject', target: req.userName, targetId: req.id, note: `委托提取申请拒绝 ${req.no}：${req.rejectReason}` });
    Storage.save();
    return { ok: true, request: req };
  }
  if (action !== 'approve') return { ok: false, error: '未知审核动作' };
  // 侧栏复核（数据层兜底，UI 只是提前禁用）
  const gate = canRequestMandateWithdrawal(req.accountId);
  if (!gate.ok) return { ok: false, error: `复核未通过：${gate.error}` };
  if (Number(req.amount) > getMandateAvailableCash(req.accountId, req.currency)) {
    return { ok: false, error: '复核未通过：可提取金额不足（余额减去在途提取）' };
  }
  req.status = MANDATE_WITHDRAWAL_STATUS.IN_PROGRESS;
  req.handledAt = formatNow();
  req.handledBy = op;
  pushNotification({
    type: 'wallet',
    title: '提取申请已通过',
    body: '委托账户 {cur} {amt} 提取申请已通过，管理人正在处理，完成后划入现金账户。',
    args: { cur: req.currency, amt: formatExactAmount(req.amount) },
  }, req.userId);
  logAudit({ operator: op, category: 'mandate', action: 'approve', target: req.userName, targetId: req.id, note: `委托提取申请通过 ${req.no} ${req.currency} ${formatExactAmount(req.amount)}` });
  Storage.save();
  return { ok: true, request: req };
}

// 完成登记（in_progress → completed）：一笔事务两腿——
//   B 腿：委托 cashLedger 记 transfer_out 负流水（refType mandate-withdrawal，余额校验兜底）；
//   A 腿：钱包入账（applyWalletDelta + transactions 流水，不入充值审核队列——内部划转平台总资金不变）。
// 文案纪律：到账表述「已划入现金账户」，禁用「已付款/出金」——真实资金出银行只发生在 A→提现段。
// T10 注：transactions 用独立 type「mandate_transfer_in」，不参与 R004/R006 出入金统计，
// 也不触发 runAnomalyDetection——内部划转不是出入金事件，不会误报入出金倒挂。
export function completeMandateWithdrawal(id, operator = '') {
  const req = mandateWithdrawals.find(w => w.id === id);
  if (!req) return { ok: false, error: '提取申请不存在' };
  if (req.status !== MANDATE_WITHDRAWAL_STATUS.IN_PROGRESS) {
    return { ok: false, error: '只有「提取中」的申请可以登记完成' };
  }
  const account = mandateAccounts.find(a => a.id === req.accountId);
  if (!account) return { ok: false, error: '委托账户不存在' };
  const amt = Number(req.amount);
  if (getMandateCashBalance(req.accountId, req.currency) < amt) {
    return { ok: false, error: `${req.currency} 余额不足，不能完成划转` };
  }
  const op = operator || '运营后台';
  const entry = {
    id: `cl${Date.now()}`,
    accountId: req.accountId,
    no: account.no,
    userId: account.userId,
    type: MANDATE_LEDGER_TYPES.TRANSFER_OUT,
    currency: req.currency,
    amount: -amt,
    note: `提取 ${req.no} 划转至现金账户（已审核通过并完成划转）`,
    refType: 'mandate-withdrawal',
    refId: req.id,
    at: formatNow(),
    createdBy: op,
  };
  cashLedger.unshift(entry);
  // A 腿：钱包入账。恒等式：委托资产 −amt、可用现金 +amt、总资产不变。
  const moved = applyWalletDelta(req.userId, req.currency, amt);
  if (!moved.ok) {
    // 钱包腿失败则回滚 B 腿，两腿必须同批成功（mock 原型用数组移除模拟回滚）
    cashLedger.splice(cashLedger.indexOf(entry), 1);
    return { ok: false, error: '现金账户入账失败，划转未完成' };
  }
  if (moved.self) {
    transactions.unshift({
      id: `t${Date.now()}`,
      orderNo: genOrderNo('TX'),
      type: 'mandate_transfer_in',
      amount: amt,
      currency: req.currency,
      status: 'completed',
      createdAt: formatNow(),
      method: '委托账户划转',
      reference: req.no,
      // 不带 reqId：委托提取没有 #fund-request 申请详情页，回链会让资金明细行跳到
      // 「未找到该资金申请」——划入流水统一走 #transaction/:id 记账凭证页（2026-11-16 验收修正）
    });
    // 总资产不变（委托转现金，左右口袋），不调 updateLatestTotal——资产曲线无净变动。
  }
  req.status = MANDATE_WITHDRAWAL_STATUS.COMPLETED;
  req.completedAt = formatNow();
  req.handledAt = formatNow();
  req.handledBy = op;
  pushNotification({
    type: 'wallet',
    title: '提取已划入现金账户',
    body: '委托账户 {cur} {amt} 已划入现金账户，可在资金流水中查看。如需汇出银行，请另发起现金出金。',
    args: { cur: req.currency, amt: formatExactAmount(amt) },
  }, req.userId);
  logAudit({
    operator: op,
    category: 'mandate',
    action: 'update',
    target: account.userName,
    targetId: req.id,
    note: `委托提取完成登记 ${req.no}：委托 ${req.currency} -${formatExactAmount(amt)} → 现金账户 +${formatExactAmount(amt)}（平台总资金不变）`,
  });
  Storage.save();
  return { ok: true, request: req };
}

// ---- 开户（闸门在数据层） ----

export function canOpenMandateAccount(userId, agreementId) {
  const ag = mandateAgreements.find(a => a.id === agreementId);
  if (!ag) return { ok: false, error: '未登记委托协议，不能开户' };
  if (ag.userId !== userId) return { ok: false, error: '该协议不属于此客户' };
  if (ag.status !== 'active') return { ok: false, error: '协议未生效（草稿或已终止），不能开户' };
  if (!ag.licensedRepCE) return { ok: false, error: '协议缺少持牌代表 CE 编号，不能开户' };
  if (mandateAccounts.some(a => a.userId === userId && a.status !== MANDATE_ACCOUNT_STATUS.CLOSED)) {
    return { ok: false, error: '该客户已有委托账户' };
  }
  if (Number(mandateConfig.minInvestment) > 0 && Number(ag.fees?.minimumValue || 0) < Number(mandateConfig.minInvestment)) {
    return { ok: false, error: `协议最低投资额未达平台门槛 ${mandateConfig.minInvestment}` };
  }
  return { ok: true, agreement: ag };
}

function nextMandateAccountNo() {
  const max = mandateAccounts.reduce((m, a) => {
    const n = Number(String(a.no || '').replace(/^B/, ''));
    return Number.isFinite(n) ? Math.max(m, n) : m;
  }, 0);
  return `B${String(max + 1).padStart(5, '0')}`;
}

export function createMandateAccount({ userId, agreementId, managerName, custodian }, operator = '') {
  const gate = canOpenMandateAccount(userId, agreementId);
  if (!gate.ok) return gate;
  const ag = gate.agreement;
  const account = {
    id: `mb${Date.now()}`,
    no: nextMandateAccountNo(),
    userId,
    userName: ag.userName,
    agreementId,
    managerName: String(managerName || '').trim(),
    custodian: String(custodian || 'HighBlock Securities Limited').trim(),
    status: MANDATE_ACCOUNT_STATUS.PENDING,
    visibleInApp: false,
    authRequestedBy: operator || '运营后台',
    authReviewedBy: '',
    authReviewedAt: null,
    openedAt: formatNow(),
    createdBy: operator || '运营后台',
  };
  mandateAccounts.unshift(account);
  logAudit({
    operator: operator || '运营后台',
    category: 'mandate',
    action: 'create',
    target: account.userName,
    targetId: account.id,
    note: `开立委托账户 ${account.no}（协议 ${ag.no}），待合规复核授权后才在 APP 显示`,
  });
  Storage.save();
  return { ok: true, account };
}

// Maker-Checker：复核人不得是发起人。这条不写在 UI 上（UI 只是禁用按钮），写在数据层。
export function reviewMandateAccountAuth(accountId, { visibleInApp, reviewer }, operator = '') {
  const account = mandateAccounts.find(a => a.id === accountId);
  if (!account) return { ok: false, error: '账户不存在' };
  const checker = String(reviewer || '').trim();
  if (!checker) return { ok: false, error: '请填写复核人' };
  if (checker === account.authRequestedBy) return { ok: false, error: '复核人不能与发起人相同（Maker-Checker）' };
  if (account.status === MANDATE_ACCOUNT_STATUS.CLOSED) return { ok: false, error: '账户已关闭' };
  account.visibleInApp = !!visibleInApp;
  account.status = MANDATE_ACCOUNT_STATUS.ACTIVE;
  account.authReviewedBy = checker;
  account.authReviewedAt = formatNow();
  logAudit({
    operator: operator || checker,
    category: 'mandate',
    action: 'update',
    target: account.userName,
    targetId: account.id,
    note: `委托账户 ${account.no} ${account.visibleInApp ? '授权在 APP 显示' : '取消 APP 显示'}（复核人 ${checker}，发起人 ${account.authRequestedBy}）`,
  });
  Storage.save();
  return { ok: true, account };
}

// ---- 资金流水 ----

export function addMandateCashEntry({ accountId, type, currency, amount, note, refType = 'manual', refId = '', allowNegative = false }, operator = '') {
  const account = mandateAccounts.find(a => a.id === accountId);
  if (!account) return { ok: false, error: '账户不存在' };
  if (account.status === MANDATE_ACCOUNT_STATUS.CLOSED) return { ok: false, error: '账户已关闭，不能再记账' };
  if (!Object.values(MANDATE_LEDGER_TYPES).includes(type)) return { ok: false, error: '未知流水类型' };
  const cur = String(currency || '').toUpperCase();
  if (!CURRENCY_META[cur]) return { ok: false, error: '不支持的币种' };
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt === 0) return { ok: false, error: '金额需为非零数字' };
  // 出金/转出不允许把余额记成负数：流水是唯一事实源，负余额只能说明少记了一笔入金。
  // allowNegative 仅供「作废交易的冲正」与「协议费用扣减」使用——冲正必须发生，
  // 否则账会永久停在错误状态；这类负数在流水备注与审计里都会标明原因。
  if (amt < 0 && !allowNegative && getMandateCashBalance(accountId, cur) + amt < 0) {
    return { ok: false, error: `${cur} 余额不足（当前 ${getMandateCashBalance(accountId, cur)}）` };
  }
  const entry = {
    id: `cl${Date.now()}`,
    accountId,
    no: account.no,
    userId: account.userId,
    type,
    currency: cur,
    amount: Math.round(amt * 100) / 100,
    note: String(note || '').trim(),
    refType,
    refId,
    at: formatNow(),
    createdBy: operator || '运营后台',
  };
  cashLedger.unshift(entry);
  logAudit({
    operator: operator || '运营后台',
    category: 'mandate',
    action: 'update',
    target: account.userName,
    targetId: entry.id,
    note: `委托账户 ${account.no} ${MANDATE_LEDGER_LABELS[type] || type} ${cur} ${entry.amount}`,
  });
  Storage.save();
  return { ok: true, entry };
}

// ---- 外部申购（2026-11-25 RO 会议） ----

export function getMandateSubscriptions(accountId = null) {
  return mandateSubscriptions
    .filter(x => !accountId || x.accountId === accountId)
    .slice()
    .sort((a, b) => String(b.paidAt).localeCompare(String(a.paidAt)));
}

// 记录打款：钱当天离开委托账户。此时还不知道中签结果，所以只落一条 cash 腿。
export function recordMandateSubscription({
  accountId, symbol, name = '', broker = '', currency = 'HKD', amount, paidAt = '', remark = '',
} = {}, operator = '') {
  const account = mandateAccounts.find(a => a.id === accountId);
  if (!account) return { ok: false, error: '账户不存在' };
  const amt = Number(amount);
  if (!(amt > 0)) return { ok: false, error: '打款金额需大于 0' };
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return { ok: false, error: '请填写申购标的' };
  if (getMandateCashBalance(accountId, currency) + 1e-9 < amt) {
    return { ok: false, error: `${currency} 现金不足（需 ${formatExactAmount(amt)}）` };
  }
  const at = String(paidAt || '').trim() || formatNow();
  const sub = {
    id: `msub${Date.now()}`,
    accountId,
    no: account.no,
    userId: account.userId,
    symbol: sym,
    name: String(name || sym),
    broker: String(broker || '').trim(),
    currency,
    amount: amt,
    paidAt: at,
    status: MANDATE_SUBSCRIPTION_STATUS.PENDING,
    tradeId: '',
    fillQty: 0,
    fillPrice: 0,
    refundAmount: 0,
    refundedAt: '',
    remark: String(remark || '').trim(),
    createdBy: operator || '运营后台',
    createdAt: formatNow(),
  };
  mandateSubscriptions.unshift(sub);
  const booked = addMandateCashEntry({
    accountId,
    type: MANDATE_LEDGER_TYPES.SUBSCRIPTION_OUT,
    currency,
    amount: -amt,
    note: `申购打款 ${sub.symbol}${sub.broker ? `（${sub.broker}）` : ''}${sub.remark ? ` · ${sub.remark}` : ''}`,
    refType: 'subscription',
    refId: sub.id,
  }, operator);
  if (!booked.ok) { mandateSubscriptions.shift(); return booked; }
  logAudit({
    operator: operator || '运营后台', category: 'mandate', action: 'create',
    target: account.userName, targetId: sub.id,
    note: `申购打款 ${sub.symbol} ${currency} ${formatExactAmount(amt)}`,
  });
  Storage.save();
  return { ok: true, subscription: sub };
}

/* 登记结果：
   · 未中签 → 全额退回（subscription_refund）
   · 中签   → 生成一笔 settleMode='external' 的买入（走正常复核），余款立刻退回
   成交不在这一步扣现金——钱在打款日已经走了。 */
export function settleMandateSubscription(id, { result = 'filled', quantity = 0, price = 0, fxRate = 1, date = '' } = {}, operator = '') {
  const sub = mandateSubscriptions.find(x => x.id === id);
  if (!sub) return { ok: false, error: '申购记录不存在' };
  if (sub.status !== MANDATE_SUBSCRIPTION_STATUS.PENDING) return { ok: false, error: '该申购已登记结果' };
  const account = mandateAccounts.find(a => a.id === sub.accountId);
  if (!account) return { ok: false, error: '账户不存在' };

  if (result === 'refunded') {
    const booked = addMandateCashEntry({
      accountId: sub.accountId,
      type: MANDATE_LEDGER_TYPES.SUBSCRIPTION_REFUND,
      currency: sub.currency,
      amount: sub.amount,
      note: `申购退款 ${sub.symbol}（未中签）`,
      refType: 'subscription',
      refId: sub.id,
    }, operator);
    if (!booked.ok) return booked;
    sub.status = MANDATE_SUBSCRIPTION_STATUS.REFUNDED;
    sub.refundAmount = sub.amount;
    sub.refundedAt = formatNow();
    logAudit({ operator: operator || '运营后台', category: 'mandate', action: 'update', target: account.userName, targetId: sub.id, note: `申购退款 ${sub.symbol} ${formatExactAmount(sub.amount)}` });
    Storage.save();
    return { ok: true, subscription: sub };
  }

  const q = Number(quantity);
  const p = Number(price);
  const fx = Number(fxRate) || 1;
  if (!(q > 0) || !(p > 0)) return { ok: false, error: '中签数量与成交价需大于 0' };
  const cost = q * p;
  if (cost > sub.amount + 1e-6) return { ok: false, error: '成交金额超过打款金额' };
  const tradeDate = String(date || '').trim() || todayStr();
  const trade = {
    id: `mt${Date.now()}`,
    accountId: sub.accountId,
    no: account.no,
    userId: account.userId,
    symbol: sub.symbol,
    name: sub.name,
    side: 'buy',
    quantity: q,
    price: p,
    currency: sub.currency,
    fxRate: fx,
    fee: 0,
    tradeDate,
    settleDate: '',
    status: MANDATE_TRADE_STATUS.PENDING,
    settleMode: 'external',
    source: 'manual',
    remark: `外部申购成交（${sub.broker || '券商'}）`,
    createdBy: operator || '运营后台',
  };
  mandateTrades.unshift(trade);
  sub.status = MANDATE_SUBSCRIPTION_STATUS.FILLED;
  sub.tradeId = trade.id;
  sub.fillQty = q;
  sub.fillPrice = p;

  // 余款退回：打款 150,000、成交 141,600，差的 8,400 要回账，否则余额对不上
  const diff = Math.round((sub.amount - cost) * 100) / 100;
  if (diff > 0.005) {
    const booked = addMandateCashEntry({
      accountId: sub.accountId,
      type: MANDATE_LEDGER_TYPES.SUBSCRIPTION_REFUND,
      currency: sub.currency,
      amount: diff,
      note: `申购余款退回 ${sub.symbol}`,
      refType: 'subscription',
      refId: sub.id,
    }, operator);
    if (!booked.ok) {
      mandateTrades.shift();
      sub.status = MANDATE_SUBSCRIPTION_STATUS.PENDING;
      sub.tradeId = '';
      sub.fillQty = 0;
      sub.fillPrice = 0;
      return booked;
    }
    sub.refundAmount = diff;
    sub.refundedAt = formatNow();
  }
  logAudit({ operator: operator || '运营后台', category: 'mandate', action: 'create', target: account.userName, targetId: sub.id, note: `申购中签 ${sub.symbol} ${q} 股 @ ${p}，待复核生效` });
  Storage.save();
  return { ok: true, subscription: sub, trade };
}

// ---- 后台配置 ----

export function updateMandateConfig(patch = {}, operator = '') {
  const next = { ...mandateConfig, ...patch };
  const feeKeys = ['managementPct', 'inceptionPct', 'performancePct', 'hurdlePct'];
  for (const k of feeKeys) {
    const n = Number(next.fees?.[k]);
    if (!Number.isFinite(n) || n < 0 || n > 100) return { ok: false, error: '费率需在 0~100 之间（百分数）' };
  }
  const minValue = Number(next.fees?.minimumValue);
  if (!Number.isFinite(minValue) || minValue < 0) return { ok: false, error: '最低投资额需为不小于 0 的数字' };
  for (const k of ['singleCompanyPct', 'singleIssuerPct', 'borrowingPct']) {
    const n = Number(next.limits?.[k]);
    if (!Number.isFinite(n) || n < 0 || n > 100) return { ok: false, error: '投资限制需在 0~100 之间（百分数）' };
  }
  const minInv = Number(next.minInvestment);
  if (!Number.isFinite(minInv) || minInv < 0) return { ok: false, error: '开户门槛需为不小于 0 的数字' };
  Object.assign(mandateConfig, next);
  logAudit({ operator: operator || '系统管理员', category: 'config', action: 'update', target: '委托账户配置', targetId: '', note: '更新委托账户费率 / 投资限制 / 入口卡文案 / 邮件开关' });
  Storage.save();
  return { ok: true };
}

// ---- 协议档案 CRUD（后台） ----

// 协议条款的字段级变更摘要：生效后仍可更正录入错误，但每次保存必须留「改了什么」。
// 只记关键合同字段；备注/见证人等文字字段不逐字比对，避免审计被噪声淹没。
function agreementChanges(before, after) {
  const out = [];
  const feeLabels = { managementPct: '管理费', inceptionPct: '设立费', performancePct: '表现费', hurdlePct: '门槛', minimumValue: '最低投资额' };
  Object.entries(feeLabels).forEach(([k, label]) => {
    const a = Number(before?.fees?.[k] || 0);
    const b = Number(after?.fees?.[k] || 0);
    if (a !== b) out.push(`${label} ${a}→${b}`);
  });
  if (String(before?.signedAt || '') !== String(after?.signedAt || '')) out.push(`签署日 ${before?.signedAt || '—'}→${after?.signedAt || '—'}`);
  if (String(before?.effectiveAt || '') !== String(after?.effectiveAt || '')) out.push(`生效日 ${before?.effectiveAt || '—'}→${after?.effectiveAt || '—'}`);
  if (String(before?.licensedRepCE || '') !== String(after?.licensedRepCE || '')) out.push(`CE ${before?.licensedRepCE || '—'}→${after?.licensedRepCE || '—'}`);
  return out;
}

export function saveMandateAgreement(payload = {}, operator = '') {
  const editing = payload.id ? mandateAgreements.find(a => a.id === payload.id) : null;
  const base = editing ? { ...editing } : {
    id: `mag${Date.now()}`,
    // 2026-11-20：协议是线下签署后录入，系统里不存在「未签的草稿」。
    // 保存即生效；录入不完整由表单必填与 CE 闸门拦，不再用草稿态兜。
    status: 'active',
    terminatedAt: null,
    scanUrl: null,
    version: 'v1.0',
    createdAt: formatNow(),
    createdBy: operator || '合规后台',
  };
  // 新建时 payload.id 是 undefined（表单里的空串占位）——直接 spread 会把 base.id 覆盖成 undefined，
  // 记录落库后没有主键，快照恢复时被过滤掉、审计也拿不到 targetId。必须剔除该键。
  const { id: _payloadId, limits: _formLimits, ...rest } = payload;
  const next = {
    ...base,
    ...rest,
    no: String(payload.no || base.no || '').trim(),
    userName: String(payload.userName || base.userName || '').trim(),
    licensedRepCE: String(payload.licensedRepCE || '').trim(),
  };
  if (!next.no) return { ok: false, error: '请填写协议编号' };
  if (!next.userId) return { ok: false, error: '请选择客户' };
  if (!next.licensedRepCE) return { ok: false, error: '请填写持牌代表 CE 编号' };
  if (editing && editing.status === 'terminated') {
    return { ok: false, error: '已终止协议只读；如需变更请重新登记一份' };
  }
  if (!editing && !String(next.signedAt || '').trim()) {
    return { ok: false, error: '请填写客户签署日期（协议为线下签署后录入）' };
  }
  if (!String(next.effectiveAt || '').trim()) next.effectiveAt = next.signedAt;
  if (String(next.effectiveAt).slice(0, 10) > todayStr()) {
    return { ok: false, error: '生效日不能晚于今天（协议为线下签署后录入，保存即生效）' };
  }
  const otherActive = mandateAgreements.find(a => a.id !== next.id && a.userId === next.userId && a.status === 'active');
  if (otherActive) {
    return { ok: false, error: `该客户已有生效协议 ${otherActive.no}，请先终止后再登记` };
  }
  if (mandateAgreements.some(a => a.id !== next.id && a.no === next.no)) return { ok: false, error: '协议编号重复' };
  const changes = editing ? agreementChanges(editing, next) : [];
  if (editing) Object.assign(editing, next);
  else mandateAgreements.unshift(next);
  logAudit({
    operator: operator || '合规后台',
    category: 'mandate',
    action: editing ? 'update' : 'create',
    target: next.userName,
    targetId: next.id,
    note: editing
      ? `委托协议 ${next.no} 更新${changes.length ? `：${changes.join('；')}` : '（无合同字段变化）'}`
      : `委托协议 ${next.no} 登记并生效（CE ${next.licensedRepCE}）`,
  });
  Storage.save();
  return { ok: true, agreement: next };
}

export function setMandateAgreementStatus(id, status, terminatedAt = null, operator = '') {
  const ag = mandateAgreements.find(a => a.id === id);
  if (!ag) return { ok: false, error: '协议不存在' };
  // 2026-11-20：保存即生效，状态机只剩「生效 → 已终止」。
  // 保留 active 分支会让已终止协议被改回生效，而关联账户不会自动重开，两处状态打架。
  if (status !== 'terminated') return { ok: false, error: '协议保存即生效，只能终止' };
  ag.terminatedAt = terminatedAt || formatNow();
  // 协议终止 → 账户同步终止（协议是账户存在的法律依据）
  mandateAccounts.forEach(a => {
    if (a.agreementId === id && a.status !== MANDATE_ACCOUNT_STATUS.CLOSED) {
      a.status = MANDATE_ACCOUNT_STATUS.CLOSED;
      a.visibleInApp = false;
    }
  });
  ag.status = status;
  logAudit({ operator: operator || '合规后台', category: 'mandate', action: 'update', target: ag.userName, targetId: ag.id, note: `委托协议 ${ag.no} → ${status}` });
  Storage.save();
  return { ok: true, agreement: ag };
}

// ========== 委托账户（2026-11-13 批 1b：交易 / 估值 / 费用 / 常设授权 / 日结单） ==========
//
// 三条口径（协议 + RO 会议）：
//   ① 交易是持仓的唯一事实源：持仓数量与成本由 active 交易派生，不落独立持仓表。
//      作废交易必须回退持仓——派生模型天然满足，存表则必须手写回退，迟早漏一处。
//   ② 资金流水是余额的唯一事实源：交易复核生效时写一条 trade 流水（买入减、卖出增），
//      作废时写一条反向流水。两条都要留，不能「删掉原来那条」——删了就查不出发生过什么。
//   ③ 估值走留痕不阻断：价格天天变，逐笔复核会把运营淹掉；价格更新只记录 before/after + 操作人，
//      合规事后审计。持仓市值 = 数量 × 最新标记价 × 该标记的汇率。
//
// 公司行为（拆股/分红再投资）本批不做：股息按「已收」直接记 cashLedger 的 dividend 流水。

export const MANDATE_TRADE_STATUS = {
  PENDING: 'pending',   // 待复核（不进持仓、不进日结单）
  ACTIVE: 'active',     // 已复核生效
  REJECTED: 'rejected',
  VOID: 'void',         // 作废（保留原记录 + 反向流水）
};

export const MANDATE_TRADE_SIDES = { BUY: 'buy', SELL: 'sell' };

export const MANDATE_VALUATION_METHODS = {
  listed: '上市证券收盘价',
  'unlisted-cost': '非上市按成本',
  cis: '集体投资计划公布价',
  accrued: '费用按已收',
};

export const MANDATE_FEE_TYPES = {
  management: '管理费',
  inception: '设立费',
  performance: '表现费',
};

// 交易流水（持仓由它派生）
export const mandateTrades = [
  {
    id: 'mt1', accountId: 'mb1', no: 'B00001', userId: 'u1',
    tradeDate: '2026-11-06', settleDate: '2026-11-09',
    side: 'buy', assetClass: 'us-equity', symbol: 'AAPL', name: 'Apple Inc.',
    currency: 'USD', quantity: 10, price: 180, fee: 1, fxRate: 7.8,
    status: MANDATE_TRADE_STATUS.ACTIVE, adviceNo: 'ADV-2026-11-0001',
    createdBy: '王运营', reviewedBy: '李合规', reviewedAt: '2026-11-06 15:05:00',
    note: 'IPO 后建仓', correctionOf: '',
  },
  {
    id: 'mt2', accountId: 'mb1', no: 'B00001', userId: 'u1',
    tradeDate: '2026-11-10', settleDate: '2026-11-12',
    side: 'buy', assetClass: 'us-equity', symbol: 'NVDA', name: 'NVIDIA Corp.',
    currency: 'USD', quantity: 5, price: 120, fee: 1, fxRate: 7.82,
    status: MANDATE_TRADE_STATUS.ACTIVE, adviceNo: 'ADV-2026-11-0003',
    createdBy: '王运营', reviewedBy: '李合规', reviewedAt: '2026-11-10 15:05:00',
    note: '', correctionOf: '',
  },
  {
    id: 'mt3', accountId: 'mb1', no: 'B00001', userId: 'u1',
    tradeDate: '2026-11-13', settleDate: '2026-11-17',
    side: 'buy', assetClass: 'us-equity', symbol: 'MSFT', name: 'Microsoft Corp.',
    currency: 'USD', quantity: 3, price: 410, fee: 1, fxRate: 7.8,
    status: MANDATE_TRADE_STATUS.PENDING, adviceNo: '',
    createdBy: '王运营', reviewedBy: '', reviewedAt: null,
    note: '待合规复核', correctionOf: '',
  },
  // 第二类资产（2026-11-16）：未上市老股，按成本估值。
  // 意义是把「非上市按成本」这条估值分支放进演示：市值 = 成本 → 浮动收益恒为 0，
  // 卡片脚注随之失去统一口径，改为逐行标注（口径不一致的例外处理）。
  {
    id: 'mt4', accountId: 'mb1', no: 'B00001', userId: 'u1',
    tradeDate: '2026-11-07', settleDate: '2026-11-09',
    side: 'buy', assetClass: 'pre-ipo', symbol: 'SPACEX', name: 'SpaceX',
    currency: 'USD', quantity: 30, price: 120, fee: 0, fxRate: 7.8,
    status: MANDATE_TRADE_STATUS.ACTIVE, adviceNo: 'ADV-2026-11-0002',
    createdBy: '王运营', reviewedBy: '李合规', reviewedAt: '2026-11-07 15:05:00',
    note: '未上市股份受让（按成本估值）', correctionOf: '',
  },
  {
    id: 'mt5', accountId: 'mb1', no: 'B00001', userId: 'u1',
    tradeDate: '2026-11-05', settleDate: '2026-11-07',
    side: 'buy', assetClass: 'us-equity', symbol: 'TSLA', name: 'Tesla Inc.',
    currency: 'USD', quantity: 4, price: 240, fee: 1, fxRate: 7.8,
    status: MANDATE_TRADE_STATUS.ACTIVE, adviceNo: 'ADV-2026-11-0005',
    createdBy: '王运营', reviewedBy: '李合规', reviewedAt: '2026-11-14 15:05:00',
    // 已生效但**没有估值标记**：演示「未估值」分支（估值签的筛选与 badge 需要它）
    note: '', correctionOf: '',
  },
  // B00006 造数（2026-11-25）：外部申购成交——钱在打款日已划出，复核只加持仓不扣现金
  {
    id: 'mt6', accountId: 'mb6', no: 'B00006', userId: 'u21',
    tradeDate: '2026-11-21', settleDate: '2026-11-25',
    side: 'buy', assetClass: 'us-equity', symbol: 'CRWV', name: 'CoreWeave',
    currency: 'USD', quantity: 1200, price: 118, fee: 0, fxRate: 7.8,
    status: MANDATE_TRADE_STATUS.ACTIVE, adviceNo: 'ADV-2026-11-0006',
    settleMode: 'external', source: 'manual',
    createdBy: '王运营', reviewedBy: '李合规', reviewedAt: '2026-11-21 16:00:00',
    note: 'IPO 中签成交（华盛回执）', correctionOf: '',
  },
];

// 估值标记（只追加；最新一条 = 当前价）。不放进 holdings，因为 holdings 是派生视图。
// 估值标记是**标的级**事实，不是账户级（2026-11-19 修正）：
// 同一只 AAPL 在某日只有一个收盘价，与它被几个账户持有无关。按账户存价会造成
// ① 工作量随户数翻倍（100 户持腾讯 = 100 次录入）；② 同一标的在不同账户出现不同价，
// 月报市值对不上、审计无法解释。因此这里不存 accountId，持仓估值时按 symbol 查最新一条。
// 旧快照里带 accountId 的历史条目仍兼容：latestMandatePrice 只按 symbol 过滤，多条取最新。
export const mandatePriceMarks = [
  { id: 'mp1', symbol: 'AAPL', currency: 'USD', price: 185.5, fxRate: 7.8, method: 'listed', priceAt: '2026-11-12', updatedBy: '王财务', updatedAt: '2026-11-12 18:00:00' },
  { id: 'mp2', symbol: 'NVDA', currency: 'USD', price: 128.2, fxRate: 7.82, method: 'listed', priceAt: '2026-11-12', updatedBy: '王财务', updatedAt: '2026-11-12 18:00:00' },
  // 非上市按成本：价格即成本，市值 = 成本；口径与上市证券并列时逐行标注
  { id: 'mp3', symbol: 'SPACEX', currency: 'USD', price: 120, fxRate: 7.8, method: 'unlisted-cost', priceAt: '2026-11-12', updatedBy: '王财务', updatedAt: '2026-11-12 18:00:00' },
  // B00006 造数：CRWV 上市后按收盘价估值（2026-11-25）
  { id: 'mp6', symbol: 'CRWV', currency: 'USD', price: 122, fxRate: 7.8, method: 'listed', priceAt: '2026-11-24', updatedBy: '王财务', updatedAt: '2026-11-24 18:00:00' },
];

// 费用行（协议 12：三类费均从组合扣减，金额手录）
export const mandateFees = [
  {
    id: 'mf1', accountId: 'mb1', no: 'B00001', userId: 'u1',
    period: '2026-11', type: 'management', amount: 1200, currency: 'HKD',
    status: 'approved', note: '2026-11 管理费',
    createdBy: '王财务', reviewedBy: '李合规', reviewedAt: '2026-11-06 09:00:00',
    ledgerId: 'cl2',
  },
];

// 常设授权（协议 14.2，与投资授权分离）：只登记范围与有效期，资金划转动作在批 2 接
export const mandateStandingAuth = [
  {
    id: 'msa1', accountId: 'mb1', userId: 'u1',
    scope: ['transfer'], grantedAt: '2026-11-05', expiresAt: '2027-11-04',
    fileRef: '常设授权书_2026-11-05.pdf', status: 'active',
    createdBy: '李合规', createdAt: '2026-11-05 10:40:00',
  },
];

// 日结单不再落库（2026-11-25）：它是「按结算日回算」的视图，存快照反而会与流水脱节——
// 补录一笔成交后，快照仍停在旧数，客户手里的单和系统里的账对不上，且无从判断谁对。
// 权威凭证由月结单 / 委托月报承担（出具即冻结），日结单只做当日查看。

// 委托月报出具记录（2026-11-20）：协议 11.3 的「出具」是独立实体。
// 月报数据由日结单派生，但「谁在何时把哪一版出具给客户」必须冻结——
// 之后日结重生成或补录，不得改写已出具的月报。
export const mandateReports = [];

// 月结单出具记录（2026-11-25）：日结改为回算视图之后，月结是唯一冻结的全账户凭证。
// 追加型状态：旧快照缺这个键时保留默认空表，不升 STATE_VERSION。
export const monthlyStatements = [];

// ---- 估值与持仓派生 ----

// 标的级取价：同 symbol 取最新一条（旧快照里带 accountId 的条目也走这条路，天然兼容）。
export function latestMandatePrice(symbol) {
  return mandatePriceMarks
    .filter(m => m.symbol === symbol)
    .sort((a, b) => String(b.priceAt || b.updatedAt || '').localeCompare(String(a.priceAt || a.updatedAt || '')))[0] || null;
}

// ---- 单据取数（2026-11-20）：按日回算，禁止用当前持仓冒充历史 ----
// 结单的期初/期末必须是「那一天的事实」：现金按流水时间戳累加，持仓按成交日累加。
// 估值价只认「该日或之前」的标记价；没有标记时按成本计，绝不借用未来价格。

// 该客户全部未关闭委托账户（单据聚合用；APP 单账户视图仍走 getMandateAccountForUser）
export function getMandateAccountsForUser(userId) {
  return mandateAccounts.filter(a => a.userId === userId && a.status !== MANDATE_ACCOUNT_STATUS.CLOSED);
}

// 截至某日的标记价：只认 priceAt <= date。没有就返回 null（调用方按成本计），
// 不能回退「最新一条」——那会让 10 月的结单用上 11 月才录的价格。
export function latestMandatePriceAsOf(symbol, date) {
  const d = String(date || '').slice(0, 10);
  return mandatePriceMarks
    .filter(m => m.symbol === symbol && String(m.priceAt || '').slice(0, 10) <= d)
    .sort((a, b) => String(b.priceAt || '').localeCompare(String(a.priceAt || '')))[0] || null;
}

function mandateCashAsOf(accountId, date, exclusive = false) {
  const d = String(date || '').slice(0, 10);
  const map = new Map();
  cashLedger
    .filter(e => e.accountId === accountId)
    .filter(e => {
      const at = String(e.at || '').slice(0, 10);
      return exclusive ? at < d : at <= d;
    })
    .forEach(e => map.set(e.currency, (map.get(e.currency) || 0) + Number(e.amount || 0)));
  return Array.from(map, ([currency, balance]) => ({
    currency, balance, balanceHKD: convertToHKD(balance, currency),
  }));
}

function mandatePositionsAsOf(accountId, date, exclusive = false) {
  const d = String(date || '').slice(0, 10);
  const map = new Map();
  mandateTrades
    .filter(t => t.accountId === accountId && t.status === MANDATE_TRADE_STATUS.ACTIVE)
    .filter(t => {
      const td = String(t.tradeDate || '').slice(0, 10);
      return exclusive ? td < d : td <= d;
    })
    .slice()
    .sort((a, b) => String(a.tradeDate).localeCompare(String(b.tradeDate)) || String(a.id).localeCompare(String(b.id)))
    .forEach(t => {
      const row = map.get(t.symbol) || {
        symbol: t.symbol, name: t.name, currency: t.currency, quantity: 0, buyQty: 0, buyCostHKD: 0, buyCostNative: 0,
      };
      const q = Number(t.quantity) || 0;
      if (t.side === 'buy') {
        row.quantity += q;
        row.buyQty += q;
        // 成本含买入费用——与 deriveMandatePositions 同口径，否则同一持仓在
        // 日结单（按成本估）与月结单里会差一个手续费（2026-11-20 实测差 7.80）
        row.buyCostHKD += q * (Number(t.price) || 0) * (Number(t.fxRate) || 1)
          + (Number(t.fee) || 0) * (Number(t.fxRate) || 1);
        row.buyCostNative += q * (Number(t.price) || 0) + (Number(t.fee) || 0);
      } else {
        row.quantity -= q;
      }
      if (t.name) row.name = t.name;
      if (t.currency) row.currency = t.currency;
      map.set(t.symbol, row);
    });
  return Array.from(map.values())
    .filter(r => r.quantity > 1e-9)
    .map(r => {
      const mark = latestMandatePriceAsOf(r.symbol, d);
      const price = mark ? Number(mark.price) : null;
      const fxRate = mark ? Number(mark.fxRate) || 1 : 1;
      const avgCostHKD = r.buyQty > 0 ? r.buyCostHKD / r.buyQty : 0;
      // 原币平均买入价（含买入费用）：RO 会议要求持仓能对上长桥给的平均价
      const avgCost = r.buyQty > 0 ? r.buyCostNative / r.buyQty : 0;
      const marketValueHKD = price != null ? r.quantity * price * fxRate : r.quantity * avgCostHKD;
      return {
        symbol: r.symbol, name: r.name, currency: r.currency,
        quantity: r.quantity, price, fxRate, priceAt: mark?.priceAt || '', method: mark?.method || '',
        valued: price != null, marketValueHKD, avgCost, avgCostHKD,
      };
    })
    .sort((a, b) => a.symbol.localeCompare(b.symbol));
}

// 期间现金变动：只取落账日在区间内的流水。kind 交给页面用 t() 拼文案，
// 数据层不拼中文（否则英文界面永远是中文）。
function mandateFlowsBetween(accountId, from, to) {
  const f = String(from || '').slice(0, 10);
  const eEnd = String(to || '').slice(0, 10);
  return cashLedger
    .filter(e => e.accountId === accountId)
    .filter(e => {
      const at = String(e.at || '').slice(0, 10);
      return at >= f && at <= eEnd;
    })
    .map(e => {
      const trade = e.refType === 'trade' ? mandateTrades.find(x => x.id === e.refId) : null;
      const fee = e.refType === 'fee' ? mandateFees.find(x => x.id === e.refId) : null;
      const kind = trade
        ? (trade.side === 'sell' ? 'trade-sell' : 'trade-buy')
        : fee ? 'fee'
          : e.type === MANDATE_LEDGER_TYPES.TRANSFER_IN ? 'transfer-in'
            : e.type === MANDATE_LEDGER_TYPES.TRANSFER_OUT ? 'transfer-out'
              : e.type;
      return {
        id: e.id, at: e.at, kind,
        currency: e.currency, amount: Number(e.amount) || 0,
        amountHKD: convertToHKD(Number(e.amount) || 0, e.currency),
        symbol: trade?.symbol || '', quantity: trade?.quantity || 0, side: trade?.side || '',
        feeType: fee?.type || '', feePeriod: fee?.period || '',
      };
    })
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

// 截至某日的委托组合（日结单历史种子用）：现金与持仓都按时间戳回算，
// 估值只认该日或之前的标记价。与「今天的组合」同形，方便日结单复用同一套渲染。
function mandatePortfolioAsOf(accountId, date) {
  const positions = mandatePositionsAsOf(accountId, date).map(p => ({
    ...p,
    price: p.price == null ? 0 : p.price,
    valuationMethod: p.method || 'listed',
  }));
  const cash = mandateCashAsOf(accountId, date);
  const cashHKD = cash.reduce((s, c) => s + Number(c.balanceHKD || 0), 0);
  const marketValueHKD = positions.reduce((s, p) => s + Number(p.marketValueHKD || 0), 0);
  return { positions, cash, cashHKD, marketValueHKD, totalHKD: cashHKD + marketValueHKD };
}

// 派生持仓（含已清仓的符号，用于累计已实现收益）。不导出为状态，每次现算。
export function deriveMandatePositions(accountId) {
  const map = new Map();
  mandateTrades
    .filter(t => t.accountId === accountId && t.status === MANDATE_TRADE_STATUS.ACTIVE)
    .slice()
    .sort((a, b) => String(a.tradeDate).localeCompare(String(b.tradeDate)) || String(a.id).localeCompare(String(b.id)))
    .forEach(t => {
      const key = t.symbol;
      const h = map.get(key) || {
        symbol: t.symbol, name: t.name, assetClass: t.assetClass, currency: t.currency,
        quantity: 0, costHKD: 0, realizedHKD: 0, tradeCount: 0,
      };
      const fx = Number(t.fxRate) || 1;
      const qty = Number(t.quantity) || 0;
      const grossHKD = qty * (Number(t.price) || 0) * fx;
      const feeHKD = (Number(t.fee) || 0) * fx;
      if (t.side === MANDATE_TRADE_SIDES.BUY) {
        h.quantity += qty;
        h.costHKD += grossHKD + feeHKD;
      } else {
        const avgCost = h.quantity > 0 ? h.costHKD / h.quantity : 0;
        const sold = Math.min(qty, h.quantity);
        // 卖出不改每股成本口径：已实现 =（成交价 − 卖出前均价）× 数量 − 费用
        h.realizedHKD += (Number(t.price) * fx - avgCost) * sold - feeHKD;
        h.costHKD -= avgCost * sold;
        h.quantity -= sold;
      }
      h.tradeCount += 1;
      map.set(key, h);
    });
  return Array.from(map.values());
}

export function getMandateHoldings(accountId) {
  return deriveMandatePositions(accountId)
    .filter(h => h.quantity > 1e-9)
    .map(h => {
      const mark = latestMandatePrice(h.symbol);
      const price = mark ? Number(mark.price) : 0;
      const fxRate = mark ? Number(mark.fxRate) || 1 : 1;
      const valued = !!mark && mark.price != null;
      // 未估值按成本计（与非上市「按成本估值」同款保守口径）：
      // 价格缺失时用 0 算市值会让持仓凭空显示 -100% 浮亏，那是数据缺口被读成亏损。
      const marketValueHKD = valued ? h.quantity * price * fxRate : h.costHKD;
      return {
        ...h,
        price,
        fxRate,
        valued,
        priceAt: mark?.priceAt || '',
        valuationMethod: mark?.method || 'listed',
        marketValueHKD,
        unrealizedHKD: marketValueHKD - h.costHKD,
        pnlPct: h.costHKD > 0 ? ((marketValueHKD - h.costHKD) / h.costHKD) * 100 : 0,
      };
    });
}

// 估值看板：全账户持仓去重 → 一只标的一行，跨账户共用一条价格。
// 「未估值」的标的也在表内（price=null）——运营要看到「哪只还没标价」，而不是它消失。
// 覆盖账户数让改价前就知道影响范围：改一次 AAPL，B00001 与 B00002 同时生效。
export function getMandateValuationBoard() {
  const map = new Map();
  mandateAccounts
    .filter(a => a.status !== MANDATE_ACCOUNT_STATUS.CLOSED)
    .forEach(a => {
      deriveMandatePositions(a.id)
        .filter(h => h.quantity > 1e-9)
        .forEach(h => {
          const row = map.get(h.symbol) || {
            symbol: h.symbol, name: h.name, currency: h.currency, totalQty: 0, accounts: [],
          };
          row.totalQty += h.quantity;
          if (!row.accounts.includes(a.no)) row.accounts.push(a.no);
          map.set(h.symbol, row);
        });
    });
  return Array.from(map.values()).map(row => {
    const mark = latestMandatePrice(row.symbol);
    const price = mark ? Number(mark.price) : null;
    const fxRate = mark ? Number(mark.fxRate) || 1 : null;
    return {
      ...row,
      price,
      fxRate,
      priceAt: mark?.priceAt || '',
      method: mark?.method || '',
      updatedBy: mark?.updatedBy || '',
      marketValueHKD: mark ? row.totalQty * price * fxRate : 0,
      valued: !!mark && mark.price != null,
    };
  }).sort((a, b) => a.symbol.localeCompare(b.symbol));
}

export function getMandatePortfolio(accountId) {
  const positions = getMandateHoldings(accountId);
  const all = deriveMandatePositions(accountId);
  const cash = getMandateCashByCurrency(accountId).map(c => ({
    ...c,
    balanceHKD: convertToHKD(c.balance, c.currency),
  }));
  const cashHKD = cash.reduce((s, c) => s + c.balanceHKD, 0);
  const marketValueHKD = positions.reduce((s, p) => s + p.marketValueHKD, 0);
  const costHKD = positions.reduce((s, p) => s + p.costHKD, 0);
  const realizedHKD = all.reduce((s, p) => s + p.realizedHKD, 0);
  const unrealizedHKD = marketValueHKD - costHKD;
  return {
    positions,
    cash,
    cashHKD,
    marketValueHKD,
    costHKD,
    realizedHKD,
    unrealizedHKD,
    pnlHKD: unrealizedHKD + realizedHKD,
    // 百分比必须与金额同源（2026-11-16 修）：此前只算未实现，卖出后有已实现收益时
    // 同一行会出现「金额含已实现、百分比不含」的两种口径
    pnlPct: costHKD > 0 ? ((unrealizedHKD + realizedHKD) / costHKD) * 100 : 0,
    totalHKD: cashHKD + marketValueHKD,
  };
}

// APP 侧单一读取入口：state = none（无协议）/ signed（已签约未授权）/ active（已授权可见）
export function getMandateSummaryForUser(userId = currentUser.id) {
  const agreement = getMandateAgreementForUser(userId);
  const account = getMandateAccountForUser(userId);
  if (!account) {
    return { state: agreement ? 'signed' : 'none', account: null, agreement, portfolio: null };
  }
  return { state: 'active', account, agreement, portfolio: getMandatePortfolio(account.id) };
}

// ---- 投资限制软校验（附录 A；超限提示 + 留痕，不阻断） ----

export function checkMandateLimits(accountId, candidate = {}) {
  const account = mandateAccounts.find(a => a.id === accountId);
  const agreement = mandateAgreements.find(a => a.id === account?.agreementId);
  const limits = {
    ...mandateConfig.limits,
    ...(agreement?.strategy?.limits || {}),
  };
  const warnings = [];
  const portfolio = getMandatePortfolio(accountId);
  const fx = Number(candidate.fxRate) || 1;
  const qty = Number(candidate.quantity) || 0;
  const price = Number(candidate.price) || 0;
  const side = candidate.side;
  const same = portfolio.positions.find(p => p.symbol === candidate.symbol);
  const sameQty = Math.max(0, (same?.quantity || 0) + (side === MANDATE_TRADE_SIDES.BUY ? qty : -qty));
  const sameValue = sameQty * (price || same?.price || 0) * (fx || same?.fxRate || 1);
  const totalAfter = portfolio.totalHKD;
  if (Number(limits.singleCompanyPct) > 0 && totalAfter > 0 && sameValue / totalAfter * 100 > Number(limits.singleCompanyPct)) {
    warnings.push(`单一公司占比 ${(sameValue / totalAfter * 100).toFixed(1)}% 超过协议上限 ${limits.singleCompanyPct}%`);
  }
  if (Number(limits.singleIssuerPct) > 0 && totalAfter > 0 && sameValue / totalAfter * 100 > Number(limits.singleIssuerPct)) {
    warnings.push(`单一发行人占比超过协议上限 ${limits.singleIssuerPct}%`);
  }
  // 借贷/杠杆本批无融资功能：出现「借贷上限 0」而交易为买入时只提示一次，不当作错误
  if (Number(limits.borrowingPct) === 0 && side === MANDATE_TRADE_SIDES.BUY && portfolio.cashHKD < qty * price * fx) {
    warnings.push('现金不足，该笔买入将动用融资（协议借贷上限为 0）');
  }
  return warnings;
}

// ---- 交易 ----

export function createMandateTrade(payload = {}, operator = '') {
  const account = mandateAccounts.find(a => a.id === payload.accountId);
  if (!account) return { ok: false, error: '账户不存在' };
  if (account.status === MANDATE_ACCOUNT_STATUS.CLOSED) return { ok: false, error: '账户已关闭' };
  if (!['buy', 'sell'].includes(payload.side)) return { ok: false, error: '请选择交易方向' };
  if (!String(payload.symbol || '').trim()) return { ok: false, error: '请填写证券代码' };
  if (!String(payload.name || '').trim()) return { ok: false, error: '请填写证券名称' };
  const quantity = Number(payload.quantity);
  const price = Number(payload.price);
  const fee = Number(payload.fee || 0);
  const fxRate = Number(payload.fxRate);
  if (!Number.isFinite(quantity) || quantity <= 0) return { ok: false, error: '数量需大于 0' };
  if (!Number.isFinite(price) || price <= 0) return { ok: false, error: '成交价需大于 0' };
  if (!Number.isFinite(fee) || fee < 0) return { ok: false, error: '费用需为不小于 0 的数字' };
  if (!Number.isFinite(fxRate) || fxRate <= 0) return { ok: false, error: '成交日汇率需大于 0（折算 HKD 的唯一依据）' };
  if (!payload.tradeDate) return { ok: false, error: '请填写交易日' };
  if (!CURRENCY_META[String(payload.currency || '').toUpperCase()]) return { ok: false, error: '不支持的币种' };
  if (payload.side === 'sell') {
    const held = getMandateHoldings(account.id).find(h => h.symbol === payload.symbol);
    if (!held || held.quantity + 1e-9 < quantity) {
      return { ok: false, error: `可卖数量不足（当前持有 ${held?.quantity || 0} 股）` };
    }
  }
  const warnings = checkMandateLimits(account.id, { ...payload, fxRate, quantity, price });
  const trade = {
    id: `mt${Date.now()}`,
    accountId: account.id,
    no: account.no,
    userId: account.userId,
    tradeDate: String(payload.tradeDate),
    settleDate: String(payload.settleDate || ''),
    side: payload.side,
    assetClass: String(payload.assetClass || 'us-equity'),
    symbol: String(payload.symbol).trim().toUpperCase(),
    name: String(payload.name).trim(),
    currency: String(payload.currency || 'USD').toUpperCase(),
    quantity,
    price,
    fee,
    fxRate,
    status: MANDATE_TRADE_STATUS.PENDING,
    createdBy: operator || '运营后台',
    reviewedBy: '',
    reviewedAt: null,
    note: String(payload.note || '').trim(),
    correctionOf: String(payload.correctionOf || ''),
    limitWarnings: warnings,
  };
  mandateTrades.unshift(trade);
  logAudit({
    operator: operator || '运营后台',
    category: 'mandate',
    action: 'create',
    target: account.userName,
    targetId: trade.id,
    note: `委托交易录入 ${trade.side === 'buy' ? '买入' : '卖出'} ${trade.symbol} ${trade.quantity} 股 @ ${trade.price} ${trade.currency}${warnings.length ? `；超限提示：${warnings.join('；')}` : ''}`,
  });
  Storage.save();
  return { ok: true, trade, warnings };
}

export function reviewMandateTrade(id, { decision = 'approve', reviewer = '', reason = '' } = {}, operator = '') {
  const trade = mandateTrades.find(t => t.id === id);
  if (!trade) return { ok: false, error: '交易不存在' };
  if (trade.status !== MANDATE_TRADE_STATUS.PENDING) return { ok: false, error: '仅待复核交易可处理' };
  const checker = String(reviewer || '').trim();
  if (!checker) return { ok: false, error: '请填写复核人' };
  if (checker === trade.createdBy) return { ok: false, error: '复核人不能与录入人相同（Maker-Checker）' };
  const account = mandateAccounts.find(a => a.id === trade.accountId);
  if (!account) return { ok: false, error: '账户不存在' };

  if (decision === 'reject') {
    trade.status = MANDATE_TRADE_STATUS.REJECTED;
    trade.reviewedBy = checker;
    trade.reviewedAt = formatNow();
    trade.rejectReason = String(reason || '').trim() || '未说明原因';
    logAudit({ operator: operator || checker, category: 'mandate', action: 'reject', target: account.userName, targetId: trade.id, note: `委托交易驳回：${trade.rejectReason}` });
    Storage.save();
    return { ok: true, trade };
  }

  // 生效前复核持仓：录入后可能已有其它卖出把可卖数量用掉了
  if (trade.side === 'sell') {
    const held = getMandateHoldings(account.id).find(h => h.symbol === trade.symbol);
    if (!held || held.quantity + 1e-9 < trade.quantity) {
      return { ok: false, error: `可卖数量不足（当前持有 ${held?.quantity || 0} 股），请驳回后重录` };
    }
  }
  const grossHKD = trade.quantity * trade.price * trade.fxRate;
  const feeHKD = (Number(trade.fee) || 0) * trade.fxRate;
  const delta = trade.side === 'buy' ? -(grossHKD + feeHKD) : grossHKD - feeHKD;
  // 外部申购成交（settleMode='external'）：钱在打款日已离开委托账户，
  // 这里只加持仓，不再扣一次现金，也不做余额校验（2026-11-25 RO 会议口径）。
  const externalSettle = trade.settleMode === 'external';
  let booked = { ok: true, entry: null };
  if (!externalSettle) {
    if (delta < 0 && getMandateCashBalance(account.id, 'HKD') + delta < 0) {
      return { ok: false, error: `委托账户可用资金不足（需 HK$${Math.abs(delta).toFixed(2)}），请先入金或驳回` };
    }
    booked = addMandateCashEntry({
      accountId: account.id,
      type: MANDATE_LEDGER_TYPES.TRADE,
      currency: 'HKD',
      amount: Math.round(delta * 100) / 100,
      note: `${trade.side === 'buy' ? '买入' : '卖出'} ${trade.symbol} ${trade.quantity} 股 @ ${trade.price} ${trade.currency}（含费 ${trade.fee}，汇率 ${trade.fxRate}）${trade.correctionOf ? ' · 更正重录' : ''}`,
      refType: 'trade',
      refId: trade.id,
    }, operator || checker);
    if (!booked.ok) return booked;
  }

  trade.status = MANDATE_TRADE_STATUS.ACTIVE;
  trade.reviewedBy = checker;
  trade.reviewedAt = formatNow();
  trade.ledgerId = booked.entry ? booked.entry.id : '';
  // 成交通知邮件（协议 11.2）：复核生效后才发——录入值可能被驳回，提前发等于通知一个不存在的事实
  if (mandateConfig.adviceEmail) {
    trade.adviceMail = {
      at: formatNow(),
      to: currentUser.email || '',
      status: 'queued',
      template: 'mandate-advice',
    };
  }
  logAudit({
    operator: operator || checker,
    category: 'mandate',
    action: 'approve',
    target: account.userName,
    targetId: trade.id,
    note: `委托交易生效：${trade.symbol} ${trade.quantity} 股，资金变动 HK$${delta.toFixed(2)}${trade.adviceMail ? '；成交通知邮件已排队' : ''}`,
  });
  Storage.save();
  return { ok: true, trade };
}

// 作废：active → void，并写一条反向流水（不删原流水，审计要看到「发生过什么」）
export function voidMandateTrade(id, { reason = '', reviewer = '' } = {}, operator = '') {
  const trade = mandateTrades.find(t => t.id === id);
  if (!trade) return { ok: false, error: '交易不存在' };
  if (trade.status !== MANDATE_TRADE_STATUS.ACTIVE) return { ok: false, error: '仅已生效交易可作废' };
  const checker = String(reviewer || '').trim();
  if (!checker) return { ok: false, error: '请填写复核人' };
  if (checker === trade.createdBy) return { ok: false, error: '复核人不能与录入人相同（Maker-Checker）' };
  const account = mandateAccounts.find(a => a.id === trade.accountId);
  const grossHKD = trade.quantity * trade.price * trade.fxRate;
  const feeHKD = (Number(trade.fee) || 0) * trade.fxRate;
  const original = trade.side === 'buy' ? -(grossHKD + feeHKD) : grossHKD - feeHKD;
  // 外部申购成交（打款时已划出）没有现金腿可冲，作废只回撤持仓
  if (trade.settleMode === 'external') {
    trade.status = MANDATE_TRADE_STATUS.VOID;
    trade.voidReason = String(reason || '').trim() || '未说明原因';
    trade.voidedBy = checker;
    trade.voidedAt = formatNow();
    logAudit({ operator: operator || checker, category: 'mandate', action: 'update', target: account.userName, targetId: trade.id, note: `外部申购成交作废：${trade.symbol}（不冲现金，打款腿保留）` });
    Storage.save();
    return { ok: true, trade };
  }
  const booked = addMandateCashEntry({
    accountId: account.id,
    type: MANDATE_LEDGER_TYPES.TRADE,
    currency: 'HKD',
    amount: Math.round(-original * 100) / 100,
    note: `作废冲正：${trade.symbol} ${trade.quantity} 股 · ${String(reason || '').trim() || '未说明原因'}`,
    refType: 'trade-void',
    refId: trade.id,
    allowNegative: true,
  }, operator || checker);
  if (!booked.ok) return booked;
  trade.status = MANDATE_TRADE_STATUS.VOID;
  trade.voidedAt = formatNow();
  trade.voidedBy = checker;
  trade.voidReason = String(reason || '').trim();
  trade.voidLedgerId = booked.entry.id;
  logAudit({ operator: operator || checker, category: 'mandate', action: 'update', target: account?.userName || '', targetId: trade.id, note: `委托交易作废并冲正：${trade.voidReason || '未说明原因'}` });
  Storage.save();
  return { ok: true, trade };
}

// ---- 估值更新（留痕不阻断） ----

// 标的级更新：不绑定账户。校验「至少一个未关闭账户持有该标的」，避免给不存在的标的白记一条价。
export function updateMandatePrice({ symbol, price, fxRate, priceAt, method = 'listed' }, operator = '') {
  const board = getMandateValuationBoard();
  const held = board.find(h => h.symbol === symbol);
  if (!held) return { ok: false, error: '没有任何委托账户持有此标的' };
  const p = Number(price);
  const fx = Number(fxRate);
  if (!Number.isFinite(p) || p < 0) return { ok: false, error: '价格需为不小于 0 的数字' };
  if (!Number.isFinite(fx) || fx <= 0) return { ok: false, error: '汇率需大于 0' };
  const before = latestMandatePrice(symbol);
  const mark = {
    id: `mp${Date.now()}`,
    symbol: held.symbol, currency: held.currency,
    price: p, fxRate: fx, method, priceAt: priceAt || new Date().toISOString().slice(0, 10),
    updatedBy: operator || '财务后台', updatedAt: formatNow(),
  };
  mandatePriceMarks.unshift(mark);
  logAudit({
    operator: operator || '财务后台',
    category: 'mandate',
    action: 'update',
    target: held.symbol,
    targetId: mark.id,
    note: `估值更新 ${held.symbol}：${before ? before.price : '—'} → ${p}（汇率 ${fx}，${mark.priceAt}，覆盖 ${held.accounts.join(' / ')}）`,
  });
  Storage.save();
  return { ok: true, mark };
}

// ---- 费用 ----

export function createMandateFee(payload = {}, operator = '') {
  const account = mandateAccounts.find(a => a.id === payload.accountId);
  if (!account) return { ok: false, error: '账户不存在' };
  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: '金额需大于 0' };
  if (!MANDATE_FEE_TYPES[payload.type]) return { ok: false, error: '请选择费用类型' };
  if (!/^\d{4}-\d{2}$/.test(String(payload.period || ''))) return { ok: false, error: '期间格式为 YYYY-MM' };
  const fee = {
    id: `mf${Date.now()}`,
    accountId: account.id, no: account.no, userId: account.userId,
    period: payload.period, type: payload.type, amount, currency: String(payload.currency || 'HKD').toUpperCase(),
    status: 'pending', note: String(payload.note || '').trim(),
    createdBy: operator || '财务后台', reviewedBy: '', reviewedAt: null, ledgerId: '',
  };
  mandateFees.unshift(fee);
  logAudit({ operator: operator || '财务后台', category: 'mandate', action: 'create', target: account.userName, targetId: fee.id, note: `费用录入 ${MANDATE_FEE_TYPES[fee.type]} ${fee.currency} ${fee.amount}（${fee.period}）` });
  Storage.save();
  return { ok: true, fee };
}

export function reviewMandateFee(id, { decision = 'approve', reviewer = '' } = {}, operator = '') {
  const fee = mandateFees.find(f => f.id === id);
  if (!fee) return { ok: false, error: '费用行不存在' };
  if (fee.status !== 'pending') return { ok: false, error: '该费用行已处理' };
  const checker = String(reviewer || '').trim();
  if (!checker) return { ok: false, error: '请填写复核人' };
  if (checker === fee.createdBy) return { ok: false, error: '复核人不能与录入人相同（Maker-Checker）' };
  const account = mandateAccounts.find(a => a.id === fee.accountId);
  if (decision === 'reject') {
    fee.status = 'rejected';
    fee.reviewedBy = checker;
    fee.reviewedAt = formatNow();
    logAudit({ operator: operator || checker, category: 'mandate', action: 'reject', target: account?.userName || '', targetId: fee.id, note: `费用行驳回：${fee.id}` });
    Storage.save();
    return { ok: true, fee };
  }
  // 费用从组合扣减：允许负余额（协议义务不能因为现金刚好不够就不扣）
  const booked = addMandateCashEntry({
    accountId: fee.accountId,
    type: MANDATE_LEDGER_TYPES.FEE,
    currency: fee.currency,
    amount: -Math.abs(fee.amount),
    note: `${MANDATE_FEE_TYPES[fee.type]} ${fee.period}`,
    refType: 'fee',
    refId: fee.id,
    allowNegative: true,
  }, operator || checker);
  if (!booked.ok) return booked;
  fee.status = 'approved';
  fee.reviewedBy = checker;
  fee.reviewedAt = formatNow();
  fee.ledgerId = booked.entry.id;
  logAudit({ operator: operator || checker, category: 'mandate', action: 'approve', target: account?.userName || '', targetId: fee.id, note: `费用生效并从组合扣减：${MANDATE_FEE_TYPES[fee.type]} ${fee.currency} ${fee.amount}` });
  Storage.save();
  return { ok: true, fee };
}

// ---- 常设授权 ----

export function getStandingAuthOf(accountId) {
  return mandateStandingAuth.filter(a => a.accountId === accountId && a.status === 'active');
}

export function createStandingAuth({ accountId, scope = [], grantedAt, expiresAt, fileRef = '' } = {}, operator = '') {
  const account = mandateAccounts.find(a => a.id === accountId);
  if (!account) return { ok: false, error: '账户不存在' };
  const valid = ['transfer', 'repledge', 'lending'];
  const scopes = (Array.isArray(scope) ? scope : []).filter(s => valid.includes(s));
  if (!scopes.length) return { ok: false, error: '请至少选择一项授权范围' };
  if (!expiresAt) return { ok: false, error: '请填写授权到期日' };
  const auth = {
    id: `msa${Date.now()}`, accountId, userId: account.userId,
    scope: scopes, grantedAt: grantedAt || new Date().toISOString().slice(0, 10),
    expiresAt, fileRef: String(fileRef || '').trim(), status: 'active',
    createdBy: operator || '合规后台', createdAt: formatNow(),
  };
  mandateStandingAuth.unshift(auth);
  logAudit({ operator: operator || '合规后台', category: 'mandate', action: 'create', target: account.userName, targetId: auth.id, note: `常设授权登记：${scopes.join('/')} · 至 ${expiresAt}` });
  Storage.save();
  return { ok: true, auth };
}

export function revokeStandingAuth(id, operator = '') {
  const auth = mandateStandingAuth.find(a => a.id === id);
  if (!auth) return { ok: false, error: '授权不存在' };
  auth.status = 'revoked';
  auth.revokedAt = formatNow();
  logAudit({ operator: operator || '合规后台', category: 'mandate', action: 'update', target: auth.userId, targetId: auth.id, note: '常设授权撤销' });
  Storage.save();
  return { ok: true, auth };
}

// ---- 日结单（三类账户） ----

const todayStr = () => {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function buildDailyStatement(userId = currentUser.id, date = todayStr()) {
  // 每一天都算得出来（2026-11-25）：期初恒为前一自然日的收盘余额，差额行恒为「较前一交易日」。
  // 旧的「上一份结单必须正好是前一天，否则不给期初」是快照模型留下的退化分支，
  // 按需计算之后不存在「缺日」，这条分支与它的参数一起删除。
  const d = String(date).slice(0, 10);
  const prevDay = shiftDayStr(d, -1);
  const isToday = d === todayStr();
  const fund = fundPortfolioAsOf(userId, d);
  // 委托：一个客户可能有多个委托账户，日结单必须覆盖全部（2026-11-20）。
  // 一律按结算日回算：现金取流水、持仓取成交、估值取当日或之前标记价。
  // 委托的 as-of 与「当前组合」在结算日 = 今天时数值相同（2026-11-25 实测 199,534 一致），
  // 所以不需要再为今天单开一条分支。
  const accountsForDate = billableAccountsOf(userId, d);
  const mandateByAccount = accountsForDate
    .map(a => ({ account: a, portfolio: mandatePortfolioAsOf(a.id, d) }))
    .filter(x => x.portfolio.positions.length > 0 || x.portfolio.cash.length > 0);
  const mandate = (() => {
    if (!mandateByAccount.length) return null;
    const cashMap = new Map();
    const posMap = new Map();
    mandateByAccount.forEach(({ portfolio }) => {
      portfolio.cash.forEach(c => {
        const row = cashMap.get(c.currency) || { currency: c.currency, balance: 0 };
        row.balance += Number(c.balance) || 0;
        cashMap.set(c.currency, row);
      });
      portfolio.positions.forEach(p => {
        const row = posMap.get(p.symbol) || {
          symbol: p.symbol, name: p.name, quantity: 0, price: p.price,
          priceAt: p.priceAt, method: p.valuationMethod, marketValueHKD: 0,
        };
        row.quantity += Number(p.quantity) || 0;
        row.marketValueHKD += Number(p.marketValueHKD) || 0;
        posMap.set(p.symbol, row);
      });
    });
    const accounts = mandateByAccount.map(({ account, portfolio }) => ({
      id: account.id,
      no: account.no,
      cash: portfolio.cash.map(c => ({ currency: c.currency, balance: c.balance })),
      positions: portfolio.positions.map(p => ({
        symbol: p.symbol, name: p.name, quantity: p.quantity, price: p.price,
        priceAt: p.priceAt, method: p.valuationMethod, marketValueHKD: p.marketValueHKD,
      })),
      totalHKD: portfolio.totalHKD,
    }));
    return {
      accounts,
      accountNo: accounts.map(a => a.no).join(' / '),
      cash: Array.from(cashMap.values()),
      positions: Array.from(posMap.values()),
      cashHKD: mandateByAccount.reduce((s, x) => s + x.portfolio.cashHKD, 0),
      marketValueHKD: mandateByAccount.reduce((s, x) => s + x.portfolio.marketValueHKD, 0),
      totalHKD: mandateByAccount.reduce((s, x) => s + x.portfolio.totalHKD, 0),
    };
  })();
  const pending = [];

  // 只收「结算日收盘时仍在途」的指令：之后才提交的不属于这张快照（否则历史日会带出今天的指令）。
  // 历史日一律不给在途：当时挂着的单后来如何没有留痕，编一条「当日待复核」就是把今天的现场贴到昨天。
  // 字段留给页面用 t() 拼文案——拼好的中文串进数据层，英文界面就永远是中文。
  const inFlight = stamp => isToday && (!stamp || dayOf(stamp) <= d);

  fundOrders
    .filter(o => o.userId === userId && o.status === FUND_ORDER_STATUS.PENDING && inFlight(o.createdAt))
    .forEach(o => pending.push({
      kind: 'fund-order',
      side: o.type,
      fundName: o.fundName,
      currency: o.currency,
      amount: o.amount,
      shares: o.shares,
      label: `${o.type === 'subscribe' ? '申购' : '赎回'} ${o.fundName} · ${o.currency} ${formatExactAmount(o.amount)}`,
      id: o.id,
    }));

  mandateTrades
    .filter(t => t.userId === userId && t.status === MANDATE_TRADE_STATUS.PENDING && inFlight(t.tradeDate || t.createdAt))
    .forEach(t => pending.push({
      kind: 'mandate-trade',
      side: t.side,
      symbol: t.symbol,
      quantity: t.quantity,
      label: `委托${t.side === 'buy' ? '买入' : '卖出'} ${t.symbol} ${t.quantity} 股（待复核）`,
      id: t.id,
    }));

  withdrawRequests
    .filter(r => r.userId === userId && r.status === 'pending' && inFlight(r.createdAt))
    .forEach(r => pending.push({
      kind: 'withdraw',
      currency: r.currency,
      amount: r.amount,
      label: `提现 ${r.currency} ${formatExactAmount(r.amount)} 处理中`,
      id: r.id,
    }));

  // 冻结按来源拆开写（后台对账要看来源；客户端只呈现「冻结」列 + 在途指令，不重复列金额）
  const locked = isToday ? fund.cash.filter(c => c.frozen > 0).map(c => {
    const sources = [];
    if (getFundFrozen(userId, c.currency) > 0) sources.push('基金申购待确认');
    if (getWithdrawFrozen(userId, c.currency) > 0) sources.push('提现处理中');
    return { currency: c.currency, amount: c.frozen, note: sources.join(' / ') || '—' };
  }) : [];

  // 与现金表同序（HKD → USD → CNH），无币种的委托指令排最后
  const CURRENCY_RANK = { HKD: 0, USD: 1, CNH: 2 };
  pending.sort((a, b) => (CURRENCY_RANK[a.currency] ?? 3) - (CURRENCY_RANK[b.currency] ?? 3));

  // 当日变动：只收「现金真的动了」的记录——余额的对账腿。
  // 市价涨跌不在这里（没有成交就没有流水），它落在「较前一交易日」的差额里，差额行须注明含市值变动。
  // 金额一律带方向存（支出为负），页面只负责排版，不再二次判断方向。
  const movements = [];

  // 现金账户：钱包只有演示账户一份，其他用户不取这条线（与钱包归属护栏同一口径）
  if (userId === 'u1') {
    transactions
      .filter(tx => tx.status === 'completed'
        && ['deposit', 'withdraw', 'mandate_transfer_in'].includes(tx.type)
        && dayOf(tx.createdAt) === date)
      .forEach(tx => {
        const out = tx.type === 'withdraw';
        movements.push({
          kind: out ? 'withdraw' : tx.type === 'deposit' ? 'deposit' : 'mandate-transfer-in',
          currency: tx.currency,
          amount: out ? -Math.abs(Number(tx.amount) || 0) : Math.abs(Number(tx.amount) || 0),
          at: tx.createdAt,
          id: tx.id,
        });
      });
  }

  // 基金申赎：以确认单为凭（申购＝扣款，赎回＝到账净额），确认日当日计入
  fundStatements
    .filter(s => s.userId === userId && dayOf(s.confirmedAt || s.date) === date)
    .forEach(s => {
      const redeem = s.tradeType === '赎回';
      const amt = Math.abs(Number(redeem ? (s.netAmount ?? s.amount) : s.amount) || 0);
      movements.push({
        kind: redeem ? 'fund-redeem' : 'fund-subscribe',
        currency: s.currency,
        amount: redeem ? amt : -amt,
        fundName: s.fundName,
        at: s.confirmedAt || s.date,
        id: s.id,
      });
    });

  // 委托账户：现金台账就是资金事实（交易结算 / 费用 / 划转都落腿），金额本身已带方向
  cashLedger
    .filter(e => e.userId === userId && dayOf(e.at) === date)
    .forEach(e => movements.push({
      kind: 'mandate-cash',
      ledgerType: e.type,
      currency: e.currency,
      amount: Number(e.amount) || 0,
      at: e.at,
      id: e.id,
    }));

  movements.sort((a, b) => String(a.at).localeCompare(String(b.at)));

  // 差额行的对照基准：前一自然日的收盘总额（三类资产一起算）
  const totalAsOf = (day) => {
    const f = fundPortfolioAsOf(userId, day);
    const m = mandateAccounts
      .filter(a => a.userId === userId && String(a.openedAt || '').slice(0, 10) <= day)
      .reduce((s, a) => s + mandatePortfolioAsOf(a.id, day).totalHKD, 0);
    return f.totalHKD + m;
  };

  const mandateSection = mandate ? {
    accountNo: mandate.accountNo,
    accounts: mandate.accounts,
    cash: mandate.cash,
    positions: mandate.positions,
    marketValueHKD: mandate.marketValueHKD,
    cashHKD: mandate.cashHKD,
    totalHKD: mandate.totalHKD,
  } : null;

  return {
    id: `ds-${userId}-${date}`,
    // 对客编号：客服/合规指认单据用。不拿内部 id（含 userId）拼单号。
    docNo: `HS-DST-${String(date).replace(/-/g, '')}`,
    userId,
    date,
    // 期初只在与上一份结单「连续」时给出（上一份 = 前一自然日）。
    // 日结单是按需生成的，中间可能缺几天：拿 11-12 的余额当时 11-20 的期初，
    // 纸面会出现「期初 + 当日变动 ≠ 期末」——一个对不平的加法比不给期初更糟。
    // 期初 = 前一自然日收盘。按需计算之后每一天都成立，不再有「缺日就不给期初」的分支。
    cashA: fund.cash.map(c => ({
      currency: c.currency,
      opening: walletBalanceAsOf(c.currency, prevDay, false, userId),
      balance: c.balance,
      balanceHKD: Math.round(convertToHKD(c.balance, c.currency) * 100) / 100,
      frozen: c.frozen,
      available: c.available,
    })),
    openingKnown: true,
    cashAHKD: fund.cashHKD,
    fund: {
      positions: fund.rows.map(r => {
        // 净值日 = 该结算日实际采用的那一档净值日期；与结算日不同即「当日未估值、沿用上一公布净值」
        const navDate = navPointAsOf(funds.find(f => f.id === r.fundId), date).navDate;
        return {
          fundId: r.fundId,
          fundName: r.fundName,
          currency: r.currency,
          shares: r.shares,
          nav: r.nav,
          navDate,
          marketValue: r.marketValue,
          staleNav: !!navDate && navDate !== date,
        };
      }),
      marketValueHKD: fund.marketValueHKD,
    },
    mandate: mandateSection,
    pending,
    locked,
    movements,
    totalHKD: fund.totalHKD + (mandate?.totalHKD || 0),
    prevTotalHKD: totalAsOf(prevDay),
    prevDate: prevDay,
    generatedAt: formatNow(),
    generatedBy: '',
  };
}

// 日结单是视图，不是记录（2026-11-25）：任一天都按结算日回算，不预生成快照。
// 列表默认给最近 30 天里有账的天，够客户回看，也不必为演示造种子。
const DAILY_LIST_DAYS = 30;

export function getDailyStatements(userId = currentUser.id, days = DAILY_LIST_DAYS) {
  const today = todayStr();
  return Array.from({ length: days }, (_, i) => shiftDayStr(today, -i))
    .map(day => buildDailyStatement(userId, day))
    .filter(s => s.totalHKD > 0.005 || s.movements.length > 0);
}

// 日结作业面：列出有委托账户的客户（委托月报的索引口径）。
export function getMandateClients() {
  const map = new Map();
  mandateAccounts
    // 待授权的账户还没有客户可见的身份，不进委托月报索引（2026-11-25）
    .filter(a => a.status !== MANDATE_ACCOUNT_STATUS.CLOSED && a.status !== MANDATE_ACCOUNT_STATUS.PENDING)
    .forEach(a => {
      if (a.userId && !map.has(a.userId)) map.set(a.userId, { userId: a.userId, name: a.userName || a.userId });
    });
  return Array.from(map.values());
}

export function getDailyStatementById(id) {
  // 单号形如 ds-u1-2026-11-12：从单号还原「谁的哪一天」，页面路由与深链都不用改。
  const m = /^ds-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(String(id || ''));
  if (!m) return null;
  return buildDailyStatement(m[1], m[2]);
}

// 日终核对作业面（只读，2026-11-25）：日结单随查随算之后，运营要做的不是「点生成」，
// 而是核对「今天的单会不会印出没复核的成交、没填价的标的」。列出所有有账户的客户。
export function getStatementClients() {
  const map = new Map();
  const put = (userId, name) => {
    if (!userId || map.has(userId)) return;
    map.set(userId, { userId, name: name || '' });
  };
  mandateAccounts
    .filter(a => a.status !== MANDATE_ACCOUNT_STATUS.PENDING)
    .forEach(a => put(a.userId, a.userName));
  fundHoldings.filter(h => h.shares > 0).forEach(h => put(h.userId, ''));
  const investors = getInvestorUsers();
  return Array.from(map.values()).map(c => ({
    ...c,
    name: c.name || investors.find(u => u.userId === c.userId)?.name || c.userId,
  }));
}

// 月报：协议 11.3 合同义务。由当月日结单汇总，不另存第二份真相。
export function buildMandateMonthlyReport(accountId, month) {
  const account = mandateAccounts.find(a => a.id === accountId);
  // 待授权账户不出月报：协议 11.3 的月报义务只对已授权账户成立（2026-11-25）
  if (!account || account.status === MANDATE_ACCOUNT_STATUS.PENDING) return null;
  const [y, m] = String(month).split('-').map(Number);
  if (!y || !m) return null;
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const today = todayStr();
  // 期末取「月末」与「今天」的较早者：月中出具时不能把未来几天的仓位算进来。
  const periodEnd = monthEnd < today ? monthEnd : today;
  if (periodEnd < monthStart) return null;
  const openingDay = shiftDayStr(monthStart, -1);

  const fees = mandateFees.filter(f => f.accountId === accountId && f.period === month && f.status === 'approved');
  const feeHKD = Math.round(fees.reduce((s, f) => s + convertToHKD(f.amount, f.currency), 0) * 100) / 100;

  // 2026-11-25：不再由「当月日结单」汇总——日结单本身是回算视图，用它当中介只会多一层失真。
  // 期初取期初日前一刻、期末取期末日，全部走 as-of。
  const opening = mandatePortfolioAsOf(accountId, openingDay);
  const closing = mandatePortfolioAsOf(accountId, periodEnd);
  const flows = mandateFlowsBetween(accountId, monthStart, periodEnd);
  const netFlowHKD = Math.round(flows.reduce((s, f) => s + Number(f.amountHKD || 0), 0) * 100) / 100;
  const changeHKD = Math.round((closing.totalHKD - opening.totalHKD) * 100) / 100;
  const marketDeltaHKD = Math.round((changeHKD - netFlowHKD) * 100) / 100;

  const positions = closing.positions.map(p => ({
    symbol: p.symbol, name: p.name, quantity: p.quantity, price: p.price,
    priceAt: p.priceAt, method: p.valuationMethod, marketValueHKD: p.marketValueHKD,
  }));
  const cash = closing.cash.map(c => ({ currency: c.currency, balance: c.balance, balanceHKD: c.balanceHKD }));

  // 汇率表：折合数必须能由读者自己乘出来；只列本报告真正出现的币种。
  const fxCurrencies = Array.from(new Set([
    ...positions.map(p => p.currency),
    ...cash.map(c => c.currency),
    ...fees.map(f => f.currency),
  ])).filter(Boolean);
  const fx = fxCurrencies.map(code => {
    const asset = cryptoAssets.find(a => a.code === code);
    const rate = code === 'HKD' ? 1 : (asset ? asset.hkdRate : convertToHKD(1, code));
    const meta = exchangeRates[`${String(code).toLowerCase()}-hkd`];
    return { currency: code, rate, updatedAt: meta?.updatedAt || '' };
  }).filter(r => r.rate > 0);

  return {
    accountId,
    accountNo: account.no,
    userName: account.userName,
    month,
    periodStart: monthStart,
    periodEnd,
    days: Math.round((new Date(`${periodEnd}T00:00:00`) - new Date(`${monthStart}T00:00:00`)) / 86400000) + 1,
    openingHKD: Math.round(opening.totalHKD * 100) / 100,
    closingHKD: Math.round(closing.totalHKD * 100) / 100,
    changeHKD,
    netFlowHKD,
    marketDeltaHKD,
    flows,
    fees,
    feeHKD,
    positions,
    cash,
    fx,
    generatedAt: formatNow(),
  };
}

// ---- 出具之后的两个动作（2026-11-25）：送达登记、作废 ----
// 出具 ≠ 送达。协议 11.3 的 15 个营业日说的是送到客户手里，不是系统里生成一份。
// 作废不是删除：旧版留着、标明原因，重出会生成新单号——审计要能看到「哪一版被哪一版取代」。

const statementRecordOf = (kind, id) => (kind === 'monthly' ? monthlyStatements : mandateReports)
  .find(r => r.id === id) || null;

export function deliverStatement(kind, id, channel, operator = '') {
  const rec = statementRecordOf(kind, id);
  if (!rec) return { ok: false, error: '单据记录不存在' };
  if (rec.voidedAt) return { ok: false, error: '已作废的单据不再登记送达' };
  const ch = String(channel || '').trim();
  if (!ch) return { ok: false, error: '请选择送达方式' };
  rec.deliveries = rec.deliveries || [];
  rec.deliveries.push({ at: formatNow(), channel: ch, by: operator || '运营后台' });
  logAudit({
    operator: operator || '运营后台',
    category: 'fund',
    action: 'update',
    target: rec.userName,
    targetId: rec.id,
    note: `登记送达 ${rec.docNo || rec.id}：${ch}`,
  });
  Storage.save();
  return { ok: true, record: rec };
}

export function voidStatement(kind, id, reason, operator = '') {
  const rec = statementRecordOf(kind, id);
  if (!rec) return { ok: false, error: '单据记录不存在' };
  if (rec.voidedAt) return { ok: false, error: '该单据已作废' };
  const why = String(reason || '').trim();
  if (!why) return { ok: false, error: '请填写作废原因' };
  rec.voidedAt = formatNow();
  rec.voidedBy = operator || '运营后台';
  rec.voidReason = why;
  logAudit({
    operator: rec.voidedBy,
    category: 'fund',
    action: 'update',
    target: rec.userName,
    targetId: rec.id,
    note: `作废 ${rec.docNo || rec.id}：${why}`,
  });
  Storage.save();
  return { ok: true, record: rec };
}

// ---- 月报出具（协议 11.3，2026-11-20） ----
// 数据由日结单派生，但「出具」是独立动作：出具时把当期结果冻结成快照，
// 之后日结单重生成、费用补录都不得改写已出具的月报（审计要能拿到客户当时收到的那一版）。

export function getMandateReports(accountId = null) {
  return mandateReports
    .filter(r => !r.voidedAt)
    .filter(r => !accountId || r.accountId === accountId)
    .slice()
    .sort((a, b) => String(b.period).localeCompare(String(a.period))
      || String(b.issuedAt).localeCompare(String(a.issuedAt)));
}

export function getMandateReportById(id) {
  return mandateReports.find(r => r.id === id) || null;
}

export function getMandateReportOf(accountId, period) {
  return mandateReports.find(r => r.accountId === accountId && r.period === period && !r.voidedAt) || null;
}

export function issueMandateMonthlyReport(accountId, period, operator = '') {
  const account = mandateAccounts.find(a => a.id === accountId);
  if (!account) return { ok: false, error: '账户不存在' };
  if (!/^\d{4}-\d{2}$/.test(String(period || ''))) return { ok: false, error: '期间格式为 YYYY-MM' };
  if (getMandateReportOf(accountId, period)) return { ok: false, error: '该期间月报已出具，不能重复出具' };
  const report = buildMandateMonthlyReport(accountId, period);
  // 闸门换成「数据定稿」而不是「有没有日结单」（2026-11-25）：日结单已改为回算视图，
  // 恒不为空；真正该拦的是当天还没复核的成交与还没审批的费用——带着它们出具，
  // 客户拿到的月报会在复核完成后对不上。
  if (!report) return { ok: false, error: '该期间无可出具的账户数据' };
  const noAssets = Math.abs(report.closingHKD) <= 0.005 && Math.abs(report.openingHKD) <= 0.005
    && report.flows.length === 0 && report.fees.length === 0;
  if (noAssets) return { ok: false, error: '该期间该账户无资产与流水，不出具空报告' };
  const pendingTrades = mandateTrades.filter(t => t.accountId === accountId
    && t.status === MANDATE_TRADE_STATUS.PENDING
    && String(t.tradeDate || '').slice(0, 7) <= period);
  if (pendingTrades.length > 0) {
    return { ok: false, error: `该账户有 ${pendingTrades.length} 笔委托交易待复核，复核后再出具月报` };
  }
  const pendingFees = mandateFees.filter(f => f.accountId === accountId && f.period === period && f.status === 'pending');
  if (pendingFees.length > 0) {
    return { ok: false, error: `该期间有 ${pendingFees.length} 笔费用待审批，审批后再出具月报` };
  }
  const issuedAt = formatNow();
  const record = {
    id: `mrp${Date.now()}`,
    docNo: `MR-${String(period).replace('-', '')}-${account.no}`,
    accountId,
    accountNo: account.no,
    userId: account.userId,
    userName: account.userName,
    period,
    issuedAt,
    issuedBy: operator || '运营后台',
    deliveries: [],
    // 快照冻结：字段与页面一一对应，渲染端不再回算任何数字
    snapshot: {
      days: report.days,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd,
      openingHKD: report.openingHKD,
      closingHKD: report.closingHKD,
      changeHKD: report.changeHKD,
      netFlowHKD: report.netFlowHKD,
      marketDeltaHKD: report.marketDeltaHKD,
      feeHKD: report.feeHKD,
      fees: report.fees.map(f => ({ id: f.id, period: f.period, type: f.type, amount: f.amount, currency: f.currency })),
      // 资金明细随快照冻结：月报上的「期间资金变动」必须能追到每一笔，
      // 否则客户只能看到一个查不到出处的净额（2026-11-25）。
      flows: report.flows.map(f => ({ ...f })),
      positions: report.positions.map(p => ({ ...p })),
      cash: report.cash.map(c => ({ ...c })),
      fx: report.fx.map(f => ({ ...f })),
    },
  };
  record.deliveries.push({ at: record.issuedAt, channel: 'APP', by: record.issuedBy });
  mandateReports.unshift(record);
  logAudit({
    operator: record.issuedBy,
    category: 'mandate',
    action: 'create',
    target: account.userName,
    targetId: record.id,
    note: `出具委托月报 ${period}（${account.no}），期末 HK$${formatExactAmount(report.closingHKD)}`,
  });
  Storage.save();
  return { ok: true, report: record };
}

// 日结单不再有种子（2026-11-25）：任一天按结算日回算，种一条快照反而会成为第二份真相。

// ========== 特殊申购（降档）后台审批（2026-11-13 · 11-13 会议 §3） ==========
//
// 会议口径：首笔 100 万是常态；经董事签字批准的例外（如首笔 50 万）必须走后台人工审批，
// **前端不放开设特殊申购**。所以这不是给客户的入口，而是给运营的留痕与代下单台：
//   ① 审批记录 = 谁批的（董事姓名）、批了多少、依据哪个签字文件；
//   ② 复核生效后才能「按批准额度录入申购单」，生成一张普通待确认申购单，走既有确认链路；
//   ③ 一张批准只能对应一笔申购单（used），避免同一份签字被重复使用。
// 演示边界：申购单扣款走 demo 账户钱包，因此代下单只对当前演示客户开放（其他客户提示不受理）。

export const SPECIAL_SUB_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  USED: 'used',
};

// 特殊申购种子（2026-11-17 重设计拍板①）：四态各 1 条——空数组曾使列表/复核/代下单全部分支不可见。
// ssa-seed-2 用 u1（张三）：数据层限制仅当前演示客户可代下单（createOrderFromSpecialApproval）。
// ssa-seed-3 用 u2（李四，KYC 未完成）：驳回原因与 KYC 状态自洽。
// restoreMandateArray 按 id 合并，旧快照浏览器也能看到这批种子。
export const specialSubscriptionApprovals = [
  {
    id: 'ssa-seed-1', userId: 'u1', userName: '张三',
    fundId: 'f1', fundName: 'AIDC 基金', currency: 'HKD', approvedAmount: 800000,
    directorName: '陈志明', approvalRef: 'DIR-2026-1116-02', evidenceName: '董事批准函.pdf',
    note: '客户经理线下跟进，分两笔到位',
    status: SPECIAL_SUB_STATUS.PENDING,
    createdBy: '王运营', createdAt: '2026-11-16 10:20:00',
    reviewedBy: '', reviewedAt: null, rejectReason: '', orderId: '',
  },
  {
    id: 'ssa-seed-2', userId: 'u1', userName: '张三',
    fundId: 'f1', fundName: 'AIDC 基金', currency: 'HKD', approvedAmount: 900000,
    directorName: '陈志明', approvalRef: 'DIR-2026-1114-01', evidenceName: '董事批准函.pdf',
    note: '',
    status: SPECIAL_SUB_STATUS.APPROVED,
    createdBy: '王运营', createdAt: '2026-11-14 14:05:00',
    reviewedBy: '李合规', reviewedAt: '2026-11-14 16:40:00', rejectReason: '', orderId: '',
  },
  {
    id: 'ssa-seed-3', userId: 'u2', userName: '李四',
    fundId: 'f1', fundName: 'AIDC 基金', currency: 'HKD', approvedAmount: 700000,
    directorName: '陈志明', approvalRef: 'DIR-2026-1112-03', evidenceName: '',
    note: '',
    status: SPECIAL_SUB_STATUS.REJECTED,
    createdBy: '王运营', createdAt: '2026-11-12 09:30:00',
    reviewedBy: '李合规', reviewedAt: '2026-11-12 11:15:00',
    rejectReason: '客户 KYC 未完成，先行驳回，完成后再重新登记',
    orderId: '',
  },
  {
    id: 'ssa-seed-4', userId: 'u1', userName: '张三',
    fundId: 'f1', fundName: 'AIDC 基金', currency: 'HKD', approvedAmount: 850000,
    directorName: '陈志明', approvalRef: 'DIR-2026-1110-01', evidenceName: '董事批准函.pdf',
    note: '',
    status: SPECIAL_SUB_STATUS.USED,
    createdBy: '王运营', createdAt: '2026-11-10 15:00:00',
    reviewedBy: '李合规', reviewedAt: '2026-11-10 17:20:00', rejectReason: '',
    orderId: 'fo-seed-1',
  },
];

export function createSpecialSubscriptionApproval(payload = {}, operator = '') {
  const user = getInvestorUsers().find(u => u.userId === payload.userId);
  const fund = funds.find(f => f.id === payload.fundId);
  if (!user) return { ok: false, error: '请选择客户' };
  if (!fund) return { ok: false, error: '请选择基金' };
  const amount = Number(payload.approvedAmount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: '批准金额需大于 0' };
  const subCur = String(payload.currency || (Array.isArray(fund.currency) ? fund.currency[0] : fund.currency) || 'HKD').toUpperCase();
  if (amount >= Number(fund.minInvestment)) {
    return { ok: false, error: `批准金额须低于产品起投额（${subCur} ${formatExactAmount(fund.minInvestment, subCur)}）；达到起投额不需要特殊审批` };
  }
  const directorName = String(payload.directorName || '').trim();
  const approvalRef = String(payload.approvalRef || '').trim();
  if (!directorName) return { ok: false, error: '请填写批准董事姓名' };
  if (!approvalRef) return { ok: false, error: '请填写签字文件编号（审计追溯用）' };
  const rec = {
    id: `ssa${Date.now()}`,
    userId: user.userId,
    userName: user.name,
    fundId: fund.id,
    fundName: fund.name,
    currency: String(payload.currency || fund.currency?.[0] || 'HKD').toUpperCase(),
    approvedAmount: amount,
    directorName,
    approvalRef,
    evidenceName: String(payload.evidenceName || '').trim(),
    note: String(payload.note || '').trim(),
    status: SPECIAL_SUB_STATUS.PENDING,
    createdBy: operator || '运营后台',
    createdAt: formatNow(),
    reviewedBy: '',
    reviewedAt: null,
    orderId: '',
  };
  specialSubscriptionApprovals.unshift(rec);
  logAudit({ operator: operator || '运营后台', category: 'subscription', action: 'create', target: user.name, targetId: rec.id, note: `特殊申购审批登记：${fund.name} · 批准 ${rec.currency} ${amount.toLocaleString()}（董事 ${directorName} / 文件 ${approvalRef}）` });
  Storage.save();
  return { ok: true, approval: rec };
}

export function reviewSpecialSubscriptionApproval(id, { decision = 'approve', reviewer = '', reason = '' } = {}, operator = '') {
  const rec = specialSubscriptionApprovals.find(r => r.id === id);
  if (!rec) return { ok: false, error: '审批记录不存在' };
  if (rec.status !== SPECIAL_SUB_STATUS.PENDING) return { ok: false, error: '该审批已处理' };
  const checker = String(reviewer || '').trim();
  if (!checker) return { ok: false, error: '请填写复核人' };
  if (checker === rec.createdBy) return { ok: false, error: '复核人不能与登记人相同（Maker-Checker）' };
  if (decision === 'reject') {
    rec.status = SPECIAL_SUB_STATUS.REJECTED;
    rec.rejectReason = String(reason || '').trim() || '未说明原因';
  } else {
    rec.status = SPECIAL_SUB_STATUS.APPROVED;
  }
  rec.reviewedBy = checker;
  rec.reviewedAt = formatNow();
  logAudit({ operator: operator || checker, category: 'subscription', action: decision === 'reject' ? 'reject' : 'approve', target: rec.userName, targetId: rec.id, note: `特殊申购${decision === 'reject' ? '驳回' : '审批通过'}：${rec.fundName} · ${rec.currency} ${rec.approvedAmount.toLocaleString()}` });
  Storage.save();
  return { ok: true, approval: rec };
}

// 按批准额度代客录入申购单：生成普通待确认单，进入既有确认链路（净值/费/份额/结单全复用）
export function createOrderFromSpecialApproval(id, operator = '') {
  const rec = specialSubscriptionApprovals.find(r => r.id === id);
  if (!rec) return { ok: false, error: '审批记录不存在' };
  if (rec.status !== SPECIAL_SUB_STATUS.APPROVED) return { ok: false, error: '仅审批通过的记录可录入申购单' };
  if (rec.orderId) return { ok: false, error: '该批准已生成过申购单' };
  if (rec.userId !== currentUser.id) {
    return { ok: false, error: '原型仅支持为当前演示客户代下单（其他客户请线下处理）' };
  }
  const fund = funds.find(f => f.id === rec.fundId);
  if (!fund) return { ok: false, error: '基金不存在' };
  if (fund.status !== 'open') return { ok: false, error: '该基金暂不开放申购' };
  if (rec.approvedAmount > getAvailableCash(rec.currency)) return { ok: false, error: '客户可用余额不足' };
  const now = formatNow();
  const order = {
    id: `fo${Date.now()}`,
    type: 'subscribe',
    fundId: fund.id,
    fundName: fund.name,
    userId: rec.userId,
    currency: rec.currency,
    amount: rec.approvedAmount,
    feeRate: FUND_FEE_RATE.subscribe,
    status: FUND_ORDER_STATUS.PENDING,
    specialApprovalId: rec.id,
    createdAt: now,
    updatedAt: now,
    history: [
      { type: 'submitted', timestamp: now, actor: operator || '运营后台', note: `特殊申购代下单（董事批准 ${rec.approvalRef}）` },
    ],
  };
  fundOrders.unshift(order);
  rec.status = SPECIAL_SUB_STATUS.USED;
  rec.orderId = order.id;
  rec.orderCreatedAt = now;
  logAudit({ operator: operator || '运营后台', category: 'subscription', action: 'create', target: rec.userName, targetId: order.id, note: `特殊申购代下单：${fund.name} ${rec.currency} ${rec.approvedAmount.toLocaleString()}（批准 ${rec.approvalRef}）` });
  pushNotification({
    type: 'fund',
    title: '申购申请已提交',
    body: '{fund} {cur} {amt} 申购申请已提交，财务确认后份额入账。',
    args: { fund: fund.name, cur: rec.currency, amt: rec.approvedAmount.toLocaleString() },
  }, rec.userId);
  Storage.save();
  return { ok: true, order, approval: rec };
}
