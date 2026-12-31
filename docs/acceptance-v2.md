# v2.0.0 群岛工业时代 · 验收记录

2026-12-31。执行环境为 Linux x86-64，Node.js 24，Go 1.27.5，Python 3.12，Chromium 与 Playwright。平台制品由交叉编译和包结构检查覆盖。上一版本报告见 [v1.0.0](acceptance.md)。编号和判据见[任务表](spec-tasks.md)和[测试定义](testing.md)。

## 游戏与存档

| 范围 | 实测 | 重跑入口 |
| --- | --- | --- |
| 规则、拓扑、模型和场景 | 46 项通过，失败 0，跳过 0。涵盖投影、遮挡、转向、跨区连接、地板缓存、物流、研究、蓝图、离线恢复和紧凑快照。 | `node --test tests/*.test.js` |
| 新档回归 | 第一章连续 250 次，含 2,385 次恢复和 806 次暂停，全部进入下一章。 | `node tests/soak.js` |
| 完整主线 | 6 章 36 单，再测通关后 10 期合约。按推荐工程顺序执行，36 单共消耗 12,766 个模拟秒。该数值不含人类规划时间，并行建设、改造和倍速均会改变实际用时。 | `tests/sim.campaign.test.js`、`tests/sim.demo.js` |
| 沙盒来源 | 从零执行公开建造、研究、领奖命令，补齐全部 17 项工程。854 台设备、37 对航线、11 项研究、526 件在途或机内物料。重复生成结果逐字节一致。 | `python3 tools/seed.py --check` |
| 八小时补产 | 成熟工厂样本增产 2,215 艘远洋船。另以 16,384 格全部布设测试紧凑存档与补算。满格测试仅计逻辑和序列化，未据此推断手机帧率。 | `tests/sim.stress.test.js`、[规则说明](simulation.md) |
| 原版迁移 | 从 v1.0.0 标签的模拟器生成 15 个样本，覆盖初始、6 次待领奖与领奖后、自由建设和暂停。零时差、13.61 秒及八小时共 45 组新旧引擎对照一致，已排除新增字段和空缓存默认值。通关旧厂从第 7 单继续。 | [旧档对照步骤](testing.md) |

## 界面和实录

- `tests/ui.py` 在 1440×900、390×844 和 844×390 三种视口通过 CPU 绘制路径。桌面另经 WebGL 路径复测。验证首单、回收重铺、镜头、暂停、倍速、导入导出、后台与刷新恢复。
- `tests/expansion.py` 在 1280×720、390×844 和 844×390 通过。实测两个存档互不覆盖、锁定设备引导、工程报价、十二港航图、解绑和恢复航线、两点连铺、蓝图框选与旋转。第一次放置故意与风机冲突，检查零扣款与零铺设的事务规则，再改到空位成功建造。
- 单独在离线浏览器中破坏主档，成功从备份恢复暂停的 20 台工厂。点击生产报告中的故障坐标能跳转，修复后观察近 60 模拟秒出货量，切换存档清空采样。
- `tests/portal.py` 在 1440×900 和 390×844 验证本地站点的播放、五处跳转、两个入口和横向溢出。站点录像由 `tools/record.py` 驱动 Chromium 实际运行游戏，控制界面操作、相机和逐帧时间。五段画面剪接后加入随游戏发布的海港环境声。分辨率 1280×720，16 帧/秒，共 624 帧、39 秒。该帧率为视频编码参数。
- `bash tools/check.sh` 在启用 Go 工具链后通过。它包含仿真、压力、存档、主线重放、静态资源、站点录像和启动器测试。浏览器回归可用 `bash tools/check.sh --browser` 重跑。

## 平台和发行

`bash tools/release.sh` 与 `python3 -B tests/release.py dist` 通过，三端使用同一份 58 文件客户端。Windows ZIP 内含 x64 PE 与运行说明，Android 包名和签名证书沿用 v1，版本码提升至 2，未申请联网权限。Web ZIP 以 index.html 为入口。录像、测试数据与私有签名文件排除在客户端之外。

| 自定义附件 | SHA-256 |
| --- | --- |
| FoundryTide-2.0.0-Android.apk | `9af7e7ae669ef421c38fb5a5b671debe28622b10946767385a7080a058b03c1a` |
| FoundryTide-2.0.0-Web.zip | `02fa1e566153227c071446a4b8f21e2ae6c15817c908bbf509e4ddd2121ab6ac` |
| FoundryTide-2.0.0-Windows-x64.zip | `13e83e4f37831c4b1d05bc282a1606d3d4c05e89c8a1bb1a7f44473ced91d7d9` |

[官网](https://nilesthump.github.io/FoundryTide/?v=2.0.0) · [发行附件](https://github.com/nilesthump/FoundryTide/releases/tag/v2.0.0) · [实录](https://nilesthump.github.io/FoundryTide/site/gameplay.mp4)

未覆盖 Windows 和 Android 物理设备安装、系统级覆盖升级、实际 GPU 温度与长期帧率。Windows 程序未作 Authenticode 签名。海面货船是航线可视化，经过遮挡物时隐藏，发收港库存由确定性仿真单独结算。
