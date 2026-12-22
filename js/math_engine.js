// 중1 '문자와 식' 연산 및 위첨자(x², x²y, x¹⁰) 정규화 엔진 (-1 상수 곱셈·덧셈·분배법칙 지원)
window.MathEngine = (function () {
  const SUP_TO_DIGIT = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9" };
  const DIGIT_TO_SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };

  function toSuperscript(num) {
    return String(num).split("").map((ch) => DIGIT_TO_SUP[ch] || ch).join("");
  }

  // 위첨자 연속 문자열을 "^숫자" 형태로 변환 (예: "x²y" -> "x^2y", "x¹⁰" -> "x^10")
  function fromSuperscript(str) {
    return str.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => "^" + m.split("").map((ch) => SUP_TO_DIGIT[ch] || ch).join(""));
  }

  function parseMonomial(str) {
    const clean = fromSuperscript(str.replace(/\s+/g, ""));
    if (!clean) return null;
    if (/^[+-]?\d+$/.test(clean)) return { coef: parseInt(clean, 10), vars: {} };

    const match = clean.match(/^([+-]?\d*)(.*)$/);
    if (!match) return null;
    const coefStr = match[1];
    const rest = match[2];
    if (!rest) return null;

    let coef = 1;
    if (coefStr === "-") coef = -1;
    else if (coefStr !== "" && coefStr !== "+") coef = parseInt(coefStr, 10);

    const vars = {};
    const varRegex = /([a-z])(?:\^(\d+))?/g;
    let m;
    let consumed = 0;
    while ((m = varRegex.exec(rest)) !== null) {
      if (m.index !== consumed) return null;
      const v = m[1];
      const p = m[2] ? parseInt(m[2], 10) : 1;
      vars[v] = (vars[v] || 0) + p;
      consumed += m[0].length;
    }
    if (consumed !== rest.length) return null;
    return { coef, vars };
  }

  function parsePolynomial(str) {
    const clean = str.replace(/\s+/g, "");
    if (!clean) return null;
    const normalized = clean.replace(/-/g, "+-");
    const rawTerms = normalized.split("+").filter((t) => t.length > 0);
    if (rawTerms.length === 0) return null;

    const terms = [];
    for (let i = 0; i < rawTerms.length; i++) {
      const mono = parseMonomial(rawTerms[i]);
      if (!mono) return null;
      terms.push(mono);
    }
    return terms;
  }

  function varSignature(vars) {
    return Object.keys(vars)
      .filter((k) => vars[k] > 0)
      .sort()
      .map((k) => (vars[k] === 1 ? k : `${k}${toSuperscript(vars[k])}`))
      .join("");
  }

  function totalDegree(vars) {
    return Object.values(vars).reduce((acc, v) => acc + v, 0);
  }

  function formatMonomial(term) {
    if (!term || term.coef === 0) return "0";
    const sig = varSignature(term.vars);
    if (!sig) return String(term.coef);
    if (term.coef === 1) return sig;
    if (term.coef === -1) return `-${sig}`;
    return `${term.coef}${sig}`;
  }

  function simplifyTerms(terms) {
    const map = {};
    terms.forEach((t) => {
      const sig = varSignature(t.vars);
      if (!map[sig]) map[sig] = { coef: 0, vars: { ...t.vars } };
      map[sig].coef += t.coef;
    });

    const nonZero = Object.values(map).filter((t) => t.coef !== 0);
    if (nonZero.length === 0) return "0";

    nonZero.sort((a, b) => {
      const da = totalDegree(a.vars);
      const db = totalDegree(b.vars);
      if (da !== db) return db - da;
      return varSignature(a.vars).localeCompare(varSignature(b.vars));
    });

    let out = formatMonomial(nonZero[0]);
    for (let i = 1; i < nonZero.length; i++) {
      const c = nonZero[i].coef;
      const absStr = formatMonomial({ coef: Math.abs(c), vars: nonZero[i].vars });
      out += c >= 0 ? ` + ${absStr}` : ` - ${absStr}`;
    }
    return out;
  }

  function combineAdd(strA, strB) {
    const pA = parsePolynomial(strA);
    const pB = parsePolynomial(strB);
    if (!pA || !pB) return { ok: false, error: "올바른 항이나 식을 선택하세요." };

    const formula = simplifyTerms([...pA, ...pB]);
    const hasLikeTerm = pA.some((ta) => pB.some((tb) => varSignature(ta.vars) === varSignature(tb.vars)));
    const fmtB = strB.trim().startsWith("-") ? `(${strB})` : strB;
    return {
      ok: true,
      formula,
      note: hasLikeTerm ? `동류항 계수 정리 (${strA} + ${fmtB}) → ${formula}` : `서로 다른 항 결합 (${strA} + ${fmtB}) → ${formula}`,
    };
  }

  function combineMul(strA, strB) {
    const pA = parsePolynomial(strA);
    const pB = parsePolynomial(strB);
    if (!pA || !pB) return { ok: false, error: "곱셈할 수 있는 항을 선택하세요." };
    if (pA.length > 1 && pB.length > 1) return { ok: false, error: "다항식끼리의 곱셈은 중1 범위를 벗어납니다." };

    if (pA.length > 1 || pB.length > 1) {
      const mono = pA.length === 1 ? pA[0] : pB[0];
      const monoStr = formatMonomial(mono);
      const poly = pA.length > 1 ? pA : pB;
      const polyStr = pA.length > 1 ? strA : strB;
      if (totalDegree(mono.vars) > 0) return { ok: false, error: "중1 과정에서는 (수) × (다항식) 분배법칙만 가능합니다." };
      const distTerms = poly.map((t) => ({ coef: mono.coef * t.coef, vars: { ...t.vars } }));
      const formula = simplifyTerms(distTerms);
      return { ok: true, formula, note: `분배법칙 적용: ${monoStr}(${polyStr}) → ${formula}` };
    }

    const tA = pA[0];
    const tB = pB[0];
    const coef = tA.coef * tB.coef;
    const vars = { ...tA.vars };
    Object.keys(tB.vars).forEach((k) => { vars[k] = (vars[k] || 0) + tB.vars[k]; });
    const formula = formatMonomial({ coef, vars });

    const isMinusOneMul =
      (tA.coef === -1 && totalDegree(tA.vars) === 0 && totalDegree(tB.vars) > 0) ||
      (tB.coef === -1 && totalDegree(tB.vars) === 0 && totalDegree(tA.vars) > 0);
    const note = isMinusOneMul
      ? `-1 곱셈: 1 생략 및 부호 반전 → ${formula}`
      : `곱셈 기호 생략/거듭제곱 정리 → ${formula}`;
    return { ok: true, formula, note };
  }

  function normalizeFormula(str) {
    const p = parsePolynomial(str);
    if (p) return simplifyTerms(p).replace(/\s+/g, "");
    return fromSuperscript(str.replace(/\s+/g, ""));
  }

  return { combineAdd, combineMul, normalizeFormula };
})();
