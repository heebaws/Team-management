import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import type { Notice, NoticeCategory } from '../types/business';

interface NoticeBoardViewProps {
  notices: Notice[];
  isAdmin: boolean;
  onSaveNotice: (input: {
    id?: string;
    title: string;
    body: string;
    category: NoticeCategory;
    posterUrl: string;
    pinned: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteNotice: (noticeId: string) => Promise<void>;
}

const POSTER_PRESETS = [
  {
    label: 'None (Text Notice)',
    url: '',
  },
  {
    label: 'Rank Recognition Artwork',
    url: '/src/assets/images/poster_rank_recognition_1796965840048.jpg',
  },
  {
    label: 'Product Collection Showcase',
    url: '/src/assets/images/poster_product_showcase_1796965842336.jpg',
  },
];

const MAX_POSTER_DATA_URL_LENGTH = 180000;

async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  if (rawDataUrl.length <= MAX_POSTER_DATA_URL_LENGTH && (file.type === 'image/gif' || file.type === 'image/svg+xml')) {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const imageEl = new Image();
    imageEl.onload = () => resolve(imageEl);
    imageEl.onerror = () => reject(new Error('Could not decode this image file. Try a PNG or JPG image.'));
    imageEl.src = rawDataUrl;
  });

  const maxDims = [1000, 800, 640];
  const qualities = [0.85, 0.72, 0.58, 0.45];

  for (const maxDim of maxDims) {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is unavailable in this browser.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const quality of qualities) {
      const compressed = canvas.toDataURL('image/jpeg', quality);
      if (compressed.length <= MAX_POSTER_DATA_URL_LENGTH) {
        return compressed;
      }
    }
  }

  throw new Error('Poster image is still too large after compression. Please choose a smaller image.');
}

function NoticePosterImage({ url, title }: { url: string; title: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url) return null;

  if (failed) {
    return (
      <div className="w-full h-44 bg-slate-100 border border-slate-200 rounded-lg flex flex-col items-center justify-center p-4 text-center">
        <ImageIcon className="w-6 h-6 text-slate-400 mb-2" />
        <p className="text-xs font-medium text-slate-700">{title}</p>
        <p className="text-xs text-slate-500 mt-0.5">Poster preview unavailable</p>
      </div>
    );
  }

  return (
    <div className="w-full h-48 rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
      <img
        src={url}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function NoticeBoardView({
  notices,
  isAdmin,
  onSaveNotice,
  onDeleteNotice,
}: NoticeBoardViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Notice | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NoticeCategory>('Announcement');
  const [posterUrl, setPosterUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setBody('');
    setCategory('Announcement');
    setPosterUrl('');
    setUploadedFileName(null);
    setPinned(false);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (notice: Notice) => {
    setEditing(notice);
    setTitle(notice.title);
    setBody(notice.body);
    setCategory(notice.category === 'Payout' ? 'BV Update' : notice.category);
    setPosterUrl(notice.posterUrl);
    setUploadedFileName(notice.posterUrl.startsWith('data:image/') ? 'Uploaded poster image' : null);
    setPinned(notice.pinned);
    setError(null);
    setModalOpen(true);
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingFile(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setPosterUrl(dataUrl);
      setUploadedFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process poster image.');
    } finally {
      setUploadingFile(false);
      if (e.target) {
        e.target.value = '';
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await onSaveNotice({
        id: editing?.id,
        title,
        body,
        category,
        posterUrl,
        pinned,
      });
      if (!res.ok) {
        setError(res.error || 'Could not save notice.');
      } else {
        setModalOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Notice &amp; Poster Board
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Official announcements, rank updates, and campaign posters visible to all members.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Post Notice / Poster
          </button>
        )}
      </div>

      {notices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">No notices have been posted yet.</p>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Post First Notice
            </button>
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          {notices.map((notice) => (
            <article
              key={notice.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-emerald-700">
                        {notice.category === 'Payout' ? 'BV Update' : notice.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(notice.createdAt).toLocaleDateString('en-IN', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      {notice.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-800">Pinned</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 leading-snug">
                      {notice.title}
                    </h3>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(notice)}
                        aria-label={`Edit notice "${notice.title}"`}
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNotice(notice.id)}
                        aria-label={`Delete notice "${notice.title}"`}
                        className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {notice.posterUrl && (
                  <NoticePosterImage url={notice.posterUrl} title={notice.title} />
                )}

                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {notice.body}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit Notice' : 'Post New Notice'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                {editing ? 'Edit Notice / Poster' : 'Post Notice / Poster'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close notice modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="notice-title"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Title
                </label>
                <input
                  id="notice-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. December Leadership Summit"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="notice-category"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="notice-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as NoticeCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Announcement">Announcement</option>
                    <option value="Poster">Poster</option>
                    <option value="BV Update">BV Update</option>
                    <option value="Rank">Rank</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="notice-poster-preset"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Poster Artwork Preset
                  </label>
                  <select
                    id="notice-poster-preset"
                    value={POSTER_PRESETS.some((p) => p.url === posterUrl) ? posterUrl : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        setPosterUrl(e.target.value);
                        setUploadedFileName(null);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {POSTER_PRESETS.map((p) => (
                      <option key={p.label} value={p.url}>
                        {p.label}
                      </option>
                    ))}
                    <option value="custom">Uploaded File / Custom URL</option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Poster File Upload
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Upload a poster image from your phone or computer (PNG, JPG, WebP)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      id="notice-poster-file"
                      type="file"
                      accept="image/*"
                      onChange={handlePosterFileChange}
                      className="sr-only"
                    />
                    <label
                      htmlFor="notice-poster-file"
                      className="cursor-pointer px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingFile ? 'Processing...' : 'Choose Poster File'}
                    </label>
                    {posterUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPosterUrl('');
                          setUploadedFileName(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium text-red-600 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {uploadedFileName && (
                  <p className="text-xs text-emerald-700 font-medium truncate">
                    Attached: {uploadedFileName}
                  </p>
                )}

                {posterUrl && (
                  <NoticePosterImage
                    url={posterUrl}
                    title={title || 'Poster preview'}
                  />
                )}

                <div>
                  <label
                    htmlFor="notice-poster-url"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Or Paste Poster Image URL (optional)
                  </label>
                  <input
                    id="notice-poster-url"
                    type="text"
                    value={posterUrl.startsWith('data:image/') ? '' : posterUrl}
                    onChange={(e) => {
                      setUploadedFileName(null);
                      setPosterUrl(e.target.value);
                    }}
                    placeholder={
                      posterUrl.startsWith('data:image/')
                        ? 'Uploaded image file attached (paste URL here to replace)'
                        : 'Leave blank or paste image URL'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="notice-body"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Notice Details
                </label>
                <textarea
                  id="notice-body"
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write the full message for all members..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                Pin this notice to the top
              </label>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                >
                  {saving ? 'Publishing...' : editing ? 'Save Changes' : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
