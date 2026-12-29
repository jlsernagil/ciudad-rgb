// Catálogo de elementos. Una línea por elemento:
//   nombre | tamaño | icono | minutos | coste (se le suman 8: nada baja de 10) | efectos | extras
// Tamaño: ancho x alto; con * se puede alargar de 1 a 5. Se usa por la fila de abajo, por donde pasa la línea.
// Efectos: necesidad y puntos por uso. Códigos en CODE. Además, crN quita N puntos de enfermedad.
// Extras: %N va por lotes de N personas · ! quien lo usa se marcha ·
//   <x necesita llevar x · >x entrega x · @mesa tiene que tocar una mesa · # no se pisa · ~ mejora a los elementos cercanos
import type { Need } from './needs.ts';

export interface Element { id: string; name: string; cat: string; w: number; h: number; stretch: boolean; icon: string; t: number; cost: number; eff: Partial<Record<Need, number>>;
  /** Puntos de enfermedad que quita. Solo lo usan los enfermos. */
  cure?: number; req?: string; give?: string; near?: string; solid: boolean; must: boolean;
  /** Plazas: sube gente hasta llenarse, o hasta que pasan `HOLD` minutos, y arrancan todos a la vez. */
  lot?: number;
  /** Quien lo usa se marcha con él. */
  bye?: boolean; aura?: Partial<Record<Need, number>> }
const CODE: Record<string, Need> = { co: 'comida', vi: 'vitalidad', hi: 'higiene', sa: 'salud', oc: 'ocio', cm: 'compania', ca: 'calma', cu: 'cultura', di: 'dinero', ba: 'bano' };
/** Lo que una persona puede llevar en la mano de un elemento a otro. */
export const TOKENS: Record<string, string> = { ingredientes: 'ingredientes', plato: 'un plato', cafe: 'un café', entrada: 'una entrada', receta: 'una receta', turno: 'un turno', cesta: 'una cesta', libro: 'un libro', billete: 'un billete', ropa: 'ropa sucia', llave: 'una llave', embarque: 'la tarjeta de embarque' };
/** Minutos que espera un lote antes de arrancar sin llenarse. */
export const HOLD = 20;

const DATA: Record<string, string> = {
'Dormitorio': `
Cama individual|1x2|bed|480|25|vi100
Cama nido|1x2|bed|480|22|vi90
Litera|1x2|bunk|480|30|vi90
Cama plegable|1x1|bed|480|32|vi75
Hamaca|1x1|sofa|60|10|vi20 ca15
Cuna|1x1|bed|480|15|vi100
Armario|1x1*|wardrobe|4|10|hi22
Vestidor|2x1|wardrobe|6|24|hi38
Cómoda|1x1|shelf|3|8|hi15
Tocador|1x1|mirror|8|14|hi28
Espejo de pie|1x1|mirror|2|6|hi10
Galán de noche|1x1|post|2|4|hi9
Mesilla con lámpara|1x1|lamp|0|6||# ~vi8
Descalzadora|1x1|chair|3|7|hi6 ca6
Escritorio de dormitorio|1x1|desk|45|15|cu20`,
'Baño': `
Inodoro|1x1|toilet|5|15|ba100 hi20
Inodoro japonés|1x1|toilet|6|35|ba100 hi32 ca5
Urinario|1x1|urinal|2|8|ba100
Bidé|1x1|toilet|3|10|hi18
Lavabo|1x1*|sink|3|10|hi22
Ducha|1x1|shower|8|20|hi70
Ducha grande|2x2|shower|8|45|hi75 ca5
Bañera|2x1|bath|22|35|hi80 ca25
Bañera de hidromasaje|2x2|bath|30|90|hi85 ca55 oc10
Secador|1x1|post|4|6|hi12
Botiquín|1x1|shelf|2|8|cr12 sa4
Báscula|1x1|post|1|4|sa3
Toallero caliente|1x1|post|0|8||# ~hi6`,
'Cocina': `
Nevera|1x1|fridge|2|20||>ingredientes
Nevera americana|2x1|fridge|1.5|42||>ingredientes
Despensa|1x1*|shelf|3|12||>ingredientes
Congelador|1x1|fridge|4|14||>ingredientes
Cocina de gas|1x1|stove|22|30||<ingredientes >plato
Vitrocerámica|1x1|stove|18|45||<ingredientes >plato
Horno|1x1|oven|35|28|ca3|<ingredientes >plato
Microondas|1x1|oven|5|18|co-5|<ingredientes >plato
Robot de cocina|1x1|stove|12|70||<ingredientes >plato
Barbacoa|2x1|stove|30|30|oc15 cm10|<ingredientes >plato
Tostadora|1x1|oven|4|9|co18|<ingredientes
Cafetera|1x1|machine|3|16|co6 oc5
Fuente de agua|1x1|sink|1|10|co15
Hervidor|1x1|machine|4|8|co10 ca8
Fregadero|1x1|sink|6|14|hi8
Lavavajillas|1x1|washer|3|26|ca8
Encimera|1x1*|counter|0|8||# ~ca4
Isla de cocina|2x1|counter|0|26||# ~cm6 ~oc4`,
'Comedor': `
Mesa|1x1*|table|0|12||#
Mesa redonda|1x1|round|0|14||# ~cm5
Mesa de cristal|2x1|table|0|28||# ~oc2
Silla|1x1|chair|20|5|co80|<plato @mesa
Silla tapizada|1x1|chair|22|9|co80 ca8|<plato @mesa
Taburete|1x1|stool|12|4|co69|<plato @mesa
Banco corrido|1x1*|bench|18|5|co74 cm8|<plato @mesa
Trona|1x1|chair|25|8|co80|<plato @mesa
Barra de desayuno|1x1*|counter|9|14|co55|<plato
Sillón de comedor|1x1|sofa|28|16|co85 ca15|<plato @mesa
Aparador|2x1|shelf|0|18||# ~oc3
Lámpara de techo|1x1|lamp|0|10||# ~ca6 ~cm4`,
'Salón': `
Sillón|1x1|sofa|45|18|oc25 ca12
Sofá|2x1|sofa|45|32|oc28 ca12 cm5
Sofá largo|3x1|sofa|45|46|oc28 ca12 cm8
Sofá cama|2x1|sofa|45|50|oc22 ca10
Televisión|1x1|tv|0|25||# ~oc18
Pantalla gigante|2x1|tv|0|60||# ~oc30
Consola|1x1|arcade|50|30|oc50 cm6
Librería|1x1*|shelf|3|15||>libro
Butaca de lectura|1x1|sofa|50|22|cu35 ca25 oc15|<libro
Tocadiscos|1x1|machine|0|18||# ~oc8 ~ca8
Chimenea|2x1|fire|0|40||# ~ca16
Piano|2x1|piano|40|65|cu25 oc25 ca10
Guitarra|1x1|post|25|14|oc22 cu8
Mesa de juegos|1x1|round|45|24|oc35 cm30
Puf|1x1|stool|25|8|oc12 ca8
Planta|1x1|tree|0|6||# ~ca6
Acuario|1x1|tank|10|30|ca22
Teléfono|1x1|post|12|8|cm28`,
'Estudio': `
Mesa de trabajo|1x1|desk|60|20|di18 cu4
Mesa elevable|1x1|desk|60|38|di22 sa5
Ordenador|1x1|desk|45|35|di12 cu12 oc5
Pizarra|1x1|board|15|12|cu12
Impresora|1x1|machine|3|14|di3
Archivador|1x1|shelf|4|10|di4
Atril|1x1|post|20|8|cu14
Caballete|1x1|board|40|12|cu25 ca18 oc12
Máquina de coser|1x1|machine|35|20|hi18 oc8
Banco de bricolaje|2x1|bench|50|30|oc20 di8 sa5`,
'Lavandería': `
Cesto de ropa|1x1|post|1|4||>ropa
Lavadora|1x1|washer|6|28|hi36|<ropa
Lavadora industrial|2x1|washer|4|65|hi38|<ropa
Secadora|1x1|washer|4|26|hi10
Tendedero|2x1|rack|8|6|hi12
Tabla de planchar|1x1|bench|14|8|hi25
Centro de planchado|1x1|bench|8|24|hi28
Limpiabotas|1x1|stool|5|10|hi15`,
'Jardín': `
Banco de jardín|2x1|bench|20|10|ca25 cm8
Árbol|1x1|tree|0|8||# ~ca10
Seto|1x1*|tree|0|4||# ~ca3
Fuente|2x2|pool|0|50||# ~ca18 ~oc6
Estanque|2x2|pool|12|40|ca35
Césped|1x1*|grass|10|2|ca8 oc4
Mesa de pícnic|2x1|table|35|18|oc18 cm25
Merendero|1x1|chair|25|8|co70 oc10 cm10|<plato
Columpio|1x1|swing|10|12|oc22
Tobogán|1x2|slide|3|18|oc14 sa3
Arenero|2x2|grass|30|14|oc25 cm12
Huerto urbano|2x1|plant|35|14|ca18 sa8 di4
Invernadero|2x2|plant|40|35|ca20 cu8 di10
Mirador|1x1|post|10|16|ca25 cu5
Piscina|3x2|pool|40|110|oc40 sa18 ca15
Parque de perros|2x1|grass|20|12|cm25 sa6
Quiosco de música|2x2|round|35|45|cu22 oc20 cm10`,
'Gimnasio': `
Cinta de correr|1x2|tread|30|40|sa40 hi-12
Bicicleta estática|1x1|bike|30|28|sa32 hi-8
Elíptica|1x1|bike|25|34|sa32 hi-8
Remo|1x2|tread|20|36|sa38 hi-12
Banco de pesas|1x2|bench|20|26|sa34 hi-8
Rack de mancuernas|2x1|rack|15|24|sa22 hi-5
Saco de boxeo|1x1|post|15|18|sa26 ca12 hi-8
Esterilla|1x1|mat|25|5|sa14 ca28
Espalderas|1x1|rack|12|12|sa16
Escaladora|1x1|tread|20|30|sa36 hi-10
Pista de pádel|3x2|court|60|95|sa50 oc35 cm30 hi-20
Mesa de pimpón|2x1|table|30|20|sa18 oc25 cm18
Rocódromo|2x1|rack|35|45|sa42 oc22 hi-8
Sauna|2x1|bath|20|50|ca40 hi10
Baño turco|2x1|bath|20|48|ca35 hi18
Taquilla de vestuario|1x1|wardrobe|3|8|hi5`,
'Consulta': `
Mostrador de citas|1x1*|desk|3|12||>turno
Silla de espera|1x1*|chair|2|4|ca-2
Triaje|1x1|desk|5|18|cr10 sa3|>turno
Consulta general|1x1|desk|14|35|cr45 sa14 ca5 di-8|<turno >receta
Pediatra|1x1|desk|15|38|cr50 sa15 ca8 di-8|<turno >receta
Dentista|1x1|dentist|25|55|cr35 sa10 hi8 di-15|<turno
Óptica|1x1|desk|18|32|cr20 sa6 oc9 di-12
Fisioterapia|1x2|bed|35|40|cr35 sa30 ca15 di-12|<turno
Psicología|1x1|sofa|45|35|ca60 cm15 di-15|<turno
Análisis de sangre|1x1|chair|5|20|cr18 sa5|<turno
Vacunación|1x1|chair|4|16|cr25 sa8|<turno
Nutrición|1x1|desk|20|26|cr18 sa19 di-8|<turno
Podología|1x1|chair|20|24|cr15 sa14 di-8`,
'Hospital': `
Cama de hospital|1x2|bed|180|45|cr90 sa27 vi35
Camilla|1x2|bed|25|18|cr25 sa8
Box de observación|1x2|bed|60|38|cr55 sa16
Radiografía|1x1|machine|8|60|cr22 sa7|<turno
Escáner|2x1|scanner|18|130|cr45 sa14|<turno
Resonancia|2x2|scanner|30|200|cr60 sa18|<turno
Quirófano|2x2|bed|90|260|cr100 sa30|<turno
UCI|1x2|bed|240|160|cr100 sa30 vi40
Rehabilitación|2x1|rack|40|50|cr40 sa32
Farmacia|1x1*|counter|4|22|cr45 sa14 di-6|<receta
Máquina de medicinas|1x1|machine|2|40|cr40 sa12 di-8|<receta
Diálisis|1x1|chair|120|90|cr70 sa21
Oxígeno|1x1|post|15|18|cr20 sa6
Donación de sangre|1x1|chair|15|15|cm20 ca12`,
'Restaurante': `
Barra de pedidos|1x1*|counter|3|16|di-8|>plato
Kiosco digital|1x1|machine|2.5|26|di-7|>plato
Bufé|3x1|counter|5|45|di-10|>plato
Mesa de restaurante|1x1*|table|0|16||# ~cm4
Silla de restaurante|1x1|chair|25|7|co93 oc8|<plato @mesa
Reservado|2x1|sofa|45|40|co98 oc18 cm25 di-5|<plato
Mesa alta|1x1|round|12|10|co76 cm8|<plato
Terraza|2x1|table|35|22|co93 oc15 ca12|<plato
Máquina de vending|1x1|machine|2|24|co38 di-5
Puesto de helados|1x1|counter|3|18|co12 oc18 di-4
Horno de pizza|1x1|fire|8|38|di-7|>plato
Barra de sushi|2x1|counter|18|55|co80 oc15 di-14
Food truck|2x1|truck|6|48|co69 di-7`,
'Bar': `
Barra de café|1x1*|counter|2.5|18|di-3|>cafe
Taburete de barra|1x1|stool|9|5|co11 oc8 cm8|<cafe
Mesa de café|1x1|round|20|9|co12 oc12 cm18|<cafe
Sofá de cafetería|2x1|sofa|30|24|co12 oc15 cm20 ca12|<cafe
Grifo de cerveza|1x1|machine|12|26|co8 oc18 cm18 di-6
Coctelería|1x1|counter|20|38|co6 oc30 cm22 di-12
Futbolín|2x1|table|12|22|oc25 cm18
Billar|2x1|table|30|38|oc30 cm20 di-4
Diana|1x1|post|10|10|oc18 cm8
Karaoke|1x1|arcade|8|30|oc28 cm22
Pista de baile|2x2|court|30|40|oc35 cm30 sa12
Cabina de música|1x1|machine|0|28||# ~oc14 ~cm6`,
'Tienda': `
Cestas|1x1|post|.5|4||>cesta
Estantería de comida|1x1*|shelf|3|10|co10|<cesta >cesta
Frutería|1x1|plant|3|12|co15 sa4|<cesta >cesta
Caja|1x1|counter|4|18|co35 di-10|<cesta
Autocobro|1x1|machine|3|26|co35 di-10|<cesta
Percheros|2x1|rack|8|16|oc20
Probador|1x1|wardrobe|9|18|oc22 di-10
Zapatería|1x1|stool|10|18|oc20 di-12
Joyería|1x1|counter|12|60|oc30 di-25
Peluquería|1x1|dentist|30|28|hi40 ca10 di-12
Barbería|1x1|dentist|18|24|hi32 di-9
Uñas|1x1|desk|25|20|hi22 ca12 di-10
Floristería|1x1|plant|5|16|ca18 di-5
Librería de barrio|1x1|shelf|8|18|cu18 di-6|>libro
Juguetería|1x1|shelf|10|20|oc25 di-8
Escaparate|2x1|shelf|0|14||# ~oc8`,
'Oficina': `
Recepción de oficina|1x1|desk|1|12|
Torno de fichar|1x1|gate|.5|10|
Escritorio|1x1|desk|120|22|di35 ca-8
Escritorio con ordenador|1x1|desk|120|36|di45 ca-10
Despacho|2x2|desk|120|80|di65 oc4 ca-6
Mesa de cotrabajo|1x1*|table|120|18|di34 cm12 ca-6
Sala de reuniones|3x2|table|60|60|di20 cm15 ca-10
Cabina de llamadas|1x1|post|20|20|di9 cm8
Fotocopiadora|1x1|machine|4|18|di3
Centralita|1x1|desk|120|24|di32 cm8 ca-12
Servidor|1x1|rack|0|45||# ~di6
Zona de descanso|2x1|sofa|15|26|ca22 cm12
Futbolín de oficina|2x1|table|12|22|oc22 cm16`,
'Taller': `
Banco de trabajo|1x1|bench|120|18|di38 sa4 ca-6 hi-10
Torno|1x1|machine|120|42|di50 ca-10 hi-14
Fresadora|1x1|machine|120|48|di52 ca-10 hi-14
Soldadura|1x1|fire|90|34|di42 sa-5 hi-14
Cadena de montaje|1x1*|counter|60|24|di24 ca-8 hi-6
Prensa|2x1|machine|90|60|di55 ca-12 hi-12
Pintura|2x1|board|75|40|di36 sa-4 hi-16
Carpintería|2x1|bench|120|38|di42 cu5 sa6 hi-12
Impresora 3D|1x1|machine|40|45|di20 cu6
Robot industrial|1x1|machine|0|120||# ~di14
Almacén|1x1*|shelf|15|10|di7 sa5
Carretilla|1x1|truck|30|30|di14
Control de calidad|1x1|desk|60|26|di22 ca-4`,
'Escuela': `
Pupitre|1x1|desk|50|8|cu34 ca-4
Pupitre doble|2x1|desk|50|14|cu32 cm10 ca-3
Mesa de laboratorio|2x1|table|50|38|cu46
Aula de música|1x1|piano|45|30|cu38 oc10
Aula de arte|1x1|board|45|22|cu36 ca10
Aula de informática|1x1|desk|50|34|cu38 ca-4
Patio|3x2|court|30|30|sa15 oc25 cm30
Tutoría|1x1|desk|15|14|cu12 ca10
Guardería|2x2|mat|120|40|oc20 cm25 cu10
Autoescuela|2x1|truck|45|40|cu30 di-10
Curso de idiomas|1x1|chair|60|20|cu32 cm10 di-6
Examen|1x1|desk|60|12|cu45 ca-18
Conferencia|1x1|chair|60|14|cu40`,
'Biblioteca': `
Préstamo|1x1|desk|2|12||>libro
Estante de libros|1x1*|shelf|4|10||>libro
Mesa de lectura|1x1|desk|60|14|cu50 ca18|<libro
Sillón de lectura|1x1|sofa|50|20|cu38 ca28|<libro
Cabina de estudio|1x1|desk|75|28|cu38 ca8
Hemeroteca|1x1|shelf|25|16|cu22
Ordenador público|1x1|desk|30|26|cu18 oc8
Cuentacuentos|2x2|mat|35|24|cu24 oc18 cm18
Archivo histórico|2x1|shelf|45|30|cu40`,
'Espectáculo': `
Taquilla|1x1|counter|2|12|di-8|>entrada
Taquilla automática|1x1|machine|1|26|di-8|>entrada
Control de entradas|1x1|gate|.5|10|
Butaca de cine|1x1|sofa|110|12|oc65 cu12 ca8|<entrada
Butaca doble|2x1|sofa|110|26|oc65 cu12 cm15|<entrada
Palco|2x1|sofa|110|48|oc80 cu22 di-10|<entrada
Asiento de teatro|1x1|chair|100|14|cu45 oc40|<entrada
Grada de concierto|1x1*|bench|90|10|oc60 cm25 cu10|<entrada
Pantalla de cine|3x1|tv|0|70||# ~oc10
Escenario|3x2|round|0|90||# ~cu10 ~oc8
Palomitas|1x1|machine|2|18|co15 oc10 di-5
Sala de museo|2x2|board|25|45|cu45 ca10
Escultura|1x1|post|6|25|cu14
Cuadro|1x1|board|4|18|cu10
Planetario|3x3|round|45|150|cu55 oc30|<entrada`,
'Atracciones': `
Tiovivo|2x2|round|6|60|oc26 ca4|<entrada %12
Noria|3x3|wheel|12|140|oc38 ca12|<entrada %20
Montaña rusa|3x2|coaster|4|200|oc55 ca-8|<entrada %12
Coches de choque|3x2|court|6|90|oc36 cm14|<entrada %10
Casa del terror|2x2|gate|8|80|oc40 ca-10|<entrada %6
Barca|2x1|pool|10|55|oc28 ca14|<entrada %6
Caída libre|1x1|post|3|95|oc45 ca-10|<entrada %8
Tiro al blanco|1x1|post|4|16|oc18 di-3
Pesca de patos|1x1|tank|5|14|oc15 di-2
Máquina recreativa|1x1|arcade|8|22|oc24 di-3
Laberinto|3x3|gate|15|50|oc30 sa5
Minigolf|3x2|grass|30|55|oc35 cm20 sa6
Algodón de azúcar|1x1|machine|3|12|co10 oc12 di-3
Fotomatón|1x1|wardrobe|3|18|oc14 cm10 di-3`,
'Hotel': `
Recepción de hotel|1x1*|counter|5|18|di-12|>llave
Autoservicio de llaves|1x1|machine|2|32|di-12|>llave
Habitación sencilla|1x2|bed|480|40|vi100 ca8|<llave
Habitación doble|2x2|double|480|75|vi100 ca15|<llave
Suite|3x2|double|480|160|vi100 ca40 hi8 di-15|<llave
Cápsula|1x1|bunk|480|28|vi80|<llave
Minibar|1x1|fridge|3|14|co10 oc6 di-6
Consigna|1x1|shelf|3|10|ca6
Masaje|1x2|bed|45|42|ca60 sa8 di-15
Jacuzzi|2x2|bath|30|85|ca50 oc15 hi12
Desayuno de hotel|1x1|chair|20|16|co83
Lavandería de hotel|1x1|washer|4|24|hi22 di-6`,
'Estación': `
Máquina de billetes|1x1|machine|2|20|di-4|>billete
Ventanilla|1x1|counter|4|14|di-4|>billete
Torno de acceso|1x1|gate|.5|14|
Banco de andén|2x1|bench|6|10|ca4
Andén|1x1*|platform|8|20|oc2|<billete
Puerta de embarque|1x1|gate|1.5|30||<billete >embarque
Tren|4x1|truck|15|180|oc12 cu18 di-8|<billete %24 !
Autobús|2x1|truck|12|70|oc10 cu8 di-4|%16 !
Metro|3x1|truck|8|140|oc9 cu8 di-3|<billete %30 !
Avión|4x3|plane|12|400|oc25 cu35 di-25|<embarque %40 !
Facturación|1x1|desk|4|22||<billete >billete
Arco de seguridad|1x1|gate|3|32|ca-6
Escáner de equipaje|2x1|scanner|3|50|ca-4
Cinta de maletas|3x1|counter|9|45|ca-2
Parada de bus|1x1|platform|7|14|di-2
Parada de taxi|1x1|platform|3|16|di-9 ca4
Boca de metro|1x1|gate|5|60|di-3
Aparcabicis|2x1|bike|2|8|sa6
Panel de salidas|1x1|tv|0|18||# ~ca5`,
'Cuartel': `
Garita|1x1|gate|1|14|
Pista americana|3x1|rack|25|45|sa42 ca8 hi-15
Campo de tiro|1x2|post|20|36|cu18 sa4
Instrucción|2x2|court|45|30|sa25 cu15 cm12
Litera militar|1x2|bunk|480|18|vi88
Rancho|1x1*|bench|12|8|co80|<plato
Armería|1x1|shelf|4|28|oc3
Sala de mando|2x2|board|60|70|cu25 di25
Simulador|2x1|arcade|35|85|cu40 oc12
Enfermería de campaña|1x2|bed|40|34|cr50 sa15`,
'Campo': `
Bancal|1x1*|plant|90|10|di24 sa10 hi-10 ca8
Frutal|1x1|tree|30|14|di10 co10 ca8
Gallinero|2x1|rack|25|22|di12 ca4
Establo|2x2|rack|60|50|di28 sa8 hi-14
Colmena|1x1|post|20|16|di10 cu4
Tractor|2x1|truck|60|75|di34 sa2
Molino|2x2|wheel|45|90|di30 cu6
Pozo|1x1|sink|3|16|co12
Mercado de campo|2x1|counter|40|28|di18 cm15
Bodega|2x2|shelf|50|65|di28 oc10`,
'Servicios': `
Contenedor|1x1|post|1|4|hi4
Buzón|1x1|post|1|4|cm8
Cajero|1x1|machine|2|24|ca6
Oficina de correos|1x1|counter|7|18|cm10 di-2
Ayuntamiento|2x2|desk|25|80|ca15 cu5
Comisaría|2x1|desk|20|55|ca25
Parque de bomberos|3x2|truck|0|140||# ~ca14
Baño público|1x1|toilet|4|16|ba100 hi12
Fuente pública|1x1|sink|1|8|co14
Centro social|2x2|round|45|45|cm45 oc15
Guardarropa|1x1|wardrobe|2|10|oc5
Reparto de turnos|1x1|machine|.5|10||>turno`
};
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const eff = (s: string) => Object.fromEntries(s.split(' ').filter(e => e && !e.startsWith('cr')).map(e => [CODE[e.slice(0, 2)], +e.slice(2)])) as Element['eff'];
export const ELEMENTS: Record<string, Element> = {};
for (const [cat, rows] of Object.entries(DATA)) for (const line of rows.trim().split('\n')) {
  const [name, size, icon, t, cost, fx = '', ex = ''] = line.split('|'), [w, h] = size.replace('*', '').split('x').map(Number), x = ex.split(' ').filter(Boolean), find = (c: string) => x.find(e => e[0] === c)?.slice(1), aura = x.filter(e => e[0] === '~').map(e => e.slice(1)).join(' ');
  const e = eff(fx), id = slug(name), seats = +(find('%') || 0);
  // Trabajar cansa: gasta vitalidad, algo de salud y las ganas de divertirse, en proporción al tiempo. La compra cuesta dinero
  if (['Oficina', 'Taller', 'Campo'].includes(cat) && +t >= 30 && (e.dinero || 0) >= 14) { e.salud = -Math.max(1, Math.round(+t / 30)); e.vitalidad ??= -Math.round(+t / 15); e.ocio = -Math.max(2, Math.round(+t / 20)); e.calma = Math.min(e.calma ?? 0, -Math.round(+t / 20)); }
  if (find('>') === 'ingredientes') e.dinero = -3;
  const cure = +(fx.match(/\bcr(\d+)/)?.[1] || 0); if (ELEMENTS[id]) throw new Error('Elemento repetido: ' + name);
  // Sin nada bueno que ofrecer, es un paso obligado: quien pasa por él tiene que parar
  const solid = x.includes('#'), must = !solid && !find('>') && !Object.values(e).some(v => v! > 0);
  ELEMENTS[id] = { id, name, cat, w, h, stretch: size.endsWith('*'), icon, t: +t, cost: +cost + 8, eff: e, ...(cure ? { cure } : {}), req: find('<'), give: find('>'), near: find('@'), solid, must, ...(seats ? { lot: seats } : {}), ...(x.includes('!') ? { bye: true } : {}), ...(aura ? { aura: eff(aura) } : {}) };
}
/** Cuánto se queda alguien: tiempo fijo, hasta cubrir la necesidad o hasta que suene el despertador. */
export type Stay = 'fijo' | 'meta' | 'despertador';
export const mainNeed = (e: Element) => (Object.entries(e.eff) as [Need, number][]).sort((a, b) => b[1] - a[1])[0]?.[0];
export function stay(x: Element): Stay { const e = ELEMENTS[x.id], k = mainNeed(e); return (e.eff.vitalidad || 0) >= 75 ? 'despertador' : e.t >= 15 && k && !e.cure && !['comida', 'dinero', 'vitalidad'].includes(k) && !e.lot && !(e.req === 'entrada') ? 'meta' : 'fijo'; }
/** Elementos retirados porque eran otro con distinta duración: a cuál pasan y con cuántos minutos. */
export const MERGED: Record<string, [string, number?]> = { 'plato-de-ducha': ['ducha'], 'ducha-rapida': ['ducha', 4], 'lavabo-rapido': ['lavabo', 2], 'consulta-de-urgencias': ['consulta-general', 10], 'caja-rapida': ['barra-de-pedidos'] };
/** ¿Tiene sentido elegir cuánto dura? No en máquinas sin efecto propio, funciones con entrada ni camas. */
export const tunable = (e: Element) => !e.solid && !e.lot && e.t >= 2 && e.req !== 'entrada' && (e.eff.vitalidad || 0) < 75 && Object.values(e.eff).some(v => v! > 0);
const STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480];
/** Duraciones entre las que se puede elegir: de la cuarta parte al triple de la normal. */
export const times = (e: Element) => [...new Set([...STEPS.filter(m => m >= e.t / 4 && m <= e.t * 3), e.t])].sort((a, b) => a - b);
const tuned = new Map<string, Element>(), K = 1.5;
/** El mismo elemento con otra duración. Los primeros minutos rinden más que los últimos; el sueldo y los costes van por minuto. */
export function tune(e: Element, m?: number): Element {
  if (!m || m === e.t || !tunable(e)) return e; const key = `${e.id}:${m}`; let q = tuned.get(key); if (q) return q; const r = m / e.t, curve = (1 - Math.exp(-K * r)) / (1 - Math.exp(-K));
  q = { ...e, t: m, ...(e.cure ? { cure: Math.min(100, Math.round(e.cure * curve)) } : {}), eff: Object.fromEntries(Object.entries(e.eff).map(([k, v]) => [k, v < 0 || k === 'dinero' ? Math.min(100, Math.round(v * r)) : Math.min(100, Math.round(v * curve))])) }; tuned.set(key, q); return q;
}
/** Hasta qué nivel llega un elemento: sin lavarse entero, la higiene no pasa de 75. */
export const top = (e: Element, k: Need) => k === 'higiene' && (ELEMENTS[e.id].eff.higiene || 0) < 50 ? 75 : 100;
/** Nivel por debajo del cual apetece: nadie se ducha si ya está limpio. */
export const below = (e: Element, k: Need) => k === 'comida' ? 68 : k === 'bano' ? 60 : k === 'higiene' && top(e, k) === 100 && (e.eff.higiene || 0) > 0 && mainNeed(ELEMENTS[e.id]) === 'higiene' ? 55 : top(e, k) - 8;
/** Minutos en palabras: 5 min, 1 h 30 min, 8 h. */
export const span = (m: number) => m < 1 ? `${Math.round(m * 60)} s` : m < 60 ? `${Math.round(m)} min` : `${Math.floor(Math.round(m) / 60)} h${Math.round(m) % 60 ? ` ${Math.round(m) % 60} min` : ''}`;
export const CATEGORIES = Object.keys(DATA);
export const isTable = (id: string) => ['mesa', 'mesa-redonda', 'mesa-de-cristal', 'mesa-de-restaurante'].includes(id);
