# 技术栈与运行时 · v2.5.0

[决策记录](adr.md) · [规格与追踪](spec-tasks.md) · [测试定义](testing.md) · [迭代路线](roadmap.md) · [第一版 UML](v1/architecture.md)

三端都从 `web/index.html` 启动同一套静态资源。构建工具在开发机运行，玩家设备无需 Node、账户或游戏服务。Pages 根页面提供实机演示和入口。单机生产、订单及导入导出均在客户端完成。

## 技术栈

| 层次 | 实现 | 运行方式 |
| --- | --- | --- |
| 生产模拟 | 原生 JavaScript，固定 250 毫秒一拍 | [工厂时钟](../web/sim.js)在主线程按经过时间推进。输入、产量和发电按规则计算。镜头不决定哪些设备运行 |
| 3D 图形 | Three.js 0.160.1、WebGL、GLSL | 正交相机、三角网格、阴影和深度缓冲。缺少 WebGL 时改用 [CPU 光栅器](../web/raster.js)，同场景几何与遮挡顺序 |
| 交互与声音 | HTML、CSS、DOM 事件、Web Audio、HTMLAudioElement | 鼠标、键盘与触摸。操作音由振荡器生成，环境声来自随包的 harbor.mp3 |
| 本地存储 | JSON、localStorage、[Vault](../web/vault.js) | 主线和沙盒各自保存主档及备份。格式 6 可读取格式 1–5。离线最多重演八小时，按模拟时钟推进生产、交易与试车 |
| Windows | Go 1.22+，嵌入式网页资源，Win32 版本资源 | [启动器](../native/windows/main_windows.go)释放文件到用户目录，调用本机 Edge 或 Chrome。网页运行时随系统浏览器更新 |
| Android | Java、Activity、Android System WebView | [宿主](../native/android/MainActivity.java)从 APK assets 读游戏，共用应用私有 DOM 存储。最低 API 26，目标 API 36 |
| 构建与测试 | Node.js、Python、Playwright、Go test、Android SDK、FFmpeg、GitHub Actions | Node 可直接运行无界面工厂。Python 编排升级检查、浏览器测试与实机录制，FFmpeg 编码官网视频 |

开发机需要这些构建工具。玩家只需可用的浏览器或相应平台包。没有账号、远程数据库或持续运行的游戏服务器。核心模拟和绘制共用主线程。离线重演会定期让出主线程，校验、重建和大跨度镜头跳转仍可能造成等待。

## 模块职责

| 路径 | 拥有的数据和职责 | 边界 |
| --- | --- | --- |
| `web/catalog.js` | FTCatalog 声明新增物料与设备、科技前置、港区、矿脉、示范工程和第二至六章订单 | 加载时将配方依赖展开为格子与频道。目录不保存玩家进度。 |
| `web/sim.js` | FT 合并首章与目录，提供建拆、运输、加工、供电、研究、出货、订单、时间和存档 API | 集中调用工厂规则、合同与调度逻辑。可由 Node 直接加载，测试无需 DOM、GPU 或壁钟等待。 |
| `web/hydro.js`、`hydro-ui.js` | 水路连通、配额与烧油，试车状态和面板 | [实时配额和固定拍](iteration-2.4.md)。水路与货物接口独立，设备库存和进度属于工厂 |
| `web/commerce.js`、`exchange.js` | 商会报价、专精和履约，签约前产量推演 | [商会](commerce.md)按出货计数差值结算。生产预测用工厂副本 |
| `web/voyages.js`、`fleet.js` | 外港买卖、改装、船票、返航和回款 | [外海船队](iteration-2.2.md)独立于工厂内部的频道运输 |
| `web/dispatch.js`、`control.js` | 自动选港、赛程和回款账本 | [调度策略](iteration-2.3.md)每 20 拍检查授权，先回款再出航 |
| `web/mentor.js`、`diagnose.js` | 首航引导、物流追踪和故障定位 | 读取实际设备、库存和船票。改造需玩家确认 |
| `web/recovery.js` | 通过 MessageChannel 驱动恢复任务，展示进度、收支、耗油和离线交付 | 只交接完整工厂。工厂格式仍为 6，交班单只留在本次会话 |
| `web/supply.js` | 读取设备、配方、通道、水电和仓储，按需生成 [供货诊断](supply.md) | 查询不占用货物，快照不能保证未来交付 |
| `web/drills.js`、`drill-ui.js` | 在独立工厂生成 [六处现场](drills.md)，对副本试车并按改动格数和提示计分 | 只把最佳星级写进独立的本机键，退出重新从 Vault 读取原工厂 |
| `web/plans.js` | Plans 提取矩形、旋转布局、搜索路径、报价和创建施工副本 | 调用 FT 的放置规则。返回副本，由客户端决定换入。 |
| `web/industry.js` | Industry 管理航图、航线、研究、工程、图纸、设施目录和施工预览 | 读取当前工厂，向 FT 或 Plans 发命令。以最近港区归类统计，归类不改变供电或生产。 |
| `web/app.js` | 活动存档、全厂生产报告、输入、菜单、音效、暂停与倍速、主循环、前后台事件 | 通过 `Industry.install` 注入当前状态访问器及保存、刷新、提交回调。 |
| `web/world.js` | World 管理正交相机、分区、拾取、平台接缝、连接件、货物插值和预览 | 只读 FT。设备和甲板可随镜头卸载，所有海域照常仿真。 |
| `web/models.js`、`coast.js`、`islands.js` | 工厂模型、近岸设施、岛区地标、矿物和航船 | 多实例共享几何资源。外观、运动和声音见[美术规范](art.md)。 |
| `web/vendor/three.min.js`、`raster.js`、`water2d.js` | Three.js 场景与 GPU 渲染，CPU 三角形光栅化和水面绘制后备路径 | 相机、模型和拾取来源一致，光栅质量、纹理与帧率可能不同。 |
| `tests/sim.demo.js`、`tools/seed.py`、`web/empire.js` | 依次负责执行战役、生成校验、提供只读初始沙盒数据 FTSeed | 仅最后一个文件随游戏发布。首次使用以零时间差解码，后续优先读本机快照。 |
| `native/`、`tools/` | 宿主加载、前后台桥接、平台构建、附件及网站检查 | 只打包游戏目录，见[双端构建与升级](native.md)。 |

生产报告取当前工厂的累计出货差值，保留最近至多 240 拍的样本。它按 `FT.status` 分组列出异常和坐标，选择坐标后调用场景定位和设备检视。报告随工厂对象切换而重置。第六单的限时记录独立保存在工厂快照中。

## UML 领域模型

图中的 Factory、Machine、Route 和 Topology 表示普通 JS 对象。实线组合关系属于快照，虚线表示调用或派生。每格至多一台设施，地图上限为 16,384 格。

```mermaid
classDiagram
    class Factory {
        +int tick
        +int micros
        +int work
        +int coins
        +int stage
        +int base
        +bool paused
        +totals
        +tech
        +recent
        +int best
        +commerce
        +fleet
        +dispatch
        +hydro
    }
    class Machine {
        +string type
        +int x
        +int z
        +int dir
        +int level
        +int channel
        +item
        +buffer
        +int age
        +int accept
        +int send
    }
    class FT {
        +advance(state,seconds)
        +ports(state,machine)
        +water(state,machine)
        +startHydro(state)
        +claimHydro(state)
        +setChannel(state,x,z,number)
        +quote(state,project)
        +construct(state,project)
        +research(state,id)
        +order(state)
        +claim(state)
        +encode(state,time)
        +decode(text,time)
    }
    class FTCatalog
    class Topology {
        +grid
        +active
        +waiting
        +completed
        +networks
        +firing
        +int thermal
    }
    class Route {
        +int channel
        +sender
        +receiver
    }
    Factory "1" *-- "0..16384" Machine
    FT ..> FTCatalog
    FT ..> Factory
    FT ..> Topology
    Topology ..> Route
    Route ..> Machine
```

位置索引和物流拓扑按工厂对象缓存在 WeakMap。编辑后按需失效，重建时从机器的位置、方向和频道推导连接。存档不写入网格索引、航线副本、活动队列、摄像机、场景对象或音频状态。接口和边界值见[模拟规则](simulation.md)。

## UML 建造与提交时序

工程允许复用同格、同类、同向、同频道的既有设施。泵、管和燃油电站自动接头，复用这些设施时不比较朝向。图纸只保存相对位置、类型与朝向，落地时按一级重新付费，港口需再次配对。两种提交都重新核价，避免玩家预览之后现场已经变化。

```mermaid
sequenceDiagram
    actor P as 玩家
    participant I as Industry
    participant B as Plans
    participant F as FT
    participant C as 客户端
    alt 示范工程
        P->>I: 查看工程
        I->>F: quote
        F-->>I: 缺失科技、冲突格、造价
        P->>I: 确认施工
        I->>F: construct 再次报价并逐格施工
        F-->>I: 完成或回滚新增设备和费用
        I->>C: edit 返回施工结果
    else 蓝图或连铺
        P->>I: 选区与朝向或起点与终点
        I->>B: layout 或 connect
        I->>B: quote 检查可建格与预算
        B->>F: canPlace 逐格校验
        P->>I: 确认施工
        I->>B: apply 复核布局
        B->>F: 零时差克隆并逐格 place
        alt 全部成功
            B-->>I: 返回新工厂
            I->>C: commit 换入工厂
        else 校验或施工失败
            B-->>I: 返回原因并丢弃副本
            I-->>P: 保留原厂
        end
    end
    opt 已提交
        C->>C: 刷新场景、保存并更新界面
    end
```

连铺按四邻接广度优先搜索，优先缩短格数，新带避开矿点和已有建筑。选设备作起点时从有效出口出发，分流器可用三向出口。选设备作终点时检查可入方向。连通性不保证配方适用、供电充足或出货效率。

## UML 货位与海运

```mermaid
stateDiagram-v2
    state "空位" as Empty
    state "运输中" as Moving
    state "可送出" as Ready
    state "等待下游" as Blocked
    [*] --> Empty
    Empty --> Moving: 获得货物
    Moving --> Ready: 运输拍数达标
    Ready --> Blocked: 断线或无可用出口
    Ready --> Ready: 竞争未获准
    Blocked --> Ready: 出口释放或重建连接
    Ready --> Empty: 下游接收
```

每 250 毫秒推进一拍。电站先按拍首库存供电和燃烧，当拍刚送来的油从下一拍起可用。全厂用电超过当期容量时累计供电比例，积满才执行生产步。输入空间按同一拍的快照竞争，接收方按轮询游标择一，最后统一扣料、转移或出货。只有出货仓接收才增加累计出货和货款。港口通过同一套规则参与背压，换频道保留在途货物。拆除设备会清空本机货物。

例如造船坞要等一台发动机、一枚芯片和两块电池。额定供电下一级加工需要 48 个生产步。组装出的船若未送到出货仓，订单进度仍不增加。画面中沿航线往返的货船仅提示配对关系。

## UML 存档生命周期

```mermaid
sequenceDiagram
    participant H as 宿主或页面
    participant C as 客户端
    participant L as 本地存储
    participant F as FT
    H->>C: 启动或切换工厂
    C->>L: 按槽读取主档和备份
    loop 按序尝试至首个有效档
        C->>F: decode 校验与迁移
        F->>F: advance 补算可用时长
        F-->>C: 工厂、离线增量或失败
    end
    opt 无可用快照
        C->>F: 创建首港或读取通关种子
    end
    C->>L: 写入当前时间快照
    H->>C: 首次进入后台
    C->>F: encode 固定离开时刻
    C->>L: 保存并暂停前台推进
    H->>C: 回到可见状态
    C->>F: decode 内存中的离开快照
    F-->>C: 恢复工厂与离线增量
    C->>C: 清除离开标记并重置前台时钟
    C->>L: 保存已结算状态
```

| 本地键 | 用途 |
| --- | --- |
| `foundrytide.v1` | 主线沿用 v1 地址。快照内部的 `version` 决定数据格式。 |
| `foundrytide.empire.v2` | 独立沙盒进度。两个槽各自附加 `.backup` 保存上一份快照。 |
| `foundrytide.active` | 上一次选择。入口的 `?mode=sandbox` 可以切换至大厂。 |
| `foundrytide.plans.v2` | 本机共享蓝图簿，最多 20 份，每张不超过 32×32。 |
| `foundrytide.display.2` | 照明、节能、音量与引导偏好。 |
| `foundrytide.v1.muted` | 本机声音偏好。 |

前台定时保存间隔为 15 秒，编辑及切槽等操作也触发保存。切槽前若无法持久化当前工厂，停止切换。暂停或时钟回拨时不补产，其他情况以一倍速补算，单次最多八小时。主线与沙盒各自按最后保存时刻恢复。文本迁移只包含当前工厂，图纸和声音偏好留在原设备。保存前核对上次基准，发现其他窗口写入后会停止覆盖。localStorage 不提供原子条件更新，同时写入的窗口仍可能互相覆盖。
