-- Run this whole file once in Supabase > SQL Editor > New query > Run.
create extension if not exists pgcrypto;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'student' check (role in ('student','teacher')),
  full_name text not null,
  roll_no text,
  division text,
  created_at timestamptz default now()
);
create table teacher_emails (email text primary key);   -- emails listed here become teachers when they sign up
create table classrooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lat double precision not null,
  lng double precision not null,
  radius_m int not null default 40
);
create table timetable (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references profiles(id) default auth.uid(),
  subject text not null,
  division text not null,
  classroom_id uuid not null references classrooms(id),
  day int not null check (day between 0 and 6),          -- 0 = Sunday
  start_time time not null,
  end_time time not null
);
create table sessions (
  id uuid primary key default gen_random_uuid(),
  timetable_id uuid not null references timetable(id) on delete cascade,
  teacher_id uuid not null references profiles(id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  window_minutes int not null default 15
);
create table session_secrets (                            -- no policies: nobody can read this from the app
  session_id uuid primary key references sessions(id) on delete cascade,
  secret text not null default encode(gen_random_bytes(16), 'hex')
);
create table attendance (
  session_id uuid references sessions(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  marked_at timestamptz not null default now(),
  method text not null default 'self',
  distance_m double precision,
  primary key (session_id, student_id)
);

-- new user -> profile
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, role, full_name, roll_no, division) values (
    new.id,
    case when exists (select 1 from teacher_emails where lower(email) = lower(new.email)) then 'teacher' else 'student' end,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), new.email),
    nullif(new.raw_user_meta_data->>'roll_no',''),
    nullif(new.raw_user_meta_data->>'division',''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function is_teacher() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and role = 'teacher') $$;
create function my_division() returns text language sql stable security definer set search_path = public as
$$ select division from profiles where id = auth.uid() $$;

-- row level security
alter table profiles enable row level security;
alter table classrooms enable row level security;
alter table timetable enable row level security;
alter table sessions enable row level security;
alter table session_secrets enable row level security;
alter table attendance enable row level security;
alter table teacher_emails enable row level security;

create policy p_profiles_sel on profiles for select using (id = auth.uid() or is_teacher());
create policy p_class_sel on classrooms for select using (auth.uid() is not null);
create policy p_class_ins on classrooms for insert with check (is_teacher());
create policy p_tt_sel on timetable for select using (teacher_id = auth.uid() or division = my_division());
create policy p_tt_ins on timetable for insert with check (is_teacher() and teacher_id = auth.uid());
create policy p_tt_del on timetable for delete using (teacher_id = auth.uid());
create policy p_ses_sel on sessions for select using (
  teacher_id = auth.uid() or
  (ended_at is null and exists (select 1 from timetable t where t.id = sessions.timetable_id and t.division = my_division())));
create policy p_att_sel on attendance for select using (
  student_id = auth.uid() or exists (select 1 from sessions s where s.id = attendance.session_id and s.teacher_id = auth.uid()));

-- secret code (changes every 30 s, computed on the server)
create function code_at(p_session uuid, p_back int) returns text language sql stable security definer set search_path = public as $$
  select lpad(((('x' || substr(md5(secret || (floor(extract(epoch from now()) / 30)::bigint - p_back)::text), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0')
  from session_secrets where session_id = p_session
$$;
revoke execute on function code_at(uuid, int) from public, anon, authenticated;

create function get_code(p_session uuid) returns text language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from sessions where id = p_session and teacher_id = auth.uid() and ended_at is null) then
    raise exception 'Not allowed';
  end if;
  return code_at(p_session, 0);
end $$;

create function start_session(p_timetable uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare t timetable; sid uuid; ist timestamp := now() at time zone 'Asia/Kolkata';
begin
  select * into t from timetable where id = p_timetable and teacher_id = auth.uid();
  if t.id is null then raise exception 'Not your lecture'; end if;
  if extract(dow from ist)::int <> t.day or ist::time < t.start_time - interval '10 minutes' or ist::time > t.end_time then
    raise exception 'Outside the scheduled lecture time (% to %, IST)', t.start_time, t.end_time;
  end if;
  update sessions set ended_at = now() where teacher_id = auth.uid() and ended_at is null;
  insert into sessions (timetable_id, teacher_id) values (p_timetable, auth.uid()) returning id into sid;
  insert into session_secrets (session_id) values (sid);
  return sid;
end $$;

create function end_session(p_session uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update sessions set ended_at = now() where id = p_session and teacher_id = auth.uid();
end $$;

create function mark_attendance(p_session uuid, p_code text, p_lat double precision, p_lng double precision, p_accuracy double precision default 0)
returns json language plpgsql security definer set search_path = public as $$
declare s sessions; t timetable; c classrooms; dist double precision; d text;
begin
  select * into s from sessions where id = p_session;
  if s.id is null or s.ended_at is not null then raise exception 'This lecture is not active'; end if;
  select * into t from timetable where id = s.timetable_id;
  select division into d from profiles where id = auth.uid() and role = 'student';
  if d is null or d <> t.division then raise exception 'This lecture is not for your division'; end if;
  if now() > s.started_at + make_interval(mins => s.window_minutes) then raise exception 'The attendance window is closed'; end if;
  if p_code is distinct from code_at(p_session, 0) and p_code is distinct from code_at(p_session, 1) then
    raise exception 'Wrong or expired code';
  end if;
  select * into c from classrooms where id = t.classroom_id;
  dist := 6371000 * 2 * asin(sqrt(power(sin(radians(p_lat - c.lat) / 2), 2) +
          cos(radians(c.lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - c.lng) / 2), 2)));
  if dist - least(coalesce(p_accuracy, 0), 30) > c.radius_m then
    raise exception 'You are not in the classroom (% m away)', round(dist);
  end if;
  insert into attendance (session_id, student_id, distance_m) values (p_session, auth.uid(), dist) on conflict do nothing;
  return json_build_object('ok', true, 'distance_m', round(dist));
end $$;

create function set_attendance(p_session uuid, p_student uuid, p_present boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from sessions where id = p_session and teacher_id = auth.uid()) then raise exception 'Not allowed'; end if;
  if p_present then
    insert into attendance (session_id, student_id, method) values (p_session, p_student, 'teacher') on conflict do nothing;
  else
    delete from attendance where session_id = p_session and student_id = p_student;
  end if;
end $$;
