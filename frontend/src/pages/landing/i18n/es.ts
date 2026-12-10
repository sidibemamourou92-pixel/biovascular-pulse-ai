import type { Localized } from '@/i18n/core'

import type { LandingMessages } from './en'

export const es: Localized<LandingMessages> = {
  hero: {
    badge: 'Fotopletismografía remota · Bienestar e investigación',
    title: 'Comprende tus señales fisiológicas.',
    titleAccent: 'Sin contacto físico.',
    lead: 'BioVascular Pulse AI transforma el vídeo de una webcam estándar en un análisis significativo de señales fisiológicas mediante fotopletismografía remota avanzada.',
    cta: 'Empezar análisis gratuito',
    explore: 'Explorar la tecnología',
    trust: {
      browser: 'Vídeo procesado en tu navegador de forma predeterminada',
      noFootage: 'Las imágenes en bruto nunca se guardan',
      quality: 'Cada resultado incluye una puntuación de calidad',
    },
  },
  visual: {
    concept: 'Concepto de extracción de la señal',
    illustration: 'Ilustración',
    svgTitle: 'Ilustración de un rostro dentro de un marco de posicionamiento con las regiones de piel de la frente y las mejillas resaltadas',
    forehead: 'ROI de la frente',
    cheek: 'ROI de la mejilla',
    waveform: 'Onda rPPG estilizada',
    noData: 'sin datos reales',
    caption: 'Visualización solo ilustrativa — no es una medición real.',
  },
  closing: {
    title: 'Inteligencia fisiológica sin contacto, <em>hecha con cuidado</em>.',
    text: 'Crea hoy una cuenta gratuita. Estarás listo para el análisis por webcam en cuanto se lance, con tu configuración de privacidad ya preparada.',
    cta: 'Empezar análisis gratuito',
  },
  availability: {
    available: 'Disponible',
    preview: 'Vista previa',
    experimental: 'Vista previa experimental',
    inDevelopment: 'En desarrollo',
  },
  product: {
    eyebrow: 'Producto',
    title: 'Una webcam. Una señal medible. Límites honestos.',
    description:
      'BioVascular Pulse AI analiza los minúsculos cambios de color de la piel del rostro causados por cada latido e informa solo de lo que la señal puede respaldar, nunca más.',
    pillars: {
      contactless: {
        title: 'Sin contacto por diseño',
        text: 'Una webcam estándar sustituye a las pinzas de dedo y las bandas de pecho. Quédate quieto con buena luz durante un minuto: nada toca tu piel.',
      },
      privacy: {
        title: 'Arquitectura centrada en la privacidad',
        text: 'El procesamiento de la señal se ejecuta en tu navegador. El vídeo en bruto nunca sale de tu dispositivo y los valores derivados solo se guardan con tu consentimiento explícito.',
      },
      transparent: {
        title: 'Transparencia científica',
        text: 'Cada valor se etiqueta como medido, estimado o experimental, con el algoritmo usado y una puntuación de confianza. Las señales deficientes no producen ningún número.',
      },
    },
  },
  how: {
    eyebrow: 'Cómo funciona la rPPG',
    title: 'Tu pulso es visible, aunque no a simple vista',
    description:
      'Con cada latido, el volumen de sangre en la microcirculación de la piel sube y baja, lo que cambia cuánta luz absorbe la piel. Estas variaciones son diminutas, muy por debajo de lo que puedes ver, pero una cámara las registra fotograma a fotograma.',
    step: 'Paso {n}',
    steps: {
      capture: {
        title: 'Capturar',
        text: 'Tu webcam graba vídeo normal a unos 30 fotogramas por segundo. Una iluminación estable y uniforme y una postura quieta dan la mejor señal.',
      },
      locate: {
        title: 'Localizar regiones de piel',
        text: 'Los puntos de referencia faciales identifican la piel bien irrigada (frente y mejillas) y excluyen los ojos, el pelo y el fondo.',
      },
      extract: {
        title: 'Extraer la señal del pulso',
        text: 'Los valores medios de rojo, verde y azul de esas regiones forman trazas de color. Un algoritmo rPPG separa el componente del pulso de los movimientos y los cambios de iluminación.',
      },
      assess: {
        title: 'Evaluar y luego informar',
        text: 'El filtrado paso banda y el análisis espectral estiman la frecuencia del pulso. Un control de calidad comprueba el movimiento, la iluminación y la relación señal/ruido, y retiene los resultados que no lo superan.',
      },
    },
  },
  technology: {
    eyebrow: 'Tecnología',
    title: 'Algoritmos revisados por pares en un motor modular',
    description:
      'Cuatro métodos rPPG consolidados se implementan como módulos independientes, documentados y probados, para poder compararlos —y añadir otros nuevos— sin reescribir la plataforma.',
    limitation: 'Limitación:',
    algorithms: {
      GREEN: {
        text: 'Usa el canal verde, donde la absorción de la hemoglobina ofrece el componente pulsátil más fuerte.',
        limitation: 'Sencillo y rápido, pero sensible al movimiento y a los cambios de luz.',
      },
      ICA: {
        text: 'Separación ciega de fuentes de las trazas RGB en componentes independientes; se selecciona la más periódica.',
        limitation: 'La selección del componente puede ser ambigua; necesita ventanas más largas.',
      },
      CHROM: {
        text: 'Proyecta las señales de color sobre ejes de crominancia que anulan los reflejos especulares con un modelo de tono de piel estandarizado.',
        limitation: 'Supone una iluminación con balance de blancos.',
      },
      POS: {
        text: 'Proyecta sobre un plano ortogonal al tono de piel, robusto a variaciones de intensidad sin supuestos fuertes.',
        limitation: 'Sigue degradándose con grandes movimientos de cabeza y con muy poca luz.',
      },
    },
    architecture: {
      browser: {
        title: 'Procesamiento en el navegador',
        text: 'Modo predeterminado. Los fotogramas se procesan localmente; solo los valores derivados pueden salir del dispositivo, y solo con consentimiento.',
      },
      server: {
        title: 'Procesamiento opcional en servidor',
        text: 'Para configuraciones de investigación que necesitan modelos más pesados; configurable por espacio de trabajo y nunca activado sin avisar.',
      },
      failure: {
        title: 'Fallo de medición explícito',
        text: 'Cuando la señal es insuficiente, el resultado es «no disponible» con un motivo; nunca se inventan valores.',
      },
    },
    limitsTitle: 'Limitaciones conocidas que tenemos en cuenta',
    limitsText:
      'Las mediciones con cámara se ven afectadas por el movimiento, la luz irregular o parpadeante, la frecuencia de fotogramas, el maquillaje y la pigmentación de la piel: la señal puede ser más débil en tonos de piel más oscuros, una limitación documentada en la literatura sobre rPPG. La variabilidad de la frecuencia del pulso (PRV) obtenida con cámara no equivale a la variabilidad de la frecuencia cardíaca (HRV) derivada de un ECG. Mostramos estos factores mediante puntuaciones de calidad y etiquetas en lugar de ocultarlos.',
  },
  features: {
    eyebrow: 'Funciones',
    title: 'Todo lo que necesita una medición cuidadosa',
    description:
      'Estamos lanzando BioVascular Pulse AI por etapas. Cada función muestra su estado actual, para que siempre sepas qué está disponible hoy.',
    items: {
      heartRate: {
        title: 'Frecuencia cardíaca sin contacto',
        text: 'Frecuencia del pulso a partir del vídeo facial mediante análisis en el dominio de la frecuencia con verificación por detección de picos, con una puntuación de confianza, o un fallo explícito cuando la señal no es suficiente.',
      },
      quality: {
        title: 'Evaluación de la calidad de la señal',
        text: 'Comprobaciones en vivo de la posición del rostro, la iluminación, el movimiento y la frecuencia de fotogramas guían cada sesión; cada resultado indica la relación señal/ruido, las ventanas aceptadas y la estabilidad.',
      },
      prv: {
        title: 'Variabilidad de la frecuencia del pulso (PRV)',
        text: 'Intervalo medio, SDNN, RMSSD y pNN50 a partir de los latidos detectados por la cámara, con el ruido estimado en su temporización; siempre etiquetado como PRV, nunca presentado como HRV basada en ECG.',
      },
      respiration: {
        title: 'Estimación de la frecuencia respiratoria',
        text: 'Frecuencia respiratoria a partir de la modulación de amplitud e intervalo del pulso, indicada solo cuando ambos indicadores coinciden.',
      },
      history: {
        title: 'Historial y tendencias',
        text: 'Un panel con periodos desde hoy hasta 90 días o personalizados, que distingue los valores medidos, estimados, experimentales y no disponibles.',
      },
      privacy: {
        title: 'Privacidad y control de la cuenta',
        text: 'Inicio de sesión seguro, gestión de sesiones activas y eliminación definitiva de tu historial de mediciones o de toda tu cuenta, en pocos clics.',
      },
      reports: {
        title: 'Informes y exportaciones',
        text: 'Exportaciones CSV de señales, ventanas, latidos y sesiones, e informes de participantes imprimibles con estados de los valores y limitaciones. Los informes PDF con marca están en desarrollo.',
      },
      engine: {
        title: 'Motor multialgoritmo',
        text: 'GREEN, CHROM, POS e ICA como módulos independientes y probados que se ejecutan en tu navegador, validados de forma cruzada con un motor de referencia en Python.',
      },
    },
  },
  solutions: {
    eyebrow: 'Soluciones',
    title: 'Cuatro entornos, un único modelo de privacidad',
    description:
      'Los espacios personal, profesional, de investigación y de empresa comparten el mismo motor y la misma regla: los datos solo los ven las personas autorizadas por su propietario.',
    personal: {
      eyebrow: 'Personal',
      title: 'Comprende tus propias señales',
      text: 'Haz una breve sesión con la webcam y sigue tu pulso e indicadores relacionados a lo largo de días y semanas, con cada valor claramente calificado.',
      points: [
        'Sesión guiada con indicaciones sobre la posición del rostro, la luz y el movimiento',
        'Historial, tendencias y comparación de sesiones',
        'Informes PDF personales',
        'Elimina tu historial de mediciones cuando quieras',
      ],
      cta: 'Crear una cuenta personal',
      status: 'Comprobación de cámara, señal del pulso y estimación de la frecuencia cardíaca disponibles en vista previa',
    },
    professional: {
      eyebrow: 'Profesional',
      title: 'Flujos de participantes basados en el consentimiento',
      text: 'Para coaches, terapeutas y profesionales del bienestar que miden a participantes con su permiso explícito y revocable.',
      points: [
        'Invitaciones a participantes con consentimiento registrado',
        'Acceso limitado a los participantes que te han autorizado',
        'Comparación de sesiones, informes imprimibles y exportaciones CSV',
        'Códigos de participante seudónimos; identificadores cifrados en reposo',
      ],
      cta: 'Crear una cuenta profesional',
      status: 'Participantes, enlaces de consentimiento, comparaciones e informes disponibles en vista previa',
    },
    research: {
      eyebrow: 'Investigación',
      title: 'Un espacio científico transparente',
      text: 'Inspecciona cada etapa del procesamiento, desde las trazas de color en bruto hasta el espectro de frecuencias, y compara algoritmos sobre la misma grabación.',
      points: [
        'Trazas RGB en bruto, onda rPPG extraída y espectro FFT',
        'POS, CHROM, GREEN e ICA lado a lado',
        'Parámetros configurables con limitaciones documentadas',
        'Visualización de artefactos de movimiento y exportación CSV',
      ],
      cta: 'Crear una cuenta de investigación',
      status: 'Espacio de investigación disponible en vista previa · se ejecuta en tu navegador',
    },
    enterprise: {
      eyebrow: 'Empresa',
      title: 'A escala de la organización, con la privacidad primero',
      text: 'Ofrece mediciones de bienestar sin contacto en todos los departamentos mientras cada persona mantiene el control de sus propios datos.',
      points: [
        'Gestión de la organización, los departamentos y los miembros',
        'Estadísticas anonimizadas, solo de miembros que lo aceptan, en grupos de al menos cinco',
        'Acceso API de solo lectura a esas estadísticas',
        'Preferencias de residencia de datos por organización',
      ],
      cta: 'Crear una organización',
      status: 'Espacio de organización disponible en vista previa · informes PDF en desarrollo',
      noteStrong: 'Sin vigilancia de empleados.',
      noteText:
        'No hay puntuación del rendimiento individual y los resultados individuales nunca se muestran al empleador. Cada miembro decide si sus resultados cuentan para las estadísticas de grupo anonimizadas.',
    },
  },
  pricing: {
    eyebrow: 'Precios',
    title: 'Empieza gratis. Crece cuando lo necesites.',
    description:
      'Todas las cuentas empiezan con el plan Gratuito. Los planes de pago se muestran con precios orientativos y se podrán comprar a medida que se lancen sus funciones.',
    interval: 'Periodo de facturación',
    monthly: 'Mensual',
    yearly: 'Anual',
    perSeat: '/ puesto',
    perMonth: '/ mes',
    perYear: '/ año',
    custom: 'A medida',
    monthsFree: { one: '{count} mes gratis', other: '{count} meses gratis' },
    loading: 'Cargando planes…',
    loadError: 'No se pudieron cargar los planes',
    retry: 'Reintentar',
    availableNow: 'Disponible ya',
    offline: 'Los pagos en línea aún no están activados.',
    taxes: 'Precios en USD, sin impuestos aplicables.',
    footerOnline: 'Los pagos los gestiona nuestro proveedor de pagos; cancela cuando quieras.',
    footerOffline: 'Los pagos en línea aún no están activados; las organizaciones pueden solicitarnos un plan por contrato.',
    cta: {
      free: 'Empezar análisis gratuito',
      pro: 'Crear cuenta pro',
      proNote: 'Después elige Profesional en Ajustes › Suscripción.',
      proOffline: 'Empieza con el plan Gratuito. Los pagos en línea aún no están activados.',
      team: 'Crear una organización',
      teamNote: 'Después elige los puestos en la pestaña Plan de la organización.',
      teamOffline: 'Empieza con el plan Gratuito (10 miembros). Los pagos en línea aún no están activados.',
      enterprise: 'Contactar con ventas',
      get: 'Obtener {plan}',
      getNote: 'Inicia sesión o crea una cuenta gratuita y luego elige el plan.',
      startOnFree: 'Empezar con el plan Gratuito',
    },
  },
  faq: {
    eyebrow: 'Preguntas frecuentes',
    title: 'Preguntas respondidas con claridad',
    items: [
      {
        q: '¿BioVascular Pulse AI es un dispositivo médico?',
        a: 'No. BioVascular Pulse AI es una plataforma orientada al bienestar y la investigación. No es un dispositivo médico, no proporciona diagnósticos y no sustituye la evaluación médica profesional. Si tienes dudas sobre tu salud, consulta a un profesional sanitario cualificado.',
      },
      {
        q: '¿Qué precisión tiene la medición del pulso con cámara?',
        a: 'Los estudios publicados muestran que la rPPG puede coincidir estrechamente con los sensores de contacto en condiciones controladas: buena luz, uniforme, y poco movimiento. La precisión baja con el movimiento, la luz escasa o parpadeante y las frecuencias de fotogramas bajas. Por eso cada resultado incluye una clase de calidad y una puntuación de confianza, y la plataforma indica «no disponible» en lugar de adivinar cuando la señal es insuficiente.',
      },
      {
        q: '¿Mi vídeo se sube a la nube?',
        a: 'No. De forma predeterminada, los fotogramas se procesan en tu navegador y nunca se suben ni se guardan. Solo los valores derivados —como una frecuencia del pulso estimada y las puntuaciones de calidad— pueden guardarse en tu cuenta, y solo tras tu consentimiento explícito.',
      },
      {
        q: '¿Cuál es la diferencia entre PRV y HRV?',
        a: 'La variabilidad de la frecuencia cardíaca (HRV) se mide a partir de la actividad eléctrica del corazón (ECG). La variabilidad de la frecuencia del pulso (PRV) se obtiene del ritmo de las ondas de pulso, en este caso a partir del vídeo. Están relacionadas pero no son equivalentes, por lo que los valores obtenidos con cámara siempre se etiquetan como PRV y se marcan como experimentales.',
      },
      {
        q: '¿Funciona con todos los tonos de piel?',
        a: 'Los métodos con cámara pueden producir una señal más débil en tonos de piel más oscuros, porque la melanina absorbe más la luz que transporta la información del pulso, una limitación documentada en la literatura sobre rPPG. Nuestro módulo de calidad de la señal avisa cuando la señal es demasiado débil en lugar de producir un número poco fiable, y la equidad entre tonos de piel forma parte de nuestro plan de validación.',
      },
      {
        q: '¿Puede mi empleador ver mis resultados?',
        a: 'No. Las organizaciones solo ven estadísticas de grupo anonimizadas, y solo de los miembros que deciden contribuir: cada cifra combina al menos a cinco personas y nadie puede ver quién participa. BioVascular Pulse AI no ofrece vigilancia de empleados ni puntuación del rendimiento individual.',
      },
      {
        q: '¿Qué necesito para hacer una medición?',
        a: 'Un ordenador, una tableta o un teléfono con webcam, un navegador reciente y un lugar bien iluminado donde puedas quedarte quieto durante un minuto. No se necesita ningún hardware adicional.',
      },
      {
        q: '¿Cómo elimino mis datos?',
        a: 'Desde los ajustes de tu cuenta puedes eliminar todo tu historial de mediciones o eliminar definitivamente tu cuenta, lo que borra tus datos personales. Los registros de auditoría de seguridad se conservan sin vínculo con tu identidad.',
      },
    ],
  },
  contact: {
    eyebrow: 'Contacto',
    title: 'Habla con el equipo',
    description:
      'Preguntas sobre la tecnología, colaboraciones de investigación, despliegues en empresas o tus datos: leemos todos los mensajes.',
    reply: 'Respondemos por correo electrónico, normalmente en dos días hábiles.',
    privacyNote: 'Tu mensaje solo se usa para responderte. Consulta nuestra <link>política de privacidad</link>.',
    dataRequests: 'Para solicitudes de protección de datos, elige «Privacidad y solicitud de datos».',
    topics: {
      GENERAL: 'Pregunta general',
      SALES: 'Empresa y ventas',
      RESEARCH: 'Colaboración de investigación',
      SUPPORT: 'Soporte de la cuenta',
      PRIVACY: 'Privacidad y solicitud de datos',
    },
    errors: {
      name: 'Introduce tu nombre.',
      email: 'Introduce una dirección de correo válida.',
      message: 'Escribe al menos 10 caracteres.',
      consent: 'Da tu consentimiento para que podamos tramitar tu mensaje.',
    },
    sentTitle: 'Mensaje enviado',
    sentText: 'Gracias: hemos recibido tu mensaje y te responderemos por correo electrónico.',
    name: 'Nombre',
    email: 'Correo electrónico',
    organization: 'Organización (opcional)',
    topic: 'Tema',
    message: 'Mensaje',
    consent:
      'Acepto que BioVascular Pulse AI guarde y use mi mensaje y mis datos de contacto para responder a mi solicitud.',
    send: 'Enviar mensaje',
  },
}
