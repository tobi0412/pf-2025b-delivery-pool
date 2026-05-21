# Lo que falta implementar o cerrar funcionalmente

Revisión basada en `Grupo04-2doCiclo (1).pdf` y la carpeta `documentacion/`.

La idea de este archivo no es hablar de clases, endpoints o tests en detalle, sino dejar en lenguaje simple qué flujos todavía faltan o están flojos para que el producto se sienta completo.

## Resumen corto

Lo más importante que falta cerrar está alrededor de:

1. **Gestión visible del efectivo del pool**: tope de efectivo, saldos por repartidor, bloqueos y rendiciones.
2. **Rendición de efectivo segura**: hoy no alcanza con que el repartidor diga “rendí”; el comercio debería confirmar.
3. **Compensación entre comercios**: si una moto cobra plata de un local pero la rinde en otro, el sistema debe mostrar quién le debe a quién.
4. **Pantallas claras para casos problemáticos**: pedidos sin repartidor, direcciones inválidas, incidencias y pedidos abandonados.
5. **Pulido de flujos de administración**: editar datos del comercio, ver historial de costos, exportar liquidaciones y limpiar pantallas legacy.

## 0. Join del repartidor por invitación y deep link

### Estado actualizado

Este punto fue corregido en esta rama.

Ahora la web copia un enlace normal y clickeable:

`/rider/join?poolId=...&token=...`

Ese enlace abre una página puente web que intenta abrir la app con:

`deliverypool://join-pool?poolId=...&token=...`

Si la app no abre, la página muestra instrucciones y permite copiar el token manualmente.

### Qué queda

No debería quedar como faltante de implementación, pero sí falta una prueba manual con celular real o Expo:

- Copiar invitación de repartidor desde web.
- Mandarla por WhatsApp/mail.
- Tocarla desde el celular.
- Llegar a la pantalla mobile de join con `poolId` y `token` precargados.
- Completar el join y ver el pool en “Mi pool”.

## 1. Gestión del límite de efectivo de las motos

### Qué pide el informe

Cada repartidor tiene un límite de efectivo que puede llevar encima. Si llega al límite, no debería seguir recibiendo pedidos en efectivo hasta rendir plata en un comercio.

### Qué falta

Falta una zona clara para que el administrador del pool pueda:

- Ver cuál es el **tope de efectivo del pool**.
- Configurarlo al crear un pool.
- Editarlo después desde la administración del pool.
- Entender que ese tope aplica a todos los repartidores del pool.
- Ver si el cambio se aplicó realmente a las motos.

### Flujo esperado

1. El admin entra al panel del pool.
2. Abre una sección tipo “Configuración del pool” o “Efectivo”.
3. Define: “cada moto puede llevar hasta $X”.
4. Guarda.
5. El sistema actualiza ese límite para todos los repartidores del pool.
6. Cuando una moto se acerca al límite, el sistema lo muestra visualmente.
7. Si una moto supera o alcanzaría el límite con un nuevo pedido, no se le asignan más pedidos en efectivo.

## 2. Vista de efectivo por repartidor

### Qué falta

El admin necesita una pantalla operativa para ver, por cada repartidor:

- Cuánto efectivo tiene encima.
- Cuál es su límite.
- Qué porcentaje del límite ya usó.
- Si está bloqueado por no rendir.
- Si puede recibir nuevos pedidos en efectivo.

### Flujo esperado

1. El admin entra al pool.
2. Va a una sección tipo “Motos / efectivo”.
3. Ve una lista de repartidores.
4. Cada fila muestra:
   - efectivo actual,
   - tope permitido,
   - estado: normal, cerca del límite, bloqueado.
5. Si una moto está bloqueada, el admin entiende por qué.

Esto es clave para defender la parte antifraude del proyecto: no basta con que el backend bloquee; el usuario administrador tiene que poder verlo.

## 3. Rendición de efectivo con confirmación del comercio

### Problema actual

Según la documentación, el flujo de rendición todavía aparece como débil: el repartidor puede registrar que rindió efectivo, pero falta un flujo bilateral donde el comercio confirme que recibió esa plata.

Si no existe confirmación del comercio, un repartidor malicioso podría decir “ya rendí” sin haber entregado el dinero.

### Qué falta

Falta un flujo con estados:

- `Pendiente de confirmación`
- `Confirmada`
- `Rechazada`

### Flujo esperado

1. El repartidor llega a un comercio.
2. En la app mobile indica que va a rendir $X.
3. Esa rendición queda como “pendiente”.
4. El comercio recibe una notificación o ve una bandeja de “rendiciones pendientes”.
5. El comercio confirma si recibió la plata.
6. Recién cuando el comercio confirma:
   - baja el efectivo “en mano” del repartidor,
   - se libera cupo para que reciba más pedidos en efectivo,
   - queda registro para la liquidación.
7. Si el comercio rechaza:
   - el saldo del repartidor no baja,
   - queda evidencia del conflicto,
   - el admin puede revisar el caso.

## 4. Rendición en el próximo local de la ruta

### Qué pide la idea original

El informe dice que, al llegar al tope o antes, la moto debe rendir en el local que indique el sistema para poder seguir repartiendo.

### Qué falta

Falta que el sistema sugiera o exija que la rendición se haga en el **próximo comercio lógico de la ruta**, no en cualquier comercio elegido manualmente.

### Flujo esperado

1. La moto se acerca al límite de efectivo.
2. El sistema detecta cuál es el próximo local de retiro o paso conveniente.
3. La app le muestra: “Rendí efectivo en Local B”.
4. Al llegar, el repartidor inicia la rendición.
5. El comercio confirma.
6. El sistema libera cupo para seguir tomando pedidos en efectivo.

Esto puede implementarse primero como sugerencia y más adelante como regla obligatoria.

## 5. Compensación de efectivo entre comercios

### Problema

Una moto puede cobrar pedidos de varios comercios, pero rendir todo el efectivo en uno solo.

Ejemplo simple:

- Cobró $10.000 de pedidos del Comercio A.
- No volvió al Comercio A.
- Rindió esos $10.000 en el Comercio B.

El Comercio B recibió plata que económicamente corresponde al Comercio A. El sistema debería mostrar esa compensación.

### Qué falta

Falta una vista de liquidación que muestre:

- cuánto efectivo se cobró por pedidos de cada comercio,
- cuánto efectivo recibió físicamente cada comercio,
- qué comercio queda debiendo,
- qué comercio tiene que recibir compensación.

### Flujo esperado

1. Se cierra una liquidación semanal.
2. El sistema calcula el efectivo cobrado por origen del pedido.
3. También calcula dónde fue rendido físicamente.
4. La pantalla muestra algo como:
   - Comercio A: le deben $10.000.
   - Comercio B: debe transferir $10.000 o compensarlo en el cierre.
5. El pago real puede seguir siendo fuera del sistema, pero el sistema debe decir claramente qué corresponde hacer.

## 6. Pedidos listos pero sin repartidor

### Qué falta

Cuando un pedido está listo pero no se asigna, el comercio necesita entender por qué.

Hoy la documentación marca que falta mejorar el feedback visual para casos como:

- no hay repartidores disponibles,
- todos están fuera de turno,
- todos llegaron al tope de efectivo,
- faltan coordenadas,
- el pedido está fuera de la zona del pool.

### Flujo esperado

1. El comercio marca un pedido como listo.
2. Si no se asigna, la tarjeta no queda “muda”.
3. La pantalla muestra un mensaje simple:
   - “Esperando repartidor disponible”.
   - “No hay motos en turno”.
   - “La dirección necesita revisión”.
   - “No hay repartidores con cupo de efectivo”.
4. Si el problema se resuelve, el pedido entra automáticamente en la asignación.

## 7. Corrección de direcciones problemáticas

### Qué falta

El sistema geocodifica direcciones, pero falta una experiencia clara cuando la dirección no se puede convertir a coordenadas o queda fuera de la zona.

### Flujo esperado

1. El comercio carga un pedido con dirección.
2. Si la dirección falla, el pedido queda visible con estado “ubicación pendiente” o similar.
3. El comercio puede corregir la dirección o ajustar el punto en el mapa.
4. Al corregir, el sistema vuelve a intentar geocodificar.
5. Cuando tiene coordenadas válidas, se puede marcar como listo y asignar.

## 8. Incidencias visibles para el comercio

### Qué pide el informe

El repartidor debe poder reportar incidencias, por ejemplo dirección incorrecta.

### Qué falta

Aunque la documentación habla de incidencias, falta cerrar la experiencia para que el comercio entienda qué pasó con su pedido.

### Flujo esperado

1. El repartidor reporta una incidencia desde mobile.
2. El pedido se pausa, se cancela o queda para revisión según el caso.
3. El comercio ve en el historial:
   - tipo de incidencia,
   - notas,
   - fecha,
   - quién la reportó.
4. Si el pedido se canceló por incidencia, no debería aparecer como una cancelación misteriosa.
5. El admin puede revisar incidencias del período.

## 9. Reasignación manual de pedidos trabados

### Qué falta

Aunque haya jobs automáticos, el admin debería tener una herramienta simple para intervenir si un pedido quedó asignado pero abandonado o estancado.

### Flujo esperado

1. El admin entra al panel del pool.
2. Ve una lista de pedidos asignados hace demasiado tiempo sin avance.
3. Puede elegir “Liberar” o “Reasignar”.
4. El pedido vuelve a entrar en el circuito de asignación.
5. El sistema deja registro de la acción.

## 10. Botón de reintento de planificación

### Qué falta

Si hay pedidos listos sin asignar, el admin debería poder forzar una nueva corrida del planificador.

### Flujo esperado

1. El admin ve pedidos `READY` sin moto.
2. Presiona “Reintentar asignación”.
3. El sistema intenta asignar nuevamente.
4. Si no puede, muestra un motivo claro.

Esto no reemplaza la asignación automática; es una herramienta de soporte.

## 11. Edición de datos del comercio

### Qué falta

El comercio debería poder editar datos básicos de su local:

- nombre,
- dirección,
- teléfono,
- coordenadas,
- datos de cobro.

### Flujo esperado

1. El comercio entra a su perfil.
2. Edita datos del local.
3. Si cambia dirección, se recalculan coordenadas.
4. Los nuevos pedidos y el mapa usan la ubicación actualizada.

## 12. Datos de cobro más fáciles de encontrar

### Estado actualizado

El commit reciente agregó una pantalla mobile “Mi pool” y movió/ordenó datos de cobro dentro del flujo del repartidor. Eso mejora bastante este punto para mobile.

Lo que queda por revisar es el lado comercio/web: que el comercio encuentre sus datos de cobro o payout sin tener que adivinar en qué pestaña del pool están.

### Flujo esperado

1. El comercio entra a “Perfil” o “Mi local”.
2. Encuentra un acceso claro a “Datos de cobro”.
3. Puede ver o editar CBU / alias sin tener que buscar en pestañas internas.
4. El repartidor, desde mobile, lo encuentra dentro de “Mi pool”.

## 13. Historial de costos más claro

### Qué pide el informe

El sistema debe permitir ver el historial de costos por período.

### Qué falta

Puede existir información de liquidaciones, pero falta una vista más explícita tipo “Historial de costos”.

### Flujo esperado

1. El admin o comercio entra a “Costos” o “Liquidaciones”.
2. Ve períodos cerrados.
3. Selecciona una semana.
4. El sistema muestra:
   - costo base,
   - costo variable,
   - total por comercio,
   - honorarios de repartidores,
   - efectivo cobrado y rendido.
5. El comercio común solo ve su parte.

## 14. Exportar liquidaciones en CSV o PDF

### Qué pide el informe

El caso 7.3 menciona descargar informes en PDF o CSV.

### Estado

Está documentado como fuera de alcance u opcional, pero si se busca cerrar el informe al 100 %, conviene implementarlo.

### Flujo esperado

1. El usuario abre una liquidación cerrada.
2. Presiona “Exportar CSV” o “Exportar PDF”.
3. Descarga un archivo con:
   - costos por comercio,
   - honorarios por repartidor,
   - efectivo cobrado,
   - efectivo rendido,
   - compensaciones entre comercios.

Con CSV alcanza para una primera versión.

## 15. Interacción mapa y lista de pedidos

### Qué falta

Falta pulir la relación entre la lista de pedidos y el mapa.

### Flujo esperado

1. El comercio ve la lista de pedidos activos.
2. Hace click en un pedido.
3. El mapa se centra en ese pedido.
4. El pin queda resaltado.
5. Opcionalmente, al tocar un pin del mapa, se resalta la tarjeta del pedido.

No es lo más crítico, pero ayuda mucho a que la operación diaria sea entendible.

## 16. Limpieza de pantallas legacy o de desarrollo

### Qué falta

La documentación menciona rutas o pantallas que podrían no ser parte del producto final, por ejemplo pantallas sueltas de riders o mapas de desarrollo.

### Flujo esperado

Antes de presentar o entregar:

- ocultar esas rutas del menú,
- protegerlas con permisos,
- moverlas a `/dev`,
- o eliminarlas si no aportan al producto.

## 17. Aceptar o rechazar pedidos por parte del repartidor

### Qué dice el informe

El PDF incluye casos donde el repartidor recibe un pedido, lo acepta o lo rechaza.

### Qué dice la documentación del producto

La documentación actual decidió cambiar ese flujo: en el pool cooperativo no habría aceptación/rechazo libre. La asignación la hace el backend y el repartidor solo reporta incidencias si no puede completar.

### Qué falta decidir

Hay que tomar una decisión explícita para la defensa:

Opción A: **mantener la decisión actual**

- No se implementa aceptar/rechazar.
- Se explica que el diseño evolucionó hacia asignación automática obligatoria.
- El rechazo se reemplaza por incidencias justificadas.

Opción B: **implementar el flujo del informe**

- El repartidor recibe una propuesta.
- Puede aceptar o rechazar.
- Si rechaza, el sistema busca otro repartidor.

Mi recomendación: mantener la opción A, porque es más coherente con el modelo cooperativo y evita que los repartidores elijan solo pedidos convenientes.

## 18. Notificaciones operativas

### Qué pide el informe

El PDF habla de notificaciones al repartidor cuando recibe pedidos y al administrador cuando no hay disponibilidad.

### Estado actualizado

Hay implementación de push/email en el backend y mejoras mobile recientes. Aun así, falta verificar el comportamiento real de punta a punta, especialmente cuando la app se restaura desde sesión o está cerrada.

### Flujo esperado mínimo

1. Repartidor recibe aviso de nuevo pedido asignado.
2. Repartidor recibe aviso si llega al tope de efectivo.
3. Admin recibe aviso si hay pedido listo sin repartidor.
4. Comercio recibe aviso si una rendición necesita confirmación.
5. Admin recibe aviso si hay incidencia grave.

Si esto ya está implementado, solo falta verificarlo manualmente.

## 19. Alta de repartidor al pool y onboarding mobile

### Estado actualizado

Este punto queda como **pendiente real**, no solo “a revisar”.

El backend tiene `POST /api/riders/me/join-pool` y mobile tiene pantalla de join, selección de turnos y “Mi pool”. Pero el flujo todavía se corta antes: el enlace que recibe el repartidor no funciona como hipervínculo/redirección confiable.

Por eso, este ítem depende directamente del punto 0.

### Flujo esperado

1. Admin invita a un repartidor.
2. El repartidor abre la invitación.
3. Acepta términos del pool.
4. Elige turnos disponibles.
5. Completa datos necesarios.
6. Queda asociado al pool.
7. Desde mobile puede ver sus turnos, hacer check-in y recibir pedidos.

### Qué falta concretamente

- Link clickeable para rider.
- Pantalla web intermedia o universal link que abra la app.
- Fallback manual si el deep link no abre.
- Prueba manual completa con celular.
- Documentar el paso a paso con capturas, porque es un flujo central para la demo.

## 20. Documentación inconsistente a limpiar

Durante la revisión apareció una inconsistencia:

- `documentacion/informe-alcance.md` y `specs/checklist.md` dicen que muchas cosas están implementadas.
- `documentacion/web-checklist.md` fue eliminado en el estado actual del repo, así que ya no hay que usarlo como fuente viva.
- `documentacion/mobile-pendientes.md` dice “Estado: implementado”, pero adentro lista puntos críticos/parciales/opcionales. Eso confunde.
- `documentacion/implementacion-checklist.md` todavía tiene marcas viejas de `❌`, por ejemplo join rider por invitación.

### Qué falta

Actualizar los documentos para que haya una sola verdad.

### Flujo esperado

1. Revisar contra el código qué está realmente implementado.
2. Marcar cada ítem como:
   - implementado,
   - parcial,
   - pendiente,
   - fuera de alcance decidido.
3. Actualizar `implementacion-checklist.md`, `mobile-pendientes.md`, `informe-alcance.md` y `specs/checklist.md` para que no se contradigan.

Como `web-checklist.md` ya no está, el reemplazo práctico sería:

- actualizar `implementacion-checklist.md`,
- aclarar `mobile-pendientes.md`,
- y mantener `informe-alcance.md` como resumen de defensa.

## Prioridad sugerida

### Prioridad alta

1. UI para configurar tope de efectivo del pool.
2. Propagar tope del pool a todos los repartidores.
3. Vista de saldo de efectivo por repartidor.
4. Rendición bilateral con confirmación del comercio.
5. Compensación entre comercios en liquidación.
6. Mensajes claros para pedidos listos sin repartidor.

### Prioridad media

7. Corrección de direcciones problemáticas.
8. Incidencias visibles para el comercio.
9. Reasignación manual de pedidos trabados.
10. Botón admin para reintentar planificación.
11. Editar datos del comercio.
12. Historial de costos más explícito.

### Prioridad baja o pulido

13. Export CSV/PDF.
14. Mapa conectado con lista de pedidos.
15. CBU más visible desde perfil web.
16. Limpiar rutas legacy.
17. Verificar notificaciones.
18. Unificar documentación.

## Cierre

El producto parece tener bastante resuelta la base: pools, pedidos, asignación, turnos, liquidaciones, costos y varias mejoras mobile recientes.

El join real del rider ya tiene enlace web puente y fallback manual; queda probarlo con celular real o Expo antes de la demo.

Lo más importante que sigue faltando es la parte de **operación real del efectivo**: configurar límites, ver saldos, rendir con confirmación, bloquear/desbloquear motos y cuadrar compensaciones entre comercios.

Ese es el corazón antifraude del informe, así que conviene priorizarlo antes que pulidos visuales.
