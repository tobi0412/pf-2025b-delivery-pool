# Plataforma Inteligente de Optimización de Delivery Cooperativo con Sistema Antifraude para Pagos en Efectivo
## DeliveryPool

* **Institución:** Instituto Tecnológico de Buenos Aires – ITBA
* **Escuela:** Escuela de Ingeniería y Gestión
* **Trabajo Final presentado para la obtención del título de:** Ingeniero en Informática
* **Autor/es:** * Boullosa Gutiérrez, Juan Cruz (Leg. Nº 63414)
  * Tepedino, Cristian Nicolás (Leg. Nº 62830)
  * Ves Losada, Tobías (Leg. N° 63342)
* **Tutor:** Ing. Castañeda, Federico
* **Lugar:** Ciudad Autónoma de Buenos Aires, Argentina
* **Fecha:** 22/05/2026

---

## Índice
1. [Explicación del proyecto](#explicación-del-proyecto)
2. [Estado del Arte](#estado-del-arte)
3. [Problemática del Modelo Actual](#problemática-del-modelo-actual)
4. [Propuesta](#propuesta)
5. [Justificación de la Propuesta](#justificación-de-la-propuesta)
6. [Requerimientos del Proyecto](#requerimientos-del-proyecto)
7. [Atributos de Calidad](#atributos-de-calidad)
8. [Requisitos no Funcionales](#requisitos-no-funcionales)
9. [Especificación de Requisitos Funcionales](#especificación-de-requisitos-funcionales)
10. [User Stories](#user-stories)
11. [Gestión del Proyecto](#gestión-del-proyecto)
12. [Análisis de Riesgos](#análisis-de-riesgos)
13. [Documentación de interfaces](#documentación-de-interfaces)
14. [Diseño de Alto Nivel](#diseño-de-alto-nivel)
15. [Diseño de Bajo Nivel](#diseño-de-bajo-nivel)
16. [Especificación de Casos de Prueba](#especificación-de-casos-de-prueba)
17. [Referencias](#referencias)
18. [Glosario](#glosario)

---

## Explicación del proyecto

[cite_start]En los últimos años, el mercado de delivery ha experimentado un crecimiento sin precedentes, acelerado significativamente durante la pandemia de COVID-19[cite: 46]. [cite_start]En Argentina, el sector de entregas a domicilio creció más del 300% entre 2020 y 2023 [1] [2], consolidándose como un servicio esencial para el comercio local[cite: 47]. [cite_start]Sin embargo, este proceso de expansión expuso múltiples ineficiencias estructurales en el modelo tradicional de gestión de flotas y operaciones logísticas[cite: 48].

[cite_start]En la actualidad, el ecosistema de delivery en Argentina se encuentra atravesando un proceso de consolidación y transformación[cite: 49]. [cite_start]Por un lado, plataformas centralizadas como PedidosYa, Rappi y Uber Eats han adquirido una presencia dominante, sustentada en modelos de intermediación digital, amplia capacidad logística y fuerte inversión tecnológica[cite: 50]. [cite_start]No obstante, el esquema de comisiones aplicado por estas plataformas resulta poco viable para comercios pequeños, donde dicho porcentaje impacta directamente en la rentabilidad y sostenibilidad del negocio[cite: 51].

[cite_start]A pesar de la expansión del comercio digital y las billeteras virtuales, el pago en efectivo continúa siendo significativo en el sector gastronómico, especialmente en zonas barriales[cite: 52]. [cite_start]Los métodos de pago en efectivo introducen riesgos financieros, falta de trazabilidad y potenciales pérdidas económicas[cite: 53]. [cite_start]Este escenario evidencia una brecha entre las soluciones tecnológicas disponibles y las capacidades reales de adopción de los comercios de menor escala, que se ven obligados a gestionar su logística mediante procesos manuales, redes informales de repartidores y controles contables no estandarizados[cite: 54].

---

## Estado del Arte

[cite_start]El ecosistema de delivery en Argentina presenta distintos modelos de operación que responden a escalas, capacidades tecnológicas y estructuras de costos diferentes[cite: 56]. [cite_start]A continuación, se describen los enfoques predominantes en el mercado y sus características operativas[cite: 57]:

### Plataformas de Intermediación Centralizada (PedidosYa, Rappi, Uber Eats)
* [cite_start]Funcionan como intermediarias entre comercios gastronómicos, repartidores y consumidores finales[cite: 58].
* [cite_start]Gestionan el catálogo de productos, los medios de pago, la coordinación de entregas y la comunicación con el cliente[cite: 60].
* [cite_start]El proceso de asignación de pedidos se realiza mediante algoritmos que priorizan la cercanía del repartidor, el tiempo estimado de entrega y la demanda en tiempo real[cite: 61].
* [cite_start]Los repartidores se encuentran registrados como trabajadores independientes, por lo que no existe una relación laboral directa con los comercios[cite: 62].
* [cite_start]En cuanto al manejo del efectivo, algunos repartidores están habilitados a recibir pagos directamente del cliente, debiendo luego rendir el importe a través de las billeteras digitales o centros de liquidación de la plataforma[cite: 63]. [cite_start]Sin embargo, este proceso presenta tiempos variables de acreditación y no siempre ofrece trazabilidad clara para el comercio[cite: 64].
* [cite_start]Las comisiones cobradas por estas plataformas suelen representar entre el 20% y el 35% del valor del pedido [3] [4], afectando la rentabilidad de negocios pequeños y medianos[cite: 65].
* [cite_start]El comercio pierde control sobre la relación con su clientela, dado que la experiencia de compra queda mediada por la aplicación[cite: 66].

### Sistemas Internos de Delivery No Integrados (Comercios barriales y PyMEs gastronómicas)
* [cite_start]Este modelo se basa en la gestión directa del delivery por parte del comercio, sin intermediación tecnológica sofisticada[cite: 68].
* [cite_start]Los pedidos suelen recibirse por teléfono o mensajería instantánea, y la asignación de los envíos se realiza de manera manual, generalmente según la disponibilidad del repartidor en ese momento[cite: 69].
* [cite_start]Las rutas se definen en función del conocimiento del repartidor sobre la zona, lo que puede generar recorridos ineficientes y tiempos muertos entre entregas[cite: 70].
* [cite_start]El manejo del efectivo es completamente manual, y la rendición depende de la confianza personal y de acuerdos informales[cite: 71]. [cite_start]Esto puede derivar en errores contables, dificultades de conciliación y posibles pérdidas económicas[cite: 72].
* [cite_start]Si bien este modelo permite conservar el vínculo directo con el cliente, implica costos fijos elevados y una alta dependencia de la organización diaria del personal[cite: 73].

### Software de Logística Corporativa y Soluciones de Última Milla (Moova, Zippin, ShipNow)
* [cite_start]Estas plataformas están orientadas a empresas de retail, comercio electrónico y envíos de paquetes, más que a servicios de gastronomía barrial[cite: 75].
* [cite_start]Su foco principal es la optimización de rutas y la gestión de entregas programadas o de alto volumen[cite: 76].
* [cite_start]La asignación de pedidos se realiza automáticamente según disponibilidad, distancia y tiempos estimados, utilizando algoritmos avanzados de optimización logística[cite: 77].
* [cite_start]En la mayoría de los casos estos sistemas no incluyen mecanismos específicos para la gestión de pagos en efectivo, ya que priorizan el uso de transferencias o plataformas digitales[cite: 78].
* [cite_start]Debido a su orientación corporativa, suelen requerir volúmenes elevados de pedidos y procesos internos ya digitalizados, lo que limita su adopción por parte de comercios pequeños[cite: 79].

> [cite_start]En conclusión, se observa que los modelos actuales muestran avances en eficiencia y escala, pero ninguno resuelve de manera integral las necesidades operativas del comercio gastronómico barrial[cite: 80].

---

## Problemática del Modelo Actual

### 1. Ineficiencia de Recursos
* [cite_start]Cada negocio mantiene su propia flota de repartidores, generando subutilización de recursos[cite: 83].
* [cite_start]Repartidores con tiempos muertos significativos entre entregas[cite: 84].
* [cite_start]Duplicación de rutas y recorridos vacíos innecesarios[cite: 85].
* [cite_start]Inversión fragmentada en personal y vehículos[cite: 86].

### 2. Costos Operativos Elevados
* [cite_start]Gastos fijos de personal durante períodos de baja demanda[cite: 88].
* [cite_start]Consumo ineficiente de combustible por falta de optimización de rutas[cite: 89].

### 3. Limitaciones Tecnológicas
* [cite_start]Sistemas de gestión rudimentarios o inexistentes[cite: 91].
* [cite_start]Falta de análisis de datos para optimización de operaciones[cite: 92].
* [cite_start]Comunicación deficiente entre actores del ecosistema[cite: 93].

### 4. Desafíos en Gestión de Pagos
* [cite_start]Manejo manual e informal de transacciones en efectivo[cite: 95].
* [cite_start]Falta de trazabilidad en los pagos[cite: 96].
* [cite_start]Riesgos de fraude y pérdidas económicas[cite: 97].
* [cite_start]Dificultades en conciliación contable[cite: 98].

[cite_start]Si bien hoy en día existen otras plataformas destinadas al manejo de deliveries, estas ocupan un papel más cercano al de vendedor de productos al usuario final más que un sistema que busque optimizar la gestión[cite: 99]. [cite_start]Además, las plataformas que existen colocan una comisión a las ventas la cual muchas veces es elevada, por lo que no es una alternativa viable para negocios de menor tamaño[cite: 100].

### Foco del proyecto
[cite_start]Si bien el sector presenta múltiples desafíos estructurales, este proyecto decide focalizarse en tres problemas específicos, sobre los cuales resulta posible intervenir con impacto directo en el corto plazo[cite: 101]:
1. [cite_start]Optimización de la utilización de repartidores, evitando tiempos muertos y reduciendo rutas innecesarias[cite: 102].
2. [cite_start]Reducción de costos operativos para los comercios, mediante el uso de flotas compartidas y la distribución proporcional del costo logístico[cite: 103].
3. [cite_start]Gestión segura y trazable del efectivo, minimizando riesgos de fraude y falta de rendición por parte de repartidores[cite: 104].

---

## Propuesta

[cite_start]Para abordar estos problemas, se propone una plataforma que permita la creación de grupos de comercios culinarios (**pools**)[cite: 107]. [cite_start]Un pool podrá luego incorporar a repartidores, de forma tal que su servicio sea compartido por todos los negocios del pool[cite: 108]. [cite_start]Los comercios adheridos a un pool cargarán los pedidos que reciben en el sistema, el cual se encargará de asignar al repartidor a quien asignarle el delivery del pedido[cite: 109]. [cite_start]Para esto, se contemplan todos los pedidos en curso, junto con la ubicación actual de los repartidores, y se obtiene una ruta optimizada para completar el delivery de la forma más eficaz posible[cite: 110].

### Dinámica del sistema de pools
* [cite_start]Un comercio decide crear un nuevo pool y toma el rol de **administrador del pool**, lo que le permite determinar la configuración a utilizar[cite: 112, 113].
* [cite_start]Una vez creado, tanto otros negocios como repartidores pueden intentar asociarse a dicho pool[cite: 114]. [cite_start]El administrador tiene la capacidad de decidir si aceptar que se incorporen o no[cite: 115].
* [cite_start]Cada comercio y repartidor puede ser parte de **un único pool**[cite: 116].

### Algoritmo de optimización de rutas
[cite_start]El sistema arma una ruta óptima teniendo en cuenta[cite: 117]:
* [cite_start]Orden en que se realizaron los pedidos[cite: 118].
* [cite_start]Cercanía entre los puntos de entrega[cite: 119].
* [cite_start]Tiempo de preparación del pedido (para el momento de pasar por un negocio a buscarlo)[cite: 120].
* [cite_start]Ubicación actual y destinos pendientes de cada moto de la flota[cite: 121].
* [cite_start]Ubicación de la moto al finalizar recorrido[cite: 122].
* [cite_start]Tiempo estimado del recorrido[cite: 123].

### Gestión de pagos y sistema antifraude
[cite_start]Los pedidos pueden abonarse tanto en efectivo o por medios digitales/transferencia[cite: 124]. [cite_start]La aplicación no se encarga de los pagos por transferencia (se arregla entre los clientes y el comercio)[cite: 125]. [cite_start]En cambio, para el efectivo se despliega el siguiente flujo[cite: 126, 127]:
* [cite_start]Cada repartidor tiene un **tope de efectivo** que puede llevar encima[cite: 131].
* [cite_start]Al llegar al tope o antes, debe rendir en el local que indique el sistema para poder seguir repartiendo[cite: 132].
* [cite_start]En caso de un repartidor malicioso que no rinda el dinero, éste queda excluido de todos los pools, no podrá utilizar más la aplicación y se le descontará el dinero robado en su próxima liquidación[cite: 133, 134].
* [cite_start]*Nota a futuro:* Se podría incluir un proceso que verifique los antecedentes penales de los repartidores antes de permitirles utilizar la aplicación[cite: 135].

> [cite_start]**Alcance operativo:** Nuestra aplicación no busca solucionar todo el ciclo de venta de productos, solo la gestión del envío y del cobro[cite: 136]. [cite_start]El sistema sería usado por los empleados del negocio y los repartidores, no por usuarios finales para comprar[cite: 137]. [cite_start]Esto se adapta a negocios pequeños donde los clientes son personas acostumbradas a realizar pedidos por teléfono[cite: 138].

### Esquema de costos
* [cite_start]**Honorarios de repartidores:** Se divide en una tarifa base igual entre todos los comercios adheridos al pool, y una parte variable en función del tiempo de uso de los repartidores[cite: 139].
* [cite_start]**Costo de la aplicación:** Los comercios pagan un costo fijo mensual limitado a cubrir los costos operativos del servicio[cite: 140].

---

## Justificación de la Propuesta

* [cite_start]**Necesidad de Transformación Digital:** Democratiza el acceso a tecnología avanzada para pequeños y medianos comercios, evitando desventajas competitivas[cite: 145].
* [cite_start]**Optimización de Recursos Compartidos:** El modelo cooperativo genera eficiencias de gran escala (similar a cooperativas agrícolas)[cite: 147, 148].
* [cite_start]**Sostenibilidad Económica y Ambiental:** Reduce costos operativos y disminuye las emisiones de CO₂ mediante la optimización de rutas y reducción de viajes vacíos[cite: 150, 151].
* [cite_start]**Innovación en Gestión de Pagos:** En Argentina, aproximadamente el 60% de las transacciones se realizan en efectivo, generando pérdidas estimadas del 3-5% por fraudes[cite: 154]. [cite_start]El sistema disminuye estas pérdidas al registrar y bloquear reincidencias[cite: 155].

### Propuesta de Valor

#### Para Comercios
* [cite_start]Reducción de costos al repartir el gasto logístico[cite: 158].
* [cite_start]Acceso a herramientas de análisis y optimización avanzadas[cite: 159].
* [cite_start]Enfoque en la actividad principal (*core business*) del negocio[cite: 160].

#### Para Repartidores
* [cite_start]Mayor utilización y reducción de tiempos muertos[cite: 162].
* [cite_start]Mayor probabilidad de recaudar propinas al entregar más pedidos[cite: 163].
* [cite_start]Aplicación móvil con navegación inteligente y gestión profesional[cite: 164].
* [cite_start]Transparencia financiera en pagos y liquidaciones[cite: 165].

#### Para el Ecosistema
* [cite_start]Eficiencia sistémica y reducción de recursos globales[cite: 167].
* [cite_start]Fortalecimiento del comercio local frente a grandes plataformas extractivas[cite: 169, 172].

### Barreras de Entrada
* [cite_start]Complejidad tecnológica del algoritmo de optimización[cite: 177].
* [cite_start]Necesidad de gran cantidad de pedidos para la efectividad del modelo[cite: 178].
* [cite_start]Inversión inicial en desarrollo de software especializado[cite: 179].
* [cite_start]Construcción de confianza en el ecosistema cooperativo[cite: 180].

---

## Requerimientos del Proyecto

* [cite_start]**Información Geográfica:** Se requiere un sistema que provea información geográfica de la zona y condiciones de tráfico en tiempo real (ej. Google Maps)[cite: 184].
* [cite_start]**Dispositivos:** Los repartidores deben contar con un teléfono inteligente con conexión a internet y geolocalización activa[cite: 185].

---

## Atributos de Calidad

[cite_start]Priorizados de mayor a menor importancia[cite: 187]:

1. [cite_start]**Availability (Disponibilidad):** Operatividad en horarios críticos[cite: 189]. [cite_start]Tolerancia a fallas de proveedores externos y almacenamiento local en la app móvil ante cortes breves de conectividad[cite: 190, 191].
2. [cite_start]**Performance (Rendimiento):** Tiempos rápidos de procesamiento para calcular rutas óptimas y actualizar estados sin trabas visibles[cite: 193, 194].
3. [cite_start]**Scalability (Escalabilidad):** Soporte de crecimiento en el número de pools, comercios y repartidores mediante escalado horizontal de infraestructura[cite: 196, 197].
4. [cite_start]**Security (Seguridad):** Acceso por roles (mínimos privilegios), cifrado en tránsito/reposo, control estricto de rendición de efectivo y retención acotada de datos de geolocalización[cite: 199, 200, 201].
5. **Usability (Usabilidad):** Diseño simple y rápido. [cite_start]Botones grandes y legibles para repartidores; panel web claro y ordenado para los comercios[cite: 204, 205].

---

## Requisitos no Funcionales

* [cite_start]**Availability:** Operativa en almuerzo (12:00–15:00), cena (20:00–23:00) y fines de semana[cite: 209]. [cite_start]La app móvil debe tolerar interrupciones de red < 2 minutos, sincronizando al restablecerse[cite: 210].
* [cite_start]**Performance:** Asignación y cálculo de ruta en menos de 3 segundos en el 95% de las solicitudes[cite: 211]. [cite_start]Actualizaciones de estado reflejadas en < 1 segundo promedio[cite: 212].
* [cite_start]**Scalability:** Soportar al menos 30 pools activos simultáneamente con hasta 25 comercios y 150 repartidores por pool[cite: 213]. [cite_start]Escalado horizontal automático si el uso de CPU supera el 80% durante más de 3 minutos[cite: 214].
* [cite_start]**Security:** Autenticación por roles[cite: 215]. [cite_start]Cifrado en tránsito y en reposo de datos personales, ubicaciones y cobros[cite: 216].
* [cite_start]**Usability:** Aceptar un pedido y comenzar navegación en no más de 3 interacciones en la app móvil[cite: 217]. [cite_start]Panel web optimizado para momentos de alta carga[cite: 218].

---

## Especificación de Requisitos Funcionales

* [cite_start]**REQ 1 - Gestión de pools y acceso:** Permitir crear un pool, definir reglas operativas (repartidores, radios de operación, tope de efectivo) y administrar altas/bajas de integrantes[cite: 221, 222].
* [cite_start]**REQ 2 - Carga y seguimiento de pedidos:** Carga web de pedidos (dirección, tiempo de preparación, notas) y visualización de estados en tiempo real en el mapa (pendiente, listo, en retiro, en camino, entregado)[cite: 223, 224].
* [cite_start]**REQ 3 - Asignación y ruteo:** Al marcar "listo", asignación automática según cercanía, disponibilidad y optimización de paradas para evitar viajes vacíos[cite: 225, 226].
* [cite_start]**REQ 4 - App del repartidor:** Notificaciones push de pedidos, cambio de estados (libre/ocupado), reporte de incidencias básicas (no contesta, dirección errónea) y registro de hitos *offline*[cite: 227, 228].
* [cite_start]**REQ 5 - Pagos (efectivo y transferencias):** Registro directo de transferencias[cite: 229]. [cite_start]Control de tope de efectivo con redirección obligatoria a rendición, bloqueo y compensación automatizada contra saldos en caso de faltantes[cite: 230, 231, 232].
* [cite_start]**REQ 6 - Liquidaciones:** Mantenimiento de saldos (cobrado vs. rendido) y generación de liquidaciones en períodos cortos (diarias o semanales) con el detalle correspondiente[cite: 233, 234].
* [cite_start]**REQ 7 - Costos del servicio:** Cálculo automático de la tarifa base compartida y el costo variable por uso asignado a cada comercio[cite: 235].

---

## User Stories

### 1. Gestión de Pools y Usuarios
* [cite_start]**Como** administrador del pool, **quiero** crear un pool e invitar comercios y repartidores, **para** conformar el grupo de operación[cite: 239].
* [cite_start]**Como** administrador, **quiero** definir el tope de efectivo permitido por repartidor, **para** mantener controlado el riesgo financiero[cite: 240].
* [cite_start]**Como** administrador, **quiero** poder dar de alta y de baja repartidores y comercios en cualquier momento, **para** mantener actualizada la operación del pool[cite: 241].

### 2. Carga y Seguimiento de Pedidos
* [cite_start]**Como** comercio, **quiero** cargar pedidos indicando dirección, tiempo estimado de preparación y notas, **para** poder enviarlos a reparto[cite: 243].
* [cite_start]**Como** comercio, **quiero** visualizar el estado de mis pedidos en tiempo real, **para** conocer el progreso de la entrega[cite: 244].
* [cite_start]**Como** comercio, **quiero** modificar o cancelar pedidos antes de ser asignados, **para** evitar errores de operación[cite: 245].

### 3. Asignación y Optimización de Rutas
* [cite_start]**Como** comercio, **quiero** que la plataforma asigne automáticamente el repartidor más conveniente, **para** minimizar tiempos de espera[cite: 247].
* [cite_start]**Como** sistema, **quiero** considerar cercanía, disponibilidad y tiempos estimados **para** calcular la mejor asignación de entrega[cite: 248].
* [cite_start]**Como** administrador, **quiero** que la ruta pueda recalcularse si ingresan nuevos pedidos cercanos, **para** mejorar la eficiencia[cite: 249].

### 4. Entrega y Estados en la App de Repartidor
* [cite_start]**Como** repartidor, **quiero** recibir notificaciones de nuevos pedidos, **para** aceptarlos y comenzar la entrega[cite: 251].
* [cite_start]**Como** repartidor, **quiero** actualizar el estado del pedido (retirado, en camino, entregado), **para** mantener informado al comercio[cite: 252].
* [cite_start]**Como** repartidor, **quiero** poder continuar registrando estados aún sin conexión, **para** evitar pérdida de información[cite: 253].

### 5. Gestión de Cobro y Manejo de Efectivo
* [cite_start]**Como** repartidor, **quiero** registrar cuando entregó un pedido[cite: 255].
* [cite_start]**Como** sistema, **quiero** calcular el total de efectivo acumulado por repartidor, **para** detectar cuando se alcanza el tope[cite: 256].
* [cite_start]**Como** sistema, **quiero** notificar al repartidor cuando supere el tope configurado, **para** solicitar rendición antes de continuar[cite: 257].

### 6. Rendición y Liquidaciones
* [cite_start]**Como** repartidor, **quiero** indicar la rendición del efectivo en el comercio indicado, **para** restablecer mi capacidad operativa[cite: 259].
* [cite_start]**Como** comercio, **quiero** visualizar cuánto efectivo recibió y rindió cada repartidor, **para** conciliar ingresos[cite: 260].
* [cite_start]**Como** administrador, **quiero** generar liquidaciones diarias o semanales, **para** cerrar la operación del pool de manera transparente[cite: 261].

### 7. Visibilidad Operativa y Monitoreo
* [cite_start]**Como** comercio, **quiero** acceder a reportes simples de pedidos entregados y tiempos promedio, **para** evaluar la calidad del servicio[cite: 263].

---

## Gestión del Proyecto

### Cronograma estimado (Fases del Proyecto)

| Módulo / Fase | Sep | Oct | Nov | Dic | Ene | Feb | Mar | Abr | May | Jun | Jul |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Plan inicial de proyecto | X | | | | | | | | | | |
| Creación y gestión de pools | | X | | | | | | | | | |
| Carga y seguimiento de pedidos | | | X | | | | | | | | |
| Gestión de pagos en efectivo | | | | X | | | | | | | |
| Optimización de asignaciones y rutas | | | | | X | X | | | | | |
| Frontend - Web | | | | | | | X | X | | | |
| Frontend - Mobile | | | | | | | | | X | X | |
| Posibles retrasos o nuevas funcionalidades | | | | | | | | | | | X |

### Metodología y Organización
* [cite_start]**Marco de trabajo:** Enfoque ágil inspirado en **Scrum** con Sprints de **4 semanas**[cite: 269, 275].
* **Estructura:** Equipo colaborativo y auto-gestionado. [cite_start]Los roles de Product Owner y Scrum Master son asumidos en conjunto[cite: 273].
* [cite_start]**Herramientas de Gestión:** **Plane** para el backlog, tableros Kanban y control de épicas[cite: 288, 290, 293]. [cite_start]**Discord** y **WhatsApp** para la comunicación diaria y check-ins asincrónicos[cite: 278, 295].

---

## Análisis de Riesgos

1. [cite_start]**Fallas en servicios críticos externos (Google Maps API):** Podría impedir el ruteo[cite: 298]. [cite_start]*Mitigación:* Implementar mecanismos de contingencia con OpenStreetMap o Mapbox[cite: 299].
2. [cite_start]**Escalabilidad del algoritmo de asignación:** Degradación por exceso de carga en un pool[cite: 300]. [cite_start]*Mitigación:* Establecer límites paramétricos máximos de comercios y repartidores por pool[cite: 301].
3. [cite_start]**Seguridad de datos sensibles:** Filtraciones[cite: 302]. [cite_start]*Mitigación:* Cifrado fuerte de datos en reposo/tránsito, actualización periódica de dependencias y revisiones constantes[cite: 303, 304].
4. [cite_start]**Imprevistos que retrasen el desarrollo:** Equipo reducido (3 desarrolladores) ante enfermedades[cite: 305]. [cite_start]*Mitigación:* Inclusión de periodos de holgura en el cronograma académico[cite: 306].

---

## Documentación de interfaces

*(Nota: Los diagramas lógicos y de comportamiento se describen textualmente a continuación en base a los flujos del sistema establecidos)*

* [cite_start]**Flujo Principal:** Los comercios operan desde la plataforma Web y los repartidores desde la App Móvil, interactuando con un Backend unificado[cite: 308, 309].
* [cite_start]**Creación y Adhesión a un Pool:** Un negocio crea el pool y actúa como administrador otorgando la aprobación o rechazo de solicitudes de unión de nuevos comercios y repartidores[cite: 312].
* [cite_start]**Cola de Pedidos:** El comercio carga el pedido $\rightarrow$ ingresa en la cola del Pool $\rightarrow$ se consume información de rutas con Google Maps $\rightarrow$ se asigna automáticamente al repartidor óptimo[cite: 315, 316, 317].
* **Flujo Antifraude de Asignación:**

¿Paga en efectivo?
├── NO ──> Se asigna el pedido directamente.
└── SÍ ──> ¿Alcanzó el límite de efectivo?
├── NO ──> Se asigna el pedido.
└── SÍ ──> Solicitar rendición en local designado.
└── ¿Rindió correctamente?
├── SÍ ──> Se asigna el pedido.
└── NO ──> Bloquear repartidor del sistema.


