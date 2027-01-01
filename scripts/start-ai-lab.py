#!/usr/bin/env python3
"""Optional loopback-only server for browsers where DeepSeek CORS blocks direct calls.
No stored credentials, no third-party proxy, no dependencies beyond Python 3.
"""
import json
import os
import threading
import urllib.request
import urllib.error
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST='127.0.0.1'
PORT=8765
ORIGIN=f'http://{HOST}:{PORT}'
BASE='https://api.deepseek.com'
DIST=Path(__file__).resolve().parent.parent/'dist'
MAX_BODY=24*1024*1024
MAX_RESPONSE=2*1024*1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

OPENER=urllib.request.build_opener(NoRedirect())

class LocalLab(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)
    def log_message(self, fmt, *args):
        # Never log any requests, API keys, images, or responses.
        pass
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def reply(self, status, data):
        body=json.dumps(data,ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError,ConnectionResetError):
            pass
    def check_local(self):
        # Host prevents DNS rebinding. Custom header and origin checks prevent
        # cross-site browser requests; no CORS headers are exposed.
        return (self.headers.get('Host')==f'{HOST}:{PORT}' and
                self.headers.get('Origin') in (None,ORIGIN) and
                self.headers.get('X-MLL-Local')=='1')
    def do_GET(self):
        if self.path=='/api/deepseek/models':
            self.forward('GET','/models',None)
        elif self.path.startswith('/api/'):
            self.reply(404,{'error':'unsupported'})
        else:
            super().do_GET()
    def do_POST(self):
        if self.path!='/api/deepseek/vision':
            return self.reply(404,{'error':'unsupported'})
        if not self.check_local():
            return self.reply(403,{'error':'local only'})
        try:
            length=int(self.headers.get('Content-Length','0'))
        except ValueError:
            return self.reply(400,{'error':'invalid length'})
        if length<=0 or length>MAX_BODY:
            return self.reply(413,{'error':'body limit'})
        self.connection.settimeout(20)
        try:
            data=self.rfile.read(length)
            obj=json.loads(data)
            # Narrow API surface: fixed model and operation. No tools, URLs,
            # file uploads, arbitrary upstream paths or alternate hosts.
            if not valid_vision(obj):
                return self.reply(400,{'error':'invalid vision payload'})
        except Exception:
            return self.reply(400,{'error':'invalid body'})
        self.connection.settimeout(165)
        self.forward('POST','/chat/completions',data)
    def forward(self, method, path, data):
        if not self.check_local():
            return self.reply(403,{'error':'local only'})
        authorization=self.headers.get('Authorization','')
        if not authorization.startswith('Bearer ') or not (8<=len(authorization)<=519) or not all(33<=ord(c)<=126 for c in authorization[7:]):
            return self.reply(401,{'error':'missing or invalid API key'})
        headers={'Authorization':authorization,'Accept':'application/json'}
        if data is not None:
            headers['Content-Type']='application/json'
        req=urllib.request.Request(BASE+path,data=data,headers=headers,method=method)
        try:
            with OPENER.open(req,timeout=145) as upstream:
                raw=upstream.read(MAX_RESPONSE+1)
                if len(raw)>MAX_RESPONSE:
                    return self.reply(502,{'error':'response limit'})
                obj=json.loads(raw)
                if path=='/models':
                    # Return only model IDs.
                    result={'data':[{'id':x.get('id')} for x in obj.get('data',[]) if isinstance(x,dict) and isinstance(x.get('id'),str)]}
                else:
                    # Forward only final message, finish reason, and total token usage.
                    choices=obj.get('choices')
                    # Preserve multiplicity without forwarding any extra candidate text.
                    if isinstance(choices,list) and len(choices)>1:
                        return self.reply(200,{'choices':[{},{}]})
                    first=choices[0] if isinstance(choices,list) and choices and isinstance(choices[0],dict) else {}
                    message=first.get('message') or {}
                    result={'choices':[{'finish_reason':first.get('finish_reason'),'message':{'content':message.get('content')}}],
                            'usage':{'total_tokens':(obj.get('usage') or {}).get('total_tokens')}}
                self.reply(200,result)
        except urllib.error.HTTPError as err:
            # Never display/log provider error content or redirects.
            category='upstream request failed'
            try:
                detail=err.read(8192).decode('utf-8','replace').lower()
                if ('image' in detail or 'vision' in detail or 'multimodal' in detail) and any(s in detail for s in ('not support','unsupported','not allowed','not available','text only','does not accept')):
                    category='image unsupported'
                elif 'quota' in detail or 'balance' in detail:
                    category='quota'
            except Exception:
                pass
            self.reply(err.code if 400<=err.code<=599 else 502,{'error':category})
        except TimeoutError:
            self.reply(504,{'error':'upstream timeout'})
        except Exception:
            self.reply(502,{'error':'upstream unavailable'})

def valid_vision(obj):
    if not isinstance(obj,dict) or set(obj)!= {'model','stream','max_tokens','thinking','messages'}:
        return False
    if obj.get('model')!='deepseek-flash' or obj.get('stream') is not False or obj.get('max_tokens')!=4096 or obj.get('thinking')!={'type':'disabled'}:
        return False
    messages=obj.get('messages')
    if not isinstance(messages,list) or len(messages)!=2:
        return False
    system,user=messages
    if not isinstance(system,dict) or set(system)!= {'role','content'} or system['role']!='system' or not isinstance(system['content'],str) or len(system['content'])>12000:
        return False
    if not isinstance(user,dict) or set(user)!= {'role','content'} or user['role']!='user':
        return False
    parts=user['content']
    if not isinstance(parts,list) or len(parts) not in (2,3):return False
    if not isinstance(parts[0],dict) or set(parts[0])!= {'type','text'} or parts[0]['type']!='text' or not isinstance(parts[0]['text'],str) or len(parts[0]['text'])>6000:
        return False
    for part in parts[1:]:
        if not isinstance(part,dict) or set(part)!= {'type','image_url'} or part['type']!='image_url':return False
        image=part['image_url']
        if not isinstance(image,dict) or set(image)!= {'url','detail'} or image['detail']!='high':return False
        url=image['url']
        if not isinstance(url,str) or not url.startswith(('data:image/jpeg;base64,','data:image/png;base64,','data:image/gif;base64,','data:image/webp;base64,')) or len(url)>11184880:return False
    return True

if __name__=='__main__':
    if not (DIST/'index.html').is_file():
        raise SystemExit('Missing dist/index.html. Please extract the complete project ZIP.')
    server=ThreadingHTTPServer((HOST,PORT),LocalLab)
    print('Mechanics Virtual Lab - local AI mode')
    print(f'Open {ORIGIN}/ in your browser. Keep this window open. Ctrl+C to stop.')
    print('No keys, pictures or API responses are stored by this server.')
    if os.environ.get('MLL_NO_BROWSER')!='1':
        threading.Timer(.5,lambda:webbrowser.open(ORIGIN+'/')).start()
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
