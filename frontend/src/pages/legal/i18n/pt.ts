import type { LegalMessages } from './en'

export const pt: LegalMessages = {
  eyebrow: 'Jurídico',
  updated: 'Última atualização: {date}',
  draftTitle: 'Documento provisório',
  draftText:
    'Este texto descreve como a plataforma funciona atualmente e está pendente de revisão jurídica antes do lançamento comercial.',
  translationNote: 'Tradução para fins informativos. Em caso de divergência, prevalece a versão em inglês.',
  questions: 'Dúvidas? <link>Fale conosco</link>.',
  documents: {
    privacy: {
      title: 'Política de privacidade',
      sections: [
        {
          heading: 'Nossa abordagem',
          body: 'O BioVascular Pulse AI foi projetado com base na minimização de dados. Coletamos apenas o necessário para manter sua conta e, com o seu consentimento, armazenar medições fisiológicas derivadas.',
        },
        {
          heading: 'O que nunca coletamos por padrão',
          body: 'Vídeo bruto da webcam. No modo de processamento padrão, os quadros de vídeo são analisados no seu navegador e nunca são enviados nem armazenados.',
        },
        {
          heading: 'O que armazenamos',
          items: [
            'Dados da conta: e-mail, nome, função e preferências de idioma e fuso horário.',
            'Credenciais: sua senha, armazenada apenas como hash Argon2id com sal.',
            'Dados de sessão: para cada dispositivo conectado, um token de sessão em hash, uma descrição do navegador e um endereço IP truncado (anonimizado).',
            'Medições derivadas — somente após o seu consentimento: valores como frequência de pulso estimada, pontuações de qualidade do sinal, algoritmo e data e hora.',
            'Registros de consentimento: o que você aceitou, qual versão da política e quando.',
            'Eventos de auditoria de segurança (logins, alterações de senha, exclusões) com endereços IP truncados.',
            'Mensagens que você nos envia pelo formulário de contato.',
          ],
        },
        {
          heading: 'Bases legais (RGPD/LGPD)',
          body: 'Execução de contrato para manter sua conta; consentimento explícito (art. 9.º, n.º 2, alínea a) do RGPD) para o tratamento de dados fisiológicos; interesse legítimo para registros de segurança. Você pode retirar o consentimento a qualquer momento, sem afetar a licitude do tratamento anterior.',
        },
        {
          heading: 'Seus direitos',
          body: 'Você pode acessar e corrigir seu perfil, excluir seu histórico de medições e excluir definitivamente sua conta em Configurações. Também pode solicitar uma cópia dos seus dados, a limitação do tratamento ou se opor a ele entrando em contato com o assunto “Privacidade e solicitação de dados”. Você tem o direito de apresentar reclamação à autoridade de proteção de dados competente.',
        },
        {
          heading: 'Segurança',
          body: 'Os dados são criptografados em trânsito (TLS). Identificadores sensíveis em texto livre também são criptografados na camada da aplicação. O acesso é restrito por função, e os dados de cada organização ficam isolados.',
        },
        {
          heading: 'Retenção',
          body: 'Os dados da conta são mantidos enquanto ela existir. Excluir a conta apaga seus dados pessoais; os eventos de auditoria de segurança são mantidos sem vínculo com a sua identidade.',
        },
      ],
    },
    terms: {
      title: 'Termos de serviço',
      sections: [
        {
          heading: 'O serviço',
          body: 'O BioVascular Pulse AI oferece software de análise sem contato de sinais fisiológicos para fins de bem-estar e pesquisa. Os recursos são lançados em etapas; os marcados como “em desenvolvimento” ou “experimental” podem mudar ou ser retirados.',
        },
        {
          heading: 'Não é aconselhamento médico',
          body: '{disclaimer} Não use o serviço para tomar decisões médicas nem em emergências.',
        },
        {
          heading: 'Sua conta',
          body: 'Você é responsável por manter suas credenciais em sigilo e pela exatidão das informações fornecidas. Usuários profissionais e empresariais devem obter consentimento válido de cada participante que medirem.',
        },
        {
          heading: 'Uso aceitável',
          body: 'Você não pode usar o serviço para monitorar pessoas sem o conhecimento ou o consentimento delas, para pontuar o desempenho individual de funcionários ou para tentar acessar dados de outros usuários ou organizações.',
        },
        {
          heading: 'Planos e cobrança',
          body: 'Toda conta começa no plano Gratuito. Os planos pagos e seus preços são indicativos até o lançamento da cobrança; você nunca será cobrado sem assinar explicitamente.',
        },
        {
          heading: 'Encerramento',
          body: 'Você pode excluir sua conta a qualquer momento em Configurações. Podemos suspender contas que violem estes termos.',
        },
      ],
    },
    disclaimer: {
      title: 'Aviso médico',
      sections: [
        { heading: 'Finalidade', body: '{disclaimer}' },
        {
          heading: 'Limitações da medição',
          body: 'As medições por câmera (rPPG) são afetadas por movimento, iluminação, qualidade da câmera, taxa de quadros, maquiagem e pigmentação da pele. Os resultados podem ser imprecisos mesmo quando os indicadores de qualidade do sinal são favoráveis.',
        },
        {
          heading: 'PRV não é HRV',
          body: 'A variabilidade da frequência de pulso obtida a partir do vídeo não equivale à variabilidade da frequência cardíaca obtida de um eletrocardiograma (ECG) e é apresentada como um resultado experimental.',
        },
        {
          heading: 'Indicadores relacionados ao estresse',
          body: 'Uma webcam não pode diagnosticar estresse psicológico. Qualquer indicador relacionado ao estresse oferecido no futuro será rotulado como experimental e acompanhado de suas limitações.',
        },
        {
          heading: 'Procure atendimento profissional',
          body: 'Se você tiver sintomas ou preocupações com a sua saúde, consulte um profissional de saúde qualificado. Em uma emergência, ligue para os serviços de emergência locais.',
        },
      ],
    },
  },
}
