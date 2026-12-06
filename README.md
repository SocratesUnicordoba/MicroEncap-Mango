# MicroEncap Mango v1.1

Simulador web del secado por atomización y la microencapsulación de jugo de mango (variedad Magdalena river) con maltodextrina y material vegetal pulverizado: toronjil (*Melissa officinalis*), hierbabuena (*Mentha spicata*) o cúrcuma (*Curcuma longa*).

Es la versión web del modelo integrado de partícula única v7.4, escrito originalmente en MATLAB®. Funciona en cualquier navegador y no requiere instalación ni servidor.

**Versión en línea:** https://socratesunicordoba.github.io/MicroEncap-Mango/

**Universidad de Córdoba · Montería, Colombia · 2026**

## Cambios en la versión 1.1

- Nueva pestaña **Simulación visual**, conducida por el resultado del modelo:
  - línea de proceso completa en movimiento: jugo y maltodextrina, tanque de mezcla, bomba, secador por atomización con ventana, aire caliente y aire húmedo, ciclón, frasco de polvo y lupa sobre las partículas;
  - la gota representativa al microscopio: encogimiento, formación de la pared de maltodextrina, arrugas y vista en corte;
  - calor que entra a la gota (Q = h·A·(T aire − T gota)), vapor de agua que sale, velocidad gota–aire y Re, diámetro con calibre, agua que queda en la gota y reparto del calor entre evaporar y calentar;
  - polvo final como se vería en un microscopio electrónico de barrido (SEM simulado);
  - línea de tiempo con las fases del secado, reproducción, pausa y velocidad;
  - rendimiento teórico del lote: con una cantidad inicial de mezcla (kg, g o L) calcula el polvo que sale, el rendimiento sobre sólidos y sobre la mezcla, a dónde va cada kilogramo (agua evaporada, pared de la cámara, escape del ciclón, polvo) y cuánto pesar de cada ingrediente; las masas de entrada y salida se ven dentro del vaso de jugo, la tolva de maltodextrina, el tanque de mezcla y el frasco de polvo.
- La versión del programa que aparece en el reporte y en el .csv de la evaluación pasa a 1.1.

## Autores

- Guillermo Segundo Arrázola Paternina Ph. D.
- Daniel José Salas Álvarez M. Sc.
- Pierre Augusto Peña Salgado M. Sc.

## Qué hace

A partir de la formulación y de las condiciones de proceso, el simulador sigue una gota representativa dentro de la cámara de secado. Calcula cómo evolucionan su humedad, su temperatura, su diámetro y su actividad de agua, y con eso estima las propiedades del polvo:

- humedad final, actividad de agua y temperatura de transición vítrea (Tg);
- margen de pegajosidad (Tp − Tg) y estabilidad en almacenamiento;
- retención de vitamina C y de aceite esencial;
- balance de materia de una hora, polvo colectado, rendimiento y eficiencia de encapsulación.

## Funciones

- Ventana de identificación del estudiante. Pide nombre, curso, programa de pregrado de la Universidad de Córdoba y grupo, y calcula el término a partir de la fecha.
- Panel de parámetros con la receta real precargada (VIBRASEC, 170 °C, 22 000 rpm). Muestra en vivo la suma de la formulación.
- Resumen con 8 indicadores, 4 insignias de estado, avisos del modelo, tablas y reporte completo.
- Pestaña «Simulación visual»: reconstrucción animada de cómo se vería el proceso real (cámara de secado, formación de la pared de maltodextrina con vista en corte y polvo al SEM), conducida por el resultado del modelo.
- 15 gráficas en 6 pestañas, dibujadas en cámara lenta con velocidad seleccionable. Al pasar el cursor se leen los valores.
- Barrido de maltodextrina × temperatura del aire, con 8 mapas de operación y una tabla.
- Exportación del reporte (.txt), de la evolución de la gota y del barrido (.csv con coma decimal), e impresión a PDF.
- Cuestionario de usabilidad ISO/IEC 25010:2011 (24 ítems, escala Likert de 5 puntos) con resultados descargables en .csv.
- Diseño adaptable a teléfonos desde 390 píxeles de ancho.

## Uso

**En línea:** abra https://socratesunicordoba.github.io/MicroEncap-Mango/

**Sin conexión, desde una copia local:**

1. Descomprima `MicroEncap_Mango_v1.1.zip`.
2. Abra la carpeta `MicroEncap_Mango_v1.1` y haga doble clic en `index.html`.
3. Identifíquese, ajuste los parámetros y pulse **Simular**.

Al actualizar la copia local, reemplace **todos** los archivos a la vez. Si un cambio reciente no se ve, en línea o en local, recargue con **Ctrl + F5**: GitHub Pages puede conservar los archivos en caché durante algunos minutos.

## Estructura

| Archivo | Contenido |
|---|---|
| `index.html` | Estructura de la página y carga de los guiones |
| `styles.css` | Estilos, adaptación a teléfonos e impresión |
| `model.js` | Modelo v7.4: composición, propiedades físicas, EDO, integrador, balance de polvo, barrido y reporte |
| `charts.js` | Gráficas en canvas (líneas, mapas de calor, barras) con animación |
| `render.js` | Pestaña «Simulación visual»: secador, gota al microscopio y polvo al SEM, sincronizados con el modelo |
| `app.js` | Interfaz: formulario, simulación, resultados, barrido y exportaciones |
| `identificacion.js` | Ventana de identificación y cálculo del término |
| `evaluacion.js` | Cuestionario de usabilidad ISO/IEC 25010 |
| `pruebas/motor.js` | Banco de 78 comprobaciones automatizadas |

No hay dependencias externas ni proceso de compilación. Los guiones se cargan en este orden: `model.js`, `charts.js`, `render.js`, `identificacion.js`, `app.js`, `evaluacion.js`.

## Modelo

- Balances acoplados de masa de agua y energía de la gota.
- Transferencia externa con Ranz–Marshall, propiedades del aire a temperatura de película y corrección de Spalding.
- Actividad de agua con la isoterma GAB y resistencia interna a la difusión por debajo de la humedad crítica.
- Tg con las ecuaciones de Fox y Gordon–Taylor.
- Degradación de compuestos con cinética de Arrhenius modulada por la humedad.
- Integración con Dormand–Prince 5(4) de paso adaptativo y parada en la humedad objetivo, en lugar de `ode15s`.

## Pruebas

Requiere Node.js 18 o superior. Desde la carpeta del simulador:

```bash
node pruebas/motor.js
```

El banco verifica:

- la composición de la alimentación y las propiedades físicas;
- el integrador frente a soluciones exactas y la convergencia numérica;
- el balance de materia y las tendencias del barrido;
- el cálculo de la usabilidad y del término académico.

Resultado actual: **78 de 78 comprobaciones superadas**.

## Limitaciones

- Es un modelo de partícula única. El aire se trata a la temperatura de entrada, sin humidificarse, por lo que **sobreestima la temperatura de la partícula**. Los resultados de retención, pegajosidad y rendimiento sirven para **comparar escenarios**, no como predicciones absolutas.
- Los parámetros marcados **[PENDIENTE]** o **[REVISAR]** requieren calibración experimental.
- En esta versión, toronjil, hierbabuena y cúrcuma comparten las mismas propiedades. La selección de la planta solo identifica el ensayo.
- La evaluación de usabilidad no se envía a ningún servidor: el estudiante descarga el .csv y lo entrega al docente.

## Privacidad

Ningún dato sale del navegador, tampoco en la versión en línea: GitHub Pages solo entrega los archivos del simulador. La identificación y el borrador de la evaluación se guardan en el almacenamiento local del propio equipo (`localStorage`).

## Documentación

La documentación técnica y el manual de usuario están en `MicroEncap_Mango_v1.1_Documentacion.docx` (y su versión PDF). Incluyen el subsistema `render.js` (sección 6.13) y el capítulo 9 del manual, «Simulación visual».
