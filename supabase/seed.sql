-- LOCAL DEVELOPMENT ONLY. `supabase db reset` loads this into the local database; it is never
-- applied to a hosted project. Every record is labelled as a sample and must not ship.
-- Accounts have no password, so nobody can sign in as them.

do $$
declare
  founders jsonb := '[
    {"id":"10000000-0000-0000-0000-000000000001","email":"sample-amina@example.test","slug":"sample-amina","name":"Amina (sample)","bio":"Sample profile for local development. Runs a weekend bakery stall.","location":"Minneapolis, MN","tone":0},
    {"id":"10000000-0000-0000-0000-000000000002","email":"sample-bilal@example.test","slug":"sample-bilal","name":"Bilal (sample)","bio":"Sample profile for local development. Builds simple budgeting tools.","location":"St Paul, MN","tone":1},
    {"id":"10000000-0000-0000-0000-000000000003","email":"sample-safiya@example.test","slug":"sample-safiya","name":"Safiya (sample)","bio":"Sample profile for local development. Designs modest workwear.","location":"Remote","tone":4}
  ]';
  f jsonb;
  rev uuid;
  pid uuid;
  oid uuid;
  i int;
  cats text[] := array['Paid Work','Cofounders','Partnerships','Early Users','Customers','Support','Other','Early Users'];
  pays text[] := array['Paid','Equity only','Unpaid','Other benefit','Paid','Unpaid','Other benefit','Paid'];
begin
  for f in select * from jsonb_array_elements(founders) loop
    insert into auth.users (id, email) values ((f->>'id')::uuid, f->>'email');
    update public.founders set email_verified_at = now(), avatar_tone = (f->>'tone')::smallint where id = (f->>'id')::uuid;
    insert into public.founder_profile_revisions (founder_id, name, bio, location, website_url, social_url)
      values ((f->>'id')::uuid, f->>'name', f->>'bio', f->>'location', '', '') returning id into rev;
    update public.founders set published_profile_revision_id = rev, slug = f->>'slug', first_published_at = now(), onboarding_step = 3
      where id = (f->>'id')::uuid;

    insert into public.projects (founder_id) values ((f->>'id')::uuid) returning id into pid;
    insert into public.project_revisions (project_id, founder_id, name, short_description, stage, category, location, website_url, about)
      values (pid, (f->>'id')::uuid, 'Sample project of ' || (f->>'name'), 'A sample project for local development.',
              (array['Idea','Building','Launched'])[1 + (f->>'tone')::int % 3], 'Sample category', f->>'location', '', '')
      returning id into rev;
    update public.projects set published_revision_id = rev, slug = (f->>'slug') || '-project', publication = 'published', first_published_at = now()
      where id = pid;
  end loop;

  for i in 1..8 loop
    select (founders -> ((i - 1) % 3)) into f;
    insert into public.opportunities (founder_id) values ((f->>'id')::uuid) returning id into oid;
    insert into public.opportunity_revisions (opportunity_id, founder_id, project_id, title, category, what, involve, gain,
      compensation, location_type, location_text, deadline, response_type, response_destination)
    values (oid, (f->>'id')::uuid,
      case when i % 2 = 0 then (select id from public.projects where founder_id = (f->>'id')::uuid limit 1) end,
      'Sample opportunity ' || i, cats[i], 'A sample opportunity for local development. Not real.',
      'Nothing; this is sample data.', 'A sample benefit. Not real.', pays[i],
      case when i % 3 = 0 then 'in_person' else 'remote' end,
      case when i % 3 = 0 then 'Minneapolis' else '' end,
      case when i % 4 = 0 then current_date + 30 end,
      'link', 'https://example.com/sample-' || i)
    returning id into rev;
    update public.opportunities
       set published_revision_id = rev, slug = 'sample-opportunity-' || i, publication = 'published', first_published_at = now() - (i || ' minutes')::interval,
           status = case when i = 8 then 'paused' else 'open' end
     where id = oid;
  end loop;
end $$;

-- Local invitation for development and tests: code LOCAL-INVITE, unlimited uses. Hosted projects
-- never get it (they are set up with `supabase db push`, which doesn't run this file).
insert into private.invitations (code_hash, hint, note, max_uses, expires_at)
values (private.invitation_hash('LOCAL-INVITE'), 'VITE', 'Local development and tests (sample)', null,
        now() + interval '10 years');
