-- Reverses 0003_campaigns_pipeline. The runner refuses it while any of these tables holds a row.
drop table crm_record;
drop table pipeline_entry;
drop table campaign_run;
drop table campaign;
