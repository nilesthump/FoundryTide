# Android WebView 启动、覆盖安装和重启回归

[Android WebView smoke](../.github/workflows/android-smoke.yml) 在带 KVM 的临时 Linux 主机上创建 Android 14（API 34）x86_64 模拟器。工作流在主分支推送或 PR 变更客户端、宿主、Android 测试或构建脚本时运行，也支持手动运行。查看 [Actions 运行记录](https://github.com/nilesthump/FoundryTide/actions/workflows/android-smoke.yml) 判断某次提交是否通过。

## 版本与安装方式

驱动使用 `git archive` 从 [v2.4.0 固定提交](https://github.com/nilesthump/FoundryTide/tree/b5ef5fe3a279d00e89d4ee4ce9bd4a214b285745) 读取旧版游戏资源、Android 宿主和版本声明。两份宿主都调用当前构建工具，不运行旧版构建脚本。单次任务生成一张有效期两天的临时证书，给两个临时 APK 签名。首次测试排除已有模拟器占用指定端口的情况。安装后用 `dumpsys package` 核对实际运行的版本。

## 冷启动和恢复

1. [驱动程序](../tests/android-smoke.py) 在独立临时目录复制原生宿主和构建工具，给副本的 MainActivity 加入探针。调用正式构建脚本。安装前检查签名、包结构、权限和 APK 里的全部游戏资产。包里的资源与各版本对应的 `web/` 逐字节比较。
2. 在新建的模拟器上安装测试 APK，启动真实 Activity，让系统 WebView 加载 `file:///android_asset/index.html`。等待页面完成首帧、退出加载层、选择三维绘制后端并创建 19 台设备的主线存档。
3. [页面探针](../tests/android-smoke.js) 在 WebView 内打开船队，等待第一批 8 份铁矿，确认白鹭号启航。关闭海图后依次点击补带、暂停、打开商会、选择稳健委托、签约和打开菜单。探针只读取存档，用游戏按钮执行操作。验证出货线上新增的传送带、暂停状态、有效的委托、在途货物和 20 台设备。
4. 仅在一次性模拟器中把系统首次全屏提示标为已读，待窗口焦点指向游戏后，由 adb 向模拟器发送一次系统返回键，要求菜单关闭，游戏仍在前台，状态未改变。再通过系统 Home 键触发后台生命周期，停止应用进程并重新启动。
5. 在新进程中重新检查画布、暂停按钮、存档、传送带、有效合同和未结算的航次。对比三个阶段的模拟拍数、拍内微秒、余额、设备数、合同编号和返航时刻。全部相等才判定通过。

## 系统包管理器覆盖

1. 在一次性模拟器上完成 v2.5.0 纯净安装及上述回归。移除这次测试安装，换成 v2.4.0，再执行上述回归并保留这份旧档。
2. 应用强停后，使用 `adb install -r` 从版本码 6 原地覆盖为版本码 7。中间不卸载旧版、不清除数据、不导入测试档。
3. 冷启动新 APK，检查工厂存档仍为格式 6。核对旧版模拟拍数、拍内微秒、余额、设备数、委托编号和预计返航时刻。要求保持暂停且铁矿回购量仍为 8，自动调度关闭，没有凭空新增水网、燃油消耗、盐晶或试车进度。
4. 用按钮恢复生产、切到四倍速、打开船队，等待归港后领取货款并暂停。验证不早于预计到港时间、在途数清零、灯塔湾首次结算且回购量没有重复扣减。
5. 再次按 Home、强停和冷启动。核对模拟时钟、余额、完成航次、航运净利和耗用铁矿数，确保结算结果落盘。

两次基础流程各输出 `EDIT_OK`、`BACK_OK`、`RESTORE_OK` 和 `PASS Android WebView`。覆盖阶段应依次出现 `UPGRADED_OK`、`RESUME_OK`、`SETTLED_OK` 和 `PASS Android in-place upgrade`。日志同时显示实际绘制后端和状态摘要。失败时输出有限的模拟器日志与按标签过滤的 logcat 信息，不上传 APK、签名材料或用户存档。

## 沙盒与屏幕旋转

结算重启后，在新建的 986 台工业沙盒上执行以下操作。

1. 打开水务中心，核对燃油发电为 48 kW。用按钮启动盐田试车，关闭面板并切到四倍速。检查同一张水网里的泵、电站和结晶塔都能获得供水，流量供应 6、占用 5。
2. 模拟器用 `wm user-rotation` 转入横屏，等 WebView 视窗和三维画布均变为横向后开始计时。连续运行至少 20 秒后暂停。模拟拍数、航海仪和海盐晶出货量、燃油累计消耗均须增加。
3. 暂停时核对试车已经达标，再次打开水务中心，领取首项奖励。资金须恰好增加 420 金，试车进度升为 1，当前任务清空。
4. 旋回竖屏后按 Home，强停并冷启动。要求两个阶段都停留在沙盒，模拟拍数、拍内时间、货物、资金、设备数、燃油、发电量、水网供需和试车进度都与领奖后相同。

依次检查 `SANDBOX_OK`、`LANDSCAPE_OK`、`RUNNING_OK`、`PORTRAIT_OK`、`HYDRORESTORE_OK` 和 `PASS Android large factory`。横屏开始及生产结束后各从 `dumpsys meminfo` 读取一次应用进程的 PSS，无法读取时标为缺失。独立的 WebView 渲染进程未计入。两次读数仅供对照，无法确定峰值内存、是否泄漏或实体手机功耗。

## 强停后的离线生产

1. 在上述已领奖的沙盒中恢复生产。记录模拟拍数、拍内微秒和水务数据，等待 `RESTART_OK`。按 Home 后等待 WebView 写盘，再由系统强停应用。
2. 等待 16 秒真实时间，重新启动 Activity。无需改动设备时钟，也不写入合成存档。页面加载完成、恢复进度层隐藏后，探针暂停游戏，记录 `OFFLINE_OK`。
3. 按每拍 250,000 微秒计算两份快照之间的模拟时间。要求至少推进 16 秒，海盐晶和燃油消耗均有增加，48 kW 发电、供水 6、用水 5 和试车阶段 1 保持不变。日志输出 `PASS Android offline`。两次采样间还包含退到后台、启动和探针等待的时间，实际模拟时间会略长。

## 测试范围和隔离

- 工作流只申请仓库内容读取权限。使用 GitHub 托管主机的 Android SDK，以及官方 sdkmanager、avdmanager、emulator、adb 和 JDK，图标转换使用 Inkscape。
- 仅临时 Java 副本调用 WebView 的 `evaluateJavascript`。不改正式源码和客户端资源，不暴露调试端口。独立生成的临时 PKCS12 在编译完成后移除，发布版签名材料不参与此流程。模拟器数据目录和测试 APK 在任务结束时删除。
- 这项测试覆盖真实 Android 框架下的冷启动、程序内按钮、系统返回、进程重启和 WebView 本地存储。按钮由脚本触发，未覆盖手指命中、实际设备 GPU、厂商后台策略、正式 APK 的覆盖安装或长时间热稳定性。断言首帧和画布初始化也不能替代人工画面检查。

## 本地复现

从包含上述固定提交的 Git 仓库根目录运行。CI 检出完整历史。只编译时需要 Python 3.10+、Bash、Inkscape、JDK 17 或 21、Android 36 SDK 及 Build Tools 35.0.1。设置 `ANDROID_HOME` 指向 SDK 根目录。

```sh
python3 -u -B tests/android-smoke.py --build-only
```

完整测试还需要可用的 Linux KVM、Android Emulator、对应系统镜像和空闲的 5580 端口。将 SDK 的命令行工具、emulator 和 platform-tools 放进 PATH。使用已同意相应授权条款的 SDK 环境。

```sh
sdkmanager --install "platform-tools" "emulator" "platforms;android-36" "build-tools;35.0.1" "system-images;android-34;google_apis;x86_64"
emulator -accel-check
python3 -u -B tests/android-smoke.py
```

在不具备 KVM 的工作区里，只能报告编译结果或桌面浏览器的探针复核结果。模拟器是否启动和重启成功，以同一提交的完整运行记录为准。


## 覆盖安装期间的进程退出

首次运行 [52979011583](https://github.com/nilesthump/FoundryTide/actions/runs/52979011583) 使用 2 GiB 模拟器。两版分别通过安装、返回和冷恢复。安装覆盖版时包管理器已报告 2.3.0，启动后应用进程消失，同时有多个系统服务重启，未收到 UPGRADED_OK。原有日志无法确定退出原因。增设退出记录、低内存事件、崩溃日志和进程检查，将 AVD 内存配置为 4 GiB 后重测相同操作。中途异常退出直接失败。4 GiB 的结果不能外推到小内存设备。

在 v2.4 的[首次覆盖检查](https://github.com/nilesthump/FoundryTide/actions/runs/53089742130)中，4 GiB AVD 上的新旧版均通过独立启动、系统返回和冷恢复。覆盖安装后，系统的 ApplicationExitInfo 对游戏主进程记录了 `reason=12 (DEPENDENCY DIED)`，并指定了 `com.google.android.gms/.fonts.provider.FontsProvider`。这次未能读取升级后的快照。记录无法确定该服务退出的根因，也无法据此推断 v2.3 首次运行的退出原因。

在一次性模拟器启动后启用飞行模式，关闭模拟器 Wi-Fi 和蜂窝数据，再安装两个版本并运行完整的离线流程。ADB 通过本地模拟器通道工作。发行包无需网络权限。保留原来所有进程退出、存档、订单、旋转与试车检查，测试中途退出仍判失败。[v2.4 的断网重测](https://github.com/nilesthump/FoundryTide/actions/runs/53090155705)通过了当时的全部检查。v2.5 新增的强停离线生产以新版运行结果为准。
