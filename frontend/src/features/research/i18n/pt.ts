import type { Localized } from '@/i18n/core'

import type { ResearchMessages } from './en'

export const pt: Localized<ResearchMessages> = {
  page: {
    title: 'Espaço de pesquisa',
    preview: 'Pré-visualização',
    subtitle: 'Inspecione cada etapa do processamento e compare algoritmos na mesma gravação, com parâmetros ajustáveis.',
    infoTitle: 'Executado no seu navegador',
    infoText:
      'As gravações são analisadas neste dispositivo; nada é enviado nem armazenado. Resultados obtidos com parâmetros diferentes dos padrão servem apenas para exploração e não são usados em nenhuma outra parte do produto.',
    workspace: 'espaço de pesquisa',
    analysing: 'Analisando…',
    failed: 'A análise falhou.',
    detailsFor: 'Detalhes de',
  },
  recording: {
    title: 'Gravação',
    description: 'A última gravação da análise ao vivo nesta aba, ou um arquivo de amostras de cor exportado antes.',
    useLast: 'Usar a última gravação',
    import: 'Importar amostras de cor (CSV)',
    none: 'Ainda não há gravação nesta aba: grave uma na análise ao vivo ou importe um arquivo.',
    liveName: 'Gravação ao vivo de {date}',
    samples: { one: '{count} amostra', other: '{count} amostras' },
    camera: 'câmera {fps} fps',
    cameraUnknown: 'taxa de quadros da câmera desconhecida',
  },
  file: {
    'not-samples': 'Este não é um arquivo de amostras de cor. Use “Amostras de cor brutas (CSV)” exportado da análise ao vivo.',
    empty: 'O arquivo não contém amostras.',
    'too-long': 'O arquivo é longo demais (mais de uma hora de amostras).',
    'bad-row': 'A linha {line} não é uma linha de amostra válida.',
    order: 'Os carimbos de tempo devem ser crescentes (linha {line}).',
    'too-large': 'O arquivo tem mais de 20 MB.',
    unreadable: 'Não foi possível ler o arquivo.',
  },
  params: {
    title: 'Parâmetros',
    description: 'Os valores padrão são as configurações validadas da análise ao vivo.',
    defaults: 'Padrão',
    exploratory: 'Exploratório',
    apply: 'Aplicar',
    reset: 'Restaurar padrões',
    labels: {
      bandLowHz: 'Banda passante a partir de (Hz)',
      bandHighHz: 'Banda passante até (Hz)',
      filterOrder: 'Ordem do filtro',
      windowS: 'Janela de frequência cardíaca (s)',
      minWindowSnrDb: 'SNR mínima por janela (dB)',
      maxTimingNoiseMs: 'Limite de ruído temporal PRV (ms)',
      minDepthToNoise: 'Amplitude respiratória ÷ ruído (×)',
    },
    range: '{label} deve estar entre {lo} e {hi}.',
    integer: 'A ordem do filtro deve ser um número inteiro.',
    band: 'A banda passante deve começar abaixo do seu fim.',
  },
  comparison: {
    title: 'Comparação de algoritmos',
    description:
      'Os quatro métodos nas mesmas amostras, com os parâmetros abaixo. As medidas experimentais são indicadas como tal na análise ao vivo.',
    caption: 'Resultados por algoritmo',
    algorithm: 'Algoritmo',
    heartRate: 'Frequência cardíaca',
    confidence: 'Confiança',
    windows: 'Janelas',
    breathing: 'Respiração',
    notComputed: 'Não calculado',
    noValue: 'Sem valor · {reason}',
  },
  traces: {
    title: 'Traços de cor da pele',
    description:
      'Cor média das regiões de pele por quadro após reamostragem uniforme, em % de variação em relação à média. Exibição simplificada; o CSV tem todas as amostras.',
    red: 'Vermelho',
    green: 'Verde',
    blue: 'Azul',
    label: 'Canal {channel}, variação em %',
  },
  waves: {
    title: 'Ondas de pulso',
    description: 'Saída filtrada e normalizada (z) de cada algoritmo; o sombreado âmbar marca possíveis artefatos de movimento.',
    unavailable: 'Indisponível: {message}',
    flat: 'Sinal plano: sem variação.',
    label: 'Onda de pulso {id}',
  },
  spectra: {
    title: 'Espectros de potência',
    description:
      'Periodograma com janela de Hann de cada onda completa dentro da banda passante, normalizado pelo seu maior pico. A linha tracejada marca a estimativa de frequência cardíaca, quando existe.',
    label: 'Espectro de potência {id}',
    power: 'potência relativa',
    none: 'Sem espectro (nenhum sinal utilizável).',
  },
  exports: {
    title: 'Exportações',
    description: 'Geradas neste navegador. Motor {engine}.',
    signals: 'Sinais (CSV)',
    windows: 'Janelas de frequência cardíaca {algorithm} (CSV)',
    beats: 'Batimentos {algorithm} (CSV)',
    parameters: 'Parâmetros (JSON)',
  },
}
