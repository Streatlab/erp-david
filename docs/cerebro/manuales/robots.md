# Manual · Robots y avisos (David Reparte)
Fuente de verdad: lo desplegado en Supabase. Copia y tabla completa en `supabase/functions/README.md`.

## Qué corre solo
- Noche (hora de Madrid): correo de David 05:00 · correo de Juan 05:05 · banco 05:10 · saldos 05:20 · casar cobros 05:30.
- Mañana: aviso de documentación de Cade (días 1-10) · aviso de robots por WhatsApp 09:15 (8:15 en invierno) · factura de Prior días 1 y 16.
- Cada minuto, solo si hay liquidaciones pendientes: lector de liquidaciones de Cade.

## Cómo saber si van bien
- Tablas `robot_salud` (último estado) y `robot_log` (historial). La pestaña Hoy avisa si un robot lleva 2 días parado o una conexión bancaria caduca pronto.
- Avisar a Rubén sin que lo pida: robot parado (banco, cartero, saldos).

## Avisos de WhatsApp
- Envío por Green API (credencial en `robot_credenciales`, nunca en el código ni en el chat).
- Destinos en `avisos_whatsapp`, con temas: Rubén «todo»; David solo «facturas». Añadir a alguien nuevo: preguntar antes a Rubén.

## Si hay que tocar un robot
1. Leer lo desplegado (no fiarse solo de la copia del repo).
2. Cambiar, desplegar y probar con una llamada real; mirar la respuesta.
3. Actualizar la copia del repo y el README. Las llaves no se guardan en el repo.
- 🟥 (Rubén 15-dic): ANTES de lanzar cualquier formulario, ventana de permiso o aviso para Rubén (claves, secretos, conexiones), explicarle en 2-3 líneas qué le va a salir, qué tiene que escribir exactamente y dónde. Nunca lanzarlo sin explicar.
- Gestorum (nóminas de Juan, cliente 13879; acceso en robot_credenciales gestorum/nominas): login en gestorum.eportal.es/intranet/portal/login.zul → sale «Solicitud de Alta cliente»: Cancelar y luego el aspa → menú izquierdo «Laboral» → pestañas Resumen · Plantilla · Contratos · Nóminas · Centros de Trabajo · Seguros Sociales · Portal del Empleado; periodo mensual con flechas (nov-2026: 2 trabajadores, 2 nóminas). Nóminas → subpestaña «Aceptadas» → mes y año con flechas → una fila por trabajador (nombre, DNI, periodo, fecha, coste, líquido, bruto, IRPF, SS); en «Opciones» el primer botón azul (documento) abre una ventana «Nómina de NOMBRE» con el visor de PDF; arriba a la derecha, icono de descarga → «Nómina de NOMBRE.pdf» (1 página, PDF con texto: se leen D.N.I. y periodo «MENS 01 NOV 2026 A 30 NOV 2026», así que el robot clasifica por el propio PDF). Las flechas junto al mes cambian de mes. El robot empareja por DNI con la ficha del repartidor. Web en ZK: el robot necesita navegador.
- Nóminas (15-dic): robot en GitHub Actions (nominas-gestorum.yml, días 2, 6 y 12, 7:23 Madrid; solo corre desde master, tras «publica»). Revisa el mes anterior y el de antes. Sin secretos: la función nominas-subir reconoce el sello OIDC de GitHub y le da el acceso a Gestorum; el token manual (robot_credenciales nominas-subir) queda desactivado. Fallos → robot_log (nominas_subir) y correo de GitHub. Guarda en el cubo privado «nominas» (ruta conductor_id/AAAA-MM.pdf) y apunta en empleado_documentos (tipo «nómina», fecha = último día del periodo; repetir no duplica). En el portal, Abrir crea un enlace de 5 min. Lección: nunca pegar un PDF a mano en base64 (se corrompe); siempre por llamada directa.
