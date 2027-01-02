# Robots del ERP David (Supabase Edge Functions)

<!-- v2 (2-ene-2027, auditoría): corregidas las llaves y quién puede llamar a cada función; añadidos los robots que faltaban. -->

Copia en el repositorio de lo que está desplegado en Supabase (proyecto rribmludsuirmyprfkop). Fuente de verdad: lo desplegado. Este directorio sirve para revisar cambios y volver a desplegar si hace falta.

Ojo: los archivos con cabecera «2-ene-2027, auditoría» pueden llevar cambios todavía sin desplegar. Comparar con lo desplegado antes de dar nada por hecho.

Horas de Madrid. Donde hay dos, la segunda es la de verano (el cron va en hora universal).

| Robot | Qué hace | Cuándo corre | Quién puede llamarlo |
|---|---|---|---|
| acceso | Entrada rápida al ERP (PIN por aparato, nombre + PIN de repartidor y huella) | Al entrar | Sin llave: comprueba PIN o huella. Crear PIN o registrar huella pide sesión |
| banco-auth | Conectar y renovar bancos (Enable Banking) | Manual, desde Bancos y Cuentas | Permiso de 10 minutos que pide un administrador con sesión. La vuelta del banco entra con su código |
| banco-sync | Descarga movimientos, aplica reglas y los pasa a Conciliación. Avisa de caducidades a destinos con tema «todo» o «robots» | 5:10 (cron banco-sync-diario) | Llave `LLAVE_BANCO` |
| banco-saldos | Guarda el saldo real de cada cuenta | 5:20 (cron banco-saldos-diario) | Llave `LLAVE_BANCO` |
| correo-auth | Permiso de Google para los buzones de David y Juan | Manual | Permiso de 10 minutos que pide un administrador con sesión. La vuelta de Google pide código de un solo uso |
| correo-cartero | Lee el buzón de David (Gmail) y guarda lo de Cade | 5:00, solo mientras falten liquidaciones o facturas por enviar del mes anterior (cron correo-cartero-diario) | Llave `LLAVE_CORREO` |
| correo-imap | Lee el buzón de Juan (IMAP) y guarda lo de Cade | 5:05, con la misma condición (cron correo-imap-juan) | Llave `LLAVE_CORREO` |
| liquidacion-parser | Lee el PDF de liquidación de Cade, cuadra, detecta cargos y genera factura y borrador de envío | Cada minuto si hay pendientes (cron liquidaciones-pendientes) | Llave de `robot_llaves` |
| factura-pdf | PDF de una factura emitida | Desde Facturación | Sesión de administrador (o facturas-paquete con la clave de servicio) |
| facturas-paquete | Excel + PDF de facturas y relación; ZIP o borrador de correo (nunca envía) | Desde Facturación | Sesión de administrador |
| documentacion-subir | Clasifica los certificados que se suben para Cade | Desde Documentación Cade | Sesión de administrador |
| recordatorios | Correo diario a Rubén por cada recordatorio activo (tabla recordatorios) hasta marcarlo hecho | 8:20 / 9:20 (cron recordatorios-diario) | Llave de `robot_llaves` |
| nominas-subir | Guarda cada nómina de Gestorum (PDF) en el cubo privado «nominas» y la apunta en «Mi carpeta» del repartidor (por DNI; si no, por nombre cotejado con el PDF) | La llama el robot de GitHub (nominas-gestorum.yml): días 2, 6 y 12, 7:23 / 8:23, solo desde master | Sello de GitHub. El código aún admite un token manual si se activa en `robot_credenciales`; hoy está desactivado |
| factura-prior | Factura de Juan a Muestrarios Prior (4×600 € + IVA): la registra, hace el PDF, prepara el correo sin enviar, crea tarea en Hoy y avisa por WhatsApp (PDF a Rubén, texto a los de tema «facturas») | Días 1 y 16, 8:30 / 9:30 (cron factura-prior-quincenal) | Llave de `robot_llaves` |
| aviso-vehiculos | WhatsApp (temas todo/flota) y correo a Rubén con ITV, seguros, recibos y revisiones que entran en plazo; una vez por tramo (preaviso, 15, 7, 1, 0 días; semanal si vencido) | 8:05 / 9:05 (cron aviso-vehiculos-diario) | Llave de `robot_llaves` |
| aviso-documentacion | Correo diario a Rubén mientras falte documentación del mes anterior (el código no corta el día 10, aunque el correo lo diga) | 8:00 / 9:00, todos los días (cron aviso-documentacion-diario) | Llave de `robot_llaves` |
| correo-borrador | Factura de David: borrador en su Gmail. De Juan: correo .eml sin enviar desde admin@. Siempre con copia a quien envía (nunca envía); también mira los correos con Prior para copiar dirección y texto | A mano, cuando Rubén lo pide | Llave de `robot_llaves` |
| archivo-b64 | RETIRADO 5-dic-2026 (seguridad): responde 410 | — | — |

### Robots que no son funciones

| Robot (cron de la base) | Qué hace | Cuándo corre |
|---|---|---|
| casar-cobros-diario | Da por cobrada la factura si el banco tiene un ingreso del mismo importe (±1 €) en los 15 días siguientes a su fecha | 5:30 |
| revisar-dias-no-pagados | Apunta como incidencia los días laborables que Cade no ha pagado | 7:30 / 8:30 |
| aviso-robots-diario | WhatsApp (temas todo/robots) si un robot falla o un banco caduca en menos de 10 días | 8:15 / 9:15 |
| avisos-banco-9h | Saca los avisos de banco que esperaban a las 9:00 | 9:00 |
| aviso-calendario-laboral | WhatsApp si faltan los festivos locales del año que viene | 28 y 30 de diciembre, 9:00 |
| limpiar-historial-cron | Borra el historial de crons de más de 7 días | 3:40 / 4:40 |

En GitHub corre además keepalive-supabase.yml (cada 3 días) para que la base no se pause.

No están copiados aquí (siguen solo en Supabase): `plantillas-montar`, `plantillas-cargar`, `plantillas-prior` (cargas únicas ya ejecutadas; llevan las plantillas Excel con datos fiscales embebidos) y `banco-diag` (diagnóstico puntual).

## Llaves de acceso
Hay tres tipos de llave en las funciones que se llaman por URL (`?llave=`):

- **De la tabla `robot_llaves`** (no hay que crear nada al desplegar): factura-prior, aviso-vehiculos, aviso-documentacion, liquidacion-parser, recordatorios y correo-borrador.
- **De un secreto de Supabase**: `LLAVE_BANCO` (banco-sync, banco-saldos) y `LLAVE_CORREO` (correo-cartero, correo-imap). Antes de desplegar desde aquí, crear el secreto con el mismo valor que usan los crons; si falta, la función rechaza todo. Lo desplegado hoy puede llevar la llave escrita en el código.
- **banco-auth y correo-auth** ya no usan llave fija en el repo: piden un permiso de 10 minutos (tabla `accesos_tickets`). La llave antigua solo vale con el secreto `ACEPTAR_LLAVE_ANTIGUA=1`. Antes de desplegarlas hay que crear la tabla (`docs/cerebro/auditoria/sql-preparado/20270102_c_tickets.sql`) y publicar la web que pide el permiso.

Pendiente: las llaves antiguas de banco y correo siguen escritas en dos migraciones (`20261002_t2_banco_sync.sql`, `20261002_t5_cartero.sql`), en `docs/misiones/TREN-david.md` y en el historial del repositorio. Hay que darlas por conocidas y cambiarlas.

Ninguna función salvo archivo-b64 tiene activada la comprobación de sesión de Supabase (`verify_jwt`): cada una se protege en su propio código. Ojo: `banco-diag` y `plantillas-cargar` (fuera del repo, siguen desplegadas) solo piden una llave fija y fácil de adivinar, escrita en su código; la primera enseña datos de la cuenta del banco y la segunda sobrescribe las plantillas de factura. Conviene retirarlas.

Las credenciales de bancos, Google, correo, WhatsApp y Gestorum viven en la tabla `robot_credenciales` (solo accesible por los robots).

- `documentacion-enviar` (2-ene-2027): cada hora (cron `documentacion-enviar-cada-hora`, 8:10–21:10) mira si un emisor tiene ya toda la documentación del mes de Cade; cuando la tiene, prepara una vez el correo a Cade con los PDF (David: borrador en su Gmail; Juan: .eml sin enviar con enlace de 7 días) y avisa por WhatsApp. Solo envía por sí mismo el de David si `configuracion.cade_documentacion_envio_auto` vale `si`. `&prueba=1` dice qué haría sin hacer nada.
