import type { Plan } from '@/types/api'

import { getLocale, type OtherLocale } from './core'

interface PlanText {
  name: string
  description: string
  features: string[]
}

type Catalogue = Record<string, PlanText>

/**
 * Translations of the seeded plan catalogue, keyed by plan code. The API serves the English text;
 * a translation is used only while it still matches the plan's shape (same number of features),
 * so edits made to a plan in the database are never hidden behind a stale translation.
 */
const PLAN_TEXT: Record<OtherLocale, Catalogue> = {
  fr: {
    FREE: {
      name: 'Gratuit',
      description: 'Découvrez l’analyse du pouls sans contact, traitée dans votre navigateur.',
      features: [
        '10 sessions d’analyse par mois',
        'Historique des mesures sur 30 jours',
        'Tableau de bord de base',
        'Traitement dans le navigateur : la vidéo ne quitte jamais votre appareil',
      ],
    },
    PERSONAL: {
      name: 'Personnel',
      description: 'Pour les particuliers qui suivent leurs signaux physiologiques dans le temps.',
      features: [
        'Sessions d’analyse illimitées',
        'Historique des mesures sur 1 an',
        'Visualisations avancées',
        'Rapports de session en PDF',
      ],
    },
    PREMIUM: {
      name: 'Premium',
      description: 'Analyses personnelles avancées avec exports étendus.',
      features: [
        'Tout le contenu de Personnel',
        'Historique des mesures illimité',
        'Analyses avancées et comparaison de sessions',
        'Exports CSV et PDF étendus',
      ],
    },
    PROFESSIONAL: {
      name: 'Professionnel',
      description: 'Pour les praticiens travaillant avec des participants consentants.',
      features: [
        'Gestion des participants avec suivi des consentements',
        'Rapports PDF professionnels et exports CSV',
        'Espace d’équipe (jusqu’à 5 sièges)',
        'Comparaison de sessions par participant',
      ],
    },
    TEAM: {
      name: 'Équipe',
      description: 'Pour les organisations : services, statistiques anonymisées et accès API, facturé par siège.',
      features: [
        'Espace organisation avec services',
        'Statistiques anonymisées des membres volontaires',
        'Accès API en lecture seule aux statistiques',
        'Rapports PDF personnalisés',
        'Facturé par siège, 5 sièges minimum',
      ],
    },
    ENTERPRISE: {
      name: 'Entreprise',
      description: 'Déploiements à l’échelle de l’organisation avec des rapports agrégés respectueux de la vie privée.',
      features: [
        'Gestion de l’organisation et des services',
        'Rapports d’organisation agrégés et anonymisés',
        'Accès API',
        'Limites sur mesure et options de résidence des données',
        'Accord de traitement des données (DPA)',
      ],
    },
  },
  es: {
    FREE: {
      name: 'Gratuito',
      description: 'Descubre el análisis del pulso sin contacto con procesamiento en el navegador.',
      features: [
        '10 sesiones de análisis al mes',
        'Historial de mediciones de 30 días',
        'Panel básico',
        'Procesamiento en el navegador: el vídeo nunca sale de tu dispositivo',
      ],
    },
    PERSONAL: {
      name: 'Personal',
      description: 'Para personas que siguen sus señales fisiológicas a lo largo del tiempo.',
      features: [
        'Sesiones de análisis ilimitadas',
        'Historial de mediciones de 1 año',
        'Visualizaciones avanzadas',
        'Informes de sesión en PDF',
      ],
    },
    PREMIUM: {
      name: 'Premium',
      description: 'Analítica personal avanzada con exportaciones ampliadas.',
      features: [
        'Todo lo incluido en Personal',
        'Historial de mediciones ilimitado',
        'Analítica avanzada y comparación de sesiones',
        'Exportaciones CSV y PDF ampliadas',
      ],
    },
    PROFESSIONAL: {
      name: 'Profesional',
      description: 'Para profesionales que trabajan con participantes que han dado su consentimiento.',
      features: [
        'Gestión de participantes con seguimiento del consentimiento',
        'Informes PDF profesionales y exportaciones CSV',
        'Espacio de equipo (hasta 5 puestos)',
        'Comparación de sesiones por participante',
      ],
    },
    TEAM: {
      name: 'Equipo',
      description: 'Para organizaciones: departamentos, estadísticas anonimizadas y acceso API, facturado por puesto.',
      features: [
        'Espacio de organización con departamentos',
        'Estadísticas anonimizadas de los miembros que lo aceptan',
        'Acceso API de solo lectura a las estadísticas',
        'Informes PDF con marca',
        'Facturado por puesto, mínimo 5 puestos',
      ],
    },
    ENTERPRISE: {
      name: 'Empresa',
      description: 'Despliegues en toda la organización con informes agregados y centrados en la privacidad.',
      features: [
        'Gestión de la organización y los departamentos',
        'Informes de organización agregados y anonimizados',
        'Acceso API',
        'Límites personalizados y opciones de residencia de datos',
        'Acuerdo de tratamiento de datos (DPA)',
      ],
    },
  },
  de: {
    FREE: {
      name: 'Free',
      description: 'Kontaktlose Pulsanalyse mit Verarbeitung im Browser kennenlernen.',
      features: [
        '10 Analysesitzungen pro Monat',
        '30 Tage Messverlauf',
        'Basis-Dashboard',
        'Verarbeitung im Browser: Das Video verlässt nie Ihr Gerät',
      ],
    },
    PERSONAL: {
      name: 'Personal',
      description: 'Für Einzelpersonen, die ihre physiologischen Signale über die Zeit verfolgen.',
      features: ['Unbegrenzte Analysesitzungen', '1 Jahr Messverlauf', 'Erweiterte Visualisierungen', 'PDF-Sitzungsberichte'],
    },
    PREMIUM: {
      name: 'Premium',
      description: 'Erweiterte persönliche Auswertungen mit umfangreicheren Exporten.',
      features: [
        'Alles aus Personal',
        'Unbegrenzter Messverlauf',
        'Erweiterte Auswertungen und Sitzungsvergleich',
        'Erweiterte CSV- und PDF-Exporte',
      ],
    },
    PROFESSIONAL: {
      name: 'Professional',
      description: 'Für Fachleute, die mit einwilligenden Teilnehmenden arbeiten.',
      features: [
        'Teilnehmerverwaltung mit Einwilligungsnachweis',
        'Professionelle PDF-Berichte und CSV-Exporte',
        'Team-Arbeitsbereich (bis zu 5 Plätze)',
        'Sitzungsvergleich pro Teilnehmer',
      ],
    },
    TEAM: {
      name: 'Team',
      description: 'Für Organisationen: Abteilungen, anonymisierte Statistiken und API-Zugriff, pro Platz abgerechnet.',
      features: [
        'Organisationsbereich mit Abteilungen',
        'Anonymisierte Statistiken von zustimmenden Mitgliedern',
        'Lesender API-Zugriff auf die Statistiken',
        'Gebrandete PDF-Berichte',
        'Abrechnung pro Platz, mindestens 5 Plätze',
      ],
    },
    ENTERPRISE: {
      name: 'Enterprise',
      description: 'Organisationsweite Einführungen mit aggregierten, datenschutzfreundlichen Berichten.',
      features: [
        'Verwaltung von Organisation und Abteilungen',
        'Aggregierte, anonymisierte Organisationsberichte',
        'API-Zugriff',
        'Individuelle Limits und Optionen für den Datenstandort',
        'Auftragsverarbeitungsvertrag (AVV)',
      ],
    },
  },
  pt: {
    FREE: {
      name: 'Gratuito',
      description: 'Explore a análise de pulso sem contato com processamento no navegador.',
      features: [
        '10 sessões de análise por mês',
        'Histórico de medições de 30 dias',
        'Painel básico',
        'Processamento no navegador: o vídeo nunca sai do seu dispositivo',
      ],
    },
    PERSONAL: {
      name: 'Pessoal',
      description: 'Para quem acompanha seus sinais fisiológicos ao longo do tempo.',
      features: ['Sessões de análise ilimitadas', 'Histórico de medições de 1 ano', 'Visualizações avançadas', 'Relatórios de sessão em PDF'],
    },
    PREMIUM: {
      name: 'Premium',
      description: 'Análises pessoais avançadas com exportações ampliadas.',
      features: [
        'Tudo do plano Pessoal',
        'Histórico de medições ilimitado',
        'Análises avançadas e comparação de sessões',
        'Exportações CSV e PDF ampliadas',
      ],
    },
    PROFESSIONAL: {
      name: 'Profissional',
      description: 'Para profissionais que trabalham com participantes que deram consentimento.',
      features: [
        'Gestão de participantes com registro de consentimento',
        'Relatórios PDF profissionais e exportações CSV',
        'Espaço de equipe (até 5 assentos)',
        'Comparação de sessões por participante',
      ],
    },
    TEAM: {
      name: 'Equipe',
      description: 'Para organizações: departamentos, estatísticas anonimizadas e acesso via API, cobrado por assento.',
      features: [
        'Espaço da organização com departamentos',
        'Estatísticas anonimizadas dos membros que aceitam participar',
        'Acesso via API somente leitura às estatísticas',
        'Relatórios PDF com marca',
        'Cobrança por assento, mínimo de 5 assentos',
      ],
    },
    ENTERPRISE: {
      name: 'Empresa',
      description: 'Implantações em toda a organização com relatórios agregados e com privacidade em primeiro lugar.',
      features: [
        'Gestão da organização e dos departamentos',
        'Relatórios agregados e anonimizados da organização',
        'Acesso via API',
        'Limites personalizados e opções de residência de dados',
        'Acordo de processamento de dados (DPA)',
      ],
    },
  },
  it: {
    FREE: {
      name: 'Gratuito',
      description: 'Scopri l’analisi del polso senza contatto con elaborazione nel browser.',
      features: [
        '10 sessioni di analisi al mese',
        'Storico delle misurazioni di 30 giorni',
        'Dashboard di base',
        'Elaborazione nel browser: il video non lascia mai il tuo dispositivo',
      ],
    },
    PERSONAL: {
      name: 'Personale',
      description: 'Per chi segue i propri segnali fisiologici nel tempo.',
      features: ['Sessioni di analisi illimitate', 'Storico delle misurazioni di 1 anno', 'Visualizzazioni avanzate', 'Report di sessione in PDF'],
    },
    PREMIUM: {
      name: 'Premium',
      description: 'Analisi personali avanzate con esportazioni estese.',
      features: [
        'Tutto quanto incluso in Personale',
        'Storico delle misurazioni illimitato',
        'Analisi avanzate e confronto tra sessioni',
        'Esportazioni CSV e PDF estese',
      ],
    },
    PROFESSIONAL: {
      name: 'Professionale',
      description: 'Per professionisti che lavorano con partecipanti consenzienti.',
      features: [
        'Gestione dei partecipanti con tracciamento del consenso',
        'Report PDF professionali ed esportazioni CSV',
        'Area di team (fino a 5 postazioni)',
        'Confronto tra sessioni per partecipante',
      ],
    },
    TEAM: {
      name: 'Team',
      description: 'Per le organizzazioni: reparti, statistiche anonimizzate e accesso API, fatturato per postazione.',
      features: [
        'Area organizzazione con reparti',
        'Statistiche anonimizzate dai membri che aderiscono',
        'Accesso API in sola lettura alle statistiche',
        'Report PDF personalizzati',
        'Fatturato per postazione, minimo 5 postazioni',
      ],
    },
    ENTERPRISE: {
      name: 'Enterprise',
      description: 'Implementazioni in tutta l’organizzazione con report aggregati e attenti alla privacy.',
      features: [
        'Gestione di organizzazione e reparti',
        'Report dell’organizzazione aggregati e anonimizzati',
        'Accesso API',
        'Limiti personalizzati e opzioni di residenza dei dati',
        'Accordo sul trattamento dei dati (DPA)',
      ],
    },
  },
  nl: {
    FREE: {
      name: 'Gratis',
      description: 'Ontdek contactloze polsanalyse met verwerking in de browser.',
      features: [
        '10 analysesessies per maand',
        'Meetgeschiedenis van 30 dagen',
        'Basisdashboard',
        'Verwerking in de browser: video verlaat nooit je apparaat',
      ],
    },
    PERSONAL: {
      name: 'Persoonlijk',
      description: 'Voor wie de eigen fysiologische signalen in de tijd wil volgen.',
      features: ['Onbeperkt aantal analysesessies', 'Meetgeschiedenis van 1 jaar', 'Geavanceerde visualisaties', 'Sessierapporten in PDF'],
    },
    PREMIUM: {
      name: 'Premium',
      description: 'Geavanceerde persoonlijke analyses met uitgebreide exports.',
      features: [
        'Alles uit Persoonlijk',
        'Onbeperkte meetgeschiedenis',
        'Geavanceerde analyses en sessievergelijking',
        'Uitgebreide CSV- en PDF-exports',
      ],
    },
    PROFESSIONAL: {
      name: 'Professioneel',
      description: 'Voor professionals die werken met deelnemers die toestemming hebben gegeven.',
      features: [
        'Deelnemersbeheer met registratie van toestemming',
        'Professionele PDF-rapporten en CSV-exports',
        'Teamomgeving (tot 5 plaatsen)',
        'Sessievergelijking per deelnemer',
      ],
    },
    TEAM: {
      name: 'Team',
      description: 'Voor organisaties: afdelingen, geanonimiseerde statistieken en API-toegang, gefactureerd per plaats.',
      features: [
        'Organisatieomgeving met afdelingen',
        'Geanonimiseerde statistieken van leden die meedoen',
        'Alleen-lezen API-toegang tot de statistieken',
        'Gebrande PDF-rapporten',
        'Gefactureerd per plaats, minimaal 5 plaatsen',
      ],
    },
    ENTERPRISE: {
      name: 'Enterprise',
      description: 'Organisatiebrede uitrol met geaggregeerde rapportage waarin privacy voorop staat.',
      features: [
        'Beheer van organisatie en afdelingen',
        'Geaggregeerde, geanonimiseerde organisatierapporten',
        'API-toegang',
        'Limieten op maat en opties voor gegevensopslaglocatie',
        'Verwerkersovereenkomst (DPA)',
      ],
    },
  },
  ar: {
    FREE: {
      name: 'المجانية',
      description: 'استكشف تحليل النبض دون تلامس مع معالجة داخل المتصفح.',
      features: [
        '10 جلسات تحليل شهريًا',
        'سجل قياسات لمدة 30 يومًا',
        'لوحة تحكم أساسية',
        'معالجة داخل المتصفح: لا يغادر الفيديو جهازك أبدًا',
      ],
    },
    PERSONAL: {
      name: 'الشخصية',
      description: 'للأفراد الذين يتابعون إشاراتهم الفسيولوجية بمرور الوقت.',
      features: ['جلسات تحليل غير محدودة', 'سجل قياسات لمدة سنة', 'تصورات بيانية متقدمة', 'تقارير جلسات بصيغة PDF'],
    },
    PREMIUM: {
      name: 'المميزة',
      description: 'تحليلات شخصية متقدمة مع خيارات تصدير موسّعة.',
      features: ['كل ما في الخطة الشخصية', 'سجل قياسات غير محدود', 'تحليلات متقدمة ومقارنة الجلسات', 'تصدير موسّع بصيغتي CSV وPDF'],
    },
    PROFESSIONAL: {
      name: 'المهنية',
      description: 'للممارسين الذين يعملون مع مشاركين موافقين.',
      features: [
        'إدارة المشاركين مع تتبع الموافقة',
        'تقارير PDF مهنية وتصدير CSV',
        'مساحة عمل للفريق (حتى 5 مقاعد)',
        'مقارنة الجلسات لكل مشارك',
      ],
    },
    TEAM: {
      name: 'الفريق',
      description: 'للمؤسسات: أقسام وإحصاءات مجهّلة الهوية ووصول عبر API، بفوترة لكل مقعد.',
      features: [
        'مساحة مؤسسة مع أقسام',
        'إحصاءات مجهّلة الهوية من الأعضاء الموافقين',
        'وصول للقراءة فقط عبر API إلى الإحصاءات',
        'تقارير PDF بالعلامة التجارية',
        'فوترة لكل مقعد، بحد أدنى 5 مقاعد',
      ],
    },
    ENTERPRISE: {
      name: 'المؤسسات',
      description: 'نشر على مستوى المؤسسة مع تقارير مجمّعة تضع الخصوصية أولًا.',
      features: [
        'إدارة المؤسسة والأقسام',
        'تقارير مؤسسية مجمّعة ومجهّلة الهوية',
        'وصول عبر API',
        'حدود مخصصة وخيارات لموقع تخزين البيانات',
        'اتفاقية معالجة البيانات (DPA)',
      ],
    },
  },
  zh: {
    FREE: {
      name: '免费版',
      description: '体验在浏览器中处理的非接触式脉搏分析。',
      features: ['每月 10 次分析', '30 天测量历史', '基础控制台', '浏览器内处理：视频绝不离开您的设备'],
    },
    PERSONAL: {
      name: '个人版',
      description: '适合长期跟踪自身生理信号的个人用户。',
      features: ['不限次数的分析', '1 年测量历史', '高级可视化', 'PDF 会话报告'],
    },
    PREMIUM: {
      name: '高级版',
      description: '高级个人分析与扩展导出功能。',
      features: ['包含个人版全部功能', '不限时长的测量历史', '高级分析与会话比较', '扩展的 CSV 和 PDF 导出'],
    },
    PROFESSIONAL: {
      name: '专业版',
      description: '适合与已同意的参与者合作的从业者。',
      features: ['带同意追踪的参与者管理', '专业 PDF 报告和 CSV 导出', '团队空间（最多 5 个席位）', '按参与者比较会话'],
    },
    TEAM: {
      name: '团队版',
      description: '面向组织：部门、匿名统计和 API 访问，按席位计费。',
      features: ['带部门的组织空间', '来自自愿参与成员的匿名统计', '对统计数据的只读 API 访问', '品牌化 PDF 报告', '按席位计费，最少 5 个席位'],
    },
    ENTERPRISE: {
      name: '企业版',
      description: '覆盖整个组织的部署，提供隐私优先的汇总报告。',
      features: ['组织与部门管理', '汇总且匿名的组织报告', 'API 访问', '自定义限额和数据驻留选项', '数据处理协议（DPA）'],
    },
  },
  ja: {
    FREE: {
      name: 'Free',
      description: 'ブラウザ内処理による非接触の脈拍解析をお試しいただけます。',
      features: ['毎月 10 回の解析', '30 日間の測定履歴', '基本ダッシュボード', 'ブラウザ内処理：映像が端末の外に出ることはありません'],
    },
    PERSONAL: {
      name: 'Personal',
      description: '生理信号を継続的に追跡したい個人の方向け。',
      features: ['解析回数無制限', '1 年間の測定履歴', '高度な可視化', 'PDF セッションレポート'],
    },
    PREMIUM: {
      name: 'Premium',
      description: '拡張エクスポート付きの高度な個人向け分析。',
      features: ['Personal のすべての機能', '無期限の測定履歴', '高度な分析とセッション比較', '拡張された CSV・PDF エクスポート'],
    },
    PROFESSIONAL: {
      name: 'Professional',
      description: '同意を得た参加者と取り組む専門家向け。',
      features: ['同意管理付きの参加者管理', 'プロ向け PDF レポートと CSV エクスポート', 'チームワークスペース（最大 5 シート）', '参加者ごとのセッション比較'],
    },
    TEAM: {
      name: 'Team',
      description: '組織向け：部門、匿名統計、API アクセス。シート単位の課金。',
      features: ['部門付きの組織ワークスペース', '参加に同意したメンバーによる匿名統計', '統計への読み取り専用 API アクセス', 'ブランド付き PDF レポート', 'シート単位の課金（最低 5 シート）'],
    },
    ENTERPRISE: {
      name: 'Enterprise',
      description: 'プライバシーを重視した集計レポートによる、組織全体での導入。',
      features: ['組織・部門の管理', '集計・匿名化された組織レポート', 'API アクセス', 'カスタム上限とデータ保存場所の選択', 'データ処理契約（DPA）'],
    },
  },
}

/** Plan name, description and features in the interface language (falls back to the API's English text). */
export function localizedPlan(plan: Pick<Plan, 'code' | 'name' | 'description' | 'features'>): PlanText {
  const locale = getLocale()
  const text = locale === 'en' ? undefined : PLAN_TEXT[locale][plan.code]
  if (text && text.features.length === plan.features.length) return text
  return { name: plan.name, description: plan.description, features: plan.features }
}
