import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { byRoll } from './util'

export default function Live({ profile }) {
  const [s, setS] = useState(null)
  const [students, setStudents] = useState([])
  const [present, setPresent] = useState(new Set())
  const [code, setCode] = useState('')
  const [left, setLeft] = useState(30)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('sessions').select('*, timetable(subject, division, classrooms(name))')
        .eq('teacher_id', profile.id).is('ended_at', null).maybeSingle()
      setS(data)
      if (data) {
        const st = await supabase.from('profiles').select('id, full_name, roll_no').eq('role', 'student').eq('division', data.timetable.division)
        setStudents((st.data || []).sort(byRoll))
      }
      setLoaded(true)
    })()
  }, [])

  useEffect(() => {
    if (!s) return
    const tick = async () => {
      const c = await supabase.rpc('get_code', { p_session: s.id })
      if (c.data) setCode(c.data)
      const a = await supabase.from('attendance').select('student_id').eq('session_id', s.id)
      setPresent(new Set((a.data || []).map((r) => r.student_id)))
    }
    tick()
    const i = setInterval(tick, 3000)
    const j = setInterval(() => setLeft(30 - (Math.floor(Date.now() / 1000) % 30)), 500)
    return () => { clearInterval(i); clearInterval(j) }
  }, [s])

  async function toggle(id) {
    const on = present.has(id)
    await supabase.rpc('set_attendance', { p_session: s.id, p_student: id, p_present: !on })
    const next = new Set(present)
    on ? next.delete(id) : next.add(id)
    setPresent(next)
  }
  async function end() {
    await supabase.rpc('end_session', { p_session: s.id })
    setS(null)
  }

  if (!loaded) return <p>Loading…</p>
  if (!s) return <div className="card"><p>No lecture is running. Start one from the Timetable tab.</p></div>
  return (
    <div className="card">
      <h2>{s.timetable.subject} · {s.timetable.division} · {s.timetable.classrooms?.name}</h2>
      <p className="mute">Show this code on the board. It changes every 30 seconds ({left}s). Students can mark attendance for {s.window_minutes} minutes after the start.</p>
      <div className="code">{code || '——————'}</div>
      <p><b>{present.size}</b> / {students.length} present</p>
      <div className="scroll">
        <table>
          <thead><tr><th>Roll</th><th>Name</th><th className="c">Status</th><th className="c">Override</th></tr></thead>
          <tbody>
            {students.map((st) => (
              <tr key={st.id}>
                <td>{st.roll_no}</td><td>{st.full_name}</td>
                <td className={'c ' + (present.has(st.id) ? 'p' : 'a')}>{present.has(st.id) ? 1 : 0}</td>
                <td className="c"><button className="btn" onClick={() => toggle(st.id)}>Toggle</button></td>
              </tr>
            ))}
            {!students.length && <tr><td colSpan="4" className="mute">No students are registered in this division yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 10 }}><button className="btn acc" onClick={end}>End lecture and save</button></div>
    </div>
  )
}
