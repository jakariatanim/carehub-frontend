import { zakariaBn, zakariaEn } from './zakaria';
import { sagorBn, sagorEn } from './sagor';

export type Lang = 'bn' | 'en';

export const messages = {
  bn: { ...zakariaBn, ...sagorBn },
  en: { ...zakariaEn, ...sagorEn },
} as const;

export type MessageKey = keyof typeof messages.bn;

export function t(lang: Lang, key: MessageKey): string {
  return messages[lang][key];
}
