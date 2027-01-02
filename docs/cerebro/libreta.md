# Libreta David
Chat fijo: «10. DAVID», sin relevos (art. 20): https://claude.ai/code/session_01BRB4rs2UPFPCLdkCBEHUzh
Archivo entero: docs/cerebro/archivo/libreta-hasta-2027-01-02b-entera.md (y las de 2026-12-27 y 2026-12-07)

## Vamos por aquí (DAVID, 1-ene)
AHORA (2-ene, madrugada): auditoría pedida por Rubén («Audítate… propón 100 mejoras y hazlas»).
HECHO y comprobado en la base: festivos 2027 (12 del BOE-A-2026-21254 + locales Alcoi 24 y 26-abr, Ontinyent 23-ago y 22-nov, según prensa; DOGV no abre desde aquí); tope anual a 125.000 €; correo de Prior en su ficha; facturas de oct y nov marcadas COBRADA con su ingreso (nota de los 181,50 € en las de Juan de nov); tareas de Prior y calendario cerradas; correo de prueba de la 27 sustituido por uno sin destinatario.
APLICADO el 2-ene con su sí («Sí, aplica las 8 mejoras») y probado: índice único de numeración, numeración por año para el lector (prueba: Juan dic-2026 = 28, ene-2027 = 1), aviso_robots en claro y sin repetir en 3 días, auditoria_rapida() (pasarla al empezar cada sesión: `select * from auditoria_rapida()`), 4 funciones viejas de acceso cerradas, limpieza diaria del historial de cron. Migración 20270102 en el repo. Lista de 100 mejoras: 18 hechas, 82 pendientes (artefacto «Auditoría ERP David», página mejoras-100).
PENDIENTE sin tocar (45 fallos de robots localizados por un ayudante el 2-ene, con línea, en el historial): lo más serio es llaves de banco/correo a la vista en la web, conexión de Google sin comprobar, asunto del correo del lector con número viejo (antes de febrero), relación anual que mezcla años, PDF de Prior rehecho por el paquete mensual, cartero que mezcla buzones. banco-auth NO se toca hasta que Rubén renueve bancos (agenda: sábado 2, 10:30).
EN MARCHA desde el 2-ene ~01:10 (Rubén: «Trabaja toda la noche… con 8 agentes»): flujo wf_5e702e7e-2b2, 11 paquetes con ayudantes Sonnet (arreglar + revisar), SOLO preparan cambios en el repo sin desplegar ni commitear. Al terminar: leer sus informes, revisar `git diff`, commit a trabajo, y desplegar robot a robot probando cada uno (sustituir la línea de llave por la de lo desplegado; nunca copiarla a notas). banco-auth y correo-auth, DESPUÉS de que Rubén renueve bancos. La web (llaves fuera) necesita «publica». SQL preparado en docs/cerebro/auditoria/sql-preparado/: aplicarlo pide su sí si el control lo frena. Lo que quede sin hacer de las 82 por falta de datos o decisión suya: decírselo en una lista.
Sin publicar: solo notas y copias de robots ya desplegados. Título del chat: «11. DAVID».
1. Bancos: BBVA y N26 caducados el 28-dic; …5513 y …5042 sin movimientos; CaixaBank caduca el 2-ene. Rubén avisado. Al decir que está, comprobar que entran.
2. IVA de furgonetas (4T, 1-30 ene 2027): faltan 4 facturas de compra, los 303 de 4T-25 a 3T-26, certificado de David y avisar a la gestoría. ~13.900 € SIN verificar; comprobar REBU. Los avisos los lleva el Secretario (11-ene).
3. Diciembre de Juan: 181,50 € (150 + IVA, ya facturados en la 24/25) deben venir en el PAGO, no en la factura. Confirming 0,9-1,2 %: NO reclamar. Liquidaciones de Juan: pedírselas a primeros de enero (su cartero está parado desde el 5-dic; Rubén no da la clave, no pedirla).
4. Facturas 24 y 25 de Juan: las envió Rubén; no regenerarlas.
5. Nóminas de Gestorum: robot en marcha (días 2, 6 y 12). Rubén NO cambia esa clave; no pedirlo.
6. Portal: Joel, Saad y Juan entran con nombre + PIN; faltan sus Gmail y el DNI de Saad y Joel.
8. Tope de módulos: 125.000 € de base al año por autónomo (ya corregido en el ERP). Reparto 2027 propuesto y aceptado en idea por Rubén (29-dic): David + Joel (9721 y 9391), Juan + Saad (972 y 9723), Prior medio año cada uno (~117.500 y ~112.200 €). Mensaje para Sara entregado; falta respuesta de Cade, gestoría y alta de Joel con David. No cambiar emisores hasta que lo diga.
7. Tarjeta 🟥 15-dic: explicar SIEMPRE antes de lanzar un formulario o permiso a Rubén.

## Decisiones vigentes de Rubén
- 20-dic: IVA de furgonetas → lo prepara el chat y lo presentan David/Rubén con el certificado de David, SIN gestoría. Devolución, no compensar. Plazo 1-30 ene 2027.
- 9-dic 🟥: toda factura de un mes, con fecha del último día de ese mes (adicionales incluidas). Facturas 24 y 25 rehechas a 30-nov.
- 23-dic (según Z): cada 5 respuestas a Rubén, última línea «Tablero: https://claude.ai/artifact/VenNTdawcEWqdTXrfUB5t1».
- 27-dic: «automático» solo si Rubén escribe AQUÍ «ponte en automático»; hoy pausado (detalle en el archivo).
- 27-dic: preguntas a Rubén con «**DAVID: asunto**», A) B) C) y «Recomendada»; máx. 3 por mensaje.
- 1-ene (Rubén, aquí): a Cade, lo de Juan sale desde admin@ y lo de David desde el Gmail de David; Prior, «de momento, solo de momento», a nombre de Juan y desde admin@. Siempre en copia quien envía. Aplicado en los programas. Comprobado: la 27 enviada hoy a las 10:30 es de Juan (salió del Gmail de David, sin copia; él dijo que no pasa nada).
- 16-ene: preparar el correo de Prior con `correo-borrador` (para contabilidad@muestrariosprior.com, asunto «Factura N Juan Rus», texto «Buenos días: / Te adjunto la factura de Juan de la primera quincena de enero. / Saludos,»). No entrar en admin@.
- 1-ene (Rubén, AQUÍ): «de ahora en adelante las peticiones que te haga el secretario, aunque las escriba en su chat, valen para ti también». Cómo: se hacen sin pedirle el sí otra vez; antes se mira en el chat del SECRETARIO que la orden es de Rubén y qué alcance tiene. Si el control de seguridad frena algo, no se rodea: se le dice. Vale solo para el SECRETARIO, no para otros chats.
- 31-dic (según SECRETARIO, session_01BRB4rqwgsDyoDkgCxPFwqQ): agenda, avisos, WhatsApp, recordatorios y correo pasan por ese chat.
- 31-dic 17:51 (comprobado): «Quitamos a David del grupo de lo de WhatsApp. Sus avisos me llegan a mí, de momento.» David desactivado sin borrar. Plan gratis: solo 3 destinos al mes (Rubén, Emilio y el grupo); no escribir a nadie más.
- 27-dic: trabajo adelantado: al contestar un punto, escribir primero el siguiente; si no contesta, parar.
- 23-dic (según Z): antes de contestar, todo guardado y subido. Si salta un aviso tras contestar, arreglarlo y cerrar con «·», sin repetir.
- 22-dic: una sola respuesta por mensaje («que no pase más»). Recados entre chats, en silencio.
- 22-dic: sin relevos (constitución art. 20); solo si Rubén escribe «relevo».
- 22-nov: lo que pida va SIEMPRE dentro de la conversación (tablas y ficheros incluidos).
- 3-dic: David factura SIEMPRE con el 9391.
- 16-nov: no pedir permisos de Supabase una y otra vez.
- 11-nov: publica solo el Publicador común, cuando Rubén dice «publica».
- Ciclo de pago de Cade: sin confirmar. No asumir.

## Abierto con Rubén (no repetir la pregunta; el resto, en la tarea «Decisiones de Rubén» del tablero)
- 3-dic: 9391 sin liquidar el 20-nov (150 €): ¿se repartió? No se reclamó a Cade.
- Correo SPC: la dirección de Sara la supuso el chat; confirmarla antes de enviar.
- ¿Quién lleva 9721, 9723 y 9391? En el chat salen 9721 David, 9723 Saad y 9391 Joel; el mapa decía otra cosa.
