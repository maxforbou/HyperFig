(() => {
  const { getPattern } = GTRI;
  function exactPiFraction(v, maxDenominator = 24) {
    if (!Number.isFinite(v)) return null;
    const ratio = v / Math.PI,
      gcd = (a, b) => (b ? gcd(b, a % b) : a);
    for (let d = 1; d <= maxDenominator; d++) {
      const n = Math.round(ratio * d);
      if (Math.abs(ratio - n / d) < 1e-9) {
        const g = gcd(Math.abs(n), d);
        return { n: n / g, d: d / g };
      }
    }
    return null;
  }
  function formatPiFraction(v, tex = false, maxDenominator = 24) {
    const exact = exactPiFraction(v, maxDenominator);
    if (!exact) return null;
    const { n, d } = exact;
    if (n === 0) return '0';
    const plain = n === 1 ? 'π' : n === -1 ? '-π' : n + 'π';
    if (d === 1) return plain;
    if (!tex) return plain + '/' + d;
    const numerator = n === 1 ? '\\pi' : n === -1 ? '-\\pi' : n + '\\pi';
    return `\\frac{${numerator}}{${d}}`;
  }
  function serializeState(state) {
    return JSON.stringify(
      {
        version: 2,
        pattern: state.pattern,
        pagePattern: state.pagePattern,
        ideal: state.ideal || [],
        crossed: !!state.crossed,
        given: state.given,
      },
      null,
      2
    );
  }
  const LEGACY_PATTERN_NAMES = {
    VVV: 'III',
    VVI: 'IIA',
    VII: 'IAA',
    III: 'AAA',
    VVU: 'IIU',
    VIU: 'IAU',
    IIU: 'AAU',
    VUU: 'IUU',
    IUU: 'AUU',
    UUU: 'UUU',
  };
  function parseState(json) {
    const s = JSON.parse(json);
    if (
      ![1, 2].includes(s.version) ||
      (!getPattern(s.pattern) && !LEGACY_PATTERN_NAMES[s.pattern]) ||
      !Array.isArray(s.given)
    )
      throw Error('Invalid generalized-triangle state');
    if (s.version === 2) return s;
    if (s.pagePattern || s.ideal) return s;
    const renamed = LEGACY_PATTERN_NAMES[s.pattern];
    if (!renamed || renamed === s.pattern) return s;
    if (s.pattern.startsWith('V')) return { ...s, pattern: renamed, legacyPattern: s.pattern };
    const idealData =
      (s.pattern === 'III' && s.given.slice(0, 3).every((v) => !v || Number(v) === 0)) ||
      (s.pattern === 'IIU' && s.given.slice(0, 2).every((v) => !v || Number(v) === 0)) ||
      (s.pattern === 'IUU' && (!s.given[0] || Number(s.given[0]) === 0));
    return idealData ? { ...s, pattern: renamed, legacyPattern: s.pattern } : s;
  }
  Object.assign(GTRI, { exactPiFraction, formatPiFraction, serializeState, parseState });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GTRI;
// ==== END GTRI ENGINE ====
