# 二维结构协议 · mechanics.structure v2

[JSON Schema](../../dist/planar/structure.schema.json) 的两个互斥分支覆盖纯 frame2d 与纯 truss2d。旧刚架字段和单位不变，仍从二维刚架页面打开，旧水平直梁 JSON 和 MDL 1.0 的转换范围沿用 α1。纯桁架从桁架页确认导入。混合结构拒绝求解。

以 [triangle.json](../../examples/truss/triangle.json) 为准。单位 m、kN、GPa、cm²、cm⁴、度。节点 2–80，杆件 1–240，每类 ID 唯一。杆件使用 startNode、endNode、material、section 引用，type 为 truss2d。材料 E、截面 A 若已知必须为有限正数，未知可省略数值字段或填 null，仍须保留 ID 和引用。I 可省略且不参与计算。支持 pin、roller（normalDeg 为约束法线角）。载荷仅 force，需 global、caseId 和 fx、fy。仅单一 linearStatic。禁用节点力偶、偏心、杆上载荷、释放、孤点、重复连接和零长杆。几何交点不自动增加节点。

## MDL 2.0 草案

下列为字段映射设计，尚无解析器，不可直接粘贴到当前导入页。

```text
MDL 2.0
UNITS m kN GPa cm2 cm4
NODE A X=0 Y=0
NODE B X=4 Y=0
NODE C X=2 Y=3
MATERIAL Steel E=206
SECTION S1 A=100
MEMBER AB FROM=A TO=B TYPE=TRUSS2D MAT=Steel SEC=S1
MEMBER AC FROM=A TO=C TYPE=TRUSS2D MAT=Steel SEC=S1
MEMBER BC FROM=B TO=C TYPE=TRUSS2D MAT=Steel SEC=S1
SUPPORT R1 NODE=A TYPE=PIN
SUPPORT R2 NODE=B TYPE=ROLLER NORMAL_DEG=90
CASE LC1
FORCE F1 NODE=C CASE=LC1 SYSTEM=GLOBAL FX=0 FY=-12
ANALYSIS Static TYPE=LINEAR_STATIC CASE=LC1
```

FROM/TO 对应 startNode/endNode，MAT/SEC 对应 material/section，NORMAL_DEG 对应 normalDeg。类型映射为上述 JSON 枚举。未提供刚度时拟省略 E、A。AI 识图仍走原有直梁确认流程。
