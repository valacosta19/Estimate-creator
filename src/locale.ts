import type { Language } from '../shared/domain';

export const languageLocale = (language: Language) => language === 'es' ? 'es-US' : 'en-US';
export const formatLongDate = (value: Date | string, language: Language) => new Intl.DateTimeFormat(languageLocale(language), { weekday:'long', month:'long', day:'numeric' }).format(typeof value === 'string' ? new Date(`${value}T12:00:00`) : value);
export const formatDay = (value: string, language: Language) => new Intl.DateTimeFormat(languageLocale(language), { day:'2-digit' }).format(new Date(`${value}T12:00:00`));
export const formatMonth = (value: string, language: Language) => new Intl.DateTimeFormat(languageLocale(language), { month:'short' }).format(new Date(`${value}T12:00:00`)).toUpperCase();
export const formatShortDate = (value: string, language: Language) => new Intl.DateTimeFormat(languageLocale(language)).format(new Date(value));
export const formatMoney = (value: number, language: Language) => new Intl.NumberFormat(languageLocale(language), { style:'currency', currency:'USD' }).format(value);
