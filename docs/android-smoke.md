# Android WebView 启动和重启回归

[Android WebView smoke](../.github/workflows/android-smoke.yml) 在带 KVM 的临时 Linux 主机上创建 Android 14（API 34）x86_64 模拟器。工作流在主分支推送或 PR 变更客户端、宿主、Android 测试或构建脚本时运行，也支持手动运行。查看 [Actions 运行记录](https://github.com/nilesthump/FoundryTide/actions/workflows/android-smoke.yml) 判断某次提交是否通过。

## 测试覆盖

1. [驱动程序](../tests/android-smoke.py) 在独立临时目录复制原生宿主和构建工具，给副本的 MainActivity 加入探针。调用正式构建脚本，使用一次性测试证书签名。安装前检查签名、包结构、权限和 APK 里的全部游戏资产。资产与当前提交的 `web/` 逐字节比较。
2. 在新建的模拟器上安装测试 APK，启动真实 Activity，让系统 WebView 加载 `file:///android_asset/index.html`。等待页面完成首帧、退出加载层、选择三维绘制后端并创建 19 台设备的主线存档。
3. [页面探针](../tests/android-smoke.js) 在 WebView 内打开船队，等待第一批 8 份铁矿，确认白鹭号启航。关闭海图后依次点击补带、暂停、打开商会、选择稳健委托、签约和打开菜单。探针只读取存档，用游戏按钮执行操作。验证出货线上新增的传送带、暂停状态、有效的委托、在途货物和 20 台设备。
4. 仅在一次性模拟器中把系统首次全屏提示标为已读，待窗口焦点指向游戏后，由 adb 向模拟器发送一次系统返回键，要求菜单关闭，游戏仍在前台，状态未改变。再通过系统 Home 键触发后台生命周期，停止应用进程并重新启动。
5. 在新进程中重新检查画布、暂停按钮、存档、传送带、有效合同和未结算的航次。对比三个阶段的模拟拍数、拍内微秒、余额、设备数、合同编号和返航时刻。全部相等才判定通过。

日志应依次出现 `EDIT_OK`、`BACK_OK`、`RESTORE_OK` 和 `PASS Android WebView`。对应日志同时显示实际绘制后端和状态摘要。失败时输出有限的模拟器日志与按标签过滤的 logcat 信息，不上传 APK、签名材料或用户存档。

## 测试范围和隔离

- 工作流只申请仓库内容读取权限。使用 GitHub 托管主机的 Android SDK，以及官方 sdkmanager、avdmanager、emulator、adb 和 JDK，图标转换使用 Inkscape。
- 仅临时 Java 副本调用 WebView 的 `evaluateJavascript`。不改正式源码和客户端资源，不暴露调试端口。独立生成的临时 PKCS12 在编译完成后移除，原版发布证书不参与此流程。模拟器数据目录和测试 APK 在任务结束时删除。
- 这项测试覆盖真实 Android 框架下的冷启动、程序内按钮、系统返回、进程重启和 WebView 本地存储。按钮由脚本触发，未覆盖手指命中、实际设备 GPU、厂商后台策略、正式 APK 的覆盖安装或长时间热稳定性。断言首帧和画布初始化也不能替代人工画面检查。

## 本地复现

从项目根目录运行。只编译时需要 Python 3.10+、Bash、Inkscape、JDK 17 或 21、Android 36 SDK 及 Build Tools 35.0.1。设置 `ANDROID_HOME` 指向 SDK 根目录。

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
