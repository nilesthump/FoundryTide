# 客户端构建与验收

## 决策 N1 · 单机客户端共享游戏资源

两个客户端打包同一份 `web/`，可在无网络、无账号、无本机服务器时运行。入口使用相对路径和普通脚本。游戏规则、存档版本、离线时间上限均由模拟层维护。构建器不内置签名密钥。

| 平台 | 启动方式 | 存档位置与约束 |
| --- | --- | --- |
| Android 8.0+ | 系统 WebView 加载 `file:///android_asset/index.html`，使用硬件加速。更新 Android System WebView 后再运行。 | 应用私有 WebView 的 DOM 存储。覆盖安装须使用相同签名、相同包名和不降低的版本号。清除数据或卸载前先导出存档。 |
| Windows 10/11 x64 | 解压后运行 FoundryTide.exe。程序先将内置站点更新到 `%LOCALAPPDATA%\FoundryTide\web`，再打开 Edge 或 Chrome 独立窗口，两者均缺失时交给默认浏览器。 | 专用浏览器配置位于 `%LOCALAPPDATA%\FoundryTide\profile` 下，切换浏览器前先导出。更改 EXE 所在目录不影响存档。默认浏览器回退模式使用浏览器自己的存储。 |

建议使用支持 WebGL 的 GPU 和浏览器内核。无法创建 WebGL 上下文时自动启用 CPU 三维光栅化。各客户端和公开网页的存档彼此独立，跨端请使用游戏的文本导入导出。Windows 二进制未作 Authenticode 签名，安装前可与 Release 的校验值比对。Android 仅使用本地资产，禁用普通文件、内容提供者及网络访问。布局在旋转时复用原 WebView，隐藏系统栏，保留刘海和挖孔边距。

```mermaid
sequenceDiagram
  participant U as 玩家
  participant H as 客户端
  participant V as WebView 或浏览器
  participant S as 游戏存档
  U->>H: 启动
  alt Windows
    H->>H: 校验并更新内嵌文件
    H->>V: 固定文件地址与浏览器配置
  else Android
    H->>V: 加载随包资产
  end
  V->>S: 读档并核算离线时间
  V->>S: 定期或切后台时保存
```

## 从 1.0.0、2.0.0、2.1.0、2.2.0、2.3.0 或 2.4.0 覆盖升级

Android 沿用包名 `io.github.nilesthump.foundrytide`、原签名证书和资产入口。2.5.0 的 versionCode 为 7，可从版本码 1–6 覆盖安装。2.4.0 和 2.5.0 均使用格式 6 的存档。保留既有应用数据，卸载前请先导出存档。Windows 沿用原始文件路径、浏览器配置目录和页面地址。存档格式迁移在游戏逻辑层完成，两个宿主不解析或清空存档。

发布前在旧版留一份包含在途货物的存档，关闭应用，直接安装升级版。分别验证从旧版恢复的机器数量、库存、资金和订单，并在新版继续生产、重启后再次读取。Android 升级验证可用 `adb install -r dist/FoundryTide-2.5.0-Android.apk`，不应先卸载旧包。Windows 应在与旧版相同的浏览器环境内验证。

### 决策 N2 · Android 返回键

Android 13 及以上接入系统返回回调，Android 8–12 走 Activity 的 `onBackPressed`。网页只处理一层操作，按顺序关闭弹窗、取消设备或蓝图工具。没有可关闭的界面时，宿主将任务移入后台并沿用暂停保存路径。等待网页答复时忽略重复回调。客户端没有添加面向任意页面的 JavaScript 原生对象。

### 决策 N3 · Windows 资源升级

先检查每个资源，在游戏目录下临时准备本次变更和对应旧文件。准备完成后逐个替换，最后切换入口。若某个文件发布失败，按相反顺序恢复已替换的旧文件并移除本轮新建的文件。回滚本身遇到文件占用等错误时，启动器保留 `.ft-stage-*` 下按原相对路径布局的备份，并在报错中列出目录。程序不会修改配置目录。此恢复逻辑覆盖已返回的文件系统错误，尚未覆盖突然断电或强制终止进程。

## 任务及验收条件

| 编号 | 检查 | 自动化或手工判据 |
| --- | --- | --- |
| N-01 | Windows 更新释放 | Go 测试覆盖中文和空格路径、内容更新、同内容不重写、保留用户数据、准备阶段中断和入口替换失败时回退。 |
| N-02 | Windows 发布包 | ZIP 完整。EXE 必须为 x64 PE32+ GUI、带资源区，版本资源、清单、说明文件和网页资产匹配。 |
| N-03 | Android 发布包 | 检查 v2/v3 签名、渠道证书摘要、4 字节对齐、包名、版本码、版本名、权限、入口、DEX 以及网页资产逐字节一致。 |
| N-04 | 两端实机 | 断网冷启动，接通生产线，导出再导入文本，切至后台后恢复，退出后重开。应能正常渲染、播放音效、读档、结算离线生产。 |
| N-05 | Android 系统交互 | 横竖屏连续切换，检查刘海边距与键盘，切后台确认静音。打开工具和弹窗，逐次用实体键或系统手势返回，依次检查关窗、取消工具和切后台。旋转后不应重置产线。 |
| N-06 | 包内资源升级 | 使用旧 APK 与离线包的资源启动游戏，保留固定页面路径和独立浏览器配置，升级后重开，检查旧槽迁移、重启、返回键的网页回调和继续生产。 |
| N-07 | Windows 启动器回归 | Windows 专项测试使用临时用户配置，启动器展开内嵌目录，故意改坏入口并重新启动，核对配置文件保留、参数和所有资源。可额外用已安装的 Edge 或 Chrome 在无头模式下检查初始订单。 |
| N-08 | Android 模拟器覆盖 | 测试机先验证新版本纯净安装，再切到旧版本建档。使用同一临时证书签发的 APK 和系统包管理器原地升级 2.4.0 → 2.5.0，检查暂停、委托、航次、返航结算和再次重启。另在 986 台沙盒中启动盐田试车，旋转屏幕，观察 20 秒生产与两次进程内存读数。领取奖励后重启，核对水网和试车进度。恢复生产并强停进程 16 秒，再次冷启动后检查离线生产。参见[执行流程](android-smoke.md) |

本机静态及构建自动化覆盖 N-01 至 N-03。另可用下述脚本复核 N-06。N-04、N-05 须在目标平台另行验证，构建成功和网页模拟无法代替设备验收。

### 离线迁移复测

从 [v1.0.0](https://github.com/nilesthump/FoundryTide/releases/tag/v1.0.0)、[v2.0.0](https://github.com/nilesthump/FoundryTide/releases/tag/v2.0.0)、[v2.1.0](https://github.com/nilesthump/FoundryTide/releases/tag/v2.1.0)、[v2.2.0](https://github.com/nilesthump/FoundryTide/releases/tag/v2.2.0)、[v2.3.0](https://github.com/nilesthump/FoundryTide/releases/tag/v2.3.0) 和 [v2.4.0](https://github.com/nilesthump/FoundryTide/releases/tag/v2.4.0) 的正式附件各取 Android APK 和 Web ZIP。保留原文件名，放在同一个本地目录。准备已通过发行包检查的新版目录、Python Playwright 和 Chromium。在仓库根目录执行下列命令，可用 `FT_CHROMIUM` 指向本地 Chromium 可执行文件。

```bash
python3 -B tests/release.py dist
python3 native/upgrade.py "$HOME/FoundryTide-old" dist
```

默认核验六个版本的十二份旧包。脚本比对固定 SHA-256，按每个来源创建独立浏览器配置，先用旧包建档，再用新包升级、重启。每次只加载当次包内的资源，沿用相同的页面路径和配置目录。复现单个版本的故障时可在命令前加 `FT_UPGRADE_VERSIONS=2.4.0`，也可使用逗号分隔多个完整版本号。发布验收应清除此变量，跑完十二组。

| 旧包 | 建档与升级后保留的状态 |
| --- | --- |
| 全部 | 通过游戏按钮接通断带后暂停。升级后检查存档格式 6、工厂、资金、时钟和历史交付量。v2.3 及更早的存档保持水网研究锁定，海盐晶、燃油消耗和试车进度均为零。再次重启后可返回菜单并恢复生产 |
| v2.0 起 | 主线与沙盒独立，设备和研究列表均保持原样。v2.0、v2.1 保留 854 台，v2.2、v2.3 保留 972 台。v2.4 保留原来的 986 台，旧沙盒不会补建示范水网 |
| v2.1 起 | 主线保留已签约的商会委托 |
| v2.2 起 | 补带前等 8 份铁矿交付，向灯塔湾发船，保留在途订单与回购量 |
| v2.3 起 | 沙盒先向红岩船台完成手动贸易，启动首场赛程，配置赛程优先并保留 5,000 金。升级后检查整份调度状态，包括规则、账本和进行中的赛程 |
| v2.4 | 保留已解锁的水网研究、非零海盐晶与燃油消耗、进行中的盐田试车。升级后与再次重启时均将试车截止时间、初始产量和消耗量与旧档逐项核对 |

Android 分支解包 `assets/` 后在触屏尺寸的 Chromium 下测试。Windows 嵌入资产由 PE 校验覆盖，另用独立 Web ZIP 复测桌面尺寸。十二组均使用隔离存档，不执行 Android 系统安装器或 Windows EXE。系统级覆盖安装另见 N-08。

### Windows 临时配置复测

在 Windows x64 安装 Go 1.22+，从仓库根目录在 PowerShell 执行以下命令。临时副本提供 Go 嵌入目录，原项目和已有游戏目录保持不变。第五项测试检查启动参数和嵌入资产。第六项使用实际的 Windows 浏览器，保留启动器的文件地址和独立配置参数，将窗口启动改成无头运行。若没有浏览器，可省略设置 FT_WINDOWS_BROWSER 的一行，此时该项显示为跳过。

```powershell
$work = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$oldFlag = $env:FT_WINDOWS_BROWSER
Copy-Item native/windows $work -Recurse
Copy-Item web (Join-Path $work web) -Recurse
Push-Location $work
try {
    $env:FT_WINDOWS_BROWSER = '1'
    go test -count=1 -timeout 3m -v .
    if ($LASTEXITCODE -ne 0) { throw 'Windows host test failed' }
} finally {
    Pop-Location
    $env:FT_WINDOWS_BROWSER = $oldFlag
    Remove-Item -Recurse -Force $work
}
```

浏览器进程仅使用临时配置，单次最多等待 40 秒，所有候选合计最多等待 90 秒。该项检查软件渲染与首页订单成功加载，实体窗口、硬件 GPU 与长时间操作需按 N-04 在目标设备上复核。

## Linux 构建

通用依赖为 Bash、Python 3.10+、Inkscape、zip。Windows 构建另需 Go 1.22+、ImageMagick 7、MinGW 的 x86_64-w64-mingw32-windres。Android 构建需 JDK 21、Android SDK Platform 36 和 Build Tools 35.0.1。运行目录为仓库根目录。

版本号以 `native/android/AndroidManifest.xml` 的 versionName 为准。每次对外发布时同时递增 Android versionCode，更新 `native/windows/` 的 app.rc、app.manifest、README.txt。打包前执行 `python3 tools/native-check.py --version` 验证一致性。构建脚本根据该版本号自动命名产物。

```bash
python3 tools/native-check.py --version
bash tools/native-build.sh windows
export ANDROID_HOME="$HOME/Android/Sdk"
export FOUNDRY_SIGNING_KEY="$HOME/.keys/foundry.p12"
# 已公开版本的证书指纹。不得用新的临时密钥覆盖正式发布渠道。
export FOUNDRY_CERT_SHA256=ef08656cd9cbedfba4d31246f00a6deadad8e508dec17116dead996f0a91f21c
read -rs -p 'Key password: ' FOUNDRY_KEY_PASS
export FOUNDRY_KEY_PASS
bash tools/native-build.sh android
# 完成所有构建后使用 unset FOUNDRY_KEY_PASS 清理当前 shell 的口令变量。
```

也可在配置好签名环境后执行 `bash tools/native-build.sh both`。工具自动执行包结构和资源检查，可用 `ANDROID_JAR` 与 `ANDROID_TOOLS` 指定平台 Jar 和 Build Tools 目录。提供 `FOUNDRY_CERT_SHA256` 时会将签名证书指纹与指定渠道核对，失败时不会用新包覆盖 dist 里的上一次构建。私钥使用 PKCS12 格式、别名 foundry，私钥文件、口令和临时构建目录均应保留在仓库之外。

## 打包公开发行版

准备与既有正式版一致的签名材料和 Android 构建环境，在仓库根目录运行以下命令。发布脚本只生成本地文件，不向 GitHub 上传。

```bash
bash tools/release.sh
unset FOUNDRY_KEY_PASS
python3 -B tests/release.py dist
(cd dist && sha256sum -c SHA256SUMS.txt)
```

默认输出目录为 `dist/`，也可设置 `FOUNDRY_DIST` 指向独立的空目录。每个版本使用专用目录，避免旧附件混入新发布。新版 Windows、Android、离线网页只有三个安装包，另附 `SHA256SUMS.txt`。网页包解压后从根目录的 `index.html` 进入。

1. `tests/release.py --preflight` 检查游戏源目录，拒绝符号链接、敏感文件名、可识别的私钥头、PKCS12 标头、官网目录与演示视频，检查离线入口是否引用未入包资源、外部依赖、重复脚本或颠倒商会、船队、水务及仿真加载顺序。
2. `tools/release.sh` 将游戏资源复制到临时工作目录，三个包共用这一份输入。生成三个安装包的 SHA-256 清单。
3. `tests/release.py` 复用平台检查器，对照当前 `web/` 内容核验发行包。Web 和 APK 核对准确的文件清单，Windows 核验 PE 中的资源路径和内容。Android 额外核对首次公开发行的签名证书。只有通过检查的文件会移入输出目录。
4. 公开附件仅包含三个包和摘要文本。单独运行 `python3 -B tests/release.py dist` 会拒绝输出目录任何额外文件。需要 Android SDK Build Tools 验证 APK，验收时无需访问签名私钥或口令。

## 官网与客户端边界

GitHub Pages 的根 `index.html` 为官网，`site/` 存放站点样式和实机演示录像，网页试玩入口为 `web/index.html`。离线双端只打包 `web/` 目录。修改官网、录制新版视频无需更新客户端。修改游戏脚本和素材后，应重新构建并核验所有平台的安装包。
