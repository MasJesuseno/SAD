import React, { useEffect, useRef, useState } from 'react';
import { ScanFace, Camera, RotateCcw, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { Modal } from './Modal';
import {
  computeFaceMatchPercent,
  getProfileDescriptor,
  getVideoDescriptor,
  loadFaceModels,
  FACE_MATCH_MIN_PERCENT,
} from '../utils/faceMatch';

interface FaceScannerModalProps {
  open: boolean;
  action: 'check-in' | 'check-out';
  employeeName: string;
  profilePhotoUrl: string | null | undefined;
  onClose: () => void;
  onVerified: (percent: number) => Promise<void> | void;
}

export function FaceScannerModal({ open, action, employeeName, profilePhotoUrl, onClose, onVerified }: FaceScannerModalProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'scanning' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [percent, setPercent] = useState<number | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runningRef = useRef(false);
  const busyRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const stopStream = () => {
    runningRef.current = false;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  const startScan = async () => {
    if (!profilePhotoUrl) {
      setStatus('error');
      setError('Foto profil wajah belum terdaftar. Daftarkan foto wajah di My Profile terlebih dahulu.');
      return;
    }
    stopStream();
    setStatus('loading');
    setError('');
    setMessage('Memuat model pemindai wajah & foto profil...');
    setPercent(null);

    try {
      await loadFaceModels();
      const refDescriptor = await getProfileDescriptor(profilePhotoUrl);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Browser tidak mendukung akses kamera. Gunakan browser Chrome/Edge terbaru.');
      }
      setMessage('Membuka kamera...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      await new Promise((r) => setTimeout(r, 250));
      const video = videoRef.current;
      if (!video) throw new Error('Pratinjau kamera tidak tersedia.');
      video.srcObject = stream;
      await video.play().catch(() => undefined);

      runningRef.current = true;
      busyRef.current = false;
      setStatus('scanning');
      setMessage('Arahkan wajah ke kamera. Wajah akan dicocokkan otomatis.');

      const tick = async () => {
        if (!runningRef.current) return;
        const v = videoRef.current;
        if (v && v.videoWidth > 0 && !busyRef.current) {
          busyRef.current = true;
          try {
            const desc = await getVideoDescriptor(v);
            if (!runningRef.current) return;
            if (desc) {
              const pct = computeFaceMatchPercent(refDescriptor, desc);
              setPercent(pct);
              if (pct >= FACE_MATCH_MIN_PERCENT) {
                runningRef.current = false;
                setStatus('success');
                setMessage(`Wajah cocok (${pct.toFixed(1)}%). Memproses absen...`);
                stopStream();
                await onVerified(pct);
                return;
              }
              setStatus('scanning');
              setMessage(`Kecocokan ${pct.toFixed(1)}% — minimal ${FACE_MATCH_MIN_PERCENT}%. Posisikan wajah lebih jelas dan hadap lurus ke kamera.`);
            } else {
              setMessage('Wajah belum terdeteksi. Posisikan wajah di dalam bingkai oval.');
            }
          } catch {
            // abaikan kegagalan deteksi per frame, lanjut frame berikut
          } finally {
            busyRef.current = false;
          }
        }
        if (runningRef.current) {
          timerRef.current = window.setTimeout(tick, 700);
        }
      };
      tick();
    } catch (err: any) {
      stopStream();
      setStatus('error');
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Aktifkan izin kamera di browser, lalu coba lagi.'
          : err?.name === 'NotFoundError'
          ? 'Kamera tidak ditemukan pada perangkat ini.'
          : err?.message || 'Gagal memulai pemindai wajah.';
      setError(msg);
    }
  };

  useEffect(() => {
    if (open) {
      startScan();
    } else {
      stopStream();
      setStatus('idle');
      setError('');
      setMessage('');
      setPercent(null);
    }
    return () => {
      stopStream();
    };
  }, [open]);

  const handleClose = () => {
    stopStream();
    onClose();
  };

  return (
    <Modal
      open={open}
      title={action === 'check-in' ? 'Pemindai Wajah — Absen Masuk' : 'Pemindai Wajah — Absen Pulang'}
      onClose={handleClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
          <div className="flex items-center gap-1.5">
            <ScanFace className="h-4 w-4 shrink-0" /> <span>{employeeName}</span>
          </div>
          <span className="shrink-0 font-semibold">Min. {FACE_MATCH_MIN_PERCENT}%</span>
        </div>

        <div className="relative mx-auto flex aspect-square w-full max-w-[300px] items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-300 bg-slate-900">
          {open && (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full -scale-x-100 object-cover ${cameraActive ? '' : 'hidden'}`}
            />
          )}
          {cameraActive && (
            <>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`h-52 w-40 rounded-full border-2 border-dashed ${
                    status === 'success' ? 'border-emerald-400' : 'border-orange-400/90'
                  }`}
                />
              </div>
              <div className="pointer-events-none absolute bottom-2 left-0 right-0 text-center text-[10px] font-semibold text-white drop-shadow">
                Posisikan wajah di dalam oval
              </div>
            </>
          )}
          {!cameraActive && (
            <div className="px-6 text-center text-xs text-slate-300 space-y-2">
              {status === 'loading' ? (
                <>
                  <ScanFace className="mx-auto h-10 w-10 animate-pulse text-orange-400" />
                  <div>{message || 'Menyiapkan pemindai...'}</div>
                </>
              ) : status === 'success' ? (
                <>
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                  <div className="text-emerald-300">{message}</div>
                </>
              ) : status === 'error' ? (
                <>
                  <AlertTriangle className="mx-auto h-10 w-10 text-red-400" />
                  <div className="text-red-300">{error}</div>
                </>
              ) : (
                <>
                  <Camera className="mx-auto h-10 w-10 text-slate-500" />
                  <div>Kamera belum aktif</div>
                </>
              )}
            </div>
          )}
        </div>

        {status === 'scanning' && (
          <div className="space-y-2 text-center">
            <div className="text-xs text-slate-600">{message}</div>
            {percent !== null && (
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>Kecocokan wajah</span>
                  <span className={percent >= FACE_MATCH_MIN_PERCENT ? 'text-emerald-700' : 'text-red-600'}>{percent.toFixed(1)}%</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all ${percent >= FACE_MATCH_MIN_PERCENT ? 'bg-emerald-500' : 'bg-orange-500'}`}
                    style={{ width: `${Math.max(4, Math.min(100, percent))}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {status === 'error' && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
        )}

        <div className="flex justify-end gap-2">
          {status === 'error' && (
            <button
              type="button"
              onClick={startScan}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Coba Lagi
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" /> Tutup
          </button>
        </div>
      </div>
    </Modal>
  );
}
