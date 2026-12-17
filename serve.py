"""開発用サーバー：キャッシュさせないので、編集がすぐ反映される。 python tools/serve.py [port]"""
import http.server, sys

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
http.server.ThreadingHTTPServer(('', port), H).serve_forever()
