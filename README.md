# Dodam: Korean for Indonesian speakers

Dodam is a Korean-learning app for Indonesians preparing to work or study in Korea. It is live on
the [App Store](https://apps.apple.com/id/app/id6805759489) and
[Google Play](https://play.google.com/store/apps/details?id=com.dodamkorean.app), with a web
storefront at [dodamkorean.com](https://dodamkorean.com), and it has paying customers.

Built by **Jonathan Dharmawan** · [LinkedIn](https://www.linkedin.com/in/jonathan-dharmawan-57787330a/)

This repository is a **showcase**: a selection from the private codebase, chosen to show how the
product is engineered. The full product also includes the mobile app, the API server, and the
course content, which stay private.

<p>
  <img src="docs/screens/path.png" width="19%" alt="The learning path, drawn as a subway line">
  <img src="docs/screens/tutor.png" width="19%" alt="AI tutors, each with a speech style">
  <img src="docs/screens/politeness.png" width="19%" alt="Choosing the polite form for a boss">
  <img src="docs/screens/dictation.png" width="19%" alt="Dictation, graded on spelling and spacing">
  <img src="docs/screens/dictionary.png" width="19%" alt="Dictionary entry with full conjugation table">
</p>

## What the product does

- **A guided path** of short lessons, drawn as a Seoul subway line: one station, one lesson.
- **AI tutors** (Anthropic Claude) that chat in Korean and explain mistakes in Indonesian, each
  speaking in a different register: polite, casual, or formal.
- **Politeness training.** Korean changes form depending on who you speak to. Learners practise
  picking the right form for a boss, a colleague, or a friend.
- **Dictation** graded syllable by syllable, including spacing, on the phone's own Korean keyboard.
- **A dictionary that understands inflection**: type 먹었어요 and it finds 먹다, then shows the full
  table of forms with an explanation of why each one looks the way it does.
- **Spaced repetition** (FSRS-6) for vocabulary, games, a weekly league, graded readers, and
  EPS-TOPIK exam practice.
- **Payments** through the App Store and Google Play (RevenueCat), and on the web through an
  Indonesian payment gateway (QRIS, e-wallets, virtual accounts).

## The full system

| Part | Stack |
|---|---|
| Mobile app (iOS, Android) | Expo SDK 57, React Native 0.86, expo-router, Reanimated, Skia, over-the-air updates |
| API | Fastify 5 on Node, every input route behind a JSON schema |
| Database | Supabase Postgres; row-level security forced on every table |
| AI | Anthropic Claude for the tutors and story generation |
| Payments | RevenueCat (stores), a local gateway for the web |
| Hosting | Railway (API), Cloudflare Pages (website), EAS (builds) |
| Language | TypeScript, strict, zero `any`, one shared contract package |

The private codebase has about 400,000 lines of TypeScript and roughly 17,700 automated tests.

## What is in this repository

### `packages/conjugator`: a Korean conjugation engine

The rule engine behind every Korean verb and adjective form the app shows, grades or teaches. It is
a clean-room build with zero runtime dependencies.

```ts
import { conjugate, pronounce } from '@dodam/conjugator';

conjugate('돕다', 'verb', { register: 'haeyo', tense: 'past' })?.form;   // 도왔어요  (ㅂ-irregular)
conjugate('듣다', 'verb', { register: 'hapsyo', tense: 'present' })?.form; // 듣습니다
conjugate('하다', 'verb', { register: 'hapsyo', tense: 'suppositive', type: 'interrogative' })?.form; // 하겠습니까

pronounce('학년').surface;  // 항년  (written 학년, said 항년: nasalisation)
```

It covers:
- the irregular verb classes, the honorific overlay and auxiliary constructions
- reverse analysis (from a surface form back to its dictionary form)
- the eight pronunciation rules that make written and spoken Korean differ
- a grader that tells a learner whether a wrong answer missed the politeness level, the tense, the
  honorific or only the spelling

How it was checked:
- **Against an independent verification corpus** (`fixtures/corpus439.json`): 439 forms, each
  produced by 18 independent generators that never saw the engine's output.
- **Against an outside conjugation site.** In the private repo it is also compared with that site,
  used only as a black box. The site's pages are not included here.

### `packages/srs`: spaced repetition

- **`scheduler.ts`:** grades a review with FSRS-6 and converts each learner's personally trained
  parameters.
- **`queue.ts`:** builds the day's study set: due reviews first, then a capped number of new cards.

### `packages/shared`: contract types and Korean search

- **The card and review-state types** the app and the API both import.
- **Three search folds:** a learner can find 가다 by typing its romanisation (`gada`), its initial
  consonants (`ㄱㄷ`), or its Indonesian meaning (`pergi`).

### `database/register_log.sql`: the security model

A small migration that shows the rule every table follows:
- row-level security is enabled and forced
- a learner can read only their own rows
- there are no write policies for users, so all writes go through the server

## Running it

```sh
npm install
npm run typecheck
npm test          # about 2,500 tests
```

## How it was built

I designed the product, wrote the specifications, and made the product and engineering decisions.
Most of the code was written with AI coding agents (Claude Code and Codex) working inside strict
rules I set:
- every change passes the type checker, the linters and the test suites before it ships
- continuous integration enforces architectural boundaries with automated checks
- releases go through a written checklist

## Licence

Shown for review only. All rights reserved.
