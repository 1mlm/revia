// Demo data for the public demo (DEMO_MODE=1): accounts, found items with photos, and loss reports at every stage.
// Accounts are re-asserted on each deploy. Items and reports are inserted once and then left as people use them.
// Never touches the monitoring tables: both KPIs on /status only ever show real measurements.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = p => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
// Hash of the demo password printed in the README (the password itself is not in the code).
const PASS_HASH = 'scrypt$43c5e52e955be9b8e1413ab49e2abff9$ca5ed14d1eea2c729181f1f01424426f788751e8cac91ce0e9357805621d236b5a0b4a727c8c8d7b521cc85b1ee4ff1a936e75875e7dbac2f9ba2e8c44d55b62';
const H = 3600e3, D = 24 * H;
const WEIGHTS = [0.35, 0.2, 0.15, 0.2, 0.1]; // category, colour, brand, place, time (same as src/lib/matching.ts)

const insert = (table, row, or = 'IGNORE') => ({
  sql: `INSERT OR ${or} INTO ${table} (${Object.keys(row).join(',')}) VALUES (${Object.keys(row).map(() => '?').join(',')})`,
  args: Object.values(row).map(v => v === null || v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : Array.isArray(v) || (typeof v === 'object' && !Buffer.isBuffer(v)) ? JSON.stringify(v) : v)
});

export async function seedDemo(client, { storageDriver = 'local', storageDir = 'storage', now = Date.now() } = {}) {
  if (storageDriver === 's3') return { seeded: false, reason: 'photo upload to S3 is not supported by the demo seed' };
  const accounts = readJson('data/demo/accounts.json');
  const geo = readJson('data/morocco.json');

  // 1) accounts: create or reset, so the README logins always work
  const ids = {};
  for (const a of accounts) {
    await client.execute({
      sql: `INSERT INTO users (id,username,name,pass_hash,role,point_id,venue_name,home_city_id,karma,failed_proofs,flagged,created_at) VALUES (?,?,?,?,?,?,?,?,0,0,0,?)
            ON CONFLICT(username) DO UPDATE SET name=excluded.name, pass_hash=excluded.pass_hash, role=excluded.role, point_id=excluded.point_id, venue_name=excluded.venue_name, home_city_id=excluded.home_city_id, failed_proofs=0, flagged=0`,
      args: [`demo-${a.username}`, a.username, a.name, PASS_HASH, a.role, a.pointId, a.venueName, a.homeCityId, now - 40 * D]
    });
    ids[a.username] = (await client.execute({ sql: 'SELECT id FROM users WHERE username=?', args: [a.username] })).rows[0].id;
    await client.execute({ sql: 'DELETE FROM counters WHERE key=?', args: [`login:${a.username}`] });
  }
  const owner = ids['revia.owner'], finder = ids['revia.finder'], staff = ids['revia.staff'];
  // a locked "Prove it" demo report gets its attempts back on the next deploy
  await client.execute("DELETE FROM proof_attempts WHERE report_id IN (SELECT id FROM loss_reports WHERE id LIKE 'demo-report-%' AND status='PROOF')");
  await client.execute("UPDATE loss_reports SET proof_status='PENDING' WHERE id LIKE 'demo-report-%' AND status='PROOF'");

  const done = await client.execute("SELECT count(*) n FROM loss_reports WHERE id='demo-report-wallet'");
  if (Number(done.rows[0].n)) return { seeded: false, reason: 'demo data already present' };

  const stmts = [];
  const photo = name => {
    const data = readFileSync(path.join(root, `data/demo/photos/${name}.jpg`));
    const key = `photos/demo/${name}.jpg`;
    if (storageDriver === 'db') stmts.push(insert('files', { key, mime: 'image/jpeg', size: data.length, data, created_at: now }, 'REPLACE'));
    else { const full = path.resolve(root, storageDir, key); mkdirSync(path.dirname(full), { recursive: true }); writeFileSync(full, data); }
    return key;
  };

  // 2) found items: [key, point, number, photo, category, colour, brand, marks, description, sealed, ageHours, status, extra]
  const FEES = { keys: ['A', 25], umbrella: ['A', 25], bottle: ['A', 25], notebook: ['A', 25], wallet: ['B', 50], bag: ['B', 50], earbuds: ['B', 50], glasses: ['B', 50], watch: ['B', 50], phone: ['C', 100], camera: ['C', 100], id_card: ['FREE', 0] };
  const item = (key, point, num, img, category, colour, brand, description, sealed, ageHours, status = 'CUSTODY', extra = {}) => {
    const id = `demo-item-${key}`, foundAt = now - ageHours * H, [fee_tier, fee_mad] = FEES[category];
    stmts.push(insert('found_items', {
      id, code: `RV-${point.toUpperCase().slice(0, 3)}-${String(num).padStart(4, '0')}`, point_id: point, finder_id: finder, image_path: photo(img), image_mime: 'image/jpeg',
      category, colour, brand, visible_marks: [], description, is_document: category === 'id_card', fee_tier, fee_mad, status, reserved_report_id: null,
      found_at: foundAt, ai_model: 'demo-data', created_at: foundAt + H, ...extra
    }));
    sealed.forEach((text, idx) => stmts.push(insert('sealed_details', { item_id: id, idx, text, updated_at: foundAt + 2 * H })));
  };
  item('wallet', 'aui', 101, 'wallet-black', 'wallet', 'black', null, 'Black bifold wallet found near the university library', ['Green sticker with a white cedar tree on the left side', 'Small gold snap button on the right card pocket'], 40);
  item('earbuds', 'ken', 101, 'earbuds', 'earbuds', 'white', 'Apple', 'White earbuds case found on a train at Kenitra station', ['A green stripe across the lower half of the case', 'A small green dot just under the stripe'], 20);
  item('backpack', 'aui', 102, 'backpack', 'bag', 'blue', null, 'Blue backpack left in a classroom building', ['Round white patch with the letters AUI', 'Small yellow tag hanging from the front zipper'], 52, 'CUSTODY', { reserved_report_id: 'demo-report-backpack' });
  item('phone', 'aui', 103, 'phone', 'phone', 'black', 'Samsung', 'Black smartphone handed in at the cafeteria', ['Lock screen shows green mountains and a yellow sun', 'Thin crack near the bottom right corner'], 30, 'CUSTODY', { reserved_report_id: 'demo-report-phone' });
  item('keys', 'tng', 101, 'keys', 'keys', null, null, 'Bunch of two keys found on a platform bench', ['Red key tag with the number 7', 'Two silver keys on one large ring'], 240, 'RETURNED', { reserved_report_id: 'demo-report-keys' });
  item('glasses', 'rba', 101, 'glasses', 'glasses', 'black', null, 'Round black glasses found in the waiting hall', ['Round black frames with thin temples', 'White reflection mark on the right lens'], 300, 'RETURNED', { reserved_report_id: 'demo-report-glasses' });
  item('umbrella-blue', 'aui', 104, 'umbrella-blue', 'umbrella', 'blue', null, 'Folded umbrella found at the main gate', ['Yellow strap around the middle', 'Curved wooden handle'], 26, 'AWAITING_DROPOFF');
  item('umbrella-red', 'rba', 102, 'umbrella-red', 'umbrella', 'red', null, 'Folded umbrella found near the ticket office', ['Yellow strap around the middle', 'Curved wooden handle'], 90);
  item('bottle', 'aui', 105, 'bottle', 'bottle', 'green', null, 'Water bottle left in the gym', ['Cream round sticker with an orange centre', 'Black screw cap'], 12, 'AWAITING_DROPOFF');
  item('notebook', 'aui', 106, 'notebook', 'notebook', 'green', null, 'Notebook found in a study room', ['Cream label that says AGILE', 'Round orange sticker on the lower cover'], 70);
  item('watch', 'mrk', 101, 'watch', 'watch', 'brown', null, 'Wrist watch found near the station entrance', ['Brown strap with a silver round case', 'Fine scratch on the glass near ten o’clock'], 110);
  item('camera', 'cas', 101, 'camera', 'camera', 'black', null, 'Compact camera found on a train seat', ['Brown leather grip on the left side', 'Blue tinted lens'], 140);
  item('wallet-brown', 'cas', 102, 'wallet-brown', 'wallet', 'brown', null, 'Brown wallet found at the taxi rank', ['Green sticker with a white tree', 'Gold button on the card pocket'], 66);
  item('id', 'rba', 103, 'id-card', 'id_card', null, null, 'Identity document (specimen), routed to the authorities', [], 48, 'ROUTED_AUTHORITIES');

  // 3) loss reports with their matches and agent history
  const report = ({ key, ownerId = owner, text, category, colour = null, brand = null, city, ageHours, status, proof = 'NONE', matched = null, extra = {} }) => {
    const id = `demo-report-${key}`, created = now - ageHours * H;
    stmts.push(insert('loss_reports', {
      id, code: `LR-DEMO-${key.toUpperCase()}`, owner_id: ownerId, input_text: text, translation_en: text, detected_lang: 'en', category, colour, brand,
      distinctive_marks: [], location_mode: 'MY_CITY', home_city_id: city, lost_city_id: city, time_from: created - 6 * H, time_to: created, status,
      matched_item_id: matched && `demo-item-${matched}`, proof_status: proof, created_at: created, updated_at: created + H, ...extra
    }));
  };
  const log = (key, ageHours, kind, title, detail = '') => stmts.push(insert('agent_logs', { report_id: `demo-report-${key}`, kind, title, detail, internal: false, created_at: now - ageHours * H }));
  const match = (key, itemKey, parts, ageHours) => {
    const total = Math.round(parts.reduce((s, v, i) => s + v * WEIGHTS[i], 0) * 1000) / 1000;
    stmts.push(insert('matches', { report_id: `demo-report-${key}`, item_id: `demo-item-${itemKey}`, total, s_category: parts[0], s_colour: parts[1], s_brand: parts[2], s_place: parts[3], s_time: parts[4], level: 'LOCAL', decision: total >= 0.8 ? 'PROOF' : total >= 0.5 ? 'WATCH' : 'IGNORE', updated_at: now - ageHours * H }));
    return total;
  };
  const found = (key, itemKey, parts, ageHours) => {
    const total = match(key, itemKey, parts, ageHours);
    log(key, ageHours, 'INFO', 'Report understood', 'Item, colour, place and time extracted');
    log(key, ageHours, 'DECISION', `Strong match (${total.toFixed(2)}): reveal nothing, start Prove it`, 'The item stays hidden. To claim it, describe its sealed details.');
  };
  const verified = (key, itemKey, claimant, ageHours, answer) => {
    stmts.push(insert('proof_attempts', { report_id: `demo-report-${key}`, item_id: `demo-item-${itemKey}`, claimant_id: claimant, answer, passed: true, matched_count: 2, feedback: 'Ownership verified. Both sealed details match your description.', created_at: now - ageHours * H }));
    log(key, ageHours, 'DECISION', 'Ownership verified (2 of 2 sealed details): chat and handover unlocked', 'The item is reserved for you. A person completes the handover with your one-time code.');
  };
  const chat = (key, side, text, ageHours) => stmts.push(insert('messages', { report_id: `demo-report-${key}`, sender_id: side === 'OWNER' ? owner : finder, side, text, blocked: false, created_at: now - ageHours * H }));

  report({ key: 'wallet', text: 'I lost my black wallet on campus this week, I think near the library.', category: 'wallet', colour: 'black', city: 'ifrane', ageHours: 42, status: 'PROOF', proof: 'PENDING', matched: 'wallet' });
  found('wallet', 'wallet', [1, 1, 0.5, 1, 1], 39);

  report({ key: 'earbuds', text: 'Nsit l-écouteurs bida dyal Apple f tran men Tanja l Knitra.', category: 'earbuds', colour: 'white', brand: 'Apple', city: null, ageHours: 22, status: 'PROOF', proof: 'PENDING', matched: 'earbuds', extra: {
    detected_lang: 'ary', translation_en: 'I forgot my white Apple earbuds on the train from Tangier to Kenitra.', location_mode: 'TRIP', home_city_id: 'ifrane', transport: 'TRAIN', origin_station_id: 'tanger-ville', dest_station_id: 'kenitra', origin_city_id: 'tangier', dest_city_id: 'kenitra',
    route_stops: ['tanger-ville', 'kenitra'], route_geometry: ['tanger-ville', 'kenitra'].map(s => geo.stations.find(x => x[0] === s)).map(s => [s[3], s[4]]) } });
  found('earbuds', 'earbuds', [1, 1, 1, 1, 1], 19);

  report({ key: 'backpack', text: 'My blue backpack stayed in a classroom after the Agile lecture.', category: 'bag', colour: 'blue', city: 'ifrane', ageHours: 54, status: 'VERIFIED', proof: 'PASSED', matched: 'backpack' });
  found('backpack', 'backpack', [1, 1, 0.5, 1, 1], 51);
  verified('backpack', 'backpack', owner, 45, 'There is a round white AUI patch and a yellow tag on the front zipper.');
  chat('backpack', 'OWNER', 'Salam! Thank you so much for handing it in.', 44);
  chat('backpack', 'FINDER', 'With pleasure. It is at Campus Security, they are open all day.', 43);

  report({ key: 'phone', text: 'I left my black Samsung phone at the cafeteria.', category: 'phone', colour: 'black', brand: 'Samsung', city: 'ifrane', ageHours: 33, status: 'HANDOVER', proof: 'PASSED', matched: 'phone' });
  found('phone', 'phone', [1, 1, 1, 1, 1], 29);
  verified('phone', 'phone', owner, 27, 'Lock screen with green mountains and a sun, and a crack bottom right.');
  chat('phone', 'OWNER', 'I will come to the desk this afternoon.', 25);
  chat('phone', 'FINDER', 'Perfect, show them your code there.', 24);

  const handover = (key, itemKey, fee, ageHours, extra) => {
    const split = [fee * 0.5, fee * 0.15, fee * 0.35].map(v => Math.round(v * 100) / 100);
    stmts.push(insert('handovers', { id: `demo-handover-${key}`, report_id: `demo-report-${key}`, item_id: `demo-item-${itemKey}`, mode: 'POINT_PICKUP', fee_mad: fee, total_mad: fee, split_finder: split[0], split_point: split[1], split_revia: split[2], payment_ref: `SBX-demo-${key}`, created_at: now - ageHours * H, updated_at: now - ageHours * H, ...extra }));
    stmts.push(insert('escrow_events', { handover_id: `demo-handover-${key}`, from_state: 'UNPAID', to_state: 'ESCROW_HELD', note: 'Paid into sandbox escrow', created_at: now - ageHours * H }));
    return split;
  };
  handover('phone', 'phone', 100, 23, { escrow_state: 'ESCROW_HELD', code: '482913', code_expires_at: now + 60 * D });
  log('phone', 23, 'INFO', '100 MAD held in escrow', 'Released only when staff scan your code.');

  for (const [key, itemKey, fee, point, city, category, colour, text, age] of [
    ['keys', 'keys', 25, 'tng', 'tangier', 'keys', null, 'I lost my keys with a red tag at Tangier station.', 250],
    ['glasses', 'glasses', 50, 'rba', 'rabat', 'glasses', 'black', 'My round black glasses disappeared at Rabat Agdal.', 310]
  ]) {
    report({ key, text, category, colour, city, ageHours: age, status: 'RETURNED', proof: 'PASSED', matched: itemKey, extra: { location_mode: 'OTHER_CITY', home_city_id: 'ifrane' } });
    found(key, itemKey, [1, colour ? 1 : 0.5, 0.5, 1, 1], age - 6);
    verified(key, itemKey, owner, age - 30, 'I described both private details.');
    const split = handover(key, itemKey, fee, age - 40, { escrow_state: 'RELEASED_ON_SCAN', released_at: now - (age - 90) * H, release_reason: 'Code scanned at the desk' });
    stmts.push(insert('escrow_events', { handover_id: `demo-handover-${key}`, from_state: 'ESCROW_HELD', to_state: 'RELEASED_ON_SCAN', note: 'Code scanned at the desk', created_at: now - (age - 90) * H }));
    for (const [party, ref, amount] of [['FINDER', finder, split[0]], ['POINT', point, split[1]], ['REVIA', null, split[2]]]) stmts.push(insert('payouts', { handover_id: `demo-handover-${key}`, party, party_ref: ref, amount_mad: amount, created_at: now - (age - 90) * H }));
    for (const [user, delta, reason] of [[finder, 20, 'Returned an item'], [owner, 5, 'Completed a return']]) stmts.push(insert('karma_events', { user_id: user, delta, reason, created_at: now - (age - 90) * H }));
    log(key, age - 90, 'DECISION', 'Handover verified by a person: escrow released', 'Code scanned at the desk');
  }

  report({ key: 'umbrella', text: 'I lost a black umbrella on campus yesterday.', category: 'umbrella', colour: 'black', city: 'ifrane', ageHours: 28, status: 'WATCH' });
  log('umbrella', 24, 'INFO', 'Report understood', 'Umbrella · black');
  match('umbrella', 'umbrella-blue', [1, 0, 0.5, 1, 1], 24);
  log('umbrella', 24, 'DECISION', 'Weak match kept on Watch', 'Same kind of item, different colour. New items are evaluated automatically.');

  report({ key: 'ring', text: 'I lost a silver ring somewhere in Ifrane.', category: 'jewellery', colour: 'silver', city: 'ifrane', ageHours: 16, status: 'WATCH' });
  log('ring', 15, 'DECISION', 'No strong match yet: Watch mode on', 'New items are evaluated automatically. Next widening: day 3 (region).');

  report({ key: 'vague', text: 'I lost something on the way.', category: null, city: 'ifrane', ageHours: 5, status: 'NEEDS_INFO', extra: { follow_ups: [{ key: 'category', question: 'What kind of item is it (phone, wallet, earbuds, keys…)?' }, { key: 'colour', question: 'What colour is it, and is there a brand or anything special about it?' }] } });
  log('vague', 5, 'DECISION', 'Report too vague: asking 2 follow-up questions');

  // karma totals follow the two completed returns
  stmts.push({ sql: 'UPDATE users SET karma=CASE id WHEN ? THEN 40 WHEN ? THEN 10 WHEN ? THEN 10 ELSE karma END WHERE id IN (?,?,?)', args: [finder, owner, staff, finder, owner, staff] });

  await client.batch(stmts, 'write');
  return { seeded: true, reason: `${accounts.length} accounts, 14 items, 9 reports` };
}
