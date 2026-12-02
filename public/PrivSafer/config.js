/*
 * PrivSafer 사이트 설정 파일
 * 오픈 전에 이 파일만 바꾸면 결제·폼이 실제로 동작합니다. (전달문 7장 참고)
 */
window.PRIVSAFER_CONFIG = {
  // true: 결제·폼이 데모로 동작 (실제 결제·전송 없음)
  // false: 아래 키와 주소로 실제 결제·전송
  demoMode: false,

  // 12/02: 'request' = 결제 없이 가입 신청만 받기 (토스 연동 승인 전). 'toss' = 토스 결제
  payMode: 'toss',

  // 토스페이먼츠 클라이언트 키 (개발자센터 > API 키). 테스트 키는 test_ck_ 로 시작
  tossClientKey: '', // 비워 두면 /api/privsafer/config 에서 받아 씀
  configEndpoint: '/api/privsafer/config',

  // 결제 성공·실패 후 돌아올 페이지 (배포 도메인 기준)
  successUrl: window.location.origin + '/PrivSafer/success.html',
  failUrl: window.location.origin + '/PrivSafer/fail.html',

  // 주문 생성 API: 가입 정보를 받아 주문번호와 금액을 서버에서 확정해 돌려줌
  // 예: https://api.privsafer.example/orders  (POST, JSON)
  orderEndpoint: '/api/privsafer/orders',

  // 결제 승인 API: success.html이 paymentKey·orderId·amount를 보내는 곳
  // 예: https://api.privsafer.example/payments/confirm  (POST, JSON)
  confirmEndpoint: '/api/privsafer/confirm',

  // 상담 신청 폼 수신 주소 (Formspree, Google Apps Script, 자체 API 등)
  contactEndpoint: '/api/privsafer/contact'
};
