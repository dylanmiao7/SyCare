-- Isolated classroom data only. Browser clients never receive SQL credentials.
create schema if not exists sycare;
create table if not exists sycare.patients (
  patient_id text primary key check (patient_id ~ '^SYN-[0-9]{3}$'),
  display_name text not null, age_years int, gender text, living_arrangement text,
  support_person text, sharing_preference text, preferred_language text,
  history_summary text, allergy_status text,
  is_synthetic boolean not null default true check (is_synthetic)
);
create table if not exists sycare.daily_checkins (
  checkin_id text primary key, patient_id text not null references sycare.patients,
  record_date date not null, systolic_mmhg int, diastolic_mmhg int, pulse_bpm int,
  capture_status text not null default 'not_recorded', recorded_by_type text not null,
  sleep_hours numeric, mood_response text, wants_to_talk text, self_report_note text,
  is_synthetic boolean not null default true check (is_synthetic),
  unique(patient_id, record_date)
);
create table if not exists sycare.medical_records (
  record_id text primary key, patient_id text not null references sycare.patients,
  record_date date not null, record_type text, source_label text, record_text text,
  text_status text, file_path text,
  is_synthetic boolean not null default true check (is_synthetic)
);
create table if not exists sycare.measurements (
  measurement_id text primary key, patient_id text not null references sycare.patients,
  record_date date not null, item_key text not null, item_label text not null,
  value_num numeric, value_text text, unit text, recorded_by_type text not null default 'self',
  created_at timestamptz not null default now(),
  is_synthetic boolean not null default true check (is_synthetic)
);
create index if not exists measurements_patient_date on sycare.measurements (patient_id, record_date desc, created_at desc);
create index if not exists medical_records_patient_date on sycare.medical_records (patient_id, record_date desc);
