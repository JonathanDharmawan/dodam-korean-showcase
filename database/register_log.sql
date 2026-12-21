-- Dodam — migration 0003: public.register_log, the evidence lane behind Drill Kesopanan (§F6).
--
-- WHAT THIS IS FOR. The drill's value is not the score, it is the pattern: a learner who keeps
-- answering 해요체 where 합쇼체 was asked has one specific, nameable habit, and the spec's lane
-- ("register_log evidence across sources — drill misses AND the tutor-corrections writer") is what
-- turns that into the next drill's scenario instead of a number on a results screen. One row per
-- graded answer, with the miss CLASS rather than the raw string, because the class is what any
-- consumer actually groups by.
--
-- `source` exists from the first migration even though only 'drill' writes today: the tutor
-- correction writer lands in D2b and will write into this same table. Adding the column later
-- would mean backfilling every existing row with a guess about where it came from.
--
-- WHY NO FK TO AN ITEM TABLE. Drill items are client-bundled authored content (content/
-- drill_kesopanan.json), not rows — the same sanctioned deviation the Hangul course runs on. The
-- item id is stored as text so the lane survives the content file being re-authored; an item that
-- disappears leaves its evidence behind rather than cascading it away.
--
-- RLS: owner-scoped select for `authenticated`, no write policies. Writes are service-role only,
-- like every other business table (§security model).

create table public.register_log (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users(id) on delete cascade,
  -- Where the evidence came from. 'drill' today; 'tutor' in D2b.
  source        text not null default 'drill' check (source in ('drill', 'tutor')),
  -- The authored item id (text, deliberately not a FK — see above). Null for tutor-sourced rows,
  -- which correct free conversation rather than a numbered prompt.
  item_id       text,
  -- The lemma the learner was conjugating, so a lane can resurface the word itself.
  lemma         text not null,
  -- The register the SCENARIO asked for, and the one the learner actually produced. `said_register`
  -- is null when the answer was not a recognisable form at all (miss = 'spelling' or 'other') —
  -- that is a real distinction, not missing data.
  want_register text not null check (want_register in ('hapsyo', 'haeyo', 'banmal')),
  said_register text          check (said_register in ('hapsyo', 'haeyo', 'banmal')),
  -- The classified miss (§F6): correct | register | tense | honorific | spelling | other.
  miss          text not null check (miss in ('correct', 'register', 'tense', 'honorific', 'spelling', 'other')),
  created_at    timestamptz not null default now()
);

-- The lane always reads one learner's recent evidence, newest first.
create index register_log_user_created_idx on public.register_log (user_id, created_at desc);

alter table public.register_log enable row level security;
alter table public.register_log force row level security;

-- Deny-by-default plus one explicit read of your own rows. No insert/update/delete policy for
-- `authenticated`: the drill route writes as the service role.
create policy register_log_select_own on public.register_log
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.register_log to authenticated;
