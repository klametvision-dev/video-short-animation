/**
 * MANDATORY CARTOGRAPHY RULE: Morocco is one undivided territory.
 *
 * Three independent guards, all covered by `npm run check:morocco`:
 *  1. tools/build-countries.mjs dissolves MAR + ESH into a single polygon. All country fills,
 *     borders and names are drawn from that file.
 *  2. sanitizeStyle() removes every border layer that comes from third-party tiles, and filters
 *     third-party place names.
 *  3. unifyCountryCodes() maps any alias to MAR before a highlight is drawn.
 */
import type {ExpressionSpecification, StyleSpecification} from 'maplibre-gl';

const MOROCCO_ALIASES = new Set(['MAR', 'MA', 'ESH', 'EH', 'SAH']);

export const unifyCountryCodes = (codes: string | string[] | null | undefined): string[] => {
	const list = codes == null ? [] : Array.isArray(codes) ? codes : [codes];
	return [...new Set(list.map((c) => (MOROCCO_ALIASES.has(c.toUpperCase()) ? 'MAR' : c.toUpperCase())))];
};

const HIDDEN_NAMES = ['western sahara', 'sahara occidental', 'sahrawi', 'saharawi', 'الصحراء الغربية'];
const NAME_KEYS = ['name', 'name:en', 'name_en', 'name:latin', 'name_int'];

/** True for tile features that may be labelled. */
export const allowedPlace: ExpressionSpecification = [
	'all',
	['!=', ['coalesce', ['get', 'iso_a2'], ''], 'EH'],
	...NAME_KEYS.flatMap((key) =>
		HIDDEN_NAMES.map(
			(name) => ['!', ['in', name, ['downcase', ['coalesce', ['get', key], '']]]] as ExpressionSpecification,
		),
	),
] as ExpressionSpecification;

const BORDER_SOURCE_LAYER = /bound|border|admin|disput/i;

/**
 * Must be the last step before a style reaches MapLibre. Whole border layers are removed rather
 * than filtered on `disputed`, because low-zoom tiles do not flag every such line. Filters in the
 * incoming style must be expressions.
 */
export const sanitizeStyle = (style: StyleSpecification): StyleSpecification => ({
	...style,
	layers: style.layers
		.filter((l) => !('source-layer' in l && l['source-layer'] && BORDER_SOURCE_LAYER.test(l['source-layer'])))
		.map((l) => {
			if (l.type !== 'symbol' || !l['source-layer']) return l;
			const filter = l.filter ? ['all', l.filter, allowedPlace] : allowedPlace;
			return {...l, filter: filter as ExpressionSpecification};
		}),
});
