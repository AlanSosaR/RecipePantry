/**
 * RecipePantry Service Worker (v589) - PASSIVE
 * Soporte Offline Total + Sync Background
 */

const VERSION = 'v1134';
const BUILD_ID = 'v1134';
const CACHE_NAME = `recipe-pantry-v1134`;
const STATIC_CACHE = 'static-v1134';
const DATA_CACHE = 'data-v1134';
const STORAGE_IMG_CACHE = 'rp-storage-images-v1';
// Recursos esenciales para la App Shell
const STATIC_RESOURCES = [
    '/',
    '/index.html',
    '/profile',
    '/profile.html',
    '/recipe-detail',
    '/recipe-detail.html',
    '/recipe-form',
    '/recipe-form.html',
    '/nota-form',
    '/nota-form.html',
    '/notas',
    '/notas.html',
    '/ocr',
    '/manifest.webmanifest',
    '/js/auth.js',
    '/js/db.js',
    '/js/localdb.js',
    '/js/dashboard.js',
    '/js/sw-register.js',
    '/js/config.js',
    '/js/supabase-client.js',
    '/js/i18n.js',
    '/js/utils.js',
    '/js/m3-loading-indicator.js',
    '/js/ui.js',
    '/js/recipe-detail.js',
    '/js/recipe-form.js',
    '/js/sync-manager.js',
    '/js/notifications.js',
    '/js/core/firebase.js',
    '/js/core/push.js',
    '/js/pwa-install.js',
    '/js/gemini-client.js',
    '/js/allergen-data.js',
    '/js/menu-data.js',
    '/js/restaurant-menu.js',
    '/js/help-modal.js',
    '/js/admin-users.js',
    '/js/suppliers-manager.js',
    '/js/tasks-manager.js',
    '/css/styles.css',
    '/css/components.css',
    '/js/lib/pdf.min.js',
    '/js/lib/jspdf.umd.min.js',
    '/js/lib/pdf.worker.min.js',
    '/assets/icons/icon.svg',
    '/assets/images/stanleys-logo.png',
    '/assets/pdf/stanleys-main-menu.pdf',
    '/assets/pdf/stanleys-sunday-menu.pdf',
    'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
    'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap',
    'https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap'
];

// Helper to ensure we always return a valid and "clean" Response.
// Browsers block redirected responses from SW for navigation requests if not handled properly.
const cleanResponse = async (response) => {
    if (!response) return response;
    // If the response is redirected, we MUST create a new response from its body to strip the redirected flag.
    if (response.redirected) {
        const body = await response.blob();
        return new Response(body, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers
        });
    }
    return response;
};

const createErrorResponse = (message, status = 503) => {
    return new Response(JSON.stringify({ error: message, status }), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });
};

// 1. Instalación: Pre-caché
self.addEventListener('install', (event) => {
    // skipWaiting para que el nuevo SW tome control inmediatamente y rompa el caché viejo
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log(`[SW] Instalando versión ${CACHE_NAME}...`);
            return cache.addAll(STATIC_RESOURCES);
        })
    );
});

// 2. Activación: Limpieza y Reclamo (v482)
self.addEventListener('activate', (event) => {
    console.log(`[SW] Activado (v${BUILD_ID})`);
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME && cacheName !== STORAGE_IMG_CACHE) {
                        console.log('[SW] Borrando caché antiguo:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(async () => {
            // Limpieza estricta: borrar de Cache Storage cualquier URL de Supabase atrapada
            try {
                const currentCache = await caches.open(CACHE_NAME);
                const keys = await currentCache.keys();
                for (const req of keys) {
                    if (req.url.includes('supabase.co') || req.url.includes('/rest/v1/')) {
                        await currentCache.delete(req);
                    }
                }
            } catch (e) {}
            return self.clients.claim();
        })
    );
});

// 3. Estrategia de Fetch (Stale-While-Revalidate + Robusta)
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (!request.url.startsWith('http')) return;

    // Caché Cache-First dedicado para imágenes públicas inmutables de Supabase Storage
    // (evita re-descargar fotos de 1MB+ en cada render por el header no-cache de Storage)
    const isSupabasePublicImage =
        request.method === 'GET' &&
        url.hostname.includes('supabase.co') &&
        url.pathname.includes('/storage/v1/object/public/') &&
        (/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(url.pathname) || url.pathname.includes('/supplier-items/'));

    if (isSupabasePublicImage) {
        event.respondWith(
            caches.open(STORAGE_IMG_CACHE).then(async (cache) => {
                const cached = await cache.match(request);
                if (cached) return cached;
                try {
                    const networkRes = await fetch(request);
                    if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
                        cache.put(request, networkRes.clone());
                    }
                    return networkRes;
                } catch (err) {
                    return cached || Response.error();
                }
            })
        );
        return;
    }

    // ⚡ CRÍTICO: NUNCA interceptar ni cachear peticiones a Supabase REST o auth en el Service Worker.
    // La sincronización y soporte offline de datos se gestiona exclusivamente por IndexedDB (localDB.js).
    if (url.hostname.includes('supabase.co') || 
        url.pathname.includes('/rest/v1/') || 
        url.pathname.includes('/auth/v1/')) {
        return; // Pasa directo a la red sin pasar por el Cache Storage
    }

    // v482: SIEMPRE intentar Red Primero para index.html y ocr.html / ocr
    const isNavigation = (request.mode === 'navigate' || 
                          url.pathname.endsWith('/') || 
                          url.pathname.endsWith('index.html') || 
                          url.pathname.endsWith('ocr.html') ||
                          url.pathname === '/ocr' ||
                          url.pathname.endsWith('/ocr'));

    if (isNavigation) {
        console.log(`[SW] Navigation Request (v${BUILD_ID}): Forcing Network First...`);
        event.respondWith(
            fetch(request, { cache: 'no-store' })
                .then(async (response) => {
                    if (response && (response.status === 200 || response.ok) && response.type !== 'opaqueredirect') {
                        const copy = response.clone();
                        // Cache by pathname only (ignoreSearch) so /nota-form?type=text and /nota-form?id=x share the same cache entry
                        const cacheKey = new Request(url.pathname, { headers: request.headers });
                        caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
                        return cleanResponse(response);
                    }
                    if (response && response.redirected) {
                        return cleanResponse(response);
                    }
                    return response;
                })
                .catch(async () => {
                    const cache = await caches.open(CACHE_NAME);
                    const pathname = url.pathname;
                    const rootFallback = (await cache.match('/index.html', { ignoreSearch: true })) || (await cache.match('/', { ignoreSearch: true }));

                    let fallback;
                    if (pathname.includes('recipe-detail')) {
                        fallback = (await cache.match('/recipe-detail.html', { ignoreSearch: true })) || (await cache.match('/recipe-detail', { ignoreSearch: true })) || rootFallback;
                    } else if (pathname.includes('recipe-form')) {
                        fallback = (await cache.match('/recipe-form.html', { ignoreSearch: true })) || (await cache.match('/recipe-form', { ignoreSearch: true })) || rootFallback;
                    } else if (pathname.includes('nota-form')) {
                        fallback = (await cache.match('/nota-form.html', { ignoreSearch: true })) || (await cache.match('/nota-form', { ignoreSearch: true })) || rootFallback;
                    } else if (pathname.includes('notas')) {
                        fallback = (await cache.match('/notas.html', { ignoreSearch: true })) || (await cache.match('/notas', { ignoreSearch: true })) || rootFallback;
                    } else {
                        fallback = rootFallback || createErrorResponse('Offline: Resource not in cache');
                    }
                    return cleanResponse(fallback);
                })
        );
        return;
    }

    // Estrategia para Assets Externos (Google Fonts, CDNs)
    const isGoogleFontsCSS = url.hostname.includes('fonts.googleapis.com');
    const isExternalAsset = url.hostname.includes('fonts.gstatic.com') ||
                          url.hostname.includes('cdn.jsdelivr.net');

    if (isGoogleFontsCSS || isExternalAsset) {
        // v225: NO usar ignoreSearch para el CSS de Google Fonts (googleapis) 
        // porque distintas familias tienen distintas queries.
        const useIgnoreSearch = !isGoogleFontsCSS;
        
        event.respondWith(
            caches.match(request, { ignoreSearch: useIgnoreSearch }).then((cachedResponse) => {
                if (cachedResponse) return cachedResponse;
                return fetch(request).then((networkResponse) => {
                    if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                }).catch(() => createErrorResponse('External asset not available offline', 404));
            })
        );
        return;
    }

    // Estrategia para API de Recetas: Network First (v210)
    if (url.pathname.includes('/api/recipes')) {
        event.respondWith(
            fetch(request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                })
                .catch(async () => {
                    const cachedResponse = await caches.match(request, { ignoreSearch: true });
                    return cachedResponse || createErrorResponse('Offline: API data not in cache', 404);
                })
        );
        return;
    }

    // v266: Estrategia para JS y CSS: Network First para actualizar de inmediato
    const isStaticAsset = url.pathname.endsWith('.js') || url.pathname.endsWith('.css');
    
    if (isStaticAsset) {
        event.respondWith(
            fetch(request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                })
                .catch(async () => {
                    const cachedResponse = await caches.match(request);
                    return cachedResponse || createErrorResponse('Offline: Asset not in cache');
                })
        );
        return;
    }

    // Estrategia General: Stale-While-Revalidate (Imágenes y Assets Generales)
    event.respondWith(
        caches.match(request).then((cachedResponse) => {
            const fetchPromise = fetch(request).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200 && request.method === 'GET') {
                    const copy = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return networkResponse;
            }).catch(() => null);

            return cachedResponse || fetchPromise.then(res => res || createErrorResponse('Resource not available offline'));
        })
    );
});

// 4. Mensajería
self.addEventListener('message', (event) => {
    // Aceptar tanto { type: 'SKIP_WAITING' } como { action: 'skipWaiting' } para compatibilidad
    if (event.data && (event.data.type === 'SKIP_WAITING' || event.data.action === 'skipWaiting')) {
        self.skipWaiting();
    }
});

// 5. Gestión de Notificaciones
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    if (event.notification.tag === 'app-update') {
        self.skipWaiting();
        event.waitUntil(
            self.clients.matchAll({ type: 'window' }).then((clientsArr) => {
                if (clientsArr.length > 0) {
                    clientsArr[0].focus();
                    clientsArr[0].navigate(clientsArr[0].url);
                }
            })
        );
        return;
    }

    // Click en notificación push (FCM)
    const targetUrl = event.notification.data?.url || '/';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
            const existingClient = clientsArr.find((c) => c.url.includes(self.location.origin));
            if (existingClient && 'focus' in existingClient) {
                if (targetUrl !== '/') existingClient.navigate(targetUrl);
                return existingClient.focus();
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
        })
    );
});

// 6. Firebase Cloud Messaging (FCM Background Handler)
try {
    // 1. Intentar cargar configuración local si existe
    try { importScripts('/js/core/firebase-sw-config.js'); } catch (e) {}

    // 2. Si no está en local, cargar desde endpoint seguro
    if (!self.FIREBASE_CONFIG || !self.FIREBASE_CONFIG.apiKey) {
        try { importScripts('/api/firebase-sw-config.js'); } catch (e) {}
    }

    if (self.FIREBASE_CONFIG && self.FIREBASE_CONFIG.apiKey) {
        importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
        importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

        if (!firebase.apps.length) {
            firebase.initializeApp(self.FIREBASE_CONFIG);
        }
        const messaging = firebase.messaging();

        messaging.onBackgroundMessage((payload) => {
            console.log('[FCM SW] onBackgroundMessage recibido:', payload);

            const title = payload.notification?.title || payload.data?.title || 'Recipe Pantry';
            const body  = payload.notification?.body  || payload.data?.body  || 'Tienes una nueva notificación';
            const url   = payload.data?.url   || '/';
            const tag   = payload.data?.notification_id ? `rp-${payload.data.notification_id}` : (payload.data?.tag || 'rp-push');

            const options = {
                body,
                icon:             '/assets/icons/manifest-icon-192.maskable.png',
                badge:            '/assets/icons/favicon-196.png',
                data:             { url, ...payload.data },
                requireInteraction: true,
                tag:              tag,
                renotify:         false,
                vibrate:          [200, 100, 200]
            };

            self.registration.showNotification(title, options);
        });
    }
} catch (e) {
    console.warn('[SW] Firebase background messaging no inicializado:', e);
}

// Fallback nativo para eventos push (evita duplicados si viene de FCM)
self.addEventListener('push', (event) => {
    if (!event.data) return;
    let payload = {};
    try {
        payload = event.data.json();
    } catch (e) {
        return;
    }

    if (payload.fcmMessageId || payload.notification || payload.data?.fcmMessageId) return;

    const title = payload.data?.title || 'Recipe Pantry';
    const body  = payload.data?.body  || 'Tienes una nueva notificación';
    const url   = payload.data?.url   || '/';
    const tag   = payload.data?.notification_id ? `rp-${payload.data.notification_id}` : 'rp-push-fallback';

    const options = {
        body,
        icon:             '/assets/icons/manifest-icon-192.maskable.png',
        badge:            '/assets/icons/favicon-196.png',
        data:             { url, ...payload.data },
        requireInteraction: true,
        tag:              tag,
        renotify:         false,
        vibrate:          [200, 100, 200]
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

// Manejador al hacer clic en la notificación push
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = event.notification.data?.url || '/';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if ('focus' in client) {
                    client.postMessage({
                        type: 'PUSH_CLICKED',
                        data: event.notification.data
                    });
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
        })
    );
});

