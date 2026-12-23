# Attendance app (Phase 1)

Login, timetable, classroom GPS + rotating-code attendance (checked on the server), live list with teacher override, Excel report (3 sheets), below-75% insights.

## Setup
1. Create a free project at supabase.com (region: Mumbai).
2. Supabase > SQL Editor > New query: paste all of `supabase/schema.sql` > Run.
3. Supabase > Authentication > Providers > Email: turn OFF "Confirm email" (for testing).
4. Make yourself a teacher BEFORE you sign up. In the SQL Editor run:
   `insert into teacher_emails values ('your-email@example.com');`
5. Supabase > Project Settings > API: copy the Project URL and the anon public key.
6. Copy `.env.example` to `.env` and paste both values.
7. In this folder run `npm install`, then `npm run dev`, then open http://localhost:5173

## Test
- Teacher: sign up with the email from step 4. Timetable > "Add a classroom" (stand in the classroom), add a lecture for today at the current time, Start lecture.
- Student: sign up in another browser or phone with a different email, roll no. and the SAME division (e.g. TY-A). Enter the code from the teacher screen > Mark attendance.
- Teacher: End lecture and save > Reports > Download Excel.

## Notes
- Phones only allow GPS on HTTPS. localhost works on your PC; for phones deploy the app (Vercel/Netlify, free) and add the two env vars there.
- Web apps cannot detect fake-GPS apps. The rotating code and the server-side checks reduce cheating.
- New teachers: add their email to `teacher_emails` before they sign up.
