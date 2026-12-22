<div align="center">

# राज्य प्रवेश · Rajya Pravesh

**Which Indian state will let you in?**

Write a one-line plea to enter any state. Five strangers approve you and you get a stamp.<br>Five reject you and you get deported.

![Next.js](https://img.shields.io/badge/Next.js_16-171717?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-1b2433?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-1e5a4d?logo=supabase)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-5a2ca0?logo=postgresql&logoColor=white)

<img src="docs/images/map.png" alt="Home screen: the state picker and daily rivalry on the left, the map of India in the middle, and your files, a state preview and live news on the right" width="860">

</div>

## Contents

- [How to play](#how-to-play)
- [Screenshots](#screenshots)
- [Features](#features)
- [System design](#system-design)
- [Database](#database)
- [API](#api)
- [Security](#security)
- [Run it locally](#run-it-locally)
- [Deploy](#deploy)
- [Project structure](#project-structure)
- [Known limits and roadmap](#known-limits-and-roadmap)
- [Credits](#credits)

## How to play

1. **Pick a state** on the map. Each one asks its own question, like *"Silk Board pe phanse ho. Aakhri shabd?"* for Karnataka.
2. **Write your plea** in up to 100 characters. This costs one token, and everyone gets three a day.
3. **Wait for the verdict.** Other players stamp your file. The first side to reach 5 wins.
4. **Judge others** under *Faisla karo* in the meantime. Every five files earn you another token.
5. **Fill your passport** with all 36 stamps, one for each state and union territory.

The game is written in Hinglish. Nobody needs to sign up: an anonymous player is created on the first action.

## Screenshots

| Write your plea | Watch the hearing |
| :---: | :---: |
| <img src="docs/images/plea.png" alt="Karnataka's question with a handwritten-style answer" width="420"> | <img src="docs/images/hearing.png" alt="Approvals and rejections filling up as stamps arrive" width="420"> |
| **Judge others in Faisla karo** | **Collect stamps in your passport** |
| <img src="docs/images/border-duty.png" alt="A plea to West Bengal with six stamps to choose from" width="420"> | <img src="docs/images/passport.png" alt="Passport grid with collected state stamps and titles" width="420"> |
| **Get approved** | **Or share your deportation** |
| <img src="docs/images/approved.png" alt="Result screen after Karnataka approves" width="420"> | <img src="docs/images/deported-card.png" alt="Shareable card with a red DEPORTED stamp" width="260"> |

<div align="center">
<img src="docs/images/mobile-map.png" alt="Map on a phone" width="240">&nbsp;&nbsp;
<img src="docs/images/mobile-duty.png" alt="Judging a file on a phone" width="240">
</div>

*Screenshots show the real app running with test data.*

## Features

- **Real multiplayer judging.** One vote per player per plea, and nobody can vote on their own.
- **A live scene for everyone.** A news ticker, the feed and the map tell each story together: a file flies between states, then gets stamped or sent home.
- **A map that reacts.** A state is green, amber or red based on a week of real votes, once it has at least 20.
- **Jugaad cards,** once a day each:
  - *Sifarish* adds an approval.
  - *Chai-paani* cancels the latest rejection.
  - *Mummy ko bulao* cancels three rejections and reopens the case after a deportation.
- **Illustrated states and union territories.** All 36 appear in the passport, map previews, plea forms, files and shareable result cards.
- **Golden stamps** for winning over a state that has deported you three times.
- **A daily rivalry,** such as "Rasgulla kiska hai?", with live results.
- **Two spice levels,** Medium and Extra Teekha.
- **Shareable result cards,** drawn in the browser at 1080 × 1350.
- **Fair play.** Nobody can approve themselves from the same internet connection, and one connection gets at most two votes per plea.
- **Honest bot judges.** They finish files that wait over an hour, and their votes are always labelled.
- **Moderation.** A word filter runs on the server, and three reports from different connections take a plea down.
- **Accessible.** Keyboard shortcuts, screen-reader labels and reduced-motion support.

## System design

### Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["React app<br/>map, hearing, duty, passport"]
        Card["Share card<br/>drawn on canvas"]
    end
    subgraph Server["Next.js server"]
        API["API routes"]
        Rules["Word filter and<br/>plea scoring"]
        Cache["World cache<br/>8 seconds"]
    end
    subgraph Supabase["Supabase, Mumbai"]
        Auth["Anonymous auth"]
        Fn["SQL functions<br/>all game rules"]
        DB[("PostgreSQL")]
        Cron["pg_cron jobs"]
    end
    UI -->|"sign in"| Auth
    UI -->|"actions with login token"| API
    UI --> Card
    API --> Rules
    API --> Cache
    API -->|"verify token"| Auth
    API -->|"secret key"| Fn
    Cache --> Fn
    Fn --> DB
    Cron --> Fn
```

The browser never touches the tables. It talks to the Next.js server, which checks who the player is and calls a small set of SQL functions.

### From plea to verdict

```mermaid
sequenceDiagram
    actor A as Applicant
    participant S as Next.js API
    participant D as PostgreSQL
    actor J as Judges
    A->>S: Submit plea
    S->>S: Check login, filter words, score text
    S->>D: rp_submit
    D->>D: Take one token, open file
    D-->>A: File number
    loop Until one side has 5
        J->>S: Stamp a file
        S->>D: rp_vote
        D->>D: Lock file, save vote, update count
        D-->>J: Current score
        A->>S: Check file every 8 seconds
        S-->>A: New stamps
    end
    D->>D: Approve with a stamp, or deport
    A->>S: Next check
    S-->>A: Verdict and share card
```

### Life of a plea

```mermaid
stateDiagram-v2
    [*] --> Pending: submitted
    Pending --> Approved: 5 approvals
    Pending --> Deported: 5 rejections
    Pending --> Removed: 3 reports from different connections
    Deported --> Pending: Mummy card, once
    Approved --> [*]
    Deported --> [*]
    Removed --> [*]
```

### Why it is built this way

| Decision | Reason | Trade-off |
| --- | --- | --- |
| Game rules live in SQL functions | A vote, its count and the verdict happen in one transaction, so simultaneous votes can't break the score | Rule changes need a migration |
| Polling, not websockets | Verdicts take minutes, so an 8-second check is enough and uses no live connections | Stamps appear a few seconds late |
| One cached "world" response | The map, news and rivalry are the same for everyone, so visitors share one database read per server instance | Up to about 20 seconds old |
| Anonymous sign-in on first action | No login wall, and people who only look don't create accounts | Clearing browser data loses the passport |
| Bot judges after an hour | Nobody waits forever while the player base is small | Some verdicts aren't fully human |
| Votes deleted three days after a verdict | Keeps the database small; the totals stay on the plea | Old files don't show each stamp |

### Bot judges

Every plea gets a hidden score when it is submitted. It starts from the state's own strictness, then changes:

| Signal | Effect |
| --- | --- |
| Mentions something locals love | +10 points, or +15 for two or more |
| Longer than 40 characters | +5 |
| Names the state or one of its cities | +4 |
| Mentions something locals dislike | −15 |
| Fewer than four different words | −22 |
| Same text as one of your recent pleas | −25 |
| ALL CAPS | −8 |

The result is kept between 10% and 80%, and is the chance that each bot says yes. Human votes ignore it completely.

## Database

```mermaid
erDiagram
    PLAYERS ||--o{ PLEAS : writes
    PLAYERS ||--o{ VOTES : casts
    PLAYERS ||--o{ STAMPS : collects
    PLAYERS ||--o{ REPORTS : files
    PLAYERS ||--o{ RIVALRY_VOTES : picks
    PLEAS ||--o{ VOTES : receives
    PLEAS ||--o{ REPORTS : gets
    PLAYERS {
        uuid id PK
        text home_state
        int tokens
        int duty
        date day
    }
    PLEAS {
        bigint id PK
        uuid player_id FK
        text state
        text body
        text status
        int yes
        int no
        int bots
    }
    VOTES {
        bigint id PK
        bigint plea_id FK
        uuid voter_id FK
        text kind
        boolean yes
        boolean voided
    }
    STAMPS {
        uuid player_id PK
        text state PK
        boolean gold
    }
    REPORTS {
        bigint plea_id PK
        uuid player_id PK
    }
    RIVALRY_VOTES {
        date day PK
        uuid player_id PK
        text side
    }
```

The rules that matter are database constraints, not just code:

- `unique (plea_id, voter_id)` allows one vote per player per plea.
- A partial unique index allows one open plea per player per state.
- `check (tokens >= 0)` stops anyone spending tokens they don't have.

**Timed jobs**

| Job | When | What it does |
| --- | --- | --- |
| `rajya-bots` | Every 5 minutes | Finishes pleas older than 1 hour |
| `rajya-visitors` | Every 10 minutes | Forgets browsers that have left |
| `rajya-cleanup` | 3:30 am IST | Deletes old individual votes |

## API

Every route except `/api/world` and `/api/here` needs `Authorization: Bearer <login token>`.

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/world` | GET | Map moods, live events and rivalry, cached |
| `/api/here` | POST | Online count, no login needed |
| `/api/me` | GET | Player, stamps and recent files |
| `/api/profile` | POST | Set home state |
| `/api/plea` | POST | Submit a plea |
| `/api/plea?id=` | GET | One of your own files, with its votes |
| `/api/files` | GET | Up to 10 files to judge, home state first |
| `/api/vote` | POST | Stamp a file |
| `/api/card` | POST | Use a jugaad card |
| `/api/report` | POST | Report a plea |
| `/api/side` | POST | Pick a side in the daily rivalry |

Errors come back as `{ "error": "message" }`, written so they can be shown to players.

## Security

- **Tables are closed to browsers.** Row Level Security is on, there are no policies, and all access is revoked from the public roles.
- **The secret key stays on the server.** `lib/server.ts` is marked `server-only`, so the build fails if browser code imports it.
- **The player's identity comes from the verified token,** never from the request body.
- **Applicants stay private.** Everyone else sees only the home state and the plea, and the public feed shows a plea's words only after its verdict.
- **Limits per connection:** 15 pleas a day, 2 votes per plea, and none on a plea sent from the same connection. The server stores a keyed hash, never the address, and deletes it after about 2 days.
- **Captcha for new players,** through Cloudflare Turnstile, once its key is set.
- **Input is checked on the server:** length, state, stamp, blocked words, links, phone numbers and handles.

## Run it locally

You need Node.js 20.9 or newer and a free [Supabase](https://supabase.com) project.

1. **Install**
   ```bash
   git clone https://github.com/Dibyendu-13/rajya-pravesh.git
   cd rajya-pravesh
   npm install
   ```
2. **Create the database.** In the Supabase SQL Editor, run these in order:
   1. `supabase/001_initial_schema.sql`
   2. `supabase/002_app_and_schedule.sql`
   3. `supabase/003_live_wire.sql`
   4. `supabase/004_fair_play.sql`
3. **Turn on anonymous sign-ins** under Authentication → Sign In / Providers.
4. **Add your keys**
   ```bash
   cp .env.example .env.local
   ```

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Starts with `sb_publishable_` |
   | `SUPABASE_SECRET_KEY` | Starts with `sb_secret_`. Server only |
   | `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional. Turns the captcha on |

5. **Start**
   ```bash
   npm run dev
   ```
   Open [localhost:3000](http://localhost:3000).

To test voting alone, open the game in a private window as a second player. The connection limits are off on your own computer.

**To change how many votes decide a plea,** edit the number in `rp_need()` in the SQL Editor. The app follows it.

**Offline version:** open `offline/index.html` for the original single-player prototype. It needs no setup.

## Deploy

The app runs on any host that supports Next.js, such as Vercel or Netlify.

1. Import the repository.
2. Add the three Supabase variables. On Netlify, the live address is picked up automatically; on other hosts, also set `NEXT_PUBLIC_SITE_URL`.
3. Choose a server region close to your Supabase region.
4. Before promoting the game, turn on the captcha: create a free Cloudflare Turnstile widget, put its secret key in Supabase under Authentication → Attack Protection, and its site key in `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

The connection limits read the visitor's address from Netlify or Vercel. On another host, adjust `connection()` in `lib/server.ts`.

The timed jobs run inside Supabase, so the host needs no cron setup.

## Project structure

```
app/            Pages, styles and API routes
components/     Map, live wire, hearing, judging, passport
lib/
  data.ts       Every question, joke, stamp and blocked word
  score.ts      Word filter and bot scoring
  server.ts     Supabase access and login checks
  client.ts     Login, requests and sound
  shareCard.ts  Result card drawing
  stateArt.ts   Illustration paths and Hinglish descriptions
public/states/  Original state and union territory WebP illustrations
supabase/       Database migrations, in order
docs/images/    README screenshots
offline/        Single-player prototype
```

**To change the jokes,** edit `lib/data.ts`. No other file needs to change.

## Known limits and roadmap

- The word filter is a basic list. A larger launch needs stronger moderation.
- Friends on the same Wi-Fi can't judge each other, and someone switching between several networks can still get past the limits.
- It hasn't been load tested yet.

**Next**

- [ ] Google login to keep a passport across devices
- [ ] Moderator screen for reported pleas
- [ ] Weekly leaderboards: friendliest and strictest states
- [ ] Load test

## Credits

- Map from [`@react-map/india`](https://www.npmjs.com/package/@react-map/india) by Shubham Singh, MIT licence
- State and union territory illustrations generated for Rajya Pravesh with OpenAI ImageGen in a vintage Indian travel-poster and matchbox style
- Fonts: Rozha One, Baloo 2 and Kalam, SIL Open Font License, via Fontsource
- Inspired by [Let Me In](https://letmeinside.pages.dev/)

Built by [Dibyendu Bar](https://github.com/Dibyendu-13). This is a game, not a permit service.
