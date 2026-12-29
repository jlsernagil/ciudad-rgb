# Cómo escala el juego

La regla: **ningún nivel mira más de un nivel hacia abajo.** Todo lo que un sistema necesita saber de sus piezas está en su ficha (`Profile`).

## Tres ideas

1. **Ficha.** Al medir un plano se resume: habitantes, plazas libres, qué ofrece y cuánto se tarda, niveles medios, coste, elementos, camas para turistas, pieza más ocupada. Desde fuera es una caja con puertas.
2. **Figuras con peso.** Cada nivel simula como mucho unas 150 figuras (`AGENTS`). En un barrio cada una es una persona; en un planeta, miles (`Person.w`). El coste de simular no depende de la población.
3. **Medir solo lo que se mira.** Cambiar una pieza marca como pendientes las zonas que la contienen. Se vuelven a medir al abrirlas (`renew`), de abajo arriba.

Los puntitos del interior de una pieza son una grabación de su propia simulación (`src/ui/film.ts`): una por diseño, compartida por todas sus copias.

## Para que las cifras no se deformen al anidar

- **Los niveles parten de la ficha.** Quien vive en una zona ya medida tiende a la media de su zona; salir solo suma. Sin esto, la higiene bajaba en cada nivel hasta llegar a 1.
- **Solo se ofrece lo que sobra.** Las plazas que ya usan los vecinos no se ofrecen hacia fuera. Sin esto, un puesto de trabajo se contaba en cada nivel.
- **Una zona llena no hace cola.** Se deja de elegir y, si se llega a ella, rinde menos.

## Medidas de referencia

Planos de serie, con un núcleo del entorno de desarrollo:

| Plano | Habitantes | Elementos | Medirlo |
|---|---|---|---|
| Barrio residencial | 36 | 218 | 0,5 s |
| Ciudad | 180 | 1.834 | 1,7 s |
| País | 14.580 | 148.554 | 1,3 s |
| Planeta | 1.180.980 | 12 millones | 0,6 s |

## Límites conocidos

- Es una aproximación. Con figuras de mucho peso, un edificio pequeño atiende al grupo por turnos.
- La mezcla de personas se resume en medias: no se guarda cuántos están muy mal y cuántos muy bien.
- Se mide de lunes a miércoles; el fin de semana se ve, pero no entra en la ficha.

## Cómo se amplía

- **Elemento básico:** una línea en `src/data/elements.ts`.
- **Tipo de ciudadano:** una fila en `src/data/citizens.ts`.
- **Escala:** un nombre más en `SCALES`.
- **Sistema de serie:** una entrada en `src/data/base.ts`; `blocks` monta manzanas.
