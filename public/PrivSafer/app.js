/* PrivSafer 랜딩페이지 스크립트 (의존성 없음) */
(function () {
  'use strict';
  var CFG = window.PRIVSAFER_CONFIG || { demoMode: true };

  /* ---------- 공통 ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function won(n) { return n.toLocaleString('ko-KR'); }
  var CHECK_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00876A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex: none; margin-top: 1px"><path d="M20 6 9 17l-5-5"></path></svg>';
  var OK_SVG = '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#00664D" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>';

  /* ---------- 상품 (전달문 3장과 동일하게 유지) ---------- */
  var PRODUCTS = [
    { id: 'P1', name: '정밀 점검', price: 99000, unit: '1회', short: '20개 항목 직접 점검 + PDF 보고서' },
    { id: 'P2-B', name: '세팅 대행 베이직', price: 290000, unit: '1회', short: 'HTTPS · 2단계 인증 · 동의서 분리 · 처리방침 게시' },
    { id: 'P2-S', name: '세팅 대행 스탠다드', price: 440000, unit: '1회', short: '베이직 + 수집 최소화 · 자동 삭제 · 계정 정리' },
    { id: 'P2-P', name: '세팅 대행 프로', price: 590000, unit: '1회', short: '스탠다드 + 자체 개발 사이트 보안 설정' },
    { id: 'P3', name: '안심 점검 마크', price: 190000, unit: '연', short: '마크 + 검증 페이지 + 연 1회 재점검' },
    { id: 'P4', name: '케어 플러스', price: 49000, unit: '월', short: '마크 + 분기 점검 + 법령 알림 + 사고 대응 안내' }
  ];
  function product(id) { for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i]; return PRODUCTS[4]; }

  var CARDS = [
    { open: 'P1', name: '정밀 점검', price: '99,000', unit: '1회', desc: '담당자가 사이트를 직접 확인하고 20개 항목 결과 보고서를 드립니다.', features: ['20개 항목 정밀 점검', '항목별 개선 방법 보고서', '점검 후 1회 질의응답'] },
    { open: 'P2-B', name: '세팅 대행', price: '290,000', unit: '1회~', desc: '부족한 항목을 직접 세팅합니다. 베이직·스탠다드·프로 중 선택.', features: ['베이직 290,000원', '스탠다드 440,000원', '프로 590,000원', '작업 내역서 제공'] },
    { open: 'P3', name: '안심 점검 마크', price: '190,000', unit: '연', desc: '점검을 통과한 사이트에 마크와 전용 검증 페이지를 발급합니다.', features: ['안심 점검 마크 발급', '전용 검증 페이지', '연 1회 재점검', '입력폼 안내 문구 제공'], featured: true },
    { open: 'P4', name: '케어 플러스', price: '49,000', unit: '월', desc: '마크에 분기 점검과 사고 시 대응 절차 안내를 더했습니다.', features: ['안심 점검 마크 포함', '분기별 정기 점검', '개정 법령 알림', '사고 시 대응 절차 안내'] }
  ];

  /* ---------- 셀프 진단 ---------- */
  var QS = [
    ['https', '사이트 전체에 HTTPS(주소창 자물쇠)가 적용되어 있다'],
    ['nick', '실명 없이 닉네임으로도 서비스를 이용할 수 있다'],
    ['keep', '생년월일시 등 입력 정보의 보관 기간을 정해 두었다'],
    ['mfa', '관리자 계정에 2단계 인증을 켜 두었다'],
    ['pg', '카드 결제는 PG사 결제창으로만 받는다'],
    ['policy', '개인정보 처리방침이 사이트 하단에 게시되어 있다']
  ];
  var answers = {};
  function renderCheck() {
    var html = '';
    QS.forEach(function (q) {
      var v = answers[q[0]];
      var yes = v === true, no = v === false;
      html += '<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: 10px; background: #F6F8FB">' +
        '<div style="font-size: 15px; font-weight: 500; flex: 1 1 280px">' + q[1] + '</div><div style="display: flex; gap: 8px">' +
        '<button type="button" data-ans="' + q[0] + ':1" aria-pressed="' + yes + '" style="height: 44px; min-width: 72px; padding: 0 14px; border-radius: 8px; border: 1px solid ' + (yes ? '#012B61' : '#C9D2DF') + '; background: ' + (yes ? '#012B61' : '#FFFFFF') + '; color: ' + (yes ? '#FFFFFF' : '#0B1640') + '; font-size: 14px; font-weight: 700">예</button>' +
        '<button type="button" data-ans="' + q[0] + ':0" aria-pressed="' + no + '" style="height: 44px; min-width: 72px; padding: 0 14px; border-radius: 8px; border: 1px solid ' + (no ? '#E8A39C' : '#C9D2DF') + '; background: ' + (no ? '#FDECEA' : '#FFFFFF') + '; color: ' + (no ? '#912018' : '#0B1640') + '; font-size: 14px; font-weight: 700">아니오</button>' +
        '</div></div>';
    });
    $('checkList').innerHTML = html;
    var vals = Object.keys(answers).map(function (k) { return answers[k]; });
    var yesCount = vals.filter(Boolean).length;
    $('ckAnswered').textContent = vals.length;
    $('ckScore').textContent = Math.round(yesCount / QS.length * 100);
    var g = ['응답을 기다리는 중', '#C8D3E6', '왼쪽 6개 항목에 답하면 점수와 다음 단계를 알려드립니다.'];
    if (vals.length) {
      if (yesCount >= 5) g = ['양호', '#01D8A2', '기본기가 잘 갖춰져 있습니다. 정밀 점검을 통과하면 안심 점검 마크를 달 수 있습니다.'];
      else if (yesCount >= 3) g = ['보완 필요', '#FFC857', '몇 가지 항목만 보완하면 됩니다. 세팅 대행으로 한 번에 정리할 수 있습니다.'];
      else g = ['위험', '#FF9B8F', '유출 시 피해가 커질 수 있는 상태입니다. 정밀 점검으로 우선순위부터 확인하세요.'];
    }
    $('ckGrade').textContent = g[0];
    $('ckGrade').style.background = g[1];
    $('ckMsg').textContent = g[2];
  }

  /* ---------- 점검 기준 ---------- */
  var CRIT = [
    ['실명 대신 닉네임으로 이용 가능', 0], ['생년월일시 외 불필요한 항목 미수집', 1], ['연락처는 발송·결제에 필요할 때만 수집', 1],
    ['수집·이용 동의 문구와 체크박스 분리', 1], ['마케팅 수신 동의는 선택 항목으로 분리', 1], ['개인정보 처리방침 하단 링크 게시', 1],
    ['입력 정보 보관 기간 명시', 1], ['기간 경과 데이터 자동 삭제', 0], ['탈퇴·삭제 요청 처리 절차', 1],
    ['전 페이지 HTTPS 적용', 1], ['카드 정보는 PG사 결제창으로만 처리', 1], ['비밀번호 일방향 암호화 저장', 1],
    ['연락처 등 식별정보 암호화·분리 저장', 0], ['관리자 계정 2단계 인증', 1], ['관리자 계정 공유 금지, 1인 1계정', 0],
    ['로그인 실패 횟수 제한', 0], ['관리자 접속 기록 보관', 0], ['고객 엑셀 파일 PC 보관 금지·정기 삭제', 0],
    ['웹방화벽 등 기본 공격 차단 적용', 0], ['수탁사(호스팅·PG·문자) 처리방침 명시', 1]
  ];
  function renderCriteria() {
    $('criteriaList').innerHTML = CRIT.map(function (c, i) {
      var must = !!c[1];
      return '<div style="display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 10px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1)">' +
        '<div style="font-size: 13px; font-weight: 700; color: #8FA3C4; width: 22px; flex: none">' + String(i + 1).padStart(2, '0') + '</div>' +
        '<div style="font-size: 14px; line-height: 1.5; flex: 1">' + c[0] + '</div>' +
        '<div style="flex: none; padding: 3px 8px; border-radius: 6px; font-size: 12px; font-weight: 700; background: ' + (must ? '#01D8A2' : 'rgba(255,255,255,0.14)') + '; color: ' + (must ? '#00163A' : '#DCE4F2') + '">' + (must ? '필수' : '권장') + '</div></div>';
    }).join('');
  }

  /* ---------- 요금제 카드 ---------- */
  function renderPricing() {
    $('pricingList').innerHTML = CARDS.map(function (p) {
      return '<div style="background: #FFFFFF; border-radius: 18px; padding: 30px 26px; border: 2px solid ' + (p.featured ? '#01D8A2' : '#E3E8F0') + '; display: flex; flex-direction: column; gap: 14px; position: relative">' +
        (p.featured ? '<div style="position: absolute; top: -13px; left: 24px; padding: 4px 12px; border-radius: 999px; background: #01D8A2; color: #00163A; font-size: 12px; font-weight: 700">추천</div>' : '') +
        '<h3 style="margin: 0; font-size: 20px; font-weight: 700">' + p.name + '</h3>' +
        '<div style="display: flex; align-items: baseline; gap: 4px"><span style="font-size: 30px; font-weight: 900; color: #012B61">' + p.price + '</span><span style="font-size: 15px; color: #4A5568">원 / ' + p.unit + '</span></div>' +
        '<p style="margin: 0; font-size: 14px; line-height: 1.65; color: #4A5568; min-height: 46px">' + p.desc + '</p>' +
        '<div style="height: 1px; background: #E3E8F0"></div><div style="display: flex; flex-direction: column; gap: 10px; flex: 1">' +
        p.features.map(function (f) { return '<div style="display: flex; gap: 8px; font-size: 14px; line-height: 1.5">' + CHECK_SVG + f + '</div>'; }).join('') +
        '</div><button type="button" data-open="' + p.open + '" style="height: 50px; border-radius: 10px; border: 0; background: ' + (p.featured ? '#012B61' : '#EEF3FB') + '; color: ' + (p.featured ? '#FFFFFF' : '#012B61') + '; font-size: 15px; font-weight: 700">가입하고 결제하기</button></div>';
    }).join('');
  }

  /* ---------- FAQ ---------- */
  var FAQ = [
    ['유출을 100% 막아 주나요?', '아니요. 어떤 서비스도 유출을 완전히 막을 수는 없습니다. PrivSafer는 공개된 20개 기준으로 점검하고 부족한 곳을 보완해 유출 위험과 피해 범위를 줄이는 서비스입니다.'],
    ['안심 점검 마크는 정부 인증인가요?', '아닙니다. PrivSafer가 공개 기준으로 실시하는 민간 자율 점검이며, 마크와 검증 페이지에 그 사실을 함께 표기합니다. ISMS-P 같은 공식 인증과는 다릅니다.'],
    ['점검할 때 고객 정보를 가져가나요?', '아니요. 관리자 화면 공유로 설정만 확인하며 고객 데이터는 내려받거나 보관하지 않습니다.'],
    ['아임웹·카페24 같은 사이트 빌더도 되나요?', '네. 빌더에서 제공하는 설정 범위 안에서 점검하고, 빌더가 막아 둔 부분은 운영자가 할 수 있는 대안을 안내합니다.'],
    ['마크 유효기간이 지나면 어떻게 되나요?', '검증 페이지에 만료로 표시됩니다. 연 1회 재점검을 통과하면 유효기간이 1년 연장됩니다.'],
    ['환불이 가능한가요?', '점검 시작 전에는 전액 환불됩니다. 점검이 시작된 뒤에는 진행된 작업분을 뺀 금액을, 마크 구독은 발급 전이면 전액, 발급 후에는 남은 기간만큼 나누어 환불합니다.']
  ];
  var faqOpen = 0;
  function renderFaq() {
    $('faqList').innerHTML = FAQ.map(function (f, i) {
      var open = faqOpen === i;
      return '<div style="border: 1px solid #E3E8F0; border-radius: 12px; background: #FFFFFF">' +
        '<button type="button" data-faq="' + i + '" aria-expanded="' + open + '" style="width: 100%; min-height: 60px; padding: 16px 20px; border: 0; background: transparent; display: flex; align-items: center; justify-content: space-between; gap: 16px; text-align: left; font-size: 16px; font-weight: 700; color: #0B1640"><span>Q. ' + f[0] + '</span><span aria-hidden="true" style="font-size: 22px; color: #012B61; flex: none">' + (open ? '−' : '+') + '</span></button>' +
        (open ? '<div style="padding: 0 20px 20px; font-size: 15px; line-height: 1.8; color: #4A5568">' + f[1] + '</div>' : '') + '</div>';
    }).join('');
  }

  /* ---------- 상담 신청 ---------- */
  var contactSent = false, contactErr = '';
  var INPUT = 'height: 46px; border: 1px solid #C9D2DF; border-radius: 8px; padding: 0 12px';
  var LABEL = 'display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500';
  function renderContact() {
    if (contactSent) {
      $('contactBox').innerHTML = '<div style="min-height: 320px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 12px">' +
        '<div style="width: 60px; height: 60px; border-radius: 50%; background: #E3FAF3; display: flex; align-items: center; justify-content: center">' + OK_SVG + '</div>' +
        '<div style="font-size: 20px; font-weight: 700">상담 신청이 접수되었습니다' + (CFG.demoMode ? ' (데모)' : '') + '</div>' +
        '<div style="font-size: 14px; color: #4A5568">남겨주신 연락처로 담당자가 안내드립니다.</div>' +
        '<button type="button" id="cReset" style="margin-top: 8px; height: 44px; padding: 0 20px; border-radius: 8px; border: 1px solid #C9D2DF; background: #FFFFFF; font-size: 14px">새 문의 작성</button></div>';
      return;
    }
    $('contactBox').innerHTML = '<form id="cForm" novalidate style="display: flex; flex-direction: column; gap: 14px">' +
      '<div style="font-size: 20px; font-weight: 700">빠른 상담 신청</div>' +
      '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px">' +
      '<label style="' + LABEL + '">이름 / 상호<input name="name" autocomplete="name" placeholder="홍길동 / 별빛사주" style="' + INPUT + '"></label>' +
      '<label style="' + LABEL + '">연락처<input name="phone" type="tel" autocomplete="tel" placeholder="010-0000-0000" style="' + INPUT + '"></label></div>' +
      '<label style="' + LABEL + '">사이트 주소<input name="site" type="url" placeholder="https://" style="' + INPUT + '"></label>' +
      '<label style="' + LABEL + '">문의 내용<textarea name="msg" rows="4" placeholder="궁금한 점을 적어 주세요" style="border: 1px solid #C9D2DF; border-radius: 8px; padding: 12px; resize: vertical"></textarea></label>' +
      '<label style="display: flex; gap: 8px; align-items: center; font-size: 13px; color: #4A5568"><input name="agree" type="checkbox" style="width: 18px; height: 18px">상담을 위한 개인정보 수집·이용에 동의합니다 (필수) · <a href="/PrivSafer/privacy.html" target="_blank" rel="noopener">자세히</a></label>' +
      (contactErr ? '<div role="alert" style="font-size: 13px; color: #B42318; font-weight: 500">' + esc(contactErr) + '</div>' : '') +
      '<button type="submit" style="height: 50px; border: 0; border-radius: 10px; background: #012B61; color: #FFFFFF; font-size: 15px; font-weight: 700">상담 신청하기</button></form>';
  }
  function submitContact(form) {
    var d = { name: form.name.value.trim(), phone: form.phone.value.trim(), site: form.site.value.trim(), msg: form.msg.value.trim() };
    if (!d.name || !d.phone || !form.agree.checked) { contactErr = '이름, 연락처를 입력하고 개인정보 수집에 동의해 주세요.'; renderContact(); return; }
    contactErr = '';
    if (CFG.demoMode || !CFG.contactEndpoint) { contactSent = true; renderContact(); return; }
    fetch(CFG.contactEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(d) })
      .then(function (r) { if (!r.ok) throw new Error(); contactSent = true; renderContact(); })
      .catch(function () { contactErr = '전송에 실패했습니다. 잠시 후 다시 시도해 주세요.'; renderContact(); });
  }

  /* ---------- 가입·결제 모달 ---------- */
  var M = { open: false, step: 1, plan: 'P3', pay: 'card', busy: false, err: '', orderNo: '',
    form: { name: '', biz: '', email: '', phone: '', site: '' }, terms: false, privacy: false, mkt: false };
  var PAYS = [['card', '신용·체크카드'], ['toss', '토스페이'], ['kakao', '카카오페이'], ['bank', '계좌이체']];
  function payName() { for (var i = 0; i < PAYS.length; i++) if (PAYS[i][0] === M.pay) return PAYS[i][1]; return ''; }

  function openModal(plan) {
    M.open = true; M.step = 1; M.plan = plan || 'P3'; M.err = ''; M.busy = false;
    document.body.style.overflow = 'hidden';
    renderModal();
  }
  function closeModal() { M.open = false; document.body.style.overflow = ''; renderModal(); }

  function field(label, key, type, ph, ac) {
    return '<label style="' + LABEL + '">' + label + '<input data-f="' + key + '" type="' + type + '" value="' + esc(M.form[key]) + '" placeholder="' + ph + '" autocomplete="' + ac + '" style="' + INPUT + '"></label>';
  }
  function checkbox(key, text, checked) {
    return '<label style="display: flex; gap: 10px; align-items: center; font-size: 13px"><input type="checkbox" data-c="' + key + '"' + (checked ? ' checked' : '') + ' style="width: 18px; height: 18px">' + text + '</label>';
  }
  var BTN_MAIN = 'height: 52px; border: 0; border-radius: 10px; background: #012B61; color: #FFFFFF; font-size: 16px; font-weight: 700';
  var BTN_BACK = 'flex: 0 0 110px; height: 52px; border: 1px solid #C9D2DF; border-radius: 10px; background: #FFFFFF; font-size: 15px; color: #0B1640';

  function renderModal() {
    var root = $('modalRoot');
    if (!M.open) { root.innerHTML = ''; return; }
    var cur = product(M.plan), vat = Math.round(cur.price * 0.1), total = cur.price + vat;
    var steps = [[1, '요금제'], [2, '가입 정보'], [3, '결제'], [4, '완료']].map(function (s) {
      return '<div style="flex: 1; display: flex; flex-direction: column; gap: 6px"><div style="height: 4px; border-radius: 4px; background: ' + (M.step >= s[0] ? '#012B61' : '#E3E8F0') + '"></div><div style="font-size: 12px; font-weight: 700; color: ' + (M.step >= s[0] ? '#0B1640' : '#5B6475') + '">' + s[0] + '. ' + s[1] + '</div></div>';
    }).join('');
    var body = '';
    if (M.step === 1) {
      body = '<div style="font-size: 20px; font-weight: 900">요금제를 선택하세요</div><div style="margin-top: 16px; display: flex; flex-direction: column; gap: 10px">' +
        PRODUCTS.map(function (p) {
          var on = p.id === M.plan;
          return '<button type="button" data-plan="' + p.id + '" aria-pressed="' + on + '" style="width: 100%; text-align: left; padding: 16px 18px; border-radius: 12px; border: 2px solid ' + (on ? '#012B61' : '#E3E8F0') + '; background: ' + (on ? '#EEF4FF' : '#FFFFFF') + '; display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #0B1640">' +
            '<span><span style="display: block; font-size: 16px; font-weight: 700">' + p.name + '</span><span style="display: block; font-size: 13px; color: #4A5568; margin-top: 3px">' + p.short + '</span></span>' +
            '<span style="font-size: 16px; font-weight: 900; color: #012B61; white-space: nowrap">' + won(p.price) + '원<span style="font-size: 12px; font-weight: 500; color: #4A5568"> / ' + p.unit + '</span></span></button>';
        }).join('') + '</div><button type="button" data-go="2" style="margin-top: 20px; width: 100%; ' + BTN_MAIN + '">다음: 가입 정보 입력</button>';
    } else if (M.step === 2) {
      var all = M.terms && M.privacy && M.mkt;
      body = '<div style="font-size: 20px; font-weight: 900">가입 정보</div><div style="font-size: 13px; color: #4A5568; margin-top: 4px">선택한 요금제: <strong style="color: #012B61">' + cur.name + '</strong></div>' +
        '<div style="margin-top: 16px; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px">' +
        field('담당자 이름 *', 'name', 'text', '홍길동', 'name') + field('상호 *', 'biz', 'text', '별빛사주', 'organization') +
        field('이메일 *', 'email', 'email', 'name@example.com', 'email') + field('휴대폰 번호 *', 'phone', 'tel', '010-0000-0000', 'tel') + '</div>' +
        '<div style="margin-top: 12px">' + field('점검받을 사이트 주소 *', 'site', 'url', 'https://your-site.kr', 'url') + '</div>' +
        '<div style="margin-top: 16px; padding: 14px 16px; border-radius: 10px; background: #F6F8FB; display: flex; flex-direction: column; gap: 10px">' +
        '<label style="display: flex; gap: 10px; align-items: center; font-size: 14px; font-weight: 700"><input type="checkbox" data-c="all"' + (all ? ' checked' : '') + ' style="width: 18px; height: 18px">전체 동의</label><div style="height: 1px; background: #E3E8F0"></div>' +
        checkbox('terms', '(필수) <a href="/PrivSafer/terms.html" target="_blank" rel="noopener">이용약관</a> 및 마크 사용 규칙 동의', M.terms) +
        checkbox('privacy', '(필수) <a href="/PrivSafer/privacy.html" target="_blank" rel="noopener">개인정보 수집·이용</a> 동의', M.privacy) +
        checkbox('mkt', '(선택) 개정 법령·이벤트 소식 받기', M.mkt) + '</div>' +
        (M.err ? '<div role="alert" style="margin-top: 12px; font-size: 13px; color: #B42318; font-weight: 500">' + esc(M.err) + '</div>' : '') +
        '<div style="margin-top: 20px; display: flex; gap: 10px"><button type="button" data-go="1" style="' + BTN_BACK + '">이전</button><button type="button" data-go="3" style="flex: 1; ' + BTN_MAIN + '">다음: 결제</button></div>';
    } else if (M.step === 3) {
      body = '<div style="font-size: 20px; font-weight: 900">결제</div>' +
        '<div style="margin-top: 16px; border: 1px solid #E3E8F0; border-radius: 12px; padding: 18px; display: flex; flex-direction: column; gap: 10px; font-size: 14px">' +
        '<div style="display: flex; justify-content: space-between"><span style="color: #4A5568">요금제</span><strong>' + cur.name + ' (' + cur.unit + ')</strong></div>' +
        '<div style="display: flex; justify-content: space-between"><span style="color: #4A5568">공급가액</span><span>' + won(cur.price) + '원</span></div>' +
        '<div style="display: flex; justify-content: space-between"><span style="color: #4A5568">부가세 (10%)</span><span>' + won(vat) + '원</span></div><div style="height: 1px; background: #E3E8F0"></div>' +
        '<div style="display: flex; justify-content: space-between; align-items: baseline"><span style="font-weight: 700">총 결제 금액</span><span style="font-size: 24px; font-weight: 900; color: #012B61">' + won(total) + '원</span></div></div>' +
        '<div style="margin-top: 18px; font-size: 14px; font-weight: 700">결제 수단</div><div style="margin-top: 10px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px">' +
        PAYS.map(function (p) {
          var on = p[0] === M.pay;
          return '<button type="button" data-pay="' + p[0] + '" aria-pressed="' + on + '" style="height: 52px; border-radius: 10px; border: 2px solid ' + (on ? '#012B61' : '#E3E8F0') + '; background: ' + (on ? '#EEF4FF' : '#FFFFFF') + '; font-size: 14px; font-weight: 700; color: #0B1640">' + p[1] + '</button>';
        }).join('') + '</div>' +
        (CFG.payMode === 'request' ? '<div style="margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: #EEF4FF; border: 1px solid #C9D8F2; font-size: 13px; line-height: 1.6; color: #0B1640">지금은 가입 신청을 먼저 받고 있어요. 담당자가 사이트를 확인한 뒤 1영업일 안에 결제 안내를 보내 드립니다. 이 단계에서는 결제되지 않습니다.</div>'
          : CFG.demoMode ? '<div style="margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: #FFF7E6; border: 1px solid #F5D9A3; font-size: 13px; line-height: 1.6; color: #6B4A00">현재 데모 모드입니다. 실제 결제는 이루어지지 않습니다.</div>'
          : '<div style="margin-top: 14px; font-size: 13px; line-height: 1.6; color: #4A5568">결제는 토스페이먼츠 결제창에서 진행되며, 카드 정보는 PrivSafer에 저장되지 않습니다.</div>') +
        (M.err ? '<div role="alert" style="margin-top: 12px; font-size: 13px; color: #B42318; font-weight: 500">' + esc(M.err) + '</div>' : '') +
        '<div style="margin-top: 20px; display: flex; gap: 10px"><button type="button" data-go="2" style="' + BTN_BACK + '">이전</button>' +
        '<button type="button" id="payBtn"' + (M.busy ? ' disabled' : '') + ' style="flex: 1; height: 52px; border: 0; border-radius: 10px; background: #01D8A2; color: #00163A; font-size: 16px; font-weight: 700">' +
        (M.busy ? '처리 중…' : CFG.payMode === 'request' ? '가입 신청하기 (' + won(total) + '원)' : won(total) + '원 결제하기' + (CFG.demoMode ? ' (데모)' : '')) + '</button></div>';
    } else {
      body = '<div style="text-align: center; padding: 10px 0"><div style="width: 72px; height: 72px; margin: 0 auto; border-radius: 50%; background: #E3FAF3; display: flex; align-items: center; justify-content: center">' + OK_SVG + '</div>' +
        (CFG.payMode === 'request' ? '<div style="margin-top: 18px; font-size: 22px; font-weight: 900">가입 신청이 접수되었습니다</div><div style="margin-top: 6px; font-size: 13px; color: #4A5568">아직 결제되지 않았어요 · 담당자가 결제 안내를 보내 드립니다</div></div>' : '<div style="margin-top: 18px; font-size: 22px; font-weight: 900">가입과 결제가 완료되었습니다</div><div style="margin-top: 6px; font-size: 13px; color: #6B4A00">데모 모드 · 실제 결제 없음</div></div>') +
        '<div style="margin-top: 20px; border: 1px solid #E3E8F0; border-radius: 12px; padding: 18px; display: flex; flex-direction: column; gap: 10px; font-size: 14px">' +
        '<div style="display: flex; justify-content: space-between"><span style="color: #4A5568">주문 번호</span><strong>' + esc(M.orderNo) + '</strong></div>' +
        '<div style="display: flex; justify-content: space-between"><span style="color: #4A5568">상호</span><span>' + esc(M.form.biz) + '</span></div>' +
        '<div style="display: flex; justify-content: space-between"><span style="color: #4A5568">요금제</span><span>' + cur.name + '</span></div>' +
        '<div style="display: flex; justify-content: space-between"><span style="color: #4A5568">' + (CFG.payMode === 'request' ? '결제 예정 금액' : '결제 금액') + '</span><strong style="color: #012B61">' + won(total) + '원 (' + payName() + ')</strong></div></div>' +
        '<div style="margin-top: 16px; font-size: 14px; line-height: 1.7; color: #4A5568">' + esc(M.form.email) + ' 주소로 가입 안내를 보내드리고, 담당자가 점검 일정을 안내드립니다.</div>' +
        '<button type="button" data-close="1" style="margin-top: 20px; width: 100%; ' + BTN_MAIN + '">확인</button>';
    }
    root.innerHTML = '<div id="modalBg" role="dialog" aria-modal="true" aria-label="가입 및 결제" style="position: fixed; inset: 0; z-index: 100; background: rgba(5,14,35,0.62); display: flex; align-items: center; justify-content: center; padding: 20px">' +
      '<div style="width: 100%; max-width: 600px; max-height: calc(100vh - 40px); overflow-y: auto; background: #FFFFFF; border-radius: 18px; box-shadow: 0 30px 80px rgba(0,0,0,0.35)">' +
      '<div style="padding: 22px 26px; border-bottom: 1px solid #E3E8F0; display: flex; align-items: center; justify-content: space-between; gap: 12px"><img src="/PrivSafer/assets/privsafer-logo.png" alt="PrivSafer" style="height: 28px; width: auto">' +
      '<button type="button" data-close="1" aria-label="닫기" style="width: 44px; height: 44px; border: 0; background: #F3F6FA; border-radius: 10px; display: flex; align-items: center; justify-content: center"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B1640" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg></button></div>' +
      '<div style="padding: 18px 26px 0; display: flex; gap: 8px">' + steps + '</div><div style="padding: 22px 26px 26px">' + body + '</div></div></div>';
  }

  function validate() {
    var f = M.form;
    if (!f.name.trim() || !f.biz.trim() || !f.phone.trim() || !f.site.trim()) return '필수(*) 항목을 모두 입력해 주세요.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return '이메일 주소 형식을 확인해 주세요.';
    if (!M.terms || !M.privacy) return '필수 약관에 동의해 주세요.';
    return '';
  }

  function demoPay() {
    M.busy = true; renderModal();
    setTimeout(function () {
      var d = new Date();
      var ymd = '' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
      M.orderNo = 'PS-' + ymd + '-' + String(d.getTime() % 10000).padStart(4, '0');
      M.busy = false; M.step = 4; renderModal();
    }, 1200);
  }

  function loadToss() {
    return new Promise(function (resolve, reject) {
      if (window.TossPayments) return resolve(window.TossPayments);
      var s = document.createElement('script');
      s.src = 'https://js.tosspayments.com/v2/standard';
      s.onload = function () { resolve(window.TossPayments); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  /* 12/02: 결제 없이 가입 신청만 서버에 저장 (관리자 /admin/PrivSafer 에서 확인) */
  function requestOrder() {
    M.busy = true; M.err = ''; renderModal();
    fetch(CFG.orderEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: M.plan, payMethod: M.pay, customer: M.form, marketingAgree: M.mkt, mode: 'request' })
    }).then(function (r) { if (!r.ok) throw new Error('order'); return r.json(); })
      .then(function (o) { M.orderNo = o.orderId; M.busy = false; M.step = 4; renderModal(); })
      .catch(function () { M.busy = false; M.err = '신청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'; renderModal(); });
  }

  /* 실결제: 주문 생성(서버) → 토스 결제창 → success.html → 결제 승인(서버) */
  function livePay() {
    /* 12/02: 클라이언트 키는 서버 설정에서 받아 옴 */
    if (!CFG.tossClientKey && CFG.configEndpoint && !M.keyTried) {
      M.keyTried = true; M.busy = true; renderModal();
      fetch(CFG.configEndpoint).then(function (r) { return r.json(); })
        .then(function (j) { CFG.tossClientKey = (j && j.clientKey) || ''; M.busy = false; livePay(); })
        .catch(function () { M.busy = false; livePay(); });
      return;
    }
    if (!CFG.tossClientKey || !CFG.orderEndpoint) { M.err = '결제 설정이 아직 완료되지 않았습니다. 상담 신청으로 문의해 주세요.'; renderModal(); return; }
    M.busy = true; M.err = ''; renderModal();
    fetch(CFG.orderEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: M.plan, payMethod: M.pay, customer: M.form, marketingAgree: M.mkt })
    }).then(function (r) { if (!r.ok) throw new Error('order'); return r.json(); })
      .then(function (order) {
        // order = { orderId, amount, orderName } : 금액은 반드시 서버가 정한 값을 사용
        return loadToss().then(function (TossPayments) {
          var payment = TossPayments(CFG.tossClientKey).payment({ customerKey: TossPayments.ANONYMOUS });
          var req = {
            amount: { currency: 'KRW', value: order.amount },
            orderId: order.orderId,
            orderName: order.orderName,
            successUrl: CFG.successUrl,
            failUrl: CFG.failUrl,
            customerEmail: M.form.email.trim(),
            customerName: M.form.name.trim(),
            customerMobilePhone: M.form.phone.replace(/\D/g, '')
          };
          if (M.pay === 'bank') { req.method = 'TRANSFER'; }
          else {
            req.method = 'CARD';
            if (M.pay === 'toss') req.card = { flowMode: 'DIRECT', easyPay: 'TOSSPAY' };
            if (M.pay === 'kakao') req.card = { flowMode: 'DIRECT', easyPay: 'KAKAOPAY' };
          }
          return payment.requestPayment(req);
        });
      })
      .catch(function (e) {
        M.busy = false;
        M.err = (e && e.code === 'USER_CANCEL') ? '결제를 취소했습니다.' : '결제를 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.';
        renderModal();
      });
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button, [data-close]');
    if (!t) { if (e.target.id === 'modalBg') closeModal(); return; }
    var d = t.dataset;
    if (d.open) { openModal(d.open); return; }
    if (d.ans) { var a = d.ans.split(':'); answers[a[0]] = a[1] === '1'; renderCheck(); return; }
    if (t.id === 'ckReset') { answers = {}; renderCheck(); return; }
    if (d.faq) { var i = +d.faq; faqOpen = faqOpen === i ? -1 : i; renderFaq(); return; }
    if (t.id === 'cReset') { contactSent = false; renderContact(); return; }
    if (d.close) { closeModal(); return; }
    if (d.plan) { M.plan = d.plan; renderModal(); return; }
    if (d.pay) { M.pay = d.pay; renderModal(); return; }
    if (d.go) {
      var to = +d.go;
      if (to === 3 && M.step === 2) { var err = validate(); if (err) { M.err = err; renderModal(); return; } }
      M.err = ''; M.step = to; renderModal(); return;
    }
    if (t.id === 'payBtn') { if (M.busy) return; if (CFG.payMode === 'request') requestOrder(); else if (CFG.demoMode) demoPay(); else livePay(); }
  });
  document.addEventListener('input', function (e) {
    var k = e.target.dataset && e.target.dataset.f;
    if (k) M.form[k] = e.target.value;
  });
  document.addEventListener('change', function (e) {
    var c = e.target.dataset && e.target.dataset.c;
    if (!c) return;
    if (c === 'all') { M.terms = M.privacy = M.mkt = e.target.checked; }
    else { M[c] = e.target.checked; }
    renderModal();
  });
  document.addEventListener('submit', function (e) {
    if (e.target.id === 'cForm') { e.preventDefault(); submitContact(e.target); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && M.open) closeModal(); });

  renderCheck(); renderCriteria(); renderPricing(); renderFaq(); renderContact();
})();
