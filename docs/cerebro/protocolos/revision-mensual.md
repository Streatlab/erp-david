<!-- v1 (2-ene-2027, auditoría): protocolo nuevo. -->
# Protocolo · Revisión mensual (día 1)
Lo hace el chat del ERP. Solo se lee; arreglar o tocar dinero se pregunta antes a Rubén.

## Pasos
1. Pasar `select * from auditoria_rapida();`. Cada línea es algo que mirar.
2. Festivos: `select ambito, count(*) from festivos where extract(year from fecha)=extract(year from now()) group by 1;` Tienen que estar Alcoi y Ontinyent. En diciembre, también el año siguiente. Solo de fuentes oficiales.
3. Tope anual: `select * from v_tope_facturacion;` (125.000 € de base por emisor). Desde el 80 %, avisar. La vista solo cuenta el año en curso; en enero, preguntar si el tope sigue igual.
4. Liquidaciones del mes anterior: en `liquidaciones_cade`, que esté cada código, con estado, total igual al del PDF, sin alertas y con factura. En `correo_entrante`, nada en `error` ni `sin_pdf`. En `envios_cade`, los de estado `borrador...` que falten por enviar. El día 1 pueden no haber llegado: repasar el día 11.
5. Cobros de Cade: facturas `PENDIENTE` en `facturas_emitidas`. El banco solo las casa si el ingreso llega en los 15 días siguientes a la fecha de la factura (±1 €); si llega más tarde, se marcan a mano. Cade suele pagar del 11 al 20 del mes siguiente (sin confirmar): repasar el 21.
6. Robots: `select * from robot_salud;`, errores del mes en `robot_log` (incluidas nóminas, días 2, 6 y 12) y `select aviso_robots(false);` (dice lo que avisaría, sin enviar).
7. Bancos: `select banco, max(valida_hasta) filter (where estado='autorizada') from banco_sesiones where estado in ('autorizada','caducada') group by 1;` Si sale vacío (caducado) o quedan menos de 30 días, pedir a Rubén que renueve en Ajustes ▸ Bancos.
8. Factura de Prior (días 1 y 16; repetir el 16): después de las 9:30, comprobar factura, PDF y tarea en Hoy. El correo sale del buzón de Juan, con copia a él mismo; se prepara sin enviar (el enlace de la tarea dura 7 días) y lo envía una persona. Confirmar que se envió.
9. Ensayos (tabla de abajo).
10. Contar a Rubén en llano solo lo que falla o le toca, y apuntarlo en el tablero.

## Ensayo de cada robot, sin enviar nada fuera
Antes, comprobar que lo desplegado admite el parámetro. Llamar desde la base con `net.http_get` sin mostrar la llave: sale de `robot_llaves` y, en correo-imap, de su cron (`substring(command from 'https://[^'']+') || '&diag=1'`). La respuesta queda en `net._http_response`.

| Robot | Ensayo |
|---|---|
| aviso-vehiculos | `prueba=1`: dice qué avisaría |
| liquidacion-parser | `debug=1` con `correo_id=N` o `ruta=...`: lee sin guardar |
| correo-imap | `diag=1`: conecta y cuenta, no guarda |
| correo-borrador | `ver=prior` o `comprobar=<borrador>`: solo lee |
| correo-auth | `accion=estado` (pide sesión de administrador): si no la hay, mirar `robot_salud` |
| aviso_robots, aviso_calendario_laboral | llamar con `false` |
| banco-sync | No tiene. `prueba_whatsapp=1` manda un WhatsApp de verdad: no usar |
| banco-saldos, correo-cartero, recordatorios, aviso-documentacion, factura-prior | No tienen y llamarlas actúa de verdad (guardan, crean o envían): solo mirar su última ejecución |
| banco-auth, acceso, factura-pdf, facturas-paquete, documentacion-subir, nominas-subir | No tienen: mirar `robot_log` o probar desde la pantalla cuando toque |
| casar_cobros, revisar_dias_no_pagados, enviar_avisos_en_espera | No tienen: no llamar a mano |
