'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { CONTROL_CLASS, Emoji, Facts, Field, Notice, Panel, Select } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

export default function Profile() {
  const { me, refresh, toast } = useApp(); const ref = useReference();
  const [city, setCity] = useState(me?.homeCityId || ''), [name, setName] = useState(me?.name || '');
  useEffect(() => { setCity(me?.homeCityId || ''); setName(me?.name || ''); }, [me]);
  if (!me) return null;
  const save = async () => { try { await api('/api/auth/me', { method: 'PATCH', body: { name, homeCityId: city || null } }); await refresh(); toast('Profile saved'); } catch (e) { toast('Could not save', (e as Error).message, true); } };
  const pointName = me.pointId ? ref?.points.find(p => p.id === me.pointId)?.name : null;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Your details" emoji="bear">
        <Field label="Name"><input className={CONTROL_CLASS} value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Home city"><Select value={city} onChange={e => setCity(e.target.value)}><option value="">Not set</option>{ref?.cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Button className="h-10" onClick={save}>Save</Button>
      </Panel>
      <Panel title="Karma" emoji="sparkles">
        <div className="flex items-center gap-3"><Emoji name="sprout" size={64} /><span className="text-6xl font-bold text-primary">{me.karma}</span></div>
        <Facts rows={[['Username', me.username], ['Role', me.role], ...(pointName ? [['Point', pointName] as [string, string]] : [])]} />
        <Notice>Karma is a reputation score for honest finders and helpful staff. It cannot be cashed out, sold or transferred.</Notice>
      </Panel>
    </div>
  );
}
