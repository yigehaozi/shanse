import { LEGAL_EFFECTIVE_DATE,
  LEGAL_UPDATED_DATE, LEGAL_POLICY_VERSION, type LegalLocaleBundle } from '../legalTypes'

export const LEGAL_DOCS_FR: LegalLocaleBundle = {
  terms: {
    kind: 'terms',
    code: 'DOC // 01',
    title: 'Conditions d’utilisation',
    subtitle: 'TERMS OF SERVICE · {siteTitle}',
    lead: 'Les présentes Conditions régissent votre accès et utilisation de {siteTitle} ({siteUrl}), incluant publications, API, comptes membres, Forum ouvert, Marché Shanshi, Coffre UID et Arcade Shanshi.',
    takeaways: [
      'Cocher la case de consentement à l’inscription confirme que vous avez au moins 16 ans (ou l’âge légal de consentement numérique) et acceptez ces Conditions, la Politique de confidentialité et les Règles de la communauté.',
      'Vous conservez tous les droits d’auteur sur vos textes et médias originaux ; {siteTitle} reçoit uniquement une licence non exclusive d’hébergement, recherche et diffusion RSS/JSON.',
      'Shanshi ({currencySymbol}), 30 niveaux, 50 cadres, 138 médailles, bons et UID de prestige sont purement virtuels et sans valeur monétaire — aucun dépôt, retrait ou commerce contre argent réel.',
      'Les 6 jeux de l’Arcade (/arcade) sont vérifiés côté serveur et sans enjeu financier ; scripts automatisés, multi-comptes et jeux d’argent réels sont interdits.',
    ],
    sections: [
      {
        id: 't-acceptance',
        num: '01',
        title: 'Champ d’application et acceptation',
        paragraphs: [
          'Bienvenue sur {siteTitle} (URL canonique {siteUrl}, hôte {siteHost}, ci-après le « Site »). Les présentes Conditions constituent un accord contraignant régissant l’ensemble des fonctions éditoriales, communautaires, identitaires, virtuelles et API.',
          'La navigation, la publication de commentaires ou messages, l’abonnement newsletter, la soumission de liens ou demandes de domaine et la validation du consentement à l’inscription valent acceptation pleine des présentes Conditions, de la Politique de confidentialité et des Règles de la communauté (qui en font partie intégrante).',
          'L’inscription requiert d’avoir au moins 16 ans ou l’âge minimal requis par la loi locale pour consentir aux services en ligne.',
        ],
      },
      {
        id: 't-account-uid',
        num: '02',
        title: 'Compte, UID numérique, sécurité et limites des clients',
        paragraphs: [
          'Le Site peut combiner inscription ouverte, approbation manuelle, codes d’invitation admin et liens d’invitation membres (/i/:code). Un identifiant conforme, un e-mail valide et un mot de passe d’au moins 8 caractères sont exigés ; l’usurpation d’identité ou de routes système est interdite.',
          'Chaque membre reçoit un UID numérique unique (incrémenté à partir de 1000 hors motifs rares/réservés) et une carte publique (/u/:uid). Les UID ordinaires ou de prestige sont des identifiants d’usage propres au Site et ne peuvent être vendus, loués ou accaparés contre contrepartie.',
        ],
        subsections: [
          {
            title: 'Identifiants, 2FA et responsabilité du compte',
            paragraphs: [
              'Les mots de passe sont stockés uniquement sous forme de empreinte scrypt salée. Vous pouvez activer la 2FA TOTP, gérer les codes de secours et révoquer vos sessions à tout moment dans /me?tab=security.',
              'Sauf faille serveur avérée, toute action effectuée sous vos identifiants vous est imputable. En cas d’accès suspect, révoquez les sessions, changez votre mot de passe et contactez {contactEmail}.',
            ],
          },
          {
            title: 'Extensions de navigateur et automatisation',
            paragraphs: [
              'La consultation normale, la recherche, l’abonnement RSS / JSON Feed et les extensions de lecture ordinaires sont autorisés.',
              'Le scraping massif, le contournement des contrôles de sécurité, limites dynamiques ou accès, l’inscription scriptée, le pointage automatique, la publication automatisée et les bots d’Arcade sont strictement interdits et entraînent la confiscation immédiate des gains.',
            ],
          },
        ],
      },
      {
        id: 't-lifecycle',
        num: '03',
        title: 'Suspension, sanctions et conséquences de suppression de compte',
        paragraphs: [
          'En cas d’infraction, nous appliquons une échelle de modération à 4 niveaux (suppression, masquage, mise en sourdine, récupération de Shanshi irréguliers, retrait des invitations/Arcade, suspension ou bannissement) consignée dans un journal d’audit immuable.',
          'Vous pouvez demander la suppression de votre compte à tout moment via {contactEmail} après vérification d’identité et clôture de toute prime Q&A ouverte.',
        ],
        bullets: [
          'Effacement définitif : e-mail, empreinte mot de passe, secret 2FA, codes de secours, sessions et données privées sont supprimés irréversiblement.',
          'Continuité publique : les sujets et réponses publics antérieurs peuvent demeurer sous la mention anonymisée « Membre supprimé ».',
          'Extinction des avantages virtuels : solde Shanshi ({currencySymbol}), objets, cadres, médailles, sceau personnalisé et droits UID prennent fin sans indemnisation ; l’ancien identifiant reste réservé contre l’usurpation.',
        ],
      },
      {
        id: 't-ugc-ip',
        num: '04',
        title: 'Contenus utilisateurs (UGC), droits d’auteur et signalements',
        paragraphs: [
          'Vous demeurez pleinement titulaire des droits d’auteur sur vos articles, commentaires, messages, sujets, réponses, sondages, ressources, sceaux et images originales.',
          'Vous accordez à {siteTitle} une licence mondiale, non exclusive et gratuite (sous-licenciable uniquement à l’hébergement, au CDN et aux sauvegardes) pour stocker, afficher, indexer et diffuser vos publications publiques via RSS / JSON Feed. La suppression d’un contenu met fin à cette licence pour l’avenir (hors caches, sauvegardes et obligations légales).',
          'Vous garantissez détenir les droits nécessaires ; les logiciels piratés, œuvres sans licence et fichiers malveillants engagent la responsabilité exclusive du publiant.',
          'Les textes éditoriaux du Site, son code source, le logo Double-S, les icônes vectorielles dessinées sur mesure et les trois thèmes restent protégés par le droit d’auteur.',
        ],
        callout: {
          tone: 'info',
          title: 'Notification d’atteinte aux droits d’auteur',
          body: 'Transmettez preuve de titularité, URL exactes et coordonnées à {contactEmail} pour un traitement rapide (retrait, masquage ou déréférencement).',
        },
      },
      {
        id: 't-circles',
        num: '05',
        title: 'Forum ouvert, modération des rubriques, primes Q&A et ressources payantes',
        paragraphs: [
          'Le Forum (/forum, /f/:slug, /t/:id) repose sur une architecture plate de rubriques à niveau unique (publiques, restreintes ou privées) et 6 formats : Discussion, Q&A à prime, Sondage, Ressource, Activité et Débat.',
          'Les modérateurs principaux et désignés maintiennent l’ordre local de leur rubrique (épingler, mettre en avant, verrouiller, masquer, limiter la parole) sous contrôle final des administrateurs du Site.',
        ],
        bullets: [
          'Primes Q&A : verrouillées atomiquement en {currencySymbol} lors de la publication et transférées définitivement dès l’acceptation de la meilleure réponse.',
          'Ressources payantes : seuil de 5 à 100 {currencySymbol} (90 % créateur / 10 % brûlé contre l’inflation). Les fraudes confirmées entraînent reprise des gains et remboursement.',
          'Pourboires : instantanés et irréversibles ; tout transfert entre comptes liés est interdit.',
        ],
      },
      {
        id: 't-economy',
        num: '06',
        title: 'Économie virtuelle Shanshi ({currencySymbol}), 30 niveaux, Marché et UID',
        paragraphs: [
          'Le Site gère les points Shanshi ({currencySymbol}), 30 niveaux (LV.1–LV.30), 65 objets utilitaires et privilèges (pass @AI, mises en avant multicolores, dons sans frais, coffrets ciblés, lots thématiques et slots de médailles), 51 cadres, 92 styles d’identité permanents (36 pseudos, 24 cartes, 20 sceaux, 12 filets de message), 139 médailles et le Coffre UID (/shanshi), avec registre immuable exportable en CSV en 10 langues.',
          'Les achats d’objets, cadres, médailles, sceaux, changements de nom et échanges d’UID sont définitifs. La suppression pour infraction d’un sujet mis en avant n’ouvre droit à aucun remboursement.',
          'Nous pouvons ajuster barèmes, plafonds, prix ou fonctionnalités virtuelles pour l’équilibre anti-inflation sans compensation financière, et confisquer tout gain issu de failles ou scripts.',
        ],
        callout: {
          tone: 'important',
          title: 'Absence totale de valeur monétaire',
          body: 'Shanshi ({currencySymbol}), niveaux, cadres, médailles, bons, sceaux et UID de prestige sont exclusifs à {siteTitle} ({siteHost}), sans aucune valeur fiduciaire, et ne peuvent être achetés, encaissés ou échangés contre de l’argent réel ou des biens.',
        },
      },
      {
        id: 't-arcade',
        num: '07',
        title: 'Arcade Shanshi (/arcade) : équité et clause non-jeu d’argent',
        paragraphs: [
          'L’Arcade propose 6 mini-jeux sur points virtuels : Coffret Carrière, Décryptage, Mines Shanshi, Roue de la Fortune, Blackjack et Cascade Hi-Lo, avec classements.',
          'Tous les tirages et garanties sont calculés côté serveur par générateur cryptographique ; mises, plafonds quotidiens et multiplicateurs sont publiés dans les Règles.',
          'Les jeux probabilistes peuvent présenter une espérance inférieure à la mise ; jouez avec modération. Bots, rejeux et collusion multi-comptes entraînent un bannissement permanent.',
        ],
        callout: {
          tone: 'warning',
          title: 'Divertissement sans argent réel',
          body: 'L’Arcade utilise uniquement des points virtuels ({currencySymbol}) sans valeur monétaire et ne propose ni dépôt fiduciaire, ni gain en espèces, ni lot matériel.',
        },
      },
      {
        id: 't-external',
        num: '08',
        title: 'Liens amis, RSS, galerie de domaines et contrôle GeoIP',
        paragraphs: [
          'Les sites externes de l’annuaire (/links) et du lecteur RSS sont indépendants ; nous ne garantissons ni leur disponibilité ni leurs pratiques.',
          'La galerie de domaines (/domains) et son formulaire sont strictement informatifs et ne constituent ni offre contractuelle ni séquestre.',
          'Un contrôle régional GeoIP peut s’appliquer ; les visiteurs bloqués par erreur disposent d’un formulaire d’appel intégré.',
        ],
      },
      {
        id: 't-disclaimer',
        num: '09',
        title: 'Disponibilité, exclusions et limitation de responsabilité',
        paragraphs: [
          'Dans les limites légales, le Site est fourni gratuitement « en l’état » sans garantie de continuité absolue ni de conservation éternelle. Sauvegardez localement vos écrits importants.',
          'En cas de maintenance, panne télécom/CDN, force majeure ou attaque, nous déclinons toute responsabilité pour les dommages indirects ou pertes d’exploitation.',
          'Les propos publiés par les membres n’engagent que leurs auteurs.',
          'L’assistant IA intégré à la communauté (@ai) génère des réponses d’aide uniquement lorsqu’un membre connecté mentionne explicitement @ai. Ses réponses peuvent comporter des erreurs ou des informations datées et ne constituent pas un conseil juridique, médical, financier ou technique professionnel ; il vous appartient de les vérifier. Si un coût en Shanshi est activé et que l’appel au modèle échoue, les Shanshi débités sont automatiquement remboursés.',
          'Les membres peuvent enregistrer des clés d’accès (Passkeys) dans /me?tab=security pour une connexion sans mot de passe par clé publique. La recherche interne et les résumés de sujets générés par @ai portent exclusivement sur les contenus publics non chiffrés ; le parcours débutant unique (incluant la médaille 3D et le cadre animé exclusifs, sans valeur monétaire et non cessibles), les défis hebdomadaires Shanshi, les suivis de créateurs et les résumés hebdomadaires automatiques sont soumis aux présentes Conditions.',
        ],
      },
      {
        id: 't-changes',
        num: '10',
        title: 'Modifications, divisibilité et contact',
        paragraphs: [
          'Les évolutions substantielles incrémentent la version (actuelle v' +
            LEGAL_POLICY_VERSION +
            '), s’ajoutent au journal et invitent les membres à reconfirmer dans /me?tab=security.',
          'La nullité d’une clause n’affecte pas la validité des autres stipulations.',
          'Contact juridique et droits d’auteur : {contactEmail}.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Extension du Marché 2.0 à 209 objets virtuels sans valeur monétaire : 92 styles d’identité (36 pseudos, 24 cartes, 20 sceaux, 12 nouveaux filets de message), 4 coffrets ciblés, 3 lots thématiques de 4 pièces (remboursement auto de 50 % SS sur doublons), pass et bonus de quota @AI, mises en avant multicolores, bouclier de don sans frais, packs arcade et extension permanente des emplacements de médailles 3D (3→5 max).',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Lancement de 31 styles d’identité permanents (couleurs/dégradés de pseudo, thèmes de carte et finitions de sceau) et du coffret mystère de style ; 47 objets fonctionnels au total.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Catalogue du Marché porté à 46 objets fonctionnels : carte critique de pointage probabiliste, bouclier de série, bonus création 24h ×2, boost hebdo ×1.5, bons de réduction, réinitialisation de remontée et objets Mines/Blackjack.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Ajout des dispositions encadrant le parcours débutant unique à l’échelle du site et les objets de diplôme exclusifs (médaille 3D et cadre animé, sans valeur monétaire et non cessibles).',
      },
      {
        version: '2026.11.29.3',
        date: '2026-11-29',
        summary:
          'Ajout de la connexion facultative via GitHub et Google, de la finalisation en 1 étape avec consentement obligatoire et de la gestion des comptes liés dans Sécurité (identifiant de base et e-mail vérifié uniquement ; aucun jeton d’accès tiers conservé).',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Ajout des dispositions sur la connexion sans mot de passe par Passkeys, le périmètre strictement public de recherche et résumé @ai, les défis hebdomadaires Shanshi (sans valeur monétaire), les suivis de créateurs et le résumé hebdomadaire automatique.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Passage de la communauté en mode Forum ouvert (/forum, /f/:slug, /t/:id) avec une hiérarchie plate de rubriques à niveau unique, précisant la publication directe dans les rubriques publiques, la gestion des rubriques par l’administration, l’épinglage global, les essentiels, l’édition des réponses et la compatibilité des anciens liens.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Ajout de la clause de non-responsabilité et de remboursement automatique pour l’assistant @ai ainsi que la réservation de l’identifiant ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publication complète en 10 chapitres des Conditions d’utilisation : UID numériques, limites clients, suppression de compte, UGC/droits d’auteur, Cercles/primes/ressources, économie Shanshi 30 niveaux et Arcade non monétaire.',
      },
    ],
  },

  privacy: {
    kind: 'privacy',
    code: 'DOC // 02',
    title: 'Politique de confidentialité',
    subtitle: 'PRIVACY POLICY · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) applique une minimisation stricte des données et une transparence technique complète : catégories collectées, clés réelles Cookie/localStorage/sessionStorage, chiffrement, conservation et droits.',
    takeaways: [
      'Nous ne vendons jamais vos données ; zéro SDK publicitaire tiers et zéro cookie de pistage inter-sites.',
      'Mots de passe hachés via scrypt, secrets 2FA chiffrés AES-256-GCM, cookies HttpOnly + SameSite=Strict, et suppression automatique des métadonnées EXIF sur les images.',
      'Statistiques hébergées en propre sur Umami sans cookie ({umamiHost}) ; opt-out immédiat en un clic dans la section 05.',
      'Gérez profil, appareils actifs, e-mails et export CSV 10 langues dans /me, ou écrivez-nous pour export intégral ou suppression de compte.',
    ],
    sections: [
      {
        id: 'p-overview',
        num: '01',
        title: 'Engagement de confidentialité et responsable de traitement',
        paragraphs: [
          'La protection de la vie privée est intégrée dès la conception de {siteTitle} ({siteUrl}). L’opérateur indépendant administre sa propre base de données sans jamais partager vos données avec des courtiers ou régies publicitaires.',
          'Cette politique couvre l’ensemble du Site, des comptes, du Forum, du Marché, de l’Arcade, des newsletters et formulaires. Contact confidentialité : {contactEmail}.',
        ],
      },
      {
        id: 'p-collection',
        num: '02',
        title: 'Données collectées',
        paragraphs: [
          'Nous ne collectons que le strict nécessaire. Si l’administrateur active la connexion facultative GitHub ou Google et que vous la choisissez, seuls votre identifiant externe, nom public, URL d’avatar et e-mail vérifié sont lus lors de l’autorisation ; aucun jeton d’accès tiers n’est conservé durablement et aucune messagerie privée n’est activée.',
        ],
        subsections: [
          {
            title: 'Données fournies directement',
            bullets: [
              'Compte et profil : identifiant, nom affiché, e-mail, mot de passe (empreinte scrypt uniquement), bio, site web, avatar téléversé.',
              'Double authentification : secret TOTP chiffré AES-256-GCM et empreintes des codes de secours.',
              'Publications et formulaires : articles, sujets/réponses du Forum, votes, commentaires, livre d’or, newsletter (double opt-in), demandes de liens/domaines et appels GeoIP.',
            ],
          },
          {
            title: 'Données de sécurité enregistrées automatiquement',
            bullets: [
              'Adresse IP : limitation dynamique, protection anti-force brute, journal d’audit, contrôle d’accès régional, preuve de consentement et anti-multi-comptes.',
              'Métadonnées de session : dates, User-Agent et IP (seule une empreinte à sens unique du jeton est stockée ; révocation dans /me?tab=security).',
              'Preuve de consentement : version acceptée, horodatage et IP.',
            ],
          },
          {
            title: 'Enregistrements communautaires et économiques',
            bullets: [
              'Identité : UID numérique, 30 niveaux, cadres, médailles, sceau et filiation d’invitations.',
              'Registre et Arcade : journal immuable Shanshi ({currencySymbol}) exportable en CSV, inventaire, primes, sessions de jeu, classements et préférences.',
            ],
          },
        ],
      },
      {
        id: 'p-purpose',
        num: '03',
        title: 'Finalités du traitement',
        paragraphs: ['Les données servent exclusivement aux objectifs suivants, jamais au profilage publicitaire :'],
        bullets: [
          'Authentification, 2FA, gestion des sessions, rendu éditorial, recherche et flux RSS.',
          'Intégrité économique et Arcade : comptabilité atomique, plafonds et prévention de la fraude.',
          'Sécurité, anti-spam, protection XSS et traçabilité de la modération.',
          'Envoi d’e-mails sollicités ou autorisés avec lien de désinscription HMAC en un clic.',
        ],
      },
      {
        id: 'p-cookies',
        num: '04',
        title: 'Inventaire complet des cookies, localStorage et sessionStorage',
        paragraphs: [
          'Seuls les cookies internes strictement nécessaires à la session et au rendu SSR multilingue sont déposés ; l’apparence et les brouillons restent sur votre appareil :',
        ],
        table: {
          caption: 'Tableau 1 : Cookies et clés de stockage réels utilisés par {siteTitle} ({siteHost})',
          headers: ['Type', 'Clé exacte', 'Usage et attributs de sécurité', 'Conservation'],
          monoCols: [1],
          rows: [
            ['Cookie essentiel', 'wwwss_member_session', 'Session membre (Path=/api; HttpOnly; SameSite=Strict; Secure)', '7 jours ou déconnexion'],
            ['Cookie essentiel', 'guestbook_session', 'Session administration (HttpOnly; SameSite=Strict; Secure)', '24 heures ou déconnexion'],
            ['Cookie essentiel', 'wwwss_oauth_tx / wwwss_oauth_pending', 'État temporaire d’autorisation et ticket d’inscription en 1 étape pour GitHub / Google (Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Secure)', '10 min max ; supprimé aussitôt'],
            ['Cookie fonctionnel', 'wwwss_lang', 'Langue choisie (10 langues, SSR sans clignotement)', 'Jusqu’à suppression'],
            ['localStorage', 'wwwss-skin / wwwss-theme / wwwss-default-skin', 'Thème (Swiss/Minimal/Paper) et mode clair/sombre', 'Appareil local uniquement'],
            ['localStorage', 'wwwss-read-width / wwwss-read-font / progression & favoris', 'Largeur, taille police, position de lecture et marque-pages', 'Appareil local uniquement'],
            ['localStorage', 'wwwss_arcade_sound / wwwss_arcade_turbo', 'Son et mode turbo de l’Arcade', 'Appareil local uniquement'],
            ['localStorage', 'Brouillons / mémoire auteur / recherches / wwwss-dismissed-ann', 'Protection des brouillons, signature invité et annonces masquées', 'Appareil local uniquement'],
            ['localStorage', 'wwwss-auth-sync / wwwss-member-signed-out / cache nav', 'Synchronisation multi-onglets et cache navigation', 'Appareil local uniquement'],
            ['localStorage', 'umami.disabled / wwwss-admin-browser', 'Désactive totalement la télémétrie anonyme Umami', 'Appareil local uniquement'],
            ['sessionStorage', 'wwwss-unlock:<slug> / position de défilement', 'Jeton temporaire d’article protégé et restauration scroll', 'Effacé à la fermeture'],
          ],
        },
      },
      {
        id: 'p-analytics-thirdparty',
        num: '05',
        title: 'Analytique interne et infrastructure tierce',
        paragraphs: ['Les données principales restent sur notre serveur ; seuls les composants techniques essentiels ci-dessous interviennent :'],
        bullets: [
          'Umami auto-hébergé sans cookie ({umamiHost}) : statistiques agrégées (/observatory) sans profilage ; désactivable immédiatement ci-dessous.',
          'Cloudflare Edge : chiffrement HTTPS/TLS, cache statique, protection DDoS et code pays CF-IPCountry.',
          'Base GeoIP locale hors ligne : filtrage exécuté localement sur le serveur sans exposer votre IP à des API tierces superflues.',
          'Repli Gravatar facultatif : uniquement sans avatar local et avec e-mail ; téléverser un avatar dans /me?tab=profile héberge tout localement.',
          'SMTP et Webhooks : réservés aux e-mails transactionnels, abonnements confirmés et alertes opérateur.',
          'Assistant IA communautaire (@ai, déclenchement volontaire uniquement) : ce n’est que lorsqu’un membre connecté mentionne @ai dans les rubriques du forum, les commentaires d’articles ou le livre d’or que le serveur transmet l’extrait public du sujet/article, le fil public associé et la question au fournisseur de modèle configuré par l’administrateur. Les contenus payants verrouillés, brouillons non publiés, adresses e-mail, hachages de mots de passe, jetons de session et adresses IP sont strictement exclus ; évitez d’inclure des données personnelles sensibles dans vos demandes @ai.',
          'Passkeys, bibliothèque synchronisée, flux temps réel et cache hors ligne : les Passkeys enregistrent uniquement votre clé publique sur nos serveurs (vos données biométriques ne quittent jamais votre appareil). Pour les membres connectés, les favoris, extraits surlignés, brouillons non publiés et suivis de créateurs sont synchronisés de façon sécurisée et supprimés lors de la clôture du compte. Les notifications et avis de nouvelles réponses utilisent un flux d’événements en temps réel ; la revue hebdomadaire automatique est envoyée uniquement aux abonnés confirmés avec lien de désinscription en un clic ; le navigateur met en cache hors ligne les ressources statiques et pages publiques visitées tout en excluant strictement les API privées et l’administration.',
        ],
        widget: 'umami-optout',
      },
      {
        id: 'p-security',
        num: '06',
        title: 'Stockage et principes de sécurité',
        paragraphs: [
          'Les données essentielles résident dans une base serveur isolée avec sauvegardes cohérentes régulières et contrôle d’accès strict. Afin d’empêcher tout contournement ciblé, les seuils exacts et mécanismes internes ne sont pas rendus publics.',
        ],
        bullets: [
          'Protection des identifiants : les mots de passe sont stockés uniquement sous forme de hachage salé irréversible ; les secrets 2FA sont chiffrés ; les jetons de session et d’e-mail sont stockés uniquement hachés.',
          'Transport et vérification privée : HTTPS/TLS obligatoire, contrôle d’accès strict, limites dynamiques, vérification humaine privée interne (sans CAPTCHA tiers publicitaire, sans cookie ni empreinte d’appareil) et assainissement du texte riche.',
          'Suppression EXIF : contrôle d’intégrité et réencodage retirant automatiquement les données GPS et d’appareil photo.',
        ],
      },
      {
        id: 'p-retention',
        num: '07',
        title: 'Durées de conservation et portée de suppression',
        paragraphs: ['Nous conservons les données uniquement pendant la durée nécessaire au service, à l’intégrité comptable et à l’audit :'],
        table: {
          caption: 'Tableau 2 : Mesures de protection et durées par défaut sur {siteTitle}',
          headers: ['Catégorie', 'Protection', 'Durée par défaut'],
          monoCols: [],
          rows: [
            ['Profil et preuve de consentement', 'Hachage salé, 2FA chiffré, isolement', 'Durée du compte ; effacement des champs sensibles après clôture'],
            ['Sessions et jetons e-mail', 'Empreinte à sens unique uniquement', 'Expiration automatique à échéance ; révocation immédiate à la déconnexion'],
            ['Articles, sujets et réponses publics', 'Assainissement texte riche et retrait EXIF', 'Jusqu’à suppression ; anonymisation après clôture'],
            ['Registre Shanshi, primes et Arcade', 'Journal immuable en ajout seul', 'Conservation comptable/anti-abus ; dissocié de l’e-mail à la clôture'],
            ['Journaux d’audit de sécurité', 'Ajout seul, accès administrateur', 'Conservation longue pour sécurité et recours'],
            ['État temporaire anti-abus et vérification', 'État éphémère sans données personnelles ni empreinte d’appareil', 'Purgé automatiquement après une courte fenêtre de sécurité'],
          ],
        },
        subsections: [
          {
            title: 'Effets de la suppression de compte',
            paragraphs: ['Après vérification de votre demande adressée à {contactEmail}, le nettoyage irréversible suivant s’applique :'],
            bullets: [
              'Suppression définitive : e-mail, mot de passe haché, secret 2FA et codes, sessions, bio, fichier avatar, préférences, invitations inutilisées et brouillons.',
              'Extinction : solde Shanshi ({currencySymbol}), objets, cadres, médailles, sceau et UID de prestige ; l’identifiant reste réservé.',
              'Anonymisation : les discussions publiques restent attribuées à « Membre supprimé » et les écritures multi-parties sont désidentifiées.',
            ],
          },
        ],
      },
      {
        id: 'p-rights',
        num: '08',
        title: 'Vos droits et gestion en libre-service',
        paragraphs: [
          'Nous respectons vos droits d’accès, de rectification, de portabilité, de retrait du consentement et d’effacement. Utilisez les raccourcis ci-dessous ou écrivez à {contactEmail} (traitement habituel sous 7 jours ouvrés).',
        ],
        widget: 'privacy-rights',
      },
      {
        id: 'p-children-updates',
        num: '09',
        title: 'Mineurs, transferts internationaux et mises à jour',
        paragraphs: [
          'Le Site ne s’adresse pas aux enfants de moins de 16 ans. Tout tuteur légal peut demander une suppression rapide via {contactEmail}.',
          'Le réseau CDN mondial peut acheminer des flux chiffrés au-delà des frontières avec un niveau de protection identique.',
          'Toute évolution des données ou clés de stockage est répercutée simultanément dans les 10 langues avec incrément de version.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Transparence sur la minimisation des données de la connexion facultative GitHub / Google et les cookies temporaires d’autorisation (wwwss_oauth_tx, wwwss_oauth_pending), sans conservation de jeton tiers et avec dissociation libre.',
      },
      {
        version: '2026.11.29.2',
        date: '2026-11-29',
        summary:
          'Transparence sur les clés publiques Passkeys, la synchronisation des favoris/extraits/brouillons, les suivis de créateurs, le flux temps réel, la désinscription à la revue hebdomadaire automatique, le périmètre public @ai et le cache statique hors ligne.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Ajout des clés locales de préférence d’affichage du forum (wwwss-forum-view, wwwss-forum-last-board) et des données de progression de lecture, favoris, suivis de sujets et abonnements aux rubriques des membres connectés.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Ajout de la transparence sur la transmission de contexte public vers un fournisseur LLM lors des mentions @ai et les exclusions strictes de confidentialité.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publication complète en 9 chapitres de la Politique de confidentialité : 3 catégories de collecte, 10 clés Cookie/stockage réelles, opt-out Umami, durées de conservation et portée de suppression.',
      },
    ],
  },

  rules: {
    kind: 'rules',
    code: 'DOC // 03',
    title: 'Règles et manuel de la communauté',
    subtitle: 'COMMUNITY RULES & OPERATIONAL HANDBOOK · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) défend l’ordre, la mesure et les échanges authentiques. Ce manuel rassemble nos lignes rouges ainsi que les règles en direct sur les comptes, invitations, 6 formats de sujets, protections anti-abus, économie Shanshi ({currencySymbol}), 30 niveaux, Marché et 6 jeux d’Arcade.',
    takeaways: [
      'Respect mutuel ; tolérance zéro envers contenus illégaux, harcèlement/doxxing, spam, flood IA et scripts.',
      'Les barèmes Shanshi ({currencySymbol}), 30 niveaux, dépenses du Marché et 6 jeux d’Arcade se synchronisent en direct sur cette page.',
      'Interdiction stricte du multi-compte et du commerce contre argent réel de comptes, invitations, points, objets ou UID.',
      'Gouvernance à deux niveaux, journal d’audit immuable, échelle à 4 niveaux et procédure de recours indépendante.',
    ],
    sections: [
      {
        id: 'r-ethos',
        num: '01',
        title: 'Valeurs communautaires et étiquette',
        paragraphs: [
          '{siteTitle} réunit écriture indépendante, Forum ouvert, cartes UID et économie communautaire sans argent réel.',
          'Critiquez les arguments et le code, jamais les personnes ; fournissez un contexte clair avant de poser une question ; citez toujours sources et licences.',
        ],
      },
      {
        id: 'r-account-invite',
        num: '02',
        title: 'Comptes, identifiants et responsabilité d’invitation',
        paragraphs: [
          'Un seul compte principal par personne physique. Prêt, partage et cession de compte sont interdits.',
        ],
        subsections: [
          {
            title: 'Identifiant, profil et sécurité',
            bullets: [
              'Sont interdits les identifiants purement numériques, les routes système réservées (admin, api, terms, privacy, rules, etc.) et toute usurpation officielle.',
              'Identifiant, pseudo, bio et sceau doivent rester exempts d’insultes, discriminations ou contenus obscènes.',
              'Mot de passe d’au moins 8 caractères ; activation 2FA recommandée dans /me?tab=security. Les liens de vérification expirent sous 24 h.',
              'Changement d’identifiant possible via le Marché (150 {currencySymbol} par défaut), délai de 30 jours (réinitialisable par carte).',
            ],
          },
          {
            title: 'Liens d’invitation et devoir de vigilance',
            bullets: [
              'Quotas, utilisations par lien et expiration sont gérés dans /me?tab=invites (la révocation restitue les places inutilisées).',
              'Ne partagez /i/:code qu’avec des proches de confiance ; toute vente ou diffusion publique de masse est interdite.',
              'En cas de bannissement d’un filleul pour spam, fraude ou attaque, vos liens et quotas peuvent être révoqués, voire votre compte sanctionné.',
            ],
          },
        ],
      },
      {
        id: 'r-posting-limits',
        num: '03',
        title: 'Six formats de sujets et protections anti-abus',
        paragraphs: [
          'Consultez les consignes de la rubrique cible (/forum), choisissez le format adapté et évitez les titres vagues ou doublons.',
        ],
        subsections: [
          {
            title: 'Guide des 6 formats structurés',
            bullets: [
              'Discussion : titre précis résumant la thèse et exposé clair.',
              'Q&A à prime (10–5 000 {currencySymbol}) : incluez un exemple minimal et acceptez rapidement la meilleure réponse ; aucune auto-attribution par comptes secondaires.',
              'Sondage : options neutres ; pas de manipulation ni sondage harcelant.',
              'Ressource : indiquez auteur et licence ; déblocage payant 5–100 {currencySymbol} (90 % auteur / 10 % brûlé). Liens trompeurs ou piratés interdits.',
              'Activité : date, lieu/modalité et capacité exacts ; prévenez en cas de modification.',
              'Débat : argumentation étayée et respect du camp opposé.',
            ],
          },
          {
            title: 'Limitation dynamique et protection anti-automatisation',
            paragraphs: [
              'Pour prévenir la force brute, les inscriptions massives, le spam et les abus, l’authentification, les publications, les téléversements et les formulaires publics sont protégés par des limites dynamiques et une vérification humaine respectueuse de la vie privée.',
            ],
            bullets: [
              'Tout dépassement entraîne une limitation temporaire (veuillez patienter avant de réessayer). Les seuils exacts et règles internes sont ajustés dynamiquement et ne sont pas divulgués afin d’empêcher le contournement automatisé.',
              'Sonder les seuils, rejouer des vérifications ou contourner les limites via des proxys est strictement interdit.',
            ],
          },
        ],
      },
      {
        id: 'r-checkin-earn',
        num: '04',
        title: 'Pointage quotidien, rattrapage et règles de gain Shanshi',
        paragraphs: [
          'Shanshi ({currencySymbol}) récompense la contribution authentique. Le plafond quotidien débute à 100 {currencySymbol} (LV.1) et atteint 550 {currencySymbol} (LV.30) ; primes Q&A et pourboires sont hors plafond.',
          'Le pointage se réinitialise à 00:00 (fuseau Asia/Shanghai par défaut) avec bonus progressifs aux jours 1–2, 3–6 et 7. Un oubli ne retire pas les points acquis et se rattrape par carte (2/mois standard, 1–5 gratuits/mois dès LV.6). Les charmes doublent les gains sur 3/7/14 jours.',
          'En complément, le centre des quêtes (/shanshi?tab=quests) propose un parcours débutant unique (une seule fois par compte, débloquant une médaille 3D et un cadre animé exclusifs à l’issue de toutes les étapes) ainsi que des défis hebdomadaires récompensant chaque semaine les connexions, publications et échanges authentiques. L’usage de comptes multiples, de spam ou d’automatisation pour détourner ces récompenses est interdit ; les balises spoiler et diagrammes doivent être employés avec courtoisie.',
        ],
        widget: 'live-earn-table',
      },
      {
        id: 'r-levels',
        num: '05',
        title: 'Échelle complète des 30 niveaux et privilèges',
        paragraphs: [
          'Les 30 niveaux (LV.1 Galet → LV.30 Shanse) parcourent 6 palettes : Pierre (1–5), Brume (6–10), Crête (11–15), Sommet (16–20), Encre (21–25), Vermillon et Or (26–30).',
          'L’ascension exige le seuil cumulé et les frais de gravure. Les dépenses normales ne réduisent pas le total cumulé. Monter de niveau augmente durablement plafond journalier, remise Marché (jusqu’à 50 %), plafond pourboire, rattrapages gratuits, sceau personnalisé (LV.2+) et quotas.',
        ],
        widget: 'live-level-ladder',
      },
      {
        id: 'r-economy-sinks',
        num: '06',
        title: 'Dépenses Shanshi, privilèges et discipline anti-inflation',
        paragraphs: [
          'Des dépenses équilibrées (mise en avant, sceaux, quotas, 10 % brûlés sur ressources payantes et ascensions) préservent la santé économique :',
        ],
        widget: 'live-sinks-table',
        callout: {
          tone: 'important',
          title: 'Économie sans argent réel et anti-transfert',
          body: 'Shanshi ({currencySymbol}) n’a aucune valeur monétaire. Transférer des points entre comptes liés via pourboires, primes, ressources ou Arcade entraîne confiscation et bannissement.',
        },
      },
      {
        id: 'r-market',
        num: '07',
        title: 'Marché Shanshi : objets, cadres, médailles et Coffre UID',
        paragraphs: [
          'Le Marché (/shanshi) regroupe 4 rayons bénéficiant automatiquement de votre remise de niveau (jusqu’à 50 % dès LV.3) :',
        ],
        subsections: [
          {
            title: '65 objets fonctionnels et privilèges (@AI, mises en avant, coffrets, lots & slots médailles)',
            paragraphs: [
              'Inclut bonus de pointage, mise en avant (remontée, surbrillance 24h/72h/7j), billets d’Arcade et privilèges d’identité. Strictement personnels et non transférables ; aucune restitution si un sujet promu est supprimé pour infraction.',
            ],
          },
          {
            title: '50 cadres d’avatar (dont 27 animés)',
            paragraphs: [
              'Des tracés industriels fins aux 27 cadres dynamiques (lueur, pulsation, anneau), pleinement animés sur les 6 apparences du Site.',
            ],
          },
          {
            title: '138 médailles de collection (10 catégories)',
            paragraphs: [
              'Couvrent 10 catégories (fondation, communauté, collection, pointage, création, réputation, économie, arcade, marché, honneur), affichables sur votre profil.',
            ],
          },
          {
            title: 'Coffre UID et 11 règles de motifs rares',
            paragraphs: [
              'Les inscriptions classiques commencent à 1000 en réservant 11 catégories : 1–3 chiffres, répétitions (AAA+), AAABBB, AABB, alternances (ABAB), palindromes (ABBA), suites (ABCD), nombres ronds (X000+) et triples finales (*AAA).',
              'Échange ouvert dès LV.1 avec délai de 7 jours (réinitialisable par carte). Toute capture scriptée ou revente en espèces entraîne confiscation et bannissement.',
            ],
          },
        ],
      },
      {
        id: 'r-arcade',
        num: '08',
        title: 'Arcade Shanshi (/arcade) : les 6 jeux et règles d’équité',
        paragraphs: [
          'Les 6 jeux vérifiés côté serveur appliquent des limites quotidiennes (extensibles via carte du Marché) et des multiplicateurs transparents :',
        ],
        widget: 'live-arcade-table',
        callout: {
          tone: 'warning',
          title: 'Anti-triche et divulgation responsable',
          body: 'Bots, rejeux, attaques concurrentielles et collusion entraînent un bannissement définitif. Signalez tout bogue économique ou Arcade à {contactEmail} pour reconnaissance officielle et récompense légitime.',
        },
      },
      {
        id: 'r-media-markdown',
        num: '09',
        title: 'Téléversements médias, Markdown et étiquette @mention',
        paragraphs: ['Les fichiers et textes mis en forme doivent respecter ces limites techniques et normes :'],
        subsections: [
          {
            title: 'Quotas d’images et conformité',
            bullets: [
              'Quotas : 3 Mo par image par défaut (plafond 10 Mo), 20 fichiers et 30 Mo par jour.',
              'Sécurité : contrôle d’intégrité des fichiers et réencodage supprimant les métadonnées EXIF.',
              'Contenu : aucun NSFW explicite, contenu choquant, image volée ou bannière QR publicitaire.',
            ],
          },
          {
            title: 'Markdown et @mentions',
            bullets: [
              'GFM et formules KaTeX pris en charge avec filtrage strict anti-XSS.',
              'Le spam de @mentions ou les éditions répétées pour harceler autrui sont sanctionnés.',
              'Usage loyal de l’assistant @ai : les membres connectés peuvent solliciter @ai dans les espaces activés dans le respect des délais de refroidissement, quotas quotidiens et frais Shanshi éventuels. Les injections de prompt visant à produire du contenu interdit ainsi que l’automatisation ou le multi-compte pour épuiser les quotas @ai sont strictement interdits.',
            ],
          },
        ],
      },
      {
        id: 'r-prohibited',
        num: '10',
        title: 'Dix lignes rouges (tolérance zéro)',
        paragraphs: ['Ces 10 infractions s’appliquent à tout champ texte ou média et entraînent retrait immédiat, saisie ou bannissement définitif :'],
        bullets: [
          '1. Contenu illégal ou dangereux : infractions légales, violence, haine, pornographie, phishing, proxys illicites.',
          '2. Harcèlement et doxxing : insultes, menaces, divulgation de données privées sans consentement.',
          '3. Spam et publicité non autorisée : démarchage, détournement d’affiliation, liens promotionnels.',
          '4. Multi-compte et blanchiment de points : fermes de pointage, parrainage, likes, Q&A ou pourboires.',
          '5. Commerce hors site contre argent : vente ou location de comptes, invitations, Shanshi, objets ou UID.',
          '6. Exploitation de failles et piratage : abus de bogues non signalés, logiciels craqués ou contenus piratés.',
          '7. Sondage de sécurité : scan d’API, attaques de trafic, contournement des contrôles de sécurité, limites dynamiques ou accès régionaux, tentatives d’injection ou d’élévation de privilèges.',
          '8. Flood IA de masse : publications automatisées creuses (l’aide à la relecture/traduction de vos textes est permise).',
          '9. Abus de ressources payantes ou primes : dissimulation de contenu frauduleux ou interdit derrière un paiement en points.',
          '10. Bots et automatisation : scripts de pointage, réponse automatique ou jeu automatisé en Arcade.',
        ],
      },
      {
        id: 'r-enforcement',
        num: '11',
        title: 'Gouvernance à deux niveaux, échelle à 4 degrés et recours',
        paragraphs: [
          'Les modérateurs de rubrique maintiennent l’ordre local tandis que les administrateurs du Site font respecter les lignes rouges, suspensions, reprises de points, audits d’invitations et recours, le tout tracé dans le journal d’audit.',
        ],
        table: {
          caption: 'Tableau 1 : Échelle de modération à 4 niveaux sur {siteTitle}',
          headers: ['Niveau', 'Déclencheurs typiques', 'Mesures appliquées'],
          monoCols: [],
          rows: [
            ['Niveau 1 · Rappel', 'Hors-sujet, mauvaise rubrique, titre racoleur, impolitesse légère', 'Déplacement/masquage, retrait d’épingle, notification'],
            ['Niveau 2 · Limite rubrique & reprise', 'Flood répété, provocation, spam @mention, ressource trompeuse', 'Suppression (sans remboursement promo), sourdine locale, reprise de Shanshi'],
            ['Niveau 3 · Suspension globale', 'Spam publicitaire, vente d’invitations, farm léger', 'Suspension temporaire, révocation des invitations/quotas, remise à zéro des gains abusifs'],
            ['Niveau 4 · Bannissement définitif', 'Violation des 10 lignes rouges, doxxing, attaques, vente en espèces', 'Bannissement permanent, reprise d’UID, gel des actifs et comptes liés'],
          ],
        },
        callout: {
          tone: 'info',
          title: 'Voie de recours indépendante',
          body: 'En cas d’erreur ou d’abus présumé, écrivez à {contactEmail} avec votre UID numérique, les liens concernés et un exposé objectif. Après audit du journal, toute erreur avérée est corrigée sans délai.',
        },
      },
      {
        id: 'r-updates',
        num: '12',
        title: 'Synchronisation en direct et révisions',
        paragraphs: [
          'Les tableaux des sections 04, 05, 06 et 08 reflètent en direct la configuration serveur ; les ajustements s’appliquent à l’avenir sans effet rétroactif sur les écritures passées.',
          'Les modifications substantielles sont publiées simultanément dans les 10 langues avec incrément de version (actuelle v' +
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
          'Mise à jour des règles d’usage équitable du Marché 2.0 : 92 styles sur 4 emplacements (filets de message inclus), 4 coffrets ciblés, 3 lots avec remboursement automatique de 50 % SS en cas de doublon, pass @AI, mises en avant multicolores, dons sans frais et jusqu’à 5 emplacements de médailles 3D.',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Ajout des règles pour 31 styles d’identité (pseudos, cartes, sceaux) et le coffret mystère de style (remboursement de 160 SS si collection complète) ; catalogue porté à 47 objets utilitaires.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Mise à jour du catalogue à 46 objets utilitaires, couvrant la carte critique probabiliste, le bouclier de série, le bonus création 24h, le boost hebdomadaire, les coupons et les outils d’Arcade.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Ajout des règles d’équité et d’attribution unique du parcours débutant et des récompenses exclusives de diplôme.',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Ajout des règles d’équité des défis hebdomadaires Shanshi, des usages de suivi de créateurs et des bonnes pratiques pour les spoilers et diagrammes.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Mise à jour du règlement pour le Forum ouvert : architecture plate à niveau unique, règles de publication directe, tags libres, critères d’épinglage global et d’essentiels, ainsi que bonnes pratiques de citation et d’édition.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Ajout des règles d’usage loyal, de quotas et d’interdiction des injections de prompt abusives pour @ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publication complète en 12 chapitres du Manuel des règles : comptes et invitations, 6 formats, protections anti-abus, tableaux en direct Shanshi/30 niveaux/Marché/6 jeux d’Arcade, médias, 10 lignes rouges et échelle à 4 niveaux.',
      },
    ],
  },
}
