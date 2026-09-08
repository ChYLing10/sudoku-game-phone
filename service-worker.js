// 数独离线 PWA —— Service Worker
// 策略：导航请求「网络优先、失败回退缓存」；其余静态资源「缓存优先」。
// 这样首次访问后会把页面与资源缓存进手机，之后断网也能打开并游玩。

const CACHE_NAME = 'sudoku-pwa-v1';

// 安装时预缓存不变的静态资源（图标、manifest 等）
const PRECACHE = [
    './',
    'manifest.webmanifest',
    'icon-192.png',
    'icon-512.png',
    'apple-touch-icon.png'
];

self.addEventListener('install', function(event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function(cache) {
            return cache.addAll(PRECACHE).catch(function() {
                // 个别资源缺失不影响安装（页面会在运行时被缓存）
                return Promise.resolve();
            });
        }).then(function() {
            return self.skipWaiting();
        })
    );
});

// 清理旧版本缓存
self.addEventListener('activate', function(event) {
    event.waitUntil(
        caches.keys().then(function(keys) {
            return Promise.all(keys.map(function(k) {
                if (k !== CACHE_NAME) return caches.delete(k);
            }));
        }).then(function() {
            return self.clients.claim();
        })
    );
});

self.addEventListener('fetch', function(event) {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    // 导航请求：网络优先，失败用缓存兜底
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req).then(function(res) {
                const copy = res.clone();
                caches.open(CACHE_NAME).then(function(cache) {
                    cache.put(req, copy);
                });
                return res;
            }).catch(function() {
                return caches.match(req).then(function(cached) {
                    return cached || caches.match('./');
                });
            })
        );
        return;
    }

    // 其它资源：缓存优先，未命中再走网络并写入缓存
    event.respondWith(
        caches.match(req).then(function(cached) {
            if (cached) return cached;
            return fetch(req).then(function(res) {
                if (res && res.status === 200 && res.type === 'basic') {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then(function(cache) {
                        cache.put(req, copy);
                    });
                }
                return res;
            }).catch(function() {
                return cached;
            });
        })
    );
});

// 供页面「清除进度」按钮调用：清空所有缓存
self.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'CLEAR_CACHE') {
        event.waitUntil(
            caches.keys().then(function(keys) {
                return Promise.all(keys.map(function(k) {
                    return caches.delete(k);
                }));
            })
        );
    }
});
