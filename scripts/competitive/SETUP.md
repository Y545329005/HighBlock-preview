# 竞品 APP 采集环境（Android）

给后续会话用的一页说明。**装一次，之后任何会话直接调 `adx`，不用问。**

## 是什么

一台 headless Android 模拟器（AVD `probe`，API 35，arm64，2GB 内存，1080×2400 @420dpi）＋ 一层 CLI，把原生 APP 变成可脚本化的三件事：

| 原语 | 命令 | 拿到什么 |
|---|---|---|
| 读 | `tree` / `text` / `wait "<sel>"` | 逐节点文案、id、类名、bounds、可点性（JSON） |
| 点 | `tap "<sel>"` / `type` / `swipe` / `back` | 按元素 bounds 算中心点，**不靠像素猜** |
| 取证 | `shot <name>` / `cast <秒>` / `flow <file>` | PNG / MP4 / 整条流程步骤日志 |

实测耗时（M3 / 8GB）：冷启 17s，`tree` 0.6–2.2s，`shot` 0.2s，`doctor` 4.7s，11 步流程 14s。

## 启动与关闭

```console
node prototype/scripts/competitive/adx.mjs boot        # 幂等，已在跑直接返回
node prototype/scripts/competitive/adx.mjs doctor      # 9 项自检，全 PASS 才可信
node prototype/scripts/competitive/adx.mjs down        # 用完必关：8GB 机器内存紧
```

- 默认**冷启、不载入快照**：每次从干净状态开始，避免上次的登录态/已读引导页污染对照结果。
- `--fast` 允许载入快照（快几秒，可能带回旧状态）。
- `--cold` 连数据一起清（`-wipe-data`，换竞品前用）。

## 装竞品与采集

```console
adx apkinfo ~/Downloads/futu.apk     # package / versionName / versionCode / label —— 版本指纹，报告必填
adx install ~/Downloads/futu.apk     # 输出 declared + newPackages，不用手解析包名
adx start com.futunn.FutuOpenD
adx text                             # 先把首屏文案全读出来，再决定点哪
adx tap "市场"
adx shot 01-home
adx flow flows/futu.json             # 一条流程跑完，逐屏截图 + flow.log.json
```

`flow` 文件最小形态：

```json
{
  "out": "docs/competitive/futu",
  "steps": [
    { "start": "com.futunn.FutuOpenD" },
    { "shot": "01-home" },
    { "tap": "市场" },
    { "shot": "02-market", "tree": "02-market" },
    { "back": true }
  ]
}
```

步骤键：`start` / `tap` / `type`（可加 `"enter": true`）/ `swipe` / `back` / `home` / `wait` / `sleep` / `shot` / `tree`。任一步失败即停，`flow.log.json` 记下 `failedAt`。

环境自检流程：`adx flow prototype/scripts/competitive/flows/smoke-settings.json`（不依赖竞品包）。

## 选择器

`#12`（tree 里的序号，最稳）→ `id=xxx`（资源 id 后缀）→ `text=xxx`（包含匹配）→ `desc=xxx` → 直接写文案（先精确后包含）。

解析到不可点的文本节点时，自动上溯到最近的可点祖先，输出里 `via` 字段写明 `self` 还是 `ancestor#i`。

## 铁律

1. **tap 必须带选择器。** 唯一例外是坐标本身就是研究对象（手势滑动），且要在报告里标注。
2. **先 `tree` 再 `tap`。** 猜文案失败会返回当时可见的全部文本，照着改即可，不要退回截图估坐标。
3. **采集带版本指纹。** `adx apkinfo` 的 versionName/versionCode + 采集日期 + 设备画像，否则下次改动无法归因。
4. **只碰未登录公开页面。** 不逆向、不破解、不用真实账户、不抓个人信息；截图仅内部用，不进出口径物料。
5. **用完 `adx down`。** 模拟器常驻会把这个 8GB 机器拖到 swap。

## 已知坑

| 现象 | 原因 | 处理 |
|---|---|---|
| `shot` 全黑、`tree` 空 | 应用设了 `FLAG_SECURE`（金融类常见） | 层级树多半仍可读 → 只做结构采集；仍不行则降级 web 端补证 |
| 应用启动即退 | 模拟器/root 检测 | `google_apis` 镜像已是最宽松；仍被拒则用真机（`adb` 命令完全一致，只需开 USB 调试） |
| `boot` 240s 超时 | 首次冷启或内存不足 | 看 `docs/competitive/_raw/emulator.log`；先 `down` 其他实例 |
| `uiautomator dump failed` | 转场动画中 | 稍等重试；`wait "<sel>"` 自带轮询 |
| boot 报 `CPU Architecture 'arm' is not supported` | `config.ini` 里丢了 `hw.cpu.arch`（手工改配置/被脚本清空） | 不要手改 config.ini 的关键字段：`avdmanager delete avd -n probe` 后跑 `setup.sh` 重建 |
| 重装后 AVD 配置被清空 | macOS 没有 `tac`，`cmd \| awk \| cmd > config.ini` 会在前半段失败时先截断文件 | `setup.sh` 已改为写 `config.ini.tmp` 再 `mv`，不要改回直接重定向 |
| APK 拿不到 | **港持牌金融 App 基本不发 APK**（2026-12-07 实测：富途 `cn.futu.trader`、长桥官网下载页都只给 App Store / Google Play；APKPure / APKMirror / APKCombo / apkgk 全被 Cloudflare 403，apk.support 连接被断） | 优先级改为：① 请用户从自己手机 `adb shell pm path <pkg>` + `adb pull` 导出；② 换 `google_apis_playstore` 镜像登录 Play 安装（需账号+1.5GB，Play 可能按地区不提供）；③ 降级 web 端 |
| 界面文案变简体/英文混杂 | 模拟器 locale 是 en-US | `adb shell setprop persist.sys.locale zh-HK` 后重启；或把竞品语言切成繁体再采 |

外网下载要走本机代理（`127.0.0.1:7897`），`f-droid.org` 这类域名直连会 DNS 失败。

## 磁盘与内存

实测占用（2026-12-07）：SDK 目录 5.4GB（system-image 3.8GB + emulator 1.2GB + build-tools 186MB + cmdline-tools 173MB + platform-tools 38MB）+ `~/.android/avd` 3.1GB，合计约 8.5GB；宿主可用空间从 40GB 降到 30GB。运行时常驻内存约 2GB。

换 API 版本或加第二个 AVD 请先看剩余空间。

## 为什么没有 iOS 模拟器

App Store 没有模拟器通道，竞品 IPA 是设备切片，装不进模拟器。**iOS 竞品只能真机采**。

当前状态（2026-12-07）：Xcode 27.2 + `idb_companion` 1.7.8 + `idb` 已装，走真机路线；**iOS 模拟器 runtime 未装**（8GB，真机用不上），所以 `idb list-targets` 在没插手机时只会返回 `No available targets`——那是正常的，不是坏了。

真机前置：设置 → 隐私与安全性 → **开发者模式** 打开并重启；插线后「信任此电脑」。

```console
xcrun devicectl list devices      # 确认设备被识别
idb list-targets                  # idb 视角
idb ui describe-all --udid <UDID> # 读层级（等价于 adx tree）
idb ui tap --udid <UDID> X Y
idb screenshot --udid <UDID> out.png
```

代价：免费 Apple ID 签名的调试组件 **7 天过期**，到期需重签；富途等竞品 iOS 端同样是登录墙，未登录只有登录/注册几屏，与 Android 采集结果重合——iOS 的独有价值是「我们自己的原型在真机 Safari 上验 safe-area/输入法/手势」，不是竞品截图。
