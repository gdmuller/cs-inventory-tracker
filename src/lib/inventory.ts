const categoryRules: [string, RegExp][] = [
  ['Adesivos', /^(sticker|adesivo)\s*\|/i],
  ['Grafites', /^(sealed graffiti|graffiti|grafite selado|grafite)\s*\|/i],
  ['Pingentes', /^(charm|pingente)\s*\|/i],
  ['Patches', /^(patch|emblema)\s*\|/i],
  ['Kits de música', /^(?:(?:stattrak™?|kit de música)\s+)?music kit\s*\||^kit de música\s*\|/i],
  ['Cápsulas', /\b(capsule|cápsula)\b/i],
  ['Souvenir', /souvenir package|pacote de lembrança/i],
  [
    'Luvas',
    /^(?:★\s*)?(?:bloodhound gloves|broken fang gloves|driver gloves|hand wraps|hydra gloves|moto gloves|specialist gloves|sport gloves)\s*\|/i,
  ],
  ['Facas', /^★/],
  ['Caixas', /(?:\bcase|\bbox|\bcrate|^caixa\b|\bcaixa)\b(?!\s*key)/i],
  ['Chaves', /\bkey$|^chave\b/i],
  [
    'Agentes',
    /\|\s*(?:fbi|sas|swat|gign|gsg 9|seal frogman|usaf tACP|kSK|nswc seal|phoenix|elite crew|guerrilla warfare|professional|the professionals|balkan|sabRE|tACP|nzSAS|pirate|street soldier|wehrmacht)\s*$/i,
  ],
  [
    'Armas',
    /^(?:(?:stattrak™?|souvenir|lembrança)\s+)?(?:ak-47|aug|awp|cz75-auto|desert eagle|dual berettas|famas|five-seven|g3sg1|galil ar|glock-18|m249|m4a1-s|m4a4|mac-10|mag-7|mp5-sd|mp7|mp9|negev|nova|p2000|p250|p90|pp-bizon|r8 revolver|sawed-off|scar-20|sg 553|ssg 08|tec-9|ump-45|usp-s|xm1014|zeus x27)\s*\|/i,
  ],
  ['Passes', /\b(?:pass|passe)(?:\s|$)/i],
  ['Colecionáveis', /\b(?:pin|coin|medal|medalha)\b/i],
];
export const categoryFor = (name: string) =>
  categoryRules.find(([, rule]) => rule.test(name))?.[0] ?? 'Outros';

export type Theme = 'system' | 'light' | 'dark';
export type Item = { id: string; name: string; quantity: number; purchase: number };
export type Quote = { cents: number; at: number };
export type Inventory = { items: Item[]; quotes: Record<string, Quote>; theme: Theme };

export const storageKey = 'cs-inventory-tracker.v1';
export const getQuote = (state: Inventory, name: string) =>
  Object.hasOwn(state.quotes, name) ? state.quotes[name] : undefined;

export function loadInventory(): Inventory {
  const defaults: Inventory = { items: [], quotes: {}, theme: 'system' };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(storageKey) ?? 'null') };
  } catch {
    return defaults;
  }
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});
export const formatMoney = (cents: number) => money.format(cents / 100);
export const formatPercent = (ratio: number) => percent.format(ratio);
export const formatCount = new Intl.NumberFormat('pt-BR').format;
export const formatTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
}).format;
export const tone = (value: number) =>
  value > 0 ? 'text-positive' : value < 0 ? 'text-negative' : '';
