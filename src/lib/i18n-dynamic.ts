/** For keys computed at runtime (error codes, statuses): loosens next-intl's strict key typing. */
export type LooseT = {
  (key: string, values?: Record<string, string | number | Date>): string;
  has: (key: string) => boolean;
};
export const loose = (t: unknown) => t as LooseT;
