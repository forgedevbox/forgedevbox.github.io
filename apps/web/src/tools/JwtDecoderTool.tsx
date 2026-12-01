import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import CodeEditor from '@/components/editor/CodeEditor';
import { CopyButton, SendToMenu } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { verifyJwtSignatureLocal, type JwtVerifyResult } from '@/lib/jwtVerify';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callCoreWorker } from '@/wasm/client';
import type { JwtDecodedOutput, ToolError } from '@/wasm/types';

function formatUnixTimestamp(epochSec: number): {
  utc: string;
  local: string;
  relative: string;
  expired: boolean;
} {
  const date = new Date(epochSec * 1000);
  const diffSec = Math.round((epochSec * 1000 - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  let unitStr: string;
  if (absSec < 60) unitStr = `${absSec}s`;
  else if (absSec < 3600) unitStr = `${Math.round(absSec / 60)}m`;
  else if (absSec < 86400) unitStr = `${Math.round(absSec / 3600)}h`;
  else unitStr = `${Math.round(absSec / 86400)}d`;

  return {
    utc: date.toISOString(),
    local: date.toLocaleString(),
    relative: diffSec >= 0 ? `in ${unitStr}` : `${unitStr} ago`,
    expired: diffSec < 0,
  };
}

const CLAIM_DESCRIPTIONS: Record<string, string> = {
  iss: 'Issuer — principal that issued the JWT',
  sub: 'Subject — user or entity ID',
  aud: 'Audience — intended recipient(s)',
  exp: 'Expiration Time (Unix seconds)',
  nbf: 'Not Before (Unix seconds)',
  iat: 'Issued At (Unix seconds)',
  jti: 'JWT ID — unique token identifier',
};

export default function JwtDecoderTool() {
  const tool = getToolBySlug('jwt-decoder')!;
  // Sensitive Mode: non-secret token & options use sessionStorage (tab-scoped); keyInput stays strictly in-memory
  const { state, patch } = usePersistentToolState('jwt-decoder', {
    token: tool.sampleInput,
    secretIsBase64: false,
  });
  const { token, secretIsBase64 } = state;

  const [decoded, setDecoded] = useState<JwtDecodedOutput | null>(null);
  const [error, setError] = useState<ToolError | null>(null);

  const [keyInput, setKeyInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<JwtVerifyResult | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('jwt-decoder');
    if (handed !== null) patch({ token: handed });
  }, [patch]);

  useEffect(() => {
    if (!token.trim()) {
      setDecoded(null);
      setError(null);
      return;
    }

    let cancelled = false;
    callCoreWorker<JwtDecodedOutput>('jwt_decode', { token })
      .then((res) => {
        if (!cancelled) {
          setDecoded(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDecoded(null);
          setError(err as ToolError);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!decoded) {
      setVerifyResult(null);
      return;
    }
    let cancelled = false;
    verifyJwtSignatureLocal({
      algorithm: decoded.algorithm,
      signingInput: decoded.signing_input,
      signatureB64url: decoded.signature_b64url,
      keyInput,
      secretIsBase64,
    }).then((res) => {
      if (!cancelled) setVerifyResult(res);
    });
    return () => {
      cancelled = true;
    };
  }, [decoded, keyInput, secretIsBase64]);

  const expInfo = decoded?.exp != null ? formatUnixTimestamp(decoded.exp) : null;
  const iatInfo = decoded?.iat != null ? formatUnixTimestamp(decoded.iat) : null;
  const nbfInfo = decoded?.nbf != null ? formatUnixTimestamp(decoded.nbf) : null;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-500" />
            <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Encoded JWT (Header.Payload.Signature)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => patch({ token: tool.sampleInput })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              Sample JWT
            </button>
            <button
              type="button"
              onClick={() => {
                patch({ token: '' });
                setKeyInput('');
              }}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <textarea
          rows={4}
          value={token}
          onChange={(e) => patch({ token: e.target.value })}
          spellCheck={false}
          placeholder="Paste JWT here (with or without 'Bearer ' prefix)..."
          className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-xs text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
        />

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            <strong>{error.code}:</strong> {error.message}
          </div>
        )}
      </div>

      {decoded && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs font-medium text-indigo-600 dark:text-indigo-300">
              alg: {decoded.algorithm}
            </span>
            {decoded.token_type && (
              <span className="rounded-full border border-slate-200 dark:border-zinc-700 px-3 py-1 font-mono text-xs text-slate-600 dark:text-zinc-300">
                typ: {decoded.token_type}
              </span>
            )}
            {decoded.key_id && (
              <span className="rounded-full border border-slate-200 dark:border-zinc-700 px-3 py-1 font-mono text-xs text-slate-600 dark:text-zinc-300">
                kid: {decoded.key_id}
              </span>
            )}
            {expInfo && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  expInfo.expired
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {expInfo.expired ? `Expired (${expInfo.relative})` : `Valid (expires ${expInfo.relative})`}
              </span>
            )}
          </div>

          {decoded.notices.length > 0 && (
            <div className="space-y-2">
              {decoded.notices.map((n, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    n.level === 'critical'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                      : n.level === 'warning'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                        : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {n.level === 'critical' ? (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{n.message}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-rose-500">
                  Header (Algorithm &amp; Token Type)
                </span>
                <CopyButton text={decoded.header_json} label="Copy Header" />
              </div>
              <CodeEditor
                value={decoded.header_json}
                readOnly
                language="json"
                minHeight="170px"
                maxHeight="260px"
                ariaLabel="Decoded JWT header"
              />

              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-500">
                    Local Signature Verification ({decoded.algorithm})
                  </span>
                  {decoded.algorithm.startsWith('HS') && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={secretIsBase64}
                        onChange={(e) => patch({ secretIsBase64: e.target.checked })}
                        className="accent-indigo-600"
                      />
                      Base64 Secret
                    </label>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  spellCheck={false}
                  placeholder={
                    decoded.algorithm.startsWith('HS')
                      ? 'Enter HMAC secret (never leaves browser)...'
                      : 'Paste SPKI PEM public key (-----BEGIN PUBLIC KEY-----) or JWK JSON...'
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 p-2.5 font-mono text-xs text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
                />

                {verifyResult && (
                  <div
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                      !keyInput.trim()
                        ? 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                        : verifyResult.verified
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {verifyResult.verified ? (
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0 opacity-60" />
                    )}
                    <span>{verifyResult.message}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-violet-500">
                  Payload (Decoded Claims)
                </span>
                <div className="flex items-center gap-2">
                  <CopyButton text={decoded.payload_json} label="Copy Payload" />
                  <SendToMenu content={decoded.payload_json} excludeSlug="jwt-decoder" />
                </div>
              </div>
              <CodeEditor
                value={decoded.payload_json}
                readOnly
                language="json"
                minHeight="240px"
                maxHeight="340px"
                ariaLabel="Decoded JWT payload"
              />

              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-3">
                  Timestamp &amp; Standard Claim Inspector
                </h3>
                <div className="space-y-2 text-xs">
                  {Object.entries(decoded.payload).map(([k, v]) => {
                    const ts =
                      k === 'exp'
                        ? expInfo
                        : k === 'iat'
                          ? iatInfo
                          : k === 'nbf'
                            ? nbfInfo
                            : null;
                    return (
                      <div
                        key={k}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-slate-100 dark:border-zinc-800/80 pb-2 last:border-0 last:pb-0"
                      >
                        <div>
                          <span className="font-mono font-semibold text-indigo-500">{k}</span>
                          {CLAIM_DESCRIPTIONS[k] && (
                            <span className="ml-2 text-slate-500 dark:text-zinc-400">
                              {CLAIM_DESCRIPTIONS[k]}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-right text-slate-800 dark:text-zinc-200">
                          <div>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</div>
                          {ts && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {ts.local} ({ts.relative})
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
