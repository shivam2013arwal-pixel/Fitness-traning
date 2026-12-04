import { useMemo, useState } from 'react';
import { APK_BASE64, APK_BUILT_AT, APK_BYTES } from '../generated/apk';
import { WRAPPER_FILES } from '../generated/wrapper';
import { TapButton } from './TapButton';

// The native Android project is shipped inside this build so it can be
// browsed, copied or downloaded from the device the game is being tested on.
const modules = import.meta.glob(
  ['/android/**/*.{kt,xml,kts,properties,md}', '!/android/**/build/**', '!/android/.gradle/**', '!/android/local.properties'],
  { query: '?raw', import: 'default', eager: true },
);

interface FileEntry {
  path: string;
  content: string;
}

const FILES: FileEntry[] = Object.entries(modules)
  .map(([path, content]) => ({ path: path.replace(/^\/android\//, ''), content: content as string }))
  .sort((a, b) => a.path.localeCompare(b.path));

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function downloadZip(): Promise<void> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const f of FILES) zip.file(f.path, f.content);
  // Gradle wrapper (binary jar + launcher scripts), embedded as base64.
  for (const [name, b64] of Object.entries(WRAPPER_FILES)) zip.file(name, base64ToBytes(b64));
  const blob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(blob, 'saanjh-arena-android.zip');
}

function downloadApk(): void {
  const bytes = base64ToBytes(APK_BASE64);
  downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.android.package-archive' }), 'app-debug.apk');
}

export function SourceViewer({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState(FILES[0]?.path ?? '');
  const [copied, setCopied] = useState(false);
  const file = useMemo(() => FILES.find((f) => f.path === selected) ?? FILES[0], [selected]);
  const btn = { fontSize: '1em', height: '3.1em', padding: '0 0.8em' } as const;

  const copy = (): void => {
    if (!file) return;
    void navigator.clipboard?.writeText(file.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'rgba(6,3,14,0.92)' }}>
      <div className="panel flex flex-col" style={{ width: '97%', height: '95%', padding: '0.6em 0.8em' }}>
        <div className="flex items-center justify-between" style={{ marginBottom: '0.45em', gap: '0.6em' }}>
          <div style={{ fontSize: '1.6em', fontWeight: 700, fontStyle: 'italic', color: '#ffd166', lineHeight: 1, whiteSpace: 'nowrap' }}>
            ANDROID PROJECT · KOTLIN
          </div>
          <div className="flex" style={{ gap: '0.4em' }}>
            {APK_BASE64 && (
              <TapButton className="menu-btn primary" style={btn} onTap={downloadApk}>
                DOWNLOAD APK
              </TapButton>
            )}
            <TapButton className="menu-btn" style={btn} onTap={() => void downloadZip()}>
              DOWNLOAD ZIP
            </TapButton>
            <TapButton className="menu-btn danger" style={btn} onTap={onClose}>
              CLOSE
            </TapButton>
          </div>
        </div>

        <div className="flex flex-1 min-h-0" style={{ gap: '0.7em' }}>
          <div className="scrollable" style={{ width: '15em', flexShrink: 0 }}>
            {FILES.map((f) => (
              <TapButton
                key={f.path}
                onTap={() => setSelected(f.path)}
                className="block w-full text-left font-ui"
                style={{
                  fontSize: '0.82em',
                  padding: '0.5em 0.6em',
                  borderRadius: '0.4em',
                  background: f.path === selected ? 'rgba(251,191,36,0.22)' : 'transparent',
                  color: f.path === selected ? '#fde68a' : 'rgba(255,255,255,0.82)',
                  wordBreak: 'break-all',
                }}
              >
                {f.path}
              </TapButton>
            ))}
            <div className="font-ui" style={{ fontSize: '0.78em', color: 'rgba(255,255,255,0.62)', marginTop: '0.8em', lineHeight: 1.45 }}>
              Build the debug APK with
              <br />
              <code>cd android</code>
              <br />
              <code>./gradlew assembleDebug</code>
              <br />
              Output: app/build/outputs/apk/debug/app-debug.apk
              {APK_BASE64 && (
                <>
                  <br />
                  <br />
                  Embedded APK: {(APK_BYTES / 1024).toFixed(0)} KB
                  {APK_BUILT_AT ? ` · ${APK_BUILT_AT}` : ''}
                </>
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0 flex flex-col">
            <div className="flex items-center justify-between" style={{ marginBottom: '0.3em', gap: '0.5em' }}>
              <span className="font-ui truncate" style={{ fontSize: '0.85em', color: '#fdba74' }}>
                {file?.path}
              </span>
              <div className="flex" style={{ gap: '0.4em' }}>
                <TapButton className="menu-btn" style={{ ...btn, height: '2.8em' }} onTap={copy}>
                  {copied ? 'COPIED' : 'COPY'}
                </TapButton>
                <TapButton
                  className="menu-btn"
                  style={{ ...btn, height: '2.8em' }}
                  onTap={() => file && downloadBlob(new Blob([file.content], { type: 'text/plain' }), file.path.split('/').pop() ?? 'file.txt')}
                >
                  SAVE FILE
                </TapButton>
              </div>
            </div>
            <pre
              className="source-code scrollable flex-1 min-h-0 m-0"
              style={{ fontSize: '0.74em', lineHeight: 1.45, background: 'rgba(0,0,0,0.45)', borderRadius: '0.4em', padding: '0.7em', whiteSpace: 'pre' }}
            >
              {file?.content}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
