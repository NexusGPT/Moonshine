-- Reverses 0008_sign_in_accounts. The runner refuses it while any of these tables holds a row.
drop table verification;
drop table account;
drop table session;
drop table "user";
