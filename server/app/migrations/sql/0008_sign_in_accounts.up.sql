-- 0008 the local accounts: the four tables of the sign-in library Better Auth (user, session, account, verification;
-- docs/DATA-MAP.md row account, question 5). The statements between the two marks below are the SQL the library's own
-- command-line tool wrote for Postgres, unchanged:
--   pnpm dlx auth@1.7.30 generate --config connectors/sign-in/local/cli-config.mjs --output <file>.sql --yes
-- on an empty database, with the options of connectors/sign-in/local/lib/auth.mjs (the two server-owned fields
-- "role" and "administrator" of "user"). The password is kept by the library as a salted hash in account."password".
-- begin of the library's SQL
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null, "role" text, "administrator" boolean);

create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);

create index "session_userId_idx" on "session" ("userId");

create index "account_userId_idx" on "account" ("userId");

create index "verification_identifier_idx" on "verification" ("identifier");
-- end of the library's SQL

-- Added by the app: one administrator at most. The first account of an empty database becomes the administrator
-- (connectors/sign-in/local/lib/auth.mjs); two first sign-ups at the same instant cannot both become it.
create unique index "user_one_administrator" on "user" ("administrator") where "administrator";
