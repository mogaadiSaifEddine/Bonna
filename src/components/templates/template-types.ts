export type TemplateView = {
  id: string;
  name: string;
  description: string | null;
  /** A user's own copy (editable) rather than a predefined one. */
  owned: boolean;
  /** May be renamed / overwritten / deleted by the viewer. */
  manage: boolean;
  /** All localized names (for the editor). */
  names: Record<string, string>;
  /** Content of qr / link / nfc templates. */
  data?: Record<string, unknown>;
  count?: { categories: number; items: number };
};
