-- Phase 2 migration: Phase 1 ke baad SQL Editor mein run karein
alter table profiles add column timezone text default 'Asia/Karachi';
alter table classes add column series_id uuid, add column reminded boolean default false;
create function my_role() returns text language sql security definer stable as $$select role from profiles where id=auth.uid()$$;
create policy "own timezone" on profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid() and role=my_role());
create or replace function new_user() returns trigger language plpgsql security definer as $$begin insert into profiles(id,name,email,timezone) values(new.id,coalesce(new.raw_user_meta_data->>'name',split_part(new.email,'@',1)),new.email,coalesce(new.raw_user_meta_data->>'tz','Asia/Karachi'));return new;end$$;
create function cancel_class(cid uuid) returns void language plpgsql security definer as $$begin
update classes set status='cancelled' where id=cid and student_id=auth.uid() and status='scheduled' and starts_at>now()+interval '2 hours';
if not found then raise exception 'Class sirf 2 ghante pehle tak cancel ho sakti hai'; end if; end$$;
