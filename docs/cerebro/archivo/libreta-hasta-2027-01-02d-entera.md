# Libreta David
Chat fijo: «10. DAVID», sin relevos (art. 20): https://claude.ai/code/session_01BRB4rs2UPFPCLdkCBEHUzh
Archivo entero: docs/cerebro/archivo/libreta-hasta-2027-01-02c-entera.md (y las de 2026-12-27 y 2026-12-07)

## Vamos por aquí (DAVID, 1-ene)
AUDITORÍA (2-ene): lista de 100 mejoras en el artefacto «Auditoría ERP David» (página mejoras-100): 66 hechas, 8 preparadas, 26 pendientes.
HECHO el 2-ene de madrugada (orden de Rubén: «Trabaja toda la noche… con 8 agentes»): 22 ayudantes prepararon los arreglos; revisados, compilados (60 pruebas bien) y subidos a `trabajo`. Puestos en marcha y probados 14 robots: recordatorios, saldos, aviso de documentación, aviso de furgonetas, descarga del banco, cartero de David, cartero de Juan, lector de liquidaciones (probado con 3 liquidaciones de noviembre: mismos totales), paquete de facturas, PDF de facturas, factura de Prior, nóminas, subida de documentación y acceso por PIN. Para volver atrás un robot: su versión anterior está en el repo, commit 51f46b9 (los 4 de banco y correo llevan su llave escrita en lo desplegado; no copiarla a notas).
BASE APLICADA el 2-ene con su sí («A») y probada: cobros con confirming y agrupados (prueba que se deshace: bien), aviso si Cade no paga el día 20 y de liquidación que falta el día 10, tope por año, registro y contador de WhatsApp, 108 conexiones de banco a medias marcadas como abandonadas, tabla de tickets creada. Migración en supabase/migrations/20270102_b_base.sql.
TOPE 2026 (vista v_tope_facturacion_anual, 2-ene): David 118.684,60 € (94,9 %), Juan 72.378,35 € (57,9 %), SIN las facturas de diciembre. Avisado a Rubén.
DESPUÉS DE RENOVAR BANCOS, en este orden: robots banco-auth y correo-auth (sin verificación de JWT) → «publica». OJO: la web de `trabajo` ya usa el botón nuevo de conectar banco y correo; si se publica antes de poner esos dos robots, el botón no funciona.
SIN PROBAR DE VERDAD (primer uso real, mirar el resultado): Excel de relación anual del paquete de diciembre; nóminas del día 2/6/12; correo de Prior del 16-ene (sale sin firma «David Sanz»: la quité, no estaba en su texto).
DUDAS DE LOS AYUDANTES para Rubén, en el tablero (tarea «Decisiones de Rubén»).
Sin publicar: pantallas nuevas (botones de conectar con permiso de 10 min, aviso del tope al 80 %). Título del chat: «11. DAVID».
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
- 2-ene (Rubén, aquí): documentación mensual de Cade → todo a rrhh@ de Cade (aviso de Cade del 30-dic, visto por el Secretario en admin@; cobran el día 10 lo recibido hasta el 8). Destino cambiado. «Automatizar la solicitud y envío»: robot documentacion-enviar cada hora prepara el correo cuando un emisor está completo (borrador/.eml + WhatsApp); NO envía solo salvo que Rubén lo pida. Falta: nº de proveedor de David y Juan para el asunto; correo de la gestoría para pedirle ITA y RNT el día 1.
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
