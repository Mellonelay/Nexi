import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL("../../frontend/", import.meta.url);
const header = readFileSync(new URL('app/components/AppHeader.tsx', root), 'utf8');
const panel = readFileSync(new URL('app/components/NotificationsPanel.tsx', root), 'utf8');

assert.match(header, /NotificationsPanel/);
assert.match(header, /aria-controls="nexi-notifications-panel"/);
assert.match(header, /setNotificationsOpen\(\(open\) => !open\)/);
assert.match(panel, /id="nexi-notifications-panel"/);
assert.match(panel, /role="group"\s+aria-label="Notification categories"/);
assert.match(panel, /aria-pressed=\{category === item\}/);
assert.doesNotMatch(panel, /role="tab(list)?"/);
assert.match(panel, /function notificationEventLabel/);
assert.match(panel, /notificationEventLabel\(notif\.sourceType, notif\.category\)/);
assert.doesNotMatch(panel, /\{notif\.sourceType\}|Receipt available · \{notif\.sourceRecordType\}/);
assert.match(panel, /Related Wallet receipt available/);
assert.match(panel, /data\?\.id !== id \|\| data\?\.userId !== requestPrincipalId/);
assert.match(panel, /typeof data\.readAt !== "string" \|\| !Number\.isFinite\(Date\.parse\(data\.readAt\)\)/);
console.log('Notifications header, category and human-readable event semantics: PASS');
