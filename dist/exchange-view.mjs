import {visionPanelHTML} from './deepseek-vision-ui.mjs';
import {beamExamples} from './general-beam.mjs';
export function exchangeHTML(){
 return `<div class="ex-head"><h2 id="exTitle">模型导入与核对</h2><span>确认前保留当前工作模型</span><button id="gbIOClose" aria-label="关闭">×</button></div>
 <div class="ex-tabs" aria-label="导入方式">${Object.entries({ai:'AI 图片识别',paste:'粘贴 MDL / JSON',file:'导入模型文件',library:'经典模型库'}).map(([k,t])=>'<button data-entry="'+k+'">'+t+'</button>').join('')}</div>
 <div class="ex-main">
 <section class="ex-source">
  <div data-pane="ai" hidden>${visionPanelHTML()}</div>
  <div data-pane="paste">
   <h3>模型代码</h3><p>本地解析，无需密钥。使用外部 AI 时可复制下方提示词。</p>
   <textarea id="gbModelText" aria-label="模型代码" spellcheck="false" maxlength="64000" placeholder="在这里粘贴一个 MDL 1.0 或 JSON 模型…"></textarea>
   <div class="gb-io-buttons"><button class="primary" id="gbPreview">解析并预览</button><button id="gbExampleCode">填入示例</button><button id="gbPrompt">复制识图提示词</button></div>
   <details id="gbPromptDetails"><summary>查看 MDL 规范与提示词</summary><textarea id="gbPromptText" readonly aria-label="识图提示词"></textarea></details>
  </div>
  <div data-pane="file" hidden><h3>从已有模型开始</h3><p>选择 MDL、JSON 或文本文件，最多 64 KB。文件只在本地读取。</p><input id="gbModelFile" type="file" accept=".mdl,.json,.txt" aria-label="选择模型文件">
   <div class="gb-io-buttons"><button id="gbRestoreLocal">恢复本机模型</button><button id="gbRestoreDraft">恢复本机草稿</button></div></div>
  <div data-pane="library" hidden><h3>经典模型库</h3><p>选择一个工况，在核对区修改参数后导入。</p><div class="ex-library">${Object.entries(beamExamples).map(([k,e])=>'<button data-preset="'+k+'">'+e.name+'</button>').join('')}</div></div>
  <details class="ex-export"><summary>导出或保存当前工作模型</summary><div class="gb-io-buttons"><button id="gbCopyMDL">复制 MDL</button><button id="gbCopyJSON">复制 JSON</button><button id="gbExportMDL">导出 MDL</button><button id="gbExportJSON">导出 JSON</button><button id="gbExportStructure">结构图 SVG</button><button id="gbSaveLocal">保存在本机</button></div></details>
  <textarea id="gbManualCopy" aria-label="手动复制" readonly hidden></textarea>
  <p id="gbIOStatus" role="status"></p>
 </section>
 <section class="ex-review" aria-label="核对区">
  <div class="ex-row"><h3>结构预览</h3><span id="gbSourceName">等待导入</span></div>
  <div id="gbImportPreview"><div class="ex-empty"><svg viewBox="0 0 320 108" aria-hidden="true"><g fill="none" stroke="#598a90" stroke-width="2"><path d="M32 65H288M55 65l-11 17h22zM265 65l-11 17h22zM40 86h30M250 91h30"/><circle cx="259" cy="86" r="3"/><circle cx="271" cy="86" r="3"/></g><path d="M160 15v42m-6-8 6 8 6-8" stroke="#128778" stroke-width="3" fill="none"/></svg><strong>导入后在这里核对结构</strong><p>先检查支座、内铰和载荷方向，再补齐缺失参数。</p></div></div>
  <div id="gbFacts"></div><p id="gbMissing"></p><div id="gbWarnings"></div>
  <div id="gbEditArea" hidden><h3>修正参数</h3><p>编辑区竖向力和分布载荷向下为正，MDL 的 FY 向上为正。力偶逆时针为正。</p><div id="gbDraftFields"></div></div>
 </section>
 </div>
 <div class="ex-foot"><div id="gbDraftStatus" aria-live="polite">请先选择导入方式，生成待核对草稿。</div>
 <div class="gb-io-buttons"><button id="gbSaveDraft" disabled>本机暂存</button><button id="gbDownloadDraft" disabled>下载草稿</button><button id="gbApplyImport" class="primary" disabled>确认并应用模型</button></div></div>`;
}
