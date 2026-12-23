import { useState } from 'react'
import { supabase } from './supabase'

export default function Auth() {
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ email: '', password: '', full_name: '', roll_no: '', division: '' })
  const [msg, setMsg] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    const { error } =
      mode === 'login'
        ? await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
        : await supabase.auth.signUp({
            email: f.email,
            password: f.password,
            options: { data: { full_name: f.full_name, roll_no: f.roll_no, division: f.division } },
          })
    if (error) setMsg(error.message)
  }

  return (
    <form className="card login" onSubmit={submit}>
      <h1>Attendance</h1>
      <p className="mute">Attendance works only inside the classroom, during lecture time.</p>
      {mode === 'signup' && (
        <>
          <input placeholder="Full name" value={f.full_name} onChange={set('full_name')} required />
          <input placeholder="Roll no. (students)" value={f.roll_no} onChange={set('roll_no')} />
          <input placeholder="Division, e.g. TY-A (students)" value={f.division} onChange={set('division')} />
        </>
      )}
      <input type="email" placeholder="Email" value={f.email} onChange={set('email')} required />
      <input type="password" placeholder="Password (min 6 characters)" value={f.password} onChange={set('password')} required minLength={6} />
      <button className="btn pri" type="submit">{mode === 'login' ? 'Log in' : 'Create account'}</button>
      <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
        {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
      </button>
      {msg && <p className="a">{msg}</p>}
    </form>
  )
}
