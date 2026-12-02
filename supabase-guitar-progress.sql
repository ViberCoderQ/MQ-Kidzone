-- Guitar progress per kid, synced through Supabase like everything else -- see js/guitar-progress.js
-- and music/guitar.html's own patched identity/persistence glue. Shape:
--   { songProgress: {"[mode,name,level]" -> {mode,name,level,stars,completions,lastCompleted}},
--     lessons: [lessonId, ...], hand: 'left' | 'right' | null }
-- Replaces the original prototype's own localStorage-only, name-keyed storage (Guest/Keaton/Finn/
-- Jaxon roster, kidzone.guitar.songProgress.v1.<name>, kidzone.guitar.lessons.<name>,
-- kidzone.music.hand.<name>) with real per-kid sync, same as savings_goal already does.
alter table kids
  add column if not exists guitar_data jsonb;

notify pgrst, 'reload schema';
