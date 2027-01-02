# 力学研习室 · Mechanics Virtual Lab V3.0 α3

本地运行的二维结构教学与虚拟力学实验。先解压完整文件夹，保留 dist、scripts、examples、docs 和 evidence。用 HTTP 服务打开页面。

## Windows

安装 Python 3 后，双击 `预览实验室-V3.0-alpha3.cmd`。也可打开项目目录，在 PowerShell 输入 `py -3 -B scripts/preview.py`。关闭终端或按 Ctrl+C 停止预览。

## macOS

在终端使用 `cd` 进入解压后的项目目录。安装 Python 3 后执行 `python3 -B scripts/preview.py`。macOS 本轮仅提供启动说明，未做实机验证。

默认 [实验室首页](http://127.0.0.1:8304/)、[平面桁架](http://127.0.0.1:8304/truss/) 和 [平面刚架](http://127.0.0.1:8304/planar/)。端口占用时以终端显示的实际端口为准。预览只监听本机，静态服务不启动 AI 代理。原有 AI 模型导入仍在直梁模块。无须为本轮功能输入密钥。

## 教学起点

- 桁架页选多三角桁架，点节点法，再点 D。AD 的已知压力沿杆指向节点。勾选桁架变形，可切换自动、1× 或手动倍率，位移表单位 mm。练习模式隐藏这些结果。
- 刚架页选 F10，切换弯矩图。两端负弯矩 −4 kN·m，跨中正弯矩 2 kN·m。点击过程学习，取 x=2 m，查看截面自由体与分段函数。F09 可比较跨中力偶两侧的弯矩跳跃。F13 展示三铰门式刚架，F32 展示连续梁普通中间支座。
- 点击杆件，在属性中选择转动释放或插入内铰。使用“＋ 杆内荷载”输入局部或全局分量。多次添加即可叠加。直接点模型树的荷载可编辑或删除。交换两端使用“交换 i / j”。更改后可撤销、重做，切换示例或导入前先导出 JSON。

[基线与验收](docs/alpha3/验收报告.md) · [计算原理](docs/alpha3/计算原理.md) · [协议与 MDL 草案](docs/alpha3/协议.md) · [页面与截图](docs/alpha3/操作与截图.md) · [32 个标准模型](examples/frame/) · [测试与结果](evidence/alpha3/) · [α2 原说明](docs/alpha2/验收报告.md)

## 复验

Node.js 24 和 npm 10 用于测试。网页脚本要求可加载 Playwright 且已安装相应浏览器。设置 LAB_URL 为本次预览地址，系统 Chromium 可通过 LAB_CHROMIUM 指定。以下为 PowerShell 示例。macOS 可用 export 设置环境变量，并将 python 改为 python3。

```powershell
$env:LAB_URL='http://127.0.0.1:8304/'
npm test
npm run test:v273
npm run test:planar
node scripts/audit-truss.mjs ../../evidence/alpha3/F
node scripts/audit-alpha2-p0.mjs ../../evidence/alpha3/F
node scripts/audit-alpha3.mjs F
node scripts/cross-alpha3.mjs F
node scripts/check-arrows.cjs F
node scripts/check-truss.cjs P2 chromium
node scripts/check-alpha3.cjs F chromium
python -B scripts/test-ai-bridge.py
```

运行脚本会重新生成部分日志、示例及截图。测试目录包含早期项目的回归夹具。部署目录仍为 dist，源码归档和报告不在网页公开目录中。程序仅供小变形线弹性教学，不替代工程设计复核。
