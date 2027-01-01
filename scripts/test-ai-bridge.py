"""Local bridge integration smoke test. Mock all upstream calls, never contact DeepSeek."""
import importlib.util
import http.client
import io
import json
import threading
from pathlib import Path
spec=importlib.util.spec_from_file_location("mllbridge",Path(__file__).with_name("start-ai-lab.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
server=m.ThreadingHTTPServer((m.HOST,0),m.LocalLab)
m.PORT=server.server_address[1];m.ORIGIN=f'http://{m.HOST}:{m.PORT}'
sent=[]
class Mock:
    def open(self,req,timeout):
        sent.append(req)
        if len(sent)==3:
            return io.BytesIO(json.dumps({'choices':[{'message':{'content':'first'}},{'message':{'content':'second'}}]}).encode())
        assert req.full_url in ('https://api.deepseek.com/models','https://api.deepseek.com/chat/completions')
        assert req.get_header('Authorization')=='Bearer sk-synthetic-test'
        return io.BytesIO(json.dumps({'data':[{'id':'deepseek-flash','extra':'ignored'}]} if req.method=='GET' else {'choices':[{'finish_reason':'stop','message':{'content':'MDL 1.0','reasoning_content':'ignored'}}],'usage':{'total_tokens':10}}).encode())
m.OPENER=Mock()
thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
headers={'X-MLL-Local':'1','Authorization':'Bearer sk-synthetic-test','Content-Type':'application/json'}
payload={'model':'deepseek-flash','stream':False,'max_tokens':4096,'thinking':{'type':'disabled'},'messages':[{'role':'system','content':'MDL'},{'role':'user','content':[{'type':'text','text':'test'},{'type':'image_url','image_url':{'url':'data:image/png;base64,AAAA','detail':'high'}}]}]}
def request(method,path,body=None,extra=None):
    c=http.client.HTTPConnection(m.HOST,m.PORT,timeout=5)
    try:
        c.request(method,path,body=json.dumps(body).encode() if body is not None else None,headers={**headers,**(extra or {})})
        r=c.getresponse();return r.status,r.read()
    finally:c.close()
try:
    assert request('GET','/')[0]==200
    assert request('GET','/api/deepseek/models',extra={'Origin':'https://untrusted.example'})[0]==403
    assert request('GET','/api/deepseek/models',extra={'Host':'evil.example'})[0]==403
    assert request('GET','/api/deepseek/models',extra={'X-MLL-Local':''})[0]==403
    assert request('GET','/api/deepseek/models',extra={'Authorization':''})[0]==401
    assert request('GET','/api/anything')[0]==404
    status,body=request('GET','/api/deepseek/models');assert status==200 and json.loads(body)=={'data':[{'id':'deepseek-flash'}]}
    assert request('POST','/api/deepseek/vision',dict(payload,model='other'))[0]==400
    status,body=request('POST','/api/deepseek/vision',payload);assert status==200 and b'reasoning_content' not in body and b'MDL 1.0' in body
    assert len(sent)==2
    status,body=request('POST','/api/deepseek/vision',payload)
    assert status==200 and json.loads(body)=={'choices':[{},{}]}
    print('PASS: loopback bridge local static serving, Host/Origin/header/auth rejection, fixed upstream paths, model shape, filtered response; mocked upstream only.')
finally:
    server.shutdown();server.server_close();thread.join()
