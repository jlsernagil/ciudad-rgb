# Arquitectura

```
src/data/catalog.ts   Contenido: salas, edificios, complejos, transporte, caminos y ciudadanos
src/data/campaign.ts  Encargos: qué se desbloquea y qué se pide
src/core/plan.ts      Plano: salas de baldosas, formas, puertas y paredes
src/core/home.ts      Vivienda: necesidades, estados, familia y horario
src/core/measure.ts   Medición de diseños y biblioteca inicial
src/core/traffic.ts   Tráfico: carriles, cruces y colas. Común a las tres escalas
src/core/design.ts    Diseños: simulación de visitas, aforo y perfiles
src/core/city.ts      Ciudad: horas, vecinos, turistas, transporte y economía
src/ui/               Editor, dibujo y página
```

`core` no usa el navegador, así que se puede probar y ejecutar en un servidor. `data` no contiene lógica.

## La idea central: módulo cerrado

1. Un **diseño** (`Blueprint`) es una rejilla. En un edificio tiene salas, puertas y elementos; en un complejo, edificios y caminos.
2. `Interior` hace entrar gente sin parar. Cada persona sigue los pasos (`steps`) de su tipo de edificio.
   Las viviendas se miden de otra forma: `Home` hace que la gente viva dentro tres días.
3. Tras 10 rondas se guarda un **perfil** (`Profile`): estancia, aforo, personas por minuto, efecto, producción y reparto del tiempo entre servicio, camino y cola.
4. El nivel superior solo usa el perfil. Para él, un hospital entero es un sitio donde se entra, se está un tiempo y se sale cambiado.

Un complejo es otro diseño cuyas piezas son edificios. Por eso el mecanismo sirve para añadir más niveles. Al cambiar un diseño, `refresh` vuelve a medir todo lo que lo contiene.

El aforo parte de la ley de Little aplicada al cuello de botella. Si con ese aforo el diseño se colapsa, se reduce hasta que aguanta.

## El plano

- Una sala (`Room`) es un rectángulo, una L o una T de baldosas, con giro. Su tipo decide qué elementos admite.
- Un elemento se usa desde su frente, salvo los que son `open`, como la silla. Si el acceso está tapado, no sirve.
- `sizes` define los tamaños de un elemento y `elementOf` devuelve el que toca. Una silla solo sirve pegada a una mesa.
- La rutina de casa está en `EVENING`, `MORNING` y `ROLES`, en `src/core/home.ts`.
- `derive` calcula el suelo libre, que son las líneas de paso, y `walls` las paredes. Solo se cruza de una sala a otra por una puerta.

## Tráfico

- Cada par de celdas vecinas tiene un carril por sentido, que es una cola ordenada: no se adelanta.
- Cabe una persona por celda y sentido. Se espera en la frontera entre celdas.
- Un cruce solo admite a la vez movimientos que no se cortan.
- Las rutas tienen en cuenta las colas y se recalculan cada pocos segundos.
- Si varios se bloquean en círculo, avanzan todos a la vez, sin pisarse.
- Quien queda bloqueado mucho tiempo abandona. En un interior cuenta como fallo; en la ciudad vuelve a casa.

## Añadir contenido

- **Elemento:** una línea en `ELEMENTS`, con su papel (`role`), duración, efecto y, si procede, la necesidad que cubre.
- **Sala:** una línea en `ROOMS`, con los elementos que admite.
- **Edificio o complejo:** una entrada en `KINDS`. En edificios de servicios basta con indicar sus pasos y cuántos elementos de cada sala: el plano inicial se genera solo.
- **Encargo:** una entrada en `TASKS`, con lo que desbloquea y sus objetivos.
- **Ciudadano:** una entrada en `CITIZENS`, con lo que busca y a qué horas, un valor en el tipo `Citizen` y su figura en `src/ui/draw.ts`.

Después, `npm run bench` muestra cómo rinde y `npm test` comprueba que no se colapsa.
