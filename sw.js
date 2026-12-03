/* 교체 & 충전노트 — 오프라인 서비스 워커
 * 처음 한 번 온라인으로 접속하면 앱 파일과 Tailwind 스크립트를 폰에 저장하고,
 * 이후에는 인터넷 없이도 실행됩니다. 앱을 수정해 GitHub에 올렸다면
 * 아래 CACHE_VERSION 숫자를 올려주세요(구버전 캐시 정리용).
 */
const CACHE_VERSION = 'v1';
const CACHE_NAME = 'cycle-note-' + CACHE_VERSION;
const TAILWIND_URL = 'https://cdn.tailwindcss.com';
const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_FILES);
    // 외부(CDN) 스크립트는 no-cors로 받아 그대로 저장
    try {
      const res = await fetch(new Request(TAILWIND_URL, { mode: 'no-cors' }));
      await cache.put(TAILWIND_URL, res);
    } catch (e) {
      console.warn('Tailwind 사전 캐시 실패(다음 온라인 접속 때 다시 시도):', e);
    }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => k.startsWith('cycle-note-') && k !== CACHE_NAME).map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isTailwind = req.url.startsWith(TAILWIND_URL);
  if (!isSameOrigin && !isTailwind) return;

  // 캐시 우선 + 백그라운드 갱신 (온라인이면 다음 실행 때 최신 버전 반영)
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });

    const network = fetch(req)
      .then((res) => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      })
      .catch(() => null);

    if (cached) {
      event.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') {
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
    }
    return new Response('오프라인 상태입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});
