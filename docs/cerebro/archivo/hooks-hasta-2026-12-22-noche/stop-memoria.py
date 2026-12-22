#!/usr/bin/env python3
# SIN RELEVOS (Rubén, 22-dic-2026). Antes de que el chat se resuma solo, manda guardar las notas SIN preguntar.
# Chats grandes (1 M): avisa al 62 % y al 70 %. Pequeños (400 k): al 80 % y al 88 %.
import json, os, sys, tempfile
try:
    ev = json.load(sys.stdin)
except Exception:
    sys.exit(0)
if ev.get("stop_hook_active"):
    sys.exit(0)
try:
    lineas = open(ev.get("transcript_path"), encoding="utf-8", errors="ignore").readlines()
except Exception:
    sys.exit(0)
uso = pico = 0
for raw in lineas:
    # El resumen pone el contador a cero (esas líneas no llevan "usage": se miran antes).
    if '"compact_boundary"' in raw or '"isCompactSummary":true' in raw:
        uso = 0
        continue
    if '"usage"' not in raw:
        continue
    try:
        e = json.loads(raw)
    except Exception:
        continue
    if e.get("type") != "assistant" or e.get("isSidechain"):
        continue
    u = (e.get("message") or {}).get("usage") or {}
    t = sum(int(u.get(k) or 0) for k in ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"))
    if t:
        uso, pico = t, max(pico, t)
if not uso:
    sys.exit(0)
try:
    tope_plataforma = int(os.environ.get("CLAUDE_AUTOCOMPACT_PCT_OVERRIDE") or 0)
except ValueError:
    tope_plataforma = 0
grande = pico > 400_000 or tope_plataforma < 90
ventana = 1_000_000 if grande else 400_000
N1, N2 = (62, 70) if grande else (80, 88)
pct = uso / ventana * 100
marca = os.path.join(tempfile.gettempdir(), "memoria-aviso-%s" % (ev.get("session_id") or "x"))
try:
    avisado = float(open(marca).read().strip() or 0)
except Exception:
    avisado = 0.0
if pct < N1 - 20:
    if avisado:
        try:
            os.remove(marca)
        except Exception:
            pass
    sys.exit(0)
nivel = N2 if pct >= N2 else N1 if pct >= N1 else 0
if not nivel or avisado >= nivel:
    sys.exit(0)
try:
    open(marca, "w").write(str(nivel))
except Exception:
    pass
print(json.dumps({"decision": "block", "reason": (
    f"MEMORIA {pct:.0f} %: este chat se resumirá solo dentro de poco. NO preguntes a Rubén ni pidas relevo. "
    "Ahora: 1) pon al día la libreta con QUÉ estás haciendo, QUÉ llevas hecho (y dónde comprobarlo) y el PASO SIGUIENTE, "
    "más toda decisión literal de Rubén sin apuntar; 2) súbelo a la rama trabajo. Después sigue con tu tarea.")}, ensure_ascii=False))
