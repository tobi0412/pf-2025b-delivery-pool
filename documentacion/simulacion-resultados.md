# Simulación comparativa — resultados

**Generado:** 2026-07-13 03:19 UTC  
**Comando:** `./scripts/planning-comparison.sh`  
**Log:** `/home/cnt/Desktop/pf-2025b-delivery-pool/api/target/planning-sim.log`

> Franja almuerzo 12:00–15:00 (180 min), λ=6 pedidos/h/comercio, prep=5 min, replan=2 min.

## Notas
- simulator-PlanningDaySimulator runs-20 window-180min lambda-6/h/comercio

## Comparación de algoritmos (pool cooperativo, media sobre N corridas)

Escenario fijo: **B=5 comercios**, **R=2 repartidores**.

| Algoritmo | KM recorridos | T. medio entrega (min) | Espera comercio (min) | Entregas / día |
|-----------|---------------|------------------------|------------------------|----------------|
| FIFO | 106.3 | 57.5 | 40.9 | 38 |
| LOCAL | 94.0 | 25.8 | 15.9 | 54 |
| NEAREST | 106.2 | 56.9 | 40.0 | 37 |
| RANDOM | 106.3 | 46.5 | 29.2 | 36 |
| ROUND_ROBIN | 106.8 | 56.8 | 39.8 | 36 |
| SCORE_FIFO | 107.2 | 57.7 | 40.5 | 36 |

## Modelo cooperativo vs repartidor dedicado por comercio

Comparación con algoritmo **LOCAL**, **mismas semillas** por corrida, **R = B** repartidores y **media sobre 20 corridas**.

*Entregas a tiempo:* pedidos entregados dentro de la franja simulada (12:00–15:00).

| B | Pool dist. (km) | Dedic. dist. (km) | Pool entregas a tiempo | Dedic. entregas a tiempo | Pool espera (min) | Dedic. espera (min) | Pool ocioso (min/rider) | Dedic. ocioso (min/rider) |
|---|-----------------|-------------------|------------------------|--------------------------|-----------------|---------------------|-------------------------|---------------------------|
| 2 | 72.0 | 63.6 | 31 | 31 | 4.1 | 5.6 | 64.3 | 76.1 |
| 3 | 109.4 | 92.1 | 46 | 46 | 3.3 | 5.9 | 62.7 | 79.0 |
| 5 | 203.8 | 166.4 | 85 | 82 | 2.3 | 5.9 | 49.7 | 70.9 |
| 8 | 310.0 | 259.8 | 131 | 128 | 1.3 | 5.3 | 55.6 | 73.5 |

## Detalle completo (algoritmos)

### FIFO

| Métrica | Media | Desvío std |
|---------|-------|------------|
| KM recorridos | 106.261 | 2.561 |
| T. medio entrega | 57.526 | 8.859 |
| Espera comercio | 40.902 | 8.615 |
| Entregas / día | 38 | 2.724 |

### LOCAL

| Métrica | Media | Desvío std |
|---------|-------|------------|
| KM recorridos | 93.989 | 2.955 |
| T. medio entrega | 25.772 | 4.917 |
| Espera comercio | 15.926 | 4.892 |
| Entregas / día | 54 | 4.032 |

### NEAREST

| Métrica | Media | Desvío std |
|---------|-------|------------|
| KM recorridos | 106.179 | 1.952 |
| T. medio entrega | 56.862 | 8.390 |
| Espera comercio | 40.010 | 7.974 |
| Entregas / día | 37 | 4.148 |

### RANDOM

| Métrica | Media | Desvío std |
|---------|-------|------------|
| KM recorridos | 106.309 | 2.586 |
| T. medio entrega | 46.524 | 6.473 |
| Espera comercio | 29.244 | 6.048 |
| Entregas / día | 36 | 3.717 |

### ROUND_ROBIN

| Métrica | Media | Desvío std |
|---------|-------|------------|
| KM recorridos | 106.807 | 2.053 |
| T. medio entrega | 56.791 | 9.144 |
| Espera comercio | 39.756 | 8.296 |
| Entregas / día | 36 | 4.171 |

### SCORE_FIFO

| Métrica | Media | Desvío std |
|---------|-------|------------|
| KM recorridos | 107.171 | 2.893 |
| T. medio entrega | 57.714 | 7.191 |
| Espera comercio | 40.495 | 6.422 |
| Entregas / día | 36 | 4.903 |
