"""開発用サーバー：キャッシュさせないので、編集がすぐ反映される。 python serve.py [port]"""
import http.server, os, sys

os.chdir(os.path.dirname(os.path.abspath(__file__)))

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8793
http.server.ThreadingHTTPServer(('', port), H).serve_forever()
