import { useEffect, useState } from 'react';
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

export function buildReportText(context: ReportContext, wrong: string, correction: string): string {
  return [
    `Structure: ${context.name}`,
    `Mode: ${context.mode}`,
    `Language: ${context.lang}`,
    `Page: ${context.pageUrl}`,
    '',
    'What looks wrong?',
    wrong.trim() || '(not described yet)',
    '',
    'Suggested correction / source:',
    correction.trim() || '(none provided)'
  ].join('\n');
}

export function buildGitHubIssueUrl(context: ReportContext, wrong: string, correction: string): string {
  const title = encodeURIComponent(`Content report: ${context.name}`);
  const body = encodeURIComponent(buildReportText(context, wrong, correction));
  return `https://github.com/abhisshekk1/ryvom_atlas_3d/issues/new?title=${title}&body=${body}`;
}

export function ReportModal({ open, context, onClose }: Props) {
  const trapRef = useFocusTrap<HTMLDivElement>(open);
  const [wrong, setWrong] = useState('');
  const [correction, setCorrection] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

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
    window.open(buildGitHubIssueUrl(context, wrong, correction), '_blank', 'noopener');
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
