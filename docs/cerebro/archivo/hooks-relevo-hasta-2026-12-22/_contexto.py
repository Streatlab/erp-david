# Pieza común de los candados de contexto (12-nov-2026).
# leer_estado(ruta) -> (porcentaje usado o None, relevo_pedido: bool)
# leer_pregunta(ruta) -> porcentaje al que el chat preguntó a Rubén por el relevo (botón Sí/Espera) o None
# Reforma 7-dic-2026 (Rubén a Z_18): pregunta al 70 %; con «Espera», aviso SEVERO al 75 % y luego cada 5 %.
import json, re

TOPE = 70
SEVERO = 75
GUARDA = 65
VENTANA_POR_DEFECTO = 1_000_000


def leer_estado(path):
    if not path:
        return None, False
    try:
        with open(path, encoding="utf-8") as f:
            lineas = f.readlines()
    except Exception:
        return None, False
    uso = 0
    for raw in reversed(lineas[-300:]):
        try:
            e = json.loads(raw)
        except Exception:
            continue
        if e.get("type") != "assistant":
            continue
        u = (e.get("message", {}) or {}).get("usage") or {}
        if not u:
            continue
        uso = int(u.get("input_tokens", 0) or 0) + int(u.get("cache_read_input_tokens", 0) or 0) + int(u.get("cache_creation_input_tokens", 0) or 0)
        break
    if uso <= 0:
        return None, False
    pedido = False
    for raw in lineas:
        if "Vamos por aqu" not in raw:
            continue
        try:
            e = json.loads(raw)
        except Exception:
            continue
        if e.get("type") != "assistant":
            continue
        for b in (e.get("message", {}) or {}).get("content", []) or []:
            if not isinstance(b, dict) or b.get("type") != "tool_use":
                continue
            nombre = b.get("name", "")
            if nombre.endswith("send_message") or nombre == "SendMessage":
                txt = json.dumps(b.get("input", {}), ensure_ascii=False)
                sin_citas = re.sub(r"«[^»]*»", "", txt)
                if "Vamos por aqu" in txt and re.search(r"\bpido (el )?relevo\b", sin_citas, re.I):
                    pedido = True
    return uso / VENTANA_POR_DEFECTO * 100, pedido


def leer_pregunta(path):
    if not path:
        return None
    try:
        with open(path, encoding="utf-8") as f:
            lineas = f.readlines()
    except Exception:
        return None
    ultimo = None
    for raw in lineas:
        if "AskUserQuestion" not in raw:
            continue
        try:
            e = json.loads(raw)
        except Exception:
            continue
        if e.get("type") != "assistant":
            continue
        msg = e.get("message", {}) or {}
        for b in msg.get("content", []) or []:
            if isinstance(b, dict) and b.get("type") == "tool_use" and b.get("name") == "AskUserQuestion":
                if re.search(r"relev", json.dumps(b.get("input", {}), ensure_ascii=False), re.I):
                    u = msg.get("usage") or {}
                    uso = int(u.get("input_tokens", 0) or 0) + int(u.get("cache_read_input_tokens", 0) or 0) + int(u.get("cache_creation_input_tokens", 0) or 0)
                    if uso > 0:
                        ultimo = uso / VENTANA_POR_DEFECTO * 100
    return ultimo


def toca_preguntar(pct, preguntado):
    if pct is None or pct < TOPE:
        return False
    if preguntado is None:
        return True
    if preguntado < SEVERO <= pct:
        return True
    return pct >= preguntado + 5
