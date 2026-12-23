import { useEffect, useState } from 'react'
import * as XLSX from 'xlsx'
import { supabase } from './supabase'
import { byRoll, label } from './util'

export default function Reports({ profile }) {
  const [tts, setTts] = useState([])
  const [sel, setSel] = useState('')
  const [data, setData] = useState(null)
  const groups = [...new Set(tts.map((t) => t.subject + '|' + t.division))]

  useEffect(() => {
    supabase.from('timetable').select('id, subject, division').eq('teacher_id', profile.id).then(({ data }) => {
      setTts(data || [])
      if (data?.length) setSel(data[0].subject + '|' + data[0].division)
    })
  }, [])
  useEffect(() => { if (sel) build() }, [sel])

  async function build() {
    const [subject, division] = sel.split('|')
    const ids = tts.filter((t) => t.subject === subject && t.division === division).map((t) => t.id)
    const ss = await supabase.from('sessions').select('id, started_at').in('timetable_id', ids).not('ended_at', 'is', null).order('started_at')
    const sessions = ss.data || []
    const st = await supabase.from('profiles').select('id, full_name, roll_no').eq('role', 'student').eq('division', division)
    const students = (st.data || []).sort(byRoll)
    const at = sessions.length
      ? await supabase.from('attendance').select('session_id, student_id').in('session_id', sessions.map((x) => x.id))
      : { data: [] }
    const got = new Set((at.data || []).map((a) => a.session_id + a.student_id))
    const rows = students.map((s) => {
      const marks = sessions.map((x) => (got.has(x.id + s.id) ? 1 : 0))
      const tot = marks.reduce((a, b) => a + b, 0)
      return { ...s, marks, tot, pct: sessions.length ? Math.round((tot * 100) / sessions.length) : 0 }
    })
    setData({ subject, division, sessions, rows })
  }

  const last = data ? data.sessions.length - 1 : -1
  const absentLast = data ? data.rows.filter((r) => last >= 0 && !r.marks[last]) : []
  const risk = data ? data.rows.filter((r) => data.sessions.length && r.pct < 75).sort((a, b) => a.pct - b.pct) : []
  const need = (r) => Math.max(0, 3 * data.sessions.length - 4 * r.tot)

  function download() {
    const { rows, sessions, subject, division } = data
    const s1 = [['Roll', 'Name', ...sessions.map((x) => label(x.started_at)), 'Total', '%'],
      ...rows.map((r) => [r.roll_no, r.full_name, ...r.marks, r.tot, r.pct])]
    const s2 = [['Roll', 'Name', 'Overall %'], ...absentLast.map((r) => [r.roll_no, r.full_name, r.pct])]
    const s3 = [['Roll', 'Name', 'Overall %', 'Lectures needed in a row to reach 75%'], ...risk.map((r) => [r.roll_no, r.full_name, r.pct, need(r)])]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s1), 'Attendance')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s2), 'Absent last lecture')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s3), 'Below 75 percent')
    XLSX.writeFile(wb, `${subject}_${division}_attendance.xlsx`)
  }

  if (!tts.length) return <div className="card"><p>Add a lecture in the Timetable tab first.</p></div>
  return (
    <>
      <div className="card">
        <h2>Attendance report</h2>
        <div className="row">
          <select value={sel} onChange={(e) => setSel(e.target.value)}>
            {groups.map((g) => <option key={g} value={g}>{g.replace('|', ' · ')}</option>)}
          </select>
          <button className="btn acc" disabled={!data || !data.sessions.length} onClick={download}>Download Excel (3 sheets)</button>
        </div>
        {data && !data.sessions.length && <p className="mute">No finished lectures yet. End a lecture to see it here.</p>}
        {data && data.sessions.length > 0 && (
          <div className="scroll">
            <table>
              <thead><tr><th>Roll</th><th>Name</th>{data.sessions.map((x) => <th key={x.id} className="c">{label(x.started_at)}</th>)}<th className="c">%</th></tr></thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.roll_no}</td><td>{r.full_name}</td>
                    {r.marks.map((m, i) => <td key={i} className={'c ' + (m ? 'p' : 'a')}>{m}</td>)}
                    <td className="c">{r.pct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data && data.sessions.length > 0 && (
        <>
          <div className="card">
            <h2>Absent in the last lecture ({label(data.sessions[last].started_at)})</h2>
            {absentLast.length ? <p>{absentLast.map((r) => `${r.roll_no} ${r.full_name}`).join(', ')}</p> : <p className="mute">No one was absent.</p>}
          </div>
          <div className="card">
            <h2>Insights: below 75%</h2>
            {risk.length ? risk.map((r) => (
              <p key={r.id}><b>{r.roll_no} {r.full_name}</b> is at <span className="a">{r.pct}%</span>. Needs the next <b>{need(r)}</b> lectures in a row to reach 75%.</p>
            )) : <p className="mute">Everyone is at 75% or above.</p>}
          </div>
        </>
      )}
    </>
  )
}
