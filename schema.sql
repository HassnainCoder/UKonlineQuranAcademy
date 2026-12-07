-- Phase 1 schema. Naye Supabase project mein SQL Editor mein run karein.
-- (Purane Phase 0 tables hon to pehle: drop table classes, people, bookings cascade;)
create table profiles(id uuid primary key references auth.users on delete cascade,name text,email text,role text not null default 'student' check(role in('admin','teacher','student')),created_at timestamptz default now());
create table bookings(id uuid primary key default gen_random_uuid(),name text,phone text,email text,course text,preferred_time text,status text default 'new',created_at timestamptz default now());
create table classes(id uuid primary key default gen_random_uuid(),title text,teacher_id uuid references profiles(id) on delete set null,student_id uuid references profiles(id) on delete set null,starts_at timestamptz,status text default 'scheduled' check(status in('scheduled','done','absent','cancelled')),notes text,room text unique default replace(gen_random_uuid()::text,'-',''),created_at timestamptz default now());

create function is_admin() returns boolean language sql security definer stable as $$select exists(select 1 from profiles where id=auth.uid() and role='admin')$$;
create function new_user() returns trigger language plpgsql security definer as $$begin insert into profiles(id,name,email) values(new.id,coalesce(new.raw_user_meta_data->>'name',split_part(new.email,'@',1)),new.email);return new;end$$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

alter table profiles enable row level security;alter table bookings enable row level security;alter table classes enable row level security;
create policy "anyone books" on bookings for insert to anon,authenticated with check(true);
create policy "admin bookings" on bookings for all to authenticated using(is_admin()) with check(is_admin());
create policy "profiles read" on profiles for select to authenticated using(is_admin() or id=auth.uid() or exists(select 1 from classes c where (c.teacher_id=auth.uid() and c.student_id=profiles.id) or (c.student_id=auth.uid() and c.teacher_id=profiles.id)));
create policy "admin edit profiles" on profiles for update to authenticated using(is_admin()) with check(is_admin());
create policy "admin delete profiles" on profiles for delete to authenticated using(is_admin());
create policy "admin classes" on classes for all to authenticated using(is_admin()) with check(is_admin());
create policy "own classes read" on classes for select to authenticated using(teacher_id=auth.uid() or student_id=auth.uid());
create policy "teacher updates own" on classes for update to authenticated using(teacher_id=auth.uid()) with check(teacher_id=auth.uid());

-- Pehla admin: pehle app mein signup karein, phir yeh chalayen (apni email likhein):
-- update profiles set role='admin' where email='your@email.com';
