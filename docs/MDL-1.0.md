# MDL 1.0 — Mechanics Description Language

## 定位和版本
MDL v1 是面向**单根水平等截面直梁**的受限声明式模型语言；并不是 CAD 文件、有限元通用交换格式或程序语言。数据模型为 `mechanics.beam` / version 1。未来多节点结构须采用新的协议版本，不可把本格式误解释为一般平面刚架。当前完整刚度模型沿用 `solveGeneralBeam`；若仅 E/A/I 未知且静定，使用独立的 `solveBeamStatics` 平衡方程，不生成位移。两条路径都不是 AI 计算。解析器 `dist/beam-model.mjs` 严格检查数值、字段、版本；JSON Schema 位于 `model.schema.json`。运行时同源校验另外检查跨字段约束、位置、唯一 ID 及力学语义。

## 完整示例
```text
MDL 1.0
UNITS m kN GPa cm2 cm4
BEAM L=4 E=206 A=100 I=8000
SUPPORT PIN X=0
SUPPORT ROLLER X=4 ANGLE=90
FORCE X=2 FX=0 FY=-20
```
结果：RA=RB=10 kN，x=2 m 截面 M=20 kN·m，V 从 +10 跳至 −10 kN（ΔV=−20 kN）。

## 语法
首三条有效语句依次为标题、固定单位、BEAM。空行与 # 后面的注释被忽略。关键字、参数名和单位区分大小写（支座类型可不区分大小写）。每条后续语句一个构件，可附加 ID=唯一正整数。参数值只接受有限十进制或科学计数法，禁止附带单位、表达式或可执行代码。
| 语句 | 支持语义 |
|---|---|
| BEAM L=… E=… A=… I=… | 0.5–50 m 梁长；E 0.01–1000 GPa；A 0.01–1e6 cm²；I 0.01–1e8 cm⁴ |
| SUPPORT FIXED X=… | 约束 u,w,θ |
| SUPPORT PIN X=… | 约束 u,w，转角自由；连续梁不断开 |
| SUPPORT ROLLER X=… ANGLE=… | 沿法向限制平移；角度自 +x 逆时针，0–180° |
| SUPPORT LINK X=… ANGLE=… | 理想不可伸长二力杆，角度为链杆轴线；并非一般桁架杆 |
| SUPPORT GUIDE X=… | 水平滑移固定端，约束 w,θ |
| HINGE X=… | 内铰，限制位置在梁内部；同一平移，两侧转角独立，铰处弯矩零 |
| FORCE X=… FX=… FY=… | 集中力全局分量，右、上为正 |
| MOMENT X=… M=… | 集中力偶，逆时针为正 |
| UDL X=… END=… Q=… | 均布荷载，向下正，区间须大于最小节点间距 |
| LINEAR X=… END=… Q0=… Q1=… | 线性分布荷载；两端相等为均布，一端零为三角形，两端非零为梯形；允许符号改变 |
| UNKNOWN 原因 | 严格 v1 解析拒绝；草稿保留警告，阻止正式应用 |
| ? | 未知字段，草稿保留为 null；几何、荷载、方向缺失时禁止求解；E/A/I 缺失仅允许确定的静定平衡分析 |

坐标始终是距梁左端的全局绝对米数，不可擅自从照片比例推测。所有大小绝对值不超过 1e6 对应单位，最多 40 个构件（64,000 字符）。同位置支座在手动添加时采用后者替换前者；导入则拒绝有冲突的模型。集中力与内铰同位置允许；固定/定向支座与内铰重合或力偶直接作用内铰时拒绝。

## JSON 数据协议
```json
{"schema":"mechanics.beam","version":1,"units":{"length":"m","force":"kN","modulus":"GPa","area":"cm2","inertia":"cm4","moment":"kN*m","load":"kN/m"},"model":{"L":4,"E":206,"A":100,"I":8000,"components":[{"id":1,"kind":"pin","x":0},{"id":2,"kind":"roller","x":4,"angle":90},{"id":3,"kind":"point","x":2,"fx":0,"value":20}]}}
```
JSON point.value = −MDL FY（正值向下），point.fx = FX（向右正），JSON couple.value = M；udl.value = Q；linear.value = Q0、endValue = Q1、end = END。angle 可省略而默认 90°；fx 可省略而默认 0；正式完整 v1 协议显式 null 无效；草稿协议允许。手动建模直接使用同一 model 结构。系统推导出的计算节点不属于输入的拓扑构件。转角不连续只能通过 HINGE 明确声明。

## 流程
1. 复制 `AI-MDL识图提示词.txt` 或在「通用梁分析→模型导入/导出→获取 AI 识图提示词」复制模板。
2. 把教材题图和提示词发送给支持识图的 AI，复制 MDL 文本。若题图有缺失尺寸、方向、参数，不允许 AI 补猜。
3. 粘贴文本或选取 .mdl/.json 文件；解析成独立草稿，直接编辑尺寸、材料、支座、载荷和方向，审查位置预览及可计算性，再点击确认应用。未确认前原模型不变。求解失败时不会显示虚构结果。
4. 修改构件，检查支反力、内力图、数值及分段函数。保存/恢复到当前浏览器或导出文件。
5. JSON/MDL 可作为未来题库标准输入；本版尚无两站自动联动与内置 AI API。旧模型不得未经显式迁移按新协议解读。

## 实现接口
`normalizeBeamModel(model)`、`encodeMDL(model)`、`parseMDL(text)`、`encodeBeamJSON(model)`、`decodeBeamJSON(text)`、`decodeModel(text)`。详见 dist/beam-model.mjs。
`docs/examples` 提供十组六个新增示例（共十六组同源双格式示例）；`standard-case-results.json` 提供 46 个力学解析验算的输入、理论、实际值、标准值与误差要求。

## V2.3 草稿与分析能力

完整旧协议保持不变。对于未知参数，采用独立草稿协议 `mechanics.beam.draft` / version 1，字段结构和单位相同，数值允许 JSON null，额外可选 `warnings: string[]`。见 model-draft.schema.json。旧协议中的 angle、fx 可省略默认值（仅旧协议兼容语义）；识图不确定应明确写 ? / null。模型经编辑和校验后才可应用；静定且只缺刚度的已确认工作模型导出为草稿协议（仍保留未知值），再次打开需确认。完整模型导出仍为原 v1。

语法容错：BOM、CRLF、全角 ASCII/空格、数学负号、等号附近空格、唯一 Markdown 围栏、MDL 前置说明或显式“说明：”尾段。多个代码块、多个 MDL 标题、疑似结构指令、未知命令拒绝。JSON 使用正常 JSON 语法（不自动更改字符串或全角引号）。不执行代码。

例如 E=? A=? I=? 的 4m 简支梁跨中集中力20kN，纯平衡给 RA=RB=10kN，Mmax=20kN·m，无位移输出。静定路径按内铰分成刚体，逐段组装 ΣFx/ΣFy/ΣM，矩阵秩检查机制及冗余约束；仅容许不影响目标的统一水平平移且合力为零。超静定、近奇异或不允许刚体运动会被拒绝，需补足数据/约束。暂不实现只有相对刚度的超静定分析。

`decodeBeamDraft` → `confirmBeamDraft` → `solveBeamForAvailableData`。JSON 与 MDL 均走此流程；草稿可单独保存、恢复、下载。确认后的当前模型支持复制/下载 MDL/JSON，结构 SVG，结果 CSV/SVG。原始模型独立保留，应用后可撤销。
