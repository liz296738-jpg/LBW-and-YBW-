# MDL 2.0 初步规范与技术路线

本页是规划。α1 只实现二维 JSON、原 MDL 1.0 和 JSON v1 的兼容导入。下例目前不能粘贴为二维输入。

```text
MDL 2.0
UNITS m kN GPa cm2 cm4
NODE A X=0 Y=0
NODE B X=3 Y=4
MATERIAL STEEL E=206
SECTION S1 A=100 I=8000
MEMBER AB FROM=A TO=B TYPE=FRAME2D MAT=STEEL SEC=S1 AXIS=START_TO_END
SUPPORT R1 NODE=A TYPE=FIXED
CASE LC1
FORCE F1 NODE=B CASE=LC1 SYSTEM=GLOBAL FX=10 FY=-20
MOMENT C1 NODE=B CASE=LC1 MZ=2
ANALYSIS Static TYPE=LINEAR_STATIC CASE=LC1
```

节点、杆件、材料、截面、支座、工况、荷载与分析均有本类唯一编号。名称大小写敏感，引用必须指向明确对象。默认 X 右、Y 上、逆时针为正。滚动支座 NORMAL_DEG 为约束方向角。局部荷载预留 SYSTEM=LOCAL 与 MEMBER、坐标位置字段，不在本轮执行。释放预留 RELEASE 编号、MEMBER、END=I/J、DOF=RZ。未知量用 ?，仅能存为草稿，补齐并重新验证后才允许求解。

第一行精确分流版本。MDL 1.0 保留既有语义，无法无损转换时给出源行和原因。参数表达式拟采用受限词法、抽象语法树、单位检查、参数依赖图、循环检测与深度上限。只允许明确白名单内的常量、四则运算与函数，不执行输入代码。

| 后续阶段 | 拟开展工作 |
| --- | --- |
| α2 | 另建仅含轴向刚度的平面桁架单元，验证零杆、节点法和截面法 |
| α3 | 刚架工作台、端部释放、内铰、杆件内部作用及等效结点荷载 |
| α4 | 拖拽建模、模型库、MDL 2.0 解析及受限参数表达式 |
| β | 教学判分、智能纠错、AI 建模草稿与确认 |
| 后续 | 独立刚体静力工具、实验报告与题库联动 |

桁架与弯曲单元分开验证。刚体平衡保留独立方程，不强加材料参数。
