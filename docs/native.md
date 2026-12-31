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

## 从 1.0.0 覆盖升级

Android 沿用包名 `io.github.nilesthump.foundrytide`、原签名证书和资产入口。2.0.0 的 versionCode 为 2，允许从版本码 1 覆盖安装。保留既有应用数据，卸载前请先导出存档。Windows 沿用原始文件路径、浏览器配置目录和页面地址。存档格式迁移在游戏逻辑层完成，两个宿主不解析或清空存档。

发布前在旧版留一份包含在途货物的存档，关闭应用，直接安装升级版。分别验证从旧版恢复的机器数量、库存、资金和订单，并在新版继续生产、重启后再次读取。Android 升级验证可用 `adb install -r dist/FoundryTide-2.0.0-Android.apk`，不应先卸载旧包。Windows 应在与旧版相同的浏览器环境内验证。

## 任务及验收条件

| 编号 | 检查 | 自动化或手工判据 |
| --- | --- | --- |
| N-01 | Windows 更新释放 | Go 测试覆盖中文和空格路径、内容更新、同内容不重写及保留用户数据。 |
| N-02 | Windows 发布包 | ZIP 完整。EXE 必须为 x64 PE32+ GUI、带资源区，版本资源、清单、说明文件和网页资产匹配。 |
| N-03 | Android 发布包 | 检查 v2/v3 签名、渠道证书摘要、4 字节对齐、包名、版本码、版本名、权限、入口、DEX 以及网页资产逐字节一致。 |
| N-04 | 两端实机 | 断网冷启动，接通生产线，导出再导入文本，切至后台后恢复，退出后重开。应能正常渲染、播放音效、读档、结算离线生产。 |
| N-05 | Android 系统交互 | 横竖屏连续切换，检查刘海边距与键盘，切后台确认静音。旋转后不应重置产线。 |

本机自动化覆盖 N-01 至 N-03。N-04、N-05 须在目标平台另行验证，构建成功和网页模拟无法代替设备验收。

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

1. `tests/release.py --preflight` 检查游戏源目录，拒绝符号链接、敏感文件名、可识别的私钥头、PKCS12 标头、官网目录与演示视频。
2. `tools/release.sh` 将游戏资源复制到临时工作目录，三个包共用这一份输入。生成三个安装包的 SHA-256 清单。
3. `tests/release.py` 复用平台检查器，对照当前 `web/` 内容核验发行包。Web 和 APK 核对准确的文件清单，Windows 核验 PE 中的资源路径和内容。Android 额外核对首次公开发行的签名证书。只有通过检查的文件会移入输出目录。
4. 公开附件仅包含三个包和摘要文本。单独运行 `python3 -B tests/release.py dist` 会拒绝输出目录任何额外文件。需要 Android SDK Build Tools 验证 APK，验收时无需访问签名私钥或口令。

## 官网与客户端边界

GitHub Pages 的根 `index.html` 为官网，`site/` 存放站点样式和实机演示录像，网页试玩入口为 `web/index.html`。离线双端只打包 `web/` 目录。修改官网、录制新版视频无需更新客户端。修改游戏脚本和素材后，应重新构建并核验所有平台的安装包。
