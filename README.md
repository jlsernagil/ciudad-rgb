# Ciudad RGB

Simulador de ciudad abstracto y minimalista en tres escalas. Diseñas el interior de un edificio, mides cómo funciona y ese resultado se convierte en un módulo cerrado para el nivel superior.

| Escala | Qué se coloca | Qué se optimiza |
|---|---|---|
| Interior | Salas (triaje, mesas, aulas…) y pasillos | Estancia, colas y aforo |
| Complejo | Edificios ya medidos | El recorrido entre ellos |
| Ciudad | Edificios, complejos, calles y transporte | El día a día de la gente |

## Las personas

El color es su estado: rojo salud, verde felicidad, azul dinero. La forma es su tipo:

- **Círculo:** trabajador.
- **Cuadrado:** estudiante.
- **Triángulo:** militar.
- **Estrella:** turista. Lo ideal es que se vaya sano, feliz y sin dinero: eso sube la reputación.

## Puesta en marcha

Requiere Node 22.18 o posterior.

```bash
npm install
npm test         # pruebas del motor
npm run check    # tipos
npm run build    # genera dist/index.html, que se abre directamente
npm run bench    # tabla con el rendimiento de cada diseño base
```

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md): cómo encajan las piezas y cómo añadir contenido.
- [Hoja de ruta](docs/HOJA_DE_RUTA.md): lo que falta y lo que está por decidir.
- `prototipos/`: las dos versiones anteriores, jugables en el navegador. La v2 tiene las partidas cortas con cartas, tributos y problemas.
