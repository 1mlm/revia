'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';

export default function Profile() {
  const { me, refresh, toast } = useApp(); const ref = useReference();
  const [city, setCity] = useState(me?.homeCityId || ''), [name, setName] = useState(me?.name || '');
  useEffect(() => { setCity(me?.homeCityId || ''); setName(me?.name || ''); }, [me]);
  if (!me) return null;
  const save = async () => { try { await api('/api/auth/me', { method: 'PATCH', body: { name, homeCityId: city || null } }); await refresh(); toast('Profile saved'); } catch (e) { toast('Could not save', (e as Error).message, true); } };
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card col" style={{ gap: 14 }}>
        <div className="field"><label>Name</label><input className="inp" value={name} onChange={e => setName(e.target.value)} /></div>
        <div className="field"><label>Home city</label><select className="inp" value={city} onChange={e => setCity(e.target.value)}><option value="">Not set</option>{ref?.cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <button className="btn" onClick={save}>Save</button>
      </div>
      <div className="card col">
        <div className="kv small"><div className="k">Username</div><div className="v">{me.username}</div><div className="k">Role</div><div className="v">{me.role}</div>{me.pointId && <><div className="k">Point</div><div className="v">{ref?.points.find(p => p.id === me.pointId)?.name}</div></>}<div className="k">Karma</div><div className="v">{me.karma}</div></div>
        <div className="notice teal small">Karma is a reputation score for honest finders and helpful staff. It cannot be cashed out, sold or transferred.</div>
      </div>
    </div>
  );
}
