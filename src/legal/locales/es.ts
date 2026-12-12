import { LEGAL_EFFECTIVE_DATE,
  LEGAL_UPDATED_DATE, LEGAL_POLICY_VERSION, type LegalLocaleBundle } from '../legalTypes'

export const LEGAL_DOCS_ES: LegalLocaleBundle = {
  terms: {
    kind: 'terms',
    code: 'DOC // 01',
    title: 'Términos de servicio',
    subtitle: 'TERMS OF SERVICE · {siteTitle}',
    lead: 'Estos Términos de servicio regulan su acceso y uso de {siteTitle} ({siteUrl}), incluidas sus páginas, API, cuentas de miembros, Foro abierto, Mercado Shanshi, Bóveda UID y Arcade Shanshi.',
    takeaways: [
      'Marcar la casilla de consentimiento al registrarse confirma que tiene al menos 16 años (o la edad legal de consentimiento digital) y acepta estos Términos, la Política de privacidad y las Normas de la comunidad.',
      'Conserva todos los derechos de autor sobre sus publicaciones, comentarios y medios originales; {siteTitle} recibe solo una licencia no exclusiva de alojamiento, búsqueda y difusión RSS/JSON.',
      'Shanshi ({currencySymbol}), 30 niveles, 50 marcos, 138 medallas, cupones y UID especiales son beneficios virtuales sin valor monetario: se prohíben recargas, retiros o compraventa con dinero real.',
      'Los 6 juegos del Arcade (/arcade) son verificados en servidor sin apuestas reales; bots, multicuentas y juegos de azar reales están estrictamente prohibidos.',
    ],
    sections: [
      {
        id: 't-acceptance',
        num: '01',
        title: 'Alcance y aceptación de los Términos',
        paragraphs: [
          'Bienvenido a {siteTitle} (URL canónica {siteUrl}, host {siteHost}, en adelante el «Sitio»). Estos Términos forman un acuerdo vinculante para todas las funciones editoriales, comunitarias, de identidad digital, puntos virtuales, Arcade y API.',
          'Al navegar, publicar comentarios o entradas en el libro de visitas, suscribirse al boletín, enviar solicitudes de enlaces o dominios o marcar el consentimiento al registrarse, acepta estos Términos junto con la Política de privacidad y las Normas de la comunidad (que forman parte integrante de este acuerdo).',
          'El registro requiere tener al menos 16 años o la edad mínima legal de consentimiento digital en su jurisdicción.',
        ],
      },
      {
        id: 't-account-uid',
        num: '02',
        title: 'Cuenta, UID numérico, seguridad y límites de clientes',
        paragraphs: [
          'Según la política operativa, el Sitio puede combinar registro abierto, aprobación manual, códigos de administrador y enlaces de invitación de miembros (/i/:code). Se exige un nombre de usuario válido, un correo operativo y una contraseña de al menos 8 caracteres; se prohíbe suplantar personal o usar rutas reservadas.',
          'Cada miembro recibe un UID numérico único (desde 1000 saltando patrones reservados/especiales) y una tarjeta pública (/u/:uid). Los UID ordinarios y especiales son identificadores internos de uso y nunca pueden venderse, alquilarse ni acapararse por dinero u otros bienes.',
        ],
        subsections: [
          {
            title: 'Credenciales, 2FA y responsabilidad de cuenta',
            paragraphs: [
              'Las contraseñas se guardan únicamente como hashes scrypt con sal. En /me?tab=security puede activar 2FA TOTP, gestionar códigos de recuperación y cerrar sesiones activas en cualquier momento.',
              'Salvo fallo demostrado de seguridad del servidor, toda acción ejecutada bajo su cuenta se imputa al titular. Ante accesos sospechosos, cierre sesiones, cambie su contraseña y escriba a {contactEmail}.',
            ],
          },
          {
            title: 'Extensiones de navegador y límites de automatización',
            paragraphs: [
              'Se permiten la lectura habitual, búsqueda, suscripción a RSS / JSON Feed y extensiones ordinarias de lectura que no alteren la seguridad.',
              'Se prohíben el scraping masivo, la evasión de controles de seguridad, límites dinámicos o accesos, el registro o publicación por scripts, check-ins automáticos y bots en el Arcade; los puntos y artículos obtenidos así serán confiscados sin previo aviso.',
            ],
          },
        ],
      },
      {
        id: 't-lifecycle',
        num: '03',
        title: 'Suspensión, sanciones y consecuencias de borrado de cuenta',
        paragraphs: [
          'Ante infracciones aplicamos una escala de 4 niveles (borrado, ocultamiento, silencio en el foro, recuperación de Shanshi irregulares, revocación de invitaciones/Arcade, suspensión temporal o bloqueo permanente) registrada en auditoría inmutable.',
          'Puede solicitar el cierre de su cuenta en {contactEmail} tras verificar identidad y cerrar cualquier recompensa Q&A pendiente.',
        ],
        bullets: [
          'Borrado definitivo: correo, hash de contraseña, secreto 2FA, códigos de respaldo, sesiones y datos privados se eliminan de forma irreversible.',
          'Continuidad pública: temas y respuestas públicos previos pueden mantenerse de forma anónima como «Miembro eliminado».',
          'Extinción de bienes virtuales: saldo Shanshi ({currencySymbol}), inventario, marcos, medallas, sello y derechos UID concluyen sin reembolso; el nombre de usuario anterior permanece reservado.',
        ],
      },
      {
        id: 't-ugc-ip',
        num: '04',
        title: 'Contenido generado por usuarios (UGC), autoría y avisos de infracción',
        paragraphs: [
          'Conserva íntegramente los derechos de autor de sus artículos, comentarios, temas, respuestas, encuestas, recursos, sellos e imágenes originales.',
          'Otorga a {siteTitle} una licencia mundial, no exclusiva y gratuita (sublicenciable solo a alojamiento, CDN y respaldos) para almacenar, mostrar, indexar y difundir publicaciones públicas mediante RSS / JSON Feed. Al eliminar contenido, la licencia cesa a futuro (salvo cachés, respaldos y auditoría legal).',
          'Garantiza contar con los derechos necesarios; software pirata, archivos sin licencia o cargas maliciosas son responsabilidad exclusiva de quien los sube.',
          'Los textos editoriales propios, código fuente, emblema Doble-S, iconos vectoriales suizos dibujados a mano y los tres temas visuales están protegidos por derechos de autor.',
        ],
        callout: {
          tone: 'info',
          title: 'Canal de avisos por derechos de autor',
          body: 'Envíe prueba de titularidad, URL exactas y contacto a {contactEmail} para una revisión y retirada o bloqueo oportuno.',
        },
      },
      {
        id: 't-circles',
        num: '05',
        title: 'Foro abierto, moderación de foros, recompensas Q&A y recursos',
        paragraphs: [
          'El Foro (/forum, /f/:slug, /t/:id) usa una estructura plana de foros de un solo nivel (públicos, restringidos y privados) con 6 formatos: Discusión, Q&A con recompensa, Encuesta, Recurso, Actividad y Debate.',
          'Moderadores principales y designados gestionan el orden local de su foro (fijar, destacar, bloquear, ocultar, silenciar) bajo revisión final de la administración del Sitio.',
        ],
        bullets: [
          'Recompensas Q&A: bloqueadas atómicamente en {currencySymbol} al publicar y transferidas de forma irreversible al aceptar la mejor respuesta.',
          'Recursos de desbloqueo: entre 5 y 100 {currencySymbol} (90 % autor / 10 % quemado anti-inflación). En fraudes confirmados se recuperan ingresos y se reembolsa.',
          'Propinas: instantáneas e irreversibles; prohibido usarlas para transferir puntos entre multicuentas.',
        ],
      },
      {
        id: 't-economy',
        num: '06',
        title: 'Economía virtual Shanshi ({currencySymbol}), 30 niveles, Mercado y UID',
        paragraphs: [
          'Incluye Shanshi ({currencySymbol}), 30 niveles (LV.1–LV.30), 65 objetos funcionales y privilegios (pases @AI, destaques multicolores, propinas sin tasa, cajas dirigidas, lotes temáticos y ranuras de medallas), 51 marcos, 92 estilos permanentes de identidad (36 apodos, 24 tarjetas, 20 sellos, 12 filetes laterales), 139 medallas y la Bóveda UID (/shanshi), con libro mayor inmutable y exportación CSV en 10 idiomas.',
          'Las compras de objetos, marcos, medallas, sellos, cambios de usuario y canjes de UID son definitivas. No hay devoluciones si un tema promocionado es retirado por infringir reglas.',
          'Podemos ajustar baremos, límites, precios o suspender funciones virtuales para mantener el equilibrio anti-inflación sin compensación monetaria, y confiscar saldos ilícitos.',
        ],
        callout: {
          tone: 'important',
          title: 'Declaración de valor monetario nulo',
          body: 'Shanshi ({currencySymbol}), niveles, marcos, medallas, cupones, sellos y UID especiales existen exclusivamente dentro de {siteTitle} ({siteHost}), carecen de valor fiduciario y no pueden recargarse, cobrarse ni comerciarse fuera del Sitio por dinero o bienes.',
        },
      },
      {
        id: 't-arcade',
        num: '07',
        title: 'Arcade Shanshi (/arcade): imparcialidad y aviso de no apuestas',
        paragraphs: [
          'El Arcade ofrece 6 minijuegos con puntos virtuales: Caja Cantera, Descifrador, Minas Shanshi, Ruleta de la Fortuna, Blackjack y Cascada Hi-Lo, junto con clasificaciones.',
          'Todos los sorteos, minas, cartas y garantías se calculan exclusivamente en el servidor mediante aleatoriedad criptográfica; límites y multiplicadores constan en las Normas.',
          'Los juegos probabilísticos pueden arrojar retornos medios inferiores a la entrada; juegue con moderación. Bots, repeticiones y colusión causan expulsión permanente.',
        ],
        callout: {
          tone: 'warning',
          title: 'Entretenimiento sin apuestas reales',
          body: 'El Arcade utiliza únicamente puntos sin valor monetario ({currencySymbol}) y jamás ofrece depósitos, pagos en efectivo ni premios materiales.',
        },
      },
      {
        id: 't-external',
        num: '08',
        title: 'Enlaces amigos, RSS, galería de dominios y control GeoIP',
        paragraphs: [
          'Los sitios externos en Enlaces (/links) y el lector RSS son independientes; no garantizamos su disponibilidad, legalidad ni privacidad.',
          'La galería de dominios (/domains) y su formulario son meramente informativos y no constituyen oferta vinculante ni depósito en garantía.',
          'Puede aplicarse control regional GeoIP; los visitantes afectados por falsos positivos disponen de un formulario de apelación integrado.',
        ],
      },
      {
        id: 't-disclaimer',
        num: '09',
        title: 'Disponibilidad, exención y limitación de responsabilidad',
        paragraphs: [
          'En la medida máxima legal, el Sitio se ofrece gratuitamente «tal cual» sin garantía de continuidad absoluta ni conservación perpetua. Guarde copias locales de sus textos importantes.',
          'No respondemos por daños indirectos o lucro cesante derivados de mantenimiento, fallos de red/CDN, fuerza mayor o ataques externos.',
          'Las opiniones y códigos de miembros representan solo a sus autores.',
          'El asistente de IA integrado en la comunidad (@ai) genera respuestas de apoyo únicamente cuando un miembro autenticado menciona explícitamente @ai. Sus respuestas pueden contener errores o datos desactualizados y no constituyen asesoramiento profesional, legal, médico ni financiero; la verificación recae exclusivamente en el usuario. Si existe un costo en Shanshi por consulta y la llamada al modelo falla, el importe se reembolsa automáticamente.',
          'Los miembros pueden registrar opcionalmente llaves de acceso (Passkeys) en /me?tab=security para iniciar sesión sin contraseña mediante clave pública. La búsqueda interna y los resúmenes de temas de @ai acceden únicamente a contenido público no cifrado; las misiones iniciales de uso único (incluyendo la medalla 3D y el marco animado exclusivos, sin valor monetario ni transferibles), los retos semanales de Shanshi, el seguimiento a creadores y el boletín semanal automático también se rigen por estos Términos.',
        ],
      },
      {
        id: 't-changes',
        num: '10',
        title: 'Modificaciones, separabilidad y contacto',
        paragraphs: [
          'Los cambios sustanciales incrementan la versión (actual v' +
            LEGAL_POLICY_VERSION +
            '), se anotan en el historial y solicitan reconfirmación en /me?tab=security.',
          'Si alguna cláusula resulta inválida, las restantes seguirán plenamente vigentes.',
          'Consultas legales o de derechos de autor: {contactEmail}.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Mercado 2.0 ampliado a 209 artículos virtuales sin valor monetario: 92 estilos de identidad (36 apodos, 24 tarjetas, 20 sellos y 12 nuevos filetes laterales), 4 cajas dirigidas, 3 lotes temáticos de 4 piezas (reembolso automático del 50 % SS por duplicados), pases y cupo diario @AI, destaques multicolores, escudo de propina sin tasa, lotes arcade y ampliación permanente de ranuras de medallas 3D (3→5 máx.).',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Añadidos 31 estilos permanentes de identidad (colores de apodo, temas de tarjeta y acabados de sello) más la caja misteriosa de estilo; catálogo ampliado a 47 objetos funcionales.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Catálogo del Mercado ampliado a 46 objetos funcionales: tarjeta crítica aleatoria de check-in, escudo de racha, bono de actividad 24h ×2, bono semanal ×1.5, cupones de descuento, reinicio de impulso y ayudas de Minas/Blackjack.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Se incorporan las condiciones de las misiones iniciales de uso único en todo el sitio y los coleccionables exclusivos de graduación (medalla 3D y marco animado, sin valor monetario ni transferibles).',
      },
      {
        version: '2026.11.29.3',
        date: '2026-11-29',
        summary:
          'Se añade inicio de sesión opcional con GitHub y Google, finalización de registro en 1 paso con consentimiento obligatorio y gestión de vinculación en Seguridad (solo identificador básico y correo verificado; no se almacenan tokens externos).',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Se incorporan las condiciones sobre acceso sin contraseña con Passkeys, alcance estrictamente público de búsqueda y resúmenes @ai, retos semanales de Shanshi (sin valor monetario), seguimiento de creadores y boletín semanal automático.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Actualización de la comunidad al modo Foro abierto (/forum, /f/:slug, /t/:id) con una estructura plana de foros de un solo nivel, precisando publicación directa en foros públicos, gestión administrativa de foros, fijado global, destacados, edición de respuestas y compatibilidad con enlaces anteriores.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Se añadieron el descargo de responsabilidad y reembolso automático del asistente @ai, además de la reserva del nombre de usuario ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publicación completa en 10 capítulos de los Términos de servicio: UID numéricos, límites de clientes, cierre de cuenta, UGC/derechos de autor, Círculos/recompensas/recursos, economía Shanshi de 30 niveles y Arcade sin apuestas.',
      },
    ],
  },

  privacy: {
    kind: 'privacy',
    code: 'DOC // 02',
    title: 'Política de privacidad',
    subtitle: 'PRIVACY POLICY · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) aplica minimización estricta de datos y transparencia técnica total: datos recogidos, claves reales de Cookie/localStorage/sessionStorage, cifrado, conservación y sus derechos.',
    takeaways: [
      'Nunca vendemos ni alquilamos datos personales: cero SDK publicitarios y cero cookies de rastreo entre sitios.',
      'Contraseñas con scrypt, secretos 2FA con AES-256-GCM, cookies HttpOnly + SameSite=Strict y eliminación automática de metadatos EXIF en imágenes.',
      'Analítica propia sin cookies con Umami ({umamiHost}); puede desactivarla para este navegador con un clic en la sección 05.',
      'Gestione perfil, sesiones activas, correos y exportación CSV en 10 idiomas desde /me o escríbanos para exportación total o borrado de cuenta.',
    ],
    sections: [
      {
        id: 'p-overview',
        num: '01',
        title: 'Compromiso de privacidad y responsable',
        paragraphs: [
          'La privacidad guía la arquitectura de {siteTitle} ({siteUrl}). El operador independiente gestiona su propia base de datos y nunca comercializa información con redes publicitarias ni corredores de datos.',
          'Esta política abarca toda la actividad en páginas, cuentas, Foro, Mercado, Arcade, boletines y formularios. Contacto: {contactEmail}.',
        ],
      },
      {
        id: 'p-collection',
        num: '02',
        title: 'Información que recopilamos',
        paragraphs: [
          'Solo recopilamos lo estrictamente necesario. Si el administrador habilita el acceso opcional con GitHub o Google y tú lo eliges, únicamente se leen tu identificador externo, nombre público, URL de avatar y correo verificado al autorizar; no guardamos tokens externos a largo plazo ni ofrecemos mensajería privada entre miembros.',
        ],
        subsections: [
          {
            title: 'Datos que usted proporciona directamente',
            bullets: [
              'Cuenta y perfil: usuario, nombre visible, correo, contraseña (solo hash scrypt), biografía, web y avatar subido.',
              'Credenciales 2FA: secreto TOTP cifrado con AES-256-GCM y hashes de códigos de recuperación.',
              'Publicaciones y formularios: artículos, temas/respuestas, encuestas, comentarios, libro de visitas, boletín (doble confirmación), solicitudes de enlaces/dominios y apelaciones GeoIP.',
            ],
          },
          {
            title: 'Datos de seguridad registrados automáticamente',
            bullets: [
              'Dirección IP: límites dinámicos, defensa contra fuerza bruta, registro de auditoría, control regional de acceso, constancia de consentimiento y control antimulticuentas.',
              'Metadatos de sesión: fechas, User-Agent e IP (solo se guarda un hash unidireccional del token; gestión en /me?tab=security).',
              'Constancia legal: versión aceptada, fecha/hora e IP.',
            ],
          },
          {
            title: 'Registros comunitarios y económicos',
            bullets: [
              'Identidad: UID numérico, 30 niveles, marcos, medallas, sello y cadena de invitaciones.',
              'Libro mayor y Arcade: historial inmutable Shanshi ({currencySymbol}) exportable en CSV, inventario, recompensas, partidas, clasificaciones y notificaciones.',
            ],
          },
        ],
      },
      {
        id: 'p-purpose',
        num: '03',
        title: 'Finalidades del tratamiento',
        paragraphs: ['Los datos se utilizan exclusivamente para estos fines operativos, nunca para perfilado publicitario:'],
        bullets: [
          'Autenticación, 2FA, gestión de sesiones, publicación, búsqueda y RSS.',
          'Integridad de economía y Arcade: contabilidad atómica, topes diarios y antifraude.',
          'Seguridad ante ataques, spam, XSS y auditoría verificable de moderación.',
          'Correos solicitados o autorizados con baja en un clic mediante HMAC.',
        ],
      },
      {
        id: 'p-cookies',
        num: '04',
        title: 'Inventario completo de cookies, localStorage y sessionStorage',
        paragraphs: [
          'Solo usamos cookies propias esenciales para sesión e idioma SSR; la apariencia y los borradores permanecen en su dispositivo:',
        ],
        table: {
          caption: 'Tabla 1: Cookies y claves de almacenamiento reales en {siteTitle} ({siteHost})',
          headers: ['Tipo', 'Clave exacta', 'Finalidad y seguridad', 'Conservación'],
          monoCols: [1],
          rows: [
            ['Cookie esencial', 'wwwss_member_session', 'Sesión de miembro (Path=/api; HttpOnly; SameSite=Strict; Secure)', '7 días o cierre'],
            ['Cookie esencial', 'guestbook_session', 'Sesión de consola administrativa (HttpOnly; SameSite=Strict; Secure)', '24 h o cierre'],
            ['Cookie esencial', 'wwwss_oauth_tx / wwwss_oauth_pending', 'Estado temporal de autorización y ticket de registro en 1 paso al usar GitHub / Google (Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Secure)', 'Máx. 10 min; borrado al concluir'],
            ['Cookie funcional', 'wwwss_lang', 'Idioma elegido entre 10 idiomas (SSR sin parpadeo)', 'Hasta borrado'],
            ['localStorage', 'wwwss-skin / wwwss-theme / wwwss-default-skin', 'Tema (Swiss/Minimal/Paper) y modo claro/oscuro', 'Solo local'],
            ['localStorage', 'wwwss-read-width / wwwss-read-font / progreso y marcadores', 'Ancho, tipografía, posición de lectura y favoritos', 'Solo local'],
            ['localStorage', 'wwwss_arcade_sound / wwwss_arcade_turbo', 'Audio y modo turbo del Arcade', 'Solo local'],
            ['localStorage', 'Borradores / firma invitado / búsquedas / wwwss-dismissed-ann', 'Protección de borradores, firma y avisos descartados', 'Solo local'],
            ['localStorage', 'wwwss-auth-sync / wwwss-member-signed-out / caché nav', 'Sincronización entre pestañas y caché de menú', 'Solo local'],
            ['localStorage', 'umami.disabled / wwwss-admin-browser', 'Desactiva por completo la analítica anónima Umami', 'Solo local'],
            ['sessionStorage', 'wwwss-unlock:<slug> / posición de desplazamiento', 'Desbloqueo temporal de artículo protegido y scroll', 'Al cerrar pestaña'],
          ],
        },
      },
      {
        id: 'p-analytics-thirdparty',
        num: '05',
        title: 'Analítica propia e infraestructura de terceros',
        paragraphs: ['Los datos centrales residen en infraestructura propia; estos son los únicos componentes técnicos implicados:'],
        bullets: [
          'Umami propio sin cookies ({umamiHost}): métricas agregadas (/observatory) sin identidad de cuenta; desactivable con un clic abajo.',
          'Cloudflare Edge: cifrado HTTPS/TLS, caché estática, mitigación DDoS y código de país CF-IPCountry.',
          'Base GeoIP local fuera de línea: validación en servidor sin enviar su IP a APIs innecesarias.',
          'Gravatar opcional: solo sin avatar subido y con correo registrado; subir un avatar en /me?tab=profile aloja todo localmente.',
          'SMTP y Webhooks: exclusivos para correos transaccionales, suscripciones confirmadas y alertas del operador.',
          'Asistente de IA comunitario (@ai, solo bajo mención voluntaria): únicamente cuando un miembro con sesión iniciada menciona @ai en el Foro, comentarios de artículos o el libro de visitas, el servidor envía el extracto público del tema/artículo, el contexto público de la conversación y la pregunta al proveedor de LLM configurado por la administración. Se excluyen estrictamente contenidos bloqueados de pago, borradores no publicados, correos electrónicos, credenciales, tokens de sesión y direcciones IP; evita incluir datos personales sensibles al consultar a @ai.',
          'Passkeys, biblioteca sincronizada, flujo en tiempo real y caché sin conexión: las Passkeys opcionales almacenan solo tu clave pública en el servidor (la biometría nunca sale de tu dispositivo). Para miembros autenticados, los marcadores, fragmentos destacados, borradores no publicados y relaciones de seguimiento a creadores se sincronizan de forma segura y se eliminan al cerrar la cuenta. Las notificaciones y avisos de nuevas respuestas utilizan un flujo de eventos en tiempo real; el boletín semanal automático se envía únicamente a suscriptores confirmados con enlace de baja en un clic; además, el navegador almacena en caché recursos estáticos y páginas públicas visitadas excluyendo siempre rutas privadas de API y administración.',
        ],
        widget: 'umami-optout',
      },
      {
        id: 'p-security',
        num: '06',
        title: 'Almacenamiento y principios de seguridad',
        paragraphs: [
          'Los datos principales residen en una base de datos aislada en el servidor con copias consistentes periódicas y control estricto de acceso. Para impedir evasiones dirigidas, los umbrales exactos y mecanismos internos de defensa no se divulgan públicamente.',
        ],
        bullets: [
          'Protección de credenciales: las contraseñas se guardan únicamente como hashes unidireccionales con sal; los secretos 2FA se cifran en reposo; los tokens de sesión y correo solo se conservan como hashes.',
          'Transporte y verificación privada: HTTPS/TLS obligatorio, control de acceso estricto, límites dinámicos, verificación humana privada propia (sin CAPTCHA publicitarios de terceros, sin cookies de rastreo ni huella digital) y saneado de texto enriquecido.',
          'Limpieza EXIF: validación de integridad y recodificación que elimina automáticamente GPS y datos de cámara.',
        ],
      },
      {
        id: 'p-retention',
        num: '07',
        title: 'Plazos de conservación y alcance de eliminación',
        paragraphs: ['Conservamos los datos solo mientras sean necesarios para el servicio, la contabilidad y la auditoría:'],
        table: {
          caption: 'Tabla 2: Controles de protección y plazos predeterminados en {siteTitle}',
          headers: ['Categoría', 'Protección', 'Plazo por defecto'],
          monoCols: [],
          rows: [
            ['Perfil y constancia legal', 'Hash con sal, 2FA cifrado y aislamiento', 'Duración de la cuenta; campos privados purgados al cerrar'],
            ['Sesiones y tokens de correo', 'Solo hash unidireccional sin texto plano', 'Caducan automáticamente al vencer; revocación inmediata al cerrar sesión'],
            ['Artículos, temas y respuestas', 'Saneado de texto y borrado EXIF', 'Hasta eliminación; anonimizado tras cierre de cuenta'],
            ['Libro Shanshi, recompensas y Arcade', 'Registro inmutable solo anexión', 'Conciliación y antifraude; desvinculado del correo al cerrar'],
            ['Registros de auditoría', 'Solo anexión, acceso administrador', 'Conservación prolongada para seguridad y apelaciones'],
            ['Estado temporal anti-abuso y verificación', 'Estado efímero sin datos personales ni huella digital', 'Eliminado automáticamente tras una breve ventana de seguridad'],
          ],
        },
        subsections: [
          {
            title: 'Alcance al eliminar la cuenta',
            paragraphs: ['Tras verificar su solicitud en {contactEmail} se ejecuta esta limpieza irreversible:'],
            bullets: [
              'Borrado permanente: correo, hash de contraseña, secreto 2FA y códigos, sesiones, biografía, avatar, preferencias, invitaciones sin usar y borradores.',
              'Extinción: saldo Shanshi ({currencySymbol}), objetos, marcos, medallas, sello y UID especial; el usuario queda reservado.',
              'Anonimización: las publicaciones públicas pasan a «Miembro eliminado» y los asientos contables se desidentifican.',
            ],
          },
        ],
      },
      {
        id: 'p-rights',
        num: '08',
        title: 'Sus derechos y controles de autoservicio',
        paragraphs: [
          'Respetamos sus derechos de acceso, rectificación, portabilidad, retiro de consentimiento y supresión. Use los accesos directos abajo o escriba a {contactEmail} (plazo habitual de 7 días hábiles).',
        ],
        widget: 'privacy-rights',
      },
      {
        id: 'p-children-updates',
        num: '09',
        title: 'Menores, transferencias internacionales y actualizaciones',
        paragraphs: [
          'El Sitio no está dirigido a menores de 16 años. Cualquier tutor puede solicitar la eliminación inmediata escribiendo a {contactEmail}.',
          'Por el uso de CDN global, el tráfico cifrado puede cruzar fronteras bajo idénticas medidas de seguridad.',
          'Todo cambio en datos o claves de almacenamiento se refleja simultáneamente en los 10 idiomas incrementando la versión.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Se detalla el alcance mínimo de datos del acceso opcional con GitHub / Google y las cookies temporales de autorización (wwwss_oauth_tx, wwwss_oauth_pending), sin retención de tokens externos y con desvinculación libre.',
      },
      {
        version: '2026.11.29.2',
        date: '2026-11-29',
        summary:
          'Se detallan las credenciales públicas de Passkeys, la sincronización en la nube de marcadores/extractos/borradores, el seguimiento de creadores, el flujo en tiempo real, la baja del boletín automático, el alcance público de @ai y la caché estática sin conexión.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Se añaden las claves locales de preferencia de vista del foro (wwwss-forum-view, wwwss-forum-last-board) y el almacenamiento del progreso de lectura, guardados, seguimiento de temas y foros para miembros autenticados.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Se incorporó la divulgación de envío de contexto público a proveedores de LLM y exclusiones de privacidad al usar @ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publicación completa en 9 capítulos de la Política de privacidad: 3 categorías de recogida, 10 claves reales de Cookie/almacenamiento, opt-out Umami, plazos y alcance de supresión.',
      },
    ],
  },

  rules: {
    kind: 'rules',
    code: 'DOC // 03',
    title: 'Normas y manual de la comunidad',
    subtitle: 'COMMUNITY RULES & OPERATIONAL HANDBOOK · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) promueve el orden, la mesura y el diálogo honesto. Este manual reúne prohibiciones y moderación en 4 niveles junto con las reglas en vivo de cuentas, invitaciones, 6 formatos, medidas anti-abuso, Shanshi ({currencySymbol}), 30 niveles, Mercado y 6 juegos de Arcade.',
    takeaways: [
      'Respeto y diálogo constructivo; tolerancia cero con ilegalidades, acoso/doxxing, spam, relleno masivo de IA y scripts.',
      'Recompensas Shanshi ({currencySymbol}), 30 niveles, consumos del Mercado y 6 juegos del Arcade se sincronizan en vivo en esta página.',
      'Prohibidas las multicuentas y la compraventa con dinero real de cuentas, invitaciones, puntos, objetos o UID.',
      'Gobernanza en dos niveles, auditoría inmutable, escala de 4 niveles y canal independiente de apelaciones.',
    ],
    sections: [
      {
        id: 'r-ethos',
        num: '01',
        title: 'Valores comunitarios y etiqueta básica',
        paragraphs: [
          '{siteTitle} combina escritura independiente, Foro abierto, tarjetas UID y economía comunitaria sin dinero real.',
          'Critique ideas y código, nunca personas; busque antes de preguntar aportando contexto reproducible y cite siempre fuentes y licencias.',
        ],
      },
      {
        id: 'r-account-invite',
        num: '02',
        title: 'Cuentas, nombres de usuario y responsabilidad por invitaciones',
        paragraphs: [
          'Una cuenta principal por persona física. Está prohibido prestar, compartir o transferir cuentas.',
        ],
        subsections: [
          {
            title: 'Usuario, perfil y seguridad',
            bullets: [
              'Se prohíben usuarios puramente numéricos, rutas reservadas (admin, api, terms, privacy, rules, etc.) y suplantaciones oficiales.',
              'Usuario, apodo, biografía y sello deben estar libres de insultos, discriminación o contenido obsceno.',
              'Contraseña mínima de 8 caracteres; se recomienda activar 2FA en /me?tab=security. Los enlaces de verificación caducan en 24 h.',
              'Cambio de usuario mediante tarjeta del Mercado (150 {currencySymbol} por defecto), espera de 30 días (reiniciable con tarjeta).',
            ],
          },
          {
            title: 'Enlaces de invitación y diligencia compartida',
            bullets: [
              'Cuotas, usos máximos y vigencia se gestionan en /me?tab=invites (revocar devuelve plazas sin usar).',
              'Comparta /i/:code solo con personas de confianza; prohibida la venta o difusión masiva pública.',
              'Si un invitado es expulsado por spam, fraude o ataques, sus enlaces y cuotas pueden revocarse con posibles sanciones vinculadas.',
            ],
          },
        ],
      },
      {
        id: 'r-posting-limits',
        num: '03',
        title: 'Seis formatos de temas y protección anti-abuso',
        paragraphs: [
          'Revise las normas del foro destino (/forum), elija el formato adecuado y evite títulos vacíos o duplicados.',
        ],
        subsections: [
          {
            title: 'Guía de los 6 formatos estructurados',
            bullets: [
              'Discusión: título claro y argumentos ordenados.',
              'Q&A con recompensa (10–5.000 {currencySymbol}): aporte pasos mínimos y acepte la mejor respuesta pronto; prohibida la autoaceptación con multicuentas.',
              'Encuesta: opciones neutrales; sin manipulación de votos ni acoso.',
              'Recurso: indique autor y licencia; desbloqueo de 5–100 {currencySymbol} (90 % creador / 10 % quemado). Prohibidos enlaces rotos o piratería.',
              'Actividad: fecha, lugar/formato y aforo veraces.',
              'Debate: defensa basada en pruebas con respeto al bando contrario.',
            ],
          },
          {
            title: 'Límites dinámicos y protección contra automatización',
            paragraphs: [
              'Para prevenir fuerza bruta, registros masivos, spam y abuso de recursos, la autenticación, publicaciones, cargas y formularios públicos están protegidos por límites dinámicos y verificación humana privada.',
            ],
            bullets: [
              'Superar la frecuencia permitida limita temporalmente las solicitudes (espere y reintente). Los umbrales exactos y reglas internas se ajustan dinámicamente y no se divulgan para evitar evasiones por scripts.',
              'Sondear los límites, reutilizar verificaciones o eludir controles mediante rotación de proxies está estrictamente prohibido.',
            ],
          },
        ],
      },
      {
        id: 'r-checkin-earn',
        num: '04',
        title: 'Check-in diario, reposiciones y obtención de Shanshi',
        paragraphs: [
          'Shanshi ({currencySymbol}) recompensa la participación genuina. El tope diario parte de 100 {currencySymbol} (LV.1) y llega hasta 550 {currencySymbol} (LV.30); recompensas Q&A y propinas van aparte.',
          'El check-in reinicia a las 00:00 (zona Asia/Shanghai por defecto) con bonos crecientes en días 1–2, 3–6 y 7. Faltar no resta saldo previo y puede reponerse (2/mes estándar, 1–5 gratis/mes desde LV.6). Los amuletos duplican el check-in durante 3/7/14 días.',
          'Asimismo, el centro de misiones (/shanshi?tab=quests) ofrece misiones iniciales de uso único por cuenta (que desbloquean una medalla 3D y un marco animado exclusivos al completarse) junto con retos semanales por registros diarios, publicaciones e interacciones auténticas. Queda prohibido abusar mediante cuentas secundarias, spam o automatización, y se recomienda usar los bloques de spoiler y diagramas de forma respetuosa.',
        ],
        widget: 'live-earn-table',
      },
      {
        id: 'r-levels',
        num: '05',
        title: 'Escalera completa de 30 niveles y privilegios',
        paragraphs: [
          '30 niveles (LV.1 Guijarro → LV.30 Shanse) en 6 paletas: Piedra (1–5), Bruma (6–10), Cresta (11–15), Cumbre (16–20), Tinta (21–25), Bermellón y Oro (26–30).',
          'Ascender exige umbral acumulado + tasa de ascenso; gastar normalmente no reduce el total acumulado. Niveles superiores amplían tope diario, descuento en Mercado (hasta 50 %), tope de propinas, reposiciones gratis, sello propio (LV.2+) y cuotas.',
        ],
        widget: 'live-level-ladder',
      },
      {
        id: 'r-economy-sinks',
        num: '06',
        title: 'Consumos Shanshi, privilegios y anti-inflación',
        paragraphs: [
          'Mecanismos equilibrados de consumo (promoción, sellos, cuotas, 10 % quemado en recursos y ascensos) sostienen el valor comunitario:',
        ],
        widget: 'live-sinks-table',
        callout: {
          tone: 'important',
          title: 'Economía sin dinero y prohibición de transferencias',
          body: 'Shanshi ({currencySymbol}) no tiene valor monetario. Transferir puntos entre cuentas vinculadas mediante propinas, recompensas, recursos o Arcade acarrea confiscación y expulsión.',
        },
      },
      {
        id: 'r-market',
        num: '07',
        title: 'Mercado Shanshi: objetos, marcos, medallas y Bóveda UID',
        paragraphs: [
          'El Mercado (/shanshi) integra 4 secciones con descuento automático de nivel hasta el 50 % (desde LV.3):',
        ],
        subsections: [
          {
            title: '65 objetos funcionales y privilegios (@AI, destaques, cajas, lotes y ranuras)',
            paragraphs: [
              'Incluye potenciadores de check-in, visibilidad (subir, resaltar 24h/72h/7d), pases de Arcade y privilegios de identidad. Son personales e intransferibles; sin devolución si un tema promocionado infringe reglas.',
            ],
          },
          {
            title: '50 marcos de avatar (27 animados)',
            paragraphs: [
              'Desde marcos industriales sobrios hasta 27 marcos animados (brillo, pulso, anillos), activos en las 6 apariencias.',
            ],
          },
          {
            title: '138 medallas coleccionables (10 categorías)',
            paragraphs: [
              'Abarcan 10 categorías (fundación, comunidad, colección, check-in, creación, reputación, economía, arcade, mercado y honor) exhibibles en su perfil.',
            ],
          },
          {
            title: 'Bóveda UID y 11 reglas de patrones especiales',
            paragraphs: [
              'El registro normal empieza en 1000 reservando 11 clases: 1–3 dígitos, repetidos (AAA+), AAABBB, AABB, alternos (ABAB), palíndromos (ABBA), escaleras (ABCD), redondos (X000+) y terminaciones triples (*AAA).',
              'Canje disponible desde LV.1 con espera de 7 días (reiniciable con tarjeta). Captura por scripts o reventa en efectivo implican retirada forzosa y expulsión.',
            ],
          },
        ],
      },
      {
        id: 'r-arcade',
        num: '08',
        title: 'Arcade Shanshi (/arcade): 6 juegos y juego limpio',
        paragraphs: [
          'Los 6 juegos verificados en servidor aplican límites diarios (ampliables legalmente con pase del Mercado) y multiplicadores transparentes:',
        ],
        widget: 'live-arcade-table',
        callout: {
          tone: 'warning',
          title: 'Antitrampas y divulgación responsable',
          body: 'Bots, reenvíos, ataques concurrentes y colusión provocan expulsión permanente. Reporte vulnerabilidades a {contactEmail} para reconocimiento oficial y recompensa legítima en Shanshi.',
        },
      },
      {
        id: 'r-media-markdown',
        num: '09',
        title: 'Subida de imágenes, Markdown y etiqueta @mención',
        paragraphs: ['Los archivos y textos deben cumplir estos límites técnicos y normas:'],
        subsections: [
          {
            title: 'Cuotas y normas de imágenes',
            bullets: [
              'Límites: 3 MB por imagen (techo 10 MB), hasta 20 imágenes y 30 MB diarios por miembro.',
              'Saneamiento: validación de integridad y recodificación eliminando metadatos EXIF.',
              'Contenido: sin NSFW explícito, material violento, plagio ni banners QR publicitarios.',
            ],
          },
          {
            title: 'Markdown y @menciones',
            bullets: [
              'Admite GFM y fórmulas KaTeX con filtrado estricto anti-XSS.',
              'Las @menciones masivas o ediciones repetidas para acosar se sancionan.',
              'Uso responsable de @ai: los miembros autenticados pueden invocar @ai en las áreas habilitadas respetando enfriamientos, cuotas diarias y costos opcionales en Shanshi. Quedan prohibidos los intentos de inyección de prompts para generar contenido prohibido y el abuso automatizado o con múltiples cuentas de las cuotas de @ai.',
            ],
          },
        ],
      },
      {
        id: 'r-prohibited',
        num: '10',
        title: 'Diez líneas rojas (tolerancia cero)',
        paragraphs: ['Estas 10 conductas en cualquier campo o archivo implican retirada inmediata, confiscación o expulsión permanente:'],
        bullets: [
          '1. Contenido ilegal o peligroso: delitos, violencia, odio, pornografía, phishing o proxys/mercados ilícitos.',
          '2. Acoso y doxxing: insultos, amenazas o exposición no autorizada de datos privados.',
          '3. Spam y publicidad no autorizada: promoción comercial, secuestro de afiliados o enlaces invasivos.',
          '4. Multicuentas y lavado de puntos: granjas de check-in, invitaciones, me gusta, recompensas o rankings.',
          '5. Compraventa con dinero real: vender o alquilar cuentas, invitaciones, Shanshi, objetos o UID.',
          '6. Explotación de fallos y piratería: abusar de errores sin reportarlos o difundir software crackeado.',
          '7. Pruebas de seguridad: escaneo de API, ataques de tráfico, evasión de controles de seguridad, límites dinámicos o restricciones regionales, o intentos de inyección/escalada.',
          '8. Relleno masivo de IA: avalanchas de texto sin revisión personal (se permite pulir o traducir textos propios).',
          '9. Abuso de recursos de pago o recompensas: ocultar contenido fraudulento o prohibido tras pagos en puntos.',
          '10. Bots y automatización: scripts para check-in, respuestas o partidas automáticas en el Arcade.',
        ],
      },
      {
        id: 'r-enforcement',
        num: '11',
        title: 'Gobernanza en dos niveles, escala de 4 grados y apelaciones',
        paragraphs: [
          'Los moderadores de foro mantienen el orden local mientras la administración del Sitio aplica líneas rojas, suspensiones, recuperaciones de puntos, auditorías de invitaciones y apelaciones, todo registrado en auditoría inmutable.',
        ],
        table: {
          caption: 'Tabla 1: Escala de moderación de 4 niveles en {siteTitle}',
          headers: ['Nivel', 'Casos típicos', 'Medidas aplicadas'],
          monoCols: [],
          rows: [
            ['Nivel 1 · Aviso', 'Fuera de tema, foro erróneo, clickbait, descortesía leve', 'Reubicar/ocultar, desfijar, aviso interno'],
            ['Nivel 2 · Límite en foro', 'Flood reiterado, provocación, spam @mención, recurso engañoso', 'Borrado (sin reembolso promo), silencio local, recuperación de Shanshi'],
            ['Nivel 3 · Suspensión global', 'Spam publicitario, venta de invitaciones, farm ligero', 'Suspensión temporal, revocación de invitaciones/cuotas, borrado de ganancias abusivas'],
            ['Nivel 4 · Expulsión permanente', 'Ruptura de las 10 líneas rojas, doxxing, ataques, comercio con dinero', 'Bloqueo definitivo, retirada de UID, congelación de activos y multicuentas'],
          ],
        },
        callout: {
          tone: 'info',
          title: 'Canal independiente de apelaciones',
          body: 'Si considera que hubo un error o abuso de autoridad, escriba a {contactEmail} con su UID numérico, enlaces y explicación objetiva. Tras revisar la auditoría, los errores confirmados se corrigen de inmediato.',
        },
      },
      {
        id: 'r-updates',
        num: '12',
        title: 'Sincronización en vivo y revisiones',
        paragraphs: [
          'Las tablas de las secciones 04, 05, 06 y 08 se sincronizan en vivo con el servidor; los ajustes rigen a futuro sin alterar asientos pasados.',
          'Los cambios sustanciales se publican simultáneamente en los 10 idiomas incrementando la versión (actual v' +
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
          'Reglas de uso justo del Mercado 2.0 actualizadas: 92 estilos en 4 ranuras (incluidos filetes laterales), 4 cajas dirigidas, lotes con reembolso del 50 % SS por duplicados, pases @AI, destaques multicolores, propinas sin tasa y hasta 5 ranuras de medallas 3D.',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Incorporadas las normas de 31 estilos de identidad (apodos, tarjetas, sellos) y la caja misteriosa de estilo (reembolso de 160 SS al completar colección); 47 objetos funcionales.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Actualizado el catálogo a 46 objetos funcionales incluyendo tarjeta crítica aleatoria, escudo de racha, bono de actividad 24h, bono semanal, cupones y herramientas de Arcade.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Se añaden reglas de juego limpio y elegibilidad única para las misiones iniciales y los coleccionables exclusivos de graduación.',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Se añaden normas de juego limpio para los retos semanales de Shanshi, etiqueta de seguimiento a creadores y pautas de formato para spoilers y diagramas.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Actualización de las normas al Foro abierto: estructura plana de foros de un solo nivel, etiqueta de publicación en foros públicos, etiquetas libres, criterios de fijado global y destacados, y buenas prácticas de cita y edición de respuestas.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Se añadieron normas de uso justo, cuotas y prohibición de inyección maliciosa de prompts para @ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Publicación completa en 12 capítulos del Manual de normas: cuentas e invitaciones, 6 formatos, medidas anti-abuso, tablas en vivo de Shanshi/30 niveles/Mercado/6 juegos de Arcade, medios, 10 líneas rojas y escala de 4 niveles.',
      },
    ],
  },
}
