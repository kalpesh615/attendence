import { useState } from 'react'
import Timetable from './Timetable'
import Live from './Live'
import Reports from './Reports'

export default function Teacher({ profile }) {
  const [tab, setTab] = useState('tt')
  const tabs = [['tt', 'Timetable'], ['live', 'Live attendance'], ['rep', 'Reports']]
  return (
    <>
      <div className="tabs">
        {tabs.map(([k, l]) => (
          <button key={k} className={'tab ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'tt' && <Timetable profile={profile} onStarted={() => setTab('live')} />}
      {tab === 'live' && <Live profile={profile} />}
      {tab === 'rep' && <Reports profile={profile} />}
    </>
  )
}
