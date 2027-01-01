// Browser-only controls, kept separate from model editing and physics.
import {DEEPSEEK_MODEL,MAX_IMAGES,MAX_IMAGE_BYTES,usesLocalBridge,encodeVisionFile,testDeepSeek,recognizeDeepSeek} from './deepseek-vision.mjs';
const $=id=>document.getElementById(id);
export const visionPanelHTML=()=>`<details class="gb-ai-panel" id="gbAIPanel" open>
 <summary><span>DeepSeek 图片识别</span><small>可选联网功能</small></summary>
 <div class="gb-ai-body">
  <p class="gb-ai-description">题图仅在点击识别后发送至 DeepSeek 官方 API，可能计费。请先裁掉个人信息。</p>
  <label class="gb-field"><span>DeepSeek 模型</span><input id="gbAIModel" value="${DEEPSEEK_MODEL}" readonly aria-label="DeepSeek 视觉模型"></label>
  <div class="gb-ai-keyrow"><label class="gb-field"><span>API Key（仅本次页面）</span><input type="password" id="gbAIKey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-…" aria-label="DeepSeek API Key"></label><button type="button" id="gbAIKeyClear" title="立即清除 API Key">清除</button></div>
  <div class="gb-ai-connection"><span id="gbAITransport"></span><button type="button" id="gbAITest">测试连接</button></div>
  <label class="gb-ai-upload" for="gbAIImage"><span class="gb-ai-upload-icon" aria-hidden="true">＋</span><strong>选择题目照片或截图</strong><small>1–2 张 · JPG / PNG / GIF / WebP · 每张 ≤ 8 MB、8192 px、2400 万像素</small><input id="gbAIImage" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp"></label>
  <div id="gbAIImagePreview" class="gb-ai-images"></div>
  <label class="gb-field"><span>补充题目文字（可选）</span><textarea id="gbAIContext" rows="2" maxlength="4000" placeholder="例如：梁长 4 m，左端铰支，右端滚动；图中文字不清时可补充。"></textarea></label>
  <p class="gb-ai-privacy">连接测试只读取模型列表。密钥仅在本页内存中使用，关闭窗口后可继续核对草稿。</p>
  <div class="gb-io-buttons"><button class="primary" type="button" id="gbAIRecognize" disabled>识别并生成草稿</button><button type="button" id="gbAICancel" disabled>取消请求</button></div>
  <p id="gbAIStatus" class="gb-ai-status" role="status" aria-live="polite">待填写 Key 并选择图片。</p>
  <button type="button" id="gbAIUsePending" class="hidden">载入已生成的结果</button>
  <details id="gbAIRaw" hidden><summary>查看或修正识别原文</summary><textarea id="gbAIText" maxlength="64000" aria-label="识别原文"></textarea><button type="button" id="gbAIReparse">重新解析识别原文</button></details>
  <details class="gb-ai-help"><summary>连接失败怎么办？</summary><p>若 API 连接或图片识别失败，请检查网络、API Key、账户余额与模型权限；也可使用“粘贴 MDL / JSON” 手动导入。请勿向他人提供 API Key。</p></details>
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
  $('gbAIRaw').hidden=false;$('gbAIText').value=result.text;
  const valid=onResult(result.text);
  if(valid&&!matchMedia('(max-width:760px)').matches)thumbs.scrollIntoView({block:'start'});
  say(valid?'识别完成，已生成草稿。请核对右侧尺寸、方向、约束及载荷后再确认。'+(result.usage!==null?' 本次总 tokens：'+result.usage+'。':''):'结果未载入，请查看具体提示。可展开识别原文修正后重新解析。',!valid);
 }
 $('gbAITransport').title=local?'API Key 通过本机回环地址转发，最终请求使用 HTTPS。':'API 请求直接发送至 https://api.deepseek.com';
 key.addEventListener('input',controls);
 $('gbAIKeyClear').onclick=()=>{if(request)request.abort();key.value='';say('API Key 已清除。');controls();};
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
   const remove=document.createElement('button');remove.type='button';remove.textContent='清除图片';remove.onclick=()=>{if(request)return;generation++;clearImages();say('图片已清除。');controls();};thumbs.append(remove);
   say('图片已在本地准备好，尚未上传。');
  }catch(e){if(revision===generation){clearImages();say(e.message,true);}}finally{controls();}
 };
 async function run(kind){
  if(request)return;
  if(kind==='vision'&&(/\bsk-[\w-]{12,}/i.test(context.value)||key.value.trim()&&context.value.includes(key.value.trim()))){say('请移除补充文字中的疑似凭据。',true);return;}
  if(kind==='vision'&&(!images.length||!key.value.trim()))return;
  const before=getEditorText(),dirty=isDirty(),previous=$('gbAIText').value;
  if(kind==='vision'&&(before.trim()||dirty||pending||$('gbAIText').value)&&!confirm('成功识别后，用新结果替换现有识别原文和待核对草稿？当前工作模型不变。'))return;
  const operation=new AbortController();request=operation;controls();
  say(kind==='test'?'正在验证 DeepSeek API Key…':'正在将题图发送至 DeepSeek 识别，请耐心等待…');
  try{
   if(kind==='test'){const r=await testDeepSeek(key.value,{signal:operation.signal});if(!operation.signal.aborted)say(r.available?'连接成功，模型列表包含 '+DEEPSEEK_MODEL+'。图片能力仍需识别请求验证。':'Key 验证成功，但模型列表未列出 '+DEEPSEEK_MODEL+'；图片识别仍需实际验证。',!r.available);}
   else{const result=await recognizeDeepSeek(key.value,images.map(i=>i.data),context.value,{signal:operation.signal});if(!operation.signal.aborted){clearPending();applyText(result,previous===$('gbAIText').value?before:null,dirty)}}
  }catch(e){if(!operation.signal.aborted)say(e.message,true);}
  finally{if(request===operation){request=null;controls();}}
 }
 $('gbAITest').onclick=()=>run('test');$('gbAIRecognize').onclick=()=>run('vision');
 $('gbAICancel').onclick=()=>{if(request){request.abort();say('已取消等待。已发送的请求仍可能由 DeepSeek 处理及计费。');}};
 $('gbAIUsePending').onclick=()=>{if(pending&&confirm('用已生成的 AI 结果替换当前导入草稿？')){const text=pending;clearPending();$('gbAIRaw').hidden=false;$('gbAIText').value=text;const valid=onResult(text);say(valid?'已载入 AI 草稿，请核对模型。':'请在识别原文中修正后再解析。',!valid);}};
 $('gbAIReparse').onclick=()=>{if(isDirty()&&!confirm('用修正后的识别原文重新生成草稿？'))return;const ok=onResult($('gbAIText').value);say(ok?'原文已重新解析。':'请按提示修正识别原文。',!ok)};
 controls();
 function close(){if(request){request.abort();say('已取消等待，请重新发起识别。');}generation++;key.value='';controls();}
 window.addEventListener('pagehide',close);
 return {close,clear(){if(request)request.abort();generation++;clearImages();clearPending();context.value='';$('gbAIText').value='';$('gbAIRaw').hidden=true;say('题图与识别草稿已清除。');controls()}};
}
