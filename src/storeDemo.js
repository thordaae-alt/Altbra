// Prøveversjonen: ingen ekte kjøp.
import { api } from './api';
export const SKU = { month: 'no.altbra.maaned', year: 'no.altbra.aar', flere: 'no.altbra.flere' };
export const products = async () => ({ month: '19 kr', year: '199 kr', flere: '39 kr', trial: true });
export const buy = async (sku) => { await new Promise((r) => setTimeout(r, 500)); await api.sendPurchases([sku]); return 'ok'; };
export const restore = async () => 0;
export const sync = async () => {};
export const manage = async () => {};
