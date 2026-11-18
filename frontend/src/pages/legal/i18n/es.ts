import type { LegalMessages } from './en'

export const es: LegalMessages = {
  eyebrow: 'Legal',
  updated: 'Última actualización: {date}',
  draftTitle: 'Documento provisional',
  draftText:
    'Este texto describe cómo funciona actualmente la plataforma y está pendiente de revisión por asesores jurídicos antes del lanzamiento comercial.',
  translationNote: 'Traducción orientativa. En caso de discrepancia, prevalece la versión en inglés.',
  questions: '¿Tienes preguntas? <link>Contáctanos</link>.',
  documents: {
    privacy: {
      title: 'Política de privacidad',
      sections: [
        {
          heading: 'Nuestro enfoque',
          body: 'BioVascular Pulse AI está diseñado en torno a la minimización de datos. Solo recopilamos lo necesario para gestionar tu cuenta y, con tu consentimiento, para guardar mediciones fisiológicas derivadas.',
        },
        {
          heading: 'Lo que nunca recopilamos por defecto',
          body: 'El vídeo en bruto de la webcam. En el modo de procesamiento predeterminado, los fotogramas se analizan en tu navegador y nunca se suben ni se guardan.',
        },
        {
          heading: 'Lo que guardamos',
          items: [
            'Datos de la cuenta: correo electrónico, nombre, rol y preferencias de idioma y zona horaria.',
            'Credenciales: tu contraseña, guardada únicamente como hash Argon2id con sal.',
            'Datos de sesión: para cada dispositivo con sesión iniciada, un token de sesión con hash, una descripción del navegador y una dirección IP truncada (anonimizada).',
            'Mediciones derivadas — solo tras tu consentimiento: valores como la frecuencia del pulso estimada, las puntuaciones de calidad de la señal, el algoritmo y las marcas de tiempo.',
            'Registros de consentimiento: qué aceptaste, qué versión de la política y cuándo.',
            'Eventos de auditoría de seguridad (inicios de sesión, cambios de contraseña, eliminaciones) con direcciones IP truncadas.',
            'Los mensajes que nos envías mediante el formulario de contacto.',
          ],
        },
        {
          heading: 'Bases jurídicas (RGPD)',
          body: 'Ejecución del contrato para gestionar tu cuenta; consentimiento explícito (art. 9.2.a) para el tratamiento de datos fisiológicos; interés legítimo para los registros de seguridad. Puedes retirar tu consentimiento en cualquier momento sin que ello afecte a la licitud del tratamiento previo.',
        },
        {
          heading: 'Tus derechos',
          body: 'Puedes acceder a tu perfil y corregirlo, eliminar tu historial de mediciones y eliminar definitivamente tu cuenta desde Ajustes. También puedes solicitar una copia de tus datos, la limitación del tratamiento u oponerte a él contactándonos con el tema «Privacidad y solicitud de datos». Tienes derecho a presentar una reclamación ante tu autoridad de control.',
        },
        {
          heading: 'Seguridad',
          body: 'Los datos se cifran en tránsito (TLS). Los identificadores sensibles en texto libre se cifran además a nivel de aplicación. El acceso está restringido por rol y los datos de cada organización están aislados.',
        },
        {
          heading: 'Conservación',
          body: 'Los datos de la cuenta se conservan mientras exista tu cuenta. Eliminar la cuenta borra tus datos personales; los eventos de auditoría de seguridad se conservan sin vínculo con tu identidad.',
        },
      ],
    },
    terms: {
      title: 'Términos del servicio',
      sections: [
        {
          heading: 'El servicio',
          body: 'BioVascular Pulse AI ofrece software de análisis sin contacto de señales fisiológicas con fines de bienestar e investigación. Las funciones se lanzan por etapas; las marcadas como «en desarrollo» o «experimental» pueden cambiar o retirarse.',
        },
        {
          heading: 'No es consejo médico',
          body: '{disclaimer} No uses el servicio para tomar decisiones médicas ni en emergencias.',
        },
        {
          heading: 'Tu cuenta',
          body: 'Eres responsable de mantener la confidencialidad de tus credenciales y de la exactitud de la información que proporcionas. Los usuarios profesionales y de empresa deben obtener un consentimiento válido de cada participante al que midan.',
        },
        {
          heading: 'Uso aceptable',
          body: 'No puedes usar el servicio para vigilar a personas sin su conocimiento o consentimiento, para puntuar el rendimiento individual de empleados ni para intentar acceder a datos de otros usuarios u organizaciones.',
        },
        {
          heading: 'Planes y facturación',
          body: 'Todas las cuentas empiezan con el plan Gratuito. Los planes de pago y sus precios son orientativos hasta que se active la facturación; nunca se te cobrará sin una suscripción explícita.',
        },
        {
          heading: 'Terminación',
          body: 'Puedes eliminar tu cuenta en cualquier momento desde Ajustes. Podemos suspender las cuentas que incumplan estos términos.',
        },
      ],
    },
    disclaimer: {
      title: 'Aviso médico',
      sections: [
        { heading: 'Finalidad', body: '{disclaimer}' },
        {
          heading: 'Limitaciones de la medición',
          body: 'Las mediciones con cámara (rPPG) se ven afectadas por el movimiento, la iluminación, la calidad de la cámara, la frecuencia de fotogramas, el maquillaje y la pigmentación de la piel. Los resultados pueden ser inexactos incluso cuando los indicadores de calidad de la señal son favorables.',
        },
        {
          heading: 'La PRV no es la HRV',
          body: 'La variabilidad de la frecuencia del pulso obtenida del vídeo no equivale a la variabilidad de la frecuencia cardíaca obtenida de un electrocardiograma (ECG) y se presenta como un resultado experimental.',
        },
        {
          heading: 'Indicadores relacionados con el estrés',
          body: 'Una webcam no puede diagnosticar el estrés psicológico. Cualquier indicador relacionado con el estrés que se ofrezca en el futuro se etiquetará como experimental e irá acompañado de sus limitaciones.',
        },
        {
          heading: 'Busca atención profesional',
          body: 'Si tienes síntomas o dudas sobre tu salud, consulta a un profesional sanitario cualificado. En caso de emergencia, llama a los servicios de emergencia locales.',
        },
      ],
    },
  },
}
