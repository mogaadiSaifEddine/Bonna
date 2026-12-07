import boxSet from "@/assets/landing/box-set.webp";
import businessCard from "@/assets/landing/business-card.webp";
import framedMenu from "@/assets/landing/framed-menu.webp";
import nfcCoaster from "@/assets/landing/nfc-coaster.webp";
import nfcStand from "@/assets/landing/nfc-stand.webp";
import stickers from "@/assets/landing/stickers.webp";
import tableSet from "@/assets/landing/table-set.webp";
import tableTent from "@/assets/landing/table-tent.webp";
import reviewCardGreen from "@/assets/landing/review-card-green.webp";
import reviewHexagon from "@/assets/landing/review-hexagon.webp";
import reviewTentOrange from "@/assets/landing/review-tent-orange.webp";
import reviewTileBlue from "@/assets/landing/review-tile-blue.webp";
import type { Locale } from "@/i18n/routing";
import type { LandingSlug } from "./landing-content";

type Alt = Record<Locale, string>;
const IMG = {
  boxSet: { src: boxSet, alt: { fr: "Coffret Bonna : menu, présentoirs, sticker NFC et carte de visite", ar: "علبة بونّا: قائمة وحوامل وملصق NFC وبطاقة زيارة", en: "Bonna box set: menu, stands, NFC sticker and business card" } },
  businessCard: { src: businessCard, alt: { fr: "Carte de visite avec QR code", ar: "بطاقة زيارة برمز QR", en: "Business card with a QR code" } },
  framedMenu: { src: framedMenu, alt: { fr: "Présentoir de table avec QR code vers la carte", ar: "حامل طاولة برمز QR يفتح القائمة", en: "Table stand with a QR code to the menu" } },
  nfcCoaster: { src: nfcCoaster, alt: { fr: "Sticker rond NFC « Touchez · Scannez » sur une table", ar: "ملصق NFC دائري على طاولة", en: "Round NFC sticker on a café table" } },
  nfcStand: { src: nfcStand, alt: { fr: "Présentoir NFC et QR code : un client approche son téléphone pour laisser un avis", ar: "حامل NFC ورمز QR: زبون يقرّب هاتفه لترك تقييم", en: "NFC and QR stand: a guest taps their phone to leave a review" } },
  stickers: { src: stickers, alt: { fr: "Stickers QR code rond et rectangulaire pour la carte", ar: "ملصقات QR دائرية ومستطيلة للقائمة", en: "Round and rectangular QR stickers for the menu" } },
  tableSet: { src: tableSet, alt: { fr: "Menu imprimé, présentoirs, stickers et cartes de visite sur une table", ar: "قائمة مطبوعة وحوامل وملصقات وبطاقات على طاولة", en: "Printed menu, stands, stickers and business cards on a table" } },
  tableTent: { src: tableTent, alt: { fr: "Chevalet de table « La carte » avec QR code en français et arabe", ar: "حامل طاولة «القائمة» برمز QR بالفرنسية والعربية", en: "Table tent “La carte” with a QR code in French and Arabic" } },
  reviewCardGreen: { src: reviewCardGreen, alt: { fr: "Carte NFC verte « Merci pour votre visite » tendue avec l’addition", ar: "بطاقة NFC خضراء «شكرا لزيارتكم» تُقدَّم مع الفاتورة", en: "Green NFC card “Thank you for your visit” handed over with the bill" } },
  reviewTileBlue: { src: reviewTileBlue, alt: { fr: "Plaque « Votre avis » aux couleurs de Sidi Bou Saïd avec QR code", ar: "لوحة «رأيكم يهمّنا» بألوان سيدي بوسعيد مع رمز QR", en: "“Votre avis” tile in Sidi Bou Said blue with a QR code" } },
  reviewTentOrange: { src: reviewTentOrange, alt: { fr: "Chevalet « Vous avez aimé ? » avec QR code, FR et AR", ar: "حامل «هل أعجبكم؟» برمز QR بالفرنسية والعربية", en: "“Vous avez aimé ?” table tent with a QR code, French and Arabic" } },
  reviewHexagon: { src: reviewHexagon, alt: { fr: "Support NFC hexagonal noir et or « Notez-nous »", ar: "دعامة NFC سداسية سوداء وذهبية «قيّمونا»", en: "Black and gold hexagonal NFC piece “Notez-nous”" } },
} satisfies Record<string, { src: typeof boxSet; alt: Alt }>;

export const LANDING_IMAGES: Record<LandingSlug, { hero: (typeof IMG)[keyof typeof IMG]; gallery: (typeof IMG)[keyof typeof IMG][] }> = {
  "menu-digital-qr": { hero: IMG.tableTent, gallery: [IMG.framedMenu, IMG.nfcCoaster] },
  "impression-menus-cartes": { hero: IMG.tableSet, gallery: [IMG.businessCard, IMG.boxSet] },
  "nfc-avis-google": { hero: IMG.nfcStand, gallery: [IMG.reviewCardGreen, IMG.reviewTileBlue, IMG.reviewTentOrange, IMG.reviewHexagon] },
  "qr-code-dynamique": { hero: IMG.stickers, gallery: [IMG.tableTent, IMG.nfcCoaster] },
};

/** Home page mosaic: one photo per landing page, the first one large. */
export const SHOWCASE: { slug: LandingSlug; image: (typeof IMG)[keyof typeof IMG] }[] = [
  { slug: "impression-menus-cartes", image: IMG.boxSet },
  { slug: "menu-digital-qr", image: IMG.tableTent },
  { slug: "nfc-avis-google", image: IMG.nfcStand },
  { slug: "qr-code-dynamique", image: IMG.stickers },
];
