import type { Locale } from "@/i18n/routing";

type Txt = Record<Locale, string>;
type Block = { title: string; text: string };
type Page = {
  /** Where the page sends visitors to buy. */
  cta: "/produits" | "/packs" | "/inscription";
  title: Txt; // <title> and breadcrumb
  description: Txt;
  h1: Txt;
  lead: Txt;
  benefits: Record<Locale, Block[]>;
  steps: Record<Locale, Block[]>;
  faqs: Record<Locale, { q: string; a: string }[]>;
};

export const LANDING_SLUGS = ["menu-digital-qr", "impression-menus-cartes", "nfc-avis-google", "qr-code-dynamique"] as const;
export type LandingSlug = (typeof LANDING_SLUGS)[number];

export const LANDING_UI: Record<Locale, { benefits: string; steps: string; faq: string; cta: string; ctaText: string; contact: string; more: string; home: string }> = {
  fr: { benefits: "Pourquoi choisir Bonna", steps: "Comment ça marche", faq: "Questions fréquentes", cta: "Voir les offres", ctaText: "Parlez-nous de votre café ou restaurant : nous concevons, vous validez en ligne, nous livrons.", contact: "Écrire sur WhatsApp", more: "Découvrir aussi", home: "Accueil" },
  ar: { benefits: "لماذا بونّا", steps: "كيف يعمل", faq: "أسئلة شائعة", cta: "اكتشف العروض", ctaText: "حدّثنا عن مقهاك أو مطعمك: نحن نصمّم، وأنت توافق عبر الإنترنت، ونحن نسلّم.", contact: "راسلنا على واتساب", more: "اكتشف أيضا", home: "الرئيسية" },
  en: { benefits: "Why Bonna", steps: "How it works", faq: "Frequently asked questions", cta: "See our offers", ctaText: "Tell us about your café or restaurant: we design, you approve online, we deliver.", contact: "Message us on WhatsApp", more: "Also discover", home: "Home" },
};

export const LANDING: Record<LandingSlug, Page> = {
  "menu-digital-qr": {
    cta: "/packs",
    title: {
      fr: "Menu digital QR pour restaurants et cafés en Tunisie",
      ar: "منيو رقمي بـ QR للمطاعم والمقاهي في تونس",
      en: "Digital QR menu for restaurants and cafés in Tunisia",
    },
    description: {
      fr: "Menu digital multilingue (FR, AR, EN, DE, IT, RU) accessible par QR code. Modifiez prix et plats en quelques secondes, sans réimprimer. Abonnement dès quelques dinars par mois.",
      ar: "منيو رقمي متعدد اللغات يُفتح عبر رمز QR. عدّل الأسعار والأطباق في ثوانٍ دون إعادة طباعة. اشتراك شهري بسعر مناسب.",
      en: "Multilingual digital menu opened by QR code (FR, AR, EN, DE, IT, RU). Change prices and dishes in seconds, no reprinting. Monthly subscription.",
    },
    h1: {
      fr: "Un menu digital qui se met à jour en quelques secondes",
      ar: "منيو رقمي تحدّثه في ثوانٍ",
      en: "A digital menu you update in seconds",
    },
    lead: {
      fr: "Vos clients scannent le QR code sur la table et lisent votre carte sur leur téléphone, dans leur langue. Vous changez un prix ou un plat du jour depuis votre compte : c’est en ligne immédiatement.",
      ar: "يمسح زبائنك رمز QR على الطاولة ويقرؤون قائمتك على هواتفهم بلغتهم. تغيّر سعرا أو طبق اليوم من حسابك فيظهر فورا.",
      en: "Guests scan the QR code on the table and read your menu on their phone, in their own language. Change a price or a daily special from your account and it is live immediately.",
    },
    benefits: {
      fr: [
        { title: "Six langues pour les touristes", text: "Français, arabe (écriture de droite à gauche), anglais, allemand, italien et russe selon votre formule." },
        { title: "Votre image, pas un modèle générique", text: "Couleurs, polices, mise en page, photos des plats, galerie, « à propos » et plats du jour : vous réglez tout avec un aperçu en direct." },
        { title: "Rapide sur mobile", text: "Pages légères, lisibles en plein soleil sur une terrasse, avec filtre par catégorie." },
        { title: "Plus de menus abîmés", text: "Fini les cartes plastifiées jaunies ou les prix barrés au stylo." },
      ],
      ar: [
        { title: "ست لغات للسياح", text: "الفرنسية والعربية (من اليمين إلى اليسار) والإنجليزية والألمانية والإيطالية والروسية حسب باقتك." },
        { title: "هويتك أنت وليس قالبا جاهزا", text: "الألوان والخطوط والتخطيط وصور الأطباق والمعرض ونبذة عنكم وأطباق اليوم، مع معاينة مباشرة." },
        { title: "سريع على الهاتف", text: "صفحات خفيفة وواضحة تحت الشمس في المصطبة مع تصفية حسب الفئة." },
        { title: "لا مزيد من القوائم التالفة", text: "وداعا للقوائم المصفرّة والأسعار المشطوبة بالقلم." },
      ],
      en: [
        { title: "Six languages for tourists", text: "French, Arabic (right-to-left), English, German, Italian and Russian depending on your plan." },
        { title: "Your look, not a generic template", text: "Colours, fonts, layout, dish photos, gallery, about us and daily specials, with a live preview." },
        { title: "Fast on mobile", text: "Light pages that stay readable in bright sun on a terrace, with category filtering." },
        { title: "No more worn-out menus", text: "No more yellowed laminated cards or prices crossed out with a pen." },
      ],
    },
    steps: {
      fr: [
        { title: "Nous créons votre menu", text: "Envoyez-nous votre carte (photo, PDF ou texte), nous la saisissons ou vous la saisissez vous-même." },
        { title: "Vous recevez QR et supports", text: "Présentoirs de table, stickers ou cartes NFC, imprimés et livrés." },
        { title: "Vous modifiez quand vous voulez", text: "Prix, plats, photos et design depuis votre compte, sans nous appeler." },
      ],
      ar: [
        { title: "ننشئ منيوك", text: "أرسل لنا قائمتك (صورة أو PDF أو نص) ونحن ندخلها أو تدخلها بنفسك." },
        { title: "تستلم الـQR والدعامات", text: "حوامل للطاولة وملصقات أو بطاقات NFC مطبوعة ومسلّمة." },
        { title: "تعدّل متى شئت", text: "الأسعار والأطباق والصور والتصميم من حسابك دون الاتصال بنا." },
      ],
      en: [
        { title: "We build your menu", text: "Send your menu (photo, PDF or text); we enter it or you do it yourself." },
        { title: "You receive QR codes and stands", text: "Table stands, stickers or NFC cards, printed and delivered." },
        { title: "You edit whenever you want", text: "Prices, dishes, photos and design from your account, no phone call needed." },
      ],
    },
    faqs: {
      fr: [
        { q: "Combien coûte un menu digital ?", a: "Le menu fonctionne par abonnement mensuel ou annuel, selon la formule (Basic, Standard ou Premium). Les tarifs exacts sont sur la page des packs." },
        { q: "Mes clients doivent-ils installer une application ?", a: "Non. Le QR code ouvre le menu directement dans le navigateur du téléphone." },
        { q: "Que se passe-t-il si mon abonnement expire ?", a: "Vous êtes prévenu par email avant l’échéance. Après expiration, une page simple remplace le menu jusqu’au renouvellement. Vos données sont conservées." },
        { q: "Puis-je garder aussi un menu imprimé ?", a: "Oui, nous imprimons aussi des cartes et pouvons y placer le même QR code." },
      ],
      ar: [
        { q: "كم يكلّف المنيو الرقمي؟", a: "يعمل باشتراك شهري أو سنوي حسب الباقة (أساسية أو قياسية أو مميزة). الأسعار الدقيقة في صفحة الباقات." },
        { q: "هل يحتاج زبائني إلى تثبيت تطبيق؟", a: "لا. يفتح رمز QR القائمة مباشرة في متصفح الهاتف." },
        { q: "ماذا يحدث عند انتهاء اشتراكي؟", a: "نُنبّهك بالبريد الإلكتروني قبل الموعد. بعد الانتهاء تظهر صفحة بسيطة بدل القائمة حتى التجديد، وتبقى بياناتك محفوظة." },
        { q: "هل أحتفظ أيضا بقائمة مطبوعة؟", a: "نعم، نطبع أيضا القوائم ويمكن وضع نفس رمز QR عليها." },
      ],
      en: [
        { q: "How much does a digital menu cost?", a: "It runs on a monthly or yearly subscription depending on the plan (Basic, Standard or Premium). Exact prices are on the packs page." },
        { q: "Do my customers need to install an app?", a: "No. The QR code opens the menu straight in the phone's browser." },
        { q: "What happens when my subscription expires?", a: "You get an email reminder before the end date. After expiry a simple page replaces the menu until you renew. Your data is kept." },
        { q: "Can I keep a printed menu too?", a: "Yes, we also print menus and can place the same QR code on them." },
      ],
    },
  },

  "impression-menus-cartes": {
    cta: "/produits",
    title: {
      fr: "Impression de menus, cartes de visite et supports pour restaurants",
      ar: "طباعة القوائم وبطاقات الزيارة ودعامات المطاعم",
      en: "Menu, business card and signage printing for restaurants",
    },
    description: {
      fr: "Menus imprimés, cartes de visite, présentoirs et stickers conçus par Bonna et validés en ligne avant impression. Devis instantané, livraison en Tunisie.",
      ar: "قوائم وبطاقات زيارة وحوامل وملصقات يصمّمها بونّا وتوافق عليها عبر الإنترنت قبل الطباعة. تسعير فوري وتوصيل داخل تونس.",
      en: "Printed menus, business cards, stands and stickers designed by Bonna and approved online before printing. Instant quote, delivery across Tunisia.",
    },
    h1: {
      fr: "Impression pour restaurants : on conçoit, vous validez, on livre",
      ar: "طباعة للمطاعم: نصمّم وتوافق ونسلّم",
      en: "Printing for restaurants: we design, you approve, we deliver",
    },
    lead: {
      fr: "Choisissez un produit, indiquez la quantité et vos souhaits. Notre designer prépare une épreuve que vous validez en ligne avant le lancement de l’impression, pour éviter les mauvaises surprises.",
      ar: "اختر المنتج والكمية وملاحظاتك. يجهّز مصمّمنا نموذجا تراجعه وتوافق عليه عبر الإنترنت قبل بدء الطباعة لتفادي المفاجآت.",
      en: "Pick a product, set the quantity and tell us what you want. Our designer prepares a proof that you approve online before printing starts, so there are no surprises.",
    },
    benefits: {
      fr: [
        { title: "Épreuve validée avant impression", text: "Vous demandez des modifications autant de fois que nécessaire avant de valider." },
        { title: "Prix clair selon la quantité", text: "Tarifs dégressifs affichés sur chaque produit, devis instantané au panier." },
        { title: "Paiement adapté à la Tunisie", text: "Acompte et solde par virement, D17 ou espèces, avec suivi dans votre compte." },
        { title: "Suivi de commande", text: "Chaque étape (conception, épreuve, impression, livraison) est visible en ligne." },
      ],
      ar: [
        { title: "نموذج معتمد قبل الطباعة", text: "تطلب التعديلات بقدر ما تحتاج قبل الموافقة." },
        { title: "سعر واضح حسب الكمية", text: "أسعار متدرجة معروضة لكل منتج وتسعير فوري في السلة." },
        { title: "دفع يناسب تونس", text: "عربون وباقي المبلغ بالتحويل أو D17 أو نقدا مع متابعة من حسابك." },
        { title: "متابعة الطلب", text: "كل مرحلة (التصميم، النموذج، الطباعة، التسليم) ظاهرة على الإنترنت." },
      ],
      en: [
        { title: "Proof approved before printing", text: "Request as many changes as you need before you approve." },
        { title: "Clear price by quantity", text: "Volume pricing shown on each product, instant quote in the cart." },
        { title: "Payment that fits Tunisia", text: "Deposit and balance by bank transfer, D17 or cash, tracked in your account." },
        { title: "Order tracking", text: "Every stage (design, proof, printing, delivery) is visible online." },
      ],
    },
    steps: {
      fr: [
        { title: "Choisissez et commandez", text: "Menu imprimé, cartes de visite, présentoir, stickers : configurez et passez commande." },
        { title: "Validez l’épreuve", text: "Nous concevons votre visuel ; vous l’approuvez ou demandez des retouches en ligne." },
        { title: "Recevez votre commande", text: "Impression puis livraison ou retrait." },
      ],
      ar: [
        { title: "اختر واطلب", text: "قائمة مطبوعة أو بطاقات زيارة أو حامل أو ملصقات: اضبط الطلب وأرسله." },
        { title: "وافق على النموذج", text: "نصمّم تصميمك وتوافق عليه أو تطلب تعديلات عبر الإنترنت." },
        { title: "استلم طلبك", text: "طباعة ثم توصيل أو استلام." },
      ],
      en: [
        { title: "Choose and order", text: "Printed menu, business cards, stand, stickers: configure and place your order." },
        { title: "Approve the proof", text: "We design your artwork; you approve it or ask for changes online." },
        { title: "Receive your order", text: "Printing, then delivery or pickup." },
      ],
    },
    faqs: {
      fr: [
        { q: "Dois-je fournir mon design ?", a: "Non, Bonna conçoit le visuel à partir de votre logo, vos couleurs et vos indications. Vous pouvez aussi envoyer vos propres fichiers." },
        { q: "Quel est le délai ?", a: "Il dépend du produit et de la quantité ; le délai estimé est indiqué à la commande et le suivi se fait dans votre compte." },
        { q: "Puis-je modifier l’épreuve ?", a: "Oui, vous pouvez demander des modifications avant de donner votre accord final." },
        { q: "Livrez-vous partout en Tunisie ?", a: "Oui, les frais de livraison sont calculés selon la zone au moment de la commande." },
      ],
      ar: [
        { q: "هل يجب أن أقدّم تصميمي؟", a: "لا، بونّا تصمّم من شعارك وألوانك وتعليماتك. ويمكنك أيضا إرسال ملفاتك." },
        { q: "ما هي المدة؟", a: "تختلف حسب المنتج والكمية، وتظهر المدة التقديرية عند الطلب وتتابع حالة الطلب من حسابك." },
        { q: "هل يمكنني تعديل النموذج؟", a: "نعم، يمكنك طلب تعديلات قبل الموافقة النهائية." },
        { q: "هل توصلون إلى كل تونس؟", a: "نعم، وتُحتسب مصاريف التوصيل حسب المنطقة عند الطلب." },
      ],
      en: [
        { q: "Do I need to provide my own design?", a: "No, Bonna designs the artwork from your logo, colours and notes. You can also send your own files." },
        { q: "How long does it take?", a: "It depends on the product and quantity; an estimate is shown when you order and you follow progress in your account." },
        { q: "Can I change the proof?", a: "Yes, you can request changes before giving final approval." },
        { q: "Do you deliver across Tunisia?", a: "Yes, delivery fees are calculated by zone when you order." },
      ],
    },
  },

  "nfc-avis-google": {
    cta: "/produits",
    title: {
      fr: "Présentoir NFC pour avis Google : plus d’avis pour votre restaurant",
      ar: "حامل NFC لتقييمات Google: المزيد من التقييمات لمطعمك",
      en: "NFC stand for Google reviews: more reviews for your restaurant",
    },
    description: {
      fr: "Présentoirs et cartes NFC + QR code qui ouvrent directement la page d’avis Google de votre établissement. Un geste pour le client, plus d’avis pour vous.",
      ar: "حوامل وبطاقات NFC مع رمز QR تفتح مباشرة صفحة تقييمات Google لمؤسستك. لمسة واحدة للزبون وتقييمات أكثر لك.",
      en: "NFC stands and cards with a QR code that open your Google review page directly. One tap for the guest, more reviews for you.",
    },
    h1: {
      fr: "Un tap, un avis Google",
      ar: "لمسة واحدة، تقييم على Google",
      en: "One tap, one Google review",
    },
    lead: {
      fr: "Posez un présentoir NFC à la caisse ou sur les tables : le client approche son téléphone ou scanne le QR code et arrive sur le formulaire d’avis de votre fiche Google, sans rien chercher.",
      ar: "ضع حامل NFC عند الصندوق أو على الطاولات: يقرّب الزبون هاتفه أو يمسح رمز QR فيصل إلى نموذج التقييم في صفحتك على Google دون بحث.",
      en: "Put an NFC stand at the till or on tables: the guest taps their phone or scans the QR code and lands on the review form of your Google listing, with nothing to search for.",
    },
    benefits: {
      fr: [
        { title: "Meilleure visibilité locale", text: "Plus d’avis récents aident votre établissement à ressortir dans Google Maps." },
        { title: "Compatible avec presque tous les téléphones", text: "L’étiquette NFC et le QR code de secours couvrent tous les cas." },
        { title: "Lien modifiable sans réimprimer", text: "Le support pointe vers un lien court que vous pouvez changer à tout moment." },
        { title: "Statistiques de scans", text: "Voyez combien de fois votre support est utilisé." },
      ],
      ar: [
        { title: "ظهور محلي أفضل", text: "التقييمات الحديثة الأكثر تساعد مؤسستك على الظهور في خرائط Google." },
        { title: "يعمل مع أغلب الهواتف", text: "وسم NFC ورمز QR احتياطي يغطيان كل الحالات." },
        { title: "رابط قابل للتغيير دون إعادة طباعة", text: "يشير الحامل إلى رابط قصير يمكنك تغييره في أي وقت." },
        { title: "إحصاءات المسح", text: "اعرف كم مرة استُعمل الحامل." },
      ],
      en: [
        { title: "Better local visibility", text: "More recent reviews help your venue stand out on Google Maps." },
        { title: "Works with almost every phone", text: "The NFC tag and backup QR code cover every case." },
        { title: "Editable link, no reprint", text: "The stand points to a short link you can change at any time." },
        { title: "Scan statistics", text: "See how often your stand is used." },
      ],
    },
    steps: {
      fr: [
        { title: "Choisissez le support", text: "Présentoir de table, carte, sticker ou porte-clés NFC." },
        { title: "Nous le programmons", text: "Lié à votre fiche Google et accompagné d’un QR code." },
        { title: "Vous le posez", text: "À la caisse, sur les tables ou à la sortie." },
      ],
      ar: [
        { title: "اختر الدعامة", text: "حامل طاولة أو بطاقة أو ملصق أو ميدالية NFC." },
        { title: "نبرمجه", text: "مرتبطا بصفحتك على Google ومعه رمز QR." },
        { title: "تضعه في مكانه", text: "عند الصندوق أو على الطاولات أو عند الخروج." },
      ],
      en: [
        { title: "Choose the support", text: "Table stand, card, sticker or NFC keyfob." },
        { title: "We program it", text: "Linked to your Google listing and paired with a QR code." },
        { title: "You put it in place", text: "At the till, on tables or by the exit." },
      ],
    },
    faqs: {
      fr: [
        { q: "Qu’est-ce que le NFC ?", a: "Une puce sans contact : il suffit d’approcher le téléphone du support, comme pour un paiement sans contact." },
        { q: "Et si le téléphone n’a pas de NFC ?", a: "Chaque support porte aussi un QR code qui mène au même endroit." },
        { q: "Puis-je changer la destination plus tard ?", a: "Oui, le lien est dynamique : vous le modifiez depuis votre compte sans toucher au support." },
        { q: "Combien de supports me faut-il ?", a: "Un à la caisse suffit pour commencer ; ajoutez-en sur les tables pour plus d’avis." },
      ],
      ar: [
        { q: "ما هو الـNFC؟", a: "شريحة دون تلامس: يكفي تقريب الهاتف من الدعامة كما في الدفع دون تلامس." },
        { q: "وإن لم يكن في الهاتف NFC؟", a: "كل دعامة تحمل أيضا رمز QR يؤدي إلى الوجهة نفسها." },
        { q: "هل أغيّر الوجهة لاحقا؟", a: "نعم، الرابط ديناميكي وتعدّله من حسابك دون المساس بالدعامة." },
        { q: "كم دعامة أحتاج؟", a: "واحدة عند الصندوق تكفي للبداية، وأضف على الطاولات لتقييمات أكثر." },
      ],
      en: [
        { q: "What is NFC?", a: "A contactless chip: just hold the phone near the stand, like a contactless payment." },
        { q: "What if the phone has no NFC?", a: "Every stand also carries a QR code that goes to the same place." },
        { q: "Can I change the destination later?", a: "Yes, the link is dynamic: you edit it from your account without touching the stand." },
        { q: "How many stands do I need?", a: "One at the till is enough to start; add more on tables for more reviews." },
      ],
    },
  },

  "qr-code-dynamique": {
    cta: "/inscription",
    title: {
      fr: "QR code dynamique et lien court modifiable avec statistiques",
      ar: "رمز QR ديناميكي ورابط قصير قابل للتعديل مع إحصاءات",
      en: "Dynamic QR code and editable short link with statistics",
    },
    description: {
      fr: "Créez un QR code stylé avec lien court dynamique : changez la destination sans réimprimer et suivez les scans. Idéal pour menus, Wi-Fi, réseaux sociaux et avis.",
      ar: "أنشئ رمز QR أنيقا برابط قصير ديناميكي: غيّر الوجهة دون إعادة طباعة وتابع عدد المسحات. مثالي للقوائم والواي فاي والشبكات والتقييمات.",
      en: "Create a styled QR code with a dynamic short link: change the destination without reprinting and track scans. Great for menus, Wi-Fi, social media and reviews.",
    },
    h1: {
      fr: "Un QR code que vous pouvez modifier après l’impression",
      ar: "رمز QR تستطيع تعديله بعد الطباعة",
      en: "A QR code you can change after printing",
    },
    lead: {
      fr: "Le QR code pointe vers un lien court Bonna. Vous changez la destination à tout moment, et vous voyez combien de personnes ont scanné, sans jamais réimprimer vos supports.",
      ar: "يشير رمز QR إلى رابط قصير من بونّا. تغيّر الوجهة في أي وقت وترى عدد من مسحوه دون إعادة طباعة دعاماتك.",
      en: "The QR code points to a Bonna short link. You change the destination any time and see how many people scanned, without ever reprinting your materials.",
    },
    benefits: {
      fr: [
        { title: "Destination modifiable", text: "Menu, site, Instagram, avis Google, Wi-Fi : changez de cible en un clic." },
        { title: "Styles et couleurs", text: "Points, carrés arrondis, vos couleurs, en images SVG ou en PDF prêt à imprimer." },
        { title: "Statistiques de scans", text: "Suivez les scans par jour pour mesurer l’effet de vos supports." },
        { title: "Modèles prêts à l’emploi", text: "Choisissez un style ou enregistrez le vôtre pour le réutiliser." },
      ],
      ar: [
        { title: "وجهة قابلة للتعديل", text: "المنيو أو الموقع أو إنستغرام أو تقييمات Google أو الواي فاي: غيّر الهدف بنقرة." },
        { title: "أنماط وألوان", text: "نقاط أو مربعات مستديرة وألوانك، بصيغة SVG أو PDF جاهز للطباعة." },
        { title: "إحصاءات المسح", text: "تابع المسحات يوميا لقياس أثر دعاماتك." },
        { title: "نماذج جاهزة", text: "اختر نمطا أو احفظ نمطك لإعادة استعماله." },
      ],
      en: [
        { title: "Editable destination", text: "Menu, website, Instagram, Google reviews, Wi-Fi: switch the target in one click." },
        { title: "Styles and colours", text: "Dots, rounded squares, your colours, as SVG images or print-ready PDF." },
        { title: "Scan statistics", text: "Track scans by day to measure the effect of your materials." },
        { title: "Ready-made templates", text: "Pick a style or save your own to reuse." },
      ],
    },
    steps: {
      fr: [
        { title: "Créez votre compte", text: "Gratuit et rapide." },
        { title: "Créez un lien et choisissez le style", text: "Destination, couleurs, forme des points." },
        { title: "Téléchargez et imprimez", text: "SVG ou PDF, ou faites-nous imprimer vos supports." },
      ],
      ar: [
        { title: "أنشئ حسابك", text: "مجاني وسريع." },
        { title: "أنشئ رابطا واختر النمط", text: "الوجهة والألوان وشكل النقاط." },
        { title: "نزّل واطبع", text: "SVG أو PDF، أو اترك لنا طباعة دعاماتك." },
      ],
      en: [
        { title: "Create your account", text: "Free and quick." },
        { title: "Create a link and pick a style", text: "Destination, colours, dot shape." },
        { title: "Download and print", text: "SVG or PDF, or have us print your materials." },
      ],
    },
    faqs: {
      fr: [
        { q: "Quelle différence avec un QR code classique ?", a: "Un QR classique contient l’adresse finale : impossible de la changer. Le QR dynamique passe par un lien court que vous pouvez rediriger." },
        { q: "Le QR code expire-t-il ?", a: "Il reste actif tant que votre compte ou votre abonnement l’est. Vous êtes prévenu avant toute échéance." },
        { q: "Le style nuit-il à la lecture ?", a: "Nous vérifions le contraste et gardons les repères d’angle carrés pour que le code reste lisible." },
        { q: "Puis-je l’utiliser pour le Wi-Fi ?", a: "Oui, une page Wi-Fi permet à vos clients de se connecter en un scan." },
      ],
      ar: [
        { q: "ما الفرق عن رمز QR العادي؟", a: "الرمز العادي يحمل العنوان النهائي فلا يمكن تغييره. الديناميكي يمرّ عبر رابط قصير يمكنك إعادة توجيهه." },
        { q: "هل ينتهي رمز QR؟", a: "يبقى فعّالا ما دام حسابك أو اشتراكك فعّالا، ونُنبّهك قبل أي موعد." },
        { q: "هل يضرّ النمط بإمكانية القراءة؟", a: "نتحقق من التباين ونُبقي علامات الزوايا مربعة ليبقى الرمز مقروءا." },
        { q: "هل أستعمله للواي فاي؟", a: "نعم، صفحة واي فاي تتيح لزبائنك الاتصال بمسحة واحدة." },
      ],
      en: [
        { q: "How is it different from a regular QR code?", a: "A regular QR holds the final address, so it can't be changed. A dynamic one goes through a short link you can redirect." },
        { q: "Does the QR code expire?", a: "It stays active as long as your account or subscription is. You are warned before any deadline." },
        { q: "Does styling hurt scanning?", a: "We check contrast and keep the corner markers square so the code stays readable." },
        { q: "Can I use it for Wi-Fi?", a: "Yes, a Wi-Fi page lets guests connect with one scan." },
      ],
    },
  },
};
