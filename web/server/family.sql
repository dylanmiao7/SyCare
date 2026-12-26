create schema if not exists family;
create table if not exists family.patients (
  patient_id text primary key default gen_random_uuid()::text,
  display_name text not null, age_years int, gender text, living_arrangement text,
  support_person text, sharing_preference text, preferred_language text,
  history_summary text, allergy_status text
);
create table if not exists family.daily_checkins (
  checkin_id text primary key, patient_id text not null references family.patients,
  record_date date not null, systolic_mmhg int, diastolic_mmhg int, pulse_bpm int,
  capture_status text not null default 'not_recorded', recorded_by_type text not null,
  sleep_hours numeric, mood_response text, wants_to_talk text, self_report_note text,
  unique(patient_id, record_date)
);
create table if not exists family.medical_records (
  record_id text primary key, patient_id text not null references family.patients,
  record_date date not null, record_type text, source_label text, record_text text,
  text_status text, file_path text
);
create table if not exists family.measurements (
  measurement_id text primary key, patient_id text not null references family.patients,
  record_date date not null, item_key text not null, item_label text not null,
  value_num numeric, value_text text, unit text, recorded_by_type text not null default 'self',
  created_at timestamptz not null default now()
);
create index if not exists measurements_patient_date on family.measurements (patient_id, record_date desc, created_at desc);
create index if not exists medical_records_patient_date on family.medical_records (patient_id, record_date desc);
create table if not exists family.accounts (
 id uuid primary key default gen_random_uuid(),
 login text unique, password text, phone text unique,
 created timestamptz not null default now(),
 check ((login is null) = (password is null))
);
create table if not exists family.sessions (
 token text primary key, account uuid not null references family.accounts,
 expires timestamptz not null
);
create table if not exists family.members (
 patient_id text references family.patients, account uuid references family.accounts,
 role text not null check(role in ('owner','family','elder')),
 joined timestamptz not null default now(), primary key(patient_id,account)
);
create index if not exists member_accounts on family.members(account);
create table if not exists family.invites (
 token text primary key, patient_id text not null references family.patients,
 role text not null check(role in ('family','elder')),
 expires timestamptz not null, unique(patient_id,role)
);
create table if not exists family.settings (
 patient_id text references family.patients, key text, value jsonb not null,
 primary key(patient_id,key)
);
create table if not exists family.limits (
 bucket text primary key, count int not null, expires timestamptz not null
);

-- One-time enrolment grants. Only a hash is stored until redemption.
create table if not exists family.activations (
  label text primary key,
  token_hash text unique,
  expires timestamptz not null,
  account uuid unique references family.accounts,
  check ((account is null) = (token_hash is not null))
);
