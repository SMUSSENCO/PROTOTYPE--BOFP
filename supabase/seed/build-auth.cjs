/* Sign-in for the owner and test-1 … test-30 (email + password) and the link to their market accounts.
   The password is taken from the environment and the output file is git-ignored: never commit it.
   Run: SEED_PASSWORD=… node supabase/seed/build-auth.cjs  →  supabase/seed/seed-auth.local.sql */
const fs = require('fs');
const path = require('path');
const pw = process.env.SEED_PASSWORD;
if (!pw || pw.length < 10) { console.error('SEED_PASSWORD (10+ chars) is required'); process.exit(1); }
const logins = ['owner', ...Array.from({ length: 30 }, (_, i) => `test-${i + 1}`)];
const q = s => `'${String(s).replace(/'/g, "''")}'`;
const L = ['begin;'];
for (const l of logins) {
  const email = `${l}@bofp.test`;
  L.push(`with u as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', ${q(email)}, extensions.crypt(${q(pw)}, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', ${q(JSON.stringify({ login: l }))}, now(), now(), '', '', '', '', '', '', '', '')
  returning id
), i as (
  insert into auth.identities (id, user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), id, 'email', id::text, jsonb_build_object('sub', id::text, 'email', ${q(email)}), now(), now(), now() from u
)
update public.accounts set auth_user_id = (select id from u) where login = ${q(l)};`);
}
L.push('commit;');
fs.writeFileSync(path.join(__dirname, 'seed-auth.local.sql'), L.join('\n\n') + '\n');
console.log(`${logins.length} sign-ins written`);
