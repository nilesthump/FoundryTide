# 潮汐铸造 · Foundry Tide

在一座有三条半成品产线的海上工厂里，接通第一条传送带，逐步建立矿石、铁锭、齿轮、线圈和动力核心的生产网络。低潮时风机出力下降，缺电会拖慢全厂。最后一单要求在连续 60 秒内交付 12 枚动力核心。

**[直接游玩](https://nilesthump.github.io/FoundryTide/)**　·　[Windows 和 Android 下载](https://github.com/nilesthump/FoundryTide/releases/latest)　·　[验收记录](docs/acceptance.md)

![游戏实绘，首条产线中间留有一处待修复断带](docs/factory.png)

## 第一次游玩

1. 点金色加号补上首条断带。看到铁锭进入右侧出货仓后，等待订单达到 7 件，点击领取奖励。
2. 点左上订单看改造顺序。按提示回收中间产线的部分传送带，依次安装熔炉和冲压机。绿色端灯表示入口接通，橙色挡板表示出口尚未接通。
3. 在第三条线上绕制线圈。把齿轮和线圈都送到组装机，再为齿轮增设分流支线。卡住时点设备检查原料和出口。回收退还全部投资，同时清空本机物料。
4. 低潮时观察顶部电力。增建风机、升级瓶颈机台以稳定供货。六单完成后可自由建设。任务只验收实际交付，允许自选路线。

## 操作与存档

| 功能 | 方式 |
|---|---|
| 搭建 | 点击底栏选设施，再点地面。海面自动铺平台，矿机只能放在矿脉上。手机可左右滑动底栏。 |
| 检修 | 点击机器查看库存、加工、旋转、升级与回收。选择建造后可连续点放。 |
| 镜头 | 拖动平移、滚轮或双指缩放。右侧工具可转动镜头并回到中心。 |
| 键盘 | 1–9 选设备，R 旋转设备，Q 转镜头，空格暂停，Esc 取消或关闭窗口。 |
| 生产 | 可选 1×、2×、4×。单机本地计时，每次离线最多结算 8 小时，离线按 1× 推进，暂停则不结算。 |
| 保存 | 每 15 秒、改造后及转入后台时自动存档。右上菜单可手动保存和复制存档文本。各端存档独立，避免同时打开多份。 |

## 运行与测试

- Windows 10/11 x64 解压后启动 FoundryTide.exe。优先使用已安装的 Edge 或 Chrome 独立窗口。程序未做 Authenticode 签名。
- Android 8.0 及以上需要系统 WebView 和 OpenGL ES 3。安装 APK 后可首次离线运行。卸载或清数据前先导出存档。
- Web 版直接打开 Pages。也可解压离线网页包，打开 index.html，无需账号和后端。无法使用 WebGL 时会自动使用软件三维渲染，画面流畅度可能降低。

在仓库根目录使用 Node.js 20+ 执行下列测试。浏览器测试另需 Python、Playwright 和 Chromium，可通过 FT_CHROMIUM 指向已安装的浏览器。

```sh
node --test tests/*.test.js
python3 tests/ui.py
python3 tests/ui.py capture
```

[同类调研](docs/research.md) · [架构决策](docs/adr.md) · [UML 与模块](docs/architecture.md) · [需求与测试追踪](docs/spec-tasks.md) · [仿真](docs/simulation.md) · [美术与音效](docs/art.md) · [双平台构建](docs/native.md)

本项目采用 AI 辅助设计、编程、建模和测试。场景和设备以参数化几何构建。随包附带 [Three.js 0.160.1 的 MIT 许可](web/vendor/three.LICENSE)，第三方许可仅覆盖相应依赖。
