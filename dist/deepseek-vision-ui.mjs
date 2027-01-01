// Browser-only controls, kept separate from model editing and physics.
import {DEEPSEEK_MODEL,MAX_IMAGES,MAX_IMAGE_BYTES,usesLocalBridge,encodeVisionFile,testDeepSeek,recognizeDeepSeek} from './deepseek-vision.mjs';
const $=id=>document.getElementById(id);
export const visionPanelHTML=()=>`<details class="gb-ai-panel" id="gbAIPanel" open>
 <summary><span>DeepSeek 图片识别</span><small>可选联网功能</small></summary>
 <div class="gb-ai-body">
  <p class="gb-ai-description">填写自己的 API Key，选择题目图片，自动生成可编辑的 MDL 草稿。原有手动导入方式仍可使用。</p>
  <label class="gb-field"><span>DeepSeek 模型</span><input id="gbAIModel" value="${DEEPSEEK_MODEL}" readonly aria-label="DeepSeek 视觉模型"></label>
  <div class="gb-ai-keyrow"><label class="gb-field"><span>API Key（仅本次页面）</span><input type="password" id="gbAIKey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-…" aria-label="DeepSeek API Key"></label><button type="button" id="gbAIKeyClear" title="立即清除 API Key">清除</button></div>
  <div class="gb-ai-connection"><span id="gbAITransport"></span><button type="button" id="gbAITest">测试连接</button></div>
  <label class="gb-ai-upload" for="gbAIImage"><span class="gb-ai-upload-icon" aria-hidden="true">＋</span><strong>选择题目照片或截图</strong><small>最多 2 张，每张 ≤ 8 MB · JPG / PNG / GIF / WebP</small><input id="gbAIImage" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp"></label>
  <div id="gbAIImagePreview" class="gb-ai-images"></div>
  <label class="gb-field"><span>补充题目文字（可选）</span><textarea id="gbAIContext" rows="2" maxlength="4000" placeholder="例如：梁长 4 m，左端铰支，右端滚动；图中文字不清时可补充。"></textarea></label>
  <p class="gb-ai-privacy">仅点击测试或识别才发送请求；题图直接发送至 DeepSeek，识别可能产生 API 费用。Key 不写入本地保存、导出或项目源码；请勿上传隐私信息。</p>
  <div class="gb-io-buttons"><button class="primary" type="button" id="gbAIRecognize" disabled>识别并生成草稿</button><button type="button" id="gbAICancel" disabled>取消请求</button></div>
  <p id="gbAIStatus" class="gb-ai-status" role="status" aria-live="polite">待填写 Key 并选择图片。</p>
  <button type="button" id="gbAIUsePending" class="hidden">载入已生成的结果</button>
  <details class="gb-ai-help"><summary>连接失败怎么办？</summary><p>若网络正常但浏览器直连被跨域策略阻止，可从完整项目启动“启动AI实验室-Windows.bat”（Mac 可运行 <code>python3 scripts/start-ai-lab.py</code>）。它仅监听本机；无需付费服务器。没有 Python 时依然可以使用原 MDL/JSON 方式。</p></details>
 </div>
</details>`;
export function mountVisionPanel({onResult,getEditorText,isDirty=()=>false}){
 let images=[],generation=0,request=null,pending=null;
 const key=$('gbAIKey'),file=$('gbAIImage'),context=$('gbAIContext'),thumbs=$('gbAIImagePreview'),status=$('gbAIStatus');
 const local=usesLocalBridge();
 $('gbAITransport').textContent=local?'本机中转 · 仅转发到 DeepSeek':'浏览器直连 · 官方 API';
 const say=(message,error=false)=>{status.textContent=message;status.classList.toggle('gb-ai-error',error);};
 function controls(){
  const busy=!!request;
  key.disabled=busy;file.disabled=busy;context.disabled=busy;$('gbAIRecognize').disabled=busy||!key.value.trim()||images.length===0;$('gbAITest').disabled=busy||!key.value.trim();$('gbAICancel').disabled=!busy;
 }
 function clearImages(){images.forEach(i=>URL.revokeObjectURL(i.preview));images=[];thumbs.replaceChildren();file.value='';}
 function clearPending(){pending=null;$('gbAIUsePending').classList.add('hidden');}
 function applyText(result,initial,dirty){
  if(getEditorText()!==initial||isDirty()!==dirty){pending=result.text;$('gbAIUsePending').classList.remove('hidden');say('识别已完成；检测到草稿有变化，结果暂存，点击下方按钮再载入。');return;}
  const valid=onResult(result.text);
  say(valid?'识别完成，已生成草稿。请核对右侧尺寸、方向、约束及载荷后再确认。'+(result.usage!==null?' 本次总 tokens：'+result.usage+'。':''):'AI 已返回文本，但语法检查未通过。已将原始文本放入手动输入区，请修正后重新解析。',!valid);
 }
 $('gbAITransport').title=local?'API Key 通过本机回环地址转发，最终请求使用 HTTPS。':'API 请求直接发送至 https://api.deepseek.com';
 key.addEventListener('input',controls);
 $('gbAIKeyClear').onclick=()=>{if(request)request.abort();key.value='';clearPending();say('API Key 已清除。');controls();};
 file.onchange=async()=>{
  const revision=++generation,selected=Array.from(file.files??[]);
  // New selection invalidates previous previews; do not upload until explicit recognition.
  images.forEach(i=>URL.revokeObjectURL(i.preview));images=[];thumbs.replaceChildren();controls();
  if(!selected.length){say('未选择图片。');return;}
  if(selected.length>MAX_IMAGES||selected.some(f=>!f.size||f.size>MAX_IMAGE_BYTES)){file.value='';say('请选择 1–2 张图片，每张不超过 8 MB。',true);return;}
  say('正在本地读取图片…');
  try{
   const encoded=await Promise.all(selected.map(encodeVisionFile));if(revision!==generation)return;
   images=selected.map((f,i)=>({name:f.name,size:f.size,data:encoded[i],preview:URL.createObjectURL(f)}));
   for(const item of images){const row=document.createElement('div');row.className='gb-ai-image';const img=document.createElement('img');img.src=item.preview;img.alt='待识别题图';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=item.name;const size=document.createElement('small');size.textContent=(item.size/1024).toFixed(0)+' KB';info.append(name,size);row.append(img,info);thumbs.append(row);}
   const remove=document.createElement('button');remove.type='button';remove.textContent='清除图片';remove.onclick=()=>{generation++;clearImages();say('图片已清除。');controls();};thumbs.append(remove);
   say('图片已在本地准备好，尚未上传。');
  }catch(e){if(revision===generation){clearImages();say(e.message,true);}}finally{controls();}
 };
 async function run(kind){
  if(request)return;
  if(kind==='vision'&&(!images.length||!key.value.trim()))return;
  const before=getEditorText(),dirty=isDirty();
  if(kind==='vision'&&(before.trim()||dirty)&&!confirm('识别完成后将替换左侧 MDL 文本及尚未确认的导入草稿；当前工作模型不变。继续吗？'))return;
  const operation=new AbortController();request=operation;clearPending();controls();
  say(kind==='test'?'正在验证 DeepSeek API Key…':'正在将题图发送至 DeepSeek 识别，请耐心等待…');
  try{
   if(kind==='test'){const r=await testDeepSeek(key.value,{signal:operation.signal});if(!operation.signal.aborted)say(r.available?'连接成功，模型列表包含 '+DEEPSEEK_MODEL+'。':'Key 验证成功，但模型列表未列出 '+DEEPSEEK_MODEL+'；图片识别仍需实际验证。',!r.available);}
   else{const result=await recognizeDeepSeek(key.value,images.map(i=>i.data),context.value,{signal:operation.signal});if(!operation.signal.aborted)applyText(result,before,dirty);}
  }catch(e){if(!operation.signal.aborted)say(e.message,true);}
  finally{if(request===operation){request=null;controls();}}
 }
 $('gbAITest').onclick=()=>run('test');$('gbAIRecognize').onclick=()=>run('vision');
 $('gbAICancel').onclick=()=>{if(request){request.abort();say('已取消等待。已发送的请求仍可能由 DeepSeek 处理及计费。');}};
 $('gbAIUsePending').onclick=()=>{if(pending&&confirm('用已生成的 AI 结果替换当前导入草稿？')){const text=pending;clearPending();const valid=onResult(text);say(valid?'已载入 AI 草稿，请核对模型。':'已载入原始文本，请修正语法。',!valid);}};
 controls();
 function close(){if(request){request.abort();say('已取消等待，请重新发起识别。');}generation++;clearImages();clearPending();context.value='';controls();}
 return {close};
}
