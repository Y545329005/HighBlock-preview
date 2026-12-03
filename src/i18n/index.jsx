import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { platformBrand } from '../mock/data';

const LanguageContext = createContext({ lang: 'zh-CN', setLang: () => {}, t: k => k });

// LanguageContext 具名导出（2026-11-24）：预览页等场景需要嵌套 Provider 做「子树局部语言」
// （局部 state + 字典，不写回全局 zhifu-lang），复用同一 context 类型保证 useLang 语义一致。
export { LanguageContext };
// 2026-12-01：产品只提供繁体与英文（简体不对外）。
// zh-CN 已移出选项，但 t() 的 key 仍是简体原文——那是**内部标识**，不构成一种显示语言：
// lang=zh-HK 时 key 由 zhHK 词典翻译，缺词条会被 build 门禁（check-copy 三语齐备）挡住。
export const LANGUAGES = [
  { code: 'zh-HK', label: '繁體中文' },
  { code: 'en', label: 'English' },
];

const DEFAULT_LANG = 'zh-HK';

// 存量用户可能存着 'zh-CN'（旧默认）：一律落到繁体，不让简体回流。
// 无论有无存储都写回一次——data.js 的金额/管辖地格式化直接读这个键，
// 读不到会退回 'zh-CN' 分支（用「万」，繁体界面里就是错的单位）。
function readLang() {
  try {
    const stored = localStorage.getItem('zhifu-lang');
    const next = LANGUAGES.some((l) => l.code === stored) ? stored : DEFAULT_LANG;
    if (stored !== next) localStorage.setItem('zhifu-lang', next);
    return next;
  } catch (e) {
    return DEFAULT_LANG;
  }
}

// 字典动态加载（2026-09-24 主包瘦身 Phase 1）：
// key 即简体中文原文，zhHK / en 各 ~78KB 源码，改为按需 import，
// 未加载完成前 t() 回退返回 key（简体原文），字典到达后自动重渲染。
export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(readLang);
  const [dicts, setDicts] = useState({});

  useEffect(() => {
    if (dicts[lang]) return;
    let alive = true;
    let timer = null;
    const load = (attempt) => {
      (lang === 'en' ? import('./en') : import('./zhHK'))
        .then((m) => {
          if (!alive) return;
          const d = lang === 'en' ? m.en : m.zhHK;
          setDicts((prev) => (prev[lang] ? prev : { ...prev, [lang]: d }));
        })
        .catch((err) => {
          // 2026-12-02：热更新/网络抖动会让词典动态 import 瞬时失败。若失败即放行，
          // t() 会整体回退到 key（简体原文）——产品不对外提供简体，整页简体即事故。
          // 处理：退避重试 2 次后再保底放行，并保留 console.error 便于排查。
          console.error('[i18n] dictionary load failed', lang, err);
          if (!alive) return;
          if (attempt < 2) {
            timer = setTimeout(() => load(attempt + 1), 500 * (attempt + 1));
          } else {
            setDicts((prev) => (prev[lang] ? prev : { ...prev, [lang]: {} }));
          }
        });
    };
    load(0);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [lang, dicts]);

  const changeLang = useCallback((code) => {
    setLang(code);
    try {
      localStorage.setItem('zhifu-lang', code);
    } catch (e) { /* ignore */ }
  }, []);

  // 首帧不让简体露脸：key 是简体原文，字典到达前 t() 会回退成 key。
  // 所以首屏等当前语言词典就位再渲染（一个 chunk 的等待，本地 ~百毫秒）。
  // 切换语言时不回退到 key，而是沿用上一门语言的词典，避免「切到英文先闪简体」。
  const dictLoaded = dicts[lang] || dicts['zh-HK'] || null;
  const booted = Object.keys(dicts).length > 0;
  const dict = dictLoaded || {};

  const t = useCallback((key) => {
    if (typeof key !== 'string' || !key) return key;
    return dict[key] || key;
  }, [dict]);

  // 浏览器标题随语言切换（2026-09-21 品牌多语言适配；原在 AccessGate，2026-11-02 口令层移除后迁入此）。
  // Provider 为两套入口（独立原型/嵌入壳）最外层常驻组件，须置于 t 定义之后（deps 引用 t）。
  useEffect(() => {
    document.title = platformBrand.nameZh;
  }, [t]);

  // 首次启动等词典（见上），之后切语言沿用旧词典，不闪简体
  if (!booted) return null;

  return (
    <LanguageContext.Provider value={{ lang, setLang: changeLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}
