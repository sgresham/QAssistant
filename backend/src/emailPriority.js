const SECURITY_PATTERN = /verification|security alert|sign-?in|password|one[- ]time|2fa|authentication/i;
const MONEY_PATTERN = /invoice|receipt|payment|statement|overdue|refund|tax|billing/i;
const UPDATE_PATTERN = /shipping|delivery|order|invitation|invite|appointment|booking|reservation|account/i;
const NEWSLETTER_PATTERN = /newsletter|digest|weekly|daily|roundup|substack/i;
const SELF_DIGEST_PATTERN = /daily|digest|report|picks|races|tips|summary|briefing/i;

export const GROUP_ORDER = ['needsYou', 'updates', 'reading', 'noise'];

function senderMatches(ruleMatch, from) {
  const value = String(from || '').toLowerCase();
  const match = String(ruleMatch || '').toLowerCase();
  return !!match && value.includes(match);
}

export function classifyEmail(message, rules = [], options = {}) {
  const labels = message.labelIds || [];
  const headers = message.headers || {};
  const subject = headers.subject || '';
  const from = headers.from || '';
  const bulk = !!headers['list-unsubscribe'] || /bulk|list/i.test(headers.precedence || '');

  const rule = rules.find((entry) => senderMatches(entry.match, from));
  if (rule?.action === 'ignore') return { group: 'noise', score: -100 };
  if (rule?.action === 'important') return { group: 'needsYou', score: 100 };

  let score = 0;
  if (labels.includes('IMPORTANT')) score += 40;
  if (labels.includes('STARRED')) score += 40;
  if (labels.includes('CATEGORY_PERSONAL')) score += 15;
  if (labels.includes('CATEGORY_PROMOTIONS')) score -= 50;
  if (labels.includes('CATEGORY_SOCIAL')) score -= 40;
  if (labels.includes('CATEGORY_FORUMS')) score -= 30;
  if (bulk) score -= 40;
  if (/no-?reply|do-?not-?reply/i.test(from)) score -= 20;
  if (SECURITY_PATTERN.test(subject)) score += 35;
  if (MONEY_PATTERN.test(subject)) score += 25;
  if (UPDATE_PATTERN.test(subject)) score += 10;

  let group;
  if (labels.includes('IMPORTANT') || labels.includes('STARRED') || SECURITY_PATTERN.test(subject)) {
    group = 'needsYou';
  } else if (
    options.userEmail &&
    from.toLowerCase().includes(String(options.userEmail).toLowerCase()) &&
    SELF_DIGEST_PATTERN.test(subject)
  ) {
    group = 'reading';
  } else if (
    labels.includes('CATEGORY_PROMOTIONS') ||
    labels.includes('CATEGORY_SOCIAL') ||
    labels.includes('CATEGORY_FORUMS')
  ) {
    group = 'noise';
  } else if (NEWSLETTER_PATTERN.test(subject) || (bulk && /newsletter|digest|weekly|daily/i.test(subject))) {
    group = 'reading';
  } else if (bulk) {
    group = 'noise';
  } else if (
    labels.includes('CATEGORY_UPDATES') ||
    MONEY_PATTERN.test(subject) ||
    UPDATE_PATTERN.test(subject)
  ) {
    group = 'updates';
  } else {
    group = score >= 0 ? 'needsYou' : 'noise';
  }

  return { group, score };
}
