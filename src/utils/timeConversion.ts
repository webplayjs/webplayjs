const ZERO: number = 0;
const SIGN_LENGTH: number = 1;
const AMOUNT_INDEX: number = 1;
const UNIT_INDEX: number = 2;

const MILLISECONDS_PER_MILLISECOND: number = 1;
const MILLISECONDS_PER_SECOND: number = 1000;
const MILLISECONDS_PER_MINUTE: number = 60000;
const MILLISECONDS_PER_HOUR: number = 3600000;
const MILLISECONDS_PER_DAY: number = 86400000;
const MILLISECONDS_PER_WEEK: number = 604800000;

const ISO_DURATION_PREFIX: string = "P";
const ISO_TIME_SEPARATOR: string = "T";
const NEGATIVE_SIGN: string = "-";

const UNIT_MILLISECONDS: ReadonlyMap<string, number> = new Map<string, number>([
	["ms", MILLISECONDS_PER_MILLISECOND],
	["s", MILLISECONDS_PER_SECOND],
	["m", MILLISECONDS_PER_MINUTE],
	["h", MILLISECONDS_PER_HOUR],
	["d", MILLISECONDS_PER_DAY],
	["w", MILLISECONDS_PER_WEEK]
]);

const SIGN_PATTERN: RegExp = /^[+-]/;

const SECONDS_PATTERN: RegExp = /^\d+(?:\.\d+)?$/;

const CLOCK_PATTERN: RegExp = /^(?:(?<hours>\d+):)?(?<minutes>[0-5]\d):(?<seconds>[0-5]\d(?:\.\d+)?)$/;

const ISO_WEEK_PATTERN: RegExp = /^P(\d+)W$/;

const ISO_DURATION_PATTERN: RegExp =
	/^P(?:(?<days>\d+)D)?(?:T(?:(?<hours>\d+)H)?(?:(?<minutes>\d+)M)?(?:(?<seconds>\d+(?:\.\d+)?)S)?)?$/;

const UNIT_COMPONENT_PATTERN: RegExp = /(\d+(?:\.\d+)?|\.\d+)\s*([a-z]+)\s*/giy;

const parseUnitDuration = (value: string): number => {
	const registeredUnits: Set<string> = new Set<string>();

	let milliseconds: number = ZERO;
	let consumed: number = ZERO;

	for (const match of value.matchAll(UNIT_COMPONENT_PATTERN)) {
		const [fullMatch]: RegExpMatchArray = match;
		const amount: number = Number(match[AMOUNT_INDEX]);
		const unit: string = String(match[UNIT_INDEX]).toLowerCase();
		const multiplier: number | undefined = UNIT_MILLISECONDS.get(unit);

		if (multiplier === undefined || registeredUnits.has(unit)) {
			throw new RangeError("Invalid duration unit.");
		}

		registeredUnits.add(unit);

		milliseconds += amount * multiplier;
		consumed += fullMatch.length;
	}

	if (consumed === ZERO || consumed !== value.length) {
		throw new RangeError("Invalid time format.");
	}

	return milliseconds;
};

const parseIsoDuration = (value: string): number => {
	const weekMatch: RegExpExecArray | null = ISO_WEEK_PATTERN.exec(value);

	if (weekMatch !== null) {
		return Number(weekMatch[AMOUNT_INDEX]) * MILLISECONDS_PER_WEEK;
	}

	const groups: RegExpExecArray["groups"] = ISO_DURATION_PATTERN.exec(value)?.groups;

	if (groups === undefined || value === ISO_DURATION_PREFIX || value.endsWith(ISO_TIME_SEPARATOR)) {
		throw new RangeError("Invalid ISO duration.");
	}

	return (
		Number(groups["days"] ?? ZERO) * MILLISECONDS_PER_DAY +
		Number(groups["hours"] ?? ZERO) * MILLISECONDS_PER_HOUR +
		Number(groups["minutes"] ?? ZERO) * MILLISECONDS_PER_MINUTE +
		Number(groups["seconds"] ?? ZERO) * MILLISECONDS_PER_SECOND
	);
};

const parseMagnitude = (value: string): number => {
	if (SECONDS_PATTERN.test(value)) {
		return Number(value) * MILLISECONDS_PER_SECOND;
	}

	const groups: RegExpExecArray["groups"] = CLOCK_PATTERN.exec(value)?.groups;

	if (groups !== undefined) {
		return (
			Number(groups["hours"] ?? ZERO) * MILLISECONDS_PER_HOUR +
			Number(groups["minutes"]) * MILLISECONDS_PER_MINUTE +
			Number(groups["seconds"]) * MILLISECONDS_PER_SECOND
		);
	}

	if (value.startsWith(ISO_DURATION_PREFIX)) {
		return parseIsoDuration(value);
	}

	return parseUnitDuration(value);
};

const parseTimeString = (value: string): number => {
	const trimmed: string = value.trim();
	const unsigned: string = SIGN_PATTERN.test(trimmed) ? trimmed.slice(SIGN_LENGTH) : trimmed;
	const magnitude: number = parseMagnitude(unsigned);

	return trimmed.startsWith(NEGATIVE_SIGN) ? -magnitude : magnitude;
};

/**
 * Validates a time value already expressed in milliseconds.
 *
 * @param value - The temporal value to validate.
 * @returns The validated temporal value in milliseconds.
 * @throws {TypeError} If the value is not a number.
 * @throws {RangeError} If the value is not finite.
 */
export const normalizeMillis = (value: unknown): number => {
	if (typeof value !== "number") {
		throw new TypeError("Time must be a number.");
	}

	if (!Number.isFinite(value)) {
		throw new RangeError("Time must be finite.");
	}

	return value === ZERO ? ZERO : value;
};

/**
 * Converts a time value expressed in seconds or a supported textual format into milliseconds.
 *
 * @param value - The numeric or textual representation of time.
 * @returns The equivalent temporal value in milliseconds.
 * @throws {TypeError} If the value is neither a number nor a string.
 * @throws {RangeError} If the value is invalid or not finite.
 */
export const toMillis = (value: unknown): number => {
	if (typeof value === "number") {
		return normalizeMillis(value * MILLISECONDS_PER_SECOND);
	}

	if (typeof value === "string") {
		return normalizeMillis(parseTimeString(value));
	}

	throw new TypeError("Time must be a number or string.");
};

/**
 * Converts milliseconds into seconds.
 *
 * @param value - The temporal value in milliseconds.
 * @returns The equivalent temporal value in seconds.
 */
export const toSeconds = (value: number): number => value / MILLISECONDS_PER_SECOND;
