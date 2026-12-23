import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { DAYS, nowHM } from './util'

export default function Timetable({ profile, onStarted }) {
  const [rows, setRows] = useState([])
  const [rooms, setRooms] = useState([])
  const [msg, setMsg] = useState('')
  const [roomName, setRoomName] = useState('')
  const [f, setF] = useState({ subject: '', division: '', classroom_id: '', day: new Date().getDay(), start_time: nowHM(0), end_time: nowHM(1) })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function load() {
    const t = await supabase.from('timetable').select('*, classrooms(name)').eq('teacher_id', profile.id).order('day').order('start_time')
    const c = await supabase.from('classrooms').select('*').order('name')
    setRows(t.data || [])
    setRooms(c.data || [])
  }
  useEffect(() => { load() }, [])

  function addRoom() {
    if (!roomName.trim()) return setMsg('Enter a classroom name first.')
    setMsg('Getting your location…')
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const { error } = await supabase.from('classrooms').insert({ name: roomName.trim(), lat: p.coords.latitude, lng: p.coords.longitude })
        setMsg(error ? error.message : `Saved "${roomName}" at your current location (accuracy ±${Math.round(p.coords.accuracy)} m).`)
        setRoomName('')
        load()
      },
      (e) => setMsg('Could not get location: ' + e.message),
      { enableHighAccuracy: true, timeout: 15000 }
    )
  }

  async function add(e) {
    e.preventDefault()
    if (!f.classroom_id) return setMsg('Choose a classroom.')
    const { error } = await supabase.from('timetable').insert({ ...f, day: +f.day })
    setMsg(error ? error.message : 'Lecture added.')
    load()
  }
  async function start(id) {
    const { error } = await supabase.rpc('start_session', { p_timetable: id })
    if (error) setMsg(error.message)
    else onStarted()
  }
  async function del(id) {
    if (confirm('Delete this lecture and its attendance?')) {
      await supabase.from('timetable').delete().eq('id', id)
      load()
    }
  }

  return (
    <>
      <div className="card">
        <h2>My timetable</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Subject</th><th>Division</th><th>Classroom</th><th>Day</th><th>Time</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.subject}</td><td>{r.division}</td><td>{r.classrooms?.name}</td>
                  <td>{DAYS[r.day]}</td><td>{r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)}</td>
                  <td className="row">
                    <button className="btn acc" onClick={() => start(r.id)}>Start lecture</button>
                    <button className="btn" onClick={() => del(r.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan="6" className="mute">No lectures yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>Add a classroom</h2>
        <p className="mute">Stand inside the classroom, enter its name and tap the button. Your current GPS position becomes the classroom location (40 m radius).</p>
        <div className="row">
          <input placeholder="e.g. Room 204" value={roomName} onChange={(e) => setRoomName(e.target.value)} />
          <button className="btn" onClick={addRoom}>Save my current location</button>
        </div>
      </div>

      <form className="card" onSubmit={add}>
        <h2>Add a lecture</h2>
        <div className="row">
          <input placeholder="Subject" value={f.subject} onChange={set('subject')} required />
          <input placeholder="Division (e.g. TY-A)" value={f.division} onChange={set('division')} required />
          <select value={f.classroom_id} onChange={set('classroom_id')} required>
            <option value="">Classroom…</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <select value={f.day} onChange={set('day')}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          <input type="time" value={f.start_time} onChange={set('start_time')} required />
          <input type="time" value={f.end_time} onChange={set('end_time')} required />
        </div>
        <button className="btn pri" type="submit">Save lecture</button>
        <p className="mute">Lectures can only be started during their scheduled time (IST). To test now, keep today and the current time.</p>
      </form>
      {msg && <div className="toast">{msg}</div>}
    </>
  )
}
