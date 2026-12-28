# Ciudad RGB

Juego de optimización minimalista. Colocas elementos, los unes con líneas de un solo sentido y la gente los recorre en cola. Cuando un grupo funciona, se mide y se convierte en una sola pieza con la que construir algo mayor.

## Las reglas

- **Todo es una cola.** Cabe una persona por baldosa y nadie adelanta ni retrocede.
- **Las líneas mandan.** Son de un solo sentido y no hay otro sitio por donde andar.
- **Solo se decide en las intersecciones.** Cada persona toma la rama que lleva a lo que más falta le hace, descontando distancia y cola. Tras 12 minutos de espera, se rinde y sigue.
- **Unir.** Varios elementos se cierran en un sistema con sus estadísticas. Un sistema puede formar parte de otro.

## Los colores

| Color | Es la media de |
|---|---|
| Rojo, salud | comida, sed, sueño, baño, higiene, forma, curación |
| Verde, felicidad | ocio, compañía, calma, cultura |
| Azul, dinero | ahorro, formación, imagen |

## Las escalas

- **Estancia:** elementos sueltos.
- **Vivienda y servicio:** elementos y estancias. En una vivienda se vive tres días; en un servicio entra gente sin parar.
- **Barrio:** viviendas y servicios unidos por calles de un solo sentido.

## Puesta en marcha

Requiere Node 22.18 o posterior.

```bash
npm install
npm test         # pruebas del motor
npm run check    # tipos
npm run build    # genera dist/index.html, que se abre directamente
npm run bench    # estadísticas de los sistemas de serie
```

## Más información

- [Arquitectura](docs/ARQUITECTURA.md): cómo funciona y cómo añadir contenido.
- [Hoja de ruta](docs/HOJA_DE_RUTA.md): lo que falta.
- `prototipos/`: versiones anteriores. La v3 tenía gente que andaba libremente, turistas, autobuses y metro.
