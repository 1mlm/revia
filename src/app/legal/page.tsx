export default function Legal() {
  const S = ({ t, children }: { t: string; children: React.ReactNode }) => <div className="card col" style={{ gap: 6 }}><div className="ct">{t}</div><div className="small" style={{ color: 'var(--ink2)' }}>{children}</div></div>;
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <S t="No public list of found items">REVIA never publishes found items. There is no page, map or API that lists them. A claimant sees only that a candidate exists, and must describe two sealed details before anything about the item is shared.</S>
      <S t="Sealed details">When an item is logged, two specific details visible on it are sealed. They are stored on the server only, readable by intake staff of the custody point and administrators, never sent to claimants and blocked from chat.</S>
      <S t="Documents lane">Identity cards (CNIE), passports, driving licences and bank cards are never shown, never charged for and are routed to the authorities. The owner is told where to collect them through official channels.</S>
      <S t="Stolen, not lost">If you mark an item as stolen, REVIA gives police guidance, charges 0 MAD, pays no finder reward and flags the case for anti-fraud review. Report the theft to the police or Gendarmerie.</S>
      <S t="Personal data (Law 09-08)">We keep what matching needs: your report, voice note, route and time window, and photos of found items. Live location is shared only during a 30-minute handover window and is deleted when it ends. Chat is masked (Owner #XXXX, Finder #YYYY) and moderated before delivery: phone numbers, emails, addresses, sealed details and off-app payments are blocked.</S>
      <S t="Payments and escrow">Fees are 0 / 25 / 50 / 100 MAD by category, plus optional transfer or courier costs and an optional tip that goes 100% to the finder. Money is held by a payment institution licensed by Bank Al-Maghrib and released only when a person scans the one-time code, or 48 h after a courier delivery with no problem reported. This installation uses a sandbox provider: no real money moves until a licensed partner is connected.</S>
      <S t="Human in the loop">AI suggests matches and grades answers; it never hands anything over. Every release needs a person to scan or type the owner’s one-time code and check the item against its photo.</S>
      <S t="Karma">Karma rewards honest finders and helpful staff. It is non-cashable, cannot be exchanged for money or goods and can be removed for abuse.</S>
      <S t="Fair use">Three failed ownership checks flag an account for review. Fake claims, harassment and attempts to move payments outside REVIA lead to suspension and may be reported.</S>
    </div>
  );
}
