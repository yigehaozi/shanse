import { LEGAL_EFFECTIVE_DATE,
  LEGAL_UPDATED_DATE, LEGAL_POLICY_VERSION, type LegalLocaleBundle } from '../legalTypes'

export const LEGAL_DOCS_PT: LegalLocaleBundle = {
  terms: {
    kind: 'terms',
    code: 'DOC // 01',
    title: 'Termos de serviço',
    subtitle: 'TERMS OF SERVICE · {siteTitle}',
    lead: 'Estes Termos de serviço regulam o acesso e uso de {siteTitle} ({siteUrl}), incluindo páginas, APIs, contas de membros, Fórum aberto, Mercado Shanshi, Cofre de UID e Arcade Shanshi.',
    takeaways: [
      'Marcar o consentimento no cadastro confirma idade mínima de 16 anos (ou idade legal de consentimento digital) e aceitação destes Termos, da Política de privacidade e das Regras da comunidade.',
      'Você mantém todos os direitos autorais sobre artigos, comentários e mídias originais; {siteTitle} recebe apenas licença não exclusiva para hospedagem, busca e distribuição RSS/JSON.',
      'Shanshi ({currencySymbol}), 30 níveis, 50 molduras, 138 medalhas, cupons e UIDs especiais são benefícios virtuais sem valor monetário — sem recarga, saque ou comércio por dinheiro real.',
      'Os 6 jogos do Arcade (/arcade) são verificados no servidor sem apostas reais; bots, múltiplas contas e jogos de azar reais são estritamente proibidos.',
    ],
    sections: [
      {
        id: 't-acceptance',
        num: '01',
        title: 'Escopo e aceitação dos Termos',
        paragraphs: [
          'Bem-vindo à {siteTitle} (URL canônica {siteUrl}, host {siteHost}, doravante o «Site»). Estes Termos formam um acordo vinculativo para todos os recursos editoriais, comunitários, de identidade digital, pontos virtuais, Arcade e API.',
          'Ao navegar, comentar, escrever no livro de visitas, assinar a newsletter, enviar pedidos de links ou domínios ou marcar o consentimento no cadastro, você aceita estes Termos junto à Política de privacidade e às Regras da comunidade (parte integrante deste acordo).',
          'O cadastro exige pelo menos 16 anos ou a idade mínima legal de consentimento digital na sua jurisdição.',
        ],
      },
      {
        id: 't-account-uid',
        num: '02',
        title: 'Conta, UID numérico, segurança e limites de clientes',
        paragraphs: [
          'Conforme a política operacional, o Site pode combinar cadastro aberto, aprovação manual, códigos de administrador e convites de membros (/i/:code). Exige-se nome de usuário válido, e-mail ativo e senha com ao menos 8 caracteres; é proibido se passar pela equipe ou usar rotas reservadas.',
          'Cada membro recebe um UID numérico único (a partir de 1000 pulando padrões raros/reservados) e cartão público (/u/:uid). UIDs comuns e especiais são identificadores internos de uso e jamais podem ser vendidos, alugados ou acumulados por dinheiro ou bens.',
        ],
        subsections: [
          {
            title: 'Credenciais, 2FA e responsabilidade da conta',
            paragraphs: [
              'Senhas são armazenadas somente como hashes scrypt com sal. Em /me?tab=security você pode ativar 2FA TOTP, gerenciar códigos de recuperação e encerrar sessões ativas.',
              'Salvo falha comprovada de segurança no servidor, todas as ações sob suas credenciais são atribuídas ao titular. Em caso de acesso indevido, encerre sessões, troque a senha e contate {contactEmail}.',
            ],
          },
          {
            title: 'Extensões de navegador e limites de automação',
            paragraphs: [
              'Leitura normal, busca, assinatura de RSS / JSON Feed e extensões comuns de leitura são permitidas.',
              'Scraping em massa, evasão de verificações de segurança, limites dinâmicos ou controles de acesso, cadastro ou postagem por scripts, check-in automático e bots no Arcade são proibidos e resultam em confisco imediato dos ganhos.',
            ],
          },
        ],
      },
      {
        id: 't-lifecycle',
        num: '03',
        title: 'Suspensão, sanções e consequências da exclusão de conta',
        paragraphs: [
          'Violações seguem nossa escala de 4 níveis (remoção, ocultamento, silêncio na seção, estorno de Shanshi irregulares, revogação de convites/Arcade, suspensão temporária ou banimento permanente) registrada em auditoria imutável.',
          'Você pode solicitar exclusão da conta em {contactEmail} após verificação de identidade e encerramento de recompensas Q&A abertas.',
        ],
        bullets: [
          'Exclusão definitiva: e-mail, hash de senha, segredo 2FA, códigos de recuperação, sessões e dados privados são apagados de forma irreversível.',
          'Continuidade pública: tópicos e respostas públicos anteriores podem permanecer anonimizados como «Membro excluído».',
          'Extinção de benefícios virtuais: saldo Shanshi ({currencySymbol}), itens, molduras, medalhas, selo e direitos de UID encerram sem indenização; o nome de usuário anterior permanece reservado.',
        ],
      },
      {
        id: 't-ugc-ip',
        num: '04',
        title: 'Conteúdo gerado por usuários (UGC), direitos autorais e denúncias',
        paragraphs: [
          'Você mantém integralmente os direitos autorais de seus artigos, comentários, tópicos, respostas, enquetes, recursos, selos e imagens originais.',
          'Você concede à {siteTitle} uma licença mundial, não exclusiva e gratuita (sublicenciável apenas à hospedagem, CDN e backups) para armazenar, exibir, indexar e distribuir conteúdo público por RSS / JSON Feed. A remoção encerra a licença para o futuro (salvo caches, backups e obrigações legais).',
          'Você declara possuir os direitos necessários; software pirata, arquivos sem licença e payloads maliciosos são de responsabilidade exclusiva de quem os envia.',
          'Textos editoriais próprios, código-fonte, emblema Duplo-S, ícones vetoriais suíços desenhados à mão e os três temas visuais permanecem protegidos por direitos autorais.',
        ],
        callout: {
          tone: 'info',
          title: 'Canal de notificação de direitos autorais',
          body: 'Envie comprovante de titularidade, URLs exatas e contato para {contactEmail} para pronta análise e remoção ou bloqueio.',
        },
      },
      {
        id: 't-circles',
        num: '05',
        title: 'Fórum aberto, moderação de seções, recompensas Q&A e recursos',
        paragraphs: [
          'O Fórum (/forum, /f/:slug, /t/:id) adota uma estrutura plana de seções de nível único (públicas, restritas e privadas) com 6 formatos: Discussão, Q&A com recompensa, Enquete, Recurso, Atividade e Debate.',
          'Moderadores principais e designados mantêm a ordem local de sua seção (fixar, destacar, trancar, ocultar, silenciar) sob revisão final da administração do Site.',
        ],
        bullets: [
          'Recompensas Q&A: bloqueadas atomicamente em {currencySymbol} na publicação e transferidas irreversivelmente ao aceitar a melhor resposta.',
          'Desbloqueio de recursos: entre 5 e 100 {currencySymbol} (90 % autor / 10 % queimado anti-inflação). Em fraudes confirmadas, receitas são estornadas e devolvidas.',
          'Gorjetas: instantâneas e irreversíveis; proibido usar para transferir pontos entre múltiplas contas.',
        ],
      },
      {
        id: 't-economy',
        num: '06',
        title: 'Economia virtual Shanshi ({currencySymbol}), 30 níveis, Mercado e UID',
        paragraphs: [
          'Inclui Shanshi ({currencySymbol}), 30 níveis (LV.1–LV.30), 65 itens funcionais e privilégios (passes @AI, destaques multicolores, gorjetas sem taxa, caixas direcionadas, conjuntos temáticos e espaços de medalhas), 51 molduras, 92 estilos permanentes de identidade (36 apelidos, 24 cartões, 20 selos, 12 filetes laterais), 139 medalhas e Cofre de UID (/shanshi), com livro-razão imutável exportável em CSV em 10 idiomas.',
          'Compras de itens, molduras, medalhas, selos, trocas de nome e UID são definitivas. Remoções de tópicos promovidos por violação não geram reembolso.',
          'Podemos ajustar tabelas, limites, preços ou suspender recursos virtuais para controle anti-inflação sem compensação financeira, e confiscar saldos ilícitos.',
        ],
        callout: {
          tone: 'important',
          title: 'Declaração de valor monetário zero',
          body: 'Shanshi ({currencySymbol}), níveis, molduras, medalhas, cupons, selos e UIDs especiais existem exclusivamente na {siteTitle} ({siteHost}), não possuem valor fiduciário e jamais podem ser comprados, sacados ou negociados por dinheiro ou bens.',
        },
      },
      {
        id: 't-arcade',
        num: '07',
        title: 'Arcade Shanshi (/arcade): imparcialidade e aviso de não aposta',
        paragraphs: [
          'O Arcade oferece 6 minijogos em pontos virtuais: Caixa da Pedreira, Decifrador, Minas Shanshi, Roda da Fortuna, Blackjack e Cascata Hi-Lo, com rankings.',
          'Todos os resultados e garantias são calculados no servidor por aleatoriedade criptográfica; limites e multiplicadores são divulgados nas Regras.',
          'Jogos probabilísticos podem render média inferior à entrada; jogue com moderação. Bots, replays e conluio resultam em banimento permanente.',
        ],
        callout: {
          tone: 'warning',
          title: 'Entretenimento sem apostas reais',
          body: 'O Arcade usa apenas pontos virtuais sem valor monetário ({currencySymbol}) e jamais oferece depósitos, pagamentos em dinheiro ou prêmios físicos.',
        },
      },
      {
        id: 't-external',
        num: '08',
        title: 'Links amigos, RSS, vitrine de domínios e controle GeoIP',
        paragraphs: [
          'Sites externos em Links (/links) e no leitor RSS são independentes; não garantimos disponibilidade, legalidade ou privacidade.',
          'A vitrine de domínios (/domains) e seu formulário são apenas informativos e não constituem proposta vinculante ou custódia.',
          'Pode vigorar controle regional GeoIP; visitantes afetados por falso positivo podem recorrer pelo formulário integrado.',
        ],
      },
      {
        id: 't-disclaimer',
        num: '09',
        title: 'Disponibilidade, isenção e limitação de responsabilidade',
        paragraphs: [
          'Na extensão máxima legal, o Site é fornecido gratuitamente «no estado em que se encontra» sem garantia de operação ininterrupta ou guarda perpétua. Mantenha backups locais de textos importantes.',
          'Não nos responsabilizamos por danos indiretos ou lucros cessantes decorrentes de manutenção, falhas de rede/CDN, força maior ou ataques.',
          'Opiniões e códigos de membros refletem somente seus autores.',
          'O assistente de IA integrado à comunidade (@ai) gera respostas auxiliares somente quando mencionado explicitamente por um membro autenticado. As respostas geradas por IA podem conter imprecisões ou informações desatualizadas e não constituem aconselhamento profissional, jurídico, médico ou financeiro; cabe ao usuário verificá-las. Caso haja cobrança em Shanshi por consulta e a chamada ao modelo falhe, o valor é estornado automaticamente.',
          'Os membros podem cadastrar opcionalmente chaves de acesso (Passkeys) em /me?tab=security para entrar sem senha via chave pública. A busca interna e os resumos de tópicos do @ai abrangem exclusivamente conteúdos públicos não criptografados; as missões iniciais de uso único (incluindo a medalha 3D e a moldura animada exclusivas, sem valor monetário e intransferíveis), desafios semanais de Shanshi, seguimento de criadores e resumos semanais automáticos também seguem estes Termos.',
        ],
      },
      {
        id: 't-changes',
        num: '10',
        title: 'Alterações, divisibilidade e contato',
        paragraphs: [
          'Mudanças substanciais elevam a versão (atual v' +
            LEGAL_POLICY_VERSION +
            '), entram no histórico e solicitam reconfirmação em /me?tab=security.',
          'A invalidade de uma cláusula não afeta as demais.',
          'Contato jurídico e direitos autorais: {contactEmail}.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Mercado 2.0 expandido para 209 itens virtuais sem valor monetário: 92 estilos de identidade (36 apelidos, 24 cartões, 20 selos e 12 novos filetes laterais), 4 caixas direcionadas, 3 conjuntos temáticos de 4 peças (reembolso automático de 50 % SS em duplicatas), passes e cota diária @AI, destaques multicolores, escudo de gorjeta sem taxa, pacotes arcade e ampliação permanente dos espaços de medalhas 3D (3→5 máx.).',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Lançados 31 estilos permanentes de identidade (cores de apelido, temas de cartão e acabamentos de selo) mais a caixa misteriosa de estilo; 47 itens funcionais no catálogo.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Catálogo do Mercado ampliado para 46 itens funcionais: cartão crítico aleatório de check-in, escudo de sequência, bônus de atividade 24h ×2, bônus semanal ×1.5, cupons de desconto, reinício de impulso e itens de Minas/Blackjack.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Incluídas disposições sobre as missões iniciais de uso único em todo o site e os colecionáveis exclusivos de conclusão (medalha 3D e moldura animada, sem valor monetário e intransferíveis).',
      },
      {
        version: '2026.11.29.3',
        date: '2026-11-29',
        summary:
          'Adicionado login opcional via GitHub e Google, conclusão de cadastro em 1 passo com aceite obrigatório e gestão de vínculo em Segurança (apenas identificador básico e e-mail verificado; sem retenção de tokens externos).',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Incluídas disposições sobre acesso sem senha com Passkeys, escopo estritamente público de busca e resumos @ai, desafios semanais de Shanshi (sem valor monetário), seguimento de criadores e envio automático de resumo semanal.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Evolução da comunidade para o modo Fórum aberto (/forum, /f/:slug, /t/:id) com estrutura plana de seções de nível único, detalhando publicação direta em seções públicas, gestão administrativa de seções, fixação global, destaques, edição de respostas e compatibilidade com links antigos.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Adicionados termo de isenção e estorno automático para o assistente @ai, além da reserva do nome de usuário ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publicação completa em 10 capítulos dos Termos de serviço: UIDs numéricos, limites de clientes, exclusão de conta, UGC/direitos autorais, Círculos/recompensas/recursos, economia Shanshi de 30 níveis e Arcade sem apostas.',
      },
    ],
  },

  privacy: {
    kind: 'privacy',
    code: 'DOC // 02',
    title: 'Política de privacidade',
    subtitle: 'PRIVACY POLICY · {siteTitle}',
    lead: 'A {siteTitle} ({siteUrl}) adota minimização estrita de dados e transparência técnica: categorias coletadas, chaves reais de Cookie/localStorage/sessionStorage, criptografia, retenção e seus direitos.',
    takeaways: [
      'Nunca vendemos ou alugamos dados pessoais: zero SDKs publicitários e zero cookies de rastreamento entre sites.',
      'Senhas com scrypt, segredos 2FA com AES-256-GCM, cookies HttpOnly + SameSite=Strict e remoção automática de metadados EXIF em imagens.',
      'Analítica própria sem cookies no Umami ({umamiHost}); opt-out em um clique para este navegador na seção 05.',
      'Gerencie perfil, sessões ativas, e-mails e exportação CSV em 10 idiomas em /me ou escreva para exportação completa ou exclusão da conta.',
    ],
    sections: [
      {
        id: 'p-overview',
        num: '01',
        title: 'Compromisso de privacidade e controlador',
        paragraphs: [
          'A privacidade orienta a arquitetura da {siteTitle} ({siteUrl}). O operador independente mantém banco de dados próprio e nunca negocia informações com redes de anúncios ou corretores de dados.',
          'Esta política cobre páginas, contas, Fórum, Mercado, Arcade, newsletters e formulários. Contato: {contactEmail}.',
        ],
      },
      {
        id: 'p-collection',
        num: '02',
        title: 'Informações coletadas',
        paragraphs: [
          'Coletamos apenas o mínimo estritamente necessário. Se o administrador ativar o login opcional via GitHub ou Google e você o escolher, apenas seu identificador externo, nome público, URL de avatar e e-mail verificado são lidos na autorização; não retemos tokens externos de acesso nem oferecemos mensagens diretas privadas.',
        ],
        subsections: [
          {
            title: 'Dados fornecidos diretamente por você',
            bullets: [
              'Conta e perfil: usuário, nome de exibição, e-mail, senha (apenas hash scrypt), bio, site e avatar enviado.',
              'Credenciais 2FA: segredo TOTP cifrado com AES-256-GCM e hashes dos códigos de recuperação.',
              'Publicações e formulários: artigos, tópicos/respostas, enquetes, comentários, livro de visitas, newsletter (dupla confirmação), pedidos de links/domínios e recursos GeoIP.',
            ],
          },
          {
            title: 'Dados de segurança registrados automaticamente',
            bullets: [
              'Endereço IP: limites dinâmicos, proteção contra força bruta, registro de auditoria, controle regional de acesso, comprovação de consentimento e controle antimulticontas.',
              'Metadados de sessão: datas, User-Agent e IP (somente um hash unidirecional do token é salvo; gestão em /me?tab=security).',
              'Registro legal: versão aceita, data/hora e IP.',
            ],
          },
          {
            title: 'Registros comunitários e econômicos',
            bullets: [
              'Identidade: UID numérico, 30 níveis, molduras, medalhas, selo e vínculos de convite.',
              'Livro-razão e Arcade: registro imutável Shanshi ({currencySymbol}) com exportação CSV, inventário, recompensas, partidas, rankings e notificações.',
            ],
          },
        ],
      },
      {
        id: 'p-purpose',
        num: '03',
        title: 'Finalidades do tratamento',
        paragraphs: ['Os dados servem estritamente às finalidades abaixo, jamais para perfilamento publicitário:'],
        bullets: [
          'Autenticação, 2FA, gestão de sessões, publicação, busca e RSS.',
          'Integridade da economia e Arcade: contabilidade atômica, limites diários e antifraude.',
          'Segurança contra ataques, spam, XSS e auditoria verificável de moderação.',
          'Envio de e-mails solicitados ou autorizados com descadastro em um clique via HMAC.',
        ],
      },
      {
        id: 'p-cookies',
        num: '04',
        title: 'Inventário completo de cookies, localStorage e sessionStorage',
        paragraphs: [
          'Usamos apenas cookies próprios essenciais para sessão e idioma SSR; aparência e rascunhos permanecem no seu dispositivo:',
        ],
        table: {
          caption: 'Tabela 1: Cookies e chaves reais de armazenamento em {siteTitle} ({siteHost})',
          headers: ['Tipo', 'Chave exata', 'Finalidade e segurança', 'Retenção'],
          monoCols: [1],
          rows: [
            ['Cookie essencial', 'wwwss_member_session', 'Sessão de membro (Path=/api; HttpOnly; SameSite=Strict; Secure)', '7 dias ou logout'],
            ['Cookie essencial', 'guestbook_session', 'Sessão do console administrativo (HttpOnly; SameSite=Strict; Secure)', '24 h ou logout'],
            ['Cookie essencial', 'wwwss_oauth_tx / wwwss_oauth_pending', 'Estado temporário de autorização e tíquete de cadastro em 1 passo durante login com GitHub / Google (Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Secure)', 'Até 10 min; limpo imediatamente'],
            ['Cookie funcional', 'wwwss_lang', 'Idioma escolhido entre 10 idiomas (SSR sem cintilação)', 'Até limpeza'],
            ['localStorage', 'wwwss-skin / wwwss-theme / wwwss-default-skin', 'Tema (Swiss/Minimal/Paper) e modo claro/escuro', 'Apenas local'],
            ['localStorage', 'wwwss-read-width / wwwss-read-font / progresso e favoritos', 'Largura, fonte, posição de leitura e favoritos', 'Apenas local'],
            ['localStorage', 'wwwss_arcade_sound / wwwss_arcade_turbo', 'Áudio e modo turbo do Arcade', 'Apenas local'],
            ['localStorage', 'Rascunhos / assinatura visitante / buscas / wwwss-dismissed-ann', 'Proteção de rascunhos, assinatura e avisos dispensados', 'Apenas local'],
            ['localStorage', 'wwwss-auth-sync / wwwss-member-signed-out / cache nav', 'Sincronização entre abas e cache de navegação', 'Apenas local'],
            ['localStorage', 'umami.disabled / wwwss-admin-browser', 'Desativa integralmente a telemetria anônima Umami', 'Apenas local'],
            ['sessionStorage', 'wwwss-unlock:<slug> / posição de rolagem', 'Desbloqueio temporário de artigo protegido e scroll', 'Ao fechar a aba'],
          ],
        },
      },
      {
        id: 'p-analytics-thirdparty',
        num: '05',
        title: 'Analítica própria e infraestrutura de terceiros',
        paragraphs: ['Os dados principais ficam em servidor próprio; abaixo constam todos os componentes técnicos envolvidos:'],
        bullets: [
          'Umami próprio sem cookies ({umamiHost}): estatísticas agregadas (/observatory) sem vincular contas; desative em um clique abaixo.',
          'Cloudflare Edge: criptografia HTTPS/TLS, cache estático, mitigação DDoS e código de país CF-IPCountry.',
          'Base GeoIP local offline: verificação no servidor sem expor seu IP a APIs desnecessárias.',
          'Gravatar opcional: apenas sem avatar enviado e com e-mail cadastrado; enviar avatar em /me?tab=profile hospeda tudo localmente.',
          'SMTP e Webhooks: exclusivos para e-mails transacionais, assinaturas confirmadas e alertas do operador.',
          'Assistente de IA da comunidade (@ai, apenas sob menção voluntária): somente quando um membro autenticado menciona @ai no Fórum, comentários de artigos ou livro de visitas o servidor envia o trecho público do tópico/artigo, o contexto público da conversa e a pergunta ao provedor de LLM configurado pela administração. Conteúdos pagos bloqueados, rascunhos não publicados, e-mails, credenciais, tokens de sessão e endereços IP são estritamente excluídos; evite informar dados pessoais sensíveis nas consultas a @ai.',
          'Passkeys, biblioteca sincronizada, eventos em tempo real e cache offline: as Passkeys opcionais armazenam apenas sua chave pública no servidor (dados biométricos nunca saem do dispositivo). Para membros autenticados, favoritos, trechos grifados, rascunhos não publicados e perfis seguidos são sincronizados com segurança e apagados no encerramento da conta. Notificações e avisos de novas respostas utilizam fluxo de eventos em tempo real; o resumo semanal automático é enviado somente a assinantes confirmados com link de descadastro em um clique; e o navegador armazena em cache offline ativos estáticos e páginas públicas visitadas, excluindo sempre APIs privadas e o painel administrativo.',
        ],
        widget: 'umami-optout',
      },
      {
        id: 'p-security',
        num: '06',
        title: 'Armazenamento e princípios de segurança',
        paragraphs: [
          'Os dados principais ficam em banco de dados isolado no servidor com backups consistentes periódicos e controle estrito de acesso. Para evitar burlas direcionadas, limites exatos e mecanismos internos de defesa não são divulgados publicamente.',
        ],
        bullets: [
          'Proteção de credenciais: senhas são armazenadas apenas como hashes unidirecionais com sal; segredos 2FA são criptografados; tokens de sessão e e-mail ficam apenas em formato hash.',
          'Transporte e verificação privada: HTTPS/TLS obrigatório, controle de acesso estrito, limites dinâmicos, verificação humana privada própria (sem CAPTCHA publicitário de terceiros, sem cookies de rastreamento nem impressão digital) e saneamento de texto rico.',
          'Remoção de EXIF: validação de integridade e recodificação removendo automaticamente GPS e dados de câmera.',
        ],
      },
      {
        id: 'p-retention',
        num: '07',
        title: 'Prazos de retenção e escopo de exclusão',
        paragraphs: ['Mantemos os dados apenas pelo tempo necessário ao serviço, contabilidade e auditoria:'],
        table: {
          caption: 'Tabela 2: Controles de proteção e prazos padrão em {siteTitle}',
          headers: ['Categoria', 'Proteção', 'Prazo padrão'],
          monoCols: [],
          rows: [
            ['Perfil e registro legal', 'Hash com sal, 2FA criptografado e isolamento', 'Vigência da conta; campos privados apagados ao encerrar'],
            ['Sessões e tokens de e-mail', 'Apenas hash unidirecional sem texto plano', 'Expiram automaticamente; revogação imediata no logout'],
            ['Artigos, tópicos e respostas', 'Saneamento de texto e remoção EXIF', 'Até exclusão; anonimizado após encerramento'],
            ['Livro Shanshi, recompensas e Arcade', 'Registro imutável somente anexação', 'Conciliação e antifraude; desvinculado do e-mail ao encerrar'],
            ['Logs de auditoria', 'Somente anexação, acesso admin', 'Retenção prolongada para segurança e recursos'],
            ['Estado temporário anti-abuso e verificação', 'Estado efêmero sem dados pessoais nem impressão digital', 'Removido automaticamente após breve janela de segurança'],
          ],
        },
        subsections: [
          {
            title: 'Escopo na exclusão de conta',
            paragraphs: ['Após verificação do pedido enviado para {contactEmail}, executa-se esta limpeza irreversível:'],
            bullets: [
              'Exclusão permanente: e-mail, hash de senha, segredo 2FA e códigos, sessões, bio, avatar, preferências, convites não usados e rascunhos.',
              'Extinção: saldo Shanshi ({currencySymbol}), itens, molduras, medalhas, selo e UID especial; o usuário permanece reservado.',
              'Anonimização: publicações públicas passam a «Membro excluído» e lançamentos multipartes ficam desidentificados.',
            ],
          },
        ],
      },
      {
        id: 'p-rights',
        num: '08',
        title: 'Seus direitos e controles de autoatendimento',
        paragraphs: [
          'Respeitamos acesso, retificação, portabilidade, revogação de consentimento e exclusão. Use os atalhos abaixo ou escreva para {contactEmail} (prazo usual de 7 dias úteis).',
        ],
        widget: 'privacy-rights',
      },
      {
        id: 'p-children-updates',
        num: '09',
        title: 'Menores, transferências internacionais e revisões',
        paragraphs: [
          'O Site não se destina a menores de 16 anos. Responsáveis legais podem solicitar exclusão imediata via {contactEmail}.',
          'Devido à CDN global, o tráfego criptografado pode cruzar fronteiras sob proteção equivalente.',
          'Qualquer mudança em dados ou chaves de armazenamento é refletida simultaneamente nos 10 idiomas com incremento de versão.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Detalhada a minimização de dados no login opcional via GitHub / Google e os cookies temporários de autorização (wwwss_oauth_tx, wwwss_oauth_pending), sem retenção de tokens externos e com desvinculação a qualquer momento.',
      },
      {
        version: '2026.11.29.2',
        date: '2026-11-29',
        summary:
          'Detalhadas as credenciais públicas de Passkeys, sincronização em nuvem de favoritos/trechos/rascunhos, seguimento de criadores, fluxo em tempo real, descadastro do resumo automático, escopo público do @ai e cache estático offline.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Inclusão das chaves locais de preferência de exibição do fórum (wwwss-forum-view, wwwss-forum-last-board) e do armazenamento de progresso de leitura, itens salvos, acompanhamento de tópicos e seções seguidas.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Incluída a transparência sobre envio de contexto público a provedores de LLM e exclusões de privacidade ao acionar @ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publicação completa em 9 capítulos da Política de privacidade: 3 categorias de coleta, 10 chaves reais de Cookie/armazenamento, opt-out Umami, prazos e escopo de exclusão.',
      },
    ],
  },

  rules: {
    kind: 'rules',
    code: 'DOC // 03',
    title: 'Regras e manual da comunidade',
    subtitle: 'COMMUNITY RULES & OPERATIONAL HANDBOOK · {siteTitle}',
    lead: 'A {siteTitle} ({siteUrl}) valoriza ordem, moderação e diálogo sincero. Este manual reúne proibições e moderação em 4 níveis junto às regras ao vivo de contas, convites, 6 formatos, proteção anti-abuso, Shanshi ({currencySymbol}), 30 níveis, Mercado e 6 jogos de Arcade.',
    takeaways: [
      'Respeito e diálogo construtivo; tolerância zero com ilegalidades, assédio/doxxing, spam, enxurrada de IA e scripts.',
      'Recompensas Shanshi ({currencySymbol}), 30 níveis, consumos do Mercado e 6 jogos do Arcade sincronizam ao vivo nesta página.',
      'Proibição total de múltiplas contas e comércio por dinheiro real de contas, convites, pontos, itens ou UIDs.',
      'Governança em duas camadas, auditoria imutável, escala de 4 níveis e canal independente de recursos.',
    ],
    sections: [
      {
        id: 'r-ethos',
        num: '01',
        title: 'Valores comunitários e etiqueta básica',
        paragraphs: [
          'A {siteTitle} une escrita independente, Fórum aberto, cartões UID e economia comunitária sem dinheiro real.',
          'Critique ideias e código, nunca pessoas; pesquise antes de perguntar oferecendo contexto reproduzível e cite fontes e licenças.',
        ],
      },
      {
        id: 'r-account-invite',
        num: '02',
        title: 'Contas, nomes de usuário e responsabilidade por convites',
        paragraphs: [
          'Uma conta principal por pessoa física. É proibido emprestar, compartilhar ou transferir contas.',
        ],
        subsections: [
          {
            title: 'Usuário, perfil e segurança',
            bullets: [
              'Proibidos usuários apenas numéricos, rotas reservadas (admin, api, terms, privacy, rules etc.) e falsas identidades oficiais.',
              'Usuário, apelido, bio e selo devem ser livres de insultos, discriminação ou obscenidade.',
              'Senha mínima de 8 caracteres; recomenda-se ativar 2FA em /me?tab=security. Links de verificação expiram em 24 h.',
              'Troca de usuário via cartão do Mercado (150 {currencySymbol} padrão), espera de 30 dias (zerável por cartão).',
            ],
          },
          {
            title: 'Links de convite e dever de zelo',
            bullets: [
              'Cotas, usos por link e validade são geridos em /me?tab=invites (revogar devolve vagas não usadas).',
              'Compartilhe /i/:code apenas com conhecidos confiáveis; venda ou divulgação pública em massa é proibida.',
              'Se um convidado for banido por spam, fraude ou ataques, seus links e cotas podem ser revogados com sanções vinculadas.',
            ],
          },
        ],
      },
      {
        id: 'r-posting-limits',
        num: '03',
        title: 'Seis formatos de tópicos e proteção anti-abuso',
        paragraphs: [
          'Leia as diretrizes da seção de destino (/forum), escolha o formato adequado e evite títulos vazios ou duplicados.',
        ],
        subsections: [
          {
            title: 'Guia dos 6 formatos estruturados',
            bullets: [
              'Discussão: título claro e argumentação estruturada.',
              'Q&A com recompensa (10–5.000 {currencySymbol}): inclua passos mínimos e aceite a melhor resposta; proibida autoaceitação com multicontas.',
              'Enquete: opções neutras; sem manipulação nem assédio.',
              'Recurso: informe autor e licença; desbloqueio 5–100 {currencySymbol} (90 % autor / 10 % queimado). Proibidos links falsos ou pirataria.',
              'Atividade: data, local/formato e vagas exatos.',
              'Debate: argumentos fundamentados com respeito ao lado oposto.',
            ],
          },
          {
            title: 'Limites dinâmicos e proteção contra automação',
            paragraphs: [
              'Para prevenir força bruta, cadastros em massa, spam e abuso de recursos, autenticação, postagens, envios e formulários públicos são protegidos por limites dinâmicos e verificação humana privada.',
            ],
            bullets: [
              'Exceder a frequência permitida limita temporariamente as solicitações (aguarde e tente novamente). Os limites exatos e regras internas são ajustados dinamicamente e não são divulgados para evitar evasão por scripts.',
              'Sondar limites, reutilizar verificações ou contornar controles via rotação de proxies é estritamente proibido.',
            ],
          },
        ],
      },
      {
        id: 'r-checkin-earn',
        num: '04',
        title: 'Check-in diário, reposições e ganhos de Shanshi',
        paragraphs: [
          'Shanshi ({currencySymbol}) recompensa contribuição genuína. O limite diário inicia em 100 {currencySymbol} (LV.1) e alcança 550 {currencySymbol} (LV.30); recompensas Q&A e gorjetas não contam no limite diário.',
          'O check-in reinicia às 00:00 (fuso Asia/Shanghai padrão) com bônus progressivos nos dias 1–2, 3–6 e 7. Faltar não desconta saldo anterior e pode ser reposto (2/mês padrão, 1–5 grátis/mês do LV.6 em diante). Amuletos dobram o check-in por 3/7/14 dias.',
          'Além disso, a central de missões (/shanshi?tab=quests) oferece missões iniciais únicas por conta (que desbloqueiam uma medalha 3D e uma moldura animada exclusivas ao concluir todas as etapas) e desafios semanais por check-ins, publicações e interações genuínas. É proibido obter recompensas por múltiplas contas, spam ou automação, e recomenda-se usar blocos de spoiler e diagramas com consideração.',
        ],
        widget: 'live-earn-table',
      },
      {
        id: 'r-levels',
        num: '05',
        title: 'Escada completa de 30 níveis e privilégios',
        paragraphs: [
          '30 níveis (LV.1 Seixo → LV.30 Shanse) em 6 paletas: Pedra (1–5), Névoa (6–10), Crista (11–15), Cume (16–20), Tinta (21–25), Vermelhão e Ouro (26–30).',
          'Subir exige meta acumulada + taxa de ascensão; gastos normais não reduzem o acumulado. Níveis maiores ampliam limite diário, desconto no Mercado (até 50 %), teto de gorjeta, reposições grátis, selo próprio (LV.2+) e cotas.',
        ],
        widget: 'live-level-ladder',
      },
      {
        id: 'r-economy-sinks',
        num: '06',
        title: 'Consumos de Shanshi, privilégios e anti-inflação',
        paragraphs: [
          'Canais equilibrados de consumo (promoção, selos, cotas, 10 % queimado em recursos e ascensões) preservam a saúde econômica:',
        ],
        widget: 'live-sinks-table',
        callout: {
          tone: 'important',
          title: 'Economia sem dinheiro e proibição de transferências',
          body: 'Shanshi ({currencySymbol}) não tem valor monetário. Transferir pontos entre contas ligadas via gorjetas, recompensas, recursos ou Arcade acarreta confisco e banimento.',
        },
      },
      {
        id: 'r-market',
        num: '07',
        title: 'Mercado Shanshi: itens, molduras, medalhas e Cofre de UID',
        paragraphs: [
          'O Mercado (/shanshi) reúne 4 prateleiras com desconto automático de nível de até 50 % (a partir do LV.3):',
        ],
        subsections: [
          {
            title: '65 itens funcionais e privilégios (@AI, destaques, caixas, conjuntos e espaços)',
            paragraphs: [
              'Inclui reforços de check-in, visibilidade (impulsionar, destaque 24h/72h/7d), passes do Arcade e privilégios de identidade. Pessoais e intransferíveis; sem devolução se tópico promovido violar regras.',
            ],
          },
          {
            title: '50 molduras de avatar (27 animadas)',
            paragraphs: [
              'De molduras industriais precisas a 27 molduras animadas (brilho, pulso, anéis), vivas nas 6 aparências.',
            ],
          },
          {
            title: '138 medalhas colecionáveis (10 categorias)',
            paragraphs: [
              'Cobrem 10 categorias (fundação, comunidade, coleção, check-in, criação, reputação, economia, arcade, mercado e honra) exibíveis no perfil.',
            ],
          },
          {
            title: 'Cofre de UID e 11 regras de padrões especiais',
            paragraphs: [
              'O cadastro regular inicia em 1000 reservando 11 classes: 1–3 dígitos, repetidos (AAA+), AAABBB, AABB, alternados (ABAB), palíndromos (ABBA), sequências (ABCD), redondos (X000+) e finais triplos (*AAA).',
              'Troca liberada a partir do LV.1 com espera de 7 dias (zerável por cartão). Captura por scripts ou revenda em dinheiro geram retomada forçada e banimento.',
            ],
          },
        ],
      },
      {
        id: 'r-arcade',
        num: '08',
        title: 'Arcade Shanshi (/arcade): 6 jogos e jogo limpo',
        paragraphs: [
          'Os 6 jogos verificados no servidor aplicam limites diários (ampliáveis legalmente via passe do Mercado) e multiplicadores transparentes:',
        ],
        widget: 'live-arcade-table',
        callout: {
          tone: 'warning',
          title: 'Antitrapaça e divulgação responsável',
          body: 'Bots, replays, ataques concorrentes e conluio resultam em banimento definitivo. Relate vulnerabilidades para {contactEmail} visando reconhecimento oficial e recompensa legítima em Shanshi.',
        },
      },
      {
        id: 'r-media-markdown',
        num: '09',
        title: 'Upload de imagens, Markdown e etiqueta @menção',
        paragraphs: ['Uploads e formatação seguem estes limites técnicos e padrões:'],
        subsections: [
          {
            title: 'Cotas e regras de imagens',
            bullets: [
              'Limites: 3 MB por imagem (teto 10 MB), até 20 imagens e 30 MB por dia por membro.',
              'Higienização: validação de integridade e recodificação removendo metadados EXIF.',
              'Conteúdo: sem NSFW explícito, violência chocante, plágio ou banners QR promocionais.',
            ],
          },
          {
            title: 'Markdown e @menções',
            bullets: [
              'Suporta GFM e fórmulas KaTeX com filtragem estrita anti-XSS.',
              '@menções em massa ou edições repetidas para assediar são punidas.',
              'Uso justo do assistente @ai: membros autenticados podem acionar @ai nas áreas habilitadas respeitando intervalos, cotas diárias e eventuais custos em Shanshi. São estritamente proibidas tentativas de injeção de prompt para gerar conteúdo proibido, bem como automação ou múltiplas contas para abusar das cotas de @ai.',
            ],
          },
        ],
      },
      {
        id: 'r-prohibited',
        num: '10',
        title: 'Dez linhas vermelhas (tolerância zero)',
        paragraphs: ['Estas 10 condutas em qualquer campo ou anexo geram remoção imediata, confisco ou banimento permanente:'],
        bullets: [
          '1. Conteúdo ilegal ou perigoso: crimes, violência, ódio, pornografia, phishing ou proxies/mercados ilícitos.',
          '2. Assédio e doxxing: insultos, ameaças ou divulgação não autorizada de dados privados.',
          '3. Spam e propaganda não autorizada: anúncios invasivos, sequestro de afiliados ou links promocionais.',
          '4. Multicontas e lavagem de pontos: fazendas de check-in, convites, curtidas, recompensas ou rankings.',
          '5. Comércio por dinheiro real: vender ou alugar contas, convites, Shanshi, itens ou UIDs.',
          '6. Exploração de falhas e pirataria: abusar de bugs sem relatar ou distribuir software crackeado.',
          '7. Sondagem de segurança: varredura de API, ataques de tráfego, burla de controles de segurança, limites dinâmicos ou restrições regionais, ou tentativas de injeção/escalada.',
          '8. Enxurrada de IA: textos automatizados vazios sem revisão pessoal (revisar ou traduzir texto próprio é permitido).',
          '9. Abuso de recursos pagos ou recompensas: ocultar conteúdo fraudulento ou proibido atrás de pontos.',
          '10. Bots e automação: scripts para check-in, respostas ou partidas automáticas no Arcade.',
        ],
      },
      {
        id: 'r-enforcement',
        num: '11',
        title: 'Governança em duas camadas, escala de 4 níveis e recursos',
        paragraphs: [
          'Moderadores de seção mantêm a ordem local enquanto administradores do Site aplicam linhas vermelhas, suspensões, estornos de pontos, auditorias de convite e recursos, tudo gravado em auditoria imutável.',
        ],
        table: {
          caption: 'Tabela 1: Escala de moderação em 4 níveis na {siteTitle}',
          headers: ['Nível', 'Ocorrências típicas', 'Medidas aplicadas'],
          monoCols: [],
          rows: [
            ['Nível 1 · Aviso', 'Fora de tópico, seção errada, clickbait, descortesia leve', 'Mover/ocultar, desfixar, aviso interno'],
            ['Nível 2 · Limite na seção', 'Flood repetido, provocação, spam @menção, recurso enganoso', 'Exclusão (sem reembolso promo), silêncio local, estorno de Shanshi'],
            ['Nível 3 · Suspensão global', 'Spam publicitário, venda de convites, farm leve', 'Suspensão temporária, revogação de convites/cotas, zeragem de ganhos abusivos'],
            ['Nível 4 · Banimento permanente', 'Quebra das 10 linhas vermelhas, doxxing, ataques, comércio em dinheiro', 'Bloqueio definitivo, retomada de UID, congelamento de ativos e multicontas'],
          ],
        },
        callout: {
          tone: 'info',
          title: 'Canal independente de recursos',
          body: 'Em caso de erro ou abuso de moderação, escreva para {contactEmail} informando UID numérico, links e fatos objetivos. Após revisão da auditoria, equívocos confirmados são revertidos de imediato.',
        },
      },
      {
        id: 'r-updates',
        num: '12',
        title: 'Sincronização ao vivo e revisões',
        paragraphs: [
          'As tabelas das seções 04, 05, 06 e 08 sincronizam ao vivo com o servidor; ajustes valem para o futuro sem alterar lançamentos anteriores.',
          'Mudanças substanciais são publicadas nos 10 idiomas com incremento de versão (atual v' +
            LEGAL_POLICY_VERSION +
            ').',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Regras de uso justo do Mercado 2.0 atualizadas: 92 estilos em 4 categorias (incluindo filetes laterais), 4 caixas direcionadas, conjuntos com reembolso de 50 % SS em duplicatas, passes @AI, destaques multicolores, gorjetas sem taxa e até 5 espaços de medalhas 3D.',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Adicionadas regras dos 31 estilos de identidade (apelidos, cartões, selos) e caixa misteriosa de estilo (reembolso de 160 SS se completo); catálogo ampliado para 47 itens funcionais.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Atualizado o catálogo para 46 itens funcionais, cobrindo cartão crítico aleatório, escudo de sequência, bônus de atividade 24h, bônus semanal, cupons de desconto e utilitários do Arcade.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Adicionadas regras de jogo justo e resgate único para as missões iniciais e os colecionáveis exclusivos de conclusão.',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Adicionadas regras de jogo justo para desafios semanais de Shanshi, etiqueta ao seguir criadores e boas práticas para blocos de spoiler e diagramas.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Atualização do regulamento para o Fórum aberto: estrutura plana de seções de nível único, etiqueta de publicação direta, tags livres, critérios de fixação global e destaques, além das regras de citação e edição de respostas.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Adicionadas diretrizes de uso justo, cotas e proibição de injeção maliciosa de prompts para o assistente @ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publicação completa em 12 capítulos do Manual de regras: contas e convites, 6 formatos, proteção anti-abuso, tabelas ao vivo de Shanshi/30 níveis/Mercado/6 jogos do Arcade, mídia, 10 linhas vermelhas e escala de 4 níveis.',
      },
    ],
  },
}
