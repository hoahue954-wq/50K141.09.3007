import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { formatVND, formatDateTimeWithDot } from '../utils/format';
import { Check, ArrowLeft, Paperclip, AlertCircle, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorState } from '../components/common/ErrorState';

export const ApproveDisposalPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const {
    data: slip,
    isLoading: isSlipLoading,
    isError: isSlipError,
    error: slipError,
  } = useQuery({
    queryKey: ['disposal-slip', id],
    queryFn: () => api.disposalSlips.getById(id!),
    enabled: !!id,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: () => api.products.list(),
  });

  const approveMutation = useMutation({
    mutationFn: () => {
      if (!slip) throw new Error('Không tìm thấy phiếu hủy.');
      return api.disposalSlips.approve(slip.id);
    },
    onSuccess: () => {
      showSuccess('Đã duyệt phiếu hủy');
      queryClient.invalidateQueries({ queryKey: ['disposal-slips'] });
      queryClient.invalidateQueries({ queryKey: ['disposal-slip', id] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-stats'] });
      navigate('/disposals');
    },
    onError: (err: any) => {
      showError(err.message || 'Không thể duyệt phiếu hủy.');
    },
  });

  if (isSlipLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto flex items-center justify-center min-h-[400px]">
        <LoadingSpinner message="Đang tải thông tin phiếu hủy..." />
      </div>
    );
  }

  if (isSlipError || !slip) {
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <ErrorState
          title="Không tải được phiếu hủy"
          message={(slipError as any)?.message || 'Không tìm thấy phiếu hủy.'}
          onRetry={() => navigate('/disposals')}
        />
      </div>
    );
  }

  const isPending = slip.status === 'pending';
  const isApproved = slip.status === 'approved';
  const totalSlipValue = slip.items.reduce(
    (sum, item) => sum + (item.total_value || (item.cost_price || 0) * item.quantity),
    0
  );

  const reasons = (slip.reason || '').split(';').map((r) => r.trim()).filter(Boolean);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Tiêu đề trang theo Figma img04 */}
      <div>
        <h1 className="text-2xl font-bold text-[#0056B3]">
          Duyệt phiếu hủy
        </h1>
      </div>

      {!isPending && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-amber-800 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 text-amber-600" />
          <span>
            Phiếu hủy này đã ở trạng thái{' '}
            <strong>{isApproved ? 'Đã duyệt' : 'Từ chối'}</strong>. Chỉ phiếu ở trạng thái{' '}
            <strong>Chờ duyệt</strong> mới có thể duyệt.
          </span>
        </div>
      )}

      {/* Bố cục 2 cột theo Figma UC 9.4 (img04) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CỘT TRÁI (8 CỘT): THẺ SẢN PHẨM HỦY */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
          <h2 className="text-xl font-bold text-[#0056B3]">Sản phẩm hủy</h2>

          <div className="space-y-6">
            {/* Tiêu đề bảng sản phẩm hủy */}
            <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 grid grid-cols-12 gap-2 text-xs font-semibold text-slate-600 items-center">
              <div className="col-span-4">Tên sản phẩm / Mã SP</div>
              <div className="col-span-1 text-center">ĐVT</div>
              <div className="col-span-1 text-center">Tồn trước</div>
              <div className="col-span-1 text-center">SL hủy</div>
              <div className="col-span-2 text-right">Giá nhập</div>
              <div className="col-span-2 text-right">Giá trị hủy</div>
              <div className="col-span-1 text-center">Tồn sau</div>
            </div>

            {slip.items.map((item, idx) => {
              const currentProduct = products.find(
                (p) => p.barcode === item.product_barcode
              );
              const tonTruoc = isApproved
                ? (currentProduct
                    ? currentProduct.stock_quantity + item.quantity
                    : item.quantity)
                : (currentProduct
                    ? currentProduct.stock_quantity
                    : item.quantity);
              const tonSau = Math.max(0, tonTruoc - item.quantity);
              const costPrice = item.cost_price || 0;
              const itemTotal = item.total_value || costPrice * item.quantity;
              const itemReason = reasons[idx] || reasons[0] || slip.reason;
              const fileName = slip.proof_image_url
                ? slip.proof_image_url.startsWith('data:')
                  ? (idx === 0 ? 'het-han-sua.jpg' : 'vo-chai-hong.jpg')
                  : slip.proof_image_url.split('/').pop()?.split('?')[0] || 'minh-chung.jpg'
                : 'minh-chung.jpg';

              return (
                <div
                  key={idx}
                  className="border-b border-slate-200 pb-6 space-y-4 last:border-b-0 last:pb-0"
                >
                  <div className="grid grid-cols-12 gap-2 text-xs items-center px-4">
                    <div className="col-span-4">
                      <p className="font-bold text-slate-900 text-sm">{item.product_name}</p>
                      <p className="text-slate-400 text-xs">{item.product_barcode}</p>
                    </div>
                    <div className="col-span-1 text-center font-medium text-slate-700">
                      {item.unit || 'gói'}
                    </div>
                    <div className="col-span-1 text-center font-semibold text-slate-700">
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
                    <div className="col-span-1 text-center font-bold text-[#28A745] text-sm">
                      {tonSau}
                    </div>
                  </div>

                  <div className="px-4 space-y-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 mb-1">Lý do</h4>
                      <p className="text-sm text-slate-600">{itemReason}</p>
                    </div>

                    {slip.proof_image_url && (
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
                            onClick={() => slip.proof_image_url && setPreviewImageUrl(slip.proof_image_url)}
                            className="text-xs font-bold text-[#0056B3] hover:underline shrink-0 ml-3 cursor-pointer"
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

        {/* CỘT PHẢI (4 CỘT): THÔNG TIN PHIẾU HỦY & XÁC NHẬN */}
        <div className="lg:col-span-4 space-y-4">
          {/* Thẻ Thông tin phiếu hủy */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-[#0056B3]">Thông tin phiếu hủy</h3>
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold text-[#0056B3]">
                {slip.code}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full ${
                  isApproved
                    ? 'bg-emerald-50 text-emerald-700'
                    : slip.status === 'rejected'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                • {isApproved ? 'Đã duyệt' : slip.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}
              </span>
            </div>
            <div className="space-y-2 text-sm text-slate-600">
              <div>
                <p className="text-xs text-slate-500 font-medium">Nhân viên</p>
                <p className="font-bold text-slate-900">{slip.creator_name}</p>
              </div>
              <p>Ngày lập: {formatDateTimeWithDot(slip.slip_date)}</p>
              {isApproved && (
                <>
                  <hr className="my-3 border-slate-200" />
                  <p className="font-bold text-slate-900">
                    Người duyệt: {slip.approved_by || 'Chủ cửa hàng'}
                  </p>
                  <p>{formatDateTimeWithDot(slip.approved_at || slip.slip_date)}</p>
                </>
              )}
            </div>
          </div>

          {/* Thẻ Xác nhận */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-[#0056B3]">Xác nhận</h3>

            <div className="bg-[#FFF3CD] rounded-xl border border-amber-200/80 p-4 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Tổng giá trị</span>
              <span className="text-2xl font-black text-slate-900">
                {formatVND(totalSlipValue)}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/disposals')}
                className="py-2.5 px-5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-sm transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => approveMutation.mutate()}
                disabled={approveMutation.isPending || !isPending}
                className="flex-1 py-2.5 bg-[#28A745] hover:bg-[#218838] text-white font-bold rounded-lg text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {approveMutation.isPending ? 'Đang duyệt...' : 'Duyệt phiếu hủy'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal phóng to xem minh chứng ảnh */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="relative max-w-2xl max-h-[85vh] bg-white rounded-2xl overflow-hidden shadow-2xl p-4 flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="font-semibold text-slate-800 text-sm">Minh chứng phiếu hủy</span>
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 overflow-auto max-h-[70vh] flex items-center justify-center">
              <img
                src={previewImageUrl}
                alt="Minh chứng phiếu hủy"
                className="max-h-[65vh] max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
