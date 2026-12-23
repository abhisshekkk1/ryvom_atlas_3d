import { describe, expect, it } from 'vitest';
import { buildGitHubIssueUrl, buildReportText } from './ReportModal';

const ctx = {
  name: 'Biceps brachii (biceps-brachii)',
  mode: 'trainer',
  lang: 'en',
  pageUrl: 'https://www.ryvom.in/?mode=trainer&structure=biceps-brachii'
};

describe('report modal helpers', () => {
  it('builds report text with context and user input', () => {
    const text = buildReportText(ctx, 'Insertion looks wrong & too low', 'See Gray’s Anatomy');
    expect(text).toContain('Structure: Biceps brachii (biceps-brachii)');
    expect(text).toContain('Mode: trainer');
    expect(text).toContain('Insertion looks wrong & too low');
    expect(text).toContain('See Gray’s Anatomy');
  });

  it('encodes the GitHub issue URL safely', () => {
    const url = buildGitHubIssueUrl(ctx, 'Wrong? 100% & broken #tag', 'Fix: a+b');
    expect(url.startsWith('https://github.com/abhisshekk1/ryvom_atlas_3d/issues/new?title=')).toBe(true);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('title')).toBe('Content report: Biceps brachii (biceps-brachii)');
    expect(parsed.searchParams.get('body')).toContain('Wrong? 100% & broken #tag');
    expect(parsed.searchParams.get('body')).toContain('Fix: a+b');
  });

  it('caps length and neutralises @mentions', () => {
    const text = buildReportText(ctx, '@someone ' + 'x'.repeat(5000), 'y'.repeat(5000));
    expect(text).not.toContain('@someone');
    expect(text.length).toBeLessThan(3400);
    const url = buildGitHubIssueUrl({ ...ctx, name: 'n'.repeat(500) }, 'a', 'b');
    expect(new URL(url).searchParams.get('title')!.length).toBeLessThan(130);
  });
});
