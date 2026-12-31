# 模块与运行时

## UML 类图

```mermaid
classDiagram
 class Factory {
   +int tick
   +int coins
   +int stage
   +bool paused
   +totals
 }
 class Machine {
   +int x
   +int z
   +int dir
   +int level
   +item
   +buffer
 }
 class FT {
   +advance(state,seconds)
   +ports(state,machine)
   +order(state)
   +place(state,x,z,type,dir)
   +encode(state,time)
   +decode(text,time)
 }
 class Client
 class World
 class Models
 class Coast
 class Storage
 Factory "1" *-- "0..576" Machine
 FT ..> Factory
 Client --> FT
 Client --> Storage
 Client --> World
 World --> Models
 World --> Coast
 World ..> FT
```

逻辑位于 web/sim.js。web/app.js 将点击、触摸和快捷键转为命令，管理声音、存档、屏幕和生命周期。web/world.js 只读逻辑状态，消费 web/models.js 的机器、货物和 web/coast.js 的环境模型。宿主负责加载与前后台信号。资产和代码在包内，不需要游戏服务器。

## UML 生产时序

```mermaid
sequenceDiagram
 actor P as 玩家
 participant C as 客户端
 participant F as FT
 participant W as World
 participant L as 本地存储
 P->>C: 选设备并点格
 C->>F: place
 alt 位置和资金合法
 F-->>C: 扣款并使邻接缓存失效
 C->>W: 更新平台、朝向和带面
 W->>F: ports
 C->>L: 保存新快照
 else 失败
 C-->>P: 给出原因
 end
 loop 前台帧
 C->>F: advance
 F->>F: 供电、加工、仲裁、转移、统计
 C->>W: 插值移动与遮挡绘制
 end
 P->>C: 退至后台
 C->>L: 写入带时间戳的状态
 P->>C: 恢复
 C->>F: decode 并限时重放
 C->>L: 立即刷新结算时间戳
 C-->>P: 离线出货和收入
```

## UML 单货位状态

```mermaid
stateDiagram-v2
 [*] --> Empty
 Empty --> Moving: 仲裁获得物料
 Moving --> Ready: 运输进度满
 Ready --> Blocked: 无可用出口
 Blocked --> Ready: 下游释放空间
 Ready --> Empty: 接收方确认
 Moving --> Moving: 供电不足时等待
```

拆除会清空本机货物并按投资退款。显示层不保存复制的库存。蓝图只由订单给出建议，订单是否完成取决于出货仓实际收货。
