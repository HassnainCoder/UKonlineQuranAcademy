-- Phase 3 migration: phase2.sql ke baad run karein
create table progress(id uuid primary key default gen_random_uuid(),student_id uuid references profiles(id) on delete cascade,teacher_id uuid references profiles(id) on delete set null,kind text check(kind in('sabaq','sabqi','manzil','nazra')),surah int check(surah between 1 and 114),from_ayah int check(from_ayah>0),to_ayah int,rating int check(rating between 1 and 5),note text,created_at timestamptz default now(),check(to_ayah>=from_ayah));
create table homework(id uuid primary key default gen_random_uuid(),student_id uuid references profiles(id) on delete cascade,teacher_id uuid references profiles(id) on delete set null,title text,details text,due_date date,status text default 'assigned' check(status in('assigned','submitted','reviewed')),student_note text,feedback text,created_at timestamptz default now());
alter table progress enable row level security;alter table homework enable row level security;
create policy "admin progress" on progress for all to authenticated using(is_admin()) with check(is_admin());
create policy "teacher adds progress" on progress for insert to authenticated with check(teacher_id=auth.uid() and exists(select 1 from classes c where c.teacher_id=auth.uid() and c.student_id=progress.student_id));
create policy "teacher reads progress" on progress for select to authenticated using(teacher_id=auth.uid());
create policy "student reads progress" on progress for select to authenticated using(student_id=auth.uid());
create policy "admin homework" on homework for all to authenticated using(is_admin()) with check(is_admin());
create policy "teacher homework" on homework for all to authenticated using(teacher_id=auth.uid()) with check(teacher_id=auth.uid() and exists(select 1 from classes c where c.teacher_id=auth.uid() and c.student_id=homework.student_id));
create policy "student reads homework" on homework for select to authenticated using(student_id=auth.uid());
create function submit_homework(hid uuid,note text) returns void language plpgsql security definer as $$begin
update homework set status='submitted',student_note=note where id=hid and student_id=auth.uid() and status='assigned';
if not found then raise exception 'Homework nahi mila'; end if; end$$;
