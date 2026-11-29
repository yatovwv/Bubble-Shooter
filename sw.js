const CACHE_NAME = "bubble-shooter-v4";

const FILES_TO_CACHE = [
    "./",
    "./index.html",
    "./style.css",
    "./game.js",
    "./manifest.json"
];

self.addEventListener("install", event => {

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(FILES_TO_CACHE))
    );

    self.skipWaiting();
});


self.addEventListener("activate", event => {

    event.waitUntil(
        caches.keys().then(keys => {

            return Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            );

        })
    );

    self.clients.claim();
});


self.addEventListener("fetch", event => {

    if (event.request.method !== "GET") {
        return;
    }

    event.respondWith(

        // cache: "no-cache" → tarayıcının kendi önbelleğini atla,
        // her seferinde sunucuya yeni sürüm var mı diye sor.
        // (Yoksa GitHub Pages yüzünden eski game.js 10 dk kadar gelmeye devam ediyordu.)
        fetch(event.request, { cache: "no-cache" })

            .then(response => {

                const copy = response.clone();

                caches.open(CACHE_NAME)
                    .then(cache => {
                        cache.put(
                            event.request,
                            copy
                        );
                    });

                return response;
            })

            .catch(() => {

                return caches.match(
                    event.request
                );

            })

    );

});