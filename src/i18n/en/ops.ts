import type { ops as vi } from '../vi/ops';
import type { EnPart, SameAsVi } from './types';

export const ops = {
  // Status page
  'ops.nav': 'Status',
  'ops.title': 'System status',
  'ops.intro':
    'Server, backups, database, scheduled jobs and related services. Only admins can see this.',
  'ops.refresh': 'Refresh',
  'ops.checkedAt': 'Checked at {time}',
  'ops.ok': 'OK',
  'ops.warn': 'Needs attention',
  'ops.fail': 'Error',
  'ops.unknown': 'Unknown',
  'ops.never': 'None yet',
  'ops.dateTime': '{date} {time}',

  // Server, build
  'ops.server.title': 'Server',
  'ops.server.time': 'Server time',
  'ops.server.skew': 'The server clock is off from yours by {seconds|# second|# seconds}.',
  'ops.server.pg': 'Postgres',
  'ops.server.build': 'Web build',
  'ops.server.buildValue': '{commit} · built {when}',
  'ops.server.buildUnknown': 'unknown commit · built {when}',

  // Backups, VPS (backup.sh writes ops_status)
  'ops.backup.title': 'Backups and VPS',
  'ops.backup.last': 'Last backup',
  'ops.backup.missing':
    'No backup reports yet. backup.sh on the VPS writes a report after each successful backup (cron 03:15 UTC).',
  'ops.backup.stale':
    'The backup report is more than 26 hours old: the cron job on the VPS may not be running, or the last backup failed.',
  'ops.backup.dbSize': 'Database file',
  'ops.backup.storageSize': 'Storage files',
  'ops.backup.disk': 'Disk',
  'ops.backup.diskValue': '{pct}% used · {free} free',
  'ops.backup.diskHigh': 'The VPS disk is almost full ({pct}%).',
  'ops.backup.containers': 'Containers',
  'ops.backup.containersValue': '{up}/{total} running',
  'ops.r2.title': 'Back up to R2',
  'ops.r2.body':
    'Packs the database and Storage, encrypts them and uploads to R2 (studyvault/backups/). The server picks the request up within about a minute.',
  'ops.r2.button': 'Back up to R2',
  'ops.r2.requested': 'Backup requested.',
  'ops.r2.wait': 'A backup just ran. Wait {s} more seconds and try again.',
  'ops.r2.empty': 'No R2 backups yet.',
  'ops.r2.status.pending': 'Waiting for server',
  'ops.r2.status.running': 'Backing up',
  'ops.r2.status.done': 'Done',
  'ops.r2.status.failed': 'Failed',
  'ops.r2.by': 'by {name}',
  'ops.r2.recent': 'Recent backups',

  'ops.restore.title': 'Restore from R2',
  'ops.restore.body': 'Replaces all data with a backup from R2. Needs a code sent by email.',
  'ops.restore.off':
    'Turned off. To turn it on, add the allowed admin emails to STUDYVAULT_RESTORE_ADMINS in .env on the server.',
  'ops.restore.notTrusted':
    'This account is not allowed to restore. The list of allowed admins can only be changed on the server.',
  'ops.restore.button': 'Choose a backup',
  'ops.restore.recent': 'Recent restores',
  'ops.restore.status.pending': 'Waiting for server',
  'ops.restore.status.running': 'Restoring',
  'ops.restore.status.done': 'Done',
  'ops.restore.status.failed': 'Failed, old data kept',
  'ops.restore.row': 'To the backup from {time}',
  'ops.restore.safety': 'Backup taken before the restore: {file}',
  'ops.restore.pick': 'Backups on R2',
  'ops.restore.empty': 'No backups on R2 yet.',
  'ops.restore.old':
    'Older than the current database structure: migrations must be run again after the restore.',
  'ops.restore.lose':
    'Everything changed since the backup will be lost: lessons, questions, accounts, progress. The server saves a copy of the current data first.',
  'ops.restore.down':
    'The site goes down for about a minute and you may have to log in again. Images and PDFs on R2 do not change.',
  'ops.restore.send': 'Send a code to {email}',
  'ops.restore.code': 'Confirmation code',
  'ops.restore.codeHint':
    'The 6-digit code just sent to {email}, valid for 10 minutes. Check Spam too.',
  'ops.restore.target': 'Restore to the backup from {time}',
  'ops.restore.back': 'Choose another backup',
  'ops.restore.confirm': 'Restore the system',
  'ops.restore.working':
    'Confirmed. The server starts within about a minute and the site will go down for a while. Do not edit anything until it finishes.',
  'ops.restore.reload': 'Reload the page',
  'ops.restore.done': 'Restore finished. Reload the page to see the restored data.',
  'ops.restore.failed': 'The restore failed and the data is unchanged. Error: {error}',
  'ops.restore.signedOut':
    'Your session is no longer valid, usually because the data has been replaced. Reload the page and log in again.',
  'ops.restore.error.notConfigured': 'Restore is turned off on the server.',
  'ops.restore.error.notTrusted': 'This account is not allowed to restore.',
  'ops.restore.error.notReady':
    'The database does not have the restore feature. If you just restored an old backup, run the migrations again.',
  'ops.restore.error.inProgress': 'Another restore is in progress.',
  'ops.restore.error.emailFailed': 'The email could not be sent. Try again.',
  'ops.restore.error.codeExpired': 'This code no longer works. Send a new one.',
  'ops.restore.error.codeWrong': 'Wrong code.',
  'ops.restore.error.codeWrongLeft': 'Wrong code. {n} attempts left.',
  'ops.restore.error.wait': 'Wait {s} more seconds before sending another code.',
  'ops.backup.containersBad': 'Problems: {names}',

  // Services
  'ops.services.title': 'Services',
  'ops.services.r2': 'R2 file storage (files Edge Function)',
  'ops.services.adminUsers': 'Edge Function admin-users',
  'ops.services.latency': '{ms} ms (round trip {total} ms)',
  'ops.services.error': 'Error: {code}',
  'ops.services.smtpOn': 'Email sending: SMTP configured',
  'ops.services.smtpOff': 'Email sending: SMTP not configured',
  'ops.services.sandbox': 'HTML pages (Worker sandbox)',
  'ops.services.sandboxOff': 'VITE_SANDBOX_ORIGIN is not set: HTML pages run in srcdoc.',
  'ops.services.sandboxOpen': 'Open {origin} to check',
  'ops.services.sandboxNote':
    'The browser cannot call the sandbox origin directly (CSP): open the link to test it by hand.',

  // Migrations
  'ops.migrations.title': 'Migrations',
  'ops.migrations.applied': 'Applied on the server',
  'ops.migrations.appliedValue': '{count|# file|# files} · latest {id} ({when})',
  'ops.migrations.bundled': 'This web build needs',
  'ops.migrations.bundledValue': '{count|# file|# files}',
  'ops.migrations.noBundle':
    'This build does not include the migration list (built without the backend repo).',
  'ops.migrations.missing': 'Not applied on the server: {ids}',
  'ops.migrations.extra': 'Extra on the server (web build older than the database): {ids}',
  'ops.migrations.match': 'Matches the web build.',

  // Database
  'ops.db.title': 'Database',
  'ops.db.size': 'Size',
  'ops.db.counts': 'Row counts',
  'ops.db.tables': 'Largest tables',
  'ops.db.table': 'Table',
  'ops.db.tableSize': 'Size',
  'ops.db.tableRows': 'Rows (estimated)',
  'ops.db.count.profiles': 'Accounts',
  'ops.db.count.spaces': 'Spaces',
  'ops.db.count.items': 'Items',
  'ops.db.count.questions': 'Questions',
  'ops.db.count.lessons': 'Lessons',
  'ops.db.count.item_files': 'PDF / HTML files',
  'ops.db.count.assets': 'Images',
  'ops.db.count.attempts': 'Quiz attempts',
  'ops.db.count.question_stats': 'Question stats',
  'ops.db.count.annotations': 'Notes, bookmarks',
  'ops.db.count.import_runs': 'Imports',
  'ops.db.count.audit_logs': 'Audit log entries',

  // pg_cron
  'ops.cron.title': 'Scheduled jobs',
  'ops.cron.unavailable': 'Could not read pg_cron (extension not installed?).',
  'ops.cron.empty': 'No jobs yet.',
  'ops.cron.job': 'Job',
  'ops.cron.schedule': 'Schedule (UTC)',
  'ops.cron.last': 'Last run',
  'ops.cron.failed7d': 'Failures (7 days)',
  'ops.cron.inactive': 'Paused',
  'ops.cron.notRun': 'Not run yet',
  'ops.cron.status.succeeded': 'Succeeded',
  'ops.cron.status.failed': 'Failed',
  'ops.cron.status.running': 'Running',
  'ops.cron.status.starting': 'Running',
  'ops.cron.status.other': '{status}',

  // Files, R2 cleanup queue
  'ops.storage.title': 'Files and cleanup queue',
  'ops.storage.itemFiles': 'PDF / HTML files',
  'ops.storage.assets': 'Lesson images',
  'ops.storage.gc': 'R2 file deletion queue',
  'ops.storage.gcValue': '{count|# file|# files}',
  'ops.storage.gcStuck':
    '{count|# file still fails|# files still fail} after several deletion attempts.',
  'ops.storage.gcOldest': 'Oldest: {when}',

  // Views on the status page
  'ops.viewsStatus.title': 'View statistics',
  'ops.viewsStatus.today': 'Views today (UTC)',
  'ops.viewsStatus.ipOk': 'Receiving visitor IPs (last at {when}).',
  'ops.viewsStatus.noIp':
    'Not receiving visitor IPs (the cf-connecting-ip / x-forwarded-for header does not reach Postgres): only views are counted, not visitors, and view inflation is not blocked. Last at {when}.',
  'ops.viewsStatus.none': 'No views recorded yet.',

  // Space Views tab
  'ops.views.tab': 'Views',
  'ops.views.intro':
    'How often the space page and each item are opened. Views by people who can edit the space and by bots are not counted. No cookies are used.',
  'ops.views.range': 'Time range',
  'ops.views.range30': '30 days',
  'ops.views.range90': '90 days',
  'ops.views.totalViews': 'Views',
  'ops.views.totalVisitors': 'Daily visitors',
  'ops.views.visitorsHint':
    'Sum of unique visitors per day: one person visiting on three days counts three times.',
  'ops.views.chart': 'Views per day, {from} to {to}',
  'ops.views.dayTip': '{date}: {views|# view|# views}, {visitors|# visitor|# visitors}',
  'ops.views.items': 'By item',
  'ops.views.item': 'Item',
  'ops.views.itemViews': 'Views',
  'ops.views.lastDay': 'Latest',
  'ops.views.deletedItem': 'Deleted item',
  'ops.views.empty': 'No views in this period yet.',
  'ops.views.utcNote': 'Days are counted in UTC (a new day starts at 7 a.m. Vietnam time).',

  // Overview page card
  'ops.top.title': 'Most viewed spaces',
  'ops.top.subtitle': 'Last 30 days',
  'ops.top.empty': 'No views in the last 30 days.',
  'ops.top.views': '{count|# view|# views}',
  'ops.top.trashed': 'In trash',
  'ops.top.status': 'System status',

  // Help
  'ops.help.title': 'View statistics',
  'ops.help.intro':
    'StudyVault counts how often the space page and each item are opened so authors know which content gets used. No ads, and no data is sent to third parties.',
  'ops.help.noCookie':
    'No cookies or long-term browser storage are used. The browser only remembers "this page was reported" for the open session (sessionStorage), which is gone when you close the tab.',
  'ops.help.ip':
    'IP addresses are never stored as is: the server hashes the IP with a random string (salt) that changes every day, only to count unique visitors per day and block view inflation. For IPv6, the server uses only the /64 network part.',
  'ops.help.retention':
    'A day’s salt is deleted when that day ends and the hashes after 2 days (once an admin enables the cleanup job); only after the salt is deleted does it become impossible to link that day’s visitors to other days. Salts and hashes are not included in backups. Daily totals (numbers only) are kept for 400 days.',
  'ops.help.notCounted':
    'Not counted: people who can edit the space, admins, bots and automated tools, and content you cannot view.',
  'ops.help.who':
    'Editors see the numbers in the Views tab of spaces they can edit; admins also see the most viewed spaces on the Overview page.',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = [
  'ops.server.pg',
  'ops.services.adminUsers',
  'ops.cron.job',
];
