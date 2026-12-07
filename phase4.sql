-- Phase 4 migration: phase3.sql ke baad run karein
alter table profiles drop constraint profiles_role_check;
alter table profiles add constraint profiles_role_check check(role in('admin','teacher','student','parent'));
alter table classes add column duration_min int default 30;
create table teacher_rates(teacher_id uuid primary key references profiles(id) on delete cascade,rate numeric default 0);
create table parent_links(parent_id uuid references profiles(id) on delete cascade,student_id uuid references profiles(id) on delete cascade,primary key(parent_id,student_id));
create table invoices(id uuid primary key default gen_random_uuid(),student_id uuid references profiles(id) on delete cascade,amount numeric not null,currency text default 'PKR',period text,due_date date,status text default 'unpaid' check(status in('unpaid','pending','paid')),method text,reference text,created_at timestamptz default now(),paid_at timestamptz);
create function is_parent_of(sid uuid) returns boolean language sql security definer stable as $$select exists(select 1 from parent_links where parent_id=auth.uid() and student_id=sid)$$;
alter table teacher_rates enable row level security;alter table parent_links enable row level security;alter table invoices enable row level security;
create policy "admin rates" on teacher_rates for all to authenticated using(is_admin()) with check(is_admin());
create policy "teacher reads own rate" on teacher_rates for select to authenticated using(teacher_id=auth.uid());
create policy "admin links" on parent_links for all to authenticated using(is_admin()) with check(is_admin());
create policy "parent reads links" on parent_links for select to authenticated using(parent_id=auth.uid());
create policy "admin invoices" on invoices for all to authenticated using(is_admin()) with check(is_admin());
create policy "family reads invoices" on invoices for select to authenticated using(student_id=auth.uid() or is_parent_of(student_id));
create policy "parent reads kids" on profiles for select to authenticated using(is_parent_of(id) or exists(select 1 from classes c where is_parent_of(c.student_id) and c.teacher_id=profiles.id));
create policy "parent reads classes" on classes for select to authenticated using(is_parent_of(student_id));
create policy "parent reads progress" on progress for select to authenticated using(is_parent_of(student_id));
create policy "parent reads homework" on homework for select to authenticated using(is_parent_of(student_id));
create or replace function cancel_class(cid uuid) returns void language plpgsql security definer as $$begin
update classes set status='cancelled' where id=cid and (student_id=auth.uid() or is_parent_of(student_id)) and status='scheduled' and starts_at>now()+interval '2 hours';
if not found then raise exception 'Class sirf 2 ghante pehle tak cancel ho sakti hai'; end if; end$$;
create function submit_payment(iid uuid,ref text) returns void language plpgsql security definer as $$begin
update invoices set status='pending',method='manual',reference=ref where id=iid and status='unpaid' and (student_id=auth.uid() or is_parent_of(student_id));
if not found then raise exception 'Invoice nahi mila'; end if; end$$;
