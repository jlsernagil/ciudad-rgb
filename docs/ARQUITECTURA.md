# Arquitectura

```
src/data/needs.ts      Las 14 necesidades y a qué color pertenece cada una
src/data/elements.ts   Catálogo: más de 300 elementos, uno por línea
src/data/base.ts       Sistemas de serie, dibujados con texto
src/data/campaign.ts   Encargos
src/core/plan.ts       Plano: rejilla, líneas, giros y unión de sistemas
src/core/sim.ts        Simulación, decisiones y medición
src/ui/                Editor, dibujo y página
```

`core` no usa el navegador: se puede probar y ejecutar en un servidor.

## Plano

`Plan` guarda los elementos y, por baldosa, una máscara de cuatro bits con las direcciones de salida. Dos o más bits forman una intersección. `link` impide que un tramo vaya en los dos sentidos y `can` obliga a entrar en cada pieza por su entrada y a salir por su salida. `snap` conecta una pieza recién colocada con sus vecinas.

Cada elemento tiene plazas de uso, por las que pasa la línea, y partes que no se pisan. La mesa, por ejemplo, no se pisa nunca.

## Lo que se lleva en la mano

Algunos elementos entregan algo (`give`) que otros necesitan (`req`): la nevera da ingredientes, la cocina los cambia por un plato y la silla lo necesita. El valor de una nevera, para alguien con hambre, es lo que podrá comer después (`chain`, en `sim.ts`).

## Sentidos, cruces y puertas

El motor trabaja con estados: baldosa y sentido con el que se llega (`baldosa * 4 + sentido`). `ways` da las salidas desde un estado; nadie da la vuelta si puede seguir. Una baldosa por la que pasa un tramo de ida y vuelta tiene una plaza por sentido (`Sim.slot`); las demás, una sola. En los cruces de doble sentido se pasa de uno en uno, porque las trayectorias se cortan.

La entrada y la salida del plano (`in`/`inD`, `exit`/`outD`) pueden estar en cualquier punto del borde. Si coinciden (`joined`), es una puerta única, y la pieza se conecta con una línea doble.

Tres ayudas evitan líneas que parecen unidas y no lo están: `tie` une los cabos que quedan delante de una flecha, `follow` orienta la pieza según la línea sobre la que se deja y `homeward` hace doble el tramo de la puerta cuando un anillo vuelve a él. El carril de vuelta de una línea doble atraviesa los elementos sin usarlos (`Node.ret`); los edificios, no.

## Salud y enfermedad

`salud` no se gasta sola: se acerca despacio a la media de comida, vitalidad y higiene. El deporte la sube. Estar enfermo es una condición (`Person.ill`, gravedad de 0 a 100) que la merma mientras dura; aparece más si se descuidan las otras tres y pasa sola en unos días. Los elementos con `cure` quitan gravedad y solo los usan los enfermos.

## Cuánto dura cada cosa

`stay` distingue tres casos: tiempo fijo (inodoro, ducha, comer, un turno de trabajo), hasta quedar satisfecho (`meta`: el sofá, la lectura o el gimnasio, según lo que falte) y hasta que suena el despertador (`Plan.wake`). En casa, quien ya está satisfecho sigue descansando si no hay nada más que hacer ni nadie espera el sitio.

La duración se puede cambiar en cada elemento colocado (`Item.m`). `tune` recalcula el efecto: los primeros minutos rinden más que los últimos, y el dinero va por minuto. Por eso el catálogo no repite un elemento solo para tener una versión rápida; los retirados se convierten con `MERGED`.

## Pasar de largo

Quien no necesita un elemento de su línea lo rodea por el borde (`Person.skip`). En una intersección, las rutas evitan atravesar elementos que no se van a usar, y quien no necesita nada toma la rama más despejada. Una regla «le falta…» es una orden: se usa lo que cubra esa necesidad.

## Decisión

`decide` se llama solo al salir de una baldosa. Con una salida no hay nada que decidir. Con varias, puntúa cada pieza alcanzable: puntos útiles según la necesidad y la hora, menos distancia y cola.

`Plan.rules` guarda los árboles de decisión: por intersección y salida, una condición como `falta:vitalidad`, `lleva:plato`, `hora:noche`, `enfermo`, `libre`, `salir` o `resto`. Si ninguna se cumple, se decide por necesidad.

## Unir

`group` extrae un rectángulo. Tiene que entrar una línea y salir otra. `measure` simula el resultado y guarda un `Profile`: tiempo de paso, aforo, personas por hora y, por necesidad, cuánto cubre y cuánto tarda. El plano exterior solo usa ese perfil. Al cambiar un sistema, `refresh` vuelve a medir todo lo que lo contiene.

En un barrio, cuatro baldosas de edificio equivalen a una.

## Añadir contenido

Un elemento es una línea de texto en `elements.ts`:

```
Silla|1x1|chair|20|5|co75 se20|<plato @mesa
```

Nombre, tamaño, icono, minutos, coste, efectos y extras. Los códigos están explicados al principio del archivo. Después, `npm test` comprueba que el catálogo es coherente.
