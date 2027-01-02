# CLAUDE.md — ERP David Reparte

## Contexto mínimo
- ERP React/TypeScript/Vite. Vercel: proyecto "davidparte" (davidparte.vercel.app). Ignorar proyecto duplicado "erp-david" en Vercel.
- Supabase propio de David: rribmludsuirmyprfkop (conector MCP "Supabase David Nuevo"). Mapa completo en docs/MAPA-CONTEXTO.md. NUNCA usar el Supabase de Binagre.
- David: autónomo subcontratista de Cade, reparte para Mercadona/Carrefour/Lidl/Día en Alcoi y Ontinyent.
- El usuario NO es programador. Todo se ejecuta vía herramientas, nunca se le pide código, SQL ni prompts.

## Git y deploy (obligatorio)
1. TODO commit va a la rama `trabajo`. PROHIBIDO commitear a la rama principal.
2. Publicar a producción lo hace SOLO el Publicador común de todos los proyectos, cuando Rubén dice «publica».
3. Vercel cobra por build: agrupar todos los cambios de la sesión en 1 commit. Objetivo 1-3 commits/sesión.
4. Tras publicar el usuario, verificar estado en Vercel (1 sola verificación) y reportar READY o fallo.

## Verificación antes de commitear (obligatorio)
- Comprobar tipos y build localmente cuando haya entorno: `npx tsc --noEmit` y `npm run build`.
- Sin entorno local: revisar mentalmente imports, tipos y JSX del fragmento tocado antes del commit. Un build roto = build de Vercel desperdiciado.

## Comunicación (obligatorio)
1. Respuestas máx 3-4 líneas. Sin preámbulos, sin postambles, sin recapitulaciones.
2. Prohibido narrar: nunca "voy a", "déjame", "estoy revisando", ni anunciar herramientas.
3. Formato único: "Hecho: X" / "Resultado: X" / "Pendiente tuyo: X" / "Falla X. Alternativa: Y".
4. Cero código en chat. Cero nombres de archivos, funciones, tablas, hex, commits (salvo valor de negocio directo).
5. No pedir permisos ni confirmaciones: ejecutar. Preguntar SOLO ante bloqueo real (1 pregunta, 1 línea).
6. Si el usuario dice "silencio" o "corta": modo silencio total inmediato.

## Protocolo token-cero (obligatorio)
1. Lecturas quirúrgicas: solo la sección/función que se toca. NUNCA leer repo completo ni archivos enteros si basta un fragmento.
2. Ediciones dirigidas (reemplazos puntuales). Nunca reescribir archivos completos.
3. Un módulo por sesión. No tocar módulos no relacionados.
4. No releer módulos congelados (registro en Notion).
5. Antes de explorar repo o Supabase: consultar el mapa de contexto cacheado en Notion "99 Claude".
6. Agrupar llamadas a herramientas en un solo turno cuando sea posible.
7. Al saturar contexto: volcar estado a Notion "99 Claude" antes de perder información.

## Mapa de módulos (orientarse SIN explorar el repo)
- Flota (furgonetas): en rediseño — eliminar cards "Furgonetas activas" y "Alertas priorizadas"; cada elemento clicable navega a su detalle: seguro (póliza, contacto, coberturas, PDFs póliza/condiciones/recibo, precio recibo, fecha pago), conductor (ficha completa empleado), ITV (fecha, taller, último informe).
- 6 módulos mapeados desde Binagre pendientes de adaptar: facturas+OCR · liquidación Cade · rentabilidad por supermercado/ruta · conciliación bancaria · dashboard KPI · importación extractos. Orden de arranque: pendiente de decisión del usuario.
- Restos de Binagre: limpiados el 20-nov (queda Running con rótulos de canales heredados, pendiente de decisión).
- Drive David: carpeta "00 CORRECAMINOS" (subcarpetas: pólizas seguros, ITV, empleados, fotos furgonetas). IDs en Notion 99 Claude.
- Ciclo de pago de Cade: NO está escrito en código. Vive en la tabla `configuracion` (claves `cade_ciclo_pago_texto`, `cade_dia_cobro_limite`), se edita desde Liquidaciones Cade y lo leen Panel, Liquidaciones y Facturación (`src/lib/configCade.ts`).
- Robots nocturnos (banco, cartero, saldos): salud en `robot_salud`/`robot_log`; la pestaña Hoy avisa si uno lleva ≥2 días parado o una conexión bancaria caduca en ≤15 días; función `aviso_robots()` manda WhatsApp a las 09:15 (cron `aviso-robots-diario`).
- Carga por pantallas: `App.tsx` usa `lazy()` por ruta (solo Login y Panel global van en el bloque inicial).
- Menú por tareas: Hoy·Panel / Tareas / Dinero / Furgonetas / Gente / Ajustes (`Sidebar.tsx`). Hero compacto y estado vacío en frase (`NeoUI.tsx`).
- Dinero: Cierre de mes (`/finanzas/cierre`, 5 pasos), Previsión de caja (`/finanzas/caja`, lib `previsionCaja.ts`), Rutas y margen (`/entregas`, lib `margenRutas.ts`: repartidores, rutas, furgonetas, precio mínimo y simulador), Liquidaciones con estado/alertas/cuadre (lib `liquidacionCade.ts`), Reclamaciones con "Reclamar a Cade en un clic" (envios_cade tipo reclamacion + mailto).
- Portal del repartidor (`/portal`, `src/pages/portal/Portal.tsx`): perfil `repartidor` solo ve su portal (Layout sin menú); admin lo ve "como" cualquier conductor; pantallas por persona en Configuración ▸ Usuarios. RLS por rol en la base (migración 20261029_s6). Los repartidores sin correo entran con nombre + PIN de 4 cifras que pone el admin (Ajustes ▸ Usuarios ▸ «PIN de entrada»; función acceso «nombre-pin-entrar», 5 fallos = 15 min bloqueado); se les asigna un correo interno …@sin-correo.davidparte.invalid hasta que tengan Gmail.
- Hoy avisa de desviaciones por repartidor (lib `desviaciones.ts`: última semana vs 8 anteriores).
- Robots (Supabase Edge Functions): copia en `supabase/functions/` con README de qué hace cada uno y su cron. Fuente de verdad: lo desplegado. Fuera del repo a propósito: plantillas-montar/cargar/prior (cargas únicas con datos fiscales embebidos) y banco-diag.
- Factura Prior automática: robot `factura-prior` días 1 y 16 (fecha 15 o último día del mes, nº siguiente de Juan). Avisos WhatsApp por temas en `avisos_whatsapp.temas` (Rubén todo; David solo facturas).
- Seguros (`/finanzas/seguros`, lib `seguros.ts`, tabla `seguros`): pólizas de coche, hogar, vida, salud… con coberturas, prima, forma de pago, renovación con preaviso y semáforo; Hoy avisa de renovaciones y recibos. Las pólizas de furgonetas antiguas siguen en `furgonetas_seguros` (ficha de furgoneta).
- Mantenimiento (`/mantenimiento`): pestañas Próximos (vista `v_vencimientos_vehiculos`), Plan de revisiones (`furgonetas_revisiones_plan`, se recalcula al apuntar historial del mismo tipo), Historial y Gastos de taller. Robot `aviso-vehiculos` 8:05 → WhatsApp + correo, sin repetir (`avisos_vehiculos_log`).
- Documentación mensual a Cade: se pide a Rubén por correo cada mañana (robot `aviso-documentacion`); al estar completa la de un emisor, el robot `documentacion-enviar` prepara el correo a Cade (destino y copia en `config_emisores`; desde el 30-dic-2026 todo va a rrhh@ de Cade).
- Mantener este mapa actualizado.

## Errores ya cometidos — PROHIBIDO repetir
1. Commitear a la rama principal (dispara build de producción).
2. Un deploy por microajuste.
3. Mezclar cualquier cosa de Binagre/Streat Lab en este repo (repos, Supabase, tokens, docs).
4. Inventar datos: solo datos reales o fuentes verificadas, especialmente en seguros, ITV y empleados.

## Reglas de negocio críticas
1. Cliente único: Cade. Ciclo de pago de Cade: PENDIENTE de confirmar por el usuario — no asumir nada hasta entonces.
2. Reparto para Mercadona, Carrefour, Lidl y Día en Alcoi y Ontinyent: la rentabilidad se mide por supermercado y por ruta.
3. Diseño: kit Marino+Fuego Mediterráneo, regla 60/30/10, sin rojos en gráficos.

## Pendientes (Notion "99 Claude")
- Track: DAVID-ERP. Estados: ACTIVO / EN_CURSO / PARADO / RESUELTO.
- Fix nuevo → tarea ACTIVA. Al empezar → EN_CURSO. Al cerrar → RESUELTO.

## Definición de TERMINADO (checklist de cierre de sesión)
1. Todos los cambios en 1 commit a `trabajo`.
2. Notion 99 Claude actualizado (track DAVID-ERP, estados realistas).
3. Reporte final: "Hecho: X · Pendiente tuyo: Y" (Y = publicar merge si aplica).

## Aislamiento absoluto
- Este repo = David Reparte. JAMÁS mezclar con Binagre / Streat Lab: ni repos, ni Supabase, ni design tokens, ni lógica de negocio.
