# FC Sudamerican1

Videojuego de fútbol 3D original, hecho desde cero con HTML, CSS y JavaScript
sobre **WebGL2** (motor de render propio, sin dependencias en tiempo de
ejecución). Equipos, jugadores, escudos, equipaciones, música, efectos y
comentarios son originales y se generan por código.

## Cómo jugar

- **Lo más rápido:** abre `dist/index.html` con doble clic en Chrome, Edge o
  Firefox. Es un único archivo autocontenido.
- **En desarrollo:** sirve la carpeta con cualquier servidor estático
  (`python3 -m http.server`) y abre `index.html`, que carga los módulos de `src/`.

Flujo: MENÚ → JUGAR PARTIDO → equipos → formación y táctica → dificultad →
estadio 3D → partido completo con descanso y resumen final.

### Controles

| Con balón | | Sin balón | |
|---|---|---|---|
| `W A S D` | Moverse | `Q` | Cambiar de jugador |
| `SHIFT` | Sprint | `ESPACIO` | Entrada |
| `ESPACIO` | Pase (mantener = más fuerte) | `E` | Entrada deslizante |
| `ALT` o `V` | Pase al hueco | `R` | Despeje |
| `R` | Pase elevado / centro | `C` | Contención |
| `E` | Disparo (mantener = más potencia y altura) | `ALT` o `V` | Presión de un compañero |
| `G` | Disparo potente | `B` | Disparo de exterior |
| `C` + `E` | Disparo colocado | `ESC` | Pausa |
| `F` | Vaselina | | |
| `C` | Proteger el balón | | |
| `X` | Regate (recorte) | | |
| `Z` | Habilidad contextual: bicicleta, elástico o salida explosiva | | |

En los saques se apunta con `W A S D`: `ESPACIO` saca en corto, `R` en largo o
centra, `E` tira a puerta en faltas y penaltis. Si pulsas pase, tiro o elevado
antes de que te llegue el balón, la acción se ejecuta de primeras (o de cabeza).

La locomoción usa aceleración progresiva, frenado según la dirección, transición
entre carrera y sprint, consumo de resistencia y una cadencia de zancada
adaptada a la velocidad. Las formaciones disponibles incluyen 4-2-2-2,
3-4-1-2, 5-4-1 y 4-4-1-1 además de las configuraciones originales. La cancha
incluye franjas de corte más finas, textura de césped, zonas de desgaste,
marcas reglamentarias reforzadas y detalles de estadio como gradas, paneles,
banquillos, redes y videomarcadores.

Los goles incluyen una presentación visual renovada con confeti procedural,
animaciones variadas del goleador y celebraciones distintas de sus compañeros.
La interfaz usa una identidad nocturna violeta con acentos dorados y turquesa,
separada de la paleta verde original del proyecto.

## Estructura

```
src/
  core/      Game (bucle y orquestación), Input, SaveSystem, Config, EventBus, MathUtils
  data/      TeamsData (40 clubes sudamericanos, 18 jugadores cada uno), Formations
  match/     Match (estados), MatchRules, Ball, Physics, Player, PlayerAI, Team,
             TeamAI, Goalkeeper, Referee, Actions, Tactics, Replay, UserControl
  render/    GL (motor WebGL2), Mat4, Geo, Stadium, PlayerModel, MatchView,
             Camera, Textures, Crests, MenuScene
  audio/     Audio (ambiente, efectos, música), Commentary
  ui/        UI (menús), HUD
css/         style.css
tools/       build.mjs y bancos de pruebas
```

La simulación (`src/match`) no depende del render: se puede ejecutar sin
gráficos, y así se prueba. La vista dibuja «fotogramas» de simulación, lo que
permite reutilizarla tal cual para las repeticiones.

## Compilar y probar

```
node tools/build.mjs          # genera dist/index.html (necesita esbuild)
node tools/simtest.mjs --n=6  # partidos completos IA contra IA, con estadísticas
node tools/gameplay-regression.mjs # trayectorias de pase/tiro y objetivos de carrera
node tools/fuzz.mjs 8         # partidos con un usuario que pulsa teclas al azar
node tools/scenarios.mjs      # penaltis, faltas directas y córners forzados
node tools/botuser.mjs --n=4  # usuario automático para comprobar los controles
```

## Qué incluye esta versión

Estadio 3D de día y de noche con público, banquillos, túnel, vallas y
videomarcador; 22 jugadores articulados con dorsal, árbitro y asistentes; balón
con física propia (bote, rodadura, efecto, postes, red); pases raso, al hueco y
elevado, centros, disparos (raso, media altura, alto, colocado, potente,
vaselina), control, protección, regate, cabezazos, entradas, despejes; IA de
equipo con formaciones, tácticas y cinco dificultades; porteros; saques de
centro, banda, puerta, córners, faltas con barrera, penaltis, tarjetas y fuera
de juego; celebraciones, repeticiones desde varias cámaras, comentarista y
guardado local de ajustes, tácticas e historial. La dificultad ofrece cinco
niveles, incluido **IMPOSIBLE**, con un rival especialmente preciso y agresivo.

## Multijugador online

Desde el menú principal entra en **MULTIJUGADOR ONLINE**. Un jugador crea un
lobby con nombre y el juego le asigna un número de sala corto de 6 dígitos;
comparte ambos datos y el segundo selecciona **UNIRSE A UNA SALA** e introduce
el número. La conexión usa PeerJS directamente
entre navegadores: el anfitrión ejecuta la simulación autoritativa y el
invitado envía sus controles y recibe snapshots del partido. Para cargar
módulos ES y establecer conexiones WebRTC se debe abrir mediante un servidor
local (`python -m http.server`) o un sitio servido por HTTPS; no se recomienda
abrir el HTML con `file://`.

## Pendiente

- Sustituciones (los 7 suplentes existen en los datos, pero aún no se pueden cambiar).
- Prórroga y tanda de penaltis, ley de la ventaja y lesiones.
- Animaciones por captura de movimiento y modelos más detallados.

El **Modo Carrera de Jugador** incluye creación y personalización del futbolista,
entrenamientos interactivos, progresión, objetivos individuales por partido,
contratos, mercado, copas, selección, eventos narrativos y legado.

### Identidad y clubes

El juego se presenta como **FC Sudamerican1** y ofrece 5 clubes genéricos por
Chile, Argentina, Perú, Colombia, Paraguay, Uruguay, Brasil y Venezuela. Los
escudos, nombres y equipaciones son generados por código para mantener una
identidad propia, sin usar marcas registradas ni recursos externos.

### Controles personalizables

En **Ajustes → Ver controles**, pulsa una acción y luego la tecla que quieras
asignar. El cambio se guarda en el almacenamiento local del navegador y se
puede revertir con **Restaurar predeterminados**.
### Ambientes de estadio

Antes de iniciar un partido se puede elegir el ambiente del estadio: **día,
despejado, soleado, tarde, noche, lluvia o nieve**. Cada opción cambia la
iluminación, el cielo, la niebla y el color ambiental; lluvia y nieve además
muestran precipitación en la escena. La elección se guarda para el siguiente
partido y las partidas antiguas que usaban el ajuste de noche siguen siendo
compatibles.
