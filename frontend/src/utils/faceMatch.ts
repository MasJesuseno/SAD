import * as faceapi from '@vladmandic/face-api';

export const FACE_MATCH_MIN_PERCENT = 60;

let modelsPromise: Promise<void> | null = null;

export function loadFaceModels(): Promise<void> {
  if (!modelsPromise) {
    modelsPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
      faceapi.nets.faceLandmark68Net.loadFromUri('/models'),
      faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
    ]).then(() => undefined);
  }
  return modelsPromise;
}

function euclideanDistance(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

/**
 * Skor kecocokan wajah 0-100%.
 * Jarak model 0.6 (batas standar cocok) dipetakan ke 60%, jarak 0 -> 100%.
 */
export function computeFaceMatchPercent(a: Float32Array, b: Float32Array): number {
  const distance = euclideanDistance(a, b);
  const percent = 100 - (distance / 0.6) * 40;
  return Math.round(Math.max(0, Math.min(100, percent)) * 10) / 10;
}

async function detectDescriptor(input: HTMLVideoElement | HTMLImageElement, minConfidence: number): Promise<Float32Array | null> {
  const sizes = [416, 512, 320];
  for (const inputSize of sizes) {
    const options = new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: minConfidence });
    const result = await faceapi.detectSingleFace(input, options).withFaceLandmarks().withFaceDescriptor();
    if (result?.descriptor) return result.descriptor;
  }
  return null;
}

/** Ambil vektor wajah referensi dari foto profil karyawan */
export async function getProfileDescriptor(photoUrl: string): Promise<Float32Array> {
  await loadFaceModels();
  let img: HTMLImageElement;
  try {
    img = (await faceapi.fetchImage(photoUrl)) as HTMLImageElement;
  } catch {
    throw new Error('Gagal memuat foto profil wajah. Pastikan foto profil tersedia.');
  }
  const descriptor = await detectDescriptor(img, 0.25);
  if (!descriptor) {
    throw new Error('Wajah tidak terdeteksi pada foto profil. Ganti foto profil dengan foto wajah yang jelas di My Profile.');
  }
  return descriptor;
}

/** Ambil vektor wajah dari frame kamera langsung */
export async function getVideoDescriptor(video: HTMLVideoElement): Promise<Float32Array | null> {
  await loadFaceModels();
  return detectDescriptor(video, 0.4);
}
