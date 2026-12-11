#!/usr/bin/env python3
"""Arma los datos automotrices de la tienda.

Uso: python3 sitio/gen-automotriz.py datos/automotriz.json [carpeta-de-fotos]

Lee la tabla de piezas automotrices (vehículos, contenido del kit, bomba de
agua, ABS, equivalentes Fersa) y escribe sitio/js/auto-datos.js. Si se da una
carpeta con fotos <codigo>.webp, las reduce a 360 px y las deja en
sitio/img/auto/, y escribe la lista en sitio/js/auto-fotos.js.
No se publican precios de lista ni existencias: eso sale solo del catálogo.
"""
import json, os, re, sys
AQUI = os.path.dirname(os.path.abspath(__file__))
TIPOS = {
    'Transmission Clutch Kit LuK RepSet Pro': 'Kit de embrague LuK RepSet Pro',
    'Transmission Clutch Kit LuK RepSet': 'Kit de embrague LuK RepSet',
    'Transmission Clutch Kit': 'Kit de embrague',
    'Transmission Clutch Pressure Plate': 'Plato de presión de embrague',
    'Power Take Off (PTO) Friction Clutch': 'Embrague de toma de fuerza (PTO)',
    'Wheel Bearing Grease': 'Grasa para rodamientos de rueda',
    'Kits de distribución': 'Kit de distribución',
}
MEDIDAS = {
    'Clutch Disc Diameter': 'Diámetro del disco de embrague', 'Clutch Disc Spline Quantity': 'Estrías del disco',
    'Input Shaft Diameter': 'Diámetro de la flecha de mando', 'Length': 'Largo', 'Width': 'Ancho', 'Height': 'Alto',
    'Outside Diameter': 'Diámetro exterior', 'Inside Diameter': 'Diámetro interior',
    'Pulley 1 Mount Hole Diameter': 'Diámetro del barreno de montaje de la polea', 'Pulley 1 Width': 'Ancho de la polea',
    'Pulley Groove Quantity': 'Canales de la polea', 'Pad Wear Sensor Type': 'Sensor de desgaste',
    'Rotor Thickness': 'Espesor del disco', 'Minimum Thickness': 'Espesor mínimo', 'Bolt Hole Quantity': 'Número de barrenos',
    'Rotor Center Bore Inside Diameter': 'Diámetro del centro del disco', 'Rotor Hat Depth': 'Altura de la campana',
    'Flange Diameter': 'Diámetro de la brida', 'Brake Pilot Diameter': 'Diámetro piloto del freno',
    'Wheel Stud Quantity': 'Número de birlos', 'Bolt Hole Diameter': 'Diámetro del círculo de barrenos',
    'Anchura total': 'Ancho total', 'Drum Inside Diameter': 'Diámetro interior del tambor',
    'Minimum Drum Diameter': 'Diámetro máximo de desgaste del tambor', 'Brake Drum Diameter': 'Diámetro del tambor',
    'Drum Bolt Hole Quantity': 'Barrenos del tambor', 'Drum Center Bore Diameter': 'Diámetro del centro del tambor',
    'Outer diameter wheel centering 1': 'Diámetro de centrado de la rueda', 'Outer diameter knuckle centering 1': 'Diámetro de centrado del mango',
    'Width wheel flange - knuckle flange': 'Distancia entre brida de rueda y brida del mango',
    'Bearing Width': 'Ancho del rodamiento', 'Bearing Width Outer Ring': 'Ancho del aro exterior',
    'Bearing Outside Diameter': 'Diámetro exterior del rodamiento', 'Bearing Inside Diameter': 'Diámetro interior del rodamiento',
    'Hub Pilot Diameter': 'Diámetro piloto de la maza', 'Hub Bolt Hole Diameter': 'Diámetro de barrenos de la maza',
    'Master Cylinder Port Quantity': 'Número de puertos', 'Master Cylinder Bore Diameter': 'Diámetro del cilindro',
    'Positive Offset': 'Desplazamiento (offset)', 'Stud Thread Diameter': 'Rosca del birlo',
    'Inner diameter CRB (di)': 'Diámetro interior del collarín', 'Clutch contact diameter ddruck': 'Diámetro de contacto con el embrague',
    'Output Shaft Spline Quantity': 'Estrías de la flecha de salida', 'Input Shaft Spline Quantity': 'Estrías de la flecha de entrada',
    'Output Shaft Length': 'Largo de la flecha de salida', 'Pilot Diameter': 'Diámetro piloto', 'Clutch Diameter': 'Diámetro del embrague',
    'Outer diameter pilot bearing D': 'Diámetro exterior del balero piloto', 'Inner diameter pilot bearing d': 'Diámetro interior del balero piloto',
    'Total width pilot bearing B': 'Ancho del balero piloto',
}
SIN_UNIDAD = re.compile(r'Quantity|Type|Estrías|Número|Canales|Barrenos|Sensor|Rosca')
def medidas(txt):
    out = []
    for par in str(txt or '').split(';'):
        if ':' not in par: continue
        n, v = [x.strip() for x in par.split(':', 1)]
        es = MEDIDAS.get(n)
        if not es or not v: continue
        if re.fullmatch(r'-?\d+(\.\d+)?', v) and not SIN_UNIDAD.search(n) and not SIN_UNIDAD.search(es): v += ' mm'
        out.append([es, v])
    return out
def clave(s): return re.sub(r'[^A-Z0-9]', '', str(s).upper())
def limpio(s): return re.sub(r'\s+', ' ', str(s or '')).strip()
filas = json.load(open(sys.argv[1], encoding='utf-8'))
datos = {}
for f in filas:
    t = limpio(f.get('tipo_pieza')); t = TIPOS.get(t, t)
    if re.search(r'\b(Transmission|Clutch|Wheel|Bearing|Kit [A-Z][a-z]+ing)\b', t): t = ''
    r = {}
    if t: r['t'] = t
    d = limpio(f.get('descripcion_schaeffler'))
    if d and d.lower() != t.lower(): r['d'] = d
    v = limpio(f.get('vehiculos'))
    if v: r['v'] = v
    k = limpio(f.get('contenido_kit'))
    if k: r['k'] = k
    b = limpio(f.get('incluye_bomba_agua'))
    if b in ('Sí', 'No'): r['b'] = 1 if b == 'Sí' else 0
    a = limpio(f.get('abs'))
    if a.startswith('Sí'): r['a'] = a
    elif a == 'No': r['a'] = 'No'
    x = medidas(f.get('ficha_tecnica'))
    if x: r['x'] = x
    e = limpio(f.get('equivalentes_fersa'))
    if e: r['f'] = e
    if r: datos[clave(f['codigo'])] = r
with open(os.path.join(AQUI, 'js', 'auto-datos.js'), 'w', encoding='utf-8') as s:
    s.write('/* Generado por sitio/gen-automotriz.py. No editar a mano. */\nwindow.DICOM_AUTO=' + json.dumps(datos, ensure_ascii=False, separators=(',', ':'), sort_keys=True) + ';\n')
print(len(datos), 'piezas con datos automotrices')
if len(sys.argv) > 2:
    from PIL import Image
    dest = os.path.join(AQUI, 'img', 'auto'); os.makedirs(dest, exist_ok=True)
    fotos = {}
    for f in filas:
        c = clave(f['codigo']); o = os.path.join(sys.argv[2], f['codigo'] + '.webp')
        if not os.path.isfile(o): continue
        im = Image.open(o).convert('RGBA')
        fondo = Image.new('RGB', im.size, (255, 255, 255)); fondo.paste(im, mask=im.split()[3])
        fondo.thumbnail((360, 360), Image.LANCZOS)
        fondo.save(os.path.join(dest, c + '.webp'), 'WEBP', quality=68, method=6)
        fotos[c] = 'img/auto/' + c + '.webp'
    with open(os.path.join(AQUI, 'js', 'auto-fotos.js'), 'w', encoding='utf-8') as s:
        s.write('/* Generado por sitio/gen-automotriz.py. No editar a mano. */\nwindow.DICOM_AUTO_FOTOS=' + json.dumps(fotos, separators=(',', ':'), sort_keys=True) + ';\n')
    print(len(fotos), 'fotos')
