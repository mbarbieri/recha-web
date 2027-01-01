// Tiene l'app sul dispositivo, così si apre anche senza rete. FILES e LARGE li scrive la build: percorso e impronta di ogni file.
const FILES = {"6e23e5428398b92da386.wasm":"46caff5f7835","composeResources/app.recha.resources/drawable/fennec.xml":"20bdb8f18080","composeResources/app.recha.resources/drawable/fennec_100.xml":"336cde5f64e3","composeResources/app.recha.resources/drawable/fennec_1000.xml":"d24fba959ed0","composeResources/app.recha.resources/drawable/fennec_200.xml":"06aa9cf9e387","composeResources/app.recha.resources/drawable/fennec_400.xml":"a4a90a303f18","composeResources/app.recha.resources/drawable/fennec_600.xml":"ed8d744f35ec","composeResources/app.recha.resources/drawable/fennec_800.xml":"5c035fb3df95","composeResources/app.recha.resources/drawable/fennec_felice.xml":"999ba725774e","composeResources/app.recha.resources/drawable/fennec_festa_100.xml":"49ad9f69e3b1","composeResources/app.recha.resources/drawable/fennec_festa_30.xml":"dc7853e99f19","composeResources/app.recha.resources/drawable/fennec_festa_7.xml":"717a5c652073","composeResources/app.recha.resources/font/figtree_400.ttf":"4e2e9876c4a9","composeResources/app.recha.resources/font/figtree_600.ttf":"1b76aae525b5","composeResources/app.recha.resources/font/figtree_700.ttf":"183bf1a85237","composeResources/app.recha.resources/font/fredoka_600.ttf":"4a9cccc02cf0","composeResources/app.recha.resources/font/noto_music.ttf":"98419ebc2a19","fennec.svg":"9b14af27739c","icone/192.png":"cab1fd2049ec","icone/512.png":"8a316b197e75","icone/apple-180.png":"0251cc03a8e5","index.html":"0e7c9603b78c","manifest.webmanifest":"b9693057fff2","ponte.js":"48e6cf7be17b","recha.js":"3e29dafa8775","suoni/clarinet/42.flac":"f5e93fb13963","suoni/clarinet/48.flac":"5848c6ecf0fd","suoni/clarinet/54.flac":"99844aa51783","suoni/clarinet/60.flac":"c617797c4ad2","suoni/clarinet/66.flac":"547b33850a1d","suoni/clarinet/72.flac":"0071cddb4ef4","suoni/clarinet/78.flac":"23b51f0f4571","suoni/clarinet/84.flac":"d63e32e86c9b","suoni/electric/41.flac":"c5ca501368fb","suoni/electric/45.flac":"d35ea236cba4","suoni/electric/48.flac":"62156f977e34","suoni/electric/52.flac":"8f540279aa75","suoni/electric/55.flac":"73c43b6b65b1","suoni/electric/59.flac":"51841c19ffa6","suoni/electric/64.flac":"b6d2aed5f1ab","suoni/electric/67.flac":"1bc3f648de25","suoni/electric/71.flac":"2c4eb253a212","suoni/electric/74.flac":"e71c95d40a97","suoni/electric/77.flac":"3c58beae27ef","suoni/guitar/42.flac":"862af4c137d0","suoni/guitar/48.flac":"ff0849baadc4","suoni/guitar/54.flac":"0e59ef791d67","suoni/guitar/60.flac":"993ab6d96d50","suoni/guitar/66.flac":"0f94951ed0f3","suoni/guitar/72.flac":"803fade243d2","suoni/guitar/78.flac":"75ab2bebf849","suoni/guitar/84.flac":"3eb4f56e26ec","suoni/piano/42.flac":"a67cd9c59e4d","suoni/piano/45.flac":"bea247842366","suoni/piano/48.flac":"324db3e561b2","suoni/piano/51.flac":"cb9a111dc11c","suoni/piano/54.flac":"1204cc428065","suoni/piano/57.flac":"c7d5c26d0e55","suoni/piano/60.flac":"c6b9252caf2e","suoni/piano/63.flac":"087d0f7e5b66","suoni/piano/66.flac":"b0223965340a","suoni/piano/69.flac":"6144f3196209","suoni/piano/72.flac":"bd28eafff8cc","suoni/piano/75.flac":"937a90fe78b5","suoni/piano/78.flac":"3a2517beee89","suoni/piano/81.flac":"8bf6196621db","suoni/vibraphone/42.flac":"5ba280b5d10d","suoni/vibraphone/48.flac":"632afe923d99","suoni/vibraphone/54.flac":"77afba548cbc","suoni/vibraphone/60.flac":"24e9b0ab2fa2","suoni/vibraphone/66.flac":"bd3049f74549","suoni/vibraphone/72.flac":"e2b1d7f82b11","suoni/vibraphone/78.flac":"08503e0659e9","suoni/vibraphone/84.flac":"3673dacd872c"};
const LARGE = { wasm: {"1cb9c26a7e0a4eca11e5.wasm":"57fca6b91c2a","originWasmRecha.js":"4646bfc839d6"}, js: {"originJsRecha.js":"778aa388db15"} };
const CACHE = "recha";

// Lo stesso controllo di recha.js: ogni browser scarica solo la versione che sa usare.
const modern = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 95, 1, 120, 0]));
const wanted = { ...FILES, ...(modern ? LARGE.wasm : LARGE.js) };
const key = (path) => new URL(`${path}?v=${wanted[path]}`, registration.scope).href;

// La versione nuova si scarica tutta prima di sostituire la vecchia, che intanto continua a funzionare.
addEventListener("install", (event) => event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(Object.keys(wanted).map(async (path) => {
        if (await cache.match(key(path))) return;
        const response = await fetch(key(path), { cache: "no-cache" });
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        await cache.put(key(path), response);
    }));
})()));

addEventListener("activate", (event) => event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const keep = new Set(Object.keys(wanted).map(key));
    for (const request of await cache.keys()) if (!keep.has(request.url)) await cache.delete(request);
})()));

addEventListener("fetch", (event) => {
    if (event.request.method !== "GET" || !event.request.url.startsWith(registration.scope)) return;
    const path = decodeURIComponent(new URL(event.request.url).pathname.slice(new URL(registration.scope).pathname.length)) || "index.html";
    if (!(path in wanted)) return;
    event.respondWith(caches.open(CACHE).then((cache) => cache.match(key(path))).then((saved) => saved ?? fetch(event.request)));
});
