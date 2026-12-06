-- DEVELOPMENT ONLY — sample Find a Specialist listings for local testing.
-- Never run this against production. These are NOT real professionals: names
-- start with "[Sample]", contact details use example.invalid / 555 numbers,
-- every row is is_seed = true and the app shows a "Sample" badge.
--
--   psql "$LOCAL_DB_URL" -f supabase/seed_specialists_dev.sql

select set_config('littlesteps.internal', 'on', false);

insert into public.specialists (id, category_id, full_name, bio, scope_of_practice, training, autism_experience, focus_areas, languages,
  offers_in_person, offers_online, contact_phone, contact_email, booking_method, booking_notes, fee_min, fee_max, fees_verified_at,
  payment_options, payment_verified_at, status, verified_at, last_reviewed_at, is_seed)
select v.id::uuid, c.id, v.name, '[Sample] Example profile for testing the directory layout.', c.scope_en, '[Sample] Example training text.',
  '[Sample] Example autism-related experience text.', v.focus::text[], array['en', 'fil'], true, v.online, '0000 555 0100', 'sample@example.invalid',
  'clinic_secretary', '[Sample] Call the clinic secretary to book.', 1500, 2500, now(), array['cash', 'gcash'], now(), 'verified', now(), now(), true
from (values
  ('5b000000-0000-0000-0000-000000000001', 'developmental-pediatrician', '[Sample] Dev Pedia Example', '{autism_support,developmental_delay,behavior}', false),
  ('5b000000-0000-0000-0000-000000000002', 'speech-language-pathologist', '[Sample] Speech Therapist Example', '{speech_delay,autism_support,feeding}', true),
  ('5b000000-0000-0000-0000-000000000003', 'occupational-therapist', '[Sample] OT Example', '{sensory,feeding,developmental_delay}', true)
) as v(id, slug, name, focus, online)
join public.specialist_categories c on c.slug = v.slug
on conflict (id) do nothing;

insert into public.specialist_credentials (specialist_id, credential_type, title, issuing_body, credential_number, is_primary, status, verification_method, review_notes, reviewed_at)
select id, 'prc_license', '[Sample] Example licence', 'PRC', '0000000', true, 'verified', 'other', '[Sample] seed data — not a real verification', now()
from public.specialists where is_seed and not exists (select 1 from public.specialist_credentials c where c.specialist_id = specialists.id);

insert into public.specialist_clinics (id, specialist_id, name, kind, phone, verified_at) values
  ('5c000000-0000-0000-0000-000000000001', '5b000000-0000-0000-0000-000000000001', '[Sample] Example Children''s Clinic', 'clinic', '0000 555 0101', now()),
  ('5c000000-0000-0000-0000-000000000002', '5b000000-0000-0000-0000-000000000002', '[Sample] Example Therapy Center', 'therapy_center', '0000 555 0102', now()),
  ('5c000000-0000-0000-0000-000000000003', '5b000000-0000-0000-0000-000000000003', '[Sample] Example OT Center', 'therapy_center', '0000 555 0103', null)
on conflict (id) do nothing;

insert into public.clinic_locations (clinic_id, specialist_id, address_line, city, province, region, latitude, longitude) values
  ('5c000000-0000-0000-0000-000000000001', '5b000000-0000-0000-0000-000000000001', '[Sample] 1 Example St', 'Quezon City', 'Metro Manila', 'NCR', 14.65, 121.03),
  ('5c000000-0000-0000-0000-000000000002', '5b000000-0000-0000-0000-000000000002', '[Sample] 2 Example Ave', 'San Fernando', 'Pampanga', 'R3', 15.03, 120.69),
  ('5c000000-0000-0000-0000-000000000003', '5b000000-0000-0000-0000-000000000003', '[Sample] 3 Example Rd', 'Cebu City', 'Cebu', 'R7', 10.31, 123.89);

insert into public.specialist_services (specialist_id, service, mode) values
  ('5b000000-0000-0000-0000-000000000001', 'autism_assessment', 'in_person'),
  ('5b000000-0000-0000-0000-000000000001', 'developmental_assessment', 'in_person'),
  ('5b000000-0000-0000-0000-000000000002', 'speech_therapy', 'both'),
  ('5b000000-0000-0000-0000-000000000003', 'occupational_therapy', 'both'),
  ('5b000000-0000-0000-0000-000000000003', 'sensory_support', 'in_person');

insert into public.specialist_availability (specialist_id, clinic_id, weekday, start_time, end_time, verified_at) values
  ('5b000000-0000-0000-0000-000000000001', '5c000000-0000-0000-0000-000000000001', 2, '13:00', '17:00', now()),
  ('5b000000-0000-0000-0000-000000000002', '5c000000-0000-0000-0000-000000000002', 4, '09:00', '12:00', null);

select set_config('littlesteps.internal', '', false);
