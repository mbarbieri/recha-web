// La domanda in cima alla pagina: quattro accordi, poi una nota da riconoscere tra i gradi da 1 a 5.
(() => {
  const TEXTS = {
    it: {
      listen: "Ascolta", again: "Riascolta", next: "Un’altra nota",
      ask: ["Che numero è l’ultima nota?", "Confrontala con l’1, la nota di casa. Puoi riascoltare quanto vuoi."],
      right: (answer) => `Giusto, è ${answer}!`,
      wrong: (answer, given) => `Era ${answer}, non ${given}`,
      compare: "Riascolta la differenza.",
      names: ["l’1", "il 2", "il 3", "il 4", "il 5"],
      why: [
        "È la nota di casa: la musica si ferma lì e non chiede altro.",
        "Sta appena sopra l’1 e vorrebbe tornarci.",
        "È stabile e luminoso: dice che siamo in maggiore.",
        "Resta sospeso, e tende a scendere sul 3.",
        "È forte e aperto, la nota più stabile dopo l’1.",
      ],
      silent: ["Qui non riesco a suonare", "Il browser non ha caricato i suoni. Prova a ricaricare la pagina."],
    },
    en: {
      listen: "Listen", again: "Listen again", next: "Another note",
      ask: ["Which number is the last note?", "Compare it with home, the 1. Listen again as often as you like."],
      right: (answer) => `Correct, it’s ${answer}!`,
      wrong: (answer, given) => `It was ${answer}, not ${given}`,
      compare: "Listen to the difference.",
      names: ["the 1", "the 2", "the 3", "the 4", "the 5"],
      why: [
        "It’s home: the music settles there and asks for nothing more.",
        "It sits just above home and wants to go back.",
        "It’s stable and bright: it tells you the key is major.",
        "It hangs in the air, and leans down towards the 3.",
        "It’s strong and open, the most stable note after home.",
      ],
      silent: ["I can’t play sounds here", "Your browser didn’t load the sounds. Try reloading the page."],
    },
  };
  const text = TEXTS[document.documentElement.lang] ?? TEXTS.en;

  const SAMPLES = [45, 51, 57, 63, 69];
  const MAJOR = [0, 2, 4, 5, 7];
  const CADENCE = [[-12, 0, 4, 7], [-7, 0, 5, 9], [-5, -1, 2, 7], [-12, 0, 4, 7]]; // I, IV, V, I
  const CHORD_SECONDS = 0.6;
  const AUDIO = new URL("../audio/", document.currentScript.src);

  const find = (id) => document.getElementById(id);
  const listenButton = find("listen");
  const feedback = find("feedback");
  const steps = [...document.querySelectorAll(".step")];
  const random = (count) => Math.floor(Math.random() * count);

  let phase = "idle"; // idle, ask, done
  let tonic = 60;
  let answer = random(5);
  let given = null;
  let context = null;
  let loading = null;
  let sounding = [];
  let request = 0;
  let dimming = 0;

  async function load() {
    const buffers = await Promise.all(SAMPLES.map(async (midi) => {
      const response = await fetch(new URL(`${midi}.mp3`, AUDIO));
      if (!response.ok) throw new Error(`${midi}.mp3: ${response.status}`);
      return context.decodeAudioData(await response.arrayBuffer());
    }));
    return new Map(SAMPLES.map((midi, i) => [midi, buffers[i]]));
  }

  // Il browser permette il suono solo dopo un tocco: contesto e campioni nascono al primo.
  function prepare() {
    context ??= new AudioContext();
    if (context.state !== "running") context.resume();
    loading ??= load().catch((error) => { loading = null; throw error; });
    return loading;
  }

  function silence() {
    clearTimeout(dimming);
    steps.forEach((step) => step.classList.remove("playing"));
    sounding.forEach((source) => source.stop());
    sounding = [];
  }

  function note(samples, midi, start, seconds, volume) {
    const nearest = SAMPLES.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
    const source = context.createBufferSource();
    source.buffer = samples.get(nearest);
    source.playbackRate.value = 2 ** ((midi - nearest) / 12);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.setValueAtTime(volume, start + seconds);
    gain.gain.linearRampToValueAtTime(0, start + seconds + 0.25);
    source.connect(gain).connect(context.destination);
    source.start(start);
    source.stop(start + seconds + 0.3);
    sounding.push(source);
  }

  // Se nel frattempo è arrivato un altro tocco, vale solo l'ultimo.
  async function play(score) {
    silence();
    const mine = ++request;
    try {
      const samples = await prepare();
      if (mine === request) score(samples, context.currentTime + 0.05);
    } catch (error) {
      console.error(error);
      show("", ...text.silent);
    }
  }

  function playStep(index) {
    return play((samples, start) => {
      note(samples, tonic + MAJOR[index], start, 1, 1.3);
      steps[index].classList.add("playing");
      dimming = setTimeout(() => steps[index].classList.remove("playing"), 700);
    });
  }

  function playQuestion() {
    return play((samples, start) => {
      CADENCE.forEach((chord, i) => chord.forEach((offset) => note(samples, tonic + offset, start + i * CHORD_SECONDS, 0.5, 0.65)));
      note(samples, tonic + MAJOR[answer], start + CADENCE.length * CHORD_SECONDS + 0.5, 1.3, 1.3);
    });
  }

  function show(kind, title, detail) {
    feedback.className = `feedback ${kind}`;
    find("feedback-title").textContent = title;
    find("feedback-detail").textContent = detail;
  }

  function render() {
    const right = phase === "done" && given === answer;
    const wrong = phase === "done" && given !== answer;
    steps.forEach((step, i) => {
      step.classList.toggle("right", phase === "done" && i === answer);
      step.classList.toggle("wrong", wrong && i === given);
      step.classList.toggle("faded", phase === "done" && i !== answer && i !== given);
    });
    find("fennec").hidden = right;
    find("fennec-happy").hidden = !right;
    find("compare").hidden = !wrong;
    find("listen-label").textContent = phase === "ask" ? text.again : phase === "done" ? text.next : text.listen;
    if (phase === "ask") show("", ...text.ask);
    if (right) show("good", text.right(text.names[answer]), text.why[answer]);
    if (wrong) show("bad", text.wrong(text.names[answer], text.names[given]), `${text.why[answer]} ${text.compare}`);
  }

  listenButton.addEventListener("click", () => {
    if (phase === "done") {
      answer = (answer + 1 + random(4)) % 5; // mai due volte di fila lo stesso grado
      tonic = 57 + random(6);
    }
    phase = "ask";
    given = null;
    render();
    playQuestion();
  });
  steps.forEach((step, index) => step.addEventListener("click", () => {
    if (phase === "ask") {
      phase = "done";
      given = index;
      render();
    }
    playStep(index);
  }));
  find("play-given").addEventListener("click", () => playStep(given));
  find("play-answer").addEventListener("click", () => playStep(answer));
})();
