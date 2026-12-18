/* 실속계산랩 · 플랫폼·스마트스토어·배달앱 실마진 & 판매가 역산기
 * 순수 바닐라 JS. 입력값은 브라우저 밖으로 나가지 않습니다.
 * 기준: 2026년 공개 요율 · 참고용 추정치
 */
(function () {
  'use strict';

  var fmt = window.SilSok.fmt;
  var won = window.SilSok.won;
  var parseNumber = window.SilSok.parseNumber;

  var SIMPLE_VAT_RATE = 0.15;   /* 간이과세 가정: 부가가치율 15% */
  var SIMPLE_VAT_EFFECTIVE = SIMPLE_VAT_RATE * 0.10; /* 판매가의 1.5% */
  var GENERAL_VAT_FACTOR = 10 / 110; /* 부가세 포함 가격에서 부가세 분리 */
  var ROUND_UNIT = 100;         /* 권장 판매가 올림 단위: 100원 */

  var state = {
    mode: 'A',
    vatType: 'general',   /* 'general' | 'simple' */
    price: 30000,
    cost: 12000,
    ship: 3000,
    feeRate: 5.8,
    targetType: 'won',    /* 'won' | 'rate' */
    targetWon: 5000,
    targetRate: 20
  };

  function $(id) { return document.getElementById(id); }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  function fmtRate(r) {
    return fmt(r, Math.abs(r - Math.round(r)) > 1e-9 ? 1 : 0);
  }

  function signedWon(n) {
    var rounded = Math.round(n);
    if (rounded < 0) return '−' + won(Math.abs(rounded));
    return won(rounded);
  }

  /* ---------- 계산 핵심 ---------- */
  function calcVat(price, costBase, vatType) {
    if (vatType === 'general') {
      var output = price * GENERAL_VAT_FACTOR;
      var input = costBase * GENERAL_VAT_FACTOR;
      return {
        output: output,
        input: input,
        payable: Math.max(0, output - input),
        carry: Math.max(0, input - output),
        kind: 'general'
      };
    }
    var vat = price * SIMPLE_VAT_EFFECTIVE;
    return { output: vat, input: 0, payable: vat, carry: 0, kind: 'simple' };
  }

  function calcMargin(price, cost, ship, feeRatePct, vatType) {
    var fee = price * feeRatePct / 100;
    var vat = calcVat(price, cost + ship, vatType);
    var net = price - cost - ship - fee - vat.payable;
    var margin = price > 0 ? (net / price) * 100 : 0;
    var roas = net > 0 ? (price / net) * 100 : null;
    return {
      price: price, cost: cost, ship: ship, feeRate: feeRatePct, fee: fee,
      vat: vat, net: net, margin: margin, roas: roas
    };
  }

  /* 목표 순수익(원) 또는 목표 마진율(%)을 만족하는 최소 판매가 풀이
   * 일반과세자: 판매가 > 원가+배송비 구간에서 순수익 = (10/11)(P - base) - fP
   * 간이과세자: 순수익 = P(1 - f - 0.015) - base
   */
  function solvePrice(cost, ship, feeRatePct, vatType, targetType, targetValue) {
    var f = feeRatePct / 100;
    var base = cost + ship;
    var a = 10 / 11;
    var price;

    if (vatType === 'general') {
      if (targetType === 'won') {
        var T = Math.max(0, targetValue);
        var denom = a - f;
        if (denom <= 1e-9) return null;
        price = (T + a * base) / denom;
        if (price < base) {
          /* 부가세가 0이 되는 구간(판매가 <= 원가+배송비) — 비정상 입력 보정 */
          var d2 = 1 - f;
          if (d2 <= 1e-9) return null;
          price = (T + base) / d2;
        }
      } else {
        var m = clamp(targetValue, 0, 100) / 100;
        var denomM = a - f - m;
        if (denomM <= 1e-9) return null;
        price = (a * base) / denomM;
        if (price < base) {
          var d3 = 1 - f - m;
          if (d3 <= 1e-9) return null;
          price = base / d3;
        }
      }
    } else {
      if (targetType === 'won') {
        var Tw = Math.max(0, targetValue);
        var ds = 1 - f - SIMPLE_VAT_EFFECTIVE;
        if (ds <= 1e-9) return null;
        price = (Tw + base) / ds;
      } else {
        var mw = clamp(targetValue, 0, 100) / 100;
        var dm = 1 - f - SIMPLE_VAT_EFFECTIVE - mw;
        if (dm <= 1e-9) return null;
        price = base / dm;
      }
    }

    if (!isFinite(price) || price < 0) return null;
    return price;
  }

  /* ---------- 값 동기화 ---------- */
  function fieldValueString(field) {
    if (field === 'feeRate') return fmtRate(state.feeRate);
    if (field === 'targetValue') return state.targetType === 'won' ? fmt(Math.round(state.targetWon)) : String(state.targetRate);
    if (field === 'price' || field === 'cost' || field === 'ship') return fmt(Math.round(state[field]));
    return String(Math.round(state[field]));
  }

  function syncField(field, exceptEl) {
    document.querySelectorAll('[data-field="' + field + '"]').forEach(function (el) {
      if (el === exceptEl) return;
      el.value = fieldValueString(field);
    });
  }

  function syncAllInputs() {
    ['price', 'cost', 'ship', 'feeRate', 'targetValue'].forEach(function (field) {
      syncField(field, null);
    });
  }

  /* ---------- 렌더: 모드 A ---------- */
  function renderModeA() {
    var r = calcMargin(state.price, state.cost, state.ship, state.feeRate, state.vatType);
    var price = r.price;
    var net = r.net;

    $('raNet').textContent = (net < 0 ? '−' : '') + fmt(Math.round(Math.abs(net)));
    $('raNet').parentElement.classList.toggle('is-negative', net < 0);

    $('raSub').textContent = price > 0
      ? '판매가 대비 마진율 ' + r.margin.toFixed(1) + '% · ' + (net >= 0 ? '광고비를 빼기 전 순수익' : '팔수록 손해가 나는 조건')
      : '판매가를 입력하면 순수익이 계산됩니다.';

    var marginPill = $('raMarginPill');
    marginPill.className = 'pill ' + (net < 0 ? 'pill--loss' : (net === 0 ? 'pill--warn' : 'pill--good'));
    marginPill.textContent = '마진율 ' + r.margin.toFixed(1) + '%';
    $('raProfitPill').textContent = '판매가 ' + won(price);

    /* 타일: ROAS */
    if (r.roas !== null) {
      $('raRoas').textContent = r.roas.toFixed(1) + '%';
      $('raRoas').className = 't-value is-good';
      $('raRoasSub').textContent = '광고비 10만 원당 매출 ' + won(100000 * r.roas / 100) + ' 필요';
    } else {
      $('raRoas').textContent = '계산 불가';
      $('raRoas').className = 't-value is-loss';
      $('raRoasSub').textContent = net < 0 ? '순수익이 0원 이하라 손익분기를 맞출 수 없습니다.' : '판매가를 입력하세요.';
    }

    /* 타일: 최대 허용 광고비율 */
    if (net > 0) {
      $('raMaxAd').textContent = r.margin.toFixed(1) + '%';
      $('raMaxAd').className = 't-value';
      $('raMaxAdSub').textContent = '판매가의 ' + r.margin.toFixed(1) + '%까지 광고비로 쓸 수 있음';
    } else {
      $('raMaxAd').textContent = '0%';
      $('raMaxAd').className = 't-value' + (net < 0 ? ' is-loss' : '');
      $('raMaxAdSub').textContent = '광고비를 쓸 수 없는 상태';
    }

    /* 타일: 부가세 납부 예상 */
    $('raVat').textContent = won(r.vat.payable);
    if (r.vat.kind === 'general') {
      var vatSub = '매출세액 ' + won(r.vat.output) + ' − 매입세액 ' + won(r.vat.input);
      if (r.vat.carry > 0) vatSub += ' · 초과 매입세액 ' + won(r.vat.carry) + '은 환급·이월 대상';
      $('raVatSub').textContent = vatSub;
    } else {
      $('raVatSub').textContent = '간이과세 가정: 판매가의 1.5%';
    }

    /* 타일: 플랫폼 수수료 */
    $('raFee').textContent = won(r.fee);
    $('raFee').className = 't-value';
    $('raFeeSub').textContent = '판매가의 ' + fmtRate(state.feeRate) + '%';

    /* 판매가 구성 막대 */
    renderSplit(r);

    /* 상세 내역 */
    $('raRowPrice').textContent = won(price);
    $('raRowCost').textContent = '−' + won(state.cost);
    $('raRowShip').textContent = '−' + won(state.ship);
    $('raRowFeeRate').textContent = fmtRate(state.feeRate);
    $('raRowFee').textContent = '−' + won(r.fee);
    $('raRowVatSub').textContent = r.vat.kind === 'general' ? '매출세액 − 매입세액' : '간이과세 가정';
    $('raRowVat').textContent = '−' + won(r.vat.payable);
    var rowNet = $('raRowNet');
    rowNet.textContent = signedWon(net);
    rowNet.classList.toggle('neg', net < 0);
    rowNet.classList.toggle('pos', net > 0);

    /* 해석 문장 */
    var insight = $('raInsight');
    insight.classList.remove('is-loss', 'is-warn');
    if (price <= 0) {
      insight.textContent = '판매가·매입원가·배송비·수수료율을 입력하면 1개당 순수익과 광고비 손익분기 ROAS를 계산해 드립니다.';
    } else if (net > 0) {
      insight.innerHTML = '광고비 손익분기 ROAS는 <strong>' + r.roas.toFixed(1) + '%</strong>입니다. 광고비로 10만 원을 쓰면 최소 <strong>' +
        won(100000 * r.roas / 100) + '</strong>의 매출이 나와야 본전이고, 광고 없이 팔면 1개당 <strong>' +
        won(net) + '</strong>이 남습니다.';
    } else if (net === 0) {
      insight.classList.add('is-warn');
      insight.innerHTML = '이 조건에서는 1개를 팔아도 남는 돈이 <strong>0원</strong>입니다. 광고비를 쓰면 바로 손해가 나므로, 판매가를 올리거나 원가·수수료율을 점검하세요.';
    } else {
      insight.classList.add('is-loss');
      insight.innerHTML = '이 조건에서는 한 개를 팔 때마다 <strong>' + won(Math.abs(net)) + '</strong> 손해가 납니다. 판매가를 올리거나 매입원가·배송비·수수료율을 다시 확인하고, <strong>B. 판매가 역산</strong> 모드에서 목표 수익이 남는 최소 판매가를 확인해 보세요.';
    }
  }

  function renderSplit(r) {
    var price = r.price;
    var bar = $('raSplitBar');
    if (price <= 0) {
      ['raSegCost', 'raSegShip', 'raSegFee', 'raSegVat', 'raSegNet', 'raSegLoss'].forEach(function (id) {
        $(id).style.width = '0%';
      });
      $('raLegend').innerHTML = '';
      return;
    }

    var parts = [
      { key: 'cost', id: 'raSegCost', label: '매입원가', color: 'seg-cost', value: r.cost },
      { key: 'ship', id: 'raSegShip', label: '배송비·포장비', color: 'seg-ship', value: r.ship },
      { key: 'fee', id: 'raSegFee', label: '플랫폼 수수료', color: 'seg-fee', value: r.fee },
      { key: 'vat', id: 'raSegVat', label: '부가세', color: 'seg-vat', value: r.vat.payable }
    ];
    var isLoss = r.net < 0;
    if (isLoss) {
      parts.push({ key: 'loss', id: 'raSegLoss', label: '손실', color: 'seg-loss', value: Math.abs(r.net) });
    } else {
      parts.push({ key: 'net', id: 'raSegNet', label: '순수익', color: 'seg-net', value: r.net });
    }

    var total = parts.reduce(function (sum, p) { return sum + Math.max(0, p.value); }, 0) || 1;
    ['raSegCost', 'raSegShip', 'raSegFee', 'raSegVat', 'raSegNet', 'raSegLoss'].forEach(function (id) {
      $(id).style.width = '0%';
    });
    var legend = '';
    parts.forEach(function (p) {
      var share = Math.max(0, p.value) / total * 100;
      $(p.id).style.width = share.toFixed(2) + '%';
      legend += '<li><span class="dot ' + p.color + '"></span>' + p.label +
        ' <strong>' + won(p.value) + ' · ' + share.toFixed(1) + '%</strong></li>';
    });
    $('raLegend').innerHTML = legend;
    bar.setAttribute('aria-label', '판매가 구성 비율: ' + parts.map(function (p) {
      return p.label + ' ' + (Math.max(0, p.value) / total * 100).toFixed(1) + '%';
    }).join(', '));
  }

  /* ---------- 렌더: 모드 B ---------- */
  function renderModeB() {
    var targetType = state.targetType;
    var targetValue = targetType === 'won' ? state.targetWon : state.targetRate;
    var cost = state.cost, ship = state.ship, feeRate = state.feeRate;
    var price = solvePrice(cost, ship, feeRate, state.vatType, targetType, targetValue);

    var impossible = $('rbImpossible');
    var body = $('rbBody');

    if (price === null) {
      body.hidden = true;
      impossible.hidden = false;
      if (targetType === 'rate') {
        impossible.innerHTML = '목표 마진율 <strong>' + fmt(targetValue, 1) + '%</strong>는 어떤 판매가로도 달성할 수 없습니다. 수수료율(' +
          fmtRate(feeRate) + '%)과 부가세 부담률을 합친 비율보다 목표 마진율을 낮춰 보세요.';
      } else {
        impossible.innerHTML = '수수료율이 너무 높아 판매가를 계산할 수 없습니다. 수수료율을 100% 미만으로 확인해 주세요.';
      }
      return;
    }

    impossible.hidden = true;
    body.hidden = false;

    var rounded = Math.ceil((price - 1e-7) / ROUND_UNIT) * ROUND_UNIT;
    if (rounded < 0) rounded = 0;
    var r = calcMargin(rounded, cost, ship, feeRate, state.vatType);

    var targetProfit = targetType === 'won' ? Math.max(0, targetValue) : rounded * clamp(targetValue, 0, 100) / 100;
    var diff = r.net - targetProfit;

    $('rbPrice').textContent = fmt(rounded);
    $('rbSub').textContent = targetType === 'won'
      ? '목표 순수익 ' + won(targetProfit) + '이 남는 최소 판매가 · ' + ROUND_UNIT + '원 단위 올림'
      : '목표 마진율 ' + fmt(targetValue, 1) + '%가 남는 최소 판매가 · ' + ROUND_UNIT + '원 단위 올림';
    $('rbMarginPill').textContent = '실제 마진율 ' + r.margin.toFixed(1) + '%';
    $('rbMarginPill').className = 'pill ' + (r.margin < 0 ? 'pill--loss' : 'pill--good');
    $('rbProfitPill').textContent = '순수익 ' + signedWon(r.net);

    $('rbExact').textContent = won(Math.round(price));
    $('rbNet').textContent = signedWon(r.net);
    $('rbNet').className = 't-value ' + (r.net < 0 ? 'is-loss' : 'is-good');
    $('rbNetSub').textContent = '목표 대비 ' + (Math.round(diff) >= 0 ? '+' : '−') + won(Math.abs(Math.round(diff)));
    $('rbMargin').textContent = r.margin.toFixed(1) + '%';
    $('rbVat').textContent = won(r.vat.payable);
    $('rbVatSub').textContent = r.vat.kind === 'general'
      ? '매출세액 ' + won(r.vat.output) + ' − 매입세액 ' + won(r.vat.input)
      : '간이과세 가정: 판매가의 1.5%';

    $('rbRowPrice').textContent = won(rounded);
    $('rbRowCost').textContent = '−' + won(cost);
    $('rbRowShip').textContent = '−' + won(ship);
    $('rbRowFeeRate').textContent = fmtRate(feeRate);
    $('rbRowFee').textContent = '−' + won(r.fee);
    $('rbRowVat').textContent = '−' + won(r.vat.payable);
    var rowNet = $('rbRowNet');
    rowNet.textContent = signedWon(r.net);
    rowNet.classList.toggle('neg', r.net < 0);
    rowNet.classList.toggle('pos', r.net > 0);

    var insight = $('rbInsight');
    insight.classList.remove('is-loss', 'is-warn');
    if (rounded <= 0) {
      insight.classList.add('is-warn');
      insight.innerHTML = '매입원가·배송비·목표 수익을 입력하면 목표를 달성하는 <strong>최소 판매가</strong>를 계산해 드립니다.';
    } else if (r.roas !== null) {
      insight.innerHTML = '권장 판매가 <strong>' + won(rounded) + '</strong>에서 1개당 <strong>' + won(r.net) +
        '</strong>이 남고 마진율은 <strong>' + r.margin.toFixed(1) + '%</strong>입니다. 광고비 손익분기 ROAS는 <strong>' +
        r.roas.toFixed(1) + '%</strong>로, 광고비 10만 원당 최소 ' + won(100000 * r.roas / 100) + '의 매출이 필요합니다.';
    } else {
      insight.classList.add('is-warn');
      insight.innerHTML = '목표를 채우는 판매가는 계산되었지만 이 가격에서 순수익이 ' + signedWon(r.net) + '입니다. 원가와 수수료율을 다시 확인하세요.';
    }

    /* 역산 공식 표시 */
    var fTxt = fmtRate(feeRate);
    var formula;
    if (state.vatType === 'general') {
      if (targetType === 'won') {
        formula = '판매가 = [목표 순수익 ' + won(targetProfit) + ' + (10/11) × (매입원가 ' + won(cost) + ' + 배송비 ' + won(ship) +
          ')] ÷ (10/11 − 수수료율 ' + fTxt + '%)';
      } else {
        formula = '판매가 = [(10/11) × (매입원가 ' + won(cost) + ' + 배송비 ' + won(ship) +
          ')] ÷ (10/11 − 수수료율 ' + fTxt + '% − 목표 마진율 ' + fmt(targetValue, 1) + '%)';
      }
    } else {
      if (targetType === 'won') {
        formula = '판매가 = (목표 순수익 ' + won(targetProfit) + ' + 매입원가 ' + won(cost) + ' + 배송비 ' + won(ship) +
          ') ÷ (1 − 수수료율 ' + fTxt + '% − 간이과세 부가세 1.5%)';
      } else {
        formula = '판매가 = (매입원가 ' + won(cost) + ' + 배송비 ' + won(ship) +
          ') ÷ (1 − 수수료율 ' + fTxt + '% − 간이과세 부가세 1.5% − 목표 마진율 ' + fmt(targetValue, 1) + '%)';
      }
    }
    $('rbFormula').innerHTML = '역산 공식 · <code>' + formula + '</code>';
  }

  /* ---------- 공통 UI 상태 동기화 ---------- */
  function renderControls() {
    document.querySelectorAll('[data-mode]').forEach(function (btn) {
      var active = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    $('panelA').hidden = state.mode !== 'A';
    $('panelB').hidden = state.mode !== 'B';
    $('resultA').hidden = state.mode !== 'A';
    $('resultB').hidden = state.mode !== 'B';

    document.querySelectorAll('[data-vat]').forEach(function (btn) {
      var active = btn.getAttribute('data-vat') === state.vatType;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-target-type]').forEach(function (btn) {
      var active = btn.getAttribute('data-target-type') === state.targetType;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-fee-preset]').forEach(function (chip) {
      chip.classList.toggle('is-active', Math.abs(Number(chip.getAttribute('data-fee-preset')) - state.feeRate) < 0.05);
    });
    document.querySelectorAll('[data-price-preset]').forEach(function (chip) {
      chip.classList.toggle('is-active', Number(chip.getAttribute('data-price-preset')) === Math.round(state.price));
    });

    /* 목표 수익 입력 라벨/단위 */
    var isRate = state.targetType === 'rate';
    $('bTargetSuffix').textContent = isRate ? '%' : '원';
    $('bTargetLabelFor').innerHTML = isRate
      ? '목표 마진율 <span class="opt">판매가 대비</span>'
      : '목표 순수익 <span class="opt">1개당 남기고 싶은 금액</span>';
    $('bTargetHelp').textContent = isRate
      ? '판매가에서 이만큼의 비율(%)이 순수익으로 남는 최소 판매가를 계산합니다.'
      : '한 개를 팔 때 이만큼 남는 최소 판매가를 계산합니다.';

    /* 부가세 도움말 */
    var vatHelp = state.vatType === 'general'
      ? '일반과세자: 판매가에 포함된 부가세(10/110)에서 매입원가·배송비의 매입세액을 뺀 금액을 납부한다고 가정합니다.'
      : '간이과세자: 업종별 부가가치율 15%를 가정해 판매가의 1.5%를 부가세 예상액으로 뺍니다. (직전 연도 공급대가 1억 400만 원 미만)';
    $('aVatHelp').textContent = vatHelp;
    $('bVatHelp').textContent = vatHelp;
  }

  function render() {
    renderControls();
    if (state.mode === 'A') renderModeA();
    else renderModeB();
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    document.querySelectorAll('[data-field]').forEach(function (input) {
      var field = input.getAttribute('data-field');

      input.addEventListener('input', function () {
        var raw = parseNumber(input.value);
        if (field === 'feeRate') {
          state.feeRate = clamp(raw, 0, 100);
        } else if (field === 'targetValue') {
          if (state.targetType === 'won') state.targetWon = Math.max(0, raw);
          else state.targetRate = clamp(raw, 0, 100);
        } else {
          state[field] = Math.max(0, raw);
        }
        syncField(field, input);
        render();
      });

      input.addEventListener('change', function () {
        input.value = fieldValueString(field);
        render();
      });
    });

    document.querySelectorAll('[data-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.mode = btn.getAttribute('data-mode');
        render();
      });
    });

    document.querySelectorAll('[data-vat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.vatType = btn.getAttribute('data-vat');
        render();
      });
    });

    document.querySelectorAll('[data-target-type]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.targetType = btn.getAttribute('data-target-type');
        syncField('targetValue', null);
        render();
      });
    });

    document.querySelectorAll('[data-fee-preset]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.feeRate = Number(chip.getAttribute('data-fee-preset'));
        syncField('feeRate', null);
        render();
      });
    });

    document.querySelectorAll('[data-price-preset]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.price = Number(chip.getAttribute('data-price-preset'));
        syncField('price', null);
        render();
      });
    });
  }

  function init() {
    if (!document.getElementById('calculator')) return;
    bind();
    syncAllInputs();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
