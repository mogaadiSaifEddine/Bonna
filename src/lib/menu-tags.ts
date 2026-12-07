export const MENU_TAGS = ["spicy", "vegetarian", "vegan", "gluten_free", "new", "chef", "halal"] as const;
export type MenuTag = (typeof MENU_TAGS)[number];
