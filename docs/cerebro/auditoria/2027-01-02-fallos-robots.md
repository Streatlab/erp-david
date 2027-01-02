# Fallos localizados en los robots · 2-ene-2027
Informe del ayudante de auditoría (solo lectura). Numeración usada en los encargos.

Rutas relativas a /home/user/erp-david/supabase/functions/. No he ejecutado nada contra servicios: lo que depende de la base o del despliegue va marcado "(verificar)".

CRÍTICOS
1. correo-auth/index.ts:42-60 — La vuelta de Google (`?code=`) no pide llave ni valida `state`. Quien complete el permiso con su propio Gmail sustituye el buzón "cartero": recibiría los borradores y sus correos generarían liquidaciones y facturas. Arreglo: `state` firmado o de un solo uso, y rechazar si el buzón no es el esperado.
2. Llaves fijas publicadas en la web y en el repo: src/components/facturacion/EnvioFacturas.tsx:21, src/pages/configuracion/bancos/CuentasBancoPanel.tsx:23, supabase/migrations/20261002_t2_banco_sync.sql:18 y t5_cartero.sql:5 (fuera de functions/). Quien abra el JavaScript puede usar banco-auth, banco-sync, banco-saldos y los carteros (verificar que siguen vigentes). Arreglo: rotarlas, pasarlas a `robot_llaves` y abrir bancos/correo desde una función con sesión de admin.
3. facturas-paquete/index.ts:160-162 y 90-95 (cambio de año) — `todas` no tiene tope superior y la relación se guarda encima de la plantilla. En 2027 los números 1, 2… ya constan de 2026 y `ya.has(num)` los salta; al generar diciembre hoy, además entran facturas de 2027 en la relación 2026. Arreglo: `.lte('fecha_factura', año-12-31)` y plantilla o relación por año.
4. liquidacion-parser/index.ts:152-153 (frente a factura-prior/index.ts:127-129) — El lector numera con el máximo histórico del emisor, sin año ni serie; Prior reinicia cada año y filtra `serie=''`. En 2027 salen saltos o números repetidos de Juan. Arreglo: una sola función de numeración en la base, por emisor, serie y año.
5. liquidacion-parser/index.ts:184-192 y 227 — Un correo sin adjunto `NNNN.pdf`, o con un fallo permanente, queda en `error` y el cron de cada minuto lo reintenta para siempre. Arreglo: excluir `error` de pendientes (o máximo 3 intentos) y marcar `sin_pdf`.
6. correo-cartero/index.ts:71-73 — El "desde" sale del último correo de cualquier buzón. Si el cartero de David falla unos días y entra un correo de Juan, los de David anteriores no se leen nunca. Arreglo: `.eq('buzon', buzon)`.
7. factura-pdf/index.ts:12-16 y facturas-paquete/index.ts:156 — factura-pdf no comprueba quién llama y se la invoca sin cabecera: con un id devuelve el enlace a la factura y reescribe `pdf_ruta` (verificar verify_jwt). Arreglo: exigir admin o clave de servicio y enviarla desde facturas-paquete.

ALTOS
8. facturas-paquete/index.ts:156-158 y 171-191 — Si un PDF falla, se omite sin error y el borrador sale "ok" sin esa factura; con un mes solo de Prior crea un correo a Cade sin lista ni adjuntos. Arreglo: lanzar error si falta `pj.ruta` o si no hay facturas de Cade.
9. facturas-paquete/index.ts:154-158 + factura-pdf/index.ts:86-89 — Regenera con el formato genérico las facturas de Prior y cambia su `pdf_ruta`; correo-borrador enviaría ese PDF. Arreglo: para MUESTRARIOS usar el `pdf_ruta` existente.
10. liquidacion-parser/index.ts:122-145 — Borra líneas, entregas e incidencias y reinserta sin mirar errores: puede quedar vacía y constar como "ok". Arreglo: comprobar cada `error` (mejor todo en una RPC transaccional).
11. liquidacion-parser/index.ts:124 y 142 — Al reprocesar solo borra las incidencias "propuesta" pero reinserta todas: las ya reclamadas se duplican. Arreglo: insertar solo las que no existan (fecha, código, importe).
12. liquidacion-parser/index.ts:116-119 y 147 — Reprocesar una liquidación facturada la devuelve a "cuadrada"; si el total cambió, no avisa de que la factura no cuadra. Arreglo: conservar `facturada` y añadir alerta si difiere la base.
13. liquidacion-parser/index.ts:162-173 — Si falla el alta del borrador en `envios_cade`, no se mira y no se recrea nunca (ya hay factura_id). Arreglo: comprobar el error y crear el envío si la factura no tiene ninguno.
14. liquidacion-parser/index.ts:97-98 — Si `emisor_de` falla, se factura como DAVID. Arreglo: `if (error || !data) throw`.
15. liquidacion-parser/index.ts:148-158 — Comprobar y luego insertar: dos ejecuciones a la vez (cron cada minuto y subida manual) duplican factura o número. No veo índices únicos en las migraciones (verificar). Arreglo: índices únicos (emisor, serie, año, número) y (transportista, periodo).
16. factura-prior/index.ts:123-148 — Si falla algo tras insertar (PDF, WhatsApp), al repetir dice "ya existía": no hay PDF, tarea ni aviso. El error de `tareas.insert` (143) no se mira. Arreglo: si existe sin `pdf_ruta` o sin tarea, completar esos pasos.
17. factura-prior/index.ts:96-101 y aviso-vehiculos/index.ts:93-96 — No miran la respuesta de WhatsApp y cuentan "enviado". Arreglo: contar solo `r.ok` y registrar el fallo.
18. aviso-vehiculos/index.ts:117-119 — Marca como avisado aunque fallen los dos canales: el aviso se pierde. Y no mira el error del insert: se repetiría cada día. Arreglo: apuntar solo si salió alguno y comprobar el error.
19. aviso-vehiculos/index.ts:108-109 — Lee el registro sin paginar ni mirar error: pasadas 1.000 filas, o si falla, reenvía avisos. Arreglo: filtrar por las claves actuales y abortar si hay error.
20. banco-auth/index.ts:83-103 — No mira errores al guardar sesión y cuentas: dice "Banco conectado" aunque no se guarde. Igual correo-auth/index.ts:60-62 con el permiso de Google. Arreglo: `if (error) throw`.
21. banco-auth/index.ts:89-98 — Las cuentas nuevas nacen con `descargar:false` (banco-sync:199-204 las da con `true`), así que no se descargan; sin IBAN, `.eq('iban', null)` no casa y se duplican al renovar. Arreglo: `descargar:true` y buscar por `cuenta_uid` si no hay IBAN.
22. banco-sync/index.ts:138, 143, 186 — Errores de lectura ignorados: sin sesiones dice "ok, 0 cuentas"; sin cuentas reactiva las desactivadas; sin reglas manda todo a pendiente. Arreglo: lanzar en cada `error`.
23. banco-sync/index.ts:153-169 — Si el recuento falla o hay huecos en los sufijos, el insert choca (23505) y se marca `volcado`: el movimiento desaparece de Conciliación. Arreglo: ante 23505 probar el sufijo siguiente.
24. banco-sync/index.ts:221-227 — Sin referencia del banco, dos cargos iguales el mismo día dan la misma huella y se pierde uno. Arreglo: añadir ordinal de repetición a la huella cuando no haya referencia.
25. correo-cartero/index.ts:115-131 y correo-imap/index.ts:81-92 — Si falla un adjunto, el correo se guarda igual y no se reintenta. Arreglo: no insertar si faltó algún adjunto.
26. correo-imap/index.ts:58 — El prefiltro clasifica con `[]` adjuntos: las reglas con `adjunto_contiene` nunca se aplican al buzón de Juan. Arreglo: ignorar esa condición en el prefiltro.
27. correo-imap/index.ts:37 — `rejectUnauthorized:false`: la clave del buzón de Juan viaja sin verificar el servidor. Arreglo: `true` con el host del certificado.
28. acceso/index.ts:130-140 — Nombre + PIN de 4 cifras sin sesión ni aparato: con bloqueo de 15 min se puede probar unas 480 veces al día, o bloquear al repartidor. Arreglo: bloqueo creciente y tope diario, o exigir aparato dado de alta.
29. Solo banco-sync y los dos carteros escriben `robot_salud`: fallos de factura-prior, aviso-vehiculos, recordatorios, aviso-documentacion, banco-saldos y liquidacion-parser quedan solo en `robot_log` (verificar qué vigila `aviso_robots`). Arreglo: upsert de salud en todos.

MEDIOS
30. banco-sync/index.ts:57 y 87 — Los avisos de banco van a todos los destinos activos sin mirar `temas` (David es "solo facturas", salvo que esté inactivo) e incluyen el enlace con la llave. Arreglo: filtrar por `todo`/`robots`.
31. factura-prior/index.ts:154 — Manda el error técnico crudo por WhatsApp, también a David. Arreglo: texto llano solo a Rubén; detalle al log.
32. banco-sync/index.ts:114 y 231-238; correo-cartero:88 y 153 — Guardan JSON y códigos en `robot_salud.detalle`, que lee la pantalla Hoy (verificar que lo pinta). Arreglo: traducir a una frase y dejar lo técnico en `robot_log`.
33. aviso-vehiculos/index.ts:27 y 39 (hoy) — La "semana" se cuenta desde el 1 de enero: lo vencido avisa el 31-dic y otra vez el 1-ene. Arreglo: semana ISO, o tramo por `floor(-d/7)`.
34. aviso-vehiculos/index.ts:46-50 — Los avisos por km no llevan ciclo (`fecha` nula): si la clave es la del plan, tras hacer la revisión no vuelven a avisar nunca (verificar vista). Arreglo: incluir `km_objetivo` en el umbral.
35. aviso-documentacion/index.ts:38-39 — Si falla la consulta, registra "documentación completa" con estado ok. Igual recordatorios/index.ts:29-31 ("0 enviados"). Arreglo: mirar `error` y lanzar.
36. banco-saldos/index.ts:50-63 — Errores de lectura y de `update` ignorados; cuenta "actualizada" aunque no se guarde. Arreglo: comprobar ambos `error`.
37. documentacion-subir/index.ts:96-101 — Borra el documento anterior antes de insertar: si el insert falla, se queda sin ninguno. Arreglo: insertar primero y borrar los otros ids.
38. nominas-subir/index.ts:52-54 — Si el PDF solo trae un DNI (el de la empresa, Juan), la nómina puede ir a la carpeta de Juan. Arreglo: con menos de 2 DNI, cotejar por nombre.
39. nominas-subir/index.ts:67-72 — Dos documentos del mismo mes (finiquito, paga aparte) usan la misma ruta y se pisan. Arreglo: sufijo distintivo o avisar si ya existe con otro contenido.
40. facturas-paquete/index.ts:181 y 190 — Cambia a "borrador" todos los `envios_cade` de esas facturas, incluidos ya enviados o reclamaciones. Arreglo: `.eq('tipo','factura').neq('estado','enviado')`.
41. facturas-paquete/index.ts:49 y 96 — IVA fijo 0,21 (ignora `iva_pct`) y redondeo a 4 decimales: el Excel puede diferir en céntimos del PDF. Arreglo: usar `iva_pct` y redondear a 2.
42. banco-auth/index.ts:70, 106 y 151 — Mensajes del banco, errores internos y el parámetro `banco` se insertan en HTML sin escapar (también correo-auth:53). Arreglo: escapar y mostrar frase fija.

BAJOS
43. aviso-documentacion/index.ts:41 y 47 — "Hoy" y el mes van en UTC: entre las 00:00 y la 01:00 de Madrid (02:00 en verano) salen día o mes anteriores, relevante con `forzar`. Lo mismo en documentacion-subir:72-73. Arreglo: fecha con `timeZone:'Europe/Madrid'`.
44. README.md:28 y 31 — Dice que las claves no están en el código y que las funciones piden `?llave=` de variable de entorno. En realidad hay llaves en src/, varios robots usan `robot_llaves`, y acceso, facturas-paquete, documentacion-subir, nominas-subir y factura-pdf no usan llave. Arreglo: actualizar esa sección. Además nominas-subir:30-31 aún acepta el token manual si está activo, pese a que README.md:19 lo da por desactivado.
45. banco-sync/README.md:10 — 03:10 UTC son las 04:10 de Madrid en invierno, no las 05:10. Arreglo: indicar ambas.
