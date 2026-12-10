import type { Localized } from '@/i18n/core'

import type { ResearchMessages } from './en'

export const es: Localized<ResearchMessages> = {
  page: {
    title: 'Espacio de investigación',
    preview: 'Vista previa',
    subtitle: 'Inspecciona cada etapa del procesamiento y compara algoritmos sobre la misma grabación, con parámetros ajustables.',
    infoTitle: 'Se ejecuta en tu navegador',
    infoText:
      'Las grabaciones se analizan en este dispositivo; no se sube ni se guarda nada. Los resultados obtenidos con parámetros distintos de los predeterminados son solo para exploración y no se usan en ninguna otra parte del producto.',
    workspace: 'espacio de investigación',
    analysing: 'Analizando…',
    failed: 'El análisis ha fallado.',
    detailsFor: 'Detalles de',
  },
  recording: {
    title: 'Grabación',
    description: 'La última grabación del análisis en vivo en esta pestaña, o un archivo de muestras de color exportado antes.',
    useLast: 'Usar la última grabación',
    import: 'Importar muestras de color (CSV)',
    none: 'Aún no hay grabaciones en esta pestaña: graba una en el análisis en vivo o importa un archivo.',
    liveName: 'Grabación en vivo del {date}',
    samples: { one: '{count} muestra', other: '{count} muestras' },
    camera: 'cámara {fps} fps',
    cameraUnknown: 'frecuencia de imagen de la cámara desconocida',
  },
  file: {
    'not-samples': 'Este no es un archivo de muestras de color. Usa «Muestras de color sin procesar (CSV)» exportado desde el análisis en vivo.',
    empty: 'El archivo no contiene muestras.',
    'too-long': 'El archivo es demasiado largo (más de una hora de muestras).',
    'bad-row': 'La línea {line} no es una fila de muestra válida.',
    order: 'Las marcas de tiempo deben ser crecientes (línea {line}).',
    'too-large': 'El archivo supera los 20 MB.',
    unreadable: 'No se ha podido leer el archivo.',
  },
  params: {
    title: 'Parámetros',
    description: 'Los valores predeterminados son los ajustes validados del análisis en vivo.',
    defaults: 'Predeterminados',
    exploratory: 'Exploratorio',
    apply: 'Aplicar',
    reset: 'Restablecer valores predeterminados',
    labels: {
      bandLowHz: 'Banda de paso desde (Hz)',
      bandHighHz: 'Banda de paso hasta (Hz)',
      filterOrder: 'Orden del filtro',
      windowS: 'Ventana de frecuencia cardíaca (s)',
      minWindowSnrDb: 'SNR mínima por ventana (dB)',
      maxTimingNoiseMs: 'Límite de ruido temporal PRV (ms)',
      minDepthToNoise: 'Amplitud respiratoria ÷ ruido (×)',
    },
    range: '{label} debe estar entre {lo} y {hi}.',
    integer: 'El orden del filtro debe ser un número entero.',
    band: 'La banda de paso debe empezar antes de su final.',
  },
  comparison: {
    title: 'Comparación de algoritmos',
    description:
      'Los cuatro métodos sobre las mismas muestras, con los parámetros de abajo. Las medidas experimentales se indican como tales en el análisis en vivo.',
    caption: 'Resultados por algoritmo',
    algorithm: 'Algoritmo',
    heartRate: 'Frecuencia cardíaca',
    confidence: 'Confianza',
    windows: 'Ventanas',
    breathing: 'Respiración',
    notComputed: 'No calculado',
    noValue: 'Sin valor · {reason}',
  },
  traces: {
    title: 'Trazas de color de la piel',
    description:
      'Color medio de las zonas de piel por fotograma tras un remuestreo uniforme, en % de variación respecto a la media. Visualización simplificada; el CSV contiene todas las muestras.',
    red: 'Rojo',
    green: 'Verde',
    blue: 'Azul',
    label: 'Canal {channel}, variación en %',
  },
  waves: {
    title: 'Ondas de pulso',
    description: 'Salida filtrada y normalizada (z) de cada algoritmo; el sombreado ámbar marca posibles artefactos de movimiento.',
    unavailable: 'No disponible: {message}',
    flat: 'Señal plana: sin variación.',
    label: 'Onda de pulso {id}',
  },
  spectra: {
    title: 'Espectros de potencia',
    description:
      'Periodograma con ventana de Hann de cada onda completa dentro de la banda de paso, normalizado a su pico más alto. La línea discontinua marca la estimación de frecuencia cardíaca, cuando existe.',
    label: 'Espectro de potencia {id}',
    power: 'potencia relativa',
    none: 'Sin espectro (ninguna señal utilizable).',
  },
  exports: {
    title: 'Exportaciones',
    description: 'Generadas en este navegador. Motor {engine}.',
    signals: 'Señales (CSV)',
    windows: 'Ventanas de frecuencia cardíaca {algorithm} (CSV)',
    beats: 'Latidos {algorithm} (CSV)',
    parameters: 'Parámetros (JSON)',
  },
}
