import type { Localized } from '@/i18n/core'

import type { LandingMessages } from './en'

export const pt: Localized<LandingMessages> = {
  hero: {
    badge: 'Fotopletismografia remota · Bem-estar e pesquisa',
    title: 'Entenda seus sinais fisiológicos.',
    titleAccent: 'Sem contato físico.',
    lead: 'O BioVascular Pulse AI transforma o vídeo de uma webcam comum em uma análise significativa de sinais fisiológicos usando fotopletismografia remota avançada.',
    cta: 'Começar análise gratuita',
    explore: 'Conhecer a tecnologia',
    trust: {
      browser: 'Vídeo processado no seu navegador por padrão',
      noFootage: 'As imagens brutas nunca são armazenadas',
      quality: 'Todo resultado traz uma pontuação de qualidade',
    },
  },
  visual: {
    concept: 'Conceito de extração do sinal',
    illustration: 'Ilustração',
    svgTitle: 'Ilustração de um rosto dentro de uma moldura de posicionamento com as regiões de pele da testa e das bochechas destacadas',
    forehead: 'ROI da testa',
    cheek: 'ROI da bochecha',
    waveform: 'Onda rPPG estilizada',
    noData: 'sem dados reais',
    caption: 'Visualização apenas ilustrativa — não é uma medição real.',
  },
  closing: {
    title: 'Inteligência fisiológica sem contato, <em>feita com cuidado</em>.',
    text: 'Crie hoje uma conta gratuita. Você estará pronto para a análise por webcam assim que ela for lançada — com suas configurações de privacidade já definidas.',
    cta: 'Começar análise gratuita',
  },
  availability: {
    available: 'Disponível',
    preview: 'Prévia',
    experimental: 'Prévia experimental',
    inDevelopment: 'Em desenvolvimento',
  },
  product: {
    eyebrow: 'Produto',
    title: 'Uma webcam. Um sinal mensurável. Limites honestos.',
    description:
      'O BioVascular Pulse AI analisa as mínimas mudanças de cor da pele do rosto causadas por cada batimento e informa apenas o que o sinal consegue sustentar — nunca mais.',
    pillars: {
      contactless: {
        title: 'Sem contato por concepção',
        text: 'Uma webcam comum substitui clipes de dedo e cintas peitorais. Fique parado sob boa luz por cerca de um minuto — nada toca a sua pele.',
      },
      privacy: {
        title: 'Arquitetura com privacidade em primeiro lugar',
        text: 'O processamento do sinal é executado no seu navegador. O vídeo bruto nunca sai do seu dispositivo, e os valores derivados só são armazenados com o seu consentimento explícito.',
      },
      transparent: {
        title: 'Transparência científica',
        text: 'Cada valor é rotulado como medido, estimado ou experimental, com o algoritmo usado e uma pontuação de confiança. Sinais ruins não geram nenhum número.',
      },
    },
  },
  how: {
    eyebrow: 'Como funciona a rPPG',
    title: 'Seu pulso é visível — só não a olho nu',
    description:
      'A cada batimento, o volume de sangue na microcirculação da pele sobe e desce, mudando quanta luz a pele absorve. Essas variações são minúsculas — muito abaixo do que se pode ver —, mas uma câmera as registra quadro a quadro.',
    step: 'Etapa {n}',
    steps: {
      capture: {
        title: 'Capturar',
        text: 'Sua webcam grava vídeo comum a cerca de 30 quadros por segundo. Iluminação estável e uniforme e uma postura parada dão o melhor sinal.',
      },
      locate: {
        title: 'Localizar as regiões de pele',
        text: 'Pontos de referência faciais identificam a pele bem irrigada — testa e bochechas —, excluindo olhos, cabelo e fundo.',
      },
      extract: {
        title: 'Extrair o sinal do pulso',
        text: 'Os valores médios de vermelho, verde e azul dessas regiões formam traços de cor. Um algoritmo rPPG separa o componente do pulso dos movimentos e das mudanças de luz.',
      },
      assess: {
        title: 'Avaliar e depois informar',
        text: 'Filtragem passa-banda e análise espectral estimam a frequência do pulso. Um controle de qualidade verifica movimento, iluminação e relação sinal-ruído — e retém os resultados que não passam.',
      },
    },
  },
  technology: {
    eyebrow: 'Tecnologia',
    title: 'Algoritmos revisados por pares em um motor modular',
    description:
      'Quatro métodos rPPG consagrados são implementados como módulos independentes, documentados e testados, para que possam ser comparados — e novos métodos adicionados — sem reescrever a plataforma.',
    limitation: 'Limitação:',
    algorithms: {
      GREEN: {
        text: 'Usa o canal verde, onde a absorção da hemoglobina dá o componente pulsátil mais forte.',
        limitation: 'Simples e rápido, mas sensível a movimento e mudanças de luz.',
      },
      ICA: {
        text: 'Separação cega de fontes dos traços RGB em componentes independentes; o mais periódico é selecionado.',
        limitation: 'A escolha do componente pode ser ambígua; precisa de janelas mais longas.',
      },
      CHROM: {
        text: 'Projeta os sinais de cor em eixos de crominância que cancelam reflexos especulares sob um modelo de tom de pele padronizado.',
        limitation: 'Pressupõe iluminação com balanço de branco.',
      },
      POS: {
        text: 'Projeta em um plano ortogonal ao tom de pele, robusto a variações de intensidade sem suposições fortes.',
        limitation: 'Ainda é prejudicado por grandes movimentos de cabeça e luz muito fraca.',
      },
    },
    architecture: {
      browser: {
        title: 'Processamento no navegador',
        text: 'Modo padrão. Os quadros são processados localmente; apenas valores derivados podem sair do dispositivo, e só com consentimento.',
      },
      server: {
        title: 'Processamento opcional no servidor',
        text: 'Para configurações de pesquisa que precisam de modelos mais pesados — configurável por espaço de trabalho, nunca ativado sem aviso.',
      },
      failure: {
        title: 'Falha de medição explícita',
        text: 'Quando o sinal é insuficiente, o resultado é “indisponível” com um motivo — valores nunca são inventados.',
      },
    },
    limitsTitle: 'Limitações conhecidas que levamos em conta',
    limitsText:
      'As medições por câmera são afetadas por movimento, luz irregular ou piscante, taxa de quadros, maquiagem e pigmentação da pele — o sinal pode ser mais fraco em tons de pele mais escuros, uma limitação documentada na literatura de rPPG. A variabilidade da frequência de pulso (PRV) obtida por câmera não equivale à variabilidade da frequência cardíaca (HRV) derivada do ECG. Mostramos esses fatores por meio de pontuações de qualidade e rótulos em vez de escondê-los.',
  },
  features: {
    eyebrow: 'Recursos',
    title: 'Tudo o que uma medição cuidadosa exige',
    description:
      'Estamos lançando o BioVascular Pulse AI em etapas. Cada recurso mostra seu status atual — para você sempre saber o que já está disponível hoje.',
    items: {
      heartRate: {
        title: 'Frequência cardíaca sem contato',
        text: 'Frequência de pulso a partir do vídeo do rosto, por análise no domínio da frequência com verificação por detecção de picos, informada com uma pontuação de confiança — ou uma falha explícita quando o sinal não é bom o suficiente.',
      },
      quality: {
        title: 'Avaliação da qualidade do sinal',
        text: 'Verificações ao vivo da posição do rosto, iluminação, movimento e taxa de quadros orientam cada sessão; cada resultado informa a relação sinal-ruído, as janelas aceitas e a estabilidade.',
      },
      prv: {
        title: 'Variabilidade da frequência de pulso (PRV)',
        text: 'Intervalo médio, SDNN, RMSSD e pNN50 a partir dos batimentos detectados pela câmera, com o ruído estimado na temporização — sempre rotulado como PRV, nunca apresentado como HRV baseada em ECG.',
      },
      respiration: {
        title: 'Estimativa da frequência respiratória',
        text: 'Frequência respiratória a partir da modulação de amplitude e de intervalo do pulso, informada apenas quando os dois indicadores concordam.',
      },
      history: {
        title: 'Histórico e tendências',
        text: 'Um painel com períodos de hoje até 90 dias ou personalizados, que distingue valores medidos, estimados, experimentais e indisponíveis.',
      },
      privacy: {
        title: 'Privacidade e controle da conta',
        text: 'Login seguro, gerenciamento de sessões ativas e exclusão definitiva do seu histórico de medições ou da conta inteira — em poucos cliques.',
      },
      reports: {
        title: 'Relatórios e exportações',
        text: 'Exportações CSV de sinais, janelas, batimentos e sessões, e relatórios de participantes para impressão com status dos valores e limitações. Relatórios PDF com marca estão em desenvolvimento.',
      },
      engine: {
        title: 'Motor multialgoritmo',
        text: 'GREEN, CHROM, POS e ICA como módulos independentes e testados executados no seu navegador, com validação cruzada contra um motor de referência em Python.',
      },
    },
  },
  solutions: {
    eyebrow: 'Soluções',
    title: 'Quatro ambientes, um único modelo de privacidade',
    description:
      'Os espaços pessoal, profissional, de pesquisa e empresarial compartilham o mesmo motor e a mesma regra: os dados só são vistos por pessoas autorizadas pelo seu dono.',
    personal: {
      eyebrow: 'Pessoal',
      title: 'Entenda seus próprios sinais',
      text: 'Faça uma breve sessão pela webcam e acompanhe seu pulso e indicadores relacionados ao longo de dias e semanas — com cada valor claramente qualificado.',
      points: [
        'Sessão guiada com retorno sobre posição do rosto, iluminação e movimento',
        'Histórico, tendências e comparação de sessões',
        'Relatórios PDF pessoais',
        'Exclua seu histórico de medições a qualquer momento',
      ],
      cta: 'Criar uma conta pessoal',
      status: 'Verificação da câmera, sinal do pulso e estimativa da frequência cardíaca disponíveis como prévia',
    },
    professional: {
      eyebrow: 'Profissional',
      title: 'Fluxos de participantes baseados em consentimento',
      text: 'Para coaches, terapeutas e profissionais de bem-estar que medem participantes com permissão explícita e revogável.',
      points: [
        'Convites a participantes com consentimento registrado',
        'Acesso limitado aos participantes que autorizaram você',
        'Comparação de sessões, relatórios para impressão e exportações CSV',
        'Códigos de participante pseudônimos; identificadores criptografados em repouso',
      ],
      cta: 'Criar uma conta profissional',
      status: 'Participantes, links de consentimento, comparações e relatórios disponíveis como prévia',
    },
    research: {
      eyebrow: 'Pesquisa',
      title: 'Um espaço científico transparente',
      text: 'Inspecione cada etapa do processamento — dos traços de cor brutos ao espectro de frequências — e compare algoritmos na mesma gravação.',
      points: [
        'Traços RGB brutos, onda rPPG extraída e espectro FFT',
        'POS, CHROM, GREEN e ICA lado a lado',
        'Parâmetros configuráveis com limitações documentadas',
        'Visualização de artefatos de movimento e exportação CSV',
      ],
      cta: 'Criar uma conta de pesquisa',
      status: 'Espaço de pesquisa disponível como prévia · executado no seu navegador',
    },
    enterprise: {
      eyebrow: 'Empresa',
      title: 'Em toda a organização, com privacidade em primeiro lugar',
      text: 'Ofereça medições de bem-estar sem contato em todos os departamentos, enquanto cada pessoa mantém o controle dos próprios dados.',
      points: [
        'Gestão da organização, dos departamentos e dos membros',
        'Estatísticas anonimizadas, apenas de membros que aceitam participar, em grupos de pelo menos cinco',
        'Acesso via API somente leitura a essas estatísticas',
        'Preferências de residência de dados por organização',
      ],
      cta: 'Criar uma organização',
      status: 'Espaço da organização disponível como prévia · relatórios PDF em desenvolvimento',
      noteStrong: 'Nenhuma vigilância de funcionários.',
      noteText:
        'Não há pontuação de desempenho individual, e os resultados individuais nunca são mostrados ao empregador. Cada membro decide se seus resultados entram nas estatísticas anonimizadas do grupo.',
    },
  },
  pricing: {
    eyebrow: 'Preços',
    title: 'Comece grátis. Cresça quando precisar.',
    description:
      'Toda conta começa no plano Gratuito. Os planos pagos são exibidos com preços indicativos e serão liberados para compra conforme seus recursos forem lançados.',
    interval: 'Periodicidade de cobrança',
    monthly: 'Mensal',
    yearly: 'Anual',
    perSeat: '/ assento',
    perMonth: '/ mês',
    perYear: '/ ano',
    custom: 'Sob medida',
    monthsFree: { one: '{count} mês grátis', other: '{count} meses grátis' },
    loading: 'Carregando planos…',
    loadError: 'Não foi possível carregar os planos',
    retry: 'Tentar novamente',
    availableNow: 'Disponível agora',
    offline: 'Os pagamentos online ainda não estão ativados.',
    taxes: 'Preços em USD, sem os impostos aplicáveis.',
    footerOnline: 'Os pagamentos são processados pelo nosso provedor de pagamentos; cancele quando quiser.',
    footerOffline: 'Os pagamentos online ainda não estão ativados; organizações podem nos pedir um plano por contrato.',
    cta: {
      free: 'Começar análise gratuita',
      pro: 'Criar conta pro',
      proNote: 'Depois escolha Profissional em Configurações › Assinatura.',
      proOffline: 'Começa no plano Gratuito. Os pagamentos online ainda não estão ativados.',
      team: 'Criar uma organização',
      teamNote: 'Depois escolha os assentos na aba Plano da organização.',
      teamOffline: 'Começa no plano Gratuito (10 membros). Os pagamentos online ainda não estão ativados.',
      enterprise: 'Falar com vendas',
      get: 'Assinar {plan}',
      getNote: 'Entre ou crie uma conta gratuita e depois escolha o plano.',
      startOnFree: 'Começar no plano Gratuito',
    },
  },
  faq: {
    eyebrow: 'Perguntas frequentes',
    title: 'Perguntas respondidas com clareza',
    items: [
      {
        q: 'O BioVascular Pulse AI é um dispositivo médico?',
        a: 'Não. O BioVascular Pulse AI é uma plataforma voltada ao bem-estar e à pesquisa. Não é um dispositivo médico, não fornece diagnóstico e não substitui a avaliação médica profissional. Se tiver preocupações com a sua saúde, consulte um profissional de saúde qualificado.',
      },
      {
        q: 'Qual a precisão da medição do pulso por câmera?',
        a: 'Pesquisas publicadas mostram que a rPPG pode concordar de perto com sensores de contato em condições controladas — luz boa e uniforme e pouco movimento. A precisão cai com movimento, luz fraca ou piscante e taxas de quadros baixas. Por isso cada resultado traz uma classe de qualidade e uma pontuação de confiança, e a plataforma informa “indisponível” em vez de adivinhar quando o sinal é insuficiente.',
      },
      {
        q: 'Meu vídeo é enviado para a nuvem?',
        a: 'Não. Por padrão, os quadros de vídeo são processados no seu navegador e nunca são enviados nem armazenados. Apenas valores derivados — como uma frequência de pulso estimada e pontuações de qualidade — podem ser salvos na sua conta, e somente após o seu consentimento explícito.',
      },
      {
        q: 'Qual a diferença entre PRV e HRV?',
        a: 'A variabilidade da frequência cardíaca (HRV) é medida a partir da atividade elétrica do coração (ECG). A variabilidade da frequência de pulso (PRV) é derivada do ritmo das ondas de pulso — aqui, a partir do vídeo. Elas são relacionadas, mas não equivalentes; por isso os valores obtidos por câmera são sempre rotulados como PRV e marcados como experimentais.',
      },
      {
        q: 'Funciona para todos os tons de pele?',
        a: 'Os métodos por câmera podem gerar um sinal mais fraco em tons de pele mais escuros, porque a melanina absorve mais a luz que carrega a informação do pulso — uma limitação documentada na literatura de rPPG. Nosso módulo de qualidade do sinal avisa quando o sinal está fraco demais em vez de gerar um número pouco confiável, e a equidade entre tons de pele faz parte do nosso plano de validação.',
      },
      {
        q: 'Meu empregador pode ver meus resultados?',
        a: 'Não. As organizações só veem estatísticas de grupo anonimizadas, e apenas de membros que escolhem contribuir — cada número reúne pelo menos cinco pessoas, e ninguém consegue ver quem participa. O BioVascular Pulse AI não oferece vigilância de funcionários nem pontuação de desempenho individual.',
      },
      {
        q: 'Do que preciso para fazer uma medição?',
        a: 'Um computador, tablet ou celular com webcam, um navegador recente e um local bem iluminado onde você possa ficar parado por cerca de um minuto. Nenhum hardware adicional é necessário.',
      },
      {
        q: 'Como excluo meus dados?',
        a: 'Nas configurações da conta, você pode excluir todo o seu histórico de medições ou excluir definitivamente a sua conta, o que apaga seus dados pessoais. Os registros de auditoria de segurança são mantidos sem vínculo com a sua identidade.',
      },
    ],
  },
  contact: {
    eyebrow: 'Contato',
    title: 'Fale com a equipe',
    description:
      'Dúvidas sobre a tecnologia, colaborações de pesquisa, implantações em empresas ou seus dados — lemos todas as mensagens.',
    reply: 'Respondemos por e-mail, geralmente em até dois dias úteis.',
    privacyNote: 'Sua mensagem é usada apenas para responder a você. Veja nossa <link>política de privacidade</link>.',
    dataRequests: 'Para solicitações de proteção de dados, escolha “Privacidade e solicitação de dados”.',
    topics: {
      GENERAL: 'Dúvida geral',
      SALES: 'Empresas e vendas',
      RESEARCH: 'Colaboração de pesquisa',
      SUPPORT: 'Suporte à conta',
      PRIVACY: 'Privacidade e solicitação de dados',
    },
    errors: {
      name: 'Informe seu nome.',
      email: 'Informe um endereço de e-mail válido.',
      message: 'Escreva pelo menos 10 caracteres.',
      consent: 'Dê seu consentimento para que possamos processar sua mensagem.',
    },
    sentTitle: 'Mensagem enviada',
    sentText: 'Obrigado — recebemos sua mensagem e responderemos por e-mail.',
    name: 'Nome',
    email: 'E-mail',
    organization: 'Organização (opcional)',
    topic: 'Assunto',
    message: 'Mensagem',
    consent:
      'Concordo que o BioVascular Pulse AI armazene e use minha mensagem e meus dados de contato para responder à minha solicitação.',
    send: 'Enviar mensagem',
  },
}
