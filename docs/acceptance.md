# 1.0.0 验收记录

2026-12-31。范围包括离线模拟、WebGL 与 CPU 两条绘制路径、触屏和桌面操作、宿主打包以及公开网页。环境为 Linux x86-64、Node.js 24.24.0、Go、JDK、Android SDK、Chromium 138 和 Playwright。物理设备状态见末节。

| 项目 | 实测结果 | 证据或重跑入口 |
|---|---|---|
| A01 同类调研 | 核对三款官方资料，整理生产、物流和空间策略 | [调研](research.md) |
| A02 模块契约 | 核心在无图形环境运行，分段推进、重新建图与状态回放一致 | [模拟接口](simulation.md) |
| A03 美术与声音 | 8 类机械和 5 种货物的边界、动画、共用资源检查通过。独立海面模型和动态连接测试通过。环境音解码、循环素材与开关经过检查 | [美术规范](art.md)、tests/models.test.js、tests/models.coast.test.js |
| A04 视觉与输入 | 1440×900、390×844、844×390 画面已检查。WebGL 桌面及两种触屏布局通过交互路径。禁用 WebGL 后复测 3 种画面和竖屏交互 | [实绘](factory.png)、tests/ui.py、tests/world.test.js |
| A05 双平台 | Windows PE32+ x64 GUI、资源段、解包与路径测试通过。APK 清单、DEX、无权限、对齐、v2/v3 签名通过。三个包内 27 个游戏文件逐个匹配 | tools/native-build.sh、tools/native-check.py、[构建](native.md) |
| A06 持久化 | 回拨、暂停、8 小时封顶、错误导入和重复恢复均通过。以新页面壁钟前移 60 秒验证重载后补算 | tests/sim.stress.test.js、tests/ui.py |
| A07 单机 | 预热 7 段带上有货，默认布局立即补带后约 16 秒首单达标。主线六单通过，结束后可继续建设 | tests/sim.test.js、tests/soak.js |
| A08 公开交付 | 公开 main 分支、Pages 站点、发行包与摘要文件分别核对。最终资产清单由 GitHub Release 提供 | [网页](https://nilesthump.github.io/FoundryTide/)、[版本](https://github.com/nilesthump/FoundryTide/releases/tag/v1.0.0)、tools/public-check.py |
| A09 建模与追踪 | 11 项 ADR、类图、时序图、状态图与需求表已归档 | [决策](adr.md)、[UML](architecture.md)、[需求](spec-tasks.md) |
| A10 测试定义 | Node 23 项通过、失败 0，Go 2 项通过。独立随机行程 250 次，成功 250 次，含 2385 次存档恢复和其中 806 次暂停恢复 | 下方命令 |
| A11 发布边界 | 已验证玩法、页面与二进制结构，保留实机待验项 | 下方说明 |

## 可复现命令

在仓库根目录运行。浏览器测试使用 Playwright 的 Chromium，可通过 FT_CHROMIUM 指定可执行程序。完整尺寸截图用 capture，交互用缩小的像素密度，CSS 视口不变。交互脚本对本地入口关闭网络。

```sh
node --test tests/*.test.js
node tests/soak.js
python3 tests/ui.py capture
python3 tests/ui.py
FT_CPU=1 python3 tests/ui.py capture
FT_SCREEN=phone FT_CPU=1 python3 tests/ui.py
python3 tools/public-check.py
```

UI 用例执行补带、暂停、转镜头、缩放与定位、订单窗口、坏档拒绝、有效快照导入、刷新、复工、四倍速首单、领奖、旋转、拆除、补装熔炉、手动保存、离线恢复及音频开关。三维测试另覆盖四朝向射线反投影、带端接拆、动态画面只读仿真和拖船避让。

## 发行检查

- Android 包名为 io.github.nilesthump.foundrytide，版本码 1。签名证书 SHA-256 为 ef08656cd9cbedfba4d31246f00a6deadad8e508dec17116dead996f0a91f21c。签名私钥与口令均未收入仓库或公开附件。
- Windows 版未做 Authenticode 签名。支持 Windows 10/11 x64，优先使用 Edge 或 Chrome。Web 版和平台端存档互相独立。
- 下载安装包后与同版本 SHA256SUMS.txt 比对。开发环境缺少可用的 Windows 桌面和 Android 实体机，未在真机验证安装、性能、长时稳定性和系统休眠恢复。浏览器视口与系统生命周期事件模拟仅覆盖客户端行为。CPU 模式运动流畅度依设备而异。
