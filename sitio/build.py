"""Arma la página en un solo archivo HTML (para abrirla con doble clic o enviarla).

Uso:  python3 sitio/build.py [salida.html] [datos.json]

Toma sitio/index.html y mete dentro los estilos (css/), los programas (js/),
las imágenes (img/) y el catálogo (datos.json). El sitio publicado usa los
mismos archivos sin juntar; por eso aquí no se cambia nada del contenido.
"""
import base64, json, mimetypes, os, re, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, 'dist', 'DICOM tienda.html')
DATOS = sys.argv[2] if len(sys.argv) > 2 else os.path.join(AQUI, 'datos.json')

def lee(rel, modo='r'):
    with open(os.path.join(AQUI, rel), modo, **({} if 'b' in modo else {'encoding': 'utf8'})) as f:
        return f.read()

_cache = {}
def uri(rel):
    if rel not in _cache:
        mime = mimetypes.guess_type(rel)[0] or {'webp': 'image/webp', 'svg': 'image/svg+xml'}[rel.rsplit('.', 1)[1]]
        _cache[rel] = f'data:{mime};base64,' + base64.b64encode(lee(rel, 'rb')).decode()
    return _cache[rel]

def imagenes(texto):
    return re.sub(r'''(?<![\w/.-])img/[\w./-]+\.(?:webp|png|jpe?g|svg|gif)''', lambda m: uri(m.group(0)), texto)

html = lee('index.html')
html = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">', lambda m: '<style>\n' + imagenes(lee(m.group(1)).replace('../img/', 'img/')) + '</style>', html)
def script(m):
    return '<script>\n' + imagenes(lee(m.group(1))).replace('</script', '<\\/script') + '</script>'
html = re.sub(r'<script src="(js/[^"]+)"></script>', script, html)
datos = json.load(open(DATOS, encoding='utf8'))
blob = json.dumps(datos, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
assert html.count('<script type="application/json" id="datos">{}</script>') == 1, 'falta el lugar de los datos'
html = html.replace('<script type="application/json" id="datos">{}</script>', '<script type="application/json" id="datos">' + blob + '</script>')
html = imagenes(html)
falt = re.findall(r'(?:src|href)="((?:css|js|img)/[^"]+)"', html)
assert not falt, 'quedaron archivos sin juntar: %s' % falt[:5]
os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
with open(SALIDA, 'w', encoding='utf8') as f:
    f.write(html)
print(os.path.getsize(SALIDA) // 1024, 'KB ->', SALIDA)
