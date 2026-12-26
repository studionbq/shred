/* SHRED — offline worker.
   Bump VERSION whenever index.html changes so phones pick up the new build. */
const VERSION = 'shred-v10';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-64.png'];
const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const FOLDERS = ["Incline_Dumbbell_Press", "Incline_Barbell_Press", "Dumbbell_Bench_Press", "Machine_Bench_Press", "Dumbbell_Incline_Row", "One-Arm_Dumbbell_Row", "Seated_Cable_Rows", "Inverted_Row", "Cable_Crossover", "Butterfly", "Incline_Dumbbell_Flyes", "Dumbbell_Flyes", "Face_Pull", "Reverse_Flyes", "Band_Pull_Apart", "External_Rotation_with_Cable", "Barbell_Hip_Thrust", "Barbell_Glute_Bridge", "Dumbbell_Step_Ups", "Single_Leg_Glute_Bridge", "Dead_Bug", "Hanging_Knee_Raise", "Ab_Roller", "Plank", "Barbell_Bench_Press_-_Medium_Grip", "Pushups", "Wide-Grip_Lat_Pulldown", "Pullups", "Close-Grip_Front_Lat_Pulldown", "Low_Cable_Crossover", "Reverse_Machine_Flyes", "Seated_Bent-Over_Rear_Delt_Raise", "Cable_Rope_Overhead_Triceps_Extension", "Triceps_Pushdown_-_Rope_Attachment", "Lying_Dumbbell_Tricep_Extension", "Dips_-_Triceps_Version", "Leverage_Incline_Chest_Press", "Smith_Machine_Incline_Bench_Press", "Dips_-_Chest_Version", "Decline_Dumbbell_Bench_Press", "Split_Squat_with_Dumbbells", "Dumbbell_Lunges", "Leg_Press", "Side_Bridge", "Goblet_Squat", "Dumbbell_Squat", "Seated_Leg_Curl", "Lying_Leg_Curls", "Seated_Dumbbell_Press", "Side_Lateral_Raise", "Dumbbell_Bicep_Curl", "Hammer_Curls", "Standing_Calf_Raises"];
const ALIAS = { Incline_Barbell_Press: 'Barbell_Incline_Bench_Press_-_Medium_Grip', Hanging_Knee_Raise: 'Knee_Hip_Raise_On_Parallel_Bars' };
const RUNTIME = 'shred-runtime'; // fonts + photos, kept across versions

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache so a new version never stores an old copy
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Page asks for this after load: fetch every exercise photo once, in the background
self.addEventListener('message', (e) => {
  if (e.data !== 'warm') return;
  e.waitUntil(caches.open(RUNTIME).then(async (c) => {
    const urls = FOLDERS.flatMap((f) => [0, 1].map((i) => IMG_BASE + encodeURIComponent(ALIAS[f] || f) + '/' + i + '.jpg'));
    for (let i = 0; i < urls.length; i += 6) {
      await Promise.allSettled(urls.slice(i, i + 6).map(async (u) => {
        if (await c.match(u)) return;
        const res = await fetch(u, { mode: 'cors' });
        if (res.ok) await c.put(u, res);
      }));
    }
  }));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App shell: fresh from the network when there's signal (3s limit), the phone's copy when there isn't
  if (url.origin === location.origin) {
    const key = req.mode === 'navigate' ? './index.html' : req;
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(key, { ignoreSearch: true });
      const net = fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) c.put(key, res.clone()); return res; });
      if (!hit) return net;
      const slow = new Promise((ok) => setTimeout(() => ok(hit), 3000));
      return Promise.race([net.catch(() => hit), slow]);
    }));
    return;
  }

  // Fonts and exercise photos: phone first, network once
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|raw\.githubusercontent\.com)$/.test(url.hostname)) {
    e.respondWith(caches.open(RUNTIME).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      } catch (err) { return hit || Response.error(); }
    }));
  }
});
