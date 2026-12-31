# 潮汐铸造 v2.1.0 港务商会 · 验收记录

2026-12-31。判据见[本版 ADR、UML、需求与任务](iteration-2.1.md)。Linux x64 上运行仿真、打包及离线 Chromium，另有 GitHub 托管系统的测试工作流。未把脚本游玩时间视为人类通关耗时，未把浏览器视窗当作实体手机。

## 本地执行记录

| 项目 | 结果 | 依据 |
| --- | --- | --- |
| A24–A26 商会账本 | 通过。签约前出货不抵扣新单。委托与主线可并行，专精不会追溯修改已签条款。最后一个有效生产拍、微秒边界、离线、暂停、成功与逾期都有测试。沙盒确实有能交付与会违约的选择 | [商会用例](../tests/commerce.test.js) |
| A27 预估 | 通过。在已有在途物料的暂停厂副本中分段推演，逐品类对照独立连续生产。原档字节未变。初始布局稳健单预计可完成，加急单缺铁锭。另验 37 个主线节点 × 3 个报价，111 次试算与对应实际结算一致，详见[船期复测](commerce.md#船期复测) | [副本测试](../tests/desk.test.js)、[界面](../tests/desk.py) |
| A28 迁移 | 通过。8 份历史快照分别跑 0、13.61 和 28,800 秒，共 24 组。另对 v1 和 v2 正式 APK、Web ZIP 解包后进行 4 组离线浏览器升级及重启 | [历史样本](../tests/commerce.fixtures.js)、[升级驱动](../native/upgrade.py) |
| A29 故障恢复 | 通过。写主档或写备份时空间不足均保留主档。单档损坏恢复，双档损坏阻止写入，可查看文本后确认恢复。旧窗口与已经失效的确认不能覆盖新快照。两个窗口同时写入同一瞬间仍有竞态 | [存储用例](../tests/desk.test.js) |
| A30 追踪 | 通过。检查输入面、分流、阻塞、断航、配方不符、环路、最短路径、跨区双向追踪。16,384 格连续传送带无需递归 | [追踪用例](../tests/diagnose.test.js) |
| A31 图纸 | 通过。命名、旋转和文本往返、旧簿迁移、坏数据拒绝、预算和地块变化复查、失败回滚。设备等级与机内货物不复制 | [图纸用例](../tests/plans.exchange.test.js) |
| A32–A33 画面与操作 | 通过。CPU 路径在 1280×720、390×844、844×390、320×640 视窗，用鼠标或触屏操作完成提示、切换夜晚、签单、结算、买专精、解约、偏好持久化与双坏档恢复。1280×720 另跑 Chromium WebGL 软件驱动。原设备遮挡、屏幕投影与连接重建回归通过 | [浏览器用例](../tests/desk.py)、[模型与世界](../tests) |
| A34 Windows | 交叉构建与安装回滚测试通过。打包程序为未签名的 x64 应用，使用本机浏览器。[Windows 托管测试](https://github.com/nilesthump/FoundryTide/actions/workflows/verify.yml)已在初版 83e4ae8 通过 6 项，使用 msedge.exe 检测隔离资源和首单 | [平台检查](native.md) |
| A35 Android | APK 构建、对齐、包名、版本码 3、权限及 v2/v3 签名校验通过，证书与旧版一致。[Android 托管检查](https://github.com/nilesthump/FoundryTide/actions/workflows/android-smoke.yml)使用临时签名与测试探针。正式 APK 不含探针 | [模拟器范围](android-smoke.md) |
| A36 实录与发布 | 官方站本地 1440×900、390×844 两种视窗均可播放、跳转五个章节并进入对应模式。三端比对 65 份游戏资产通过。视频 1280×720、16 fps、384 帧、24 秒，有 AAC 音轨，保留上一版 39 秒实录 | [官网测试](../tests/portal.py)、[版本页](https://github.com/nilesthump/FoundryTide/releases/tag/v2.1.0) |

## 回归与复测

- `bash tools/check.sh` 完成 74 项 Node 测试，零失败、零跳过。另跑 250 次首章通关、2,385 次恢复、806 次暂停。正常命令跑完 36 单并重建 854 台设备、37 条航线沙盒，结果与随包种子逐字节一致。成熟厂 8 小时补算增产 2,215 艘远洋船。满格紧凑快照 725,941 字符。
- 新版 UI 可单跑 `python3 tests/desk.py`，增加 `FT_GPU=1 FT_WIDTH=1280` 走 WebGL。浏览器回归设置及三端工具链见 [README](../README.md) 和[宿主说明](native.md)。
- `bash tools/release.sh` 生成三包和 SHA256SUMS.txt。用 `python3 tests/release.py dist` 检查发行包。旧版四包放入一个目录后，用 `python3 native/upgrade.py 旧包目录 dist` 复测包内资源升级。此项在 Chromium 中运行，不代表 Android 系统覆盖安装。
- 发布后使用 `python3 tools/public-check.py 提交号` 对比官网字节，匿名下载三包和 SHA256SUMS.txt 后重跑发行检查。录制驱动只控制游戏时钟、相机与输入，五段独立录制剪辑，配游戏环境音，帧率不能作为硬件基准。

## 发布候选的系统级复查

客户端、宿主和测试驱动对应 [fc0553a](https://github.com/nilesthump/FoundryTide/commit/fc0553aa672757a051c2ef0834c4e6b74a3e09a4)。本记录和性能脚本不改动发行资源。

- [Windows 和 Linux](https://github.com/nilesthump/FoundryTide/actions/runs/52952071843) 通过。Windows 托管机中 6 项均成功，实际用 Edge 无头模式读取隔离路径下的离线游戏，检出 01 / 36。尚未用有窗口的发行程序做整段手动通关。
- [Android 14 x86_64 模拟器](https://github.com/nilesthump/FoundryTide/actions/runs/52952071927) 通过。前两轮初版系统返回键测试超时。修订后明确启用 Android 返回回调，在一次性模拟器中把全屏提示标记为已读，验证游戏持有输入焦点。测试版在系统 WebView 113.0.5672.136 下走 WebGL，返回键关闭菜单，切后台并强制停止进程，再冷启动。三次读数均为第 44 拍、拍内 16,666 微秒、245 金币、20 台设备、合同 g2-0-0-0-none。未据此认定之前失败的唯一原因。
- [官网部署](https://github.com/nilesthump/FoundryTide/actions/runs/52952069497) 成功。通过公开网址比对 71 个文件，包括新版实录和归档实录。首页播放器和两种游戏入口均在本地两种视窗复测。
- 发行包通过本地二次核验，使用原证书的 APK 与 CI 临时测试包分开构建。下载后可按 [SHA256SUMS.txt](https://github.com/nilesthump/FoundryTide/releases/download/v2.1.0/SHA256SUMS.txt) 检查公开文件。

## 软件渲染抽测

在 Linux x86-64 的 Chromium 138.0.7204.0 禁用 WebGL，1280 × 720、固定初始镜头。执行 [frame-times.py](../tools/frame-times.py)，跳过首 10 次绘制，各取 80 个连续绘制间隔。记录的是浏览器内绘制入口调用频率，受场景、系统调度与游戏帧率上限影响。该数据不代表 GPU 合成帧率或玩家设备性能。

| 画面 | 间隔中位数 ms | P95 ms | 每秒绘制 |
| --- | --- | --- | --- |
| 首港 | 66.7 | 67.1 | 14.9 |
| 首港节能 | 99.9 | 100.3 | 10.4 |
| 沙盒 | 144.4 | 156.2 | 6.8 |
| 沙盒节能 | 103.5 | 113.4 | 9.5 |

大厂的软件后备路径仍明显卡顿。小厂受节能档目标帧率限制。优先在低端实体设备测量 GPU 帧耗，再评估静态几何复用、动态遮挡更新和阴影开销。

## 商业化边界

本版适合作为单机公开测试版。仍缺实体设备的覆盖升级和长时间运行数据、目标机型的发热与帧耗、真实新手盲测、后期经济平衡与留存样本。当前工厂升级路线、候选支链和后续验收见[路线图](roadmap.md)。
