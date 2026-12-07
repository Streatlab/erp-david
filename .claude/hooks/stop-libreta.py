#!/usr/bin/env python3
# Candado de libreta (Rubén a Z_18, 7-dic-2026). Si el chat escribió en su libreta y pasa del 90 % de 8 KB,
# le obliga UNA vez a sacar lo terminado, ENTERO, al archivo antes de contestar. Nunca borra nada.
# David: la libreta vive en docs/cerebro/libreta.md (solo ese archivo cuenta; tablero y constitución no).
import json, os, re, sys

TOPE = 8 * 1024
AVISO = int(TOPE * 0.90)
CARPETA = "docs/cerebro"   # cambia SOLO esto si tus libretas viven en otra carpeta
SOLO = {"libreta.md"}

try:
    ev = json.load(sys.stdin)
except Exception:
    sys.exit(0)
if ev.get("stop_hook_active"):
    sys.exit(0)
path = ev.get("transcript_path")
raiz = os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
if not path:
    sys.exit(0)
try:
    with open(path, encoding="utf-8") as f:
        lineas = f.readlines()[-80:]
except Exception:
    sys.exit(0)
PAT = re.escape(CARPETA) + r"/([A-Za-z0-9_.-]+\.md)"
ESCRIBE = re.compile(r"(>>|>\s*\S*libreta|sed\s+-i|open\([^)]*libreta[^)]*['\"][wa]['\"]|\btee\b|python3)")
tocadas = set()
for raw in lineas:
    try:
        e = json.loads(raw)
    except Exception:
        continue
    if e.get("type") != "assistant":
        continue
    for b in (e.get("message", {}) or {}).get("content", []) or []:
        if not isinstance(b, dict) or b.get("type") != "tool_use":
            continue
        inp = b.get("input", {}) or {}
        nombre = b.get("name", "")
        if nombre in ("Edit", "Write", "MultiEdit"):
            m = re.search(PAT, str(inp.get("file_path", "")))
            if m:
                tocadas.add(m.group(1))
        elif nombre == "Bash":
            cmd = str(inp.get("command", ""))
            if ESCRIBE.search(cmd):
                for m in re.finditer(PAT, cmd):
                    tocadas.add(m.group(1))
llenas = []
for nombre in sorted(tocadas & SOLO):
    try:
        t = os.path.getsize(os.path.join(raiz, CARPETA, nombre))
    except OSError:
        continue
    if t > AVISO:
        llenas.append(f"{nombre} ({t/1024:.1f} KB de 8)")
if not llenas:
    sys.exit(0)
msg = ("Libreta al tope: " + ", ".join(llenas) + ". Antes de contestar: copia la libreta ENTERA (cp, sin tocar) al archivo "
       "(<nombre>-hasta-<fecha>-entera.md) y deja en la libreta solo lo VIVO (Vamos por aquí, decisiones vigentes con fecha y cita, "
       "tarjetas sin subir) y una línea con la ruta del archivo. Una pregunta ya contestada por Rubén no se deja como abierta. Commit y push. No avises a Rubén de esto.")
print(json.dumps({"decision": "block", "reason": msg}, ensure_ascii=False))
sys.exit(0)
