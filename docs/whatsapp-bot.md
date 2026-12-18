# Bot de WhatsApp de dos vías (diciembre de 2026)

El trabajador recibe avisos de sus vuelos por WhatsApp y contesta por ahí mismo:

- confirma que viaja;
- avisa un cambio (no viaja, viaja otro día u otro problema);
- manda los datos de su pasaje (texto, foto o PDF);
- pregunta por sus próximos vuelos.

Lo que dice entra a Travel para que la coordinación lo revise. Es la continuación de [Mis vuelos](mis-vuelos.md) y del recordatorio del día antes.

## Decisiones del dueño (15-dic-2026)

| Tema | Decisión |
| --- | --- |
| Qué puede hacer el trabajador | Confirmar, avisar un cambio, mandar datos del pasaje y consultar sus vuelos. |
| Cómo entiende el bot | Con botones para lo común. El texto libre y los PDF los lee Claude y los convierte en una propuesta, con los datos enmascarados como en Bita. |
| Cómo entra a Travel | «Confirmo» se registra directo como confirmación del trabajador, sin editar el viaje. Lo demás va a una **bandeja**, donde un administrador aplica, ajusta o descarta. |
| Cuándo escribe el bot | El día antes (con botones), al emitirse el pasaje y al cambiar o anularse un viaje. |
| Quién ve la bandeja | Todos los miembros. Solo un administrador la resuelve. |
| Fotos y PDF | No se guardan en Travel. Queda el id de Meta, y quien revisa abre el archivo desde la bandeja mientras Meta lo conserva (unos 30 días). |
| Avisos de cambio | Solo de viajes que ya tienen código de reserva. Un Planificado sin pasaje no avisa: el trabajador todavía no sabe de él. |
| Cómo se disparan | Hay una cola en la base. El navegador la hace vaciar al guardar y el cron de la tarde la vacía de nuevo. Se descartó pg_net. |

## Cómo conversa

Lo escrito vive en `lib/whatsapp-bot.ts`, con todo lo externo inyectado. Las pruebas están en `lib/whatsapp-bot.test.ts`.

**Avisos con botones.** El recordatorio del día antes y «pasaje emitido» traen los botones «Confirmo» y «Tengo un problema».

- **«Confirmo»** guarda la confirmación y responde «Listo, quedó confirmado tu vuelo del…».
- **«Tengo un problema»** abre una lista con cuatro opciones: «No viajo», «Viajo otro día», «Datos del pasaje» y «Otro problema».
  - **«No viajo»**, **«Viajo otro día»** y **«Otro problema»** crean la novedad y piden el detalle. Lo siguiente que escriba el trabajador se suma a esa novedad.
  - **«Datos del pasaje»** pide el código, el vuelo y la hora, o una foto o el PDF del pasaje.

**Un saludo** («hola», «menú») recibe tres botones: «Mis vuelos», «Avisar un cambio» y «Enviar pasaje». «Mis vuelos» responde con los próximos vuelos: fecha, ruta, vuelo, hora, código y si están confirmados. Nunca lleva monto ni notas.

**Un mensaje libre** (texto o PDF) lo lee Claude cuando hay IA disponible. Claude dice qué quiere el trabajador y de cuál de sus viajes habla. Según lo que entienda:

- un saludo recibe el menú;
- una consulta recibe la lista de vuelos;
- «confirmo» escrito **no** confirma solo: el bot responde con los botones del viaje para que el trabajador toque «Confirmo», y así nunca se confirma un viaje equivocado;
- todo lo demás es una novedad.

**Sin IA** (falta la llave, se acabó el cupo o el modelo no respondió) el bot sigue igual:

- un archivo se toma como datos del pasaje;
- un texto se toma como «otro problema»;
- el código, el vuelo, la hora y la fecha se leen sin modelo cuando son inequívocos (`extraerDatos` en `lib/whatsapp-mascara.ts`).

**Un número desconocido** recibe «Este número no está registrado…» y el mensaje queda guardado sin persona. El número se compara con `people.phone`, solo con los dígitos. Un número que está en dos fichas activas no se atribuye a ninguna.

**Quien usa nombre de usuario en WhatsApp puede llegar sin número.** Desde 2026 Meta omite el número (`from`) cuando la persona tiene nombre de usuario y no hubo contacto con su teléfono en los últimos 30 días (ni mensaje nuestro a su celular ni de su celular a nosotros), y manda en cambio un identificador propio de este negocio (`from_user_id`, del tipo «CL.1349…»). Sin número no se sabe quién es, y `whatsapp_messages` exige un número (migración 017), así que ese mensaje **no se guarda ni se atiende**: `leerSinNumero` (`lib/whatsapp-entrada.ts`) lo separa, el webhook anota `whatsapp_sin_numero` con la cantidad (nunca el identificador) y le contesta a ese identificador, por `recipient` en vez de `to` (`enviarTextoAUsuario`), que no se le pudo reconocer y que avise a la coordinación. En cuanto le llega algo nuestro a su celular (un recordatorio o un aviso), Meta vuelve a mandar su número durante 30 días y el bot lo reconoce como siempre. Si algún día hace falta reconocerlo por el identificador, eso pide una migración nueva que guarde el identificador en la ficha.

**Audio, stickers y ubicación** reciben «Por ahora solo leo texto, fotos y PDF».

Dentro de las 24 horas desde el último mensaje del trabajador, el bot contesta con texto y con mensajes interactivos (botones y listas). Esas respuestas no necesitan plantilla y no se cobran. Fuera de esa ventana, solo puede escribir con plantillas aprobadas.

## Lo que llega al modelo

Rige la misma regla que Bita: Anthropic no recibe nombres, RUT, correos, teléfonos ni montos. `lib/whatsapp-mascara.ts` quita del mensaje:

- el nombre de la ficha, con o sin tildes;
- las palabras con mayúscula seguidas que no son ciudades ni palabras de la operación;
- el formato «APELLIDO/NOMBRE» de los pasajes;
- el RUT, el correo, el teléfono y los montos.

Lo que sí se quiere leer, el código de reserva y el vuelo, se reemplaza por una marca («[RESERVA 1]», «[VUELO 1]»). El modelo responde con la marca y el servidor pone el valor de vuelta: el modelo nunca ve el código.

Los viajes le llegan como V1, V2… con fecha, sentido, ruta, hora y si tiene pasaje, sin código ni vuelo. El servidor comprueba lo que responde (`interpretarLectura`): se descarta un viaje que no está en la lista, una fecha que no existe o un código que no es una de las marcas.

**Las fotos no se mandan al modelo.** Una imagen no se puede enmascarar: la tarjeta de embarque trae el nombre del pasajero. Una foto entra a la bandeja como «Datos del pasaje» con su archivo, para que quien revisa la abra. El bot le pide al trabajador que escriba también el código. Leer fotos con IA es una decisión aparte del dueño, porque mandaría el nombre a Anthropic.

**Límite:** en texto libre puede pasar un nombre de una sola palabra en minúsculas o un código sin etiqueta escrito en minúsculas, igual que en los documentos de Bita.

**Cupo:** `WHATSAPP_IA_DIARIA` lecturas por trabajador y día de Santiago (10 por omisión; de 1 a 50). Sin cupo, el bot sigue sin IA.

## La base: migración 017

`supabase/017_bot_whatsapp.sql`. Aplicada en producción el 16-dic-2026 como `travel_017_bot_whatsapp`.

| Tabla | Qué guarda | Quién lee |
| --- | --- | --- |
| `whatsapp_messages` | Cada mensaje que entra y sale. `wa_message_id` es único: si Meta reintenta, el mensaje no se procesa dos veces. | Miembros |
| `worker_reports` | La bandeja: persona, viaje, tipo, texto, propuesta (`proposal`), archivos (`media`), estado y quién la resolvió. Auditada. | Miembros |
| `trip_confirmations` | «Confirmo», con una copia de fecha, hora, vuelo y código de ese momento. Auditada. **No edita `trips`.** | Miembros |
| `whatsapp_outbox` | La cola de avisos «emitido», «cambiado» y «anulado». | Miembros |
| `whatsapp_state` | Qué espera el bot de cada número, por ejemplo el detalle de una novedad. Vence a las 2 horas. | Nadie: solo funciones |
| `whatsapp_ai_usage` | El cupo diario de IA por persona. | Nadie: solo funciones |

Reglas:

- **Nadie borra nada.** Ninguna tabla tiene política de DELETE.
- **El servidor escribe solo con funciones que ejecuta `service_role`:** `wa_receive`, `wa_log_outgoing`, `wa_trips`, `wa_confirm`, `wa_report`, `wa_report_detail`, `wa_set_state`, `wa_ai_reserve`, `wa_outbox_claim` y `wa_outbox_mark`. El navegador no puede llamarlas.
- **Resolver una novedad** pasa por `wa_resolve_report`, que exige `is_admin()`. Descartar exige una nota.
- **Ninguna novedad ni confirmación puede apuntar a un viaje de otra persona.** Lo impide el trigger `wa_check_trip_owner`.
- **Auditoría:** `worker_reports` y `trip_confirmations` pasan por `audit_change()`. Los mensajes son en sí un registro que solo crece. La cola sale de cambios de viaje que ya están en el historial. El estado y el cupo son cuentas, como `bita_usage`.
- **Lo único que toca de lo existente** es un trigger nuevo sobre `trips`, `trips_whatsapp_notice`, que encola avisos sin red.

`lib/whatsapp-postgres.test.ts` lo comprueba contra PostgreSQL real:

- sin sesión no se lee nada;
- el navegador no llama a ninguna función del servidor;
- un miembro lee y no escribe, y solo un administrador resuelve;
- un mensaje repetido no se procesa dos veces;
- nadie confirma ni avisa sobre un viaje ajeno;
- confirmar no toca el viaje;
- el trigger encola los avisos que tocan y ninguno más.

## Avisos salientes

**Quién los encola.** El trigger sobre `trips` encola un aviso cuando:

- el viaje recibe su código de reserva, o se crea con él: **emitido**;
- cambia la fecha, la hora, el vuelo o el código de un viaje que ya tenía reserva: **cambiado**;
- se anula un viaje que tenía reserva: **anulado**.

Solo encola viajes de hoy en adelante, de fichas activas con teléfono. Encola cambios hechos desde cualquier lado: la pantalla, el importador de Excel, Bita o SQL directo.

**Quién los manda.** La cola se vacía de dos maneras:

- **El navegador**, después de guardar. `reload()` llama a `avisarDespacho` (`lib/whatsapp-despacho-cliente.ts`), que llama a `POST /api/whatsapp/despachar` con la sesión de quien guardó. Varios guardados seguidos se juntan en un solo llamado de 1,5 s. Las recargas de cada minuto no llaman: no guardaron nada.
- **El cron de las 21:00 UTC** (`/api/cron/recordatorios`), después del recordatorio. Sirve de respaldo para lo que no pasó por la pantalla, o para cuando se cerró la pestaña.

**Cómo se juntan.** `lib/whatsapp-avisos.ts` junta los avisos de un mismo viaje y manda uno solo, con cómo quedó:

| Lo que hay en la cola | Lo que sale |
| --- | --- |
| Emitido y después cambiado | «emitido», con los datos de ahora |
| Emitido y anulado antes de avisar | Nada |
| Solo cambios | «cambiado», comparado con lo que había antes del primer cambio |
| Cambios que dejaron el viaje igual que antes | Nada |

**Lo que no sale.** Un aviso de un viaje pasado, de una ficha sin teléfono o sin su plantilla configurada se cierra como «omitido», con el motivo. Así no queda esperando para salir de golpe el día que se configure.

**Si falla.** Un envío fallido vuelve a la cola hasta tres intentos. `wa_outbox_claim` marca los avisos «enviando» para que dos despachos a la vez no manden el mismo.

## La bandeja en Travel

La bandeja es la pantalla **WhatsApp**, en la barra lateral junto a Actividad, con la cifra de pendientes. Aparece solo si la base tiene la 017, y siempre en la demostración.

- **Archivos:**
  - `components/whatsapp-view.tsx`: la pantalla;
  - `app/estado/use-acciones-whatsapp.ts`: las acciones;
  - `lib/bandeja.ts`: la lógica.
- **Cada novedad muestra:**
  - la persona y el tipo;
  - el viaje;
  - lo que escribió el trabajador;
  - el resumen;
  - el cambio propuesto campo por campo (fecha, hora, vuelo, reserva, estado);
  - los archivos, con «Ver foto» o «Ver PDF».
- **«Aplicar al viaje»** (administrador):
  - edita el viaje desde el navegador por la vía normal, con el motivo automático «Según WhatsApp del trabajador: …»;
  - un Solicitado que recibe código pasa a Emitido, como en la reserva en bloque;
  - después marca la novedad como resuelta.
  - Si el viaje se guarda y la marca falla, la novedad queda pendiente a la vista, para marcarla a mano.
- **«Abrir viaje»** abre el diálogo de siempre, para ajustarlo a mano. Después se usa «Marcar resuelta».
- **«Descartar…»** pide una nota.
- **Viajes y el panel del día de la Agenda** dicen «Confirmado por el trabajador» mientras el viaje siga como estaba cuando confirmó (`confirmacionVigente`). Si cambia la fecha, la hora, el vuelo o el código, la marca se va sola.
- **Si la novedad no trae un cambio**, o no dice de qué viaje habla, «Aplicar» no aparece.

## Variables en Vercel

Las pone una persona; nunca van en el repositorio ni con `NEXT_PUBLIC_`.

| Variable | Para |
| --- | --- |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Ya están, desde los recordatorios. |
| `WHATSAPP_APP_SECRET` | El «secreto de la app» de Meta (App settings → Basic). Firma cada aviso del webhook. Sin él, el webhook responde 503. |
| `WHATSAPP_VERIFY_TOKEN` | Una frase larga inventada, la misma que se pega en Meta al configurar el webhook. |
| `WHATSAPP_TEMPLATE_EMITIDO`, `_CAMBIADO`, `_ANULADO` | El nombre de cada plantilla aprobada. La que falte no se manda. |
| `WHATSAPP_TEMPLATE` | La del recordatorio. Al aprobarse la versión con botones, se cambia por su nombre. |
| `WHATSAPP_TEMPLATE_BOTONES` | `1` cuando la plantilla del recordatorio tiene los dos botones. Si se mandan botones a una plantilla que no los tiene, Meta la rechaza. |
| `ANTHROPIC_API_KEY` | Ya está, por Bita. Sin ella, el bot funciona sin IA. |
| `WHATSAPP_IA_DIARIA`, `WHATSAPP_MODEL` | Opcionales: lecturas con IA por trabajador y día (10) y el modelo (el de Bita). |

## Las plantillas (las aprueba Meta)

Todas son de categoría **Utilidad** e idioma Spanish (`es`). Los botones son de **respuesta rápida**, en este orden. El orden de las variables lo fija `lib/whatsapp-avisos.ts` (`parametrosDeAviso`); si se cambia una plantilla, se cambia ahí y en su prueba.

**`recordatorio_vuelo_v2`**: el recordatorio actual más los botones «Confirmo» y «Tengo un problema».

```
Hola {{1}}, te recordamos tu vuelo de mañana {{2}}: {{3}}, {{4}}. Código de reserva: {{5}}. Buen viaje.
```

**`pasaje_emitido`**: botones «Confirmo» y «Tengo un problema».

```
Hola {{1}}, ya está tu pasaje para el {{2}}: {{3}}, {{4}}. Código de reserva: {{5}}. ¿Confirmas que viajas?
```

Ejemplos para Meta:

| Variable | Ejemplo |
| --- | --- |
| `{{1}}` | `Persona` |
| `{{2}}` | `martes 22 de diciembre` |
| `{{3}}` | `Santiago → Copiapó` |
| `{{4}}` | `LA 340, a las 08:30` |
| `{{5}}` | `ABC123` |

**`viaje_cambiado`**: botones «Confirmo» y «Tengo un problema».

```
Hola {{1}}, cambió tu viaje {{2}}: {{3}}. Ahora es el {{4}}, {{5}}. Código de reserva: {{6}}. ¿Confirmas que viajas?
```

Ejemplos para Meta:

| Variable | Ejemplo |
| --- | --- |
| `{{1}}` | `Persona` |
| `{{2}}` | `Santiago → Copiapó` |
| `{{3}}` | `la hora (antes 08:30)` |
| `{{4}}` | `martes 22 de diciembre` |
| `{{5}}` | `LA 340, a las 10:00` |
| `{{6}}` | `ABC123` |

**`viaje_anulado`**: sin botones. Si el trabajador responde, lo que escriba entra como novedad.

```
Hola {{1}}, se anuló tu viaje del {{2}}: {{3}}. Si no corresponde, responde a este mensaje.
```

Ejemplos para Meta:

| Variable | Ejemplo |
| --- | --- |
| `{{1}}` | `Persona` |
| `{{2}}` | `martes 22 de diciembre` |
| `{{3}}` | `Santiago → Copiapó` |

**Costo aproximado:** unos US$0,02 por plantilla de utilidad a Chile (tarifa de Meta, puede cambiar). Responder dentro de las 24 horas desde el último mensaje del trabajador no se cobra.

## Lo que tiene que hacer el dueño en Meta y Vercel

1. **Número propio** para producción: un chip o una línea aparte. No puede ser un WhatsApp personal, porque al registrarlo en la Cloud API deja de funcionar en la app del teléfono. Hoy se usa el número de prueba de Meta, que solo escribe a destinatarios verificados.
2. **Verificación del negocio** en el portafolio de Meta y **aprobación del nombre visible** del número.
3. **Método de pago** en la cuenta de WhatsApp, porque las plantillas de utilidad se cobran.
4. **Crear las cuatro plantillas** de arriba y esperar su aprobación.
5. **Configurar el webhook** en la app «Relevo Avisos», en WhatsApp → Configuración:
   - URL de devolución de llamada: `https://relevo-chi.vercel.app/api/whatsapp/webhook`;
   - token de verificación: el mismo valor de `WHATSAPP_VERIFY_TOKEN`;
   - suscribirse al campo **messages**.
   - **Publicar la app** (Publicar, en el panel de la app). Mientras esté «Sin publicar», Meta solo manda al webhook las pruebas del panel, nunca los mensajes reales. Para publicar pide una URL de política de privacidad: es `https://relevo-chi.vercel.app/privacidad` (`app/privacidad/page.tsx`). Si cambia lo que el bot guarda o a quién se lo manda, se actualiza esa página.
6. **En Vercel** (Production, como Secret):
   - `WHATSAPP_APP_SECRET`;
   - `WHATSAPP_VERIFY_TOKEN`;
   - `WHATSAPP_TEMPLATE_EMITIDO`, `WHATSAPP_TEMPLATE_CAMBIADO` y `WHATSAPP_TEMPLATE_ANULADO`;
   - al aprobarse la plantilla nueva del recordatorio, cambiar `WHATSAPP_TEMPLATE` a `recordatorio_vuelo_v2` y poner `WHATSAPP_TEMPLATE_BOTONES=1`.
   - Después, redesplegar.
7. ~~Dar el sí para aplicar la 017~~ en RELEVO. **Hecho el 16-dic-2026.**
8. **Probar:**
   - escribirle «hola» al número desde un destinatario verificado: tiene que llegar el menú;
   - correr `?simular=1` en el cron de recordatorios.
