import { LEGAL_EFFECTIVE_DATE,
  LEGAL_UPDATED_DATE, LEGAL_POLICY_VERSION, type LegalLocaleBundle } from '../legalTypes'

export const LEGAL_DOCS_DE: LegalLocaleBundle = {
  terms: {
    kind: 'terms',
    code: 'DOC // 01',
    title: 'Nutzungsbedingungen',
    subtitle: 'TERMS OF SERVICE · {siteTitle}',
    lead: 'Diese Nutzungsbedingungen regeln Zugriff und Nutzung von {siteTitle} ({siteUrl}) einschließlich aller Seiten, APIs, Mitgliedskonten, offenem Forum, Shanshi-Markt, UID-Tresor und Shanshi-Arcade.',
    takeaways: [
      'Das Ankreuzen der Einwilligung bei der Registrierung bestätigt ein Mindestalter von 16 Jahren (bzw. das gesetzliche digitale Einwilligungsalter) sowie die Akzeptanz dieser Bedingungen, der Datenschutzerklärung und der Community-Regeln.',
      'Sie behalten das volle Urheberrecht an Ihren eigenen Texten und Medien; {siteTitle} erhält nur eine nicht-exklusive Lizenz für Hosting, Suche und RSS/JSON-Auslieferung.',
      'Shanshi ({currencySymbol}), 30 Stufen, 50 Rahmen, 138 Medaillen, Gutscheine und Wunsch-UIDs sind rein virtuelle Community-Objekte ohne Geldwert — keinerlei Einzahlung, Auszahlung oder Echtgeldhandel.',
      'Alle 6 Arcade-Spiele (/arcade) laufen serverseitig geprüft ohne Geldeinsatz; Bots, Zweitkonten-Farming und reales Glücksspiel sind streng untersagt.',
    ],
    sections: [
      {
        id: 't-acceptance',
        num: '01',
        title: 'Geltungsbereich & Annahme der Bedingungen',
        paragraphs: [
          'Willkommen bei {siteTitle} (kanonische URL {siteUrl}, Host {siteHost}, nachfolgend „Website“). Diese Nutzungsbedingungen bilden eine verbindliche Vereinbarung für sämtliche Publikations-, Community-, Identitäts-, Punkte-, Arcade- und API-Funktionen.',
          'Durch Nutzung der Website, Kommentare, Gästebucheinträge, Newsletter-Abos, Link-/Domain-Anfragen oder das Einwilligungsfeld bei der Registrierung erkennen Sie diese Bedingungen samt Datenschutzerklärung und Community-Regeln (als verbindlichen Bestandteil) an.',
          'Für eine Mitgliedschaft müssen Sie mindestens 16 Jahre alt sein oder das lokale gesetzliche Mindestalter für Online-Einwilligungen erfüllen.',
        ],
      },
      {
        id: 't-account-uid',
        num: '02',
        title: 'Konto, numerische UID, Sicherheit & Client-Grenzen',
        paragraphs: [
          'Je nach Betriebsrichtlinie können offene Registrierung, manuelle Freigabe, Admin-Codes und Mitglieds-Einladungslinks (/i/:code) kombiniert aktiv sein. Erforderlich sind ein zulässiger Benutzername, eine gültige E-Mail und ein Passwort ab 8 Zeichen; Amtsanmaßung und reservierte Systempfade sind verboten.',
          'Jedes Konto erhält eine eindeutige numerische UID (ab 1000 unter Auslassung reservierter Muster) und eine Visitenkarte (/u/:uid). Normale wie Wunsch-UIDs sind plattformgebundene Nutzungs-IDs und dürfen weder verkauft, vermietet noch gehortet werden.',
        ],
        subsections: [
          {
            title: 'Zugangsdaten, 2FA & Verantwortlichkeit',
            paragraphs: [
              'Passwörter werden ausschließlich als gesalzene scrypt-Hashes gespeichert. Unter /me?tab=security können Sie jederzeit TOTP-2FA aktivieren, Wiederherstellungscodes verwalten und aktive Sitzungen beenden.',
              'Vorbehaltlich nachgewiesener serverseitiger Sicherheitsmängel gelten alle unter Ihrem Konto ausgeführten Aktionen als Ihre Handlungen. Bei Verdacht auf Fremdzugriff beenden Sie Sitzungen, ändern Ihr Passwort und kontaktieren {contactEmail}.',
            ],
          },
          {
            title: 'Browser-Erweiterungen & Automatisierungsgrenzen',
            paragraphs: [
              'Normales Lesen, Suchen, offizielle RSS-/JSON-Feeds sowie unbedenkliche Lese-Erweiterungen sind erlaubt.',
              'Massen-Scraping, Umgehen von Sicherheitsprüfungen, dynamischen Limits oder Zugriffskontrollen, Skript-Registrierungen, automatische Check-ins, automatisches Posten/Bounty-Sniping sowie Arcade-Bots sind verboten; unrechtmäßige Punkte und Gegenstände werden ohne Vorankündigung eingezogen.',
            ],
          },
        ],
      },
      {
        id: 't-lifecycle',
        num: '03',
        title: 'Sperrung, Sanktionen & Folgen der Kontolöschung',
        paragraphs: [
          'Bei Verstößen greift unsere 4-stufige Moderationsskala (Löschung, Ausblendung, Bereichs-Sperre, Rückforderung unzulässiger Shanshi, Entzug von Einladungen/Arcade, temporäre Sperre oder dauerhafter Ausschluss) mit unveränderlicher Audit-Protokollierung.',
          'Eine Kontolöschung kann jederzeit per E-Mail an {contactEmail} nach Identitätsprüfung und Abschluss offener Q&A-Kopfgelder beantragt werden.',
        ],
        bullets: [
          'Endgültige Löschung: E-Mail, Passwort-Hash, 2FA-Schlüssel, Recovery-Codes, Sitzungen und private Profildaten werden unwiderruflich entfernt.',
          'Diskussionskontinuität: Frühere öffentliche Beiträge können anonymisiert als „Gelöschtes Mitglied“ erhalten bleiben.',
          'Verfall virtueller Vorteile: Rest-Shanshi ({currencySymbol}), Inventar, Rahmen, Medaillen, Siegel und Wunsch-UID-Rechte erlöschen ersatzlos; der frühere Benutzername bleibt gegen Missbrauch gesperrt.',
        ],
      },
      {
        id: 't-ugc-ip',
        num: '04',
        title: 'Nutzerinhalte (UGC), Urheberrecht & Rechtsverletzungen',
        paragraphs: [
          'Das Urheberrecht an Ihren eigenen Artikeln, Kommentaren, Themen, Antworten, Umfragen, Ressourcen, Siegeln und Bildern verbleibt vollständig bei Ihnen.',
          'Sie räumen {siteTitle} eine weltweite, nicht-exklusive, unentgeltliche Lizenz (unterlizenzierbar nur an Hosting, CDN und Backups) zum Speichern, Darstellen, Indizieren und Ausliefern über RSS/JSON ein. Mit Löschung endet diese Lizenz für die Zukunft (vorbehaltlich Caches, Backups und gesetzlicher Pflichten).',
          'Sie sichern zu, über alle Veröffentlichungsrechte zu verfügen; Raubkopien, unlizenzierte Dateien und Schadcode liegen in alleiniger Verantwortung des Einsenders.',
          'Eigene Texte, Quellcode, Double-S-Logo, handgezeichnete Schweizer Vektor-Icons und das Drei-Themen-Designsystem der Website sind urheberrechtlich geschützt.',
        ],
        callout: {
          tone: 'info',
          title: 'Meldestelle für Urheberrechtsverstöße',
          body: 'Senden Sie Eigentumsnachweise, exakte URLs und Kontaktdaten an {contactEmail}. Bestätigte Meldungen werden zeitnah durch Entfernung oder Sperrung behoben.',
        },
      },
      {
        id: 't-circles',
        num: '05',
        title: 'Offenes Forum, Bereichsmoderation, Kopfgelder & bezahlte Ressourcen',
        paragraphs: [
          'Das Forum (/forum, /f/:slug, /t/:id) nutzt eine flache, einstufige Bereichsstruktur für öffentliche, beschränkte und private Bereiche mit 6 Formaten: Diskussion, Q&A-Kopfgeld, Umfrage, Ressource, Aktivität und Debatte.',
          'Haupt- und ernannte Moderatoren pflegen die lokale Ordnung in ihrem Bereich (Anpinnen, Hervorheben, Sperren, Ausblenden, lokale Stummschaltung); die Website-Administration behält das letzte Prüfungsrecht.',
        ],
        bullets: [
          'Q&A-Kopfgelder: Bei Erstellung atomar in {currencySymbol} gesperrt und mit Annahme der besten Antwort unwiderruflich ausgezahlt.',
          'Ressourcen-Freischaltung: 5–100 {currencySymbol} (90 % Urheber / 10 % verbrannt gegen Inflation). Bei nachgewiesenem Betrug werden Erträge eingezogen und erstattet.',
          'Trinkgelder: Sofortig und unwiderruflich; Punktetransfers zwischen Zweitkonten sind verboten.',
        ],
      },
      {
        id: 't-economy',
        num: '06',
        title: 'Virtuelle Shanshi-Ökonomie ({currencySymbol}), 30 Stufen, Markt & UIDs',
        paragraphs: [
          'Die Plattform umfasst Shanshi ({currencySymbol}), 30 Wachstumsstufen (LV.1–LV.30), 65 Funktionsobjekte und Privilegien (inkl. @AI-Tickets, Mehrfarb-Highlights, Trinkgeldschutz, Stil-Boxen, Themen-Sets & Medaillen-Slots), 51 Rahmen, 92 dauerhafte Stil-Dekore (36 Namensfarben, 24 Karten-Themes, 20 Siegel-Finishes, 12 Beitragslinien), 139 Medaillen und den UID-Tresor (/shanshi) mit unveränderlichem Buchungsjournal und 10-sprachigem CSV-Export.',
          'Käufe von Objekten, Rahmen, Medaillen, Siegeln, Namensänderungen und UID-Tauschen sind endgültig. Bei regelwidrigen hervorgehobenen Beiträgen erfolgt keine Erstattung.',
          'Wir dürfen Sätze, Tageslimits, Preise oder virtuelle Funktionen zur Inflationskontrolle ohne Geldausgleich anpassen sowie unrechtmäßige Bestände einziehen.',
        ],
        callout: {
          tone: 'important',
          title: 'Kein Geldwert — reiner Community-Status',
          body: 'Shanshi ({currencySymbol}), Stufen, Rahmen, Medaillen, Gutscheine, Siegel und Wunsch-UIDs gelten ausschließlich innerhalb von {siteTitle} ({siteHost}), besitzen keinerlei Geldwert und dürfen weder gegen Echtgeld aufgeladen, ausgezahlt noch extern gehandelt werden.',
        },
      },
      {
        id: 't-arcade',
        num: '07',
        title: 'Shanshi-Arcade (/arcade): Fairness & Nicht-Glücksspiel-Hinweis',
        paragraphs: [
          'Die Arcade bietet 6 leichte Community-Spiele auf virtuelle Punkte: Steinbruch-Blindbox, Codeknacker, Shanshi-Minen, Glücksrad, Blackjack und Hi-Lo-Kaskade samt Bestenlisten.',
          'Alle Ziehungen, Minen, Karten und Garantien berechnet ausschließlich der Server per kryptografischem Zufallsgenerator; Limits und Multiplikatoren stehen offen in den Community-Regeln.',
          'Wahrscheinlichkeitsspiele können langfristig geringere Durchschnittserträge liefern; spielen Sie maßvoll. Bots, Replay-Angriffe und Absprachen führen zum dauerhaften Ausschluss.',
        ],
        callout: {
          tone: 'warning',
          title: 'Kein Glücksspiel — reine Unterhaltung ohne Echtgeld',
          body: 'Die Arcade nutzt ausschließlich wertlose Community-Punkte ({currencySymbol}) ohne Geldeinzahlung, Barauszahlung oder Sachpreise.',
        },
      },
      {
        id: 't-external',
        num: '08',
        title: 'Externe Links, RSS, Domain-Galerie & GeoIP-Kontrolle',
        paragraphs: [
          'Externe Websites im Verzeichnis (/links) und RSS-Reader werden eigenständig betrieben; wir übernehmen keine Gewähr für deren Inhalte oder Datenschutz.',
          'Die Domain-Galerie (/domains) samt Anfrageformular dient rein der Information und begründet kein verbindliches Kauf- oder Treuhandangebot.',
          'Aus Sicherheits- und Compliance-Gründen kann regionales GeoIP aktiv sein; bei Fehlblockaden steht ein integriertes Einspruchsformular bereit.',
        ],
      },
      {
        id: 't-disclaimer',
        num: '09',
        title: 'Verfügbarkeit, Gewährleistungsausschluss & Haftungsgrenze',
        paragraphs: [
          'Soweit gesetzlich zulässig, wird die Website unentgeltlich „wie besehen“ ohne Garantie auf unterbrechungsfreien Betrieb oder ewige Speicherung bereitgestellt. Sichern Sie wichtige Texte lokal.',
          'Für Ausfälle durch Wartung, Netz-/CDN-Störungen, höhere Gewalt oder Angriffe haften wir nicht für mittelbare Schäden oder entgangenen Gewinn.',
          'Mitgliederbeiträge spiegeln ausschließlich die Meinung der jeweiligen Verfasser wider.',
          'Der integrierte Community-KI-Assistent (@ai) erstellt hilfreiche Antworten ausschließlich dann, wenn ein angemeldeter Nutzer @ai ausdrücklich erwähnt. KI-Ausgaben können Fehler oder veraltete Angaben enthalten und stellen keine Rechts-, Medizin-, Finanz- oder Fachberatung dar; die eigenständige Prüfung liegt beim Nutzer. Ist eine Shanshi-Gebühr pro Anfrage aktiviert und schlägt der Modellabruf fehl, wird der Betrag automatisch vollständig erstattet.',
          'Mitglieder können unter /me?tab=security optional Passkeys für eine passwortlose Anmeldung per öffentlichem Schlüssel einrichten. Interne Suche und Themen-Zusammenfassungen durch @ai berücksichtigen ausschließlich öffentlich sichtbare, unverschlüsselte Inhalte; einmalige Starter-Aufgaben (einschließlich exklusiver 3D-Abschlussmedaille und animiertem Rahmen ohne Geldwert und nicht übertragbar), wöchentliche Shanshi-Herausforderungen, Autoren-Follows und automatische Wochen-Digests unterliegen ebenfalls diesen Bedingungen.',
        ],
      },
      {
        id: 't-changes',
        num: '10',
        title: 'Änderungen, Salvatorische Klausel & Kontakt',
        paragraphs: [
          'Wesentliche Änderungen erhöhen die Version (aktuell v' +
            LEGAL_POLICY_VERSION +
            '), werden protokolliert und in /me?tab=security zur Bestätigung angezeigt.',
          'Die Unwirksamkeit einzelner Bestimmungen lässt die übrigen Regelungen unberührt.',
          'Kontakt für Rechtliches und Urheberrecht: {contactEmail}.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Markt 2.0 auf 209 virtuelle Artikel ohne Geldwert erweitert: 92 Stil-Dekore (36 Namensfarben, 24 Karten-Themes, 20 Siegel-Finishes, 12 neue Beitragslinien), 4 gezielte Stil-Boxen, 3 vierteilige Themen-Sets (50 % SS-Erstattung für Duplikate), @AI-Tickets & Tageskontingent-Boost, mehrfarbige Themen-Highlights, gebührenfreier Trinkgeldschutz, Arcade-Pakete sowie dauerhafte Erweiterung der 3D-Medaillen-Slots (3→5).',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          '31 dauerhafte Stil-Dekore (Namensfarben/-verläufe, Karten-Themes, Siegel-Finishes) sowie die Stil-Überraschungsbox ergänzt; Funktionsobjekte auf 47 erweitert.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Marktkatalog auf 46 Funktionsobjekte erweitert: zufallsbasierte Check-in-Krit-Karte, Serien-Schutzschild, 24h-Aktivitäts-Boost ×2, Wochen-Boost ×1.5, Aufstiegs-/Marktgutscheine, Push-Cooldown-Reset sowie Minen-/Blackjack-Helfer.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Bedingungen für einmalige seitenweite Starter-Aufgaben sowie exklusive Abschluss-Sammlerstücke (3D-Medaille und animierter Rahmen, ohne Geldwert und nicht übertragbar) ergänzt.',
      },
      {
        version: '2026.11.29.3',
        date: '2026-11-29',
        summary:
          'Optionale Anmeldung über GitHub und Google, 1-Schritt-Registrierungsabschluss mit Pflichtzustimmung sowie Kontoverknüpfung/-trennung unter Sicherheit ergänzt (nur Basis-ID und bestätigte E-Mail; keine dauerhafte Speicherung externer Zugriffstoken).',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Hinweise zu optionalen Passkeys ohne Passwort, rein öffentlicher @ai-Suche und Themen-Zusammenfassung, wöchentlichen Shanshi-Herausforderungen (ohne Geldwert), Autoren-Follows und automatischem Wochen-Digest ergänzt.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Umstellung auf den offenen Foren-Modus (/forum, /f/:slug, /t/:id) mit flacher, einstufiger Bereichsstruktur sowie klaren Regeln für direktes Posten in öffentlichen Bereichen, redaktionelle Bereichsplanung, globales Anpinnen, Highlights, Antwort-Bearbeitung und Abwärtskompatibilität alter Links.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Haftungsausschluss, automatische Shanshi-Erstattung bei Fehler für den @ai-Assistenten sowie Reservierung des Benutzernamens ai ergänzt.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Vollständige 10-Kapitel-Fassung der Nutzungsbedingungen veröffentlicht: numerische UIDs, Client-Grenzen, Kontolöschung, UGC/Urheberrecht, Kreise/Kopfgelder/Ressourcen, 30-Stufen-Ökonomie und Nicht-Glücksspiel-Arcade.',
      },
    ],
  },

  privacy: {
    kind: 'privacy',
    code: 'DOC // 02',
    title: 'Datenschutzerklärung',
    subtitle: 'PRIVACY POLICY · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) folgt strikter Datenminimierung und technischer Transparenz: alle erhobenen Datenkategorien, exakte Cookie-/localStorage-/sessionStorage-Schlüssel, Kryptografie, Fristen und Ihre Rechte.',
    takeaways: [
      'Kein Verkauf oder Handel mit personenbezogenen Daten — null Werbe-SDKs und null seitenübergreifende Tracking-Cookies.',
      'Passwörter mit scrypt, 2FA-Geheimnisse mit AES-256-GCM, Session-Cookies HttpOnly + SameSite=Strict, sowie automatische EXIF-Entfernung bei Bildern.',
      'Selbstgehostetes cookie-freies Umami ({umamiHost}); in Abschnitt 05 per Klick vollständig für diesen Browser abschaltbar.',
      'Profil, Geräte, E-Mail-Präferenzen und 10-sprachiger CSV-Export jederzeit in /me; vollständiger Export oder Kontolöschung per E-Mail.',
    ],
    sections: [
      {
        id: 'p-overview',
        num: '01',
        title: 'Datenschutzversprechen & Verantwortlicher',
        paragraphs: [
          'Datenschutz ist von Grund auf in {siteTitle} ({siteUrl}) verankert. Die Website wird unabhängig mit eigener Datenbank betrieben und gibt keine Daten an Werbenetzwerke oder Datenbroker weiter.',
          'Diese Erklärung gilt für alle Funktionen, Konten, Forum, Markt, Arcade, Newsletter und Formulare. Datenschutzkontakt: {contactEmail}.',
        ],
      },
      {
        id: 'p-collection',
        num: '02',
        title: 'Erhobene Daten im Detail',
        paragraphs: [
          'Wir erheben nur das betrieblich Notwendige. Wenn die optionale GitHub- oder Google-Anmeldung aktiviert ist und von dir gewählt wird, werden bei der Autorisierung lediglich Konto-ID, Anzeigename, Avatar-URL und bestätigte E-Mail gelesen; externe Zugriffstoken werden nicht dauerhaft gespeichert, und private Direktnachrichten existieren nicht.',
        ],
        subsections: [
          {
            title: 'Direkt von Ihnen angegebene Daten',
            bullets: [
              'Konto & Profil: Benutzername, Anzeigename, E-Mail, Passwort (ausschließlich scrypt-Hash), Bio, Website-URL, hochgeladener Avatar.',
              '2FA-Daten: AES-256-GCM-verschlüsselter TOTP-Schlüssel sowie Einweg-Hashes der Wiederherstellungscodes.',
              'Öffentliche Beiträge & Formulare: Artikel, Themen/Antworten, Abstimmungen, Kommentare, Gästebuch, Double-Opt-in-Newsletter, Link-/Domain-Anfragen und GeoIP-Einsprüche.',
            ],
          },
          {
            title: 'Automatisch protokollierte Sicherheitsdaten',
            bullets: [
              'IP-Adresse: für dynamische Limits, Brute-Force-Schutz, Sicherheits-Audit-Logs, regionale Zugriffsprüfung, Einwilligungsnachweis und Anti-Multi-Accounting.',
              'Sitzungsdaten: Zeitstempel, User-Agent, Login-IP (nur ein Einweg-Hash des Tokens gespeichert; Verwaltung unter /me?tab=security).',
              'Einwilligungsnachweis: akzeptierte Version, Zeitstempel und IP.',
            ],
          },
          {
            title: 'Community- & Ökonomie-Aufzeichnungen',
            bullets: [
              'Identität: numerische UID, 30 Stufen, Rahmen, Medaillen, Siegel und Einladungszuordnung.',
              'Journal & Arcade: unveränderliches Shanshi-Journal ({currencySymbol}) mit CSV-Export, Inventar, Kopfgelder, Spielsitzungen, Ranglisten und Benachrichtigungen.',
            ],
          },
        ],
      },
      {
        id: 'p-purpose',
        num: '03',
        title: 'Verarbeitungszwecke',
        paragraphs: ['Daten werden ausschließlich für folgende Zwecke genutzt — niemals für Werbeprofile:'],
        bullets: [
          'Authentifizierung, 2FA, Sitzungsverwaltung, Darstellung, Suche und RSS-Feeds.',
          'Ökonomie- & Arcade-Integrität: atomare Buchführung, Tageslimits und Missbrauchserkennung.',
          'Sicherheit gegen Angriffe, Spam und XSS sowie nachvollziehbare Moderationsprotokolle.',
          'Angeforderte E-Mails mit Ein-Klick-HMAC-Abmeldelink.',
        ],
      },
      {
        id: 'p-cookies',
        num: '04',
        title: 'Vollständiges Cookie-, localStorage- & sessionStorage-Verzeichnis',
        paragraphs: [
          'Es werden nur notwendige Erstanbieter-Cookies für Anmeldung und Sprach-SSR gesetzt; Darstellung und Entwürfe verbleiben lokal im Browser:',
        ],
        table: {
          caption: 'Tabelle 1: Reale Cookies & Speicher-Schlüssel von {siteTitle} ({siteHost})',
          headers: ['Speichertyp', 'Exakter Schlüssel', 'Zweck & Sicherheitsattribute', 'Speicherdauer'],
          monoCols: [1],
          rows: [
            ['Notw. Cookie', 'wwwss_member_session', 'Mitglieds-Sitzungstoken (Path=/api; HttpOnly; SameSite=Strict; Secure)', '7 Tage oder Logout'],
            ['Notw. Cookie', 'guestbook_session', 'Admin-Konsolen-Sitzung (HttpOnly; SameSite=Strict; Secure)', '24 Std. oder Logout'],
            ['Notw. Cookie', 'wwwss_oauth_tx / wwwss_oauth_pending', 'Kurzlebiger Status- und 1-Schritt-Registrierungstoken ausschließlich während der GitHub-/Google-Anmeldung (Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Secure)', 'Max. 10 Min.; sofort gelöscht'],
            ['Funkt. Cookie', 'wwwss_lang', 'Gewählte Sprache (10 Sprachen für flackerfreies SSR)', 'Bis zur Löschung'],
            ['localStorage', 'wwwss-skin / wwwss-theme / wwwss-default-skin', 'Thema (Swiss/Minimal/Paper) & Hell/Dunkel/System', 'Nur lokal im Browser'],
            ['localStorage', 'wwwss-read-width / wwwss-read-font / Lesestand & Lesezeichen', 'Textbreite, Schriftgröße, Scrollposition & Lesezeichen', 'Nur lokal im Browser'],
            ['localStorage', 'wwwss_arcade_sound / wwwss_arcade_turbo', 'Arcade-Ton & Turbo-Animation', 'Nur lokal im Browser'],
            ['localStorage', 'Entwürfe / Gastsignatur / Suchverlauf / wwwss-dismissed-ann', 'Entwurfsschutz, Gastsignatur & ausgeblendete Hinweise', 'Nur lokal im Browser'],
            ['localStorage', 'wwwss-auth-sync / wwwss-member-signed-out / Nav-Cache', 'Tab-übergreifende Login-Sync & schneller Menüstart', 'Nur lokal im Browser'],
            ['localStorage', 'umami.disabled / wwwss-admin-browser', 'Deaktiviert anonyme Umami-Statistiken vollständig', 'Nur lokal im Browser'],
            ['sessionStorage', 'wwwss-unlock:<slug> / Scroll-Snapshots', 'Temporäre Freischaltung geschützter Artikel & Rücksprung', 'Bei Tab-Schließung weg'],
          ],
        },
      },
      {
        id: 'p-analytics-thirdparty',
        num: '05',
        title: 'Selbstgehostete Analyse & Dritt-Infrastruktur',
        paragraphs: ['Kerndaten bleiben auf eigener Infrastruktur; folgende technische Komponenten sind im Einsatz:'],
        bullets: [
          'Selbstgehostetes cookie-freies Umami ({umamiHost}): aggregierte Aufrufe & Länderverteilung (/observatory) ohne Kontoverknüpfung; unten direkt abschaltbar.',
          'Cloudflare Edge: HTTPS/TLS, statisches Caching, DDoS-Schutz und Ländercode CF-IPCountry.',
          'Lokale Offline-GeoIP-Datenbank: IP-Abgleich erfolgt lokal am Server ohne unnötige Fremdabfragen.',
          'Optionales Gravatar-Fallback: nur ohne eigenen Avatar bei hinterlegter E-Mail; eigener Upload unter /me?tab=profile lädt 100 % lokal.',
          'SMTP & Webhooks: ausschließlich für Transaktionsmails, bestätigte Abos und Betreiber-Sicherheitsmeldungen.',
          'Community-KI-Assistent (@ai, nur bei aktiver Erwähnung): Ausschließlich wenn ein angemeldetes Mitglied @ai in Forenbereichen, Artikelkommentaren oder im Gästebuch ausdrücklich erwähnt, übermittelt der Server den öffentlichen Themen-/Artikelauszug, den öffentlichen Gesprächskontext und die Frage an den vom Betreiber konfigurierten LLM-Anbieter. Kostenpflichtig gesperrte Inhalte, unveröffentlichte Entwürfe, E-Mail-Adressen, Passwort-Hashes, Sitzungstoken und Client-IPs werden strikt ausgeschlossen; geben Sie in @ai-Anfragen keine sensiblen personenbezogenen Daten ein.',
          'Passkeys, Cloud-Synchronisierung, Echtzeit-Stream & Offline-Cache: Optionale Passkeys speichern serverseitig nur Ihren öffentlichen Schlüssel (Biometriedaten verlassen niemals Ihr Gerät). Für angemeldete Mitglieder werden geräteübergreifende Lesezeichen, Textmarkierungen, unveröffentlichte Entwürfe und Autoren-Follows sicher synchronisiert und bei Kontolöschung entfernt. Live-Benachrichtigungen und Hinweise auf neue Antworten nutzen einen Echtzeit-Ereignisstream; automatische Wochen-Digests gehen nur an doppelt bestätigte Abonnenten mit Ein-Klick-Abmeldelink; zudem werden statische Assets und besuchte öffentliche Seiten offline im Browser zwischengespeichert (private APIs und der Admin-Bereich bleiben ausgeschlossen).',
        ],
        widget: 'umami-optout',
      },
      {
        id: 'p-security',
        num: '06',
        title: 'Datenspeicherung & Sicherheitsgrundsätze',
        paragraphs: [
          'Kerndaten liegen in einer isolierten serverseitigen Datenbank mit regelmäßigen konsistenten Backups und strengen Zugriffsrechten. Um gezielte Umgehungen zu verhindern, werden genaue Schwellenwerte und interne Schutzmechanismen nicht öffentlich dokumentiert.',
        ],
        bullets: [
          'Zugangsdaten-Schutz: Passwörter werden ausschließlich als gesalzene Einweg-Hashes gespeichert; sensible 2FA-Geheimnisse sind verschlüsselt; Sitzungs- und E-Mail-Tokens liegen nur gehasht vor.',
          'Transport & datenschutzfreundliche Prüfung: erzwungenes HTTPS/TLS, strenge Zugriffskontrollen, dynamische Missbrauchslimits, eigene datenschutzfreundliche menschliche Prüfung (ohne Drittanbieter-Werbe-CAPTCHA, ohne Tracking-Cookies oder Fingerprinting) und Rich-Text-Bereinigung.',
          'EXIF-Entfernung: Uploads werden serverseitig geprüft und neu kodiert, um GPS- und Kameradaten automatisch zu entfernen.',
        ],
      },
      {
        id: 'p-retention',
        num: '07',
        title: 'Speicherfristen & Umfang bei Kontolöschung',
        paragraphs: ['Daten werden nur solange aufbewahrt, wie Betrieb, Buchführung und Sicherheit es erfordern:'],
        table: {
          caption: 'Tabelle 2: Schutzmaßnahmen & Standard-Speicherfristen auf {siteTitle}',
          headers: ['Datenkategorie', 'Schutzmaßnahmen', 'Standardfrist'],
          monoCols: [],
          rows: [
            ['Profil & Einwilligungsnachweis', 'Gesalzener Passwort-Hash, verschlüsselte 2FA, Zugriffstrennung', 'Kontodauer; sensible Felder bei Löschung entfernt'],
            ['Sitzungen & E-Mail-Tokens', 'Nur Einweg-Hash ohne Klartext', 'Automatischer Ablauf nach Gültigkeit; sofort bei Logout/Reset'],
            ['Öffentliche Artikel, Themen & Antworten', 'Rich-Text-Filter & EXIF-Entfernung', 'Bis Löschung; bei Kontoschließung anonymisiert'],
            ['Shanshi-Journal, Kopfgelder & Arcade', 'Unveränderliches Append-only-Journal', 'Für Abgleich & Missbrauchsschutz; E-Mail-Bezug getrennt'],
            ['Sicherheits-Audit-Logs', 'Append-only, nur Hauptadmins', 'Langfristig für Sicherheit & Einsprüche'],
            ['Temporärer Anti-Missbrauchs- & Prüfstatus', 'Kurzlebiger Zustand ohne Personen- oder Gerätedaten', 'Nach kurzem Sicherheitsfenster automatisch gelöscht'],
          ],
        },
        subsections: [
          {
            title: 'Umfang der Kontolöschung',
            paragraphs: ['Nach Identitätsprüfung Ihrer Anfrage an {contactEmail} erfolgt diese unwiderrufliche Bereinigung:'],
            bullets: [
              'Dauerhaft gelöscht: E-Mail, Passwort-Hash, 2FA-Schlüssel & Codes, Sitzungen, Bio, Avatar-Datei, Benachrichtigungen, ungenutzte Einladungen und Entwürfe.',
              'Beendet: Shanshi-Restguthaben ({currencySymbol}), Objekte, Rahmen, Medaillen, Siegel und Wunsch-UID; der Benutzername bleibt reserviert.',
              'Anonymisiert: öffentliche Beiträge verbleiben als „Gelöschtes Mitglied“, Mehrparteien-Buchungen ohne Personenbezug.',
            ],
          },
        ],
      },
      {
        id: 'p-rights',
        num: '08',
        title: 'Betroffenenrechte & Selbstverwaltung',
        paragraphs: [
          'Wir wahren Auskunft, Berichtigung, Datenübertragbarkeit, Widerruf und Löschung. Nutzen Sie die Direktlinks unten oder schreiben Sie an {contactEmail} (Bearbeitung regulär binnen 7 Werktagen).',
        ],
        widget: 'privacy-rights',
      },
      {
        id: 'p-children-updates',
        num: '09',
        title: 'Minderjährigenschutz, Drittlandtransfer & Aktualisierungen',
        paragraphs: [
          'Das Angebot richtet sich nicht an Kinder unter 16 Jahren. Erziehungsberechtigte können über {contactEmail} eine umgehende Löschung veranlassen.',
          'Über das globale CDN kann verschlüsselter Datenverkehr Grenzen unter gleichem Schutzniveau überschreiten.',
          'Änderungen an Datenfeldern oder Speicherschlüsseln werden synchron in allen 10 Sprachen mit Versionsanstieg veröffentlicht.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Datenminimierung für optionale GitHub-/Google-Anmeldung sowie kurzlebige Autorisierungs-Cookies (wwwss_oauth_tx, wwwss_oauth_pending) offengelegt; externe Zugriffstoken werden nicht gespeichert, Trennung jederzeit möglich.',
      },
      {
        version: '2026.11.29.2',
        date: '2026-11-29',
        summary:
          'Offenlegung zu Passkeys-Schlüsseln, Cloud-Lesezeichen/Markierungen/Entwürfen, Autoren-Follows, Echtzeit-Ereignisstream, Abmeldung vom Auto-Digest, öffentlichem @ai-Such-/Zusammenfassungsrahmen und statischem Offline-Cache.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Offenlegung der lokalen Foren-Ansichtsschlüssel (wwwss-forum-view, wwwss-forum-last-board) sowie der Speicherung von Lesefortschritt, Lesezeichen, Themen-Beobachtungen und Bereichs-Follows für angemeldete Mitglieder.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Datentransfer-Rahmen und strikte Ausschlüsse sensibler Daten bei aktiver Nutzung des @ai-Assistenten offengelegt.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Vollständige 9-Kapitel-Datenschutzerklärung veröffentlicht: 3 Erhebungskategorien, 10 reale Cookie-/Speicherschlüssel, Umami-Opt-out, Fristentabelle und Löschumfang.',
      },
    ],
  },

  rules: {
    kind: 'rules',
    code: 'DOC // 03',
    title: 'Community-Regeln & Handbuch',
    subtitle: 'COMMUNITY RULES & OPERATIONAL HANDBOOK · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) steht für Ordnung, Sachlichkeit und nachhaltigen Austausch. Dieses Handbuch vereint Verbote und 4-Stufen-Moderation mit den Live-Regeln für Konten, Einladungen, 6 Themenformate, Missbrauchsschutz, Shanshi ({currencySymbol}), alle 30 Stufen, Markt und 6 Arcade-Spiele.',
    takeaways: [
      'Respektvoller Dialog; Nulltoleranz bei Rechtsverstößen, Beleidigung/Doxxing, Spam, KI-Massenflut und Automatisierung.',
      'Shanshi-Belohnungen ({currencySymbol}), 30 Stufen, Markt-Verbrauch und 6 Arcade-Spiele synchronisieren sich live auf dieser Seite.',
      'Strenges Verbot von Multi-Accounting sowie Echtgeldhandel mit Konten, Einladungen, Punkten, Objekten oder Wunsch-UIDs.',
      'Zweistufige Governance, unveränderliche Audit-Logs, 4-Stufen-Skala und unabhängiges Einspruchsverfahren.',
    ],
    sections: [
      {
        id: 'r-ethos',
        num: '01',
        title: 'Community-Werte & Grundetikette',
        paragraphs: [
          '{siteTitle} verbindet tiefgehendes Schreiben, ein offenes Forum, UID-Profile und eine bargeldlose Punkte-Ökonomie.',
          'Kritisieren Sie Argumente und Code statt Personen, recherchieren Sie vor Fragen und nennen Sie bei Zitaten stets Autor und Lizenz.',
        ],
      },
      {
        id: 'r-account-invite',
        num: '02',
        title: 'Konten, Benutzernamen & Einladungsverantwortung',
        paragraphs: [
          'Pro natürlicher Person ist ein Hauptkonto zulässig. Verleihen, Teilen oder Übertragen von Konten ist verboten.',
        ],
        subsections: [
          {
            title: 'Benutzernamen, Profil & Sicherheit',
            bullets: [
              'Rein numerische Namen, reservierte Systempfade (admin, api, terms, privacy, rules usw.) und Amtsanmaßung sind gesperrt.',
              'Name, Bio und Schweizer Siegel dürfen keine Beleidigungen, Diskriminierung oder Obszönitäten enthalten.',
              'Mindestens 8 Passwortzeichen; 2FA in /me?tab=security dringend empfohlen. Bestätigungslinks gelten 24 Stunden.',
              'Namenswechsel per Markt-Karte (Standard 150 {currencySymbol}), 30 Tage Sperrfrist (zurücksetzbar per Karte).',
            ],
          },
          {
            title: 'Einladungslinks & Sorgfaltspflicht',
            bullets: [
              'Kontingente, Nutzungen und Laufzeit werden unter /me?tab=invites verwaltet (Widerruf erstattet freie Plätze).',
              'Teilen Sie /i/:code nur mit vertrauenswürdigen Bekannten; Verkauf oder öffentliche Massenverteilung sind untersagt.',
              'Bei Sperre eines Eingeladenen wegen Spam, Missbrauch oder Angriffen können Ihre Links/Kontingente widerrufen und verbundene Sanktionen verhängt werden.',
            ],
          },
        ],
      },
      {
        id: 'r-posting-limits',
        num: '03',
        title: 'Sechs Themenformate & Missbrauchsschutz',
        paragraphs: [
          'Prüfen Sie vor dem Posten im Forum (/forum) Thema und Hinweise des Zielbereichs, wählen Sie das passende Format und vermeiden Sie Clickbait oder Doppelposts.',
        ],
        subsections: [
          {
            title: 'Regeln der 6 strukturierten Formate',
            bullets: [
              'Diskussion: prägnanter Titel und strukturierte Argumentation.',
              'Q&A-Kopfgeld (10–5.000 {currencySymbol}): minimales Beispiel angeben und beste Antwort zügig annehmen; keine Selbstannahme über Zweitkonten.',
              'Umfrage: neutrale Optionen, keine Stimmmanipulation oder Pranger-Umfragen.',
              'Ressource: Autor, Version und Lizenz angeben; Freischaltung 5–100 {currencySymbol} (90 % Autor / 10 % verbrannt). Betrug und Raubkopien sind verboten.',
              'Aktivität: verlässliche Angaben zu Termin, Ort und Kapazität.',
              'Debatte: faktenbasierte Argumentation ohne persönliche Angriffe.',
            ],
          },
          {
            title: 'Dynamische Begrenzung & Anti-Automatisierung',
            paragraphs: [
              'Zum Schutz vor Brute-Force, Massenregistrierungen, Spam und Missbrauch sind Anmeldung, Registrierung, Beiträge, Uploads und öffentliche Formulare durch dynamische Limits sowie datenschutzfreundliche menschliche Prüfungen geschützt.',
            ],
            bullets: [
              'Bei Überschreitung werden Anfragen vorübergehend gedrosselt (bitte kurz warten und erneut versuchen). Genaue Schwellenwerte und Prüfregeln werden dynamisch angepasst und bewusst nicht veröffentlicht.',
              'Das Ausloten von Grenzen, Wiederverwenden von Prüfnachweisen oder Umgehen per Proxy-Rotation ist streng untersagt.',
            ],
          },
        ],
      },
      {
        id: 'r-checkin-earn',
        num: '04',
        title: 'Täglicher Check-in, Nachholen & Shanshi-Einnahmen',
        paragraphs: [
          'Shanshi ({currencySymbol}) belohnt hochwertige Beiträge. Das Tageslimit startet bei 100 {currencySymbol} (LV.1) und steigt bis 550 {currencySymbol} (LV.30); Kopfgelder und Trinkgelder gelten zusätzlich.',
          'Der Reset erfolgt um 00:00 (Standard Asia/Shanghai) mit gestaffelten Serienprämien (Tag 1–2, 3–6, 7). Unterbrechungen ziehen nichts ab und lassen sich nachholen (2×/Monat regulär, 1–5× gratis ab LV.6). Doppel-Talismane verdoppeln den Check-in für 3/7/14 Tage.',
          'Zusätzlich bietet das Aufgabenzentrum (/shanshi?tab=quests) einmalige Starter-Aufgaben (einmal je Konto; bei vollständigem Abschluss gibt es eine exklusive 3D-Medaille und einen animierten Rahmen) sowie wöchentliche Herausforderungen für echte Check-ins, Beiträge und Interaktionen. Missbrauch über Zweitkonten, Spam oder Skripte ist untersagt; Spoiler-Blöcke und Diagramme sollten rücksichtsvoll eingesetzt werden.',
        ],
        widget: 'live-earn-table',
      },
      {
        id: 'r-levels',
        num: '05',
        title: 'Vollständige 30-Stufen-Leiter & Privilegien',
        paragraphs: [
          '30 Stufen (LV.1 Kiesel → LV.30 Shanse) in 6 Farbpaletten: Stein (1–5), Nebel (6–10), Grat (11–15), Gipfel (16–20), Tusche (21–25), Zinnober & Gold (26–30).',
          'Der Aufstieg erfordert Gesamteinnahme + Prägegebühr; reguläre Ausgaben mindern den Gesamtwert nicht. Höhere Stufen erhöhen dauerhaft Tageslimit, Marktrabatt (bis 50 %), Trinkgeldlimit, Gratis-Nachholen, eigenes Siegel (ab LV.2) und Kontingente.',
        ],
        widget: 'live-level-ladder',
      },
      {
        id: 'r-economy-sinks',
        num: '06',
        title: 'Shanshi-Verbrauch, Privilegien & Anti-Inflation',
        paragraphs: [
          'Transparente Verbrauchswege (Promotion, Siegel, Kontingente, 10 % Burn bei Ressourcen und Stufenaufstiege) halten die Punkte stabil:',
        ],
        widget: 'live-sinks-table',
        callout: {
          tone: 'important',
          title: 'Kein Geldwert & Transferverbot',
          body: 'Shanshi ({currencySymbol}) besitzt keinen Geldwert. Punktetransfers zwischen verbundenen Konten über Trinkgelder, Kopfgelder, Ressourcen oder Arcade führen zu Einzug und Sperre.',
        },
      },
      {
        id: 'r-market',
        num: '07',
        title: 'Shanshi-Markt: Objekte, Rahmen, Medaillen & UID-Tresor',
        paragraphs: [
          'Der Markt (/shanshi) bündelt 4 Kategorien mit automatischem Stufenrabatt bis 50 % (ab LV.3):',
        ],
        subsections: [
          {
            title: '65 Funktionsobjekte & Privilegien (@AI, Highlights, Stil-Boxen, Sets & Medaillen-Slots)',
            paragraphs: [
              'Umfasst Check-in-Booster, Beitrags-Promotion (Push, Highlight 24h/72h/7T), Arcade-Pässe und Identitätsrechte. Persönlich gebunden und nicht übertragbar; keine Erstattung bei moderierten Verstößen.',
            ],
          },
          {
            title: '50 Avatar-Rahmen (davon 27 animiert)',
            paragraphs: [
              'Von präzisen Industrielinien bis zu 27 dynamischen Leucht-, Puls- und Ring-Rahmen — lebendig animiert in allen 6 Design-Varianten.',
            ],
          },
          {
            title: '138 Sammelmedaillen (10 Kategorien)',
            paragraphs: [
              'Deckt 10 Bereiche ab (Gründung, Community, Sammlung, Check-in, Kreation, Ruf, Ökonomie, Arcade, Markt, Ehre) und lässt sich im Profil präsentieren.',
            ],
          },
          {
            title: 'UID-Tresor & 11 eingebaute Musterregeln',
            paragraphs: [
              'Reguläre Konten starten ab 1000 und schützen 11 seltene Klassen: 1–3-stellig, Schnapszahlen (AAA+), AAABBB, AABB, Wechselmuster (ABAB), Palindrome (ABBA), Folgen (ABCD), runde Zahlen (X000+) und Dreifach-Enden (*AAA).',
              'Tausch ab LV.1 mit 7 Tagen Sperrfrist (zurücksetzbar per Karte). Skript-Sniping und Geldhandel führen zu Einzug und Dauersperre.',
            ],
          },
        ],
      },
      {
        id: 'r-arcade',
        num: '08',
        title: 'Shanshi-Arcade (/arcade): 7 Spiele & faires Spiel',
        paragraphs: [
          'Alle 7 serverseitig geprüften Spiele nutzen feste Tageslimits (per Markt-Pass legal erweiterbar) und klare Auszahlungsgrenzen:',
        ],
        widget: 'live-arcade-table',
        callout: {
          tone: 'warning',
          title: 'Anti-Cheat & verantwortungsvolle Meldung',
          body: 'Bots, Replay-Angriffe, Race-Conditions und Absprachen führen zum permanenten Ausschluss. Melden Sie echte Bugs an {contactEmail} für offizielle Anerkennung und reguläre Shanshi-Belohnung.',
        },
      },
      {
        id: 'r-media-markdown',
        num: '09',
        title: 'Medien-Uploads, Markdown & @Mention-Etikette',
        paragraphs: ['Für saubere und sichere Beiträge gelten folgende technische und inhaltliche Vorgaben:'],
        subsections: [
          {
            title: 'Upload-Limits & Bildanforderungen',
            bullets: [
              'Limits: 3 MB je Bild (Systemgrenze 10 MB), bis zu 20 Bilder und 30 MB pro Tag.',
              'Prüfung: Datei-Integritätsprüfung und Neukodierung mit automatischer EXIF-Entfernung.',
              'Inhalte: kein explizites NSFW, Schockmaterial, Bilderklau oder Werbe-QR-Banner.',
            ],
          },
          {
            title: 'Markdown & @Erwähnungen',
            bullets: [
              'GFM und KaTeX-Mathematik mit strikter XSS-Bereinigung.',
              'Massen-@Erwähnungen oder wiederholtes Editieren zur Belästigung werden geahndet.',
              'Fairer Umgang mit @ai: Angemeldete Mitglieder können @ai in freigeschalteten Bereichen unter Beachtung von Abklingzeiten, Tageskontingenten und etwaigen Shanshi-Kosten nutzen. Prompt-Injection-Angriffe zur Erzeugung verbotener Inhalte sowie skriptgestütztes oder über Zweitkonten betriebenes Abschöpfen von @ai-Kontingenten sind untersagt.',
            ],
          },
        ],
      },
      {
        id: 'r-prohibited',
        num: '10',
        title: 'Zehn rote Linien (Nulltoleranz)',
        paragraphs: ['Diese 10 Verstöße gelten überall auf der Website und führen sofort zu Löschung, Einzug oder dauerhafter Sperre:'],
        bullets: [
          '1. Illegale/gefährliche Inhalte: Gesetzesverstöße, Gewalt, Hass, Pornografie, Phishing, illegale Proxy-/Graumarktdienste.',
          '2. Belästigung & Doxxing: Beleidigungen, Drohungen, unbefugte Veröffentlichung privater Daten.',
          '3. Spam & Schleichwerbung: unerlaubte Werbung, Affiliate-Hijacking, Themenfremde Links.',
          '4. Multi-Accounting & Punktewäsche: Zweitkonten für Check-ins, Einladungen, Likes, Kopfgelder oder Ranglisten.',
          '5. Echtgeldhandel: Kauf, Verkauf oder Vermietung von Konten, Einladungen, Shanshi, Objekten oder UIDs.',
          '6. Bug-Exploits & Piraterie: Ausnutzen ungemeldeter Fehler, Cracks oder urheberrechtswidrige Dateien.',
          '7. Sicherheitsangriffe: API-Scans, schädliche Lastangriffe, Ausloten oder Umgehen von Sicherheitsprüfungen, dynamischen Limits oder regionalen Kontrollen, Injektions- oder Rechteausweitungsversuche.',
          '8. KI-Massenflut: ungeprüfte KI-Textfluten (Sprachpolitur oder Übersetzung eigener Texte ist zulässig).',
          '9. Missbrauch von Bezahl-Ressourcen/Kopfgeldern: Verstecken betrügerischer oder verbotener Inhalte hinter Punkten.',
          '10. Bots & Makros: Skripte für Auto-Check-in, Auto-Antworten oder automatisches Arcade-Spiel.',
        ],
      },
      {
        id: 'r-enforcement',
        num: '11',
        title: 'Zweistufige Governance, 4-Stufen-Skala & Einsprüche',
        paragraphs: [
          'Bereichs-Moderatoren pflegen die lokale Ordnung, während Website-Admins rote Linien, Sperren, Punkterückforderungen, Einladungsprüfungen und Einsprüche mit vollständiger Audit-Protokollierung durchsetzen.',
        ],
        table: {
          caption: 'Tabelle 1: Vierstufige Moderationsskala auf {siteTitle}',
          headers: ['Stufe', 'Typische Auslöser', 'Maßnahmen'],
          monoCols: [],
          rows: [
            ['Stufe 1 · Hinweis', 'Off-Topic, falscher Bereich, Clickbait, leichte Unhöflichkeit', 'Verschieben/Ausblenden, Entpinnen, Hinweisnachricht'],
            ['Stufe 2 · Bereichs-Limit & Rückforderung', 'Wiederholter Spam, Provokation, @-Spam, täuschende Ressourcen', 'Löschung (ohne Promo-Erstattung), lokale Stummschaltung, Punkteeinzug'],
            ['Stufe 3 · Globale Sperre', 'Werbespam, Einladungsverkauf, leichtes Skript-Farming', 'Temporäre Sperre, Widerruf von Einladungen/Kontingenten, Gewinn-Reset'],
            ['Stufe 4 · Dauersperre', 'Bruch der 10 roten Linien, Doxxing, Angriffe, Echtgeldhandel', 'Permanenter Bann, UID-Entzug, Sperre verbundener Konten'],
          ],
        },
        callout: {
          tone: 'info',
          title: 'Unabhängiger Einspruchskanal',
          body: 'Bei Fehlentscheidungen oder Machtmissbrauch schreiben Sie mit numerischer UID, Links und Sachverhalt an {contactEmail}. Nach Audit-Prüfung werden bestätigte Fehler umgehend korrigiert.',
        },
      },
      {
        id: 'r-updates',
        num: '12',
        title: 'Live-Synchronisierung & Regeländerungen',
        paragraphs: [
          'Die Tabellen der Abschnitte 04, 05, 06 und 08 synchronisieren sich live mit dem Server. Parameteranpassungen wirken für die Zukunft ohne Rückwirkung auf abgeschlossene Buchungen.',
          'Wesentliche Regeländerungen erfolgen synchron in allen 10 Sprachen mit Versionsanstieg (aktuell v' +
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
          'Fair-Use-Regeln für Markt 2.0 ergänzt: 92 Stil-Dekore in 4 Kategorien (inkl. Beitragslinien), 4 gezielte Boxen, Themen-Sets mit 50 %-SS-Duplikaterstattung, @AI-Pässe & Kontingent-Boost, mehrfarbige Highlights, Trinkgeldschutz und bis zu 5 Medaillen-Slots.',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Regeln für 31 Stil-Dekore (Namensfarben, Karten-Themes, Siegel) und die Stil-Überraschungsbox (160 SS Erstattung bei Vollständigkeit) ergänzt; Katalog auf 47 Funktionsobjekte aktualisiert.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Katalog auf 46 Funktionsobjekte aktualisiert inkl. zufallsbasierter Check-in-Krit-Karte, Serien-Schutzschild, 24h-Boost, Wochen-Boost, Rabattgutscheinen und Arcade-Hilfen.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Fair-Play- und Einmaligkeitsregeln für die seitenweiten Starter-Aufgaben sowie exklusive Abschluss-Sammlerstücke ergänzt.',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Fair-Play-Regeln für wöchentliche Shanshi-Herausforderungen, Etikette für Autoren-Follows sowie Hinweise zu Spoiler-Blöcken und Diagrammen ergänzt.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Aktualisierung der Community-Regeln auf den offenen Foren-Modus: flache, einstufige Bereiche, Etikette für öffentliche Bereiche, freie Tags, Kriterien für globales Anpinnen und Highlights sowie Regeln für Zitate und Bearbeitungen.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Regeln zur fairen Nutzung, Kontingentierung und zum Verbot von Prompt-Injection-Missbrauch für @ai ergänzt.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Vollständiges 12-Kapitel-Handbuch der Community-Regeln veröffentlicht: Konten & Einladungen, 6 Formate, Missbrauchsschutz, Live-Tabellen für Shanshi/30 Stufen/Markt/6 Arcade-Spiele, Uploads, 10 rote Linien und 4-Stufen-Moderation.',
      },
    ],
  },
}
