// Works out which range an amount falls in. Small models get this wrong, and it is only arithmetic.

const UNITS = { crore: 1e7, crores: 1e7, cr: 1e7, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, thousand: 1e3, k: 1e3, million: 1e6, mn: 1e6, billion: 1e9, bn: 1e9 };
const NUMBER = /(₹|\brs\.?|\binr|\$|€|£)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|thousand|k|million|mn|billion|bn)?(?![\p{L}\d])/giu;

function numbers(s) {
  const found = [...s.matchAll(NUMBER)].map((m) => ({
    value: Number(m[2].replace(/,/g, '')), unit: UNITS[m[3]?.toLowerCase()], money: !!m[1], at: m.index,
  }));
  return found;
}

/** Amounts of money a person mentioned. Plain small numbers ("2 shops") do not count. */
export function amountsIn(s) {
  return numbers(s).filter((n) => n.unit || n.money || n.value >= 10000).map((n) => n.value * (n.unit ?? 1));
}

/** "more than 1.5 Cr to 50 Cr" becomes { above: 15000000, upTo: 500000000 }. Null when it is not a range. */
export function rangeOf(option) {
  const s = option.toLowerCase();
  const found = numbers(s).filter((n) => n.unit || n.money || n.value >= 1000 || /\d\s*(-|–|to)\s*\d/.test(s));
  if (!found.length || found.length > 2) return null;
  const last = found.at(-1);
  const amount = (n) => n.value * (n.unit ?? last.unit ?? 1); // "10 to 20 lakh"
  if (found.length === 2) return { above: amount(found[0]), upTo: amount(found[1]) };
  if (/up ?to|below|under|less than|at most|not exceeding|within/.test(s)) return { above: -1, upTo: amount(last) };
  if (/more than|above|over|exceed|at least|greater than/.test(s)) return { above: amount(last), upTo: Infinity };
  return null;
}

/**
 * Narrows a list of ranges to the one that fits what the person said.
 * Returns the options unchanged when they are not ranges, and none when no usable amount was given.
 */
export function narrow(options, label, said) {
  const ranges = options.map(rangeOf);
  if (options.length < 2 || ranges.some((r) => !r)) return options;
  // A monthly figure must not be compared with a yearly range.
  const yearly = /annual|year/i.test(`${label} ${options.join(' ')}`);
  if (yearly && /month|week|daily|per day|a day/i.test(said)) return [];
  const amounts = [...new Set(amountsIn(said))];
  if (amounts.length !== 1) return [];
  return options.filter((_, i) => amounts[0] > ranges[i].above && amounts[0] <= ranges[i].upTo);
}
