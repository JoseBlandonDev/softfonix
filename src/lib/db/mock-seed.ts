import type { LocalStoreState } from "@/types/domain";

/**
 * Espejo exacto de /supabase/seed.sql para ejecutar la app localmente
 * con datos realistas cuando Supabase no está configurado.
 */
export function buildInitialSeedState(): LocalStoreState {
  return {
    materias: [
      {
        id: "11111111-1111-4111-8111-111111111101",
        nombre: "Cálculo Diferencial",
        codigo: "MAT-101",
        color_hex: "#0EA5E9",
        plantilla_prompt:
          "Prioriza teoremas formales, condiciones de existencia, fórmulas exactas de límites y derivadas, errores algebraicos frecuentes que advierte el profesor y pasos tipo para resolver ejercicios de parcial (especialmente indeterminaciones 0/0, L'Hôpital, regla de la cadena y optimización).",
        horario_json: [
          { dia: "Martes", dia_semana: 2, hora_inicio: "07:00", hora_fin: "08:40", aula: "B-204" },
          { dia: "Jueves", dia_semana: 4, hora_inicio: "07:00", hora_fin: "08:40", aula: "B-204" },
        ],
        created_at: "2026-12-01T12:00:00Z",
      },
      {
        id: "11111111-1111-4111-8111-111111111102",
        nombre: "Álgebra Lineal",
        codigo: "MAT-102",
        color_hex: "#10B981",
        plantilla_prompt:
          "Enfócate en definiciones de espacios vectoriales, independencia lineal, bases, rango, nulidad y transformaciones lineales. Destaca propiedades de determinantes, valores/vectores propios, interpretaciones geométricas y qué pasos pide justificar el profesor para dar puntaje completo.",
        horario_json: [
          { dia: "Martes", dia_semana: 2, hora_inicio: "09:00", hora_fin: "10:40", aula: "A-108" },
          { dia: "Jueves", dia_semana: 4, hora_inicio: "09:00", hora_fin: "10:40", aula: "A-108" },
        ],
        created_at: "2026-12-01T12:00:00Z",
      },
      {
        id: "11111111-1111-4111-8111-111111111103",
        nombre: "Programación Orientada a Objetos",
        codigo: "SIS-201",
        color_hex: "#F59E0B",
        plantilla_prompt:
          "Extrae patrones de diseño, principios SOLID, diferencias entre herencia/composición e interfaces/clases abstractas, ejemplos de código o firmas de métodos mencionados, buenas prácticas de encapsulamiento y requisitos exactos de entregas o repositorios Git.",
        horario_json: [
          { dia: "Martes", dia_semana: 2, hora_inicio: "11:10", hora_fin: "12:50", aula: "Lab-302" },
          { dia: "Viernes", dia_semana: 5, hora_inicio: "07:00", hora_fin: "08:40", aula: "Lab-302" },
        ],
        created_at: "2026-12-01T12:00:00Z",
      },
      {
        id: "11111111-1111-4111-8111-111111111104",
        nombre: "Matemáticas Discretas",
        codigo: "SIS-104",
        color_hex: "#14B8A6",
        plantilla_prompt:
          "Prioriza reglas de inferencia lógica, cuantificadores, técnicas de demostración (directa, contraposición, reducción al absurdo e inducción matemática), teoría de conjuntos, relaciones de equivalencia y grafos. Resalta los casos base y trampas clásicas en quices.",
        horario_json: [
          { dia: "Miércoles", dia_semana: 3, hora_inicio: "07:00", hora_fin: "08:40", aula: "C-105" },
          { dia: "Viernes", dia_semana: 5, hora_inicio: "09:00", hora_fin: "10:40", aula: "C-105" },
        ],
        created_at: "2026-12-01T12:00:00Z",
      },
      {
        id: "11111111-1111-4111-8111-111111111105",
        nombre: "Física Mecánica",
        codigo: "FIS-101",
        color_hex: "#F97316",
        plantilla_prompt:
          "Resume leyes físicas, convenciones de signos y marcos de referencia, diagramas de cuerpo libre descritos verbalmente, ecuaciones cinemáticas/dinámicas clave, unidades del SI y criterios de redondeo o tolerancia numérica para laboratorio y parciales.",
        horario_json: [
          { dia: "Miércoles", dia_semana: 3, hora_inicio: "09:00", hora_fin: "10:40", aula: "B-102" },
          { dia: "Viernes", dia_semana: 5, hora_inicio: "11:10", hora_fin: "12:50", aula: "Lab-Fís-1" },
        ],
        created_at: "2026-12-01T12:00:00Z",
      },
      {
        id: "11111111-1111-4111-8111-111111111106",
        nombre: "Arquitectura y Sistemas Operativos",
        codigo: "SIS-205",
        color_hex: "#3B82F6",
        plantilla_prompt:
          "Prioriza conceptos de kernel vs espacio de usuario, gestión de procesos e hilos, algoritmos de planificación CPU, sincronización (mutex, semáforos, deadlocks), jerarquía de memoria y llamadas al sistema POSIX. Incluye comparativas de rendimiento y arquitectura.",
        horario_json: [
          { dia: "Miércoles", dia_semana: 3, hora_inicio: "11:10", hora_fin: "12:50", aula: "C-301" },
          { dia: "Jueves", dia_semana: 4, hora_inicio: "11:10", hora_fin: "12:50", aula: "C-301" },
        ],
        created_at: "2026-12-01T12:00:00Z",
      },
    ],
    clases: [
      {
        id: "22222222-2222-4222-8222-222222222201",
        materia_id: "11111111-1111-4111-8111-111111111102",
        fecha: "2026-12-22T14:00:00Z",
        titulo_generado: "Eliminación Gauss-Jordan, Rango y Teorema Rango-Nulidad",
        duracion_minutos: 100,
        transcripcion_raw: `[00:45] Buenos días a todos. Hoy cerramos el bloque de sistemas lineales y pasamos a entender el rango y la nulidad de una matriz usando eliminación Gauss-Jordan.
[06:18] Recuerden las tres operaciones elementales por fila: intercambiar filas, multiplicar una fila por un escalar distinto de cero, y sumar a una fila un múltiplo de otra. Nunca dividan una fila por una variable desconocida porque pierden el caso k = 0.
[14:22] Ojo con esto que siempre lo pregunto en el parcial: cuando parametrizamos un sistema con parámetro k, primero reduzcan hasta la forma escalonada y analicen los pivotes. Si un pivote contiene (k - 2), deben separar el caso k = 2 y el caso k != 2 antes de concluir si tiene solución única, infinitas o es inconsistente.
[29:10] Definición formal: el rango de A, denotado rango(A), es igual al número de pivotes de la matriz escalonada reducida. La nulidad de A es el número de variables libres, es decir, columnas sin pivote.
[38:05] Teorema Rango-Nulidad: para toda matriz A de tamaño m por n, se cumple que rango(A) + nulidad(A) = n. Fíjense bien: es igual al número de COLUMNAS n, no al número de filas m. Es el error más frecuente en el quiz.
[52:40] Ejemplo práctico en el tablero: matriz 3x4 con filas [1, 2, -1, 3], [2, 4, 1, 9], [-1, -2, 4, 0]. Al restar 2F1 a F2 y sumar F1 a F3, la columna 2 queda sin pivote. Obtenemos 2 pivotes y 2 variables libres: rango = 2, nulidad = 2, y 2 + 2 = 4 columnas.
[68:15] Pregunta de un estudiante: ¿la nulidad puede ser cero en un sistema homogéneo? Sí, cuando todas las columnas tienen pivote; en ese caso el espacio nulo solo contiene al vector cero y la solución trivial es única.
[81:30] Atención con las fechas del semestre: el jueves 7 de enero a las 09:00 AM tenemos el Quiz 1 de sistemas paramétricos y rango-nulidad. Solo entran matrices hasta 4x4 y se evalúa sin calculadora gráfica.
[89:50] Además, ya quedó fijado el Parcial 1 de Álgebra Lineal para el martes 19 de enero de 2027 a las 09:00 AM en el aula A-108. Vale 25% de la nota definitiva e incluye todo hasta determinantes.
[95:12] Para practicar esta semana resuelvan los ejercicios 12 al 20 de la sección 2.4 del libro de Lay y suban el taller en PDF antes del martes 5 de enero.`,
        notas_ancla_usuario: [
          {
            id: "anc-al-1",
            timestamp: "14:22",
            tipo: "importante",
            texto: "Separar caso k=2 y k!=2 en pivotes con parámetros — fijo sale en parcial",
          },
          {
            id: "anc-al-2",
            timestamp: "38:05",
            tipo: "duda",
            texto: "¿En Rango-Nulidad se suma igual a m (filas) o n (columnas)? Confirmar con ejemplo 3x4",
          },
          {
            id: "anc-al-3",
            timestamp: "89:50",
            tipo: "nota",
            texto: "Parcial 1: 19 de enero 09:00 AM, aula A-108 (25%)",
          },
        ],
        resumen_json: {
          resumen_ejecutivo:
            "Se consolidó el método de eliminación Gauss-Jordan aplicado a sistemas con parámetros y se introdujeron los conceptos formales de rango (cantidad de pivotes) y nulidad (variables libres). El teorema clave de la sesión establece que rango(A) + nulidad(A) = n (número de columnas). El profesor enfatizó no dividir por expresiones que dependan de k y confirmó las fechas del Quiz 1 y el Parcial 1.",
          temas_vistos: [
            "Operaciones elementales por fila y precauciones con parámetros desconocidos",
            "Análisis de sistemas lineales paramétricos (solución única, infinitas soluciones e inconsistencia)",
            "Definición de rango(A) como número de pivotes en forma escalonada reducida",
            "Definición de nulidad(A) como dimensión del espacio nulo (columnas sin pivote)",
            "Teorema Rango-Nulidad: rango(A) + nulidad(A) = n",
          ],
          tipos_ejercicios: [
            {
              tipo: "Análisis de sistema con parámetro k",
              pasos_clave: [
                "Escribir la matriz aumentada [A | b] y aplicar Gauss-Jordan sin dividir por (k - c).",
                "Identificar valores críticos de k que anulan un pivote o generan una fila [0 0 ... 0 | c != 0].",
                "Evaluar por separado cada caso crítico (k = c) y el caso general (k != c) para clasificar la solución.",
              ],
            },
            {
              tipo: "Cálculo de rango, nulidad y verificación en matriz rectangular (ej. 3x4)",
              pasos_clave: [
                "Reducir A a forma escalonada para contar pivotes (rango).",
                "Contar columnas sin pivote para obtener variables libres (nulidad).",
                "Verificar identidad rango(A) + nulidad(A) = n (total de columnas).",
              ],
            },
          ],
          aclaraciones: [
            {
              timestamp: "14:22",
              nota: "En parciales nunca se debe dividir una fila por una expresión con parámetro k porque oculta el caso donde k anula el pivote y puede causar pérdida de puntos.",
            },
            {
              timestamp: "38:05",
              nota: "Respuesta a tu duda [38:05]: La suma rango(A) + nulidad(A) siempre es igual a n (número de columnas / variables), NO a m (filas). En el ejemplo 3x4: 2 pivotes + 2 variables libres = 4 columnas.",
            },
            {
              timestamp: "68:15",
              nota: "En un sistema homogéneo Ax = 0, nulidad(A) = 0 implica que todas las columnas tienen pivote y la única solución es la trivial (vector cero).",
            },
          ],
        },
        drive_audio_url: "https://drive.google.com/file/d/1AulaGranolaAlgebra20261222WavDemo/view",
        estado: "completada",
        created_at: "2026-12-22T15:42:00Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222202",
        materia_id: "11111111-1111-4111-8111-111111111103",
        fecha: "2026-12-23T16:10:00Z",
        titulo_generado: "Principios SOLID: Inversión de Dependencias y Composición sobre Herencia",
        duracion_minutos: 95,
        transcripcion_raw: `[01:12] Hola ingenieros. Hoy vamos a conectar los pilares de POO con diseño mantenible: cuándo preferir composición sobre herencia y cómo aplicar los principios SRP, OCP y DIP en código real.
[11:40] El error típico de primer semestre es crear jerarquías de herencia profundas de 4 o 5 niveles. Si mañana les piden un objeto que combina dos comportamientos distintos, la herencia rígida los bloquea; con composición inyectan interfaces pequeñas como IReproductor o IPersistencia.
[24:55] Principio de Responsabilidad Única (SRP): una clase debería tener una sola razón para cambiar. Si su clase PedidoService calcula impuestos, guarda en PostgreSQL y envía correo por SMTP, cualquier cambio en impuestos rompe el módulo de envío.
[39:18] Principio de Inversión de Dependencias (DIP): los módulos de alto nivel no deben depender de módulos de bajo nivel; ambos deben depender de abstracciones. Por ejemplo, el caso de uso CrearFactura recibe una interfaz RepositorioFactura por constructor en vez de instanciar new PostgresRepositorio() adentro.
[53:04] Pregunta rápida para el laboratorio: ¿cómo hacemos pruebas unitarias sin tocar la base de datos? Exacto, gracias a DIP pasamos un MockRepositorioFactura en el constructor. Ese será un criterio obligatorio en la rúbrica de la entrega.
[67:42] Ojo con el acoplamiento al usar static o singletons globales: dificultan el testing y esconden dependencias. Eviten variables estáticas mutables en sus controladores.
[79:20] Recordatorio de calendario: el viernes 8 de enero de 2027 antes de medianoche deben entregar el Taller 2 en GitHub Classroom (refactorizar el sistema de reservas aplicando SRP y DIP con mínimo 5 pruebas unitarias).
[88:10] También tendremos sustentación corta tipo quiz práctico de diseño SOLID el viernes 15 de enero a las 07:00 AM en el Lab-302.`,
        notas_ancla_usuario: [
          {
            id: "anc-poo-1",
            timestamp: "39:18",
            tipo: "importante",
            texto: "DIP con inyección por constructor — obligatorio en la rúbrica del Taller 2",
          },
          {
            id: "anc-poo-2",
            timestamp: "67:42",
            tipo: "duda",
            texto: "Preguntar luego si un Logger singleton inmutable sí está permitido",
          },
        ],
        resumen_json: {
          resumen_ejecutivo:
            "La sesión cubrió la transición de herencia rígida hacia composición flexible e interfaces pequeñas, profundizando en los principios SRP y DIP. El profesor demostró cómo inyectar abstracciones por constructor habilita pruebas unitarias con mocks sin acoplamiento a PostgreSQL ni singletons globales. Se asignó el Taller 2 en GitHub Classroom con mínimo 5 unit tests y se anunció sustentación práctica.",
          temas_vistos: [
            "Composición sobre herencia para evitar jerarquías rígidas",
            "Principio de Responsabilidad Única (SRP): una sola razón para cambiar",
            "Principio de Inversión de Dependencias (DIP) e inyección por constructor",
            "Testabilidad unitaria mediante implementaciones mock de interfaces",
            "Riesgos de singletons globales y estado estático mutable",
          ],
          tipos_ejercicios: [
            {
              tipo: "Refactorización de servicio acoplado hacia SRP + DIP",
              pasos_clave: [
                "Separar responsabilidades de dominio, persistencia y notificación en interfaces distintas.",
                "Reemplazar instanciaciones directas (new PostgresRepositorio()) por inyección en el constructor.",
                "Crear un repositorio en memoria/mock para cubrir los flujos principales con pruebas unitarias.",
              ],
            },
          ],
          aclaraciones: [
            {
              timestamp: "53:04",
              nota: "En la rúbrica del Taller 2 se exige poder ejecutar pruebas unitarias sin conexión a base de datos usando inyección de dependencias (MockRepositorio).",
            },
            {
              timestamp: "67:42",
              nota: "Los singletons globales con estado mutable ocultan dependencias y rompen el aislamiento de tests; evita usarlos en controladores o servicios.",
            },
          ],
        },
        drive_audio_url: "https://drive.google.com/file/d/1AulaGranolaPOO20261223WavDemo/view",
        estado: "completada",
        created_at: "2026-12-23T17:48:00Z",
      },
    ],
    clase_chunks: [
      {
        id: "33333333-3333-4333-8333-333333333301",
        clase_id: "22222222-2222-4222-8222-222222222201",
        timestamp_inicio: "00:45",
        contenido:
          "Hoy cerramos el bloque de sistemas lineales y pasamos a entender el rango y la nulidad de una matriz usando eliminación Gauss-Jordan. Tres operaciones elementales: intercambiar filas, multiplicar por escalar distinto de cero, sumar múltiplo de otra fila. Nunca dividan por una variable desconocida porque pierden el caso k = 0.",
      },
      {
        id: "33333333-3333-4333-8333-333333333302",
        clase_id: "22222222-2222-4222-8222-222222222201",
        timestamp_inicio: "14:22",
        contenido:
          "Ojo con esto que siempre lo pregunto en el parcial: cuando parametrizamos un sistema con parámetro k, primero reduzcan hasta la forma escalonada y analicen los pivotes. Si un pivote contiene (k - 2), deben separar k = 2 y k != 2 antes de concluir si tiene solución única, infinitas o es inconsistente.",
      },
      {
        id: "33333333-3333-4333-8333-333333333303",
        clase_id: "22222222-2222-4222-8222-222222222201",
        timestamp_inicio: "29:10",
        contenido:
          "El rango de A es igual al número de pivotes de la matriz escalonada reducida. La nulidad de A es el número de variables libres (columnas sin pivote). Teorema Rango-Nulidad: rango(A) + nulidad(A) = n, igual al número de COLUMNAS n, no de filas m. Ejemplo 3x4: 2 pivotes + 2 variables libres = 4 columnas.",
      },
      {
        id: "33333333-3333-4333-8333-333333333304",
        clase_id: "22222222-2222-4222-8222-222222222201",
        timestamp_inicio: "81:30",
        contenido:
          "Fechas: jueves 7 de enero a las 09:00 AM Quiz 1 de sistemas paramétricos y rango-nulidad (sin calculadora gráfica). Parcial 1 de Álgebra Lineal fijado para el martes 19 de enero de 2027 a las 09:00 AM en el aula A-108 (25%). Taller ejercicios 12 al 20 sección 2.4 de Lay antes del martes 5 de enero.",
      },
      {
        id: "33333333-3333-4333-8333-333333333305",
        clase_id: "22222222-2222-4222-8222-222222222202",
        timestamp_inicio: "11:40",
        contenido:
          "Evitar jerarquías de herencia profundas de 4 o 5 niveles. Preferir composición inyectando interfaces pequeñas como IReproductor o IPersistencia. SRP: una clase debe tener una sola razón para cambiar; no mezclar impuestos, PostgreSQL y correo SMTP en PedidoService.",
      },
      {
        id: "33333333-3333-4333-8333-333333333306",
        clase_id: "22222222-2222-4222-8222-222222222202",
        timestamp_inicio: "39:18",
        contenido:
          "Principio de Inversión de Dependencias (DIP): módulos de alto y bajo nivel dependen de abstracciones. CrearFactura recibe RepositorioFactura por constructor en lugar de instanciar new PostgresRepositorio(). Permite pasar MockRepositorioFactura en pruebas unitarias sin tocar la BD.",
      },
      {
        id: "33333333-3333-4333-8333-333333333307",
        clase_id: "22222222-2222-4222-8222-222222222202",
        timestamp_inicio: "79:20",
        contenido:
          "Entregables POO: viernes 8 de enero de 2027 entregar Taller 2 en GitHub Classroom (refactorizar sistema de reservas aplicando SRP y DIP con mínimo 5 pruebas unitarias). Sustentación tipo quiz práctico SOLID el viernes 15 de enero a las 07:00 AM en Lab-302.",
      },
    ],
    tareas: [
      {
        id: "44444444-4444-4444-8444-444444444401",
        clase_id: "22222222-2222-4222-8222-222222222201",
        materia_id: "11111111-1111-4111-8111-111111111102",
        descripcion:
          "Resolver ejercicios 12 al 20 (sección 2.4 de Lay) sobre rango-nulidad y subir PDF",
        fecha_limite: "2027-01-05T23:59:00Z",
        completada: false,
        created_at: "2026-12-22T15:42:10Z",
      },
      {
        id: "44444444-4444-4444-8444-444444444402",
        clase_id: "22222222-2222-4222-8222-222222222201",
        materia_id: "11111111-1111-4111-8111-111111111102",
        descripcion:
          "Repasar 3 ejercicios de sistemas con parámetro k separando casos de pivote cero",
        fecha_limite: "2027-01-06T22:00:00Z",
        completada: false,
        created_at: "2026-12-22T15:42:11Z",
      },
      {
        id: "44444444-4444-4444-8444-444444444403",
        clase_id: "22222222-2222-4222-8222-222222222202",
        materia_id: "11111111-1111-4111-8111-111111111103",
        descripcion:
          "Refactorizar sistema de reservas en GitHub Classroom aplicando SRP y DIP con >=5 pruebas unitarias",
        fecha_limite: "2027-01-08T23:59:00Z",
        completada: false,
        created_at: "2026-12-23T17:48:10Z",
      },
      {
        id: "44444444-4444-4444-8444-444444444404",
        clase_id: null,
        materia_id: "11111111-1111-4111-8111-111111111101",
        descripcion:
          "Completar guía de límites trigonométricos y regla de L'Hôpital antes de la clase del jueves",
        fecha_limite: "2026-12-31T12:00:00Z",
        completada: false,
        created_at: "2026-12-24T13:00:00Z",
      },
      {
        id: "44444444-4444-4444-8444-444444444405",
        clase_id: null,
        materia_id: "11111111-1111-4111-8111-111111111104",
        descripcion: "Revisar demostraciones por inducción fuerte en la plataforma virtual",
        fecha_limite: "2027-01-04T18:00:00Z",
        completada: true,
        created_at: "2026-12-20T14:00:00Z",
      },
    ],
    eventos_detectados: [
      {
        id: "55555555-5555-4555-8555-555555555501",
        clase_id: "22222222-2222-4222-8222-222222222201",
        materia_id: "11111111-1111-4111-8111-111111111102",
        titulo: "Quiz 1: Sistemas paramétricos y Rango-Nulidad",
        descripcion: "Matrices hasta 4x4 sin calculadora gráfica. Aula A-108.",
        fecha_hora_inicio: "2027-01-07T14:00:00Z",
        tipo: "quiz",
        estado: "pendiente",
        google_calendar_event_id: null,
        created_at: "2026-12-22T15:42:20Z",
      },
      {
        id: "55555555-5555-4555-8555-555555555502",
        clase_id: "22222222-2222-4222-8222-222222222201",
        materia_id: "11111111-1111-4111-8111-111111111102",
        titulo: "Parcial 1 — Álgebra Lineal (25%)",
        descripcion:
          "Incluye eliminación Gauss-Jordan, rango, nulidad y determinantes. Aula A-108.",
        fecha_hora_inicio: "2027-01-19T14:00:00Z",
        tipo: "parcial",
        estado: "pendiente",
        google_calendar_event_id: null,
        created_at: "2026-12-22T15:42:21Z",
      },
      {
        id: "55555555-5555-4555-8555-555555555503",
        clase_id: "22222222-2222-4222-8222-222222222202",
        materia_id: "11111111-1111-4111-8111-111111111103",
        titulo: "Entrega Taller 2: Refactorización SRP y DIP",
        descripcion:
          "Repositorio en GitHub Classroom con mínimo 5 pruebas unitarias usando mocks.",
        fecha_hora_inicio: "2027-01-09T04:59:00Z",
        tipo: "entrega",
        estado: "pendiente",
        google_calendar_event_id: null,
        created_at: "2026-12-23T17:48:20Z",
      },
      {
        id: "55555555-5555-4555-8555-555555555504",
        clase_id: "22222222-2222-4222-8222-222222222202",
        materia_id: "11111111-1111-4111-8111-111111111103",
        titulo: "Sustentación práctica SOLID (Lab-302)",
        descripcion:
          "Evaluación corta individual en computador sobre inyección de dependencias.",
        fecha_hora_inicio: "2027-01-15T12:00:00Z",
        tipo: "quiz",
        estado: "pendiente",
        google_calendar_event_id: null,
        created_at: "2026-12-23T17:48:21Z",
      },
    ],
  };
}
