import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const root = new URL("../../frontend/", import.meta.url);
const read = (relative) => fs.readFileSync(new URL(relative, root), 'utf8');

test('Help retains topic discovery and renders only configured Contact Us methods', () => {
  const support = read('./app/dashboard/support/page.tsx');
  assert.match(support, /Wallet operations/);
  assert.match(support, /Contact Us/);
  assert.match(support, /External contact options are unavailable here/);
  assert.match(support, /Contact options are unavailable right now/);
  assert.match(support, /For in-app help, message NEXI Support/);
  assert.ok(support.includes('href="/dashboard/messages"'), "Help links to the dedicated in-app Messages surface");
  assert.doesNotMatch(support, /Help topic detail|Chat with NEXI|Open chat|communications\/tickets/);
  assert.match(support, /supportContactsQueryOptions\(\)/);
  assert.match(read('./app/lib/public-reference-queries.ts'), /api\.get<unknown>\('\/public\/config\/support', \{ signal \}\)/);
  assert.match(support, /telegramUrl: string \| null; email: string \| null/);
  assert.match(support, /contacts\.telegramUrl &&/);
  assert.match(support, /contacts\.email &&/);
  // R2: topic-specific icons, with the existing contact/search affordances.
  const iconImport = support.match(/import \{([^}]+)\} from 'lucide-react'/);
  assert.ok(iconImport);
  const icons = new Set(iconImport[1].split(',').map((name) => name.trim()));
  for (const [category, icon] of [['Wallet', 'WalletCards'], ['Account', 'UserRound'], ['Trading', 'ChartCandlestick'], ['Security', 'ShieldCheck']]) {
    assert.ok(icons.has(icon), `Missing ${icon}`);
    assert.ok(support.includes(`category: '${category}', icon: ${icon}`));
  }
  for (const icon of ['Mail', 'Search', 'Send']) {
    assert.ok(icons.has(icon));
    assert.ok(support.includes(`<${icon} `));
  }
  assert.match(support, /<topic\.icon[^>]*aria-hidden="true"/);
  assert.doesNotMatch(support, /communications\/tickets|Recent tickets|Ticket timeline|Submit ticket/);
});

test('messages is one customer-service chat with an accessible history drawer', () => {
  const messages = read('./app/dashboard/messages/page.tsx');
  assert.match(messages, /Nexi Customer Service/);
  assert.match(messages, /NexiLogoMark compact/);
  assert.match(messages, /setHistoryOpen\(true\)/);
  assert.match(messages, /<ModalSurface open=\{historyOpen\} onClose=\{\(\) => setHistoryOpen\(false\)\} title="Message history" align="left">/);
  assert.match(messages, /state === 'READY' && messages.length === 0/);
  assert.match(messages, /Start a conversation/);
  assert.doesNotMatch(messages, /Local welcome · not sent by support/);
  assert.match(messages, /<LocalDateTime value=\{message\.createdAt\}/);
  assert.match(messages, /message\.readAt \? 'Read' : 'Sent'/);
  assert.doesNotMatch(messages, /recipientId|Report conversation|Conversation filters|Message summary/);
});

test('messages pages the canonical support thread and rejects stale session results', () => {
  const messages = read('./app/dashboard/messages/page.tsx');
  assert.match(messages, /api\.get<unknown>\('\/communications\/support\/thread', \{ params: \{ page: pageNumber, limit: PAGE_SIZE \}, signal \}\)/);
  assert.match(messages, /const PAGE_SIZE = 100/);
  assert.match(messages, /stableConversationId !== page\.conversationId/);
  assert.match(messages, /if \(page\.messages\.length < PAGE_SIZE \|\| unseen\.length === 0\) break/);
  assert.match(messages, /generation !== loadGeneration\.current \|\| requestUserId !== userIdRef\.current/);
});

test('messages marks only unread incoming items and reconciles persisted read receipts', () => {
  const messages = read('./app/dashboard/messages/page.tsx');
  assert.match(messages, /message\.senderId === requestUserId \|\| message\.readAt/);
  assert.match(messages, /api\.post<unknown>\(`\/communications\/messages\/\$\{encodeURIComponent\(message\.id\)\}\/read`, \{\}, \{ signal \}\)/);
  assert.match(messages, /readReceipt\(response\.data, message\.id\)/);
  assert.match(messages, /loaded\[index\] = \{ \.\.\.loaded\[index\], readAt \}/);
  assert.match(messages, /setMessages\(\(current\) => requestUserId === userIdRef\.current/);
  assert.match(messages, /sessionController\.current\?\.abort\(\)/);
  assert.match(messages, /readInFlight\.current\.has\(readKey\)/);
});

test('messages sends through the support route and reuses an idempotency key on retry', () => {
  const messages = read('./app/dashboard/messages/page.tsx');
  assert.match(messages, /api\.post(?:<[^>]+>)?\('\/communications\/support\/messages'/);
  assert.match(messages, /attachmentIds: requestAttachments\.map\(\(item\) => item\.id\)/);
  assert.match(messages, /const idempotencyKey = pendingMessageKey \?\? globalThis\.crypto\?\.randomUUID/);
  assert.doesNotMatch(messages, /recipientId\s*[:,}]/);
  assert.match(messages, /Your message was not sent\. You can try again\./);
  assert.match(messages, /Recheck the original message before sending another/);
});

test('messages provides emoji insertion, multipart upload and authorized attachment reads', () => {
  const messages = read('./app/dashboard/messages/page.tsx');
  assert.match(messages, /setEmojiOpen\(\(value\) => !value\)/);
  assert.match(messages, /fileInputRef\.current\?\.click\(\)/);
  assert.match(messages, /data\.append\('file', file\)/);
  assert.match(messages, /api\.post<unknown>\('\/communications\/support\/attachments', data\)/);
  assert.match(messages, /api\.get<Blob>\(`\/communications\/support\/attachments\/\$\{encodeURIComponent\(attachment\.id\)\}`/);
  assert.match(messages, /Preview image/);
  assert.match(messages, /<Image src=\{previewUrl\} alt=\{attachment\.name\}/);
  assert.match(messages, /URL\.revokeObjectURL\(url\)/);
});

test('support messages reacts to communication reconnects and avoids fake persisted greetings', () => {
  const messages = read('./app/dashboard/messages/page.tsx');
  assert.match(messages, /type === 'MESSAGE_SENT' \|\| event\?\.type === 'MESSAGE_READ'/);
  assert.match(messages, /socket\.off\('communications\.event'/);
  assert.match(messages, /socket\.disconnect\(\)/);
  assert.doesNotMatch(messages, /ARCHIVED/);
});

test('messages reads the current session token for each realtime connection', () => {
  const messages = read('./app/dashboard/messages/page.tsx');
  assert.match(messages, /auth: \(callback\) => callback\(\{ token: getAccessToken\(\) \}\)/);
  assert.doesNotMatch(messages, /auth: \{ token \}/);
});

test('announcements and learn send the active locale to canonical backend content endpoints', () => {
  const announcements = read('./app/dashboard/announcement/page.tsx');
  const learn = read('./app/dashboard/learn/LearnContent.tsx');
  const notifications = read('./app/components/NotificationsPanel.tsx');
  assert.match(announcements, /useLocale/);
  assert.match(announcements, /announcementsQueryOptions\(announcementEndpoint, locale\)/);
  assert.match(read('./app/lib/public-reference-queries.ts'), /params: \{ locale \}, signal/);
  assert.match(learn, /useLocale/);
  assert.match(learn, /learnArticlesQueryOptions\(locale\)/);
  const learnQueries = read('./app/lib/learn-queries.ts');
  assert.match(learnQueries, /communications\/learn', \{ params: \{ locale \}, signal \}/);
  assert.match(learnQueries, /communications\/learn\/\$\{encodeURIComponent\(slug\)\}/);
  assert.match(notifications, /role="dialog"/);
  assert.match(notifications, /Retry/);
});

test('notification history can load older pages and preserves the principal and generation fence', () => {
  const source = read('./app/components/NotificationsPanel.tsx');
  assert.match(source, /page <= requestedPages/);
  assert.match(source, /params: \{ page, limit: pageSize \}/);
  assert.match(source, /if \(!currentRequest\(\)\) return;/);
  assert.match(source, /if \(seen\.has\(id\)\) continue;/);
  assert.match(source, /requestedPagesRef\.current = 1/);
  assert.match(source, /Load older notifications/);
  assert.match(source, /notifications in the loaded history/);
});

test('notification refresh retains history on transient failures and clears it on collection denial', () => {
  const source = read('./app/components/NotificationsPanel.tsx');
  assert.match(source, /listReadController\.current\?\.abort\(\)/);
  assert.match(source, /signal: controller\.signal/);
  assert.match(source, /denial === ['\"]UNAUTHENTICATED['\"] \|\| denial === ['\"]FORBIDDEN['\"]/);
  assert.match(source, /setNotifications\(\[\]\)/);
  assert.match(source, /setUnreadCount\(null\)/);
  assert.match(source, /Showing previously loaded notifications/);
  assert.match(source, /\{visibleNotifications\.map\(/);
});

test('selected Learn article keeps truthful detail state when its request fails', () => {
  const source = read('./app/dashboard/learn/LearnContent.tsx');
  assert.match(source, /selectedArticleQuery\.data \?\? selected/);
  assert.match(source, /selectedArticleFailed/);
  assert.match(source, /The full article could not be loaded\. Showing the lesson summary\./);
  assert.match(source, /selectedArticle \? <article>/);
  assert.match(source, /onClick=\{\(\) => \{ void selectedArticleQuery\.refetch\(\); \}\}/);
});
test('message emoji controls use shared visible portal, natural grid and explicit focus return', () => {
  const source = read('./app/dashboard/messages/page.tsx');
  const modal = read('./app/components/ModalSurface.tsx');
  assert.match(source, /<ModalSurface open=\{emojiOpen\}/);
  assert.match(source, /returnFocus=\{\(\) => emojiReturnToComposer\.current \? inputRef\.current : null\}/);
  assert.doesNotMatch(source, /absolute bottom-12 left-0/);
  assert.match(modal, /const preferred = returnFocus\?\.\(\)/);
  assert.match(source, /principal !== userIdRef\.current/);
});
