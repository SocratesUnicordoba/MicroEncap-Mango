# MicroEncap Mango v1.0

Simulador web del secado por atomización y la microencapsulación de jugo de mango (variedad Magdalena river) con maltodextrina y material vegetal pulverizado: toronjil (*Melissa officinalis*), hierbabuena (*Mentha spicata*) o cúrcuma (*Curcuma longa*).

Es la versión web del modelo integrado de partícula única v7.4, escrito originalmente en MATLAB®. Funciona en cualquier navegador, sin instalación, sin servidor y sin conexión a internet.

**Universidad de Córdoba · Montería, Colombia · 2026**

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
- 15 gráficas en 6 pestañas, dibujadas en cámara lenta con velocidad seleccionable. Al pasar el cursor se leen los valores.
- Barrido de maltodextrina × temperatura del aire, con 8 mapas de operación y una tabla.
- Exportación del reporte (.txt), de la evolución de la gota y del barrido (.csv con coma decimal), e impresión a PDF.
- Cuestionario de usabilidad ISO/IEC 25010:2011 (24 ítems, escala Likert de 5 puntos) con resultados descargables en .csv.
- Diseño adaptable a teléfonos desde 390 píxeles de ancho.

## Uso

1. Descomprima `MicroEncap_Mango_v1.0.zip`.
2. Abra la carpeta `MicroEncap_Mango_v1.0` y haga doble clic en `index.html`.
3. Identifíquese, ajuste los parámetros y pulse **Simular**.

Al actualizar a una versión nueva, reemplace **todos** los archivos a la vez y recargue con **Ctrl + F5**.

## Estructura

| Archivo | Contenido |
|---|---|
| `index.html` | Estructura de la página y carga de los guiones |
| `styles.css` | Estilos, adaptación a teléfonos e impresión |
| `model.js` | Modelo v7.4: composición, propiedades físicas, EDO, integrador, balance de polvo, barrido y reporte |
| `charts.js` | Gráficas en canvas (líneas, mapas de calor, barras) con animación |
| `app.js` | Interfaz: formulario, simulación, resultados, barrido y exportaciones |
| `identificacion.js` | Ventana de identificación y cálculo del término |
| `evaluacion.js` | Cuestionario de usabilidad ISO/IEC 25010 |
| `pruebas/motor.js` | Banco de 78 comprobaciones automatizadas |

No hay dependencias externas ni proceso de compilación. Los guiones se cargan en este orden: `model.js`, `charts.js`, `identificacion.js`, `app.js`, `evaluacion.js`.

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

Ningún dato sale del navegador. La identificación y el borrador de la evaluación se guardan en el almacenamiento local del propio equipo (`localStorage`).

## Documentación

La documentación técnica y el manual de usuario están en `MicroEncap_Mango_v1.0_Documentacion.docx` (y su versión PDF).
