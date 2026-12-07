/* =========================================================
   지도 엔진: js/config.js에 구글맵 키가 있으면 Google Maps, 없거나 실패하면 Leaflet + OpenStreetMap.
   app.js는 어느 엔진이든 같은 모양의 래퍼(fit / fly / marker / line / popupAt / clear / resize)만 씀.
   로컬 확인용: 주소에 ?gmap 을 붙이면 키 없이 '개발용' 구글맵으로 띄움.
   ========================================================= */
window.TripMap = (() => {
  const CFG = window.TRAVEL_CONFIG || {};
  const DEV_GMAP = new URLSearchParams(location.search).has('gmap');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gmFailed = false, onFail = null;
  // 키가 막혔을 때(허용 웹사이트 아님, 결제 문제, 한도 초과 등) 구글 오류 화면 대신 기본 지도로 다시 그림
  window.gm_authFailure = () => { gmFailed = true; onFail?.(); };

  async function loadGoogle() {
    const key = (CFG.googleMapsKey || '').trim();
    if (!key && !DEV_GMAP) return null;
    try {
      await Promise.race([
        new Promise((res, rej) => {
          window.__gmReady = res;
          const p = new URLSearchParams({ v: 'weekly', language: 'ko', region: 'JP', libraries: 'marker', loading: 'async', callback: '__gmReady' });
          if (key) p.set('key', key);
          const s = Object.assign(document.createElement('script'), { src: `https://maps.googleapis.com/maps/api/js?${p}`, async: true, onerror: rej });
          document.head.append(s);
        }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10_000)),
      ]);
      const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
      return gmFailed ? null : { maps: google.maps, Marker: AdvancedMarkerElement, mapId: (CFG.googleMapId || '').trim() || 'DEMO_MAP_ID' };
    } catch (e) { console.warn('Google Maps 로드 실패 → OpenStreetMap 지도로', e); return null; }
  }

  function googleMap(el, G) {
    const { maps } = G;
    const m = new maps.Map(el, {
      center: { lat: 36, lng: 136 }, zoom: 5, mapId: G.mapId,
      gestureHandling: 'greedy', disableDefaultUI: true, zoomControl: true,
      zoomControlOptions: { position: maps.ControlPosition.RIGHT_BOTTOM },
      fullscreenControl: true, fullscreenControlOptions: { position: maps.ControlPosition.RIGHT_TOP },
      clickableIcons: true,
    });
    const iw = new maps.InfoWindow({ maxWidth: 240 });
    const LL = p => ({ lat: p[0], lng: p[1] });
    let items = [];
    return {
      engine: 'google',
      fit(pts, animate) {
        if (!pts.length) return;
        const b = new maps.LatLngBounds(); pts.forEach(p => b.extend(LL(p)));
        m.fitBounds(b, 60);
        maps.event.addListenerOnce(m, 'idle', () => { if (m.getZoom() > 13) m.setZoom(13); });
      },
      fly(pt, zoom) { m.panTo(LL(pt)); if (m.getZoom() !== zoom) m.setZoom(zoom); },
      marker(pt, html, { popup, title, onClick, center } = {}) {
        const box = Object.assign(document.createElement('div'), { className: 'gpin' + (center ? ' center' : ''), innerHTML: html });
        const mk = new G.Marker({ map: m, position: LL(pt), content: box, title: title || '', gmpClickable: !!(popup || onClick) });
        if (popup || onClick) mk.addEventListener('gmp-click', () => {
          if (popup) { iw.setContent(popup); iw.open({ map: m, anchor: mk }); }
          onClick?.();
        });
        const w = { el: box, remove() { mk.map = null; }, setZ(z) { mk.zIndex = z; } };
        items.push(w);
        return w;
      },
      line(pts, { color }) {
        const pl = new maps.Polyline({
          map: m, path: pts.map(LL), clickable: false, strokeOpacity: 0,
          icons: [{ icon: { path: 'M 0,0 0,0.1', strokeOpacity: .9, strokeColor: color, strokeWeight: 4 }, offset: '0', repeat: '10px' }],
        });
        items.push({ remove() { pl.setMap(null); } });
      },
      popupAt(pt, html) { iw.setContent(html); iw.setPosition(LL(pt)); iw.open({ map: m }); m.panTo(LL(pt)); },
      clear() { iw.close(); items.forEach(x => x.remove()); items = []; },
      resize() {},
    };
  }

  function leafletMap(el) {
    const m = L.map(el, { zoomControl: false, scrollWheelZoom: true, attributionControl: true });
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    m.setView([36, 136], 5);
    const layer = L.layerGroup().addTo(m);
    return {
      engine: 'leaflet',
      fit(pts, animate) {
        if (!pts.length) return;
        const b = L.latLngBounds(pts);
        animate && !reduce ? m.flyToBounds(b, { padding: [60, 60], duration: 1.1, maxZoom: 13 }) : m.fitBounds(b, { padding: [60, 60], maxZoom: 13 });
      },
      fly(pt, zoom) { reduce ? m.setView(pt, zoom) : m.flyTo(pt, zoom, { duration: 1.2 }); },
      marker(pt, html, { popup, title, onClick, center } = {}) {
        const icon = center
          ? L.divIcon({ className: '', html, iconSize: [14, 14], iconAnchor: [7, 7] })
          : L.divIcon({ className: '', html, iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });
        const mk = L.marker(pt, { icon, riseOnHover: true }).addTo(layer);
        if (popup) mk.bindPopup(popup);
        if (title) mk.bindTooltip(title);
        if (onClick) mk.on('click', onClick);
        return { get el() { return mk.getElement(); }, remove() { layer.removeLayer(mk); }, setZ(z) { mk.setZIndexOffset(z); } };
      },
      line(pts, { color }) { L.polyline(pts, { color, weight: 4, opacity: .85, dashArray: '2 8', lineCap: 'round' }).addTo(layer); },
      popupAt(pt, html) { L.popup().setLatLng(pt).setContent(html).openOn(m); },
      clear() { m.closePopup(); layer.clearLayers(); },
      resize() { m.invalidateSize(); },
    };
  }

  // el: 지도를 넣을 요소. onFallback: 구글맵이 나중에 막혔을 때 새 (Leaflet) 지도로 다시 그리라고 부름
  async function create(el, onFallback) {
    const G = await loadGoogle();
    if (G) {
      onFail = () => {
        const fresh = Object.assign(document.createElement('div'), { id: el.id });
        el.replaceWith(fresh);
        onFallback?.(leafletMap(fresh));
      };
      return googleMap(el, G);
    }
    return leafletMap(el);
  }

  // 구글맵 앱/웹에서 이 장소 열기 (지도 엔진과 상관없이 늘 씀)
  const gmapsUrl = s => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.local || s.name)}`;
  const directionsUrl = s => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;

  return { create, gmapsUrl, directionsUrl };
})();
