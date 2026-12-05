-- Optional DEMO data generator. Creates a clearly-labelled sample child for the
-- calling user so the app can be explored. Demo children are flagged is_demo,
-- do not count against plan limits, and can be deleted like any other child.

create or replace function public.create_demo_child()
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_child uuid;
  v_routine uuid;
  v_event uuid;
  v_therapy uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

  insert into child_profiles (owner_id, name, birthday, gender, is_demo, communication_abilities,
    developmental_goals, parent_notes, current_therapies)
  values (auth.uid(), 'Demo Child (sample data)', (current_date - interval '3 years 2 months')::date, 'Prefer not to say', true,
    'DEMO: Uses about 20 single words, points to request, uses some picture cards.',
    'DEMO: Request help using words or cards; tolerate short transitions with a visual timer.',
    'DEMO DATA — this profile was generated so you can explore LittleSteps. Delete it anytime.',
    'DEMO: Speech therapy weekly')
  returning id into v_child;

  insert into child_preferences (child_id, kind, category, value) values
    (v_child, 'like', 'foods', 'Banana (demo)'),
    (v_child, 'like', 'toys', 'Stacking cups (demo)'),
    (v_child, 'like', 'songs', 'Bahay Kubo (demo)'),
    (v_child, 'dislike', 'sounds', 'Blender noise (demo)'),
    (v_child, 'dislike', 'textures', 'Wet sand (demo)'),
    (v_child, 'helps', 'comfort_objects', 'Blue blanket (demo)'),
    (v_child, 'helps', 'routines', 'Visual schedule before leaving the house (demo)');

  insert into developmental_milestones (child_id, title, category, age_reference, age_reference_source, status, first_observed, notes) values
    (v_child, 'Says at least two words together', 'communication', 'By 2 years', 'CDC Learn the Signs. Act Early. (2022)', 'emerging', current_date - 20, 'DEMO: said "more milk" twice this week'),
    (v_child, 'Points to show you something interesting', 'social', 'By 18 months', 'CDC Learn the Signs. Act Early. (2022)', 'independent', current_date - 200, 'DEMO'),
    (v_child, 'Kicks a ball', 'motor', 'By 2 years', 'CDC Learn the Signs. Act Early. (2022)', 'independent', current_date - 150, 'DEMO'),
    (v_child, 'Eats with a spoon', 'daily_living', 'By 2 years', 'CDC Learn the Signs. Act Early. (2022)', 'with_support', current_date - 60, 'DEMO'),
    (v_child, 'Uses things to pretend', 'play', 'By 30 months', 'CDC Learn the Signs. Act Early. (2022)', 'not_yet', null, 'DEMO');

  insert into vocabulary_records (child_id, word, language, word_type, mode, first_used) values
    (v_child, 'mama', 'fil', 'first_word', 'spoken', current_date - 400),
    (v_child, 'more', 'en', 'functional', 'sign', current_date - 90),
    (v_child, 'tubig', 'fil', 'functional', 'spoken', current_date - 30),
    (v_child, 'more milk', 'en', 'combination', 'spoken', current_date - 5);

  insert into feeding_observations (child_id, meal_type, occurred_at, foods_offered, foods_accepted, foods_refused, independence, duration_min, notes) values
    (v_child, 'breakfast', now() - interval '3 hours', 'Rice, egg, banana', 'Rice, banana', 'Egg', 'partial', 20, 'DEMO'),
    (v_child, 'lunch', now() - interval '1 day 2 hours', 'Chicken, rice, carrots', 'Chicken, rice', 'Carrots', 'partial', 25, 'DEMO');

  insert into behavior_events (child_id, behavior_type, occurred_at, location, duration_min, intensity, possible_triggers, what_helped, uncertain, notes)
  values (v_child, 'transition_difficulty', now() - interval '1 day', 'Home', 10, 3, 'Leaving the playground (possible)', 'Visual timer, blue blanket', true, 'DEMO')
  returning id into v_event;
  insert into abc_observations (behavior_event_id, child_id, antecedent, behavior, consequence, uncertain)
  values (v_event, v_child, 'DEMO: Told it was time to go home', 'DEMO: Cried and sat on the ground', 'DEMO: Parent showed the "home" card and waited nearby', true);

  insert into emotion_records (child_id, emotion, recorded_at, intensity, reported_by, context) values
    (v_child, 'happy', now() - interval '2 hours', 4, 'child_selected', 'DEMO: Bubble play'),
    (v_child, 'overwhelmed', now() - interval '1 day', 4, 'parent_observed', 'DEMO: Busy mall');

  insert into sleep_records (child_id, sleep_type, start_at, end_at, night_wakings, quality) values
    (v_child, 'night', date_trunc('day', now()) - interval '4 hours', date_trunc('day', now()) + interval '6 hours', 1, 4),
    (v_child, 'nap', date_trunc('day', now()) - interval '10 hours', date_trunc('day', now()) - interval '8 hours 30 minutes', 0, 3);

  insert into daily_journals (child_id, entry_type, title, occurred_at, notes) values
    (v_child, 'observation', 'DEMO: Stacked 6 cups', now() - interval '5 hours', 'Very focused for 10 minutes.');

  insert into daily_routines (child_id, name, routine_type, reminder_time) values (v_child, 'Morning routine (demo)', 'schedule', '07:00')
  returning id into v_routine;
  insert into routine_tasks (routine_id, child_id, position, title, icon, duration_min) values
    (v_routine, v_child, 0, 'Wake up', '🌅', 5),
    (v_routine, v_child, 1, 'Brush teeth', '🪥', 3),
    (v_routine, v_child, 2, 'Get dressed', '👕', 10),
    (v_routine, v_child, 3, 'Breakfast', '🍚', 20);

  insert into therapy_profiles (child_id, therapy_type, therapist_name, credentials, goals)
  values (v_child, 'speech', 'Demo Therapist', 'DEMO — not a real person', 'DEMO: Two-word requests')
  returning id into v_therapy;
  insert into appointments (child_id, title, appointment_type, starts_at, provider, therapy_profile_id) values
    (v_child, 'Speech therapy (demo)', 'therapy', now() + interval '2 days', 'Demo Therapist', v_therapy);

  return v_child;
end $$;
