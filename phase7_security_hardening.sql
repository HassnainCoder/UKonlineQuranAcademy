-- Phase 7: security-definer hardening
-- Run in Supabase SQL Editor only after reviewing the current schema.
-- This migration preserves existing business rules and tightens function resolution
-- so SECURITY DEFINER functions cannot be redirected through a caller-controlled search_path.

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.my_role()
returns text
language sql
security definer
stable
set search_path = ''
as $$
  select role
  from public.profiles
  where id = auth.uid();
$$;

create or replace function public.is_parent_of(sid uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.parent_links
    where parent_id = auth.uid()
      and student_id = sid
  );
$$;

create or replace function public.new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, name, email, timezone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'tz', 'Asia/Karachi')
  );
  return new;
end;
$$;

create or replace function public.cancel_class(cid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.classes
  set status = 'cancelled'
  where id = cid
    and (student_id = auth.uid() or public.is_parent_of(student_id))
    and status = 'scheduled'
    and starts_at > now() + interval '2 hours';

  if not found then
    raise exception 'Class sirf 2 ghante pehle tak cancel ho sakti hai';
  end if;
end;
$$;

create or replace function public.submit_homework(hid uuid, note text, audio text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.homework
  set status = 'submitted',
      student_note = note,
      audio_path = audio
  where id = hid
    and (student_id = auth.uid() or public.is_parent_of(student_id))
    and status = 'assigned';

  if not found then
    raise exception 'Homework not found';
  end if;
end;
$$;

create or replace function public.submit_payment(iid uuid, ref text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.invoices
  set status = 'pending',
      method = 'manual',
      reference = ref
  where id = iid
    and status = 'unpaid'
    and (student_id = auth.uid() or public.is_parent_of(student_id));

  if not found then
    raise exception 'Invoice nahi mila';
  end if;
end;
$$;

create or replace function public.guard_class()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_admin()
     and (
       new.teacher_id is distinct from old.teacher_id
       or new.student_id is distinct from old.student_id
       or new.room is distinct from old.room
       or new.series_id is distinct from old.series_id
     ) then
    raise exception 'Not allowed';
  end if;
  return new;
end;
$$;

create or replace function public.guard_hw()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_admin()
     and (
       new.teacher_id is distinct from old.teacher_id
       or new.student_id is distinct from old.student_id
     ) then
    raise exception 'Not allowed';
  end if;
  return new;
end;
$$;

-- Only authenticated users need these helpers/RPCs through RLS or the app.
revoke all on function public.is_admin() from public, anon;
revoke all on function public.my_role() from public, anon;
revoke all on function public.is_parent_of(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_parent_of(uuid) to authenticated;

revoke all on function public.cancel_class(uuid) from public, anon;
revoke all on function public.submit_homework(uuid, text, text) from public, anon;
revoke all on function public.submit_payment(uuid, text) from public, anon;
grant execute on function public.cancel_class(uuid) to authenticated;
grant execute on function public.submit_homework(uuid, text, text) to authenticated;
grant execute on function public.submit_payment(uuid, text) to authenticated;

-- Trigger functions are invoked by their existing triggers, not exposed as RPCs.
revoke all on function public.new_user() from public, anon, authenticated;
revoke all on function public.guard_class() from public, anon, authenticated;
revoke all on function public.guard_hw() from public, anon, authenticated;
