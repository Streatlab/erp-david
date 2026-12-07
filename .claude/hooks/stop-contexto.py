#!/usr/bin/env python3
# Candado de relevo v4.1 (Rubén a Z_18, 7-dic-2026): pregunta al 70 %; aviso severo al 75 %; sin «guarda ya» automático.
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _contexto import leer_estado, leer_pregunta, toca_preguntar, TOPE, SEVERO  # noqa: E402

try:
    ev = json.load(sys.stdin)
except Exception:
    sys.exit(0)
if ev.get("stop_hook_active"):
    sys.exit(0)
ruta = ev.get("transcript_path")
pct, pedido = leer_estado(ruta)
if pct is None or pedido:
    sys.exit(0)
if pct >= TOPE:
    if not toca_preguntar(pct, leer_pregunta(ruta)):
        sys.exit(0)
    severo = ("AVISO SEVERO: el sistema resume solo al 78 % y ahí se pierde detalle. Dile a Rubén en una línea, antes del botón, que conviene relevar YA. " if pct >= SEVERO else "")
    msg = (severo + f"CONTEXTO {pct:.0f} % (tope {TOPE} %): pregunta a Rubén AHORA con AskUserQuestion, una pregunta "
           "«¿Relevo este chat?» con dos opciones: «Sí, relevo» y «Espera». Nada más en esa respuesta. "
           "Si dice Sí: escribe el «Vamos por aquí» (5 líneas) en tu libreta, súbela a trabajo, pon al día tu tablero "
           "y manda a Z (fila 1 de docs/VERDAD/CHATS.md de Binagre: hoy session_01BRB4rpten8tqHfNKfEMYhK) con send_message «pido relevo» + ese texto. "
           "Si dice Espera: sigue; se te volverá a preguntar al 75 % (aviso severo) y luego cada +5 %.")
else:
    sys.exit(0)
print(json.dumps({"decision": "block", "reason": "Contexto: " + msg}, ensure_ascii=False))
sys.exit(0)
