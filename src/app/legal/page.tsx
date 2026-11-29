import { Panel } from '@/components/ui';

const RULES = [
  { icon: 'search' as const, title: 'No public list of found items', text: 'REVIA never publishes found items. There is no page, map or API that lists them. A claimant sees only that a candidate exists, and must describe two sealed details before anything about the item is shared.' },
  { icon: 'key' as const, title: 'Sealed details', text: 'When an item is logged, two specific details visible on it are sealed. They are stored on the server only, readable by intake staff of the custody point and administrators, never sent to claimants and blocked from chat.' },
  { icon: 'id' as const, title: 'Documents lane', text: 'Identity cards (CNIE), passports, driving licences and bank cards are never shown, never charged for and are routed to the authorities. The owner is told where to collect them through official channels.' },
  { icon: 'alert' as const, title: 'Stolen, not lost', text: 'If you mark an item as stolen, REVIA gives police guidance, charges 0 MAD, pays no finder reward and flags the case for anti-fraud review. Report the theft to the police or Gendarmerie.' },
  { icon: 'shield' as const, title: 'Personal data (Law 09-08)', text: 'We keep what matching needs: your report, voice note, route and time window, and photos of found items. Live location is shared only during a 30-minute handover window and is deleted when it ends. Chat is masked (Owner #XXXX, Finder #YYYY) and moderated before delivery: phone numbers, emails, addresses, sealed details and off-app payments are blocked.' },
  { icon: 'box' as const, title: 'Payments and escrow', text: 'Fees are 0 / 25 / 50 / 100 MAD by category, plus optional transfer or courier costs and an optional tip that goes 100% to the finder. Money is held by a payment institution licensed by Bank Al-Maghrib and released only when a person scans the one-time code, or 48 h after a courier delivery with no problem reported. This installation uses a sandbox provider: no real money moves until a licensed partner is connected.' },
  { icon: 'handover' as const, title: 'Human in the loop', text: 'AI suggests matches and grades answers; it never hands anything over. Every release needs a person to scan or type the owner’s one-time code and check the item against its photo.' },
  { icon: 'sparkles' as const, title: 'Karma', text: 'Karma rewards honest finders and helpful staff. It is non-cashable, cannot be exchanged for money or goods and can be removed for abuse.' },
  { icon: 'scale' as const, title: 'Fair use', text: 'Three failed ownership checks flag an account for review. Fake claims, harassment and attempts to move payments outside REVIA lead to suspension and may be reported.' },
];

export default function Legal() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {RULES.map(rule => (
        <Panel key={rule.title} title={rule.title} icon={rule.icon}>
          <p className="text-sm text-muted-foreground">{rule.text}</p>
        </Panel>
      ))}
    </div>
  );
}
