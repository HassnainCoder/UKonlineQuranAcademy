-- Phase 6 migration: phase4.sql ke baad run karein (audio recitation + security hardening)
alter table homework add column audio_path text;
drop function submit_homework(uuid,text);
create function submit_homework(hid uuid,note text,audio text default null) returns void language plpgsql security definer as $$begin
update homework set status='submitted',student_note=note,audio_path=audio where id=hid and (student_id=auth.uid() or is_parent_of(student_id)) and status='assigned';
if not found then raise exception 'Homework not found'; end if; end$$;

insert into storage.buckets(id,name,public) values('recitations','recitations',false) on conflict do nothing;
create policy "upload recitations" on storage.objects for insert to authenticated with check(bucket_id='recitations' and ((storage.foldername(name))[1]=auth.uid()::text or is_parent_of(((storage.foldername(name))[1])::uuid)));
create policy "read recitations" on storage.objects for select to authenticated using(bucket_id='recitations' and (is_admin() or (storage.foldername(name))[1]=auth.uid()::text or is_parent_of(((storage.foldername(name))[1])::uuid) or exists(select 1 from classes c where c.teacher_id=auth.uid() and c.student_id::text=(storage.foldername(name))[1])));

-- Teacher class/homework ke teacher_id, student_id, room badal nahi sakta
create function guard_class() returns trigger language plpgsql as $$begin
if not is_admin() and (new.teacher_id is distinct from old.teacher_id or new.student_id is distinct from old.student_id or new.room is distinct from old.room or new.series_id is distinct from old.series_id) then raise exception 'Not allowed'; end if; return new; end$$;
create trigger guard_class before update on classes for each row execute function guard_class();
create function guard_hw() returns trigger language plpgsql as $$begin
if not is_admin() and (new.teacher_id is distinct from old.teacher_id or new.student_id is distinct from old.student_id) then raise exception 'Not allowed'; end if; return new; end$$;
create trigger guard_hw before update on homework for each row execute function guard_hw();

-- Booking form spam se bachao
alter table bookings add check(char_length(name)<=100 and char_length(coalesce(phone,''))<=40 and char_length(coalesce(email,''))<=200 and char_length(coalesce(preferred_time,''))<=200);
