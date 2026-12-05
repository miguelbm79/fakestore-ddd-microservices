import { useI18n } from 'vue-i18n';

import type { Money } from '@/api/types';
import { FORMAT_LOCALES, type Locale } from '@/i18n';

const CENTS_PER_UNIT = 100;

export interface Formatters {
  /** "$109.95" in English, "US$ 109,95" in Spanish (Colombia). */
  readonly money: (money: Money) => string;
  readonly amount: (amount: number, currency?: string) => string;
  readonly date: (iso: string) => string;
}

export function useFormat(): Formatters {
  const { locale } = useI18n();
  const tag = (): string => FORMAT_LOCALES[locale.value as Locale];

  const amount = (value: number, currency = 'USD'): string =>
    new Intl.NumberFormat(tag(), { style: 'currency', currency }).format(value);

  return {
    amount,
    // Integer cents avoid floating point drift (ADR 0009); divide only to display.
    money: (money) => amount(money.amountInCents / CENTS_PER_UNIT, money.currency),
    date: (iso) =>
      new Intl.DateTimeFormat(tag(), { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(iso),
      ),
  };
}
