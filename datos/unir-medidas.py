#!/usr/bin/env python3
"""Une las tandas de medidas de medias.schaeffler.es en datos/medidas-schaeffler.json.

Uso: python3 -I datos/unir-medidas.py datos/medidas-schaeffler.json tanda-1.json [tanda-2.json ...]
Cada tanda es una lista de {codigo, d, D, B, kg, coincidencia, ...}. Se guardan solo los
renglones con alguna medida, como {CLAVE: [d, D, B, kg]} (0 = dato desconocido); la clave es
el codigo en mayusculas sin signos, igual que claveDeBusqueda. Lo ya guardado se conserva y
una tanda posterior lo sustituye.
"""
import json, os, re, sys

def num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return 0
    if not (0 < x < 100000):
        return 0
    x = round(x, 4)
    return int(x) if x == int(x) else x

def main():
    salida, tandas = sys.argv[1], sys.argv[2:]
    tabla = json.load(open(salida, encoding='utf8')) if os.path.exists(salida) else {}
    nuevos = 0
    for ruta in tandas:
        for r in json.load(open(ruta, encoding='utf8')):
            if not isinstance(r, dict) or str(r.get('coincidencia', '')).startswith('no encontrado'):
                continue
            clave = re.sub(r'[^A-Z0-9]', '', str(r.get('codigo', '')).upper())
            d, D, B, kg = (num(r.get(k)) for k in ('d', 'D', 'B', 'kg'))
            if d and D and D <= d:
                continue
            if not clave or not (d or D or B):
                continue
            nuevos += clave not in tabla
            tabla[clave] = [d, D, B, kg]
    with open(salida, 'w', encoding='utf8') as f:
        f.write('{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(tabla[k], separators=(',', ':')) for k in sorted(tabla)) + '\n}\n')
    print(f'{len(tabla)} codigos con medidas ({nuevos} nuevos)')

main()
