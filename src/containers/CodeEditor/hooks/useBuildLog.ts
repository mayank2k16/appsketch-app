import * as React from 'react';

import type { WebBuildStatusValue, WebBuildWsEvent } from '@/api/coder';
import { buildWebBuildWsUrl, getLatestBuild, triggerBuild } from '@/api/coder';
import { haptic } from '@/lib/haptics';

const TERMINAL_STATUSES = new Set<WebBuildStatusValue>([
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

/** A deploy that actually finishes (not the replayed state of an old,
 *  already-done build) lands with the magic flourish, or an error buzz. */
function speakFinish(
  prev: WebBuildStatusValue | null,
  next: WebBuildStatusValue
) {
  if (!prev || TERMINAL_STATUSES.has(prev) || prev === next) return;
  if (next === 'COMPLETED') haptic.magic();
  else if (next === 'FAILED') haptic.error();
}

/**
 * Owns the `ws/webbuild/<build_id>/` build console — ported from Vite's
 * `useBuildLog.js`. Lives at the `CodeEditorProvider` level (not inside the
 * Preview tab) so a Deploy kicked off from Preview keeps streaming even if
 * the user switches to Chat/Code while it runs.
 */
// eslint-disable-next-line max-lines-per-function -- one socket lifecycle + start
export function useBuildLog(tenantId: string) {
  const [buildId, setBuildId] = React.useState<number | null>(null);
  const [status, setStatus] = React.useState<WebBuildStatusValue | null>(null);
  const [log, setLog] = React.useState('');
  const [errors, setErrors] = React.useState<unknown[]>([]);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [deploying, setDeploying] = React.useState(false);

  const wsRef = React.useRef<WebSocket | null>(null);
  // Last status seen, for `speakFinish`.
  const statusRef = React.useRef<WebBuildStatusValue | null>(null);

  // Load the last known build on mount so reopening the screen shows
  // where a previous deploy left off, instead of a blank state.
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const latest = await getLatestBuild(tenantId);
        if (cancelled || !latest) return;
        setBuildId(latest.build_id);
        statusRef.current = latest.status;
        setStatus(latest.status);
        setPreviewUrl(latest.preview_url ?? null);
        setErrors(latest.errors ?? []);
      } catch {
        // no build yet — fine, Preview tab just shows the live dev preview
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  React.useEffect(() => {
    if (!buildId) return undefined;

    const ws = new WebSocket(buildWebBuildWsUrl(buildId));
    wsRef.current = ws;

    ws.onmessage = (evt) => {
      try {
        const msg: WebBuildWsEvent = JSON.parse(evt.data as string);
        switch (msg.event) {
          case 'log':
            setLog((prev) => `${prev}${msg.line}\n`);
            break;
          case 'log_batch':
            setLog((prev) => `${prev}${msg.lines.join('\n')}\n`);
            break;
          case 'status':
            speakFinish(statusRef.current, msg.status);
            statusRef.current = msg.status;
            setStatus(msg.status);
            if (msg.preview_url) setPreviewUrl(msg.preview_url);
            if (TERMINAL_STATUSES.has(msg.status)) setDeploying(false);
            break;
          case 'errors':
            setErrors(msg.errors);
            break;
          default:
            break;
        }
      } catch {
        // ignore malformed frames
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [buildId]);

  /** 'upgrade' when the server says the build needs a paid plan (402). */
  async function startBuild(
    threadId?: string
  ): Promise<'ok' | 'upgrade' | 'error'> {
    setDeploying(true);
    setLog('');
    setErrors([]);
    try {
      const res = await triggerBuild(tenantId, { threadId });
      setBuildId(res.build_id);
      statusRef.current = 'QUEUED';
      setStatus('QUEUED');
      return 'ok';
    } catch (e) {
      setDeploying(false);
      const code = (e as { response?: { status?: number } })?.response?.status;
      return code === 402 ? 'upgrade' : 'error';
    }
  }

  return { buildId, status, log, errors, previewUrl, deploying, startBuild };
}

export type BuildLogState = ReturnType<typeof useBuildLog>;
