# 客户端构建与验收

## 决策 N1 · 同一份 WebGL 客户端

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

## 任务及验收条件

| 编号 | 检查 | 自动化或手工判据 |
| --- | --- | --- |
| N-01 | Windows 更新释放 | Go 测试覆盖中文和空格路径、内容更新、同内容不重写及保留用户数据。 |
| N-02 | Windows 发布包 | ZIP 完整。EXE 必须为 x64 PE32+ GUI、带资源区，封装内容与网页一致。 |
| N-03 | Android 发布包 | 检查签名、4 字节对齐、包名、版本、权限、入口、DEX 以及网页资产逐字节一致。 |
| N-04 | 两端实机 | 断网冷启动，接通生产线，导出再导入文本，切至后台后恢复，退出后重开。应能正常渲染、播放音效、读档、结算离线生产。 |
| N-05 | Android 系统交互 | 横竖屏连续切换，检查刘海边距与键盘，切后台确认静音。旋转后不应重置产线。 |

本机自动化覆盖 N-01 至 N-03。N-04、N-05 须在目标平台另行验证，构建成功和网页模拟无法代替设备验收。

## Linux 构建

通用依赖为 Bash、Python 3.10+、Inkscape、zip。Windows 构建另需 Go 1.22+、ImageMagick 7、MinGW 的 x86_64-w64-mingw32-windres。Android 构建需 JDK 21、Android SDK Platform 36 和 Build Tools 35.0.1。运行目录为仓库根目录。

```bash
# 可选其一，也可在配置签名后用 both
bash tools/native-build.sh windows
export ANDROID_HOME="$HOME/Android/Sdk"
export FOUNDRY_SIGNING_KEY="$HOME/.keys/foundry.p12"
mkdir -p "$(dirname "$FOUNDRY_SIGNING_KEY")"
read -rs -p 'Key password: ' FOUNDRY_KEY_PASS
export FOUNDRY_KEY_PASS
# 仅首次创建独立分发渠道时生成。升级已发布版本必须复用原密钥。
keytool -genkeypair -alias foundry -dname 'CN=Foundry Tide' -keyalg RSA -keysize 3072 \
  -validity 10000 -storetype PKCS12 -keystore "$FOUNDRY_SIGNING_KEY" \
  -storepass:env FOUNDRY_KEY_PASS
bash tools/native-build.sh android
unset FOUNDRY_KEY_PASS
```

脚本会自动执行相应构建检查。可用 `ANDROID_JAR` 和 `ANDROID_TOOLS` 指定平台 Jar 与 Build Tools 目录。CI 使用受保护的密钥文件和环境变量，禁止向仓库、构建日志或发布包写入密钥及密码。产物位于 `dist/`。

## 公开网页

修改 web 目录后运行 `python3 tools/pages.py` 同步项目根入口并更新脚本内容版本号，避免浏览器复用旧版渲染入口。GitHub Pages 使用 main 根目录，入口的 base 链接指向 web 子目录。部署成功后运行 `python3 tools/public-check.py` 逐字节检查。平台端和离线网页包直接使用 web/index.html，可用本地文件协议打开。
