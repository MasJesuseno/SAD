import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, RotateCcw, Check, SwitchCamera, AlertTriangle, Trash2 } from 'lucide-react';

interface CameraPhotoCaptureProps {
  currentPhotoUrl?: string | null;
  onSaveFile: (file: File) => Promise<void>;
  onDeletePhoto?: () => Promise<void>;
  saving?: boolean;
  label?: string;
}

export function CameraPhotoCapture({
  currentPhotoUrl,
  onSaveFile,
  onDeletePhoto,
  saving = false,
  label = 'Foto Wajah (Face Recognition Absensi)',
}: CameraPhotoCaptureProps) {
  const [mode, setMode] = useState<'camera' | 'upload'>('camera');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const startCamera = async (facing: 'user' | 'environment' = facingMode) => {
    stopCamera();
    setCameraError('');
    setCapturedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Browser tidak mendukung akses kamera langsung. Gunakan tab "Upload Foto" di sebelah kanan.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      // Tunggu render video element
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Izin kamera ditolak oleh browser. Aktifkan izin kamera di address bar atau gunakan tab "Upload Foto".'
          : err?.name === 'NotFoundError'
          ? 'Kamera tidak ditemukan pada perangkat ini. Gunakan tab "Upload Foto".'
          : `Gagal membuka kamera: ${err?.message || 'Periksa izin kamera perangkat'}`;
      setCameraError(msg);
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, []);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const size = Math.min(video.videoWidth, video.videoHeight, 720);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = (video.videoWidth - Math.min(video.videoWidth, video.videoHeight)) / 2;
    const sy = (video.videoHeight - Math.min(video.videoWidth, video.videoHeight)) / 2;
    const sSize = Math.min(video.videoWidth, video.videoHeight);

    // Un-mirror front camera saat capture agar hasil natural seperti preview
    if (facingMode === 'user') {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, sSize, sSize, 0, 0, size, size);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `face-${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCamera();
        setCapturedFile(file);
        setPreviewUrl(URL.createObjectURL(blob));
      },
      'image/jpeg',
      0.92
    );
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    if (!f) return;
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCapturedFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const handleConfirmSave = async () => {
    if (!capturedFile) return;
    await onSaveFile(capturedFile);
    setCapturedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-900">
        <b>Panduan {label}:</b> Posisikan wajah menghadap lurus ke depan di dalam bingkai oval, pencahayaan terang merata, tanpa masker atau kacamata gelap agar akurasi Face Recognition saat absen maksimal.
      </div>

      {/* Mode tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setMode('camera');
            setCameraError('');
          }}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
            mode === 'camera'
              ? 'border-orange-600 bg-orange-50 text-orange-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Camera className="h-3.5 w-3.5" /> Ambil dari Kamera
        </button>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setMode('upload');
          }}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
            mode === 'upload'
              ? 'border-orange-600 bg-orange-50 text-orange-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Upload className="h-3.5 w-3.5" /> Upload dari File
        </button>
      </div>

      {cameraError && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Preview / Camera viewport */}
      <div className="relative mx-auto flex aspect-square w-full max-w-[290px] items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-900/5">
        {cameraActive ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
            />
            {/* Oval Face Alignment Guide */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-52 w-40 rounded-full border-2 border-dashed border-orange-400/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.32)]" />
            </div>
            <div className="pointer-events-none absolute bottom-2 left-0 right-0 text-center text-[10px] font-semibold text-white drop-shadow">
              Posisikan wajah di dalam oval
            </div>
          </>
        ) : previewUrl ? (
          <img src={previewUrl} alt="Preview Foto Baru" className="h-full w-full object-cover" />
        ) : currentPhotoUrl ? (
          <img src={currentPhotoUrl} alt="Foto Wajah Saat Ini" className="h-full w-full object-cover" />
        ) : (
          <div className="px-6 text-center text-xs text-slate-400 space-y-2">
            <Camera className="mx-auto h-8 w-8 text-slate-300" />
            <div>Belum ada foto wajah terdaftar.</div>
          </div>
        )}
      </div>

      {/* Controls */}
      {mode === 'camera' ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {!cameraActive && !capturedFile && (
            <button
              type="button"
              onClick={() => startCamera(facingMode)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Camera className="h-4 w-4" /> Nyalakan Kamera
            </button>
          )}
          {cameraActive && (
            <>
              <button
                type="button"
                onClick={handleCapture}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-orange-700"
              >
                <Camera className="h-4 w-4" /> Jepret Foto
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'user' ? 'environment' : 'user';
                  setFacingMode(next);
                  startCamera(next);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Ganti kamera depan/belakang"
              >
                <SwitchCamera className="h-4 w-4" /> Balik Kamera
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50"
              >
                Matikan
              </button>
            </>
          )}
          {capturedFile && (
            <>
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Ulangi Foto
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Foto Wajah'}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelect}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          {capturedFile && (
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCapturedFile(null);
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Foto Wajah'}
              </button>
            </div>
          )}
        </div>
      )}

      {currentPhotoUrl && !cameraActive && !capturedFile && onDeletePhoto && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onDeletePhoto}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus Foto Wajah
          </button>
        </div>
      )}
    </div>
  );
}
