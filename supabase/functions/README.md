# Robots del ERP David (Supabase Edge Functions)

Copia en el repositorio de lo que está desplegado en Supabase (proyecto rribmludsuirmyprfkop). Fuente de verdad: lo desplegado. Este directorio sirve para revisar cambios y volver a desplegar si hace falta.

| Robot | Qué hace | Cuándo corre |
|---|---|---|
| acceso | Entrada rápida al ERP (PIN por dispositivo y huella) | Al entrar |
| banco-auth | Conectar y renovar bancos (Enable Banking) | Manual, desde Bancos y Cuentas |
| banco-sync | Descarga movimientos, aplica reglas y los pasa a Conciliación | Cada noche (cron banco-sync-diario). Avisos de caducidad: a Rubén al momento; David, desactivado desde el 31-dic-2026 (si vuelve, a las 9:00 con el cron avisos-banco-9h) |
| banco-saldos | Guarda el saldo real de cada cuenta | Cada noche (cron banco-saldos-diario) |
| correo-auth | Permiso de Google para los buzones de David y Juan | Manual |
| correo-cartero | Lee el buzón de David (Gmail) y guarda lo de Cade | Cada noche (cron correo-cartero-diario) |
| correo-imap | Lee el buzón de Juan (IMAP) y guarda lo de Cade | Cada noche (cron correo-imap-juan) |
| liquidacion-parser | Lee el PDF de liquidación de Cade, cuadra, detecta cargos y genera factura y borrador de envío | Cada minuto si hay pendientes (cron liquidaciones-pendientes) |
| factura-pdf | PDF de una factura emitida | Desde Facturación |
| facturas-paquete | Excel + PDF de facturas y relación; ZIP o borrador de correo (nunca envía) | Desde Facturación |
| documentacion-subir | Clasifica los certificados que se suben para Cade | Desde Documentación Cade |
| recordatorios | Correo diario a Rubén por cada recordatorio activo (tabla recordatorios) hasta marcarlo hecho | 8:20 Madrid (cron recordatorios-diario) |
| nominas-subir | Guarda cada nómina de Gestorum (PDF) en el cubo privado «nominas» y la apunta en «Mi carpeta» del repartidor (por DNI; si no, por nombre cotejado con el PDF). Solo entra el robot de GitHub (sello OIDC de nominas-gestorum.yml en master); el token manual está desactivado | Robot mensual en GitHub Actions: días 2, 6 y 12, 7:23 |
| factura-prior | Factura de Juan a Muestrarios Prior (4×600 € + IVA): la registra, hace el PDF, crea tarea en Hoy y avisa por WhatsApp (PDF a Rubén, texto a David) | Días 1 y 16 a las 8:30/9:30 (cron factura-prior-quincenal) |
| aviso-vehiculos | WhatsApp (temas todo/flota) y correo a Rubén con ITV, seguros, recibos y revisiones de cada furgoneta que entran en plazo; una vez por tramo (preaviso, 15, 7, 1, 0 días; semanal si vencido) | Cada mañana 8:05 (cron aviso-vehiculos-diario) |
| correo-borrador | Factura de David: borrador en su Gmail. De Juan: correo .eml sin enviar desde admin@. Siempre con copia a quien envía (nunca envía); también mira los correos con Prior para copiar dirección y texto | A mano, cuando Rubén lo pide |
| archivo-b64 | RETIRADO 5-dic-2026 (seguridad): responde 410 | — |
| aviso-documentacion | Correo diario a Rubén si falta documentación (días 1-10) | Cada mañana (cron aviso-documentacion-diario) |

No están copiados aquí (siguen solo en Supabase): `plantillas-montar`, `plantillas-cargar`, `plantillas-prior` (cargas únicas ya ejecutadas; llevan las plantillas Excel con datos fiscales embebidos) y `banco-diag` (diagnóstico puntual).

Las claves y credenciales no están en el código: viven en la tabla `robot_credenciales` (solo accesible por los robots).

## Llaves de acceso
Las funciones que se llaman por URL piden `?llave=`. En el repositorio la llave sale de una variable de entorno (`LLAVE_BANCO`, `LLAVE_CORREO`, `LLAVE_LIQ`, `LLAVE_DOCS`, `LLAVE_PRIOR`, `LLAVE_VEHICULOS`) y no se guarda el valor. Lo desplegado en Supabase lleva la llave real. Antes de volver a desplegar una función desde aquí, crear ese secreto en Supabase con el mismo valor que usan los crons; si falta, la función rechaza todas las llamadas.
