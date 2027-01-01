# 潮汐铸造 v2.4.0 · 海水热电

在原有海运物流旁铺设一张独立水网。给电站供水也要送油，给结晶塔供水还得保证出货畅通。玩家可以让大型机组共用干管，也可以给辅助电站另设水源。第 12 单起开放支线，主线仍有 36 单，既有航运任务不重排。

[前版调度](iteration-2.3.md) · [建造与试车说明](hydro-ui.md) · [美术与连接测试](art-hydro.md) · [验收](acceptance-2.4.md)

## 决策记录

| ADR | 选择及原因 | 代价和边界 |
| --- | --- | --- |
| 59 | 水作为管网内预留流量。按四邻两端实际接口做迭代广度优先遍历，管件、泵、电站都可过水，结晶塔出货面不通水。保留货物的方向、库存、竞争和海运语义 | 不模拟压力传播、扬程、距离损耗或存水。供水取决于当前连通分量。水矿不占用旧地图，泵有独立驱动 |
| 60 | 先给电站分配，再给结晶塔分配。同类按 Z、X 升序。必须满足单台完整需求，剩余量仍可分给后面的设备。顺序独立于建造和存档排列 | 断油、堵货仍然占水。升级可能挤停下游，需要扩泵或分网。网络编号只用于本次查看 |
| 61 | 燃油电站按固定拍燃油，厂内用电设备继续按风机和火电合并后的供电率推进。拓扑缓存维护有水有油的机组集合与总功率，供电查询常数时间 | 满载与轻载耗油相同。断水留存燃烧进度。全厂停电且电站无油时，须有风机启动采油或运输 |
| 62 | 试车只记录起点、截止拍和完成快照，以真实出货与烧油累计做差。截止拍交付仍计分，已达标的成绩冻结，领取后才能开始下一项 | 每档同时一项，按四分之一秒拍计，时间提示向上取整。可与主线、商会及航运赛同时运行，重试免费，不累加失败局 |
| 63 | 领取首项试车后开放 h1 盐业联采，保留 g1、g2、n1 已签条款。逻辑报价槽固定为 4，按商会总轮次轮换，四个采购港要求不同配货 | 星图导航尚未解锁时，联采在界面排第四，解锁后排第五。合同按标识核对，列表位置不参与结算 |
| 64 | 工厂格式 6，兼容 1–5。增加 hydro 和 totals.salt。上一版各自按字段集核验。设备沿用原记录，油存量写在配方缓存，燃烧拍写在 age | 不把管图、功率缓存、工程或领奖状态强塞进旧布局。旧版本不能读格式 6，降级前须准备原版本快照 |
| 65 | 复用已有周期检查，只在没有待结算合约与进行中的试车时跳拍。等相位机器状态重复后累计同周期烧油增量，船队继续逐个调度边界结算 | 不同等级的周期叠加后可能找不到重复状态，退回逐拍结算。超大工厂首次恢复仍可能阻塞主线程 |
| 66 | 水务中心使用实际拓扑和工厂快照，预估将副本推到准确截止拍。两点铺管复用原寻路与报价，保留两端，绕开矿脉和其它设备。昼夜、动态接口和遮挡共用同一套设备几何 | 试算期间修改工厂会改变结果。导航小图只画选中设备附近，分网后可切换查看。预览不复制库存 |
| 67 | 共用 83 份客户端文件，Windows 宿主、Android 版本码、网页资源版本和安装包校验同步发布。Android CI 以固定旧提交测试原地升级与新沙盒冷启动 | CI 使用一对相同临时证书的包，正式签名独立校验。官网实录单独分发，双端包不带录像 |

## UML 与模块关系

```mermaid
classDiagram
  class Factory {
    +int tick
    +int micros
    +advance(seconds)
    +construct(key)
    +power()
    +water(machine)
  }
  class Machine {
    +string type
    +int level
    +int age
    +int dir
    +buffer
  }
  class WaterNetwork {
    +int supply
    +int demand
    +int used
    +int starved
  }
  class Topology {
    +compile()
    +ignite()
    +fire()
  }
  class HydroLedger {
    +int burned
    +int stage
    +start()
    +watch()
    +claim()
  }
  class Trial {
    +int end
    +int burn
    +int salt
    +finish
  }
  Factory "1" *-- "*" Machine
  Factory "1" *-- "1" HydroLedger
  HydroLedger "1" *-- "0..1" Trial
  Factory ..> Topology : 编辑后重建
  Topology "1" *-- "*" WaterNetwork
  WaterNetwork "0..1" o-- "*" Machine : 水路成员
  Topology ..> HydroLedger : 计量燃油
```

```mermaid
sequenceDiagram
  participant S as 工厂时钟
  participant H as 燃油电站
  participant P as 生产与物流
  participant T as 试车
  participant G as 商会与调度
  S->>H: 当前拍已接水和有油的机组
  H-->>S: 供电功率，燃烧结束时扣除一份油
  S->>S: 累加可用工时并推进一拍
  opt 工时够一拍
    S->>P: 推进设备并裁定转运
    P->>H: 新进原油从下一拍起可用
    P-->>S: 出货仓登记盐晶和收入
  end
  S->>T: 比较出货、燃油与截止拍
  alt 已达标
    T-->>S: 固定成绩，等待玩家领取
  else 已到期
    T-->>S: 清空本局，允许重试
  end
  S->>G: 结算到期委托，调度边界先收后发
```

## 规格、实施与验收映射

| 规格与判据 | 实施任务 | 验收入口 |
| --- | --- | --- |
| S59 旧厂位置、矿点与 45 对航线不变，新工程仅填空缺，冲突不扣款 | T59 追加 [目录](../web/catalog.js)及现有油田的 14 台联产线 | A59 [战役](../tests/sim.campaign.test.js)和[水务](../tests/hydro.test.js) |
| S60 断水止产，环路无重复配额，地图边缘不跨行，反序重建一致 | T60 [管网编译、配水、预留](../web/hydro.js) | A60 水务连通和旋转案例 |
| S61 断油不能发电，最后一桶烧完后停机，恢复供油可启动 | T61 [时钟和转运](../web/sim.js)以拍首库存发电，升级与回收使缓存失效 | A61 水务无风冷启动及停油案例 |
| S62 六项逐项可过，重复领取拒绝，暂停冻结，超时免费重试 | T62 增加累计差值、截止与锁定逻辑 | A62 水务全程和[鼠标触控](../tests/hydroui.py) |
| S63 单塔有瓶颈，双塔扩产后四类采购均可履约，旧合同金额不变 | T63 [商会](../web/commerce.js)加入 h1 条款及校验 | A63 四轮单塔与双塔对照、旧引擎快照 |
| S64 旧版暂停、在途船票、调度授权和赛程完整保留 | T64 严格解析及[五版迁移](../native/upgrade.py) | A64 格式回归、正式包内资源及隔离用户目录 |
| S65 盐晶、油耗、钱款、航次、任务与在途物料逐字段一致 | T65 周期跳拍累计烧油，待定试车期间禁跳 | A65 水务 115,200 拍分段和逐拍对照 |
| S66 四向接头和状态改变可见，窄屏可定位、铺管、拆补、试算 | T66 [界面](../web/hydro-ui.js)、[路由](../web/plans.js)、[模型](../web/models.js) | A66 [铺管](../tests/hydro.plans.test.js)、[场景](../tests/world.stream.test.js)、[渲染](../tests/raster.test.js)和触控测试 |
| S67 Windows、Android 和网页一致，实录能定位到五段 | T67 [构建校验](../tests/release.py)、[系统探针](../tests/android-smoke.py)、[实录](../tools/record.py) | A67 [官网](../tests/portal.py)、[资源对照](../tools/public-check.py)、GitHub Actions |

[构建说明](native.md)和[系统探针](android-smoke.md)列出了实际运行方法与证据限制。
