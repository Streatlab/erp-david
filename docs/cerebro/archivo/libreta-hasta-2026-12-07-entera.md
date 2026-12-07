# Libreta David
Relevo → DAVID_3: https://claude.ai/code/session_01BRB4rp7FmsFxoC9WjkREEZ (saliente: DAVID_2, session_01BRB4rnsvKLiY8z3Yp6Ltoi)
## DAVID_3 (20-nov)
- 7-dic: orden de Rubén vía Z_18 (comprobada en su chat): relevo igual en todos los chats → art. 20 cambiado (65/70/75, Sí/Espera, «Vamos por aquí» a Z, protocolo 63 con Portero). Candados de Binagre: pedido el texto a Z (este repo no puede leer el de Binagre por aislamiento).
- 5-dic (2ª tanda, «sigue»): funciones internas de avisos sin ejecución pública; casar_cobros y generar_facturas_cade solo admin; llaves aleatorias en robot_llaves para aviso-documentacion, aviso-vehiculos, factura-prior y liquidacion-parser (cron leen de la tabla; llaves viejas rechazadas, probado). Quedan: llaves de banco y correo (van en la web: esperar a recuperar Vercel), claves JWT antiguas (Vercel) y protección de contraseñas filtradas (descartada: solo plan Pro).
- 5-dic (tras «sí» de Rubén): almacén documentacion cerrado a anon (solo admin con sesión); subida de fotos del portal solo con sesión; facturas-paquete v4 y documentacion-subir v5 exigen admin con sesión (probado: 401 sin sesión); archivo-b64 retirado (410); disparador revplan sin ejecución directa. Pendiente: llaves de robots y llaves JWT antiguas → cuando se recupere Vercel (la web usa la pública).
- 5-dic: revisión seguridad (solo lectura, encargo Rubén vía Máquina_11). Conector reconectado con admin@streatlab.com. GRAVE: almacén «documentacion» legible/subible/sobrescribible por anon (políticas doc_*). Medio: llaves de robots adivinables/en web pública, archivo-b64, 2 funciones privilegiadas ejecutables por anon, llaves JWT antiguas activas (comprobar si la maestra está en el Vercel tomado). Bien: RLS en todas las tablas, 2 usuarios auth sin altas desde 29-nov, vault vacío. Pendiente «sí» de Rubén para arreglar.
- 4-dic: norma Z_17 (Nunca 13): antes de responder, tablero y libreta subidos; máx 8 líneas, sin «voy a / he hecho / ya he», sin empezar por «ahora/primero/perfecto»; no repetir lo ya pedido; si salta un candado tras responder, no reescribir la respuesta.
- 3-dic: WhatsApp resumen facturación nov (importes completos como si Cade pagara lo reclamado: 19.300 € + IVA) enviado a David y a Rubén. Publicado e877a04 (READY). Pendiente Rubén: confirmar días 2–6 nov (9721/9723) y 16-nov (972), copia a Sara y «ok» del correo a Nieves.
- 3-dic: liquidaciones nov de Juan recogidas del buzón (robot lanzado a mano) → facturas 21 (972, 3.064,15), 22 (9721, 3.000) y 23 (9723, 3.000) + relación 2026 entregadas en el chat. Incidencias: SPC 24-nov −55,85 € (972); 972 sin pagar lunes 16-nov; 9721 y 9723 sin pagar 2–6 nov (5 días × 150 € cada uno, confirmar si trabajaron); 9391 sin pagar 20-nov. Documentación de Juan completa (RLC reconocido desde documentacion-subir v4).
- 3-dic: Rubén confirma que David factura SIEMPRE con el 9391 (el manual que dice 9392 está mal). Certificados AEAT y TGSS de David subidos (ok, expedidos 2-dic): documentación de David de noviembre completa.
- 3-dic: factura 36 de David (9391, nov, 3.600 + IVA = 4.356 €) con plantilla canónica + relación 2026 actualizada, entregadas en el chat; borrador a Cade en Gmail de David. Recibo RETA subido; certificados AEAT y TGSS los sube Rubén desde Dinero ▸ Documentación Cade. Robot archivo-b64 copiado al repo. Pendiente: facturas y documentos de Juan.
- 3-dic: módulo Mantenimiento ampliado (Próximos + Plan de revisiones) y robot aviso-vehiculos (WhatsApp + correo diario 8:05). Probado en modo prueba: hoy nada en plazo. Faltan datos reales de ITV/seguros (los de las fichas son de relleno) y el plan de cada furgoneta.
- 1-dic: factura Prior 20 falló a las 8:30 (cuota_iva y total son columnas calculadas); robot corregido (v3) y relanzado: factura 20 OK, PDF y WhatsApp. Módulo Seguros creado (pendiente «publica»).
- 21-nov: tanda «sin Rubén» hecha (keepalive a base actual, en curso hasta publicar; 5 avisos del revisor menos). Orden Rubén vía Z_11: parado el gasto a tope; modo normal. Nada a medias.
- Relevo recibido: todo leído; enlace comprobado arriba; «leído» enviado a DAVID_2. Aviso programado el 1-dic 8:45 para comprobar la factura Prior.
## Vamos por aquí (DAVID_2 → relevo, 20-nov)
1. PUBLICADO 20-nov (master 86f3c4e, Vercel READY, 54 pruebas verdes; lote 61e10e8 dentro; comprobado en producción por DAVID_2).
2. Pendiente tecnico: quitar 2 índices duplicados (conciliación y liquidaciones). La base pide confirmación de Rubén al ejecutarlo; relanzar con él delante.
3. Pendiente Rubén: pólizas y préstamos reales (no están en Drive) · confirmar ciclo Cade 11-20 (cargado del banco) · 1.500 € netos o brutos + convenio (gestoría) · Running: adaptar o retirar (recomendada adaptar) · validar formato PDF factura Prior antes del 1-dic.
4. 1-dic 8:30: primera factura automática Prior (nº 20, fecha 30-nov). Comprobar que salió (robot_log fuente factura_prior) y avisar a Rubén.
5. Detalle en tablero (pendientes 1-7, hechas t01h-t21h), manuales facturación/robots/flota-y-gente e incidencias.
## Vamos por aquí (DAVID_2, 16-nov)
- HECHO: factura automática Prior montada (robot factura-prior, días 1 y 16 a las 8:30). Próxima: 1-dic → factura 20 fecha 30-nov. PDF de la 19 hecho y enviado a Rubén. David (647651052) añadido a avisos, solo facturas.
## Relevo anterior (DAVID_1)
1. Tarea en curso: factura automática de Muestrarios Prior días 1 y 16 (4×600 €, emisor Juan, nº siguiente; fecha 15 o último día del mes). Rubén dijo SÍ.
2. Último paso: factura 19 Prior (15-nov, 2.904 €) hecha y registrada PENDIENTE; siguiente nº libre de Juan: 20. Plantilla: docs/cerebro/plantillas/factura_prior_juan.xlsx (cambiar E4/E5 en el XML; para PDF pintar bordes/grises de la tabla a mano).
3. Siguiente: tarea programada + registro en facturas_emitidas + aviso ERP y WhatsApp (Green API activa; destino hoy solo Rubén). (Resuelto 16-nov: 647651052 es de David.)
4. Ayudantes: ninguno. Ojo: DAVID_1 creó por error «9. DAVID_2» (session_01BRB4rnsvKLiY8z3Yp6Ltoi); Z_9 dijo mantenerlo.
5. Revisar: permiso de la base de David en ajustes del proyecto (orden Rubén, incidencia anotada); constitución aún dice relevo 35/40 %, pendiente sí de Rubén para pasar a 55/60 %.
- 17-nov 20:40: tablero revisado (orden Rubén vía Z_10): 4 hechas movidas, 6 pendientes con prioridad. Regla nueva: lo verde baja a «Hechas».
## Análisis turnos partidos (Rubén 17-nov, cifras enviadas por WhatsApp a Rubén y David)
- Hoy: 1.500 €/mes por jornada 9-15 + 16-20, lunes a sábado (60 h/sem, ilegal: máx. 40 h). Repartidores figuran como autónomos (riesgo falso autónomo).
- Rubén (17-nov): el salario mínimo 2026 sube a 1.286 € × 14 pagas (bruto; 18.004 €/año; 1.500 €/mes prorrateado). Sin verificar en BOE.
- Convenio supermercados Alicante: por debajo del SMI → manda el SMI. Convenio transporte mercancías Alicante: conductor ~1.533 €/mes 14 pagas 2026 (sin verificar). Lo probable para David es transporte; lo confirma la gestoría.
- Turnos 6 h (36 h) + 5 h (30 h) con SMI 1.286: mañana bruto 1.350 / neto 1.263 / SS empresa 504 / coste 1.855; tarde bruto 1.125 / neto 1.052 / SS 420 / coste 1.545; total coste 3.400 €/mes (última tabla enviada). Tabla anterior de 2.935 € (SMI viejo, tarde 4 h) quedó desfasada.
- Pendiente Rubén: si los 1.500 € son netos o brutos; qué convenio le toca a David (gestoría).
- 18-nov · cotejo chats: 6 faltaban, guardados (4 de DAVID_1, 2 de DAVID_2).
- 19/20-nov: orden Rubén «arregla los pendientes sin pausas». Hechas 7 (ver tablero t09h-t15h). Factura 19 Prior ya COBRADA. Robot factura-prior v2 desplegado (PDF corregido; &silencio=1 rehace PDF sin WhatsApp). Ciclo Cade cargado como dato del banco, sin confirmar. Quedan 5 pendientes, 3 dependen de Rubén.
- 20-nov 01:30: segundo lote «sin bloqueo» (Rubén pidió 30; salieron 6 reales, tablero t16h-t21h). Índices duplicados: la base pidió confirmación y caducó; reintentar cuando Rubén esté delante. Contexto alto: preguntar relevo.
## Decisiones de Rubén
- 24-nov: en una respuesta, cada resumen, cifra o pregunta sale UNA sola vez; si se corrige, solo la versión buena (manual común «Nunca 13»).
- 22-nov: lo que pida a cualquier chat va SIEMPRE dentro de la conversación (tablas y resultados incluidos). Solo .md, artefacto u otro formato si él lo pide (vía Z, manual común «Siempre así 14»).
- 20-nov: Rubén dijo «Sí» al relevo DAVID_2 → DAVID_3 (09:32, hora de España); cotejo previo en docs/misiones/dictados/COTEJO-RELEVO-DAVID2-2026-11-20.md (falta solo el enlace de DAVID_3, se pone cuando exista).
- 16-nov: Rubén ha emitido facturas de Prior fuera del chat; antes de facturar a mano, revisar el nº siguiente de Juan (el robot ya lo hace solo).
- 16-nov: facturas de Cadela (David) y de Juan a Cade emitidas por el asistente; revisar numeración antes de la siguiente.
- 16-nov: el PDF de la factura automática debe tener el MISMO formato que la plantilla original («se ve mal» la versión LibreOffice). Pendiente que Rubén valide el PDF de la 19.
- 16-nov: Rubén no quiere que se le pidan permisos de Supabase una y otra vez; la opción «permitir siempre» no le aparece.
- 16-nov: Rubén escribió «hago factura de Cade» al pedir la automática de los días 1 y 16; DAVID_1 lo resolvió como Muestrarios Prior (decisión vigente). Si hay duda, confirmar.
- 11-nov: Rubén respondió «A» y «Autorizo» en DAVID_1 sin contexto legible; no se sabe qué autorizó.
- 16-nov: 647651052 es el móvil de David. Relevo 55/60 % igual que el resto de chats (constitución art. 20 cambiada).
- 16-nov: facturas Juan 16-17 (Muestrarios oct, ya enviadas) se dejan como están aunque choquen con las 16-18 de Cade.
- 16-nov: las facturas de los días 1 y 16 son de Muestrarios Prior (no Cade); automatizar.
- 11-nov: un solo Cerebro para el ecosistema; la base es común, lo específico va en copia propia (`manuales/equipo-david.md`).
- 11-nov: publica solo el Publicador común.
## Notas
- RULES.md ya corregido (11-nov): publica solo el Publicador y sin PINs. PINs reales cambiados el 11-nov (tablero t02h, incidencia OK).
- Ciclo de pago de Cade: sin confirmar. No asumir.

- 11-nov: Cerebro v1 marcado como aprobado según mensaje de Z (que cita el sí de Rubén). Pendiente: que Rubén lo confirme en este chat.
