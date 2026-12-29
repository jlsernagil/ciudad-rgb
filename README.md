# Ciudad RGB

Juego de optimización minimalista. Colocas elementos, los unes con líneas de uno o dos sentidos y la gente los recorre en cola. Cuando un grupo funciona, se mide y se convierte en una sola pieza con la que construir algo mayor.

## Las reglas

- **Todo es una cola.** Cabe una persona por baldosa y nadie adelanta ni retrocede.
- **Las líneas mandan.** Van en un sentido o, si son dobles, de ida y vuelta. No hay otro sitio por donde andar.
- **Solo se decide en las intersecciones.** Cada persona toma la rama que lleva a lo que más falta le hace, descontando distancia y cola. Tras 12 minutos de espera, se rinde y sigue. Tocando la intersección se puede escribir un árbol de decisión propio: «si es de noche», «si le falta sueño», «si lleva un plato», «el resto».
- **Cada elemento tiene una entrada y una salida.** Si la salida de uno queda frente a la entrada de otro, se conectan solos.
- **Unir.** Varios elementos se cierran en un sistema con sus estadísticas. Un sistema puede formar parte de otro.

## Manejo

| Acción | Ratón y teclado | Móvil |
|---|---|---|
| Colocar | Elegir y hacer clic | Elegir y Colocar |
| Mover | Arrastrar el elemento | Igual |
| Trazar | Arrastrar desde una salida o una baldosa libre | Herramienta Línea, o desde una salida |
| Quitar | Botón derecho, Mayús y arrastrar, o Supr | Herramienta Borrar |
| Girar | Rueda sobre el elemento, Q o E | Botón Girar |
| Acercar | Rueda sobre el fondo | Dos dedos |
| Soltar, deshacer, pausar | Esc, Ctrl+Z, espacio | Botones |

## Los colores

| Color | Es la media de |
|---|---|
| Rojo, salud | comida, vitalidad, higiene, salud |
| Verde, felicidad | ocio, compañía, calma, cultura |
| Azul, dinero | dinero |

## Las escalas

- **Estancia:** elementos sueltos.
- **Vivienda y servicio:** elementos y estancias. En una vivienda se vive tres días; en un servicio entra gente sin parar.
- **Barrio:** viviendas y servicios unidos por calles de uno o dos sentidos.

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
- [Escala](docs/ESCALA.md): cómo se pasa de una habitación a un planeta sin que cueste más simularlo.
- [Hoja de ruta](docs/HOJA_DE_RUTA.md): lo que falta.
- `prototipos/`: versiones anteriores. La v3 tenía gente que andaba libremente, turistas, autobuses y metro.
