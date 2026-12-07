/* 사이트 설정
   googleMapsKey: Google Cloud에서 만든 Maps JavaScript API 키. 비워 두면 OpenStreetMap(Leaflet) 지도를 씀.
     ※ 이 파일은 공개 저장소·공개 사이트에 그대로 노출됨. 브라우저용 지도 키는 원래 공개되는 값이지만,
       반드시 Google Cloud에서 제한을 걸 것:
       - Application restrictions: Websites → https://gdmentlaw-dev.github.io/travel-info/*  (로컬 확인용 http://localhost:5173/* 추가 가능)
       - API restrictions: Maps JavaScript API 만
       - (권장) Quotas에서 하루 한도, Billing에서 예산 알림
   googleMapId: (선택) Map management에서 만든 JavaScript Map ID. 비우면 DEMO_MAP_ID. */
window.TRAVEL_CONFIG = {
  googleMapsKey: '',
  googleMapId: '',
};
