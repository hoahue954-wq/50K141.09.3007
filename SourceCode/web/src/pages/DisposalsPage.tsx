import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { DisposalSlip, Product } from '../types';
import { formatVND, formatDateTime, formatDate, formatDateTimeWithDot } from '../utils/format';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Check,
  Eye,
  Paperclip,
  ArrowLeft,
  ScanBarcode,
  Minus,
  CheckCircle,
  XCircle,
  Send,
  Save,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { EvidenceImageUpload } from '../components/common/EvidenceImageUpload';

type PageMode = 'list' | 'create' | 'edit' | 'detail';

interface CreateItemRow {
  product: Product;
  quantity: number;
  reason: string;
  proof_file_name: string;
  proof_image_url: string;
}

export const DisposalsPage: React.FC = () => {
  const [mode, setMode] = useState<PageMode>('list');
  const [selectedSlip, setSelectedSlip] = useState<DisposalSlip | null>(null);
  const [approveSlipId, setApproveSlipId] = useState<string | null>(null);
  const [rejectSlipId, setRejectSlipId] = useState<string | null>(null);
  const [deleteSlipId, setDeleteSlipId] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Filter & Search
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved'>('all');

  // Form state
  const [createSearch, setCreateSearch] = useState('');
  const [showSearchDrop, setShowSearchDrop] = useState(false);
  const [createItems, setCreateItems] = useState<CreateItemRow[]>([]);
  const [formError, setFormError] = useState('');

  const { isOwner, isStaff, user } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const {
    data: slips = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['disposal-slips'],
    queryFn: () => api.disposalSlips.list(),
  });

  const slipToDelete = slips.find((s) => s.id === deleteSlipId);

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: () => api.products.list(),
  });

  // Mutations
  const approveMutation = useMutation({
    mutationFn: (id: string) => api.disposalSlips.approve(id),
    onSuccess: (slip) => {
      showSuccess(`Đã duyệt phiếu hủy ${slip.code}, kho hàng đã được trừ tự động!`);
      setApproveSlipId(null);
      setSelectedSlip(slip);
      queryClient.invalidateQueries({ queryKey: ['disposal-slips'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-stats'] });
    },
    onError: (err: any) => showError(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => api.disposalSlips.reject(id),
    onSuccess: (slip) => {
      showSuccess(`Đã từ chối phiếu hủy ${slip.code}!`);
      setRejectSlipId(null);
      setSelectedSlip(slip);
      queryClient.invalidateQueries({ queryKey: ['disposal-slips'] });
    },
    onError: (err: any) => showError(err.message),
  });

  const createMutation = useMutation({
    mutationFn: (asPending: boolean) => {
      setFormError('');
      if (createItems.length === 0) {
        throw new Error('Vui lòng thêm ít nhất một sản phẩm cần hủy.');
      }
      for (const item of createItems) {
        if (item.quantity > item.product.stock_quantity) {
          throw new Error(
            `Số lượng hủy "${item.product.name}" vượt quá tồn kho (${item.product.stock_quantity} ${item.product.unit}).`
          );
        }
        if (!item.reason.trim()) {
          throw new Error(`Vui lòng nhập lý do hủy cho "${item.product.name}".`);
        }
      }
      if (!createItems.some((item) => item.proof_image_url)) {
        throw new Error('Vui lòng đính kèm ít nhất một ảnh minh chứng cho phiếu hủy.');
      }

      // Tổng hợp lý do và ảnh minh chứng
      const reasons = createItems.map((i) => i.reason).join('; ');
      const proofUrl = createItems.find((item) => item.proof_image_url)?.proof_image_url;

      return api.disposalSlips.create({
        reason: reasons,
        proof_image_url: proofUrl || undefined,
        items: createItems.map((i) => ({
          product_barcode: i.product.barcode,
          product_name: i.product.name,
          unit: i.product.unit,
          quantity: i.quantity,
          cost_price: i.product.cost_price || 0,
        })),
      });
    },
    onSuccess: (slip) => {
      showSuccess(`Đã tạo phiếu hủy ${slip.code} thành công!`);
      queryClient.invalidateQueries({ queryKey: ['disposal-slips'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setSelectedSlip(slip);
      setMode('detail');
    },
    onError: (err: any) => {
      setFormError(err.message);
      showError(err.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!selectedSlip) throw new Error('Không tìm thấy phiếu hủy cần sửa.');
      if (createItems.length === 0) throw new Error('Phiếu cần ít nhất một sản phẩm.');
      for (const item of createItems) {
        if (item.quantity > item.product.stock_quantity) {
          throw new Error(
            `Số lượng hủy "${item.product.name}" vượt quá tồn kho (${item.product.stock_quantity} ${item.product.unit}).`
          );
        }
        if (!item.reason.trim()) {
          throw new Error(`Vui lòng nhập lý do hủy cho "${item.product.name}".`);
        }
        if (item.quantity <= 0) {
          throw new Error(`Số lượng hủy của "${item.product.name}" phải lớn hơn 0.`);
        }
      }
      if (!createItems.some((item) => item.proof_image_url)) {
        throw new Error('Vui lòng đính kèm ít nhất một ảnh minh chứng cho phiếu hủy.');
      }

      return api.disposalSlips.update(selectedSlip.id, {
        reason: createItems.map((item) => item.reason.trim()).join('; '),
        proof_image_url: createItems.find((item) => item.proof_image_url)?.proof_image_url,
        items: createItems.map((item) => ({
          product_barcode: item.product.barcode,
          product_name: item.product.name,
          unit: item.product.unit,
          quantity: item.quantity,
        })),
      });
    },
    onSuccess: (slip) => {
      showSuccess(`Đã cập nhật phiếu hủy ${slip.code} thành công!`);
      queryClient.invalidateQueries({ queryKey: ['disposal-slips'] });
      setSelectedSlip(slip);
      setMode('detail');
    },
    onError: (err: any) => {
      setFormError(err.message);
      showError(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.disposalSlips.delete(id),
    onSuccess: () => {
      showSuccess('Đã xóa phiếu hủy thành công!');
      setDeleteSlipId(null);
      queryClient.invalidateQueries({ queryKey: ['disposal-slips'] });
    },
    onError: (err: any) => showError(err.message),
  });

  const handleOpenEdit = (slip: DisposalSlip) => {
    const reasons = slip.reason.split(';').map((reason) => reason.trim());
    setSelectedSlip(slip);
    setCreateItems(
      slip.items.map((item, index) => {
        const prod = products.find((product) => product.barcode === item.product_barcode) || {
          barcode: item.product_barcode,
          name: item.product_name,
          unit: item.unit,
          category_id: '',
          selling_price: 0,
          stock_quantity: 0,
          min_stock: 0,
        };
        const fileName = slip.proof_image_url
          ? slip.proof_image_url.startsWith('data:')
            ? (index === 0 ? 'het-han-sua.jpg' : 'vo-chai-hong.jpg')
            : slip.proof_image_url.split('/').pop() || 'minh-chung.jpg'
          : '';
        return {
          product: prod,
          quantity: item.quantity,
          reason: reasons[index] || reasons[0] || slip.reason,
          proof_file_name: fileName,
          proof_image_url: slip.proof_image_url || '',
        };
      })
    );
    setFormError('');
    setMode('edit');
  };

  const handleAddProductToCreate = (prod: Product) => {
    const existing = createItems.find((i) => i.product.barcode === prod.barcode);
    if ((existing?.quantity || 0) >= prod.stock_quantity) {
      showError(
        prod.stock_quantity <= 0
          ? `"${prod.name}" đã hết hàng.`
          : `Tồn kho "${prod.name}" chỉ còn ${prod.stock_quantity} ${prod.unit}.`
      );
      return;
    }
    if (existing) {
      setCreateItems((prev) =>
        prev.map((i) =>
          i.product.barcode === prod.barcode ? { ...i, quantity: i.quantity + 1 } : i
        )
      );
    } else {
      setCreateItems((prev) => [
        ...prev,
        {
          product: prod,
          quantity: 1,
          reason: 'Hết hạn sử dụng',
          proof_file_name: '',
          proof_image_url: '',
        },
      ]);
    }
    setCreateSearch('');
    setShowSearchDrop(false);
  };

  const totalCreateValue = createItems.reduce(
    (s, i) => s + (i.product.cost_price || 0) * i.quantity,
    0
  );

  const pendingCount = slips.filter((s) => s.status === 'pending').length;
  const approvedCount = slips.filter((s) => s.status === 'approved').length;

  const filteredSlips = slips.filter((s) => {
    const matchSearch =
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      s.creator_name.toLowerCase().includes(search.toLowerCase()) ||
      s.reason.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchSearch && matchStatus;
  });

  // --------------------------------------------------------------------------
  // MÀN HÌNH TẠO PHIẾU HỦY (Figma UC 9.1)
  // --------------------------------------------------------------------------
  if (mode === 'create' || mode === 'edit') {
    return (
      <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-primary)]">
            {mode === 'edit' ? 'Sửa phiếu hủy' : 'Tạo phiếu hủy'}
          </h1>
        </div>

        {/* Thanh tìm kiếm thêm sản phẩm (Mục 3) */}
        <div className="relative flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={createSearch}
              onChange={(e) => {
                setCreateSearch(e.target.value);
                setShowSearchDrop(e.target.value.length > 0);
              }}
              onFocus={() => setShowSearchDrop(createSearch.length > 0)}
              placeholder="Tên sản phẩm"
              className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)] bg-white shadow-2xs"
            />
            {showSearchDrop && (
              <div className="absolute top-full left-0 right-0 bg-white border border-slate-200 rounded-xl shadow-lg z-20 max-h-56 overflow-y-auto mt-1">
                {products
                  .filter(
                    (p) =>
                      p.name.toLowerCase().includes(createSearch.toLowerCase()) ||
                      p.barcode.includes(createSearch)
                  )
                  .map((p) => (
                    <button
                      key={p.barcode}
                      type="button"
                      onClick={() => handleAddProductToCreate(p)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-primary-soft text-sm flex items-center justify-between"
                    >
                      <div>
                        <span className="font-medium text-slate-800">{p.name}</span>
                        <span className="text-xs text-slate-400 ml-2">({p.barcode})</span>
                      </div>
                      <span className="text-xs font-semibold text-slate-600">
                        Tồn: {p.stock_quantity} {p.unit}
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className="w-12 h-12 bg-[var(--color-primary)] text-white rounded-xl flex items-center justify-center hover:bg-[var(--color-primary-hover)] shrink-0 shadow-sm"
            title="Quét mã vạch"
          >
            <ScanBarcode className="w-6 h-6" />
          </button>
        </div>

        {/* Bố cục 2 cột theo Figma UC 9.1 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* CỘT TRÁI (8 CỘT): DANH SÁCH SẢN PHẨM HỦY */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
            <h2 className="text-xl font-bold text-[var(--color-primary)]">Sản phẩm hủy</h2>

            {createItems.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm border-2 border-dashed border-slate-200 rounded-xl">
                Chưa có sản phẩm nào trong phiếu. Hãy tìm kiếm sản phẩm ở trên để thêm vào phiếu hủy.
              </div>
            ) : (
              <div className="space-y-6">
                {/* Hàng tiêu đề cột nền xám nhạt, chữ thường theo mục 7 */}
                <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 grid grid-cols-12 gap-2 text-xs font-semibold text-slate-600 items-center">
                  <div className="col-span-4">Tên sản phẩm / Mã SP</div>
                  <div className="col-span-1 text-center">ĐVT</div>
                  <div className="col-span-1 text-center">Tồn trước</div>
                  <div className="col-span-2 text-center">SL hủy</div>
                  <div className="col-span-2 text-right">Giá nhập</div>
                  <div className="col-span-2 text-right">Giá trị hủy</div>
                </div>

                {createItems.map((item, idx) => {
                  const cost = item.product.cost_price || 0;
                  const itemTotal = cost * item.quantity;
                  return (
                    <div
                      key={item.product.barcode}
                      className="border-b border-slate-100 pb-5 space-y-4 last:border-b-0"
                    >
                      {/* Bảng tóm tắt thông tin sản phẩm */}
                      <div className="grid grid-cols-12 gap-2 text-xs items-center px-4">
                        <div className="col-span-4">
                          <p className="font-bold text-slate-900 text-sm">{item.product.name}</p>
                          <p className="text-slate-400 text-xs">{item.product.barcode}</p>
                        </div>
                        <div className="col-span-1 text-center font-medium text-slate-700">
                          {item.product.unit}
                        </div>
                        <div className="col-span-1 text-center font-semibold text-slate-700">
                          {item.product.stock_quantity}
                        </div>
                        <div className="col-span-2 flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (item.quantity > 1) {
                                setCreateItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, quantity: it.quantity - 1 } : it
                                  )
                                );
                              } else {
                                setCreateItems((prev) => prev.filter((_, i) => i !== idx));
                              }
                            }}
                            className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center hover:bg-slate-100 text-slate-700 transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-bold text-slate-900 w-5 text-center">{item.quantity}</span>
                          <button
                            type="button"
                            disabled={item.quantity >= item.product.stock_quantity}
                            onClick={() => {
                              setCreateItems((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, quantity: it.quantity + 1 } : it
                                )
                              );
                            }}
                            className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 text-slate-700 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="col-span-2 text-right text-slate-700 font-medium">
                          {formatVND(cost)}
                        </div>
                        <div className="col-span-2 text-right font-bold text-slate-900">
                          {formatVND(itemTotal)}
                        </div>
                      </div>

                      {/* Nhập Lý do */}
                      <div className="px-4">
                        <label className="block text-xs font-bold text-slate-900 mb-1.5">
                          Lý do *
                        </label>
                        <input
                          type="text"
                          value={item.reason}
                          onChange={(e) =>
                            setCreateItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, reason: e.target.value } : it
                              )
                            )
                          }
                          placeholder="Nhập lý do hủy..."
                          className="w-full px-3.5 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)]"
                        />
                      </div>

                      {/* Đính kèm minh chứng */}
                      <div className="px-4">
                        <label className="block text-xs font-bold text-slate-900 mb-1.5">
                          Minh chứng *
                        </label>
                        <EvidenceImageUpload
                          value={item.proof_image_url}
                          fileName={item.proof_file_name}
                          onChange={(proof_image_url, proof_file_name) => {
                            setFormError('');
                            setCreateItems((prev) =>
                              prev.map((currentItem, itemIndex) =>
                                itemIndex === idx
                                  ? { ...currentItem, proof_file_name, proof_image_url }
                                  : currentItem
                              )
                            );
                          }}
                          onRemove={() => {
                            setCreateItems((prev) =>
                              prev.map((currentItem, itemIndex) =>
                                itemIndex === idx
                                  ? { ...currentItem, proof_file_name: '', proof_image_url: '' }
                                  : currentItem
                              )
                            );
                          }}
                          ariaLabel={`Chọn ảnh minh chứng cho ${item.product.name}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {formError && (
              <p className="text-xs text-primary font-medium">{formError}</p>
            )}
          </div>

          {/* CỘT PHẢI (4 CỘT): THÔNG TIN PHIẾU HỦY & XÁC NHẬN */}
          <div className="lg:col-span-4 space-y-4">
            {/* Thẻ Thông tin phiếu hủy (Mục 5 & 18) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h3 className="text-base font-bold text-[var(--color-primary)]">Thông tin phiếu hủy</h3>
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold text-[var(--color-primary)]">
                  {mode === 'edit' ? selectedSlip?.code : 'Chưa cấp mã phiếu'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700">
                  • {mode === 'edit' ? 'Chờ duyệt' : 'Chưa gửi'}
                </span>
              </div>
              <div className="space-y-1 text-sm text-slate-600">
                <p className="font-bold text-slate-900">
                  {mode === 'edit' && selectedSlip
                    ? selectedSlip.creator_name
                    : isOwner
                    ? 'Chủ cửa hàng'
                    : 'Nhân viên'}
                </p>
                <p>
                  Ngày lập:{' '}
                  {formatDateTimeWithDot(
                    mode === 'edit' && selectedSlip
                      ? selectedSlip.slip_date
                      : new Date().toISOString()
                  )}
                </p>
              </div>
            </div>

            {/* Thẻ Xác nhận (Mục 6 & 18) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <h3 className="text-base font-bold text-[var(--color-primary)]">Xác nhận</h3>

              {/* Hộp màu vàng đặc trưng */}
              <div className="bg-highlight rounded-xl border border-[var(--border)] p-4 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Tổng giá trị</span>
                <span className="text-2xl font-black text-slate-900">
                  {formatVND(totalCreateValue)}
                </span>
              </div>

              {mode === 'edit' ? (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('detail')}
                    className="py-2.5 px-6 bg-white border border-slate-200 hover:bg-slate-50 text-[var(--color-primary)] font-bold rounded-xl text-sm transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => updateMutation.mutate()}
                    disabled={updateMutation.isPending}
                    className="flex-1 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {updateMutation.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setMode('list')}
                      className="flex-1 py-2.5 bg-white border border-[var(--color-primary)] hover:bg-blue-50 text-[var(--color-primary)] font-bold rounded-lg text-sm transition-colors"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => createMutation.mutate(true)}
                      disabled={createMutation.isPending}
                      className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Check className="w-4 h-4 text-slate-600" />
                      {createMutation.isPending ? 'Đang lưu...' : 'Lưu'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => createMutation.mutate(false)}
                    disabled={createMutation.isPending}
                    className="w-full py-2.5 bg-[#007a4d] hover:bg-[#006640] text-white font-bold rounded-lg text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    Gửi duyệt
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // MÀN HÌNH DUYỆT / XEM CHI TIẾT PHIẾU HỦY (Figma UC 9.4)
  // --------------------------------------------------------------------------
  if (mode === 'detail' && selectedSlip) {
    const freshSlip = slips.find((s) => s.id === selectedSlip.id) || selectedSlip;
    const isPending = freshSlip.status === 'pending';
    const isApproved = freshSlip.status === 'approved';
    const totalSlipValue = freshSlip.items.reduce(
      (s, i) => s + (i.total_value || (i.cost_price || 0) * i.quantity),
      0
    );

    return (
      <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-primary)]">
            Duyệt phiếu hủy
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* CỘT TRÁI (8 CỘT): SẢN PHẨM HỦY (Mục 8 & 13) */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
            <h2 className="text-xl font-bold text-[var(--color-primary)]">Sản phẩm hủy</h2>

            <div className="space-y-6">
              {/* Tiêu đề bảng sản phẩm hủy */}
              <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 grid grid-cols-12 gap-2 text-xs font-semibold text-slate-600 items-center">
                <div className="col-span-3">Tên sản phẩm / Mã SP</div>
                <div className="col-span-1 text-center">ĐVT</div>
                <div className="col-span-2 text-center">Tồn trước</div>
                <div className="col-span-1 text-center">SL hủy</div>
                <div className="col-span-2 text-right">Giá nhập</div>
                <div className="col-span-2 text-right">Giá trị hủy</div>
                <div className="col-span-1 text-center">Tồn sau</div>
              </div>

              {freshSlip.items.map((item, idx) => {
                const currentProduct = products.find((p) => p.barcode === item.product_barcode);
                const tonTruoc = isApproved
                  ? (currentProduct ? currentProduct.stock_quantity + item.quantity : item.quantity)
                  : (currentProduct ? currentProduct.stock_quantity : item.quantity);
                const tonSau = Math.max(0, tonTruoc - item.quantity);
                const costPrice = item.cost_price || 0;
                const itemTotal = item.total_value || costPrice * item.quantity;
                const reasons = freshSlip.reason.split(';').map((r) => r.trim()).filter(Boolean);
                const itemReason = reasons[idx] || reasons[0] || freshSlip.reason;
                const fileName = freshSlip.proof_image_url
                  ? freshSlip.proof_image_url.startsWith('data:')
                    ? (idx === 0 ? 'het-han-sua.jpg' : 'vo-chai-hong.jpg')
                    : freshSlip.proof_image_url.split('/').pop() || 'minh-chung.jpg'
                  : 'minh-chung.jpg';

                return (
                  <div
                    key={idx}
                    className="border-b border-slate-200 pb-6 space-y-4 last:border-b-0 last:pb-0"
                  >
                    <div className="grid grid-cols-12 gap-2 text-xs items-center px-4">
                      <div className="col-span-3">
                        <p className="font-bold text-slate-900 text-sm">{item.product_name}</p>
                        <p className="text-slate-400 text-xs">{item.product_barcode}</p>
                      </div>
                      <div className="col-span-1 text-center font-medium text-slate-700">
                        {item.unit || 'gói'}
                      </div>
                      <div className="col-span-2 text-center font-semibold text-slate-700">
                        {tonTruoc}
                      </div>
                      <div className="col-span-1 text-center font-bold text-slate-900">
                        {item.quantity}
                      </div>
                      <div className="col-span-2 text-right font-medium text-slate-700">
                        {formatVND(costPrice)}
                      </div>
                      <div className="col-span-2 text-right font-bold text-slate-900">
                        {formatVND(itemTotal)}
                      </div>
                      <div className="col-span-1 text-center font-bold text-emerald-600 text-sm">
                        {tonSau}
                      </div>
                    </div>

                    <div className="px-4 space-y-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 mb-1">Lý do</h4>
                        <p className="text-sm text-slate-600">{itemReason}</p>
                      </div>

                      {freshSlip.proof_image_url && (
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 mb-1.5">Minh chứng</h4>
                          <div className="flex items-center justify-between p-3 rounded-xl bg-sky-50 border border-sky-100">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-sky-100 flex items-center justify-center shrink-0">
                                <Paperclip className="w-4 h-4 text-sky-700" />
                              </div>
                              <span className="text-xs font-semibold text-slate-700 truncate">
                                {fileName}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => freshSlip.proof_image_url && setPreviewImageUrl(freshSlip.proof_image_url)}
                              className="text-xs font-bold text-[var(--color-primary)] hover:underline shrink-0 ml-3"
                            >
                              Xem minh chứng
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CỘT PHẢI (4 CỘT): THÔNG TIN PHIẾU HỦY & XÁC NHẬN (Mục 9, 10 & 14) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h3 className="text-base font-bold text-[var(--color-primary)]">Thông tin phiếu hủy</h3>
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold text-[var(--color-primary)]">
                  {freshSlip.code}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full ${
                    isApproved
                      ? 'bg-emerald-50 text-emerald-700'
                      : freshSlip.status === 'rejected'
                      ? 'bg-red-50 text-red-700'
                      : 'bg-blue-50 text-blue-700'
                  }`}
                >
                  • {isApproved ? 'Đã duyệt' : freshSlip.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}
                </span>
              </div>
              <div className="space-y-1 text-sm text-slate-600">
                <p className="font-bold text-slate-900">{freshSlip.creator_name}</p>
                <p>Ngày lập: {formatDateTimeWithDot(freshSlip.slip_date)}</p>
                {isApproved && (
                  <>
                    <hr className="my-3 border-slate-200" />
                    <p className="font-bold text-slate-900">
                      Người duyệt: {freshSlip.approved_by || 'Chủ cửa hàng'}
                    </p>
                    <p>{formatDateTimeWithDot(freshSlip.approved_at || freshSlip.slip_date)}</p>
                  </>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <h3 className="text-base font-bold text-[var(--color-primary)]">Xác nhận</h3>

              <div className="bg-highlight rounded-xl border border-[var(--border)] p-4 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Tổng giá trị</span>
                <span className="text-2xl font-black text-slate-900">
                  {formatVND(totalSlipValue)}
                </span>
              </div>

              {/* Hàng nút xác nhận theo mục 10 & 14 */}
              {isOwner && isPending ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('list')}
                    className="py-2.5 px-4 bg-white border border-[var(--color-primary)] hover:bg-blue-50 text-[var(--color-primary)] font-bold rounded-lg text-sm transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => setApproveSlipId(freshSlip.id)}
                    className="flex-1 py-2.5 bg-[#007a4d] hover:bg-[#006640] text-white font-bold rounded-lg text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    Duyệt phiếu hủy
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="w-full py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-bold rounded-lg text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Về danh sách
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Modal duyệt theo mục 11 */}
        <ConfirmModal
          isOpen={!!approveSlipId}
          onClose={() => setApproveSlipId(null)}
          onConfirm={() => approveSlipId && approveMutation.mutate(approveSlipId)}
          title="Xác nhận duyệt phiếu hủy hàng?"
          message="Số lượng sản phẩm trong phiếu sẽ bị trừ khỏi tồn kho ngay lập tức và tính vào tổn thất kinh doanh. Bạn có chắc chắn không?"
          cancelText="Hủy bỏ"
          confirmText="Duyệt & Trừ kho"
          type="success"
          isLoading={approveMutation.isPending}
        />

        {/* Modal từ chối */}
        <ConfirmModal
          isOpen={!!rejectSlipId}
          onClose={() => setRejectSlipId(null)}
          onConfirm={() => rejectSlipId && rejectMutation.mutate(rejectSlipId)}
          title="Xác nhận từ chối phiếu hủy?"
          message="Phiếu hủy sẽ chuyển sang trạng thái Từ chối và số lượng tồn kho không bị thay đổi."
          confirmText="Từ chối phiếu"
          type="danger"
          isLoading={rejectMutation.isPending}
        />
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // MÀN HÌNH DANH SÁCH PHIẾU HỦY (Figma UC 9)
  // --------------------------------------------------------------------------
  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header theo mục 2 */}
      <div className="space-y-3">
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Danh sách phiếu hủy</h1>
        <div>
          <button
            onClick={() => {
              setCreateItems([]);
              setFormError('');
              setMode('create');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-medium rounded-lg text-sm shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tạo phiếu hủy hàng
          </button>
        </div>
      </div>

      {isLoading && <LoadingSpinner message="Đang tải danh sách phiếu hủy..." />}
      {isError && (
        <ErrorState
          title="Không tải được phiếu hủy"
          message={(error as Error)?.message}
          onRetry={refetch}
        />
      )}

      {!isLoading && !isError && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-5 space-y-4">
          {/* Ô tìm kiếm */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã phiếu"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          {/* Các tab lọc trạng thái */}
          <div className="flex gap-2">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === 'all'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Tất cả ({slips.length})
            </button>
            <button
              onClick={() => setStatusFilter('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === 'pending'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Chờ duyệt ({pendingCount})
            </button>
            <button
              onClick={() => setStatusFilter('approved')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === 'approved'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Đã duyệt ({approvedCount})
            </button>
          </div>

          {/* Bảng danh sách phiếu hủy theo Figma UC 9 */}
          {filteredSlips.length === 0 ? (
            <EmptyState
              title="Không có phiếu hủy nào"
              description="Chưa có phiếu hủy nào phù hợp với bộ lọc."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Mã phiếu</th>
                    <th className="py-3 px-4 font-semibold">Ngày lập</th>
                    <th className="py-3 px-4 font-semibold">Người lập</th>
                    <th className="py-3 px-4 font-semibold">Lý do hủy</th>
                    <th className="py-3 px-4 font-semibold text-right">Tổng giá trị</th>
                    <th className="py-3 px-4 font-semibold text-center">Trạng thái</th>
                    <th className="py-3 px-4 font-semibold text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSlips.map((s) => {
                    const isPending = s.status === 'pending';
                    const isApproved = s.status === 'approved';
                    const totalVal = s.items.reduce(
                      (sum, i) => sum + (i.total_value || (i.cost_price || 0) * i.quantity),
                      0
                    );

                    return (
                      <tr key={s.id} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4">
                          <button
                            onClick={() => {
                              setSelectedSlip(s);
                              setMode('detail');
                            }}
                            className="font-bold text-[var(--color-primary)] hover:underline text-sm"
                          >
                            {s.code}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 text-xs">
                          {formatDateTimeWithDot(s.slip_date)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{s.creator_name}</td>
                        <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                          {s.reason}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                          {formatVND(totalVal)}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                              isApproved
                                ? 'bg-emerald-50 text-emerald-700'
                                : s.status === 'rejected'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            • {isApproved ? 'Đã duyệt' : s.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-2.5 text-xs">
                            {isPending && (isOwner || s.creator_id === user?.id) && (
                              <>
                                <button
                                  onClick={() => handleOpenEdit(s)}
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-[var(--color-primary)] hover:underline"
                                >
                                  <Edit2 className="w-3.5 h-3.5" /> Sửa
                                </button>
                                <button
                                  onClick={() => setDeleteSlipId(s.id)}
                                  className="inline-flex items-center gap-1 text-danger hover:underline"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Xóa
                                </button>
                              </>
                            )}
                            {isOwner && isPending && (
                              <button
                                onClick={() => setApproveSlipId(s.id)}
                                className="inline-flex items-center gap-1 text-[var(--color-success)] hover:underline font-semibold"
                              >
                                <Check className="w-3.5 h-3.5" /> Duyệt
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {/* Modal duyệt theo mục 11 */}
      <ConfirmModal
        isOpen={!!approveSlipId}
        onClose={() => setApproveSlipId(null)}
        onConfirm={() => approveSlipId && approveMutation.mutate(approveSlipId)}
        title="Xác nhận duyệt phiếu hủy hàng?"
        message="Số lượng sản phẩm trong phiếu sẽ bị trừ khỏi tồn kho ngay lập tức và tính vào tổn thất kinh doanh. Bạn có chắc chắn không?"
        cancelText="Hủy bỏ"
        confirmText="Duyệt & Trừ kho"
        type="success"
        isLoading={approveMutation.isPending}
      />

      {/* Modal xóa phiếu hủy theo mục 15 */}
      {deleteSlipId && slipToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setDeleteSlipId(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-4">
              Bạn chắc chắn muốn xóa phiếu hủy hàng?
            </h3>
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-1 mb-6 text-left">
              <p className="text-sm font-bold text-[var(--color-primary)]">
                {slipToDelete.code} · <span className="font-semibold text-blue-600">Chờ duyệt</span>
              </p>
              <p className="text-xs text-slate-500">
                {slipToDelete.creator_name} · {formatDate(slipToDelete.slip_date)}
              </p>
              <p className="text-base font-bold text-slate-900 pt-1">
                {formatVND(
                  slipToDelete.items.reduce(
                    (sum, i) => sum + (i.total_value || (i.cost_price || 0) * i.quantity),
                    0
                  )
                )}
              </p>
            </div>
            <div className="flex gap-3 w-full">
              <button
                type="button"
                onClick={() => setDeleteSlipId(null)}
                disabled={deleteMutation.isPending}
                className="flex-1 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-sm transition-colors"
              >
                Không đồng ý
              </button>
              <button
                type="button"
                onClick={() => deleteSlipId && deleteMutation.mutate(deleteSlipId)}
                disabled={deleteMutation.isPending}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-sm transition-colors disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Đang xóa...' : 'Đồng ý'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xem ảnh minh chứng phóng to */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl max-h-[90vh] overflow-hidden p-4 flex flex-col items-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewImageUrl}
              alt="Minh chứng"
              className="max-h-[75vh] w-auto object-contain rounded-lg"
            />
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="mt-3 px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
