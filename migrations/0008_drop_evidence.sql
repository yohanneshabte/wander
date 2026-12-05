-- Evidence claims, outcome tags, and reimbursement notes are no longer hosted
-- by Wander. See docs/HEALTH.md. These tables only held seeded constants.
drop table if exists service_modalities;
drop table if exists reimbursement;
drop table if exists evidence_claims;
drop table if exists modality_outcomes;
drop table if exists outcome_tags;
drop table if exists modalities;

-- Refresh unchanged seed fields without overwriting store-authored edits.
update listings
set pitch = 'Clinician-led. Check the provider''s own site.'
where id = 'biohackr-sf'
  and pitch = 'Clinician stack. Peptides live here, not on a tub POS.';

update listings
set pitch = 'Peninsula clinic. Scheduling is the boring win.'
where id = 'biohackr-pa'
  and pitch = 'Peninsula longevity clinic. Scheduling is the boring win.';

update listings
set pitch = 'Gym with membership. Slots still human.'
where id = 'bms-sc'
  and pitch = 'Longevity gym. Unlimited recovery membership. Slots still human.';

update listings
set pitch = 'Clinical PT. Directory only.'
where id = 'stanford-valley'
  and pitch = 'Clinical PT. Control for LMN / FSA.';

update listings
set name = 'San Jose IV lounge'
where id = 'iv-lounge-sj'
  and name = 'San Jose IV / longevity lounge';

update listings
set tags = 'labs,hormones,iv'
where id = 'biohackr-sf'
  and tags = 'labs,hormones,iv,longevity';

update listings
set tags = 'labs,hormones'
where id = 'biohackr-pa'
  and tags = 'labs,hormones,longevity';
