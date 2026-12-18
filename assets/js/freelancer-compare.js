/* 실속계산랩 · 프리랜서 / 기타소득 / 직장인 실수령 비교 계산기
 * 순수 바닐라 JS. 입력값은 브라우저 밖으로 나가지 않습니다.
 * 기준: 2026~2027년 공개 요율 (2026년 12월 기준) - 참고용 추정치
 */
(function () {
  'use strict';

  var fmt = window.SilSok.fmt;
  var won = window.SilSok.won;
  var parseNumber = window.SilSok.parseNumber;

  /* ---------- 요율 상수 (2026년 기준, 2027년 원천징수 2.2%) ---------- */
  var RATES = {
    withholding: {
      '2026': { total: 0.033, label: '3.3%', desc: '소득세 3% + 지방소득세 0.3%' },
      '2027': { total: 0.022, label: '2.2%', desc: '소득세 2% + 지방소득세 0.2%' }
    },
    npRegional: 0.095,        /* 국민연금 지역가입자 9.5% (2026년) */
    npEmployee: 0.0475,       /* 국민연금 직장 근로자 4.75% */
    npBaseMin: 410000,        /* 기준소득월액 하한 41만 원 (2026.7~2027.6) */
    npBaseMax: 6590000,       /* 기준소득월액 상한 659만 원 */
    health: 0.0719,           /* 건강보험료율 7.19% (2026년) */
    healthEmployee: 0.03595,  /* 직장 근로자 3.595% */
    ltcOfHealth: 0.1314,      /* 장기요양 = 건강보험료의 13.14% (0.9448% ÷ 7.19%) */
    employment: 0.009,        /* 고용보험 근로자 0.9% */
    otherExpenseRate: 0.6,    /* 기타소득 법정 필요경비 60% */
    otherWithholding: 0.088,  /* 기타소득 8.8% (소득세 8% + 지방소득세 0.8%) */
    otherSeparateLimit: 3000000, /* 연 기타소득금액 300만 원 */
    basicDeduction: 1500000,  /* 기본공제 1명당 150만 원 */
    standardTaxCredit: 70000, /* 표준세액공제 7만 원 */
    severance: 0.0833         /* 퇴직금 상당 월 8.33% */
  };

  /* 종합소득세 기본세율 (2026년 귀속, 8단계 초과누진) */
  var TAX_BRACKETS = [
    { upTo: 14000000, rate: 0.06, deduction: 0 },
    { upTo: 50000000, rate: 0.15, deduction: 1260000 },
    { upTo: 88000000, rate: 0.24, deduction: 5760000 },
    { upTo: 150000000, rate: 0.35, deduction: 15440000 },
    { upTo: 300000000, rate: 0.38, deduction: 19940000 },
    { upTo: 500000000, rate: 0.4, deduction: 25940000 },
    { upTo: 1000000000, rate: 0.42, deduction: 35940000 },
    { upTo: Infinity, rate: 0.45, deduction: 65940000 }
  ];

  function incomeTax(base) {
    if (base <= 0) return 0;
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      var b = TAX_BRACKETS[i];
      if (base <= b.upTo) return Math.max(0, base * b.rate - b.deduction);
    }
    return 0;
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  /* ---------- ① 프리랜서 (사업소득) ---------- */
  function calcFreelancer(gross, family, expenseRatePct, withholdingKey) {
    var wr = RATES.withholding[withholdingKey];
    var annual = gross * 12;
    var expenseRate = clamp(expenseRatePct, 0, 100) / 100;
    var businessIncome = annual * (1 - expenseRate);

    var npBase = 0, np = 0, hi = 0, ltc = 0;
    if (businessIncome > 0) {
      npBase = clamp(businessIncome / 12, RATES.npBaseMin, RATES.npBaseMax);
      np = npBase * RATES.npRegional;
      hi = (businessIncome / 12) * RATES.health;   /* 지역가입자 소득분 (재산보험료 미반영) */
      ltc = hi * RATES.ltcOfHealth;
    }
    var insurance = np + hi + ltc;

    var incomeDeduction = RATES.basicDeduction * family + np * 12; /* 기본공제 + 국민연금 보험료 공제 */
    var taxBase = Math.max(0, businessIncome - incomeDeduction);
    var calculated = incomeTax(taxBase);
    var taxCredit = calculated > 0 ? RATES.standardTaxCredit : 0;
    var nationalTax = Math.max(0, calculated - taxCredit);
    var localTax = nationalTax * 0.1;
    var totalTax = nationalTax + localTax;

    var prepaidAnnual = annual * wr.total;
    var settlement = totalTax - prepaidAnnual; /* + 추가 납부, - 환급 */
    var afterWithholding = gross - gross * wr.total;
    var realMonthly = gross - gross * wr.total - insurance - settlement / 12;

    return {
      gross: gross, annual: annual, businessIncome: businessIncome,
      npBase: npBase, np: np, hi: hi, ltc: ltc, insurance: insurance,
      taxBase: taxBase, calculated: calculated, totalTax: totalTax,
      prepaidAnnual: prepaidAnnual, monthlyWithholding: gross * wr.total,
      settlement: settlement, afterWithholding: afterWithholding,
      realMonthly: realMonthly, rateLabel: wr.label
    };
  }

  /* ---------- ② 기타소득 ---------- */
  function calcOther(gross) {
    var income = gross * (1 - RATES.otherExpenseRate);        /* 기타소득금액 (월) */
    var expense = gross * RATES.otherExpenseRate;
    var withholding = income * RATES.otherWithholding;
    var net = gross - withholding;
    return {
      gross: gross, expense: expense, income: income,
      withholding: withholding, net: net, annualIncome: income * 12
    };
  }

  /* ---------- ③ 4대보험 직장인 ---------- */
  function earnedIncomeDeduction(annual) {
    if (annual <= 5000000) return annual * 0.7;
    if (annual <= 15000000) return 3500000 + (annual - 5000000) * 0.4;
    if (annual <= 45000000) return 7500000 + (annual - 15000000) * 0.15;
    if (annual <= 100000000) return 12000000 + (annual - 45000000) * 0.05;
    return 14750000 + (annual - 100000000) * 0.02;
  }

  function calcEmployee(gross, family) {
    var annual = gross * 12;
    if (gross <= 0) {
      return { gross: 0, annual: 0, np: 0, hi: 0, ltc: 0, ei: 0, insurance: 0,
        taxMonthly: 0, net: 0, severance: 0, deductionTotal: 0 };
    }
    var npBase = clamp(gross, RATES.npBaseMin, RATES.npBaseMax);
    var np = npBase * RATES.npEmployee;
    var hi = gross * RATES.healthEmployee;
    var ltc = hi * RATES.ltcOfHealth;
    var ei = gross * RATES.employment;
    var insurance = np + hi + ltc + ei;

    var earnedIncome = annual - Math.min(earnedIncomeDeduction(annual), annual);
    var incomeDeduction = RATES.basicDeduction * family + np * 12;
    var taxBase = Math.max(0, earnedIncome - incomeDeduction);
    var calculated = incomeTax(taxBase);

    /* 근로소득세액공제 (단순화) */
    var earnedCredit;
    if (calculated <= 1300000) earnedCredit = calculated * 0.55;
    else earnedCredit = 715000 + (calculated - 1300000) * 0.3;
    var creditLimit;
    if (annual <= 33000000) creditLimit = 740000;
    else if (annual <= 70000000) creditLimit = 660000;
    else if (annual <= 120000000) creditLimit = 500000;
    else creditLimit = 200000;
    earnedCredit = Math.min(earnedCredit, creditLimit);

    var totalCredit = Math.min(calculated, earnedCredit + RATES.standardTaxCredit);
    var nationalTax = Math.max(0, calculated - totalCredit);
    var localTax = nationalTax * 0.1;
    var taxMonthly = (nationalTax + localTax) / 12;

    var net = gross - insurance - taxMonthly;
    var severance = gross * RATES.severance;

    return {
      gross: gross, annual: annual, taxBase: taxBase,
      np: np, hi: hi, ltc: ltc, ei: ei, insurance: insurance,
      taxMonthly: taxMonthly, net: net, severance: severance,
      deductionTotal: insurance + taxMonthly
    };
  }

  /* ---------- 상태 ---------- */
  var state = {
    amountWon: 5000000,
    unit: 'man',
    family: 1,
    expenseRate: 60,
    withholding: '2026'
  };

  var $ = function (id) { return document.getElementById(id); };
  var amountInput, familyInput, expenseInput;

  function roundWonForDisplay(n) { return Math.round(n); }

  function formatAmountInputValue() {
    if (state.unit === 'man') {
      var man = state.amountWon / 10000;
      return (Math.round(man * 100) / 100).toString();
    }
    return String(Math.round(state.amountWon));
  }

  /* ---------- 렌더링 ---------- */
  function render() {
    var gross = Math.max(0, state.amountWon);
    var family = state.family;
    var expenseRate = state.expenseRate;
    var wr = RATES.withholding[state.withholding];

    /* 요약 줄 */
    $('scenarioText').innerHTML = '월 세전 <strong>' + won(gross) + '</strong> · 부양가족 <strong>' + family +
      '명</strong>(본인 포함) · 필요경비율 <strong>' + fmt(expenseRate, expenseRate % 1 ? 1 : 0) +
      '%</strong> · <strong>' + state.withholding + '년 지급분 ' + wr.label + '</strong> 기준';
    $('amountHelp').innerHTML = '월 <strong>' + won(gross) + '</strong> 기준으로 계산합니다.';

    /* ----- ① 프리랜서 ----- */
    var fl = calcFreelancer(gross, family, expenseRate, state.withholding);
    $('flDesc').textContent = '원천징수 ' + wr.label + ' · 지역가입자 국민연금·건강보험 반영';
    $('flNet').textContent = fmt(roundWonForDisplay(fl.realMonthly));
    $('flNet').parentElement.classList.toggle('is-negative', fl.realMonthly < 0);
    $('flSub').textContent = '연 실질 수령 ' + won(fl.realMonthly * 12);
    var flRatio = gross > 0 ? (fl.realMonthly / gross) * 100 : 0;
    $('flRatioSpan').style.width = clamp(flRatio, 0, 100).toFixed(1) + '%';
    $('flRatioCap').textContent = flRatio.toFixed(1) + '%';
    $('flAfterWh').textContent = won(fl.afterWithholding);
    $('flWhRateLabel').textContent = '(' + wr.label + ')';
    $('flWh').textContent = '−' + won(fl.monthlyWithholding);
    $('flNp').textContent = '−' + won(fl.np);
    $('flHi').textContent = '−' + won(fl.hi);
    $('flLtc').textContent = '−' + won(fl.ltc);

    var settleEl = $('flSettle');
    settleEl.classList.remove('pos', 'neg');
    if (Math.abs(fl.settlement) < 1) {
      settleEl.textContent = '0원';
    } else if (fl.settlement > 0) {
      settleEl.textContent = '추가 납부 ' + won(fl.settlement);
      settleEl.classList.add('neg');
    } else {
      settleEl.textContent = '환급 ' + won(-fl.settlement);
      settleEl.classList.add('pos');
    }
    $('flNetAnnual').textContent = won(fl.realMonthly * 12);

    var flNote = '필요경비율 ' + fmt(expenseRate, expenseRate % 1 ? 1 : 0) + '% 가정 · 기준소득월액 ' +
      won(fl.npBase) + ' 기준 지역가입자 보험료(소득분) 반영 · 재산보험료 미반영.';
    if (fl.settlement > 0) {
      flNote += ' 5월에 추가 납부가 예상되어 월 실질 수령에서 12분의 1씩 나누어 차감했습니다.';
    } else if (fl.settlement < 0) {
      flNote += ' 5월 환급 예상액을 월 실질 수령에 12분의 1씩 나누어 더했습니다.';
    }
    $('flNote').textContent = flNote;

    /* ----- ② 기타소득 ----- */
    var ot = calcOther(gross);
    $('otNet').textContent = fmt(roundWonForDisplay(ot.net));
    $('otSub').textContent = '연 기타소득금액 ' + won(ot.annualIncome);
    var otRatio = gross > 0 ? (ot.net / gross) * 100 : 0;
    $('otRatioSpan').style.width = clamp(otRatio, 0, 100).toFixed(1) + '%';
    $('otRatioCap').textContent = otRatio.toFixed(1) + '%';
    $('otGross').textContent = won(ot.gross);
    $('otExpense').textContent = '−' + won(ot.expense);
    $('otIncome').textContent = won(ot.income);
    $('otWh').textContent = '−' + won(ot.withholding);
    $('otAnnualIncome').textContent = won(ot.annualIncome);

    var otBadge = $('otBadge');
    var otNote = $('otNote');
    otBadge.classList.remove('is-ok', 'is-warn', 'is-loss');
    if (gross <= 0) {
      otBadge.textContent = '금액을 입력하면 판정합니다';
      otNote.textContent = '지급액을 입력하면 연 300만 원 기준 적용 여부를 알려드립니다.';
    } else if (ot.annualIncome <= RATES.otherSeparateLimit) {
      otBadge.classList.add('is-ok');
      otBadge.textContent = '연 300만 원 이하 → 8.8% 분리과세';
      otNote.textContent = '연 기타소득금액이 ' + won(ot.annualIncome) + '으로 300만 원 이하입니다. 8.8% 원천징수로 분리과세가 종결되어 종합소득세 신고 대상에서 빠집니다.';
    } else {
      otBadge.classList.add('is-warn');
      otBadge.textContent = '연 300만 원 초과 → 종합과세 대상';
      otNote.textContent = '연 기타소득금액이 ' + won(ot.annualIncome) + '으로 300만 원을 넘습니다. 다음 해 5월 다른 소득과 합산해 종합과세하거나 20% 분리과세를 선택해야 합니다.';
    }

    /* ----- ③ 직장인 ----- */
    var em = calcEmployee(gross, family);
    $('emNet').textContent = fmt(roundWonForDisplay(em.net));
    $('emSub').textContent = '＋ 퇴직금 적립 상당 월 ' + won(em.severance) + ' (참고)';
    var emRatio = gross > 0 ? (em.net / gross) * 100 : 0;
    $('emRatioSpan').style.width = clamp(emRatio, 0, 100).toFixed(1) + '%';
    $('emRatioCap').textContent = emRatio.toFixed(1) + '%';
    $('emNp').textContent = '−' + won(em.np);
    $('emHi').textContent = '−' + won(em.hi);
    $('emLtc').textContent = '−' + won(em.ltc);
    $('emEi').textContent = '−' + won(em.ei);
    $('emTax').textContent = '−' + won(em.taxMonthly);
    $('emSeverance').textContent = won(em.severance);
    $('emDeductionTotal').textContent = '−' + won(em.deductionTotal);
    $('emBadge').textContent = '퇴직금 포함 참고 가치 ' + won(em.net + em.severance) + ' / 월';
    $('emNote').textContent = '근로소득공제·기본공제·국민연금 공제·근로소득세액공제를 반영한 단순 추정입니다. 실제 간이세액표·연말정산에 따라 달라지며, 퇴직금은 1년 이상 근무 후 퇴직 시 세전으로 지급됩니다.';

    /* 프리셋·토글 활성 상태 */
    document.querySelectorAll('[data-unit]').forEach(function (btn) {
      var active = btn.getAttribute('data-unit') === state.unit;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-withholding]').forEach(function (btn) {
      var active = btn.getAttribute('data-withholding') === state.withholding;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-amount-preset]').forEach(function (chip) {
      chip.classList.toggle('is-active', Number(chip.getAttribute('data-amount-preset')) === state.amountWon);
    });
  }

  /* ---------- 이벤트 연결 ---------- */
  function bind() {
    amountInput = $('amountInput');
    familyInput = $('familyInput');
    expenseInput = $('expenseInput');

    amountInput.addEventListener('input', function () {
      var n = parseNumber(amountInput.value);
      state.amountWon = Math.max(0, state.unit === 'man' ? Math.round(n * 10000) : Math.round(n));
      render();
    });
    amountInput.addEventListener('blur', function () {
      amountInput.value = formatAmountInputValue();
    });

    document.querySelectorAll('[data-unit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = btn.getAttribute('data-unit');
        if (next === state.unit) return;
        state.unit = next;
        amountInput.value = formatAmountInputValue();
        render();
      });
    });

    document.querySelectorAll('[data-amount-preset]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.amountWon = Number(chip.getAttribute('data-amount-preset'));
        amountInput.value = formatAmountInputValue();
        render();
      });
    });

    familyInput.addEventListener('input', function () {
      var n = parseNumber(familyInput.value);
      state.family = n < 1 ? 1 : Math.min(8, Math.round(n));
      render();
    });
    familyInput.addEventListener('change', function () {
      var n = Math.round(parseNumber(familyInput.value));
      state.family = clamp(isFinite(n) && n >= 1 ? n : 1, 1, 8);
      familyInput.value = state.family;
      render();
    });
    document.querySelectorAll('[data-family-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var step = Number(btn.getAttribute('data-family-step'));
        state.family = clamp(state.family + step, 1, 8);
        familyInput.value = state.family;
        render();
      });
    });

    expenseInput.addEventListener('input', function () {
      var n = parseNumber(expenseInput.value);
      state.expenseRate = clamp(n, 0, 100);
      render();
    });
    expenseInput.addEventListener('change', function () {
      var n = clamp(parseNumber(expenseInput.value), 0, 100);
      state.expenseRate = n;
      expenseInput.value = n;
      render();
    });

    document.querySelectorAll('[data-withholding]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.withholding = btn.getAttribute('data-withholding');
        render();
      });
    });
  }

  function init() {
    if (!document.getElementById('calculator')) return;
    bind();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
