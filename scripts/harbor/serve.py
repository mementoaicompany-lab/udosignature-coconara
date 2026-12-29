from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
Path('frames').mkdir(exist_ok=True)
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  if self.headers.get('Host')!='127.0.0.1:8937' or self.path not in ('/','/film.js','/title.woff2'):return self.send_error(404)
  name,mime = {'/':('index.html','text/html'),'/film.js':('film.js','application/javascript'),'/title.woff2':('../../assets/fonts/CocoTitle-Regular.woff2','font/woff2')}[self.path]
  data=Path(name).read_bytes()
  self.send_response(200);self.send_header('Content-Type',mime);self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(data)
 def do_POST(self):
  if self.headers.get('Origin')!='http://127.0.0.1:8937' or not re.fullmatch('/[0-9]{4}',self.path):return self.send_error(403)
  n=int(self.headers['Content-Length'])
  if n>3000000:return self.send_error(413)
  data=self.rfile.read(n)
  if data[:2]!=bytes((255,216)):return self.send_error(400)
  Path('frames',self.path[1:]+'.jpg').write_bytes(data)
  self.send_response(204);self.end_headers()
 def log_message(self,*args):pass
ThreadingHTTPServer(('127.0.0.1',8937),Handler).serve_forever()
