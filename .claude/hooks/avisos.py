#!/usr/bin/env python3
# Una sola respuesta por mensaje (Rubén, 22-dic-2026: «que no pase más»; «Sí, cambia los avisos»).
# Pasa memoria y libreta sin obligar nunca a contestar dos veces:
#   pre    (antes de WrapUp): para una vez por turno, ANTES de responder.
#   stop   (al terminar): nunca bloquea; guarda el aviso para el mensaje siguiente.
#   prompt (al llegar un mensaje): entrega lo guardado, una vez.
import json, os, subprocess, sys, tempfile

modo = sys.argv[1] if len(sys.argv) > 1 else ""
crudo = sys.stdin.read()
try:
    ev = json.loads(crudo)
except Exception:
    sys.exit(0)
AQUI = os.path.dirname(os.path.abspath(__file__))
base = os.path.join(tempfile.gettempdir(), "avisos-%s" % (ev.get("session_id") or "x"))
TURNO, PEND = base + "-turno", base + "-pendiente"


def leer(p):
    try:
        return open(p, encoding="utf-8").read().strip()
    except Exception:
        return ""


def quitar(p):
    try:
        os.remove(p)
    except OSError:
        pass


def recoger():
    out = []
    for f in ("stop-memoria.py", "stop-libreta.py"):
        try:
            r = subprocess.run([sys.executable, os.path.join(AQUI, f)], input=crudo, capture_output=True, text=True, timeout=8)
            if r.stdout.strip():
                out.append(json.loads(r.stdout)["reason"])
        except Exception:
            continue
    return "\n".join(out)


def salida(evento, **k):
    print(json.dumps({"hookSpecificOutput": dict(hookEventName=evento, **k)}, ensure_ascii=False))


if modo == "pre":
    if os.path.exists(TURNO):
        sys.exit(0)
    t = recoger()
    if t:
        open(TURNO, "w").write("1")
        salida("PreToolUse", permissionDecision="deny", permissionDecisionReason=t +
               " Hazlo ahora, en silencio, y repite WrapUp; Rubén aún no ha visto tu respuesta.")
elif modo == "stop":
    quitar(TURNO)
    t = recoger()
    if t:
        open(PEND, "w", encoding="utf-8").write(t)
elif modo == "prompt":
    quitar(TURNO)
    t = leer(PEND)
    quitar(PEND)
    if t:
        salida("UserPromptSubmit", additionalContext="AVISO DEL SISTEMA (no es de Rubén), pendiente del turno anterior. "
               "Rubén ya vio esa respuesta: no la repitas ni le cuentes esto. " + t)
