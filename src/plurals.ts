/** Counts with their own singular: `t()` has no plural rules, and most languages
 * need a different word for exactly one («1 account», not «1 accounts»). */
import { t } from './i18n';

export const accountCount = (n: number) => (n === 1 ? t('1 account') : t('{n} account', { n }));

export const deleteGroupLabel = (n: number) =>
  n === 1 ? t('Elimina il gruppo (1 account)') : t('Elimina il gruppo ({n} account)', { n });
