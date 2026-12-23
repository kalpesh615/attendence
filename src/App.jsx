import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Auth from './Auth'
import Teacher from './Teacher'
import Student from './Student'

export default function App() {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return setProfile(null)
    supabase.from('profiles').select('*').eq('id', session.user.id).single().then(({ data }) => setProfile(data))
  }, [session])

  if (session === undefined) return <p className="wrap">Loading…</p>
  if (!session) return <Auth />
  if (!profile) return <p className="wrap">Loading profile…</p>

  return (
    <div className="wrap">
      <div className="top">
        <h1>Attendance</h1>
        <div className="row">
          <span className="tag">{profile.full_name} ({profile.role})</span>
          <button className="btn" onClick={() => supabase.auth.signOut()}>Log out</button>
        </div>
      </div>
      {profile.role === 'teacher' ? <Teacher profile={profile} /> : <Student profile={profile} />}
    </div>
  )
}
