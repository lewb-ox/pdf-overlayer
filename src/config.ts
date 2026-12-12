/**
 * Organisation settings for a private deployment.
 *
 * DEFAULT_SYMBOL_PACK_URL: where the organisation's licensed symbol pack (.symbols.json) is served.
 * When set, the Symbol library loads it automatically (and picks up updates), so nobody has to find
 * and load the file themselves. Leave it empty on public hosting: the licensed pack must not be
 * published. Set it here once the app is on the company cloud, for example '/symbols/j-std-710.symbols.json',
 * or at build time with VITE_DEFAULT_SYMBOL_PACK_URL.
 */
export const DEFAULT_SYMBOL_PACK_URL: string = import.meta.env.VITE_DEFAULT_SYMBOL_PACK_URL || '';
