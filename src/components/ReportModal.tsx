import { useEffect, useRef, useState } from 'react';
import { Bug, Check, Copy, ExternalLink, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface ReportContext {
  name: string;
  mode: string;
  lang: string;
  pageUrl: string;
}

interface Props {
  open: boolean;
  context: ReportContext | null;
  onClose: () => void;
}

export const REPORT_WRONG_MAX = 2000;
export const REPORT_CORRECTION_MAX = 1000;

/** Cap length and neutralise @mentions so a report cannot ping strangers. */
function cleanUserText(v: string, max: number): string {
  return v.slice(0, max).replace(/@(?=[A-Za-z0-9-])/g, '@\u200b').trim();
}

export function buildReportText(context: ReportContext, wrong: string, correction: string): string {
  return [
    `Structure: ${context.name.slice(0, 160)}`,
    `Mode: ${context.mode.slice(0, 32)}`,
    `Language: ${context.lang.slice(0, 16)}`,
    `Page: ${context.pageUrl.slice(0, 512)}`,
    '',
    'What looks wrong?',
    cleanUserText(wrong, REPORT_WRONG_MAX) || '(not described yet)',
    '',
    'Suggested correction / source:',
    cleanUserText(correction, REPORT_CORRECTION_MAX) || '(none provided)'
  ].join('\n');
}

export function buildGitHubIssueUrl(context: ReportContext, wrong: string, correction: string): string {
  const title = encodeURIComponent(`Content report: ${context.name.slice(0, 100)}`);
  const body = encodeURIComponent(buildReportText(context, wrong, correction));
  return `https://github.com/abhisshekk1/ryvom_atlas_3d/issues/new?title=${title}&body=${body}`;
}

export function ReportModal({ open, context, onClose }: Props) {
  const trapRef = useFocusTrap<HTMLDivElement>(open);
  const [wrong, setWrong] = useState('');
  const [correction, setCorrection] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const lastOpenRef = useRef(0);

  useEffect(() => {
    if (open) {
      setWrong('');
      setCorrection('');
      setCopied(false);
      setCopyFailed(false);
    }
  }, [open, context]);

  if (!open || !context) return null;

  const handleCopy = async () => {
    const text = `Content report: ${context.name}\n\n${buildReportText(context, wrong, correction)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      // Clipboard permission denied (common in some in-app browsers): fall back
      // to a temporary textarea + execCommand, and say so honestly if that fails.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(ok);
        setCopyFailed(!ok);
      } catch {
        setCopied(false);
        setCopyFailed(true);
      }
    }
    window.setTimeout(() => setCopied(false), 2600);
  };

  const handleOpenGitHub = () => {
    // Guard against click-storms opening a tab per click.
    const now = Date.now();
    if (now - lastOpenRef.current < 3000) return;
    lastOpenRef.current = now;
    window.open(buildGitHubIssueUrl(context, wrong, correction), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <div className="modal-card panel-glass report-card" ref={trapRef} tabIndex={-1}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">CONTENT REPORT</span>
            <h2 id="report-title">
              <Bug size={19} aria-hidden="true" /> Report an error
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close report">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <dl className="report-context">
            <div><dt>Structure</dt><dd>{context.name}</dd></div>
            <div><dt>Mode</dt><dd>{context.mode}</dd></div>
            <div><dt>Language</dt><dd>{context.lang}</dd></div>
            <div><dt>Page</dt><dd className="report-url">{context.pageUrl}</dd></div>
          </dl>

          <label className="report-field">
            <span>What looks wrong?</span>
            <textarea
              value={wrong}
              onChange={(e) => setWrong(e.target.value)}
              rows={4}
              maxLength={REPORT_WRONG_MAX}
              placeholder="e.g. The insertion point looks like it is on the wrong bone…"
              autoFocus
            />
          </label>

          <label className="report-field">
            <span>Suggested correction / source <em>(optional)</em></span>
            <textarea
              value={correction}
              onChange={(e) => setCorrection(e.target.value)}
              rows={3}
              maxLength={REPORT_CORRECTION_MAX}
              placeholder="What should it say? A textbook, paper or link helps a lot."
            />
          </label>

          <p className="report-note">
            Reports go to the project GitHub issues. Nothing is sent until you submit there.
            No account? Copy the report and send it to the creator.
          </p>

          {copied && (
            <p className="report-copied" role="status">
              <Check size={15} aria-hidden="true" /> Report copied — paste it anywhere to send it.
            </p>
          )}
          {copyFailed && (
            <p className="report-copy-failed" role="alert">
              Copy was blocked by the browser. Select the text above and copy it manually, or open
              the GitHub issue instead.
            </p>
          )}

          <div className="report-actions">
            <button type="button" className="report-btn is-primary" onClick={handleOpenGitHub}>
              <ExternalLink size={16} aria-hidden="true" /> Open GitHub issue
            </button>
            <button type="button" className="report-btn" onClick={handleCopy}>
              <Copy size={16} aria-hidden="true" /> Copy report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
