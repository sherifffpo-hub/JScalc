# Going online: accounts, sync, friends

> **Now:** a small private server for two people is in place (README → Private server, `server/private-server.sql`, `EC.server` in `js/cloud.js`). It shares the study room, projects, chat and files by access code. The full plan below (accounts and every user's data online) is still for later.

Today the study system keeps everything on the device:

| What | Where it lives now | File |
|---|---|---|
| Accounts (name + character) | `localStorage` `ec.accounts`, `ec.uid` | `js/cloud.js` (`EC.auth`) |
| Your data (courses, timetable, attendance, study log, lectures, exams, tasks, settings, timer) | `localStorage` `ec.u.<uid>.<collection>` | `js/cloud.js` (`EC.db`) |
| Shared data (projects, chat, file list, saved items) | `localStorage` `ec.s.<collection>` | `js/cloud.js` (`EC.shared`) |
| Project files | IndexedDB `jscalc-files` | `js/cloud.js` (`EC.files`) |
| Study-room presence | `BroadcastChannel('jscalc-net')`: tabs of this browser only | `js/cloud.js` (`EC.net`) |

So the study room and projects already work between tabs and between the accounts on one device.
To make them work between friends on different devices, replace **only `js/cloud.js`**. The screens
(`study.js`, `social.js`) talk only to `EC.auth`, `EC.db`, `EC.shared`, `EC.files`, `EC.net` and `EC.onData`.

The plan below uses Firebase (free Spark plan is enough to start). Supabase works the same way
(Postgres tables + Row Level Security + Realtime + Storage); the mapping is given at the end.

## 1. Services

| Need | Firebase service |
|---|---|
| Sign-up / sign-in | Authentication: e-mail + password, Google |
| Per-user and shared documents | Cloud Firestore |
| Project files | Cloud Storage |
| "Who is at the table now" | Realtime Database (`onDisconnect` removes people who close the tab) |
| Hosting | GitHub Pages can stay; add the site's domain to Auth → Authorized domains |

## 2. Data model (Firestore)

```
users/{uid}                          { name, avatar{...}, created, settings{dailyMin, absenceLimit, scale}, firstUse }
users/{uid}/courses/{id}             { code, name, color, kind, cwWeight, target, grade, order }
users/{uid}/slots/{id}               { course, day (0 = Sunday), from, to, type, room }
users/{uid}/attendance/{date_slotId} { date, slot, course, status: present|absent|cancelled }
users/{uid}/studylog/{id}            { date, course, minutes, focus, mode, lecture, note, createdAt }
users/{uid}/lectures/{id}            { course, n, title, status 0|1|2, studiedAt, revisedAt, reviews[] }
users/{uid}/exams/{id}               { course, kind mid|final|cw, title, date, time, max, weight, score, todo[], lectures[] }
users/{uid}/tasks/{id}               { title, difficulty, xp, course, start, end, done, doneAt, noPenalty, note, created }
users/{uid}/state/timer              { ...focus timer (timestamps) }       // so the timer follows you between devices

profiles/{uid}                       { name, avatar, level, rank }         // public card friends can see; written by the owner

projects/{pid}                       { name, owner, members[uid], code, color, created, last }
projects/{pid}/messages/{id}         { uid, text, at }
projects/{pid}/files/{id}            { kind: file|folder, name, folder, type, size, by, at, path }  // path in Storage
projects/{pid}/saved/{id}            { title, url, body, by, at, pin }
inviteCodes/{code}                   { pid }                               // join by code without listing all projects
```

XP is **not stored**: `studyCore.computeXP` recomputes it from the data, so there is nothing to cheat
or to fix after an edit. `profiles/{uid}.level` is only a display copy the client updates.

Realtime Database (presence):

```
rooms/{code}/{uid}  { name, avatar, status: study|sleep, mins, at }    // set with onDisconnect().remove()
```

## 3. Security rules

Firestore:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function signedIn() { return request.auth != null; }
    function isMember(pid) { return signedIn() && request.auth.uid in get(/databases/$(db)/documents/projects/$(pid)).data.members; }

    match /users/{uid}/{document=**} { allow read, write: if signedIn() && request.auth.uid == uid; }
    match /profiles/{uid} { allow read: if signedIn(); allow write: if signedIn() && request.auth.uid == uid; }

    match /projects/{pid} {
      allow read: if isMember(pid);
      allow create: if signedIn() && request.resource.data.owner == request.auth.uid
                    && request.resource.data.members == [request.auth.uid];
      // members may only add or remove themselves; the owner may change anything
      allow update: if signedIn() && (resource.data.owner == request.auth.uid
                    || request.resource.data.diff(resource.data).affectedKeys().hasOnly(['members', 'last']));
      allow delete: if signedIn() && resource.data.owner == request.auth.uid;
      match /{sub}/{id} {
        allow read: if isMember(pid);
        allow create: if isMember(pid) && (request.resource.data.uid == request.auth.uid || request.resource.data.by == request.auth.uid);
        allow update, delete: if isMember(pid) && (resource.data.uid == request.auth.uid || resource.data.by == request.auth.uid
                              || get(/databases/$(db)/documents/projects/$(pid)).data.owner == request.auth.uid);
      }
    }
    match /inviteCodes/{code} { allow get: if signedIn(); allow create: if signedIn(); }
  }
}
```

Joining by code: read `inviteCodes/{code}` → add yourself to `projects/{pid}.members` (allowed by the
`members` rule above). For stricter control use a Cloud Function `joinProject(code)` instead.

Storage:

```
service firebase.storage {
  match /b/{bucket}/o {
    match /projects/{pid}/{file=**} {
      allow read: if request.auth != null && request.auth.uid in firestore.get(/databases/(default)/documents/projects/$(pid)).data.members;
      allow write: if request.auth != null && request.resource.size < 50 * 1024 * 1024
                   && request.auth.uid in firestore.get(/databases/(default)/documents/projects/$(pid)).data.members;
    }
  }
}
```

Realtime Database:

```
{ "rules": { "rooms": { "$code": { ".read": "auth != null",
    "$uid": { ".write": "auth != null && auth.uid == $uid" } } } } }
```

## 4. Replacing `js/cloud.js`

Keep the same API; only the inside changes.

| Today | Online |
|---|---|
| `EC.auth.signUp(name, avatar)` | `createUserWithEmailAndPassword` (or Google), then write `users/{uid}` and `profiles/{uid}`; the sign-up screen gains e-mail and password fields |
| `EC.auth.signIn(id)` / `signOut()` / `current()` | `signInWithEmailAndPassword` / `signOut` / cached `onAuthStateChanged` user + profile |
| `EC.db.all/get/put/del/replace(col)` | a local cache filled by `onSnapshot(collection(users/{uid}/col))`; `put` → `setDoc`, `del` → `deleteDoc`, `replace` → `writeBatch`. Turn on `enableIndexedDbPersistence` so it works offline |
| `EC.db.getVal/setVal(name)` | `users/{uid}` fields (`settings`, `firstUse`) and `users/{uid}/state/timer` |
| `EC.shared` collections `projects`, `msg.<pid>`, `files.<pid>`, `saved.<pid>` | `projects` (query `where('members', 'array-contains', uid)`), `projects/{pid}/messages`, `/files`, `/saved` |
| `EC.files.put/get/del(id)` | `uploadBytes` / `getDownloadURL` / `deleteObject` on `projects/{pid}/{id}` |
| `EC.net.send/on` (room presence) | `set(ref(rtdb, rooms/{code}/{uid}))` + `onDisconnect().remove()`; `onValue(rooms/{code})` feeds the room as `state` / `bye` messages |
| `EC.onData(fn)` | call `fn(scope, col)` from every `onSnapshot` |

The calls stay synchronous for the screens because they read the snapshot cache.

## 5. Before publishing

- Firebase config (`apiKey` etc.) is public by design; the rules above are what protect the data.
- Turn on App Check (reCAPTCHA v3) to block scripted abuse.
- Chat and saved-item text is already escaped when shown, and saved links only open `http(s)`.
- Add a "Delete my account" that removes `users/{uid}`, `profiles/{uid}` and the Auth user (a small Cloud Function).
- Data export (Me → Export my data) already gives the user a JSON copy.
- Moving existing local data: on first sign-in, offer "Upload the data saved on this device" (read `ec.u.<old uid>.*`, `writeBatch` it up).

## Supabase instead

Tables `profiles, courses, slots, attendance, studylog, lectures, exams, tasks` with a `user_id` column and
the RLS policy `user_id = auth.uid()`; `projects` + `project_members` + `messages / files / saved` with the
policy "is a row in project_members"; Storage bucket `projects` with the same check; Realtime Presence on a
channel named `room:<code>` for the study table.

## Exact AVR simulation (optional, for the Arduino screen)

The Arduino screen compiles sketches in the browser with its own compiler (`js/ino-cc.js`), which covers the
Arduino language and the common libraries. To run *any* sketch with *any* library exactly as the chip does:

1. A small compile server with `arduino-cli` (it brings avr-gcc and the libraries):
   `POST /compile {code, libraries[]}` → runs `arduino-cli compile --fqbn arduino:avr:uno --output-dir out` in a
   sandbox (container, no network, 10 s and 256 MB limits) and returns `out/sketch.ino.hex` or the gcc errors.
   A Cloud Run / Fly.io container is enough; cache by a hash of the code.
2. In the page, run the HEX on [avr8js](https://github.com/wokwi/avr8js) (an ATmega328P emulator in JavaScript,
   MIT licence): load the HEX into program memory, step the CPU in `requestAnimationFrame` slices, and connect its
   ports, USART, timers and TWI (I2C) to the same parts on the 3D bench (they only need pin levels, PWM duty and
   the bytes sent to the LCD/OLED controllers).
3. Keep the built-in compiler as the offline fallback: it needs no server and starts at once.
