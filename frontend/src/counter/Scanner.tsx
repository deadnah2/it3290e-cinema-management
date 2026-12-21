import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { cleanCode, codeError, type CodeKind } from './rules';

type Props = { kind: CodeKind; onRead: (code: string) => void; onClose: () => void };

export function Scanner({ kind, onRead, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState('');
  const [failed, setFailed] = useState(false);
  const onScan = useRef(onRead);
  useEffect(() => {
    onScan.current = onRead;
  }, [onRead]);

  useEffect(() => {
    const element = video.current!;
    let stream: MediaStream | undefined;
    let controls: { stop: () => void } | undefined;
    let stopped = false;
    function release() {
      stopped = true;
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
    }
    async function start() {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser');
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (stopped) {
          release();
          return;
        }
        controls = await new BrowserQRCodeReader().decodeFromStream(stream, element, (decoded) => {
          if (stopped || !decoded) return;
          const value = decoded.getText();
          const error = codeError(value, kind);
          if (error) {
            setProblem(error);
            return;
          }
          release();
          onScan.current(cleanCode(value));
        });
        if (stopped) controls.stop();
      } catch {
        if (stopped) return;
        release();
        setFailed(true);
        setProblem('Không mở được camera. Hãy kiểm tra quyền truy cập hoặc nhập mã bằng tay.');
      }
    }
    void start();
    return release;
  }, [kind]);

  return (
    <div className="desk-scanner">
      <video hidden={failed} ref={video} muted playsInline autoPlay aria-label="Camera quét mã QR" />
      <p role="status" className={problem ? 'error' : ''}>
        {problem || (kind === 'ticket' ? 'Đưa mã QR của một vé vào khung hình.' : 'Đưa mã QR lấy vé vào khung hình.')}
      </p>
      <button type="button" className="button secondary" onClick={onClose}>
        {failed ? <Camera size={18} /> : <CameraOff size={18} />}
        {failed ? 'Đóng' : 'Tắt camera'}
      </button>
    </div>
  );
}
