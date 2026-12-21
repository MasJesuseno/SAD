import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Mail,
  Search,
  Send,
  FileText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Eye,
  Settings,
  Clock,
  XCircle,
  Users,
  Megaphone,
  Paperclip,
  Image as ImageIcon,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatDateTime, formatNumber, formatRupiah, todayIso } from '../utils/format';

const BATCH_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  QUEUED: { label: 'Antrean', cls: 'bg-sky-100 text-sky-800' },
  RUNNING: { label: 'Sedang Mengirim...', cls: 'bg-amber-100 text-amber-800' },
  COMPLETED: { label: 'Selesai', cls: 'bg-emerald-100 text-emerald-700' },
  FAILED: { label: 'Gagal', cls: 'bg-red-100 text-red-700' },
};

const ITEM_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Menunggu', cls: 'bg-slate-100 text-slate-600' },
  SENT: { label: 'Terkirim', cls: 'bg-emerald-100 text-emerald-700' },
  FAILED: { label: 'Gagal', cls: 'bg-red-100 text-red-700' },
  SKIPPED: { label: 'Dilewati', cls: 'bg-slate-100 text-slate-500' },
};

export function EmailReportsPage() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState<'send' | 'history'>('send');
  const [mode, setMode] = useState<'report' | 'campaign'>('report');

  // Komposisi Email Kampanye
  const [campaignSubject, setCampaignSubject] = useState('');
  const [campaignBody, setCampaignBody] = useState('');
  const [campaignBanner, setCampaignBanner] = useState<{ url: string; name: string; size: number } | null>(null);
  const [campaignAttachments, setCampaignAttachments] = useState<Array<{ url: string; name: string; size: number }>>([]);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [campaignPreviewOpen, setCampaignPreviewOpen] = useState(false);
  const [campaignPreviewHtml, setCampaignPreviewHtml] = useState('');
  const [campaignPreviewSubject, setCampaignPreviewSubject] = useState('');
  const [loadingCampaignPreview, setLoadingCampaignPreview] = useState(false);
  const [campaignTestOpen, setCampaignTestOpen] = useState(false);
  const [campaignTestEmail, setCampaignTestEmail] = useState('');
  const [sendingCampaignTest, setSendingCampaignTest] = useState(false);

  const [masters, setMasters] = useState<any>({ branches: [], fundTypes: [] });
  const [smtpConfig, setSmtpConfig] = useState<any>(null);

  // Filter pencarian
  const [dateFrom, setDateFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [dateTo, setDateTo] = useState(todayIso());
  const [selectedFundTypeIds, setSelectedFundTypeIds] = useState<number[]>([]);
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<number[]>([]);
  const [branchId, setBranchId] = useState('');
  const [onlyWithEmail, setOnlyWithEmail] = useState(false);
  const [excludeOptOut, setExcludeOptOut] = useState(true);
  const [excludeBatchId, setExcludeBatchId] = useState('');
  const [everDateEnabled, setEverDateEnabled] = useState(false);
  const [everDateFrom, setEverDateFrom] = useState('');
  const [everDateTo, setEverDateTo] = useState('');
  const [everFundTypeIds, setEverFundTypeIds] = useState<number[]>([]);
  const [everCampaignIds, setEverCampaignIds] = useState<number[]>([]);
  const [donorIdsText, setDonorIdsText] = useState('');
  const [excludeDonorIdsText, setExcludeDonorIdsText] = useState('');
  const [donorTypes, setDonorTypes] = useState<string[]>([]);
  const [genders, setGenders] = useState<string[]>([]);
  const [citiesText, setCitiesText] = useState('');
  const [hasActiveCommitment, setHasActiveCommitment] = useState<'' | 'yes' | 'no'>('');

  // Segmen tersimpan
  const [segments, setSegments] = useState<any[]>([]);
  const [selectedSegmentId, setSelectedSegmentId] = useState('');
  const [segmentName, setSegmentName] = useState('');

  // Hasil pencarian & seleksi
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchResult, setSearchResult] = useState<any>(null);
  const [tableFilter, setTableFilter] = useState('');
  const [selectedDonorIds, setSelectedDonorIds] = useState<Set<number>>(new Set());

  // Custom subjek & body untuk batch ini
  const [subjectTemplate, setSubjectTemplate] = useState('');
  const [bodyTemplate, setBodyTemplate] = useState('');
  const [previewEmailOpen, setPreviewEmailOpen] = useState(false);

  // Test email modal
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmailAddr, setTestEmailAddr] = useState('');
  const [testSampleDonorId, setTestSampleDonorId] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  // Active batch progress & history
  const [sendingBatch, setSendingBatch] = useState(false);
  const [activeBatch, setActiveBatch] = useState<any>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [detailBatch, setDetailBatch] = useState<any>(null);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadInitial = async () => {
    const [mRes, sRes, bRes, segRes] = await Promise.all([
      api.get('/masters/all'),
      api.get('/email-reports/config'),
      api.get('/email-reports/batches'),
      api.get('/email-reports/segments', { params: { mode } }),
    ]);
    setMasters(mRes.data);
    setSmtpConfig(sRes.data);
    setSubjectTemplate(sRes.data.defaultSubject || '');
    setBodyTemplate(sRes.data.defaultBody || '');
    setBatches(bRes.data);
    setSegments(segRes.data || []);

    const running = bRes.data.find((b: any) => b.status === 'RUNNING' || b.status === 'QUEUED');
    if (running) setActiveBatch(running);
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/email-reports/segments', { params: { mode: mode === 'report' ? 'REPORT' : 'CAMPAIGN' } });
        setSegments(res.data || []);
      } catch {
        // ignore
      }
    })();
  }, [mode]);

  // Poll progress saat batch sedang berjalan
  useEffect(() => {
    if (!activeBatch || (activeBatch.status !== 'RUNNING' && activeBatch.status !== 'QUEUED')) return;
    const timer = setInterval(async () => {
      try {
        const res = await api.get(`/email-reports/batches/${activeBatch.id}`);
        setActiveBatch(res.data);
        if (detailBatch && detailBatch.id === res.data.id) {
          setDetailBatch(res.data);
        }
        if (res.data.status === 'COMPLETED' || res.data.status === 'FAILED') {
          const bRes = await api.get('/email-reports/batches');
          setBatches(bRes.data);
        }
      } catch {
        // ignore polling blip
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [activeBatch, detailBatch]);

  const toggleFundType = (id: number) => {
    setSelectedFundTypeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleCampaign = (id: number) => {
    setSelectedCampaignIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const parseIdList = (value: string): number[] =>
    value
      .split(/[^0-9]+/)
      .map((x) => Number(x))
      .filter((n) => Number.isFinite(n) && n > 0);

  const parseTextList = (value: string): string[] =>
    value
      .split(/[,;]/)
      .map((x) => x.trim())
      .filter(Boolean);

  const toggleInList = (value: string, list: string[], setList: (v: string[]) => void) => {
    setList(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const collectCriteria = () => ({
    dateFrom,
    dateTo,
    fundTypeIds: selectedFundTypeIds,
    campaignIds: selectedCampaignIds,
    branchId: branchId ? Number(branchId) : null,
    onlyWithEmail,
    excludeOptOut,
    excludeBatchId: excludeBatchId ? Number(excludeBatchId) : null,
    everDateEnabled,
    everDateFrom: everDateEnabled && everDateFrom ? everDateFrom : null,
    everDateTo: everDateEnabled && everDateTo ? everDateTo : null,
    everFundTypeIds,
    everCampaignIds,
    donorIdsText,
    excludeDonorIdsText,
    donorTypes,
    genders,
    citiesText,
    hasActiveCommitment,
  });

  const applyCriteria = (c: any) => {
    if (!c) return;
    if (c.dateFrom) setDateFrom(c.dateFrom);
    if (c.dateTo) setDateTo(c.dateTo);
    setSelectedFundTypeIds(Array.isArray(c.fundTypeIds) ? c.fundTypeIds : []);
    setSelectedCampaignIds(Array.isArray(c.campaignIds) ? c.campaignIds : []);
    setBranchId(c.branchId ? String(c.branchId) : '');
    setOnlyWithEmail(Boolean(c.onlyWithEmail));
    setExcludeOptOut(c.excludeOptOut !== false);
    setExcludeBatchId(c.excludeBatchId ? String(c.excludeBatchId) : '');
    setEverDateEnabled(Boolean(c.everDateEnabled));
    setEverDateFrom(c.everDateFrom || '');
    setEverDateTo(c.everDateTo || '');
    setEverFundTypeIds(Array.isArray(c.everFundTypeIds) ? c.everFundTypeIds : []);
    setEverCampaignIds(Array.isArray(c.everCampaignIds) ? c.everCampaignIds : []);
    setDonorIdsText(c.donorIdsText || '');
    setExcludeDonorIdsText(c.excludeDonorIdsText || '');
    setDonorTypes(Array.isArray(c.donorTypes) ? c.donorTypes : []);
    setGenders(Array.isArray(c.genders) ? c.genders : []);
    setCitiesText(c.citiesText || '');
    setHasActiveCommitment(c.hasActiveCommitment || '');
  };

  const handleSaveSegment = async () => {
    const name = segmentName.trim();
    if (!name) {
      setError('Isi nama segmen terlebih dahulu.');
      return;
    }
    try {
      await api.post('/email-reports/segments', {
        name,
        mode: mode === 'report' ? 'REPORT' : 'CAMPAIGN',
        criteria: collectCriteria(),
      });
      setSegmentName('');
      const res = await api.get('/email-reports/segments', {
        params: { mode: mode === 'report' ? 'REPORT' : 'CAMPAIGN' },
      });
      setSegments(res.data || []);
      setNotice('Segmen berhasil disimpan.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menyimpan segmen');
    }
  };

  const handleLoadSegment = (id: string) => {
    setSelectedSegmentId(id);
    const seg = segments.find((s) => String(s.id) === id);
    if (seg) {
      try {
        applyCriteria(JSON.parse(seg.criteriaJson));
        setNotice(`Segmen "${seg.name}" dimuat.`);
      } catch {
        setError('Data segmen tidak valid.');
      }
    }
  };

  const handleDeleteSegment = async (id: number) => {
    if (!confirm('Hapus segmen ini?')) return;
    try {
      await api.delete(`/email-reports/segments/${id}`);
      setSegments((prev) => prev.filter((s) => s.id !== id));
      if (String(id) === selectedSegmentId) setSelectedSegmentId('');
      setNotice('Segmen dihapus.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menghapus segmen');
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSearching(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/email-reports/search', {
        dateFrom,
        dateTo,
        fundTypeIds: selectedFundTypeIds,
        campaignIds: selectedCampaignIds,
        branchId: branchId ? Number(branchId) : null,
        onlyWithEmail,
        excludeOptOut,
        excludeBatchId: excludeBatchId ? Number(excludeBatchId) : null,
        everDateFrom: everDateEnabled && everDateFrom ? everDateFrom : null,
        everDateTo: everDateEnabled && everDateTo ? everDateTo : null,
        everFundTypeIds,
        everCampaignIds,
        donorIds: parseIdList(donorIdsText),
        excludeDonorIds: parseIdList(excludeDonorIdsText),
        donorTypes,
        genders,
        cities: parseTextList(citiesText),
        hasActiveCommitment: hasActiveCommitment === 'yes' ? true : hasActiveCommitment === 'no' ? false : undefined,
      });
      setSearchResult(res.data);
      setHasSearched(true);
      // Otomatis centang semua donatur yang email-nya valid
      const validIds = new Set<number>(
        res.data.items.filter((x: any) => x.isEmailValid).map((x: any) => x.donorId)
      );
      setSelectedDonorIds(validIds);
      const firstValid = res.data.items.find((x: any) => x.isEmailValid) || res.data.items[0];
      if (firstValid) setTestSampleDonorId(String(firstValid.donorId));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mencari data donatur');
    } finally {
      setSearching(false);
    }
  };

  const filteredItems = useMemo(() => {
    if (!searchResult?.items) return [];
    const q = tableFilter.trim().toLowerCase();
    if (!q) return searchResult.items;
    return searchResult.items.filter(
      (x: any) =>
        x.donorName.toLowerCase().includes(q) ||
        x.donorCode.toLowerCase().includes(q) ||
        (x.email || '').toLowerCase().includes(q)
    );
  }, [searchResult, tableFilter]);

  const toggleDonorSelect = (donorId: number) => {
    setSelectedDonorIds((prev) => {
      const next = new Set(prev);
      if (next.has(donorId)) next.delete(donorId);
      else next.add(donorId);
      return next;
    });
  };

  const selectAllValid = () => {
    const ids = new Set<number>(
      filteredItems.filter((x: any) => x.isEmailValid).map((x: any) => x.donorId)
    );
    setSelectedDonorIds(ids);
  };

  const openPreviewPdf = (donorId: number) => {
    const token = localStorage.getItem('lazismu_token') || '';
    const params = new URLSearchParams({ token, dateFrom, dateTo });
    if (selectedFundTypeIds.length > 0) {
      params.set('fundTypeIds', selectedFundTypeIds.join(','));
    }
    window.open(`/api/donors/${donorId}/statement.pdf?${params.toString()}`, '_blank');
  };

  const handleSendTestWithPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmailAddr.trim()) return;
    setSendingTest(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/email-reports/settings/test-send', {
        testEmail: testEmailAddr.trim(),
        donorId: testSampleDonorId ? Number(testSampleDonorId) : undefined,
        dateFrom,
        dateTo,
        fundTypeIds: selectedFundTypeIds,
        subjectTemplate,
        bodyTemplate,
      });
      setNotice(res.data.message);
      setTestModalOpen(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mengirim email uji coba');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendMass = async () => {
    if (selectedDonorIds.size === 0) return;
    if (!smtpConfig?.isConfigured) {
      setError('SMTP belum dikonfigurasi. Silakan atur dulu di menu SISTEM → Pengaturan Email (SMTP).');
      return;
    }
    if (
      !confirm(
        `Kirim Email Laporan Donasi (lampiran PDF) kepada ${selectedDonorIds.size} donatur terpilih untuk periode ${dateFrom} s/d ${dateTo}?`
      )
    ) {
      return;
    }

    setSendingBatch(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/email-reports/batches', {
        dateFrom,
        dateTo,
        fundTypeIds: selectedFundTypeIds,
        campaignIds: selectedCampaignIds,
        branchId: branchId ? Number(branchId) : null,
        donorIds: Array.from(selectedDonorIds),
        subjectTemplate,
        bodyTemplate,
      });
      setActiveBatch(res.data);
      setNotice(`Pengiriman massal Batch #${res.data.id} (${res.data.totalRecipients} donatur) sedang diproses di background.`);
      const bRes = await api.get('/email-reports/batches');
      setBatches(bRes.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memulai pengiriman email massal');
    } finally {
      setSendingBatch(false);
    }
  };

  // Kompres banner ke JPEG kecil (maks. ~65 KB) agar email tidak terpotong di Gmail (batas 102 KB)
  const compressCampaignBanner = async (file: File): Promise<File> => {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Gambar banner tidak dapat dibaca.'));
        el.src = objectUrl;
      });
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      const encode = (scale: number, quality: number) =>
        new Promise<Blob | null>((resolve) => {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
        });

      const maxBytes = 65000;
      let scale = Math.min(1, 600 / width);
      let best: Blob | null = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        for (const q of [0.8, 0.7, 0.6, 0.5, 0.42]) {
          const blob = await encode(scale, q);
          if (!blob) continue;
          if (!best || blob.size < best.size) best = blob;
          if (blob.size <= maxBytes) {
            best = blob;
            break;
          }
        }
        if (best && best.size <= maxBytes) break;
        scale *= 0.8;
      }
      if (!best) throw new Error('Gagal mengompres gambar banner.');
      if (best.size > maxBytes) throw new Error('Ukuran banner masih terlalu besar setelah dikompres. Gunakan gambar yang lebih sederhana.');
      return new File([best], 'banner.jpg', { type: 'image/jpeg' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const uploadCampaignFile = async (file: File, kind: 'banner' | 'attachment') => {
    if (kind === 'banner') setUploadingBanner(true);
    else setUploadingAttachment(true);
    setError('');
    try {
      const toUpload = kind === 'banner' ? await compressCampaignBanner(file) : file;
      const fd = new FormData();
      fd.append('file', toUpload);
      const res = await api.post(`/email-reports/campaign/upload?kind=${kind}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const asset = { url: res.data.url, name: res.data.name, size: res.data.size };
      if (kind === 'banner') {
        setCampaignBanner(asset);
      } else {
        setCampaignAttachments((prev) => [...prev, asset]);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message;
      if (msg) {
        setError(msg);
      } else if (status === 413) {
        setError('File terlalu besar untuk server (HTTP 413). Naikkan batas upload di Nginx (client_max_body_size) atau perkecil file.');
      } else if (status) {
        setError(`Gagal mengunggah file (HTTP ${status}). Cek log server backend.`);
      } else {
        setError(`Gagal mengunggah file: ${err?.message || 'koneksi ke server terputus'}`);
      }
    } finally {
      if (kind === 'banner') setUploadingBanner(false);
      else setUploadingAttachment(false);
    }
  };

  const campaignPayloadExtra = () => ({
    bannerUrl: campaignBanner?.url || null,
    attachments: campaignAttachments.map((a) => ({ url: a.url, name: a.name, size: a.size })),
    sampleDonorId: testSampleDonorId ? Number(testSampleDonorId) : undefined,
    dateFrom,
    dateTo,
    publicBaseUrl: window.location.origin,
  });

  const handlePreviewCampaign = async () => {
    setLoadingCampaignPreview(true);
    setError('');
    try {
      const res = await api.post('/email-reports/campaign/preview', {
        subjectTemplate: campaignSubject,
        bodyTemplate: campaignBody,
        ...campaignPayloadExtra(),
      });
      setCampaignPreviewSubject(res.data.subject || '');
      setCampaignPreviewHtml(res.data.html || '');
      setCampaignPreviewOpen(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal membuat pratinjau email kampanye');
    } finally {
      setLoadingCampaignPreview(false);
    }
  };

  const handleSendCampaignTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignTestEmail.trim()) return;
    setSendingCampaignTest(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/email-reports/campaign/test-send', {
        testEmail: campaignTestEmail.trim(),
        subjectTemplate: campaignSubject,
        bodyTemplate: campaignBody,
        ...campaignPayloadExtra(),
      });
      setNotice(res.data.message);
      setCampaignTestOpen(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mengirim email uji kampanye');
    } finally {
      setSendingCampaignTest(false);
    }
  };

  const handleSendMassCampaign = async () => {
    if (selectedDonorIds.size === 0) return;
    if (!smtpConfig?.isConfigured) {
      setError('SMTP belum dikonfigurasi. Silakan atur dulu di menu SISTEM → Pengaturan Email (SMTP).');
      return;
    }
    if (!campaignSubject.trim() || !campaignBody.trim()) {
      setError('Subjek dan isi email kampanye wajib diisi.');
      return;
    }
    if (!confirm(`Kirim Email Kampanye "${campaignSubject.trim()}" kepada ${selectedDonorIds.size} donatur terpilih?`)) {
      return;
    }
    setSendingBatch(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/email-reports/campaign/batches', {
        subjectTemplate: campaignSubject,
        bodyTemplate: campaignBody,
        ...campaignPayloadExtra(),
        donorIds: Array.from(selectedDonorIds),
      });
      setActiveBatch(res.data);
      setNotice(`Pengiriman kampanye massal Batch #${res.data.id} (${res.data.totalRecipients} donatur) sedang diproses di background.`);
      const bRes = await api.get('/email-reports/batches');
      setBatches(bRes.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memulai pengiriman email kampanye massal');
    } finally {
      setSendingBatch(false);
    }
  };

  const openBatchDetail = async (id: number) => {
    const res = await api.get(`/email-reports/batches/${id}`);
    setDetailBatch(res.data);
  };

  const handleRetryFailed = async (batchId: number) => {
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/email-reports/batches/${batchId}/retry-failed`);
      setActiveBatch(res.data.batch);
      setNotice(res.data.message);
      const bRes = await api.get('/email-reports/batches');
      setBatches(bRes.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mengirim ulang email gagal');
    }
  };

  const sampleDonor = searchResult?.items?.[0];
  const renderedPreviewSubject = useMemo(() => {
    const dName = sampleDonor?.donorName || 'Bapak Ahmad Fauzi';
    const dCode = sampleDonor?.donorCode || '2026000001';
    const period = searchResult?.periodLabel || `${dateFrom} s/d ${dateTo}`;
    const totalStr = formatRupiah(sampleDonor?.totalAmount || 1500000);
    const trxCount = String(sampleDonor?.donationCount || 3);
    const orgName = smtpConfig?.fromName || 'LAZISMU';
    return (subjectTemplate || '')
      .replace(/\{nama_donatur\}/gi, dName)
      .replace(/\{kode_donatur\}/gi, dCode)
      .replace(/\{periode\}/gi, period)
      .replace(/\{total_donasi\}/gi, totalStr)
      .replace(/\{jumlah_transaksi\}/gi, trxCount)
      .replace(/\{nama_organisasi\}/gi, orgName);
  }, [subjectTemplate, sampleDonor, searchResult, dateFrom, dateTo, smtpConfig]);

  const renderedPreviewBody = useMemo(() => {
    const dName = sampleDonor?.donorName || 'Bapak Ahmad Fauzi';
    const dCode = sampleDonor?.donorCode || '2026000001';
    const period = searchResult?.periodLabel || `${dateFrom} s/d ${dateTo}`;
    const totalStr = formatRupiah(sampleDonor?.totalAmount || 1500000);
    const trxCount = String(sampleDonor?.donationCount || 3);
    const orgName = smtpConfig?.fromName || 'LAZISMU';
    return (bodyTemplate || '')
      .replace(/\{nama_donatur\}/gi, dName)
      .replace(/\{kode_donatur\}/gi, dCode)
      .replace(/\{periode\}/gi, period)
      .replace(/\{total_donasi\}/gi, totalStr)
      .replace(/\{jumlah_transaksi\}/gi, trxCount)
      .replace(/\{nama_organisasi\}/gi, orgName);
  }, [bodyTemplate, sampleDonor, searchResult, dateFrom, dateTo, smtpConfig]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Email Laporan Donasi &amp; Kampanye Massal</h1>
          <p className="text-sm text-slate-500">
            Pilih donatur berdasarkan filter, lalu kirim laporan donasi (PDF) atau email kampanye dengan subjek, isi, banner, dan lampiran sendiri
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasPermission('system.settings') && (
            <Link
              to="/settings/email"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5" /> Pengaturan SMTP
            </Link>
          )}
        </div>
      </div>

      {/* Warning jika SMTP belum disetting */}
      {smtpConfig && !smtpConfig.isConfigured && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <b>SMTP belum dikonfigurasi.</b> Anda tetap bisa mencari data &amp; Preview PDF sekarang; silakan isi SMTP Sumopod Anda di menu <b>Pengaturan Email (SMTP)</b> sebelum menekan Kirim Email.
            </span>
          </div>
          {hasPermission('system.settings') && (
            <Link
              to="/settings/email"
              className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
            >
              Atur SMTP Sekarang
            </Link>
          )}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Progress Bar Batch Aktif */}
      {activeBatch && (
        <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-orange-950">
              {activeBatch.status === 'RUNNING' || activeBatch.status === 'QUEUED' ? (
                <RefreshCw className="h-4 w-4 animate-spin text-orange-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              <span>
                Batch #{activeBatch.id} — {activeBatch.fundTypeSummary || 'Semua Jenis Donasi'}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] ${BATCH_STATUS_BADGE[activeBatch.status]?.cls || ''}`}>
                {BATCH_STATUS_BADGE[activeBatch.status]?.label || activeBatch.status}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-emerald-700 font-semibold">Terkirim: {activeBatch.sentCount}</span>
              <span className="text-red-600 font-semibold">Gagal: {activeBatch.failedCount}</span>
              <span className="text-slate-600">Total: {activeBatch.totalRecipients}</span>
              <button
                onClick={() => openBatchDetail(activeBatch.id)}
                className="rounded-lg border border-orange-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-orange-800 hover:bg-orange-100"
              >
                Lihat Log
              </button>
            </div>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-orange-200/70">
            <div
              className="h-full bg-orange-600 transition-all duration-300"
              style={{
                width: `${
                  activeBatch.totalRecipients > 0
                    ? Math.min(100, Math.round(((activeBatch.sentCount + activeBatch.failedCount) / activeBatch.totalRecipients) * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('send')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            tab === 'send'
              ? 'border-orange-600 text-orange-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Mail className="h-4 w-4" /> Cari &amp; Kirim Laporan Massal
        </button>
        <button
          onClick={() => {
            setTab('history');
            api.get('/email-reports/batches').then((r) => setBatches(r.data));
          }}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            tab === 'history'
              ? 'border-orange-600 text-orange-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Clock className="h-4 w-4" /> Riwayat &amp; Log Pengiriman ({batches.length})
        </button>
      </div>

      {tab === 'send' ? (
        <div className="space-y-5">
          {/* Pilih jenis email */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('report')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                mode === 'report' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> Laporan Donasi (PDF)
            </button>
            <button
              type="button"
              onClick={() => setMode('campaign')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                mode === 'campaign' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Megaphone className="h-3.5 w-3.5" /> Email Kampanye
            </button>
          </div>

          {/* Card 1: Filter Pencarian */}
          <form onSubmit={handleSearch} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Dari Tanggal Donasi *</label>
                <input
                  type="date"
                  required
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Sampai Tanggal *</label>
                <input
                  type="date"
                  required
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Cabang</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Semua Cabang</option>
                  {masters.branches.map((b: any) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col justify-end gap-1.5">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom(`${new Date().getFullYear()}-01-01`);
                      setDateTo(todayIso());
                    }}
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Tahun Berjalan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      const y = d.getFullYear();
                      const m = String(d.getMonth() + 1).padStart(2, '0');
                      setDateFrom(`${y}-${m}-01`);
                      setDateTo(todayIso());
                    }}
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Bulan Ini
                  </button>
                </div>
              </div>
            </div>

            {/* Pilihan Jenis Donasi (Multi-select) */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Pilih Jenis Donasi / Akad PSAK 109 yang Akan Dilaporkan:
                </label>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedFundTypeIds([])}
                    className={`rounded-lg px-2.5 py-1 font-medium ${
                      selectedFundTypeIds.length === 0
                        ? 'bg-orange-600 text-white'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Semua Jenis Donasi
                  </button>
                  {selectedFundTypeIds.length > 0 && (
                    <span className="self-center text-orange-700 font-semibold">
                      ({selectedFundTypeIds.length} jenis dipilih)
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {masters.fundTypes.map((ft: any) => {
                  const active = selectedFundTypeIds.includes(ft.id);
                  return (
                    <button
                      key={ft.id}
                      type="button"
                      onClick={() => toggleFundType(ft.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-orange-500 bg-orange-100 text-orange-900'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {ft.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pilihan Campaign (Multi-select, opsional) */}
            {(masters.campaigns || []).length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Batasi ke Campaign Tertentu (opsional):
                  </label>
                  {selectedCampaignIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCampaignIds([])}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Kosongkan ({selectedCampaignIds.length} dipilih)
                    </button>
                  )}
                </div>
                <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                  {(masters.campaigns || []).map((c: any) => {
                    const active = selectedCampaignIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleCampaign(c.id)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-orange-500 bg-orange-100 text-orange-900'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Kriteria tambahan: pernah donasi, opt-out, dan belum dikirimi email batch */}
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={everDateEnabled}
                  onChange={(e) => setEverDateEnabled(e.target.checked)}
                />
                Hanya donatur yang pernah berdonasi pada rentang tanggal tertentu (di luar periode laporan)
              </label>
              {everDateEnabled && (
                <div className="grid grid-cols-1 gap-3 pl-6 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Pernah Donasi Dari Tanggal</label>
                    <input
                      type="date"
                      value={everDateFrom}
                      onChange={(e) => setEverDateFrom(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Sampai Tanggal</label>
                    <input
                      type="date"
                      value={everDateTo}
                      onChange={(e) => setEverDateTo(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={excludeOptOut}
                    onChange={(e) => setExcludeOptOut(e.target.checked)}
                  />
                  Kecualikan donatur yang berhenti berlangganan email (opt-out)
                </label>
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <span>Kecualikan yang sudah dikirimi pada batch:</span>
                  <select
                    value={excludeBatchId}
                    onChange={(e) => setExcludeBatchId(e.target.value)}
                    className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Tidak ada</option>
                    {batches.map((b: any) => (
                      <option key={b.id} value={b.id}>
                        Batch #{b.id} — {formatDate(b.dateFrom)} s/d {formatDate(b.dateTo)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Segmen tersimpan */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <label className="text-xs font-semibold text-slate-700">Segmen Tersimpan</label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedSegmentId}
                  onChange={(e) => handleLoadSegment(e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Pilih segmen...</option>
                  {segments.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  value={segmentName}
                  onChange={(e) => setSegmentName(e.target.value)}
                  placeholder="Nama segmen baru"
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveSegment}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Simpan
                </button>
                {selectedSegmentId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSegment(Number(selectedSegmentId))}
                    className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>

            {/* Kriteria lanjutan: pernah donasi tambahan */}
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">Kriteria Lanjutan</label>
                <button
                  type="button"
                  onClick={() => {
                    setEverDateEnabled(false);
                    setEverDateFrom('');
                    setEverDateTo('');
                    setEverFundTypeIds([]);
                    setEverCampaignIds([]);
                    setSelectedSegmentId('');
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Bersihkan
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Pernah Donasi — Jenis Donasi</label>
                  <div className="flex flex-wrap gap-1.5">
                    {masters.fundTypes.map((ft: any) => {
                      const active = everFundTypeIds.includes(ft.id);
                      return (
                        <button
                          key={ft.id}
                          type="button"
                          onClick={() =>
                            setEverFundTypeIds((prev) =>
                              prev.includes(ft.id) ? prev.filter((x) => x !== ft.id) : [...prev, ft.id]
                            )
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                            active ? 'border-orange-500 bg-orange-100 text-orange-900' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {active ? '✓ ' : ''}{ft.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {(masters.campaigns || []).length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Pernah Donasi — Campaign</label>
                    <div className="flex flex-wrap gap-1.5">
                      {(masters.campaigns || []).map((c: any) => {
                        const active = everCampaignIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setEverCampaignIds((prev) =>
                                prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                              )
                            }
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                              active ? 'border-orange-500 bg-orange-100 text-orange-900' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {active ? '✓ ' : ''}{c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tipe Donatur</label>
                  <div className="flex gap-3 text-xs">
                    {['INDIVIDUAL', 'CORPORATE'].map((t) => (
                      <label key={t} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={donorTypes.includes(t)}
                          onChange={() => toggleInList(t, donorTypes, setDonorTypes)}
                        />
                        {t === 'INDIVIDUAL' ? 'Perorangan' : 'Perusahaan'}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Jenis Kelamin</label>
                  <div className="flex gap-3 text-xs">
                    {['L', 'P'].map((g) => (
                      <label key={g} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={genders.includes(g)}
                          onChange={() => toggleInList(g, genders, setGenders)}
                        />
                        {g === 'L' ? 'Laki-laki' : 'Perempuan'}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Kota (pisahkan dengan koma)</label>
                  <input
                    value={citiesText}
                    onChange={(e) => setCitiesText(e.target.value)}
                    placeholder="Jakarta, Bandung"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Komitmen Rutin Aktif</label>
                  <select
                    value={hasActiveCommitment}
                    onChange={(e) => setHasActiveCommitment(e.target.value as '' | 'yes' | 'no')}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Semua</option>
                    <option value="yes">Hanya yang punya komitmen aktif</option>
                    <option value="no">Hanya yang tidak punya komitmen aktif</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ID Donatur yang Disertakan (pisahkan dengan koma)</label>
                  <input
                    value={donorIdsText}
                    onChange={(e) => setDonorIdsText(e.target.value)}
                    placeholder="1,2,3"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ID Donatur yang Dikecualikan</label>
                  <input
                    value={excludeDonorIdsText}
                    onChange={(e) => setExcludeDonorIdsText(e.target.value)}
                    placeholder="4,5"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyWithEmail}
                  onChange={(e) => setOnlyWithEmail(e.target.checked)}
                />
                Hanya tampilkan donatur yang memiliki alamat email valid
              </label>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Search className="h-4 w-4" />
                <span>{searching ? 'Mencari Data...' : 'Cari Data Donatur'}</span>
              </button>
            </div>
          </form>

          {/* Card Komposisi Email Kampanye */}
          {mode === 'campaign' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Komposisi Email Kampanye</h2>
                <p className="text-xs text-slate-500">
                  Tulis subjek dan isi email bebas. Variabel {'{nama_donatur}'}, {'{kode_donatur}'}, {'{nama_organisasi}'}, {'{total_donasi}'}, {'{jumlah_transaksi}'} akan diganti otomatis per donatur.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Subjek Email *</label>
                <input
                  value={campaignSubject}
                  onChange={(e) => setCampaignSubject(e.target.value)}
                  placeholder="Contoh: Kegiatan Pemberian Beasiswa Bulan Ini — {nama_organisasi}"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Isi Email *</label>
                <textarea
                  rows={8}
                  value={campaignBody}
                  onChange={(e) => setCampaignBody(e.target.value)}
                  placeholder={'Assalamu\'alaikum warahmatullahi wabarakatuh,\n\nYth. Bapak/Ibu {nama_donatur},\n\n...'}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">Banner Email (opsional)</label>
                  <p className="text-[11px] text-slate-500">Gambar JPG, PNG, WEBP, atau GIF. Gambar otomatis diperkecil agar email tidak terpotong di Gmail.</p>
                  {campaignBanner ? (
                    <div className="space-y-2">
                      <img src={campaignBanner.url} alt="Banner" className="max-h-32 rounded-lg border border-slate-200" />
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-slate-600">{campaignBanner.name}</span>
                        <button
                          type="button"
                          onClick={() => setCampaignBanner(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 font-medium text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" /> Hapus
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      <ImageIcon className="h-3.5 w-3.5" /> {uploadingBanner ? 'Mengunggah...' : 'Pilih Banner'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        disabled={uploadingBanner}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadCampaignFile(f, 'banner');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">Lampiran File (opsional, maks. 10 file)</label>
                  <p className="text-[11px] text-slate-500">PDF, Word, Excel, PowerPoint, ZIP, gambar, atau TXT. Maks. 10 MB per file.</p>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" /> {uploadingAttachment ? 'Mengunggah...' : 'Tambah Lampiran'}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.jpg,.jpeg,.png,.webp,.txt"
                      className="hidden"
                      disabled={uploadingAttachment || campaignAttachments.length >= 10}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadCampaignFile(f, 'attachment');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {campaignAttachments.length > 0 && (
                    <ul className="space-y-1.5">
                      {campaignAttachments.map((a, idx) => (
                        <li key={a.url} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                          <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-700">
                            <Paperclip className="h-3 w-3 shrink-0 text-orange-600" />
                            <span className="truncate">{a.name}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setCampaignAttachments((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded p-1 text-red-500 hover:bg-red-50"
                            title="Hapus lampiran"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={loadingCampaignPreview || (!campaignSubject.trim() && !campaignBody.trim())}
                  onClick={handlePreviewCampaign}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Eye className="h-3.5 w-3.5" /> {loadingCampaignPreview ? 'Menyiapkan...' : 'Preview Email'}
                </button>
                {hasPermission('donors.manage') && (
                  <button
                    type="button"
                    disabled={!campaignSubject.trim() || !campaignBody.trim()}
                    onClick={() => setCampaignTestOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-40"
                  >
                    <Mail className="h-3.5 w-3.5" /> Kirim Uji
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Card 2: Ringkasan & Tabel Cek View Data */}
          {hasSearched && searchResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="text-xs text-slate-500">Total Donatur Ditemukan</div>
                  <div className="mt-1 text-xl font-bold text-slate-900">{formatNumber(searchResult.summary.totalDonors)}</div>
                  <div className="text-[11px] text-slate-400">{formatNumber(searchResult.summary.totalDonations)} transaksi aktif</div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="text-xs text-emerald-700">Email Valid (Siap Kirim)</div>
                  <div className="mt-1 text-xl font-bold text-emerald-900">{formatNumber(searchResult.summary.validEmailCount)}</div>
                  <div className="text-[11px] text-emerald-700/80">Dipilih: <b>{selectedDonorIds.size}</b> donatur</div>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="text-xs text-amber-700">Tanpa / Email Invalid</div>
                  <div className="mt-1 text-xl font-bold text-amber-900">{formatNumber(searchResult.summary.missingEmailCount)}</div>
                  <div className="text-[11px] text-amber-700/80">Otomatis tidak dicentang</div>
                </div>
                <div className="rounded-2xl border border-orange-200 bg-orange-50/60 p-4">
                  <div className="text-xs text-orange-700">Total Nominal Laporan</div>
                  <div className="mt-1 text-lg font-bold text-orange-900">{formatRupiah(searchResult.summary.totalAmount)}</div>
                  <div className="text-[11px] text-orange-700/80">{searchResult.periodLabel}</div>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={tableFilter}
                    onChange={(e) => setTableFilter(e.target.value)}
                    placeholder="Filter nama / kode / email..."
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs w-56"
                  />
                  <button
                    type="button"
                    onClick={selectAllValid}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Pilih Semua Valid
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDonorIds(new Set())}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Batal Pilih
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {mode === 'report' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewEmailOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" /> Preview / Edit Isi Email
                      </button>
                      {hasPermission('system.settings') && (
                        <button
                          type="button"
                          disabled={searchResult.items.length === 0}
                          onClick={() => setTestModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-40"
                        >
                          <Mail className="h-3.5 w-3.5" /> Kirim Test Email + PDF
                        </button>
                      )}
                    </>
                  )}
                  {hasPermission('donors.manage') && (
                    <button
                      type="button"
                      disabled={
                        sendingBatch ||
                        selectedDonorIds.size === 0 ||
                        (mode === 'campaign' && (!campaignSubject.trim() || !campaignBody.trim()))
                      }
                      onClick={mode === 'campaign' ? handleSendMassCampaign : handleSendMass}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-orange-700 disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {sendingBatch
                          ? 'Memproses...'
                          : mode === 'campaign'
                            ? `Kirim Email Kampanye (${selectedDonorIds.size})`
                            : `Kirim Email Massal (${selectedDonorIds.size})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Tabel View Data Donatur */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 w-10 text-center">Pilih</th>
                        <th className="px-4 py-3">Kode &amp; Nama Donatur</th>
                        <th className="px-4 py-3">Email Tujuan</th>
                        <th className="px-4 py-3">Jenis Donasi</th>
                        <th className="px-4 py-3 text-center">Trx</th>
                        <th className="px-4 py-3 text-right">Total Donasi</th>
                        <th className="px-4 py-3">Terakhir Dikirim</th>
                        {mode === 'report' && <th className="px-4 py-3 text-right">Cek PDF</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredItems.map((row: any) => {
                        const checked = selectedDonorIds.has(row.donorId);
                        return (
                          <tr key={row.donorId} className={`hover:bg-slate-50 ${!row.isEmailValid ? 'bg-slate-50/60' : ''}`}>
                            <td className="px-4 py-3 text-center">
                              <input
                                type="checkbox"
                                disabled={!row.isEmailValid}
                                checked={checked}
                                onChange={() => toggleDonorSelect(row.donorId)}
                                className="h-4 w-4 accent-orange-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{row.donorName}</div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {row.donorCode} • {row.branchName}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              {row.isEmailValid ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                                  {row.email}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 font-medium text-red-600">
                                  <XCircle className="h-3 w-3" /> {row.email ? `Invalid: ${row.email}` : 'Belum ada email'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 max-w-[200px] truncate text-slate-600" title={row.fundTypes.join(', ')}>
                              {row.fundTypes.join(', ')}
                            </td>
                            <td className="px-4 py-3 text-center font-medium">{row.donationCount}</td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-900">
                              {formatRupiah(row.totalAmount)}
                            </td>
                            <td className="px-4 py-3 text-slate-500">
                              {row.lastSentAt ? formatDateTime(row.lastSentAt) : <span className="text-slate-300">Belum pernah</span>}
                            </td>
                            {mode === 'report' && (
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => openPreviewPdf(row.donorId)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 font-semibold text-orange-700 hover:bg-orange-100"
                                >
                                  <FileText className="h-3.5 w-3.5" /> Preview PDF
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                      {filteredItems.length === 0 && (
                        <tr>
                          <td colSpan={mode === 'report' ? 8 : 7} className="px-4 py-10 text-center text-slate-400">
                            <Users className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                            Tidak ada donatur yang sesuai dengan filter periode &amp; jenis donasi tersebut.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: RIWAYAT & LOG PENGIRIMAN */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Batch &amp; Waktu</th>
                  <th className="px-4 py-3">Periode Laporan</th>
                  <th className="px-4 py-3">Jenis Donasi</th>
                  <th className="px-4 py-3 text-center">Progress</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {batches.map((b) => {
                  const badge = BATCH_STATUS_BADGE[b.status] || BATCH_STATUS_BADGE.QUEUED;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          Batch #{b.id}
                          {b.type === 'CAMPAIGN' && (
                            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                              Kampanye
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatDateTime(b.createdAt)} • oleh {b.createdBy?.fullName || b.createdBy?.username || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {b.type === 'CAMPAIGN' ? (
                          <span className="text-slate-500">-</span>
                        ) : (
                          <>
                            {formatDate(b.dateFrom)} s/d {formatDate(b.dateTo)}
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[220px] truncate" title={b.fundTypeSummary || ''}>
                        {b.fundTypeSummary || 'Semua Jenis Donasi'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold text-emerald-700">{b.sentCount}</span>
                        <span className="text-slate-400"> / {b.totalRecipients}</span>
                        {b.failedCount > 0 && (
                          <span className="ml-1.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                            {b.failedCount} gagal
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => openBatchDetail(b.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Detail Log
                          </button>
                          {b.failedCount > 0 && b.status !== 'RUNNING' && hasPermission('donors.manage') && (
                            <button
                              onClick={() => handleRetryFailed(b.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1 font-semibold text-white hover:bg-orange-700"
                            >
                              <RefreshCw className="h-3 w-3" /> Kirim Ulang Gagal
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {batches.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      Belum ada riwayat pengiriman email.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Preview & Edit Template Subjek / Isi Email untuk Batch Ini */}
      <Modal
        open={previewEmailOpen}
        title="Preview & Sesuaikan Subjek / Isi Email"
        onClose={() => setPreviewEmailOpen(false)}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Subjek Email</label>
            <input
              value={subjectTemplate}
              onChange={(e) => setSubjectTemplate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Isi Email (variabel otomatis terisi per donatur)</label>
            <textarea
              rows={6}
              value={bodyTemplate}
              onChange={(e) => setBodyTemplate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed"
            />
          </div>

          <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-700">
              Pratinjau Email (Sampel: {sampleDonor?.donorName || 'Donatur Contoh'})
            </div>
            <div className="text-xs font-bold text-slate-900">Subjek: {renderedPreviewSubject}</div>
            <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs whitespace-pre-line text-slate-700 leading-relaxed">
              {renderedPreviewBody}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">
              <FileText className="h-3.5 w-3.5 text-orange-600" />
              Lampiran: <b>Laporan-Donasi-{sampleDonor?.donorCode || '2026000001'}.pdf</b>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setPreviewEmailOpen(false)}
              className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              Selesai
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Kirim Test Email + Lampiran PDF */}
      <Modal
        open={testModalOpen}
        title="Kirim Test Email + Lampiran PDF Laporan Donasi"
        onClose={() => setTestModalOpen(false)}
      >
        <form onSubmit={handleSendTestWithPdf} className="space-y-4">
          <p className="text-xs text-slate-500">
            Kirim 1 contoh email lengkap dengan lampiran PDF Laporan Donasi ke alamat email Anda sendiri untuk mengecek tampilan sebelum dikirim massal ke seluruh donatur.
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email Tujuan Uji Coba *</label>
            <input
              type="email"
              required
              value={testEmailAddr}
              onChange={(e) => setTestEmailAddr(e.target.value)}
              placeholder="email.anda@domain.com"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Sampel Data Donatur untuk PDF</label>
            <select
              value={testSampleDonorId}
              onChange={(e) => setTestSampleDonorId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {(searchResult?.items || []).slice(0, 50).map((it: any) => (
                <option key={it.donorId} value={it.donorId}>
                  {it.donorCode} — {it.donorName} ({formatRupiah(it.totalAmount)})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTestModalOpen(false)} className="rounded-xl border px-4 py-2 text-xs">
              Batal
            </button>
            <button
              type="submit"
              disabled={sendingTest}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" /> {sendingTest ? 'Mengirim...' : 'Kirim Test Sekarang'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Preview Email Kampanye (HTML lengkap dari server) */}
      <Modal
        open={campaignPreviewOpen}
        title="Preview Email Kampanye"
        onClose={() => setCampaignPreviewOpen(false)}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <span className="text-slate-500">Subjek: </span>
            <span className="font-semibold text-slate-900">{campaignPreviewSubject}</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <iframe title="Preview Email Kampanye" srcDoc={campaignPreviewHtml} className="h-[480px] w-full" sandbox="" />
          </div>
          {campaignBanner && (
            <div className="text-[11px] text-slate-500">Banner: {campaignBanner.name}</div>
          )}
          {campaignAttachments.length > 0 && (
            <div className="text-[11px] text-slate-500">
              Lampiran ({campaignAttachments.length}): {campaignAttachments.map((a) => a.name).join(', ')}
            </div>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setCampaignPreviewOpen(false)}
              className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              Tutup
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Kirim Uji Email Kampanye */}
      <Modal
        open={campaignTestOpen}
        title="Kirim Uji Email Kampanye"
        onClose={() => setCampaignTestOpen(false)}
      >
        <form onSubmit={handleSendCampaignTest} className="space-y-4">
          <p className="text-xs text-slate-500">
            Kirim 1 email uji dengan subjek, isi, banner, dan lampiran yang sama seperti yang akan dikirim massal. Subjek akan diberi awalan [TEST].
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email Tujuan Uji *</label>
            <input
              type="email"
              required
              value={campaignTestEmail}
              onChange={(e) => setCampaignTestEmail(e.target.value)}
              placeholder="email.anda@domain.com"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCampaignTestOpen(false)} className="rounded-xl border px-4 py-2 text-xs">
              Batal
            </button>
            <button
              type="submit"
              disabled={sendingCampaignTest}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" /> {sendingCampaignTest ? 'Mengirim...' : 'Kirim Uji Sekarang'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail Log Batch */}
      <Modal
        open={Boolean(detailBatch)}
        title={detailBatch ? `Detail Log Pengiriman — Batch #${detailBatch.id}` : ''}
        onClose={() => setDetailBatch(null)}
        maxWidth="max-w-4xl"
      >
        {detailBatch && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                {detailBatch.type === 'CAMPAIGN' ? (
                  <>
                    <b>Kampanye:</b> {detailBatch.subjectTemplate || '-'}
                  </>
                ) : (
                  <>
                    <b>Periode:</b> {formatDate(detailBatch.dateFrom)} s/d {formatDate(detailBatch.dateTo)} •{' '}
                    <b>Jenis:</b> {detailBatch.fundTypeSummary || 'Semua'}
                  </>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-emerald-700 font-semibold">Terkirim: {detailBatch.sentCount}</span>
                <span className="text-red-600 font-semibold">Gagal: {detailBatch.failedCount}</span>
                <span>Total: {detailBatch.totalRecipients}</span>
              </div>
            </div>

            <div className="max-h-96 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-3 py-2">Donatur</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Keterangan / Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailBatch.items || []).map((it: any) => {
                    const st = ITEM_STATUS_BADGE[it.status] || ITEM_STATUS_BADGE.PENDING;
                    return (
                      <tr key={it.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{it.donorName}</div>
                          <div className="font-mono text-[10px] text-slate-400">{it.donorCode}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{it.recipientEmail}</td>
                        <td className="px-3 py-2 text-right font-medium">{formatRupiah(it.totalAmount)}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {it.status === 'SENT'
                            ? `Terkirim ${formatDateTime(it.sentAt)}`
                            : it.errorMessage || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              {detailBatch.failedCount > 0 && detailBatch.status !== 'RUNNING' && hasPermission('donors.manage') && (
                <button
                  onClick={() => handleRetryFailed(detailBatch.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Kirim Ulang yang Gagal ({detailBatch.failedCount})
                </button>
              )}
              <button
                onClick={() => setDetailBatch(null)}
                className="rounded-xl border px-4 py-2 text-xs font-medium text-slate-700"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
