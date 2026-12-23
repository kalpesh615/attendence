import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { label } from './util'

export default function Student({ profile }) {
  const [s, setS] = useState(null)
  const [done, setDone] = useState(false)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [hist, setHist] = useState([])

  async function load() {
    const { data } = await supabase.from('sessions').select('id, started_at, window_minutes, timetable(subject, classrooms(name))')
      .is('ended_at', null).order('started_at', { ascending: false }).limit(1).maybeSingle()
    setS(data)
    if (data) {
      const a = await supabase.from('attendance').select('session_id').eq('session_id', data.id).eq('student_id', profile.id)
      setDone((a.data || []).length > 0)
    }
    const h = await supabase.from('attendance').select('marked_at, sessions(timetable(subject))').eq('student_id', profile.id).order('marked_at', { ascending: false }).limit(10)
    setHist(h.data || [])
  }
  useEffect(() => { load(); const i = setInterval(load, 10000); return () => clearInterval(i) }, [])

  function mark() {
    setMsg('')
    if (!navigator.geolocation) return setMsg('This browser does not support location.')
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const { error } = await supabase.rpc('mark_attendance', {
          p_session: s.id, p_code: code.trim(), p_lat: p.coords.latitude, p_lng: p.coords.longitude, p_accuracy: p.coords.accuracy,
        })
        setBusy(false)
        if (error) setMsg(error.message)
        else { setDone(true); load() }
      },
      (e) => { setBusy(false); setMsg('Could not get your location: ' + e.message + '. Allow location access and try again.') },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  return (
    <>
      <div className="card">
        <h2>Mark attendance</h2>
        {!s && <p className="mute">No lecture is running for your division right now.</p>}
        {s && (
          <>
            <p><b>{s.timetable.subject}</b> · {s.timetable.classrooms?.name} · started {label(s.started_at)}</p>
            {done ? <p className="p">Your attendance is marked.</p> : (
              <div className="row">
                <input inputMode="numeric" maxLength={6} placeholder="6-digit code from the board" value={code} onChange={(e) => setCode(e.target.value)} />
                <button className="btn acc" disabled={busy || code.length !== 6} onClick={mark}>{busy ? 'Checking location…' : 'Mark attendance'}</button>
              </div>
            )}
          </>
        )}
        {msg && <p className="a">{msg}</p>}
      </div>
      <div className="card">
        <h2>Recent attendance</h2>
        {hist.length ? hist.map((h, i) => <p key={i}>✅ {h.sessions?.timetable?.subject} · {label(h.marked_at)}</p>) : <p className="mute">Nothing yet.</p>}
      </div>
    </>
  )
}
