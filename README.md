# 潮汐铸造 · Foundry Tide

**v2.0.0　群岛工业时代**　单机 3D 工业自动化建造游戏，支持 Windows、Android 和浏览器。

[观看 39 秒实机演示](https://nilesthump.github.io/FoundryTide/?v=2.0.0#gameplay)　·　[接管工业沙盒](https://nilesthump.github.io/FoundryTide/web/index.html?v=2.0.0&mode=sandbox)　·　[进入主线](https://nilesthump.github.io/FoundryTide/web/index.html?v=2.0.0&mode=campaign)　·　[下载 v2.0.0](https://github.com/nilesthump/FoundryTide/releases/tag/v2.0.0)

[![东锻重工的并列产线，点图播放游戏实录](site/poster.jpg)](https://nilesthump.github.io/FoundryTide/?v=2.0.0#gameplay)

从接通一条传送带开始，在 128 × 128 的连续海域建设跨岛工厂。开采铁矿、铜矿、石英砂和原油，经冶炼、精密加工与跨海运输，把芯片、发动机等材料送入远洋船厂。风机出力随潮位改变，低潮时要给高耗能机组留足电力。

## 两种开局

| 入口 | 适合的玩法 |
| --- | --- |
| 主线 | 6 章 36 单，从断带修复逐步扩展到 12 个港区。按真实交付验收，通关后继续接滚动长约。 |
| 工业沙盒 | 从通关存档接管 854 台设施和 37 对航线。所有研究已开放，资金、建造成本、配方、运力和电力规则照常生效。 |

两个模式分槽自动保存。主线沿用 v1 存储位置，旧版已完成 6 单的港区可从第 7 单继续。首次读取后使用新版格式保存，降级前请保留旧版导出文本。蓝图和声音设置由本机的两个存档共用。

## 第一艘远洋船

1. 在初潮港点金色加号修复中断的传送带，等右侧仓库收到 7 块铁锭后领取奖励。点左上角订单名称查看改造顺序。
2. 把齿轮与线圈送进组装机。选择机台查看库存、缺料、出料口、升级和拆除。拆除全额退款，机内货物会清空。
3. 用航图跳到铜矿、砂矿和油田。达到累计出货条件后在研究中解锁技术。共 11 项研究、21 种设施和 18 种货物。
4. 选择工程核对选址、清单、地块冲突、研究与预算。17 项工程可以批量施工或自行搭建。把发运港和接收港设为同一频道，最多可配 99 对。下游堵塞会传回上游。
5. 点顶部资金和电力读数，查看近 60 模拟秒出货与异常坐标。维护三路供料，让船厂持续交付，再扩充产能应对远洋长约。

| 操作 | 方式 |
| --- | --- |
| 搭建 | 底栏按基础、材料、精工和物流分类，手机可横滑。海面自动铺平台，采矿机只能放在矿脉上。 |
| 批量施工 | 从蓝图选择两点连铺或框选图纸。可保存 20 张 32 × 32 以内的图纸，粘贴前可旋转。图纸从一级开始建造，航线重新配对。 |
| 镜头 | 拖动平移，滚轮或双指缩放，航图可切换港区。 |
| 快捷键 | 1–9 选设备，R 旋转设备或图纸，Q 转镜头，空格暂停，Esc 取消或关闭窗口。 |
| 生产 | 前台支持 1×、2×、4×。每次离线最多按 1× 补算 8 小时，暂停后离线停产。 |
| 保存 | 每 15 秒、编辑后及转入后台时保存。菜单可手动保存和复制工厂文本。不同设备与平台使用独立存储，请在卸载或清理数据前导出。避免多个窗口同时写同一槽。 |

## 运行

- Windows 10/11 x64 解压后启动 FoundryTide.exe。优先使用已安装的 Edge 或 Chrome 独立窗口。程序未做 Authenticode 签名。
- Android 8.0 及以上需要可用的系统 WebView。APK 沿用原签名，不需要网络权限。
- 直接访问 [GitHub Pages](https://nilesthump.github.io/FoundryTide/)，或解压 Web 包打开 index.html。无法创建 WebGL 上下文时自动使用 CPU 三维渲染，密集港区的流畅度会降低。

## 持续开发

[同类调研](docs/research.md) · [ADR](docs/adr.md) · [UML 与架构](docs/architecture.md) · [需求和任务](docs/spec-tasks.md) · [模拟规则](docs/simulation.md) · [美术音效](docs/art.md) · [客户端构建](docs/native.md) · [回归测试](docs/testing.md) · [验收记录](docs/acceptance-v2.md) · [后续计划](docs/roadmap.md)

新增配方、地区、技术、工程和订单从 [内容目录](web/catalog.js) 开始。生产逻辑在 [仿真模块](web/sim.js)，建造事务、三维场景和界面分别维护。沙盒由测试程序执行实际生产与交付生成，进入游戏后继续正常模拟。

在项目根目录使用 Node.js 24、Python 3、Go 1.22+、Bash 以及 FFmpeg。浏览器用例另需 Python Playwright 和 Chromium，环境变量 FT_CHROMIUM 可指向已安装的可执行文件。

```sh
bash tools/check.sh
bash tools/check.sh --browser
python3 tools/seed.py
bash tools/movie.sh
```

第一条运行仿真、模型、长流程、沙盒再现、网站和启动器检查。第二条增加浏览器回归。后两条仅在需要更新沙盒或重录视频时执行。制作三端发行包见[构建说明](docs/native.md)。官网录像只放在 site 目录，不增加客户端安装包体积。

项目采用 AI 辅助设计、编程、建模和测试。三维设备与地标使用参数化几何。随包附带 [Three.js 0.160.1 的 MIT 许可](web/vendor/three.LICENSE)，第三方许可仅覆盖相应依赖。
