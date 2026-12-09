-- 0002 calibration: pair_answer, factor_level (docs/DATA-MAP.md rows numbered 0002).

create table pair_answer (
  id text primary key,
  need_id text not null,
  person_a_id text not null,
  person_b_id text not null,
  pick text not null,
  member_id text not null,
  at timestamptz not null,
  sample boolean not null,
  constraint pair_answer_id_filled check (id <> ''),
  constraint pair_answer_pick_check check (pick in ('a', 'b', 'unsure')),
  constraint pair_answer_two_people check (person_a_id <> person_b_id)
);
create index pair_answer_need_id_idx on pair_answer (need_id);
create index pair_answer_person_a_id_idx on pair_answer (person_a_id);
create index pair_answer_person_b_id_idx on pair_answer (person_b_id);
create index pair_answer_member_id_idx on pair_answer (member_id);

create table factor_level (
  id text primary key,
  need_id text not null,
  factor text not null,
  importance text not null,
  weight double precision not null,
  set_by text not null,
  sample boolean not null,
  constraint factor_level_id_filled check (id <> ''),
  constraint factor_level_factor_check check (factor in ('experience', 'studies', 'languages', 'location', 'certifications', 'sector', 'seniority', 'availability')),
  constraint factor_level_importance_check check (importance in ('Critical', 'Important', 'Minor', 'Ignored')),
  constraint factor_level_weight_check check (weight >= 0),
  constraint factor_level_set_by_check check (set_by in ('model', 'member'))
);
create unique index factor_level_need_factor_key on factor_level (need_id, factor);
