import type { MenuLocale } from "@/i18n/routing";
import type { MENU_TAGS } from "@/lib/menu-tags";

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
