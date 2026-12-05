// 投资 / Web3 环境胶囊（2026-12-06）
//
// 语义是「两个对等模式」，不是「进入一个下级页」：
// - 探索页头与数字资产根页共用同一枚控件，两边都显示当前模式；
// - 从探索进 Web3 后，点「投资」回进入前那一页（goBack 走导航栈），不是固定回首页；
// - 托管页的充值/提现等子页仍保留返回，返回的是托管根页。
//
// 320 游客态的宽度在前面 kit.css 的 ≤360 规则里收过：两段 padding 9px。
import { useLang } from '../i18n';

export default function EnvSwitch({ active = 'invest', onInvest, onWeb3, onWeb3Intent }) {
  const { t } = useLang();
  return (
    <div className="hb-env" role="group" aria-label={t('服务')}>
      <button
        type="button"
        className={active === 'invest' ? 'is-on' : ''}
        aria-pressed={active === 'invest'}
        onClick={onInvest}
      >
        {t('投资')}
      </button>
      <button
        type="button"
        className={active === 'web3' ? 'is-on' : ''}
        aria-pressed={active === 'web3'}
        onClick={onWeb3}
        onPointerDown={onWeb3Intent}
      >
        Web3
      </button>
    </div>
  );
}
