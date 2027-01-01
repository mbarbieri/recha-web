// Le parti dell'app che dipendono dal browser. Il codice Kotlin le chiama attraverso Bridge.kt.
globalThis.ponte = (() => {
    const RATE = 44100;
    // Il sito personale sta sullo stesso dominio: le chiavi dell'app si distinguono dal prefisso.
    const PREFIX = "recha.";

    // Chi arriva da matteo.barbieri.xyz porta con sé i progressi nell'indirizzo, dopo il «#»: quella parte non viene mai inviata in rete.
    // La pagina che li manda è in vecchio-indirizzo/. Gli stessi progressi non si propongono due volte.
    const ARRIVAL = "#progressi=";
    const SETTLED = "recha-passaggio";
    const arrival = receive();

    function receive() {
        if (!location.hash.startsWith(ARRIVAL)) return null;
        const code = location.hash.slice(ARRIVAL.length);
        history.replaceState(null, "", location.pathname + location.search);
        let text;
        try { text = decodeURIComponent(code); } catch { return null; }
        const print = String([...text].reduce((sum, letter) => (Math.imul(sum, 31) + letter.charCodeAt(0)) | 0, text.length));
        // Se il browser non lascia salvare, i progressi arrivano lo stesso e durano finché l'app resta aperta.
        const saved = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
        const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
        if (saved(SETTLED) === print) return null;
        // Le scelte del dispositivo, che nel file dei progressi non ci sono, valgono solo se qui non se ne sono già fatte.
        const choice = (key, valid) => {
            const value = text.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1];
            if (!valid.includes(value) || saved(PREFIX + key) !== null) return false;
            save(PREFIX + key, value);
            return true;
        };
        choice("lingua", ["PHONE", "ITALIAN", "ENGLISH"]);
        choice("aspetto", ["PHONE", "LIGHT", "DARK"]);
        if (choice("statistiche", ["false"])) save("umami.disabled", "1");
        return { text, print };
    }

    let context = null;
    let current = null;
    let microphone = null;

    // Ciò che il browser non lascia salvare, perché lo spazio è pieno o vietato: vale finché l'app resta aperta.
    const unsaved = new Map();
    const savedKeys = () => {
        try { return Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).map((key) => key.slice(PREFIX.length)); } catch { return []; }
    };

    // Una voce in più nella cronologia fa arrivare «indietro» all'app. [held] dice se serve, [releasing] se la si sta togliendo.
    let held = false;
    let releasing = false;
    const hold = () => { if (!history.state?.recha) history.pushState({ recha: true }, ""); };

    // Su iPhone «playback» fa sentire i suoni anche in modalità silenziosa; il microfono richiede l'altro tipo.
    const session = (type) => { if (navigator.audioSession) navigator.audioSession.type = type; };

    function audio() {
        if (!context) {
            session("playback");
            context = new AudioContext({ sampleRate: RATE, latencyHint: "interactive" });
        }
        return context;
    }

    // Dopo una telefonata o un passaggio in secondo piano, su iPhone l'audio può restare muto per sempre: resume() non risponde,
    // oppure lo stato è «running» ma non si sente niente (WebKit 263627, 281566, 291892). Ripararlo non è affidabile:
    // si butta via, e al tocco o al suono successivo audio() ne crea uno nuovo.
    function discard() {
        if (!context) return;
        const old = context;
        context = null;
        current = null;
        old.close().catch(() => {});
    }

    // Il browser lascia suonare solo dopo un tocco. «interrupted» è lo stato di Safari durante e dopo una telefonata.
    const wake = () => {
        if (context?.state === "interrupted") discard();
        if (audio().state !== "running") context.resume().catch(() => {});
    };
    for (const event of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(event, wake, true);

    async function load(path) {
        const response = await fetch(path);
        if (!response.ok) throw new Error(path + ": " + response.status);
        const decoder = new OfflineAudioContext(1, 1, RATE);
        return (await decoder.decodeAudioData(await response.arrayBuffer())).getChannelData(0);
    }

    function stop() {
        if (!current) return;
        const { source, gain } = current;
        current = null;
        // Una dissolvenza brevissima evita lo schiocco.
        gain.gain.setTargetAtTime(0, context.currentTime, 0.004);
        source.stop(context.currentTime + 0.03);
    }

    function closeMicrophone() {
        if (!microphone) return;
        microphone.stream.getTracks().forEach((track) => track.stop());
        microphone.context.close();
        microphone = null;
        session("playback");
    }

    async function openMicrophone() {
        closeMicrophone();
        session("play-and-record");
        try {
            // I filtri pensati per il parlato rovinano le note tenute.
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
            });
            const input = new AudioContext();
            const analyser = input.createAnalyser();
            analyser.fftSize = 8192;
            input.createMediaStreamSource(stream).connect(analyser);
            await input.resume();
            microphone = { stream, context: input, analyser, buffer: new Float32Array(analyser.fftSize) };
            return true;
        } catch (error) {
            session("playback");
            return false;
        }
    }

    const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    function download(file) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }

    async function saveFile(name, text, done) {
        const file = new File([text], name, { type: "text/plain" });
        // Dalla schermata Home di iPhone i download non sono affidabili: il menu Condividi permette di salvare in File.
        if (isApple() && navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file] });
                return done(true);
            } catch (error) {
                if (error.name === "AbortError") return;
            }
        }
        try {
            download(file);
            done(true);
        } catch (error) {
            done(false);
        }
    }

    // Compose risponde quando il dito si alza, prima che il tocco sia finito: aperta in quel momento, la scelta del file a volte
    // non compare. Si aspetta il «click» che chiude il tocco, o poco tempo se non arriva.
    function afterClick(action) {
        const ended = () => {
            clearTimeout(timer);
            removeEventListener("click", ended, true);
            setTimeout(action, 0);
        };
        const timer = setTimeout(ended, 150);
        addEventListener("click", ended, true);
    }

    function openFile(limit, done) {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".txt,text/plain";
        input.hidden = true;
        input.addEventListener("cancel", () => input.remove());
        input.addEventListener("change", () => {
            const file = input.files[0];
            input.remove();
            if (!file) return;
            if (file.size > limit) done(null); else file.text().then(done, () => done(null));
        });
        // Safari apre la scelta del file solo se il campo è nella pagina.
        document.body.append(input);
        afterClick(() => input.click());
    }

    // Umami legge da sé questa chiave a ogni invio: vale anche per le pagine del sito, che sono sullo stesso dominio.
    const STATISTICS_OFF = "umami.disabled";
    // Le prove e le copie dell'app altrove non si contano.
    const counted = ["recha.stratodev.org", "matteo.barbieri.xyz"].includes(location.hostname);
    let statistics = false;
    let started = false;
    // Gli eventi che aspettano lo script. Null se non si può caricare: senza rete o con un blocco non si conta niente.
    let waiting = [];

    function loadStatistics() {
        if (started || !statistics || !counted) return;
        started = true;
        const script = document.createElement("script");
        script.src = "https://cloud.umami.is/script.js";
        script.dataset.websiteId = "2a7e3ef3-5537-4365-923f-dcd58716f8ae";
        // Solo ciò che si invia da qui: nessun ascolto dei tocchi.
        script.dataset.autoTrack = "false";
        script.dataset.excludeSearch = "true";
        // Dopo il «#» possono arrivare i progressi dal vecchio indirizzo: sono già stati tolti, ma non devono partire mai.
        script.dataset.excludeHash = "true";
        script.onload = () => {
            const events = waiting;
            waiting = null;
            globalThis.umami?.track();
            for (const event of events) globalThis.umami?.track(...event);
        };
        script.onerror = () => { waiting = null; };
        document.head.append(script);
    }

    return {
        loadSample: (path, done) => { load(path).then(done, () => done(null)); },
        play(samples) {
            stop();
            const output = audio();
            const buffer = output.createBuffer(1, samples.length, RATE);
            buffer.copyToChannel(samples, 0);
            const source = output.createBufferSource();
            const gain = output.createGain();
            source.buffer = buffer;
            source.connect(gain).connect(output.destination);
            const start = output.currentTime + 0.02;
            const playing = { source, gain, start, moved: performance.now(), last: 0 };
            source.onended = () => { if (current === playing) current = null; };
            source.start(start);
            current = playing;
        },
        position() {
            if (!current) return -1;
            const now = context.currentTime;
            if (now !== current.last) {
                current.last = now;
                current.moved = performance.now();
            } else if (performance.now() - current.moved > 3000) {
                // Se l'uscita audio si blocca non si resta in attesa per sempre, e il prossimo suono ne usa una nuova.
                discard();
                return -1;
            }
            return Math.max(0, now - current.start - (context.outputLatency || context.baseLatency || 0));
        },
        stop,

        openMicrophone: (done) => { openMicrophone().then(done); },
        readMicrophone(window) {
            if (!microphone) return;
            const { analyser, buffer, context: input } = microphone;
            analyser.getFloatTimeDomainData(buffer);
            const ratio = input.sampleRate / RATE;
            const first = buffer.length - 1 - (window.length - 1) * ratio;
            for (let i = 0; i < window.length; i++) {
                const position = first + i * ratio;
                const index = Math.floor(position);
                const next = buffer[Math.min(index + 1, buffer.length - 1)];
                window[i] = buffer[index] + (next - buffer[index]) * (position - index);
            }
        },
        closeMicrophone,

        saveFile,
        openFile,

        arrived: () => arrival?.text ?? null,
        settled: () => { try { if (arrival) localStorage.setItem(SETTLED, arrival.print); } catch {} },

        keys: () => [...new Set([...savedKeys(), ...unsaved.keys()])].join("\n"),
        read: (key) => {
            if (unsaved.has(key)) return unsaved.get(key);
            try { return localStorage.getItem(PREFIX + key); } catch { return null; }
        },
        write(key, value) {
            try {
                localStorage.setItem(PREFIX + key, value);
                unsaved.delete(key);
            } catch {
                unsaved.set(key, value);
            }
        },
        remove(key) {
            unsaved.delete(key);
            try { localStorage.removeItem(PREFIX + key); } catch {}
        },
        cannotSave: () => unsaved.size > 0,

        setStatistics(on) {
            statistics = on;
            try { if (on) localStorage.removeItem(STATISTICS_OFF); else localStorage.setItem(STATISTICS_OFF, "1"); } catch {}
            if (!on && waiting) waiting = [];
            // All'avvio si aspetta che l'app sia pronta: prima viene lei.
            if (!document.getElementById("attesa")) loadStatistics();
        },
        sendStatistic(name, kind, track, stage) {
            if (!statistics || !counted) return;
            const event = [name, { tipo: kind, ...(track && { percorso: track }), ...(stage && { livello: stage }) }];
            if (waiting) waiting.push(event); else globalThis.umami?.track(...event);
        },

        languages: () => navigator.languages.join(","),
        setLanguage: (code) => { document.documentElement.lang = code; },
        setDark: (dark) => globalThis.tema.setDark(dark),
        uptimeMillis: () => performance.now(),
        onVisible(changed) {
            document.addEventListener("visibilitychange", () => {
                // In secondo piano non suona niente: al ritorno si riparte da un audio nuovo.
                discard();
                changed(!document.hidden);
            });
        },
        onBack(pressed) {
            addEventListener("popstate", () => {
                if (!releasing) return pressed();
                releasing = false;
                // Intanto si è aperta un'altra schermata.
                if (held) hold();
            });
        },
        holdBack() {
            held = true;
            if (!releasing) hold();
        },
        releaseBack() {
            held = false;
            // Passando da una schermata all'altra la prossima si prenota subito dopo.
            setTimeout(() => {
                if (held || releasing || !history.state?.recha) return;
                releasing = true;
                history.back();
            }, 100);
        },
        needsInstall() {
            return isApple() && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches;
        },
        bottomInset: () => parseFloat(getComputedStyle(document.documentElement).paddingBottom) || 0,
        ready() {
            // Due fotogrammi dopo: la prima schermata è disegnata e sotto non si vede più il bianco.
            requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("attesa")?.remove()));
            // Chiede al browser di non cancellare i progressi quando lo spazio scarseggia.
            navigator.storage?.persist?.().catch(() => {});
            loadStatistics();
        },
    };
})();
