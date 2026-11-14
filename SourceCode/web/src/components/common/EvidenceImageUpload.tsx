import React, { useRef, useState } from 'react';
import { Paperclip, Trash2 } from 'lucide-react';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const allowedImageTypes = new Set(['image/jpeg', 'image/png']);

interface EvidenceImageUploadProps {
  value: string;
  fileName: string;
  onChange: (value: string, fileName: string) => void;
  onRemove: () => void;
  ariaLabel: string;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Không thể đọc ảnh minh chứng đã chọn.'));
    };
    reader.onerror = () => reject(new Error('Không thể đọc ảnh minh chứng đã chọn.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Ảnh minh chứng không hợp lệ hoặc không thể xử lý.'));
    image.src = dataUrl;
  });
}

function dataUrlByteLength(dataUrl: string): number {
  const base64 = dataUrl.substring(dataUrl.indexOf(',') + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

async function compressImage(dataUrl: string): Promise<string> {
  const image = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Không thể xử lý ảnh minh chứng trên trình duyệt này.');

  let scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
  let quality = 0.82;

  for (let attempt = 0; attempt < 18; attempt += 1) {
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const compressed = canvas.toDataURL('image/jpeg', quality);
    if (dataUrlByteLength(compressed) <= MAX_IMAGE_BYTES) return compressed;

    if (quality > 0.5) quality -= 0.1;
    else scale *= 0.8;
  }

  throw new Error('Ảnh quá lớn, không thể nén xuống dưới 2 MB. Vui lòng chọn ảnh khác.');
}

export const EvidenceImageUpload: React.FC<EvidenceImageUploadProps> = ({
  value,
  fileName,
  onChange,
  onRemove,
  ariaLabel,
}) => {
  const [error, setError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    const isJpgOrPng = allowedImageTypes.has(file.type) || /\.(jpe?g|png)$/i.test(file.name);
    if (!isJpgOrPng) {
      setError('Định dạng ảnh minh chứng chỉ hỗ trợ JPG hoặc PNG.');
      return;
    }

    setIsProcessing(true);
    try {
      const dataUrl = await readAsDataUrl(file);
      const imageData = file.size > MAX_IMAGE_BYTES ? await compressImage(dataUrl) : dataUrl;
      onChange(imageData, file.name);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Không thể xử lý ảnh minh chứng.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-2">
      {value && (
        <div className="flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/70 px-4 py-2.5 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <Paperclip className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
            <span className="truncate text-slate-700 font-medium">{fileName || 'minh-chung.jpg'}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (value.startsWith('data:image/') || value.startsWith('blob:') || value.startsWith('http')) {
                  const win = window.open();
                  if (win) {
                    win.document.write(`<img src="${value}" style="max-width:100%;height:auto;margin:auto;display:block;" />`);
                  }
                }
              }}
              className="font-semibold text-[var(--color-primary)] hover:underline text-sm"
            >
              Xem minh chứng
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                onRemove();
              }}
              className="text-slate-400 hover:text-red-500 p-1"
              title="Xóa minh chứng"
              aria-label="Xóa minh chứng"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {!value && (
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--color-primary-soft)] bg-[var(--color-primary-soft)] px-3 py-2 text-xs">
          <span className="flex items-center gap-2 text-slate-600">
            <Paperclip className="h-3.5 w-3.5 text-slate-400" />
            {isProcessing ? 'Đang xử lý ảnh...' : 'Chưa chọn ảnh'}
          </span>
          <span className="font-medium text-[var(--color-primary)] hover:underline">
            {isProcessing ? 'Vui lòng đợi' : 'Chọn ảnh'}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png"
            className="sr-only"
            aria-label={ariaLabel}
            disabled={isProcessing}
            onChange={handleFileChange}
          />
        </label>
      )}

      {error && <p className="text-xs font-medium text-[var(--color-danger)]">{error}</p>}
    </div>
  );
};
