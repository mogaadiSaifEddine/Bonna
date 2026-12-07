export type TemplateView = {
  id: string;
  name: string;
  description: string | null;
  /** A user's own copy (editable) rather than a predefined one. */
  owned: boolean;
  /** May be renamed / overwritten / deleted by the viewer. */
  manage: boolean;
  count?: { categories: number; items: number };
};
