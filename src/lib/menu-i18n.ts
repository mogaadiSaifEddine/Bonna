import type { MenuLocale } from "@/i18n/routing";
import type { MENU_TAGS } from "@/lib/menu-tags";
import type { MenuAllergen } from "@/lib/menu-allergens";

export type OrderingDict = {
  addToCart: string; cartButton: string; cartTitle: string; cartEmpty: string; qty: string; remove: string; itemNote: string; orderNote: string;
  total: string; mode: string; dineIn: string; takeaway: string; scanTable: string; tableLabel: string; name: string; phone: string;
  pickup: string; submit: string; submitting: string; closed: string; paused: string; disabled: string; trackTitle: string; myOrders: string; readyTakeaway: string; commentsTitle: string; commentPlaceholder: string; commentSend: string; asapLabel: string; inMinutes: string; noPrice: string; decrease: string; increase: string; closeLabel: string; undo: string; removedLine: string; orderMore: string; backToMenu: string; reconnecting: string; updatedAt: string; requiredField: string; commentAdded: string; readyDineIn: string; enableAlerts: string; alertsOn: string;
  orderNumber: string; back: string; callWaiter: string; askBill: string; requested: string; reason: string; requireAcceptance: string;
  status: Record<"pending" | "accepted" | "preparing" | "ready" | "served" | "rejected" | "cancelled", string>;
  errors: Record<"noTakeaway" | "noDineIn" | "offline" | "generic" | "rateLimited" | "phone" | "name" | "pickup" | "unavailable" | "paused" | "closed" | "invalid_table" | "amount" | "lines", string>;
};

type Dict = {
  language: string;
  menu: string;
  categories: string;
  unavailable: string;
  lunch: string;
  dinner: string;
  info: string;
  hours: string;
  closed: string;
  address: string;
  call: string;
  whatsapp: string;
  wifi: string;
  network: string;
  password: string;
  review: string;
  openPdf: string;
  priceNote: string;
  unavailableTitle: string;
  unavailableText: string;
  empty: string;
  search: string;
  noResults: string;
  specials: string;
  about: string;
  gallery: string;
  poweredBy: string;
  days: Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", string>;
  tags: Record<(typeof MENU_TAGS)[number], string>;
  ordering: OrderingDict;
};

export const LANGUAGE_NAMES: Record<MenuLocale, string> = {
  fr: "Français",
  ar: "العربية",
  en: "English",
  de: "Deutsch",
  it: "Italiano",
  ru: "Русский",
};

export const MENU_DICT: Record<MenuLocale, Dict> = {
  fr: {
    language: "Langue", menu: "Menu", categories: "Catégories", unavailable: "Indisponible", lunch: "Midi", dinner: "Soir",
    info: "Infos pratiques", hours: "Horaires", closed: "Fermé", address: "Adresse", call: "Appeler", whatsapp: "WhatsApp",
    wifi: "Wi-Fi", network: "Réseau", password: "Mot de passe", review: "Laisser un avis Google", openPdf: "Ouvrir le menu",
    priceNote: "Prix en dinars tunisiens (DT).", unavailableTitle: "Menu temporairement indisponible",
    unavailableText: "Ce menu sera bientôt de retour. Vous pouvez contacter le restaurant directement.",
    search: "Rechercher un plat", noResults: "Aucun résultat.",
    specials: "Plats du jour", about: "À propos", gallery: "Galerie",
    empty: "Le menu est en cours de préparation.", poweredBy: "Menu digital par Bonna",
    days: { mon: "Lundi", tue: "Mardi", wed: "Mercredi", thu: "Jeudi", fri: "Vendredi", sat: "Samedi", sun: "Dimanche" },
    tags: { spicy: "Épicé", vegetarian: "Végétarien", vegan: "Végan", gluten_free: "Sans gluten", new: "Nouveau", chef: "Suggestion du chef", halal: "Halal" },
    ordering: {addToCart:"Ajouter", cartButton:"Ma commande · {count} · {total}", cartTitle:"Ma commande", cartEmpty:"Votre panier est vide.", qty:"Quantité", remove:"Retirer", itemNote:"Note pour ce plat (optionnel)", orderNote:"Note pour la commande (optionnel)", total:"Total", mode:"Où mangez-vous ?", dineIn:"Sur place", takeaway:"À emporter", scanTable:"Scannez le QR code de votre table pour commander sur place.", tableLabel:"Table {label}", name:"Votre nom", phone:"Téléphone", pickup:"Heure de retrait (optionnel)", submit:"Envoyer la commande", submitting:"Envoi…", closed:"Les commandes sont fermées pour le moment.", paused:"Les commandes sont en pause. Adressez-vous au personnel.", disabled:"La commande en ligne n'est pas disponible pour le moment.", trackTitle:"Suivi de commande", myOrders:"Mes commandes", readyTakeaway:"Votre commande est prête ! Venez la récupérer au comptoir.", readyDineIn:"Votre commande est prête et arrive à votre table.", enableAlerts:"Me prévenir quand c’est prêt", alertsOn:"Notifications activées", commentsTitle:"Commentaires", commentPlaceholder:"Ex. sans sucre, sans oignon…", commentSend:"Envoyer", asapLabel:"Dès que possible", inMinutes:"Dans {min} min", noPrice:"Prix sur demande", decrease:"Diminuer", increase:"Augmenter", closeLabel:"Fermer", undo:"Annuler", removedLine:"{name} retiré", orderMore:"Commander encore", backToMenu:"← Menu", reconnecting:"Connexion instable…", updatedAt:"Mis à jour à {time}", requiredField:"Champ obligatoire", commentAdded:"Commentaire envoyé", orderNumber:"Commande #{seq}", back:"Retour au menu", callWaiter:"Appeler le serveur", askBill:"Demander l'addition", requested:"Demande envoyée", reason:"Motif : {reason}", requireAcceptance:"Le restaurant confirme votre commande dans quelques instants.", status:{pending:"En attente de confirmation", accepted:"Confirmée", preparing:"En préparation", ready:"Prête", served:"Servie — bon appétit !", rejected:"Commande refusée", cancelled:"Commande annulée"}, errors:{noTakeaway:"La vente à emporter est désactivée.", noDineIn:"Commande à table indisponible : scannez le QR code de votre table.", offline:"Vérifiez votre connexion et réessayez. Votre commande n’a pas été envoyée.", generic:"Une erreur est survenue. Réessayez.", rateLimited:"Trop de tentatives. Réessayez plus tard.", phone:"Numéro de téléphone invalide.", name:"Indiquez votre nom.", pickup:"Heure de retrait invalide.", unavailable:"Certains plats ne sont plus disponibles. Votre panier a été mis à jour.", paused:"Les commandes sont en pause.", closed:"Les commandes sont fermées.", "invalid_table":"Table non reconnue. Rescannez le QR code.", amount:"Montant trop élevé.", lines:"Panier invalide."}},
  },
  ar: {
    language: "اللغة", menu: "القائمة", categories: "الأصناف", unavailable: "غير متوفر", lunch: "الغداء", dinner: "العشاء",
    info: "معلومات عملية", hours: "أوقات العمل", closed: "مغلق", address: "العنوان", call: "اتصل", whatsapp: "واتساب",
    wifi: "واي فاي", network: "الشبكة", password: "كلمة السر", review: "اترك تقييمًا على Google", openPdf: "افتح القائمة",
    priceNote: "الأسعار بالدينار التونسي.", unavailableTitle: "القائمة غير متاحة مؤقتًا",
    unavailableText: "ستعود هذه القائمة قريبًا. يمكنك الاتصال بالمطعم مباشرة.",
    search: "ابحث عن طبق", noResults: "لا توجد نتائج.",
    specials: "أطباق اليوم", about: "من نحن", gallery: "معرض الصور",
    empty: "القائمة قيد التحضير.", poweredBy: "قائمة رقمية من Bonna",
    days: { mon: "الإثنين", tue: "الثلاثاء", wed: "الأربعاء", thu: "الخميس", fri: "الجمعة", sat: "السبت", sun: "الأحد" },
    tags: { spicy: "حار", vegetarian: "نباتي", vegan: "نباتي صرف", gluten_free: "خالٍ من الغلوتين", new: "جديد", chef: "اقتراح الشاف", halal: "حلال" },
    ordering: {addToCart:"أضف", cartButton:"طلبي · {count} · {total}", cartTitle:"طلبي", cartEmpty:"سلتك فارغة.", qty:"الكمية", remove:"حذف", itemNote:"ملاحظة لهذا الطبق (اختياري)", orderNote:"ملاحظة للطلب (اختياري)", total:"المجموع", mode:"أين ستتناول طعامك؟", dineIn:"في المطعم", takeaway:"للأخذ", scanTable:"امسح رمز QR الخاص بطاولتك للطلب من مكانك.", tableLabel:"طاولة {label}", name:"اسمك", phone:"الهاتف", pickup:"وقت الاستلام (اختياري)", submit:"إرسال الطلب", submitting:"جارٍ الإرسال…", closed:"الطلبات مغلقة حالياً.", paused:"الطلبات متوقفة مؤقتاً. يرجى التوجه إلى الفريق.", disabled:"الطلب عبر الإنترنت غير متاح حالياً.", trackTitle:"متابعة الطلب", myOrders:"طلباتي", readyTakeaway:"طلبك جاهز! تفضّل لاستلامه من الكاونتر.", readyDineIn:"طلبك جاهز وسيصل إلى طاولتك.", enableAlerts:"أعلمني عندما يصبح جاهزاً", alertsOn:"التنبيهات مفعّلة", commentsTitle:"ملاحظات", commentPlaceholder:"مثال: بدون سكر…", commentSend:"إرسال", asapLabel:"في أقرب وقت", inMinutes:"بعد {min} دقيقة", noPrice:"السعر عند الطلب", decrease:"تقليل", increase:"زيادة", closeLabel:"إغلاق", undo:"تراجع", removedLine:"تمت إزالة {name}", orderMore:"اطلب مرة أخرى", backToMenu:"→ القائمة", reconnecting:"الاتصال غير مستقر…", updatedAt:"تم التحديث الساعة {time}", requiredField:"حقل إلزامي", commentAdded:"تم إرسال الملاحظة", orderNumber:"الطلب #{seq}", back:"العودة إلى القائمة", callWaiter:"استدعاء النادل", askBill:"طلب الفاتورة", requested:"تم إرسال الطلب", reason:"السبب: {reason}", requireAcceptance:"سيؤكد المطعم طلبك خلال لحظات.", status:{pending:"في انتظار التأكيد", accepted:"تم التأكيد", preparing:"قيد التحضير", ready:"جاهز", served:"تم التقديم — بالهناء والشفاء!", rejected:"تم رفض الطلب", cancelled:"تم إلغاء الطلب"}, errors:{noTakeaway:"الطلب للأخذ غير متاح حالياً.", noDineIn:"الطلب في المطعم غير متاح: امسح رمز QR الخاص بطاولتك.", offline:"تحقق من اتصالك وأعد المحاولة. لم يتم إرسال طلبك.", generic:"حدث خطأ. حاول مرة أخرى.", rateLimited:"محاولات كثيرة. حاول لاحقاً.", phone:"رقم الهاتف غير صالح.", name:"يرجى كتابة اسمك.", pickup:"وقت الاستلام غير صالح.", unavailable:"بعض الأطباق لم تعد متوفرة. تم تحديث سلتك.", paused:"الطلبات متوقفة مؤقتاً.", closed:"الطلبات مغلقة.", "invalid_table":"طاولة غير معروفة. أعد مسح رمز QR.", amount:"المبلغ مرتفع جداً.", lines:"السلة غير صالحة."}},
  },
  en: {
    language: "Language", menu: "Menu", categories: "Categories", unavailable: "Unavailable", lunch: "Lunch", dinner: "Dinner",
    info: "Practical info", hours: "Opening hours", closed: "Closed", address: "Address", call: "Call", whatsapp: "WhatsApp",
    wifi: "Wi-Fi", network: "Network", password: "Password", review: "Leave a Google review", openPdf: "Open the menu",
    priceNote: "Prices in Tunisian dinars (DT).", unavailableTitle: "Menu temporarily unavailable",
    unavailableText: "This menu will be back soon. You can contact the restaurant directly.",
    search: "Search dishes", noResults: "No results.",
    specials: "Today's specials", about: "About us", gallery: "Gallery",
    empty: "The menu is being prepared.", poweredBy: "Digital menu by Bonna",
    days: { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" },
    tags: { spicy: "Spicy", vegetarian: "Vegetarian", vegan: "Vegan", gluten_free: "Gluten-free", new: "New", chef: "Chef's pick", halal: "Halal" },
    ordering: {addToCart:"Add", cartButton:"My order · {count} · {total}", cartTitle:"My order", cartEmpty:"Your cart is empty.", qty:"Quantity", remove:"Remove", itemNote:"Note for this dish (optional)", orderNote:"Note for the order (optional)", total:"Total", mode:"Where are you eating?", dineIn:"Dine-in", takeaway:"Takeaway", scanTable:"Scan your table's QR code to order at the table.", tableLabel:"Table {label}", name:"Your name", phone:"Phone", pickup:"Pickup time (optional)", submit:"Send order", submitting:"Sending…", closed:"Ordering is closed right now.", paused:"Orders are paused. Please ask the staff.", disabled:"Online ordering is not available right now.", trackTitle:"Order tracking", myOrders:"My orders", readyTakeaway:"Your order is ready! Come and pick it up at the counter.", readyDineIn:"Your order is ready and on its way to your table.", enableAlerts:"Notify me when it’s ready", alertsOn:"Notifications on", commentsTitle:"Comments", commentPlaceholder:"E.g. no sugar, no onions…", commentSend:"Send", asapLabel:"As soon as possible", inMinutes:"In {min} min", noPrice:"Price on request", decrease:"Decrease", increase:"Increase", closeLabel:"Close", undo:"Undo", removedLine:"{name} removed", orderMore:"Order more", backToMenu:"← Menu", reconnecting:"Unstable connection…", updatedAt:"Updated at {time}", requiredField:"Required field", commentAdded:"Comment sent", orderNumber:"Order #{seq}", back:"Back to the menu", callWaiter:"Call waiter", askBill:"Ask for the bill", requested:"Request sent", reason:"Reason: {reason}", requireAcceptance:"The restaurant will confirm your order shortly.", status:{pending:"Waiting for confirmation", accepted:"Confirmed", preparing:"Being prepared", ready:"Ready", served:"Served — enjoy your meal!", rejected:"Order declined", cancelled:"Order cancelled"}, errors:{noTakeaway:"Takeaway is not available.", noDineIn:"Dine-in unavailable: scan your table QR code.", offline:"Check your connection and try again. Your order was not sent.", generic:"Something went wrong. Please try again.", rateLimited:"Too many attempts. Try again later.", phone:"Invalid phone number.", name:"Please enter your name.", pickup:"Invalid pickup time.", unavailable:"Some dishes are no longer available. Your cart was updated.", paused:"Orders are paused.", closed:"Ordering is closed.", "invalid_table":"Table not recognised. Scan the QR code again.", amount:"Amount too large.", lines:"Invalid cart."}},
  },
  de: {
    language: "Sprache", menu: "Speisekarte", categories: "Kategorien", unavailable: "Nicht verfügbar", lunch: "Mittags", dinner: "Abends",
    info: "Praktische Infos", hours: "Öffnungszeiten", closed: "Geschlossen", address: "Adresse", call: "Anrufen", whatsapp: "WhatsApp",
    wifi: "WLAN", network: "Netzwerk", password: "Passwort", review: "Google-Bewertung schreiben", openPdf: "Speisekarte öffnen",
    priceNote: "Preise in tunesischen Dinar (DT).", unavailableTitle: "Speisekarte vorübergehend nicht verfügbar",
    unavailableText: "Diese Speisekarte ist bald wieder da. Sie können das Restaurant direkt kontaktieren.",
    search: "Gericht suchen", noResults: "Keine Ergebnisse.",
    specials: "Tagesgerichte", about: "Über uns", gallery: "Galerie",
    empty: "Die Speisekarte wird gerade vorbereitet.", poweredBy: "Digitale Speisekarte von Bonna",
    days: { mon: "Montag", tue: "Dienstag", wed: "Mittwoch", thu: "Donnerstag", fri: "Freitag", sat: "Samstag", sun: "Sonntag" },
    tags: { spicy: "Scharf", vegetarian: "Vegetarisch", vegan: "Vegan", gluten_free: "Glutenfrei", new: "Neu", chef: "Empfehlung des Küchenchefs", halal: "Halal" },
    ordering: {addToCart:"Hinzufügen", cartButton:"Meine Bestellung · {count} · {total}", cartTitle:"Meine Bestellung", cartEmpty:"Ihr Warenkorb ist leer.", qty:"Menge", remove:"Entfernen", itemNote:"Notiz zu diesem Gericht (optional)", orderNote:"Notiz zur Bestellung (optional)", total:"Gesamt", mode:"Wo essen Sie?", dineIn:"Vor Ort", takeaway:"Zum Mitnehmen", scanTable:"Scannen Sie den QR-Code Ihres Tisches,  um am Tisch zu bestellen.", tableLabel:"Tisch {label}", name:"Ihr Name", phone:"Telefon", pickup:"Abholzeit (optional)", submit:"Bestellung senden", submitting:"Wird gesendet…", closed:"Bestellungen sind derzeit geschlossen.", paused:"Bestellungen sind pausiert. Bitte wenden Sie sich an das Personal.", disabled:"Online-Bestellung ist derzeit nicht verfügbar.", trackTitle:"Bestellverfolgung", myOrders:"Meine Bestellungen", readyTakeaway:"Ihre Bestellung ist fertig! Holen Sie sie bitte an der Theke ab.", readyDineIn:"Ihre Bestellung ist fertig und kommt gleich an Ihren Tisch.", enableAlerts:"Benachrichtigen, wenn es fertig ist", alertsOn:"Benachrichtigungen aktiv", commentsTitle:"Kommentare", commentPlaceholder:"Z. B. ohne Zucker, ohne Zwiebeln…", commentSend:"Senden", asapLabel:"So bald wie möglich", inMinutes:"In {min} Min.", noPrice:"Preis auf Anfrage", decrease:"Verringern", increase:"Erhöhen", closeLabel:"Schließen", undo:"Rückgängig", removedLine:"{name} entfernt", orderMore:"Weiter bestellen", backToMenu:"← Speisekarte", reconnecting:"Verbindung instabil…", updatedAt:"Aktualisiert um {time}", requiredField:"Pflichtfeld", commentAdded:"Kommentar gesendet", orderNumber:"Bestellung #{seq}", back:"Zurück zur Speisekarte", callWaiter:"Kellner rufen", askBill:"Rechnung verlangen", requested:"Anfrage gesendet", reason:"Grund: {reason}", requireAcceptance:"Das Restaurant bestätigt Ihre Bestellung in Kürze.", status:{pending:"Warten auf Bestätigung", accepted:"Bestätigt", preparing:"Wird zubereitet", ready:"Fertig", served:"Serviert — guten Appetit!", rejected:"Bestellung abgelehnt", cancelled:"Bestellung storniert"}, errors:{noTakeaway:"Zum Mitnehmen ist derzeit nicht verfügbar.", noDineIn:"Vor Ort nicht verfügbar: Scannen Sie den QR-Code Ihres Tisches.", offline:"Prüfen Sie Ihre Verbindung und versuchen Sie es erneut. Ihre Bestellung wurde nicht gesendet.", generic:"Ein Fehler ist aufgetreten. Bitte erneut versuchen.", rateLimited:"Zu viele Versuche. Bitte später erneut versuchen.", phone:"Ungültige Telefonnummer.", name:"Bitte geben Sie Ihren Namen ein.", pickup:"Ungültige Abholzeit.", unavailable:"Einige Gerichte sind nicht mehr verfügbar. Ihr Warenkorb wurde aktualisiert.", paused:"Bestellungen sind pausiert.", closed:"Bestellungen sind geschlossen.", "invalid_table":"Tisch nicht erkannt. Bitte QR-Code erneut scannen.", amount:"Betrag zu hoch.", lines:"Ungültiger Warenkorb."}},
  },
  it: {
    language: "Lingua", menu: "Menù", categories: "Categorie", unavailable: "Non disponibile", lunch: "Pranzo", dinner: "Cena",
    info: "Informazioni utili", hours: "Orari", closed: "Chiuso", address: "Indirizzo", call: "Chiama", whatsapp: "WhatsApp",
    wifi: "Wi-Fi", network: "Rete", password: "Password", review: "Lascia una recensione su Google", openPdf: "Apri il menù",
    priceNote: "Prezzi in dinari tunisini (DT).", unavailableTitle: "Menù temporaneamente non disponibile",
    unavailableText: "Questo menù tornerà presto. Puoi contattare direttamente il ristorante.",
    search: "Cerca un piatto", noResults: "Nessun risultato.",
    specials: "Piatti del giorno", about: "Chi siamo", gallery: "Galleria",
    empty: "Il menù è in preparazione.", poweredBy: "Menù digitale di Bonna",
    days: { mon: "Lunedì", tue: "Martedì", wed: "Mercoledì", thu: "Giovedì", fri: "Venerdì", sat: "Sabato", sun: "Domenica" },
    tags: { spicy: "Piccante", vegetarian: "Vegetariano", vegan: "Vegano", gluten_free: "Senza glutine", new: "Novità", chef: "Consiglio dello chef", halal: "Halal" },
    ordering: {addToCart:"Aggiungi", cartButton:"Il mio ordine · {count} · {total}", cartTitle:"Il mio ordine", cartEmpty:"Il carrello è vuoto.", qty:"Quantità", remove:"Rimuovi", itemNote:"Nota per questo piatto (facoltativo)", orderNote:"Nota per l'ordine (facoltativo)", total:"Totale", mode:"Dove mangi?", dineIn:"Al tavolo", takeaway:"Da asporto", scanTable:"Inquadra il QR code del tuo tavolo per ordinare al tavolo.", tableLabel:"Tavolo {label}", name:"Il tuo nome", phone:"Telefono", pickup:"Orario di ritiro (facoltativo)", submit:"Invia ordine", submitting:"Invio…", closed:"Gli ordini sono chiusi al momento.", paused:"Gli ordini sono in pausa. Chiedi al personale.", disabled:"L'ordinazione online non è disponibile al momento.", trackTitle:"Stato ordine", myOrders:"I miei ordini", readyTakeaway:"Il tuo ordine è pronto! Vieni a ritirarlo al bancone.", readyDineIn:"Il tuo ordine è pronto e arriva al tavolo.", enableAlerts:"Avvisami quando è pronto", alertsOn:"Notifiche attive", commentsTitle:"Commenti", commentPlaceholder:"Es. senza zucchero, senza cipolla…", commentSend:"Invia", asapLabel:"Prima possibile", inMinutes:"Tra {min} min", noPrice:"Prezzo su richiesta", decrease:"Diminuisci", increase:"Aumenta", closeLabel:"Chiudi", undo:"Annulla", removedLine:"{name} rimosso", orderMore:"Ordina ancora", backToMenu:"← Menu", reconnecting:"Connessione instabile…", updatedAt:"Aggiornato alle {time}", requiredField:"Campo obbligatorio", commentAdded:"Commento inviato", orderNumber:"Ordine #{seq}", back:"Torna al menù", callWaiter:"Chiama il cameriere", askBill:"Chiedi il conto", requested:"Richiesta inviata", reason:"Motivo: {reason}", requireAcceptance:"Il ristorante confermerà il tuo ordine a breve.", status:{pending:"In attesa di conferma", accepted:"Confermato", preparing:"In preparazione", ready:"Pronto", served:"Servito — buon appetito!", rejected:"Ordine rifiutato", cancelled:"Ordine annullato"}, errors:{noTakeaway:"L’asporto non è disponibile.", noDineIn:"Ordine al tavolo non disponibile: inquadra il QR del tuo tavolo.", offline:"Controlla la connessione e riprova. L’ordine non è stato inviato.", generic:"Si è verificato un errore. Riprova.", rateLimited:"Troppi tentativi. Riprova più tardi.", phone:"Numero di telefono non valido.", name:"Inserisci il tuo nome.", pickup:"Orario di ritiro non valido.", unavailable:"Alcuni piatti non sono più disponibili. Il carrello è stato aggiornato.", paused:"Gli ordini sono in pausa.", closed:"Gli ordini sono chiusi.", "invalid_table":"Tavolo non riconosciuto. Riscansiona il QR code.", amount:"Importo troppo alto.", lines:"Carrello non valido."}},
  },
  ru: {
    language: "Язык", menu: "Меню", categories: "Категории", unavailable: "Нет в наличии", lunch: "Обед", dinner: "Ужин",
    info: "Полезная информация", hours: "Часы работы", closed: "Закрыто", address: "Адрес", call: "Позвонить", whatsapp: "WhatsApp",
    wifi: "Wi-Fi", network: "Сеть", password: "Пароль", review: "Оставить отзыв в Google", openPdf: "Открыть меню",
    priceNote: "Цены в тунисских динарах (DT).", unavailableTitle: "Меню временно недоступно",
    unavailableText: "Меню скоро снова будет доступно. Вы можете связаться с рестораном напрямую.",
    search: "Поиск блюд", noResults: "Ничего не найдено.",
    specials: "Блюда дня", about: "О нас", gallery: "Галерея",
    empty: "Меню готовится.", poweredBy: "Цифровое меню от Bonna",
    days: { mon: "Понедельник", tue: "Вторник", wed: "Среда", thu: "Четверг", fri: "Пятница", sat: "Суббота", sun: "Воскресенье" },
    tags: { spicy: "Острое", vegetarian: "Вегетарианское", vegan: "Веганское", gluten_free: "Без глютена", new: "Новинка", chef: "Выбор шефа", halal: "Халяль" },
    ordering: {addToCart:"Добавить", cartButton:"Мой заказ · {count} · {total}", cartTitle:"Мой заказ", cartEmpty:"Корзина пуста.", qty:"Количество", remove:"Удалить", itemNote:"Комментарий к блюду (необязательно)", orderNote:"Комментарий к заказу (необязательно)", total:"Итого", mode:"Где вы едите?", dineIn:"В ресторане", takeaway:"С собой", scanTable:"Отсканируйте QR-код своего столика,  чтобы заказать за столиком.", tableLabel:"Столик {label}", name:"Ваше имя", phone:"Телефон", pickup:"Время получения (необязательно)", submit:"Отправить заказ", submitting:"Отправка…", closed:"Приём заказов сейчас закрыт.", paused:"Приём заказов приостановлен. Обратитесь к персоналу.", disabled:"Онлайн-заказ сейчас недоступен.", trackTitle:"Статус заказа", myOrders:"Мои заказы", readyTakeaway:"Ваш заказ готов! Заберите его у стойки.", readyDineIn:"Ваш заказ готов и скоро будет подан к столу.", enableAlerts:"Сообщить, когда будет готово", alertsOn:"Уведомления включены", commentsTitle:"Комментарии", commentPlaceholder:"Например: без сахара, без лука…", commentSend:"Отправить", asapLabel:"Как можно скорее", inMinutes:"Через {min} мин", noPrice:"Цена по запросу", decrease:"Уменьшить", increase:"Увеличить", closeLabel:"Закрыть", undo:"Отменить", removedLine:"{name} удалён", orderMore:"Заказать ещё", backToMenu:"← Меню", reconnecting:"Нестабильное соединение…", updatedAt:"Обновлено в {time}", requiredField:"Обязательное поле", commentAdded:"Комментарий отправлен", orderNumber:"Заказ #{seq}", back:"Назад к меню", callWaiter:"Позвать официанта", askBill:"Попросить счёт", requested:"Запрос отправлен", reason:"Причина: {reason}", requireAcceptance:"Ресторан скоро подтвердит ваш заказ.", status:{pending:"Ждём подтверждения", accepted:"Подтверждён", preparing:"Готовится", ready:"Готово", served:"Подано — приятного аппетита!", rejected:"Заказ отклонён", cancelled:"Заказ отменён"}, errors:{noTakeaway:"Заказ с собой сейчас недоступен.", noDineIn:"Заказ в зале недоступен: отсканируйте QR-код столика.", offline:"Проверьте соединение и попробуйте снова. Заказ не отправлен.", generic:"Что-то пошло не так. Попробуйте снова.", rateLimited:"Слишком много попыток. Попробуйте позже.", phone:"Неверный номер телефона.", name:"Введите ваше имя.", pickup:"Неверное время получения.", unavailable:"Некоторых блюд больше нет. Корзина обновлена.", paused:"Приём заказов приостановлен.", closed:"Приём заказов закрыт.", "invalid_table":"Столик не распознан. Отсканируйте QR-код снова.", amount:"Сумма слишком велика.", lines:"Некорректная корзина."}},
  },
};

/** Black or white text, whichever reads better on `hex` (WCAG relative luminance). */
export function readableOn(hex: string): "#ffffff" | "#111827" {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return (1.05 / (lum + 0.05)) >= ((lum + 0.05) / 0.05) ? "#ffffff" : "#111827";
}

/* -------------------------------------------------------------------------- */
/* Item options, allergens and suggested add-ons (public menu)                 */
/* -------------------------------------------------------------------------- */

export type OptionsDict = {
  /** "{price}" placeholder: lowest price when options change it. */
  from: string;
  allergens: string;
  allergenLegend: string;
  allergenNote: string;
  allergenNames: Record<MenuAllergen, string>;
  choose: string;
  required: string;
  optional: string;
  /** {n} */
  chooseExactly: string;
  /** {max} */
  chooseUpTo: string;
  /** {min} {max} */
  chooseBetween: string;
  soldOut: string;
  /** {total} */
  addWithTotal: string;
  /** {count} */
  inCart: string;
  optionsChanged: string;
  suggestTitle: string;
  /** {name} */
  suggestAdd: string;
  dismiss: string;
};

export const MENU_OPTIONS_DICT: Record<MenuLocale, OptionsDict> = {
  fr: {
    from: "dès {price}", allergens: "Allergènes", allergenLegend: "Allergènes (règlement UE 14)",
    allergenNote: "En cas d'allergie ou d'intolérance, demandez conseil à notre équipe.",
    allergenNames: { gluten: "Gluten", crustaceans: "Crustacés", eggs: "Œufs", fish: "Poisson", peanuts: "Arachides", soy: "Soja", milk: "Lait", nuts: "Fruits à coque", celery: "Céleri", mustard: "Moutarde", sesame: "Sésame", sulphites: "Sulfites", lupin: "Lupin", molluscs: "Mollusques" },
    choose: "Choisir", required: "Obligatoire", optional: "Facultatif", chooseExactly: "Choisissez {n}", chooseUpTo: "Jusqu'à {max}", chooseBetween: "Choisissez de {min} à {max}",
    soldOut: "Épuisé", addWithTotal: "Ajouter · {total}", inCart: "{count} dans le panier",
    optionsChanged: "Certaines options ont changé : choisissez-les à nouveau.",
    suggestTitle: "Souvent commandé avec", suggestAdd: "Ajouter {name}", dismiss: "Non merci",
  },
  ar: {
    from: "ابتداءً من {price}", allergens: "مسببات الحساسية", allergenLegend: "مسببات الحساسية (القائمة الأوروبية 14)",
    allergenNote: "في حال وجود حساسية أو عدم تحمّل، اطلب النصيحة من فريقنا.",
    allergenNames: { gluten: "غلوتين", crustaceans: "قشريات", eggs: "بيض", fish: "سمك", peanuts: "فول سوداني", soy: "صويا", milk: "حليب", nuts: "مكسرات", celery: "كرفس", mustard: "خردل", sesame: "سمسم", sulphites: "كبريتيت", lupin: "ترمس", molluscs: "رخويات" },
    choose: "اختر", required: "إجباري", optional: "اختياري", chooseExactly: "اختر {n}", chooseUpTo: "حتى {max}", chooseBetween: "اختر من {min} إلى {max}",
    soldOut: "نفد", addWithTotal: "أضف · {total}", inCart: "{count} في السلة",
    optionsChanged: "تغيّرت بعض الاختيارات: يرجى اختيارها من جديد.",
    suggestTitle: "يُطلب غالبًا مع", suggestAdd: "أضف {name}", dismiss: "لا، شكرًا",
  },
  en: {
    from: "from {price}", allergens: "Allergens", allergenLegend: "Allergens (EU 14)",
    allergenNote: "If you have an allergy or intolerance, please ask our team.",
    allergenNames: { gluten: "Gluten", crustaceans: "Crustaceans", eggs: "Eggs", fish: "Fish", peanuts: "Peanuts", soy: "Soy", milk: "Milk", nuts: "Tree nuts", celery: "Celery", mustard: "Mustard", sesame: "Sesame", sulphites: "Sulphites", lupin: "Lupin", molluscs: "Molluscs" },
    choose: "Choose", required: "Required", optional: "Optional", chooseExactly: "Choose {n}", chooseUpTo: "Up to {max}", chooseBetween: "Choose {min} to {max}",
    soldOut: "Sold out", addWithTotal: "Add · {total}", inCart: "{count} in cart",
    optionsChanged: "Some options changed: please choose them again.",
    suggestTitle: "Often ordered with", suggestAdd: "Add {name}", dismiss: "No thanks",
  },
  de: {
    from: "ab {price}", allergens: "Allergene", allergenLegend: "Allergene (EU 14)",
    allergenNote: "Bei Allergien oder Unverträglichkeiten fragen Sie bitte unser Team.",
    allergenNames: { gluten: "Gluten", crustaceans: "Krebstiere", eggs: "Eier", fish: "Fisch", peanuts: "Erdnüsse", soy: "Soja", milk: "Milch", nuts: "Schalenfrüchte", celery: "Sellerie", mustard: "Senf", sesame: "Sesam", sulphites: "Sulfite", lupin: "Lupinen", molluscs: "Weichtiere" },
    choose: "Auswählen", required: "Pflicht", optional: "Optional", chooseExactly: "Wählen Sie {n}", chooseUpTo: "Bis zu {max}", chooseBetween: "Wählen Sie {min} bis {max}",
    soldOut: "Ausverkauft", addWithTotal: "Hinzufügen · {total}", inCart: "{count} im Warenkorb",
    optionsChanged: "Einige Optionen haben sich geändert: Bitte erneut auswählen.",
    suggestTitle: "Oft zusammen bestellt", suggestAdd: "{name} hinzufügen", dismiss: "Nein danke",
  },
  it: {
    from: "da {price}", allergens: "Allergeni", allergenLegend: "Allergeni (UE 14)",
    allergenNote: "In caso di allergie o intolleranze, chieda al nostro staff.",
    allergenNames: { gluten: "Glutine", crustaceans: "Crostacei", eggs: "Uova", fish: "Pesce", peanuts: "Arachidi", soy: "Soia", milk: "Latte", nuts: "Frutta a guscio", celery: "Sedano", mustard: "Senape", sesame: "Sesamo", sulphites: "Solfiti", lupin: "Lupini", molluscs: "Molluschi" },
    choose: "Scegli", required: "Obbligatorio", optional: "Facoltativo", chooseExactly: "Scegli {n}", chooseUpTo: "Fino a {max}", chooseBetween: "Scegli da {min} a {max}",
    soldOut: "Esaurito", addWithTotal: "Aggiungi · {total}", inCart: "{count} nel carrello",
    optionsChanged: "Alcune opzioni sono cambiate: sceglile di nuovo.",
    suggestTitle: "Spesso ordinato con", suggestAdd: "Aggiungi {name}", dismiss: "No, grazie",
  },
  ru: {
    from: "от {price}", allergens: "Аллергены", allergenLegend: "Аллергены (14 по нормам ЕС)",
    allergenNote: "При аллергии или непереносимости обратитесь к нашему персоналу.",
    allergenNames: { gluten: "Глютен", crustaceans: "Ракообразные", eggs: "Яйца", fish: "Рыба", peanuts: "Арахис", soy: "Соя", milk: "Молоко", nuts: "Орехи", celery: "Сельдерей", mustard: "Горчица", sesame: "Кунжут", sulphites: "Сульфиты", lupin: "Люпин", molluscs: "Моллюски" },
    choose: "Выбрать", required: "Обязательно", optional: "По желанию", chooseExactly: "Выберите {n}", chooseUpTo: "До {max}", chooseBetween: "Выберите от {min} до {max}",
    soldOut: "Нет в наличии", addWithTotal: "Добавить · {total}", inCart: "{count} в корзине",
    optionsChanged: "Некоторые опции изменились: выберите их снова.",
    suggestTitle: "Часто заказывают вместе", suggestAdd: "Добавить {name}", dismiss: "Нет, спасибо",
  },
};
