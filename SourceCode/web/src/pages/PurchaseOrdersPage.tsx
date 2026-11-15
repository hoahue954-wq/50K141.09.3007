import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { Category, Product, PurchaseOrder } from '../types';
import { formatVND, formatDate, formatDateTime, formatDateTimeWithDot } from '../utils/format';
import {
  Search,
  Plus,
  Trash2,
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit2,
  Lock,
  Calendar,
  Info,
  Package,
  Clock,
  FileText,
  X,
  Barcode,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';

type PageMode = 'list' | 'create' | 'detail' | 'edit';

// ─── Stat Card ───────────────────────────────────────────────────────────────
const StatCard: React.FC<{
  label: string;
  value: number;
  icon: React.ReactNode;
  iconBg: string;
}> = ({ label, value, icon, iconBg }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center gap-4">
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>
      {icon}
    </div>
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-800 mt-0.5">{value}</p>
    </div>
  </div>
);

// ─── Toast: Đã thêm sản phẩm vào phiếu (Mục 5, img43.png) ────────────────────
const ProductAddedToast: React.FC<{
  productName: string;
  quantity: number;
  onClose: () => void;
}> = ({ productName, quantity, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed top-4 right-4 z-50 bg-white border border-[#28A745] rounded-xl shadow-lg p-3.5 flex items-center gap-3 min-w-[320px] max-w-md animate-in fade-in slide-in-from-top-2 duration-200">
      <div className="w-8 h-8 rounded-full bg-[#E6F4EA] text-[#28A745] flex items-center justify-center flex-shrink-0">
        <Check className="w-4 h-4 text-[#28A745] stroke-[2.5]" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-[#28A745] text-sm">Đã thêm sản phẩm vào phiếu</p>
        <p className="text-xs text-slate-500 mt-0.5 truncate">
          {productName} · Số lượng nhập: {quantity}
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-50 transition-colors ml-2"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

// ─── Modal: Thông báo lỗi khi không có sản phẩm (Mục 11, img54.png) ───────────
const EmptyErrorModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden transform transition-all p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-6">
          <h3 className="text-base font-bold text-slate-800">Thông báo lỗi</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full border-2 border-[#DC3545] flex items-center justify-center text-[#DC3545] mb-5">
            <X className="w-10 h-10 stroke-[2.5]" />
          </div>
          <p className="text-slate-800 text-sm font-medium mb-6">
            Không thể lưu phiếu nhập
          </p>
          <div className="w-full flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
            >
              Thử lại
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Modal: Lưu phiếu thành công (Mục 10, img55.png) ─────────────────────────
const SaveSuccessModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden transform transition-all p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-6">
          <h3 className="text-base font-bold text-slate-800">Thông báo thành công</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full border-2 border-[#28A745] flex items-center justify-center text-[#28A745] mb-5">
            <Check className="w-10 h-10 stroke-[2.5]" />
          </div>
          <p className="text-slate-800 text-sm font-medium mb-6">
            Lưu phiếu nhập thành công
          </p>
          <div className="w-full flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Modal: Kiểm tra và xác nhận lưu phiếu nhập (Mục 10, img44.png) ───────────
const ReviewSaveOrderModal: React.FC<{
  isOpen: boolean;
  isLoading: boolean;
  code: string;
  orderDate: string;
  creatorName: string;
  items: { product_barcode: string; product_name: string; quantity: number; cost_price: number }[];
  onClose: () => void;
  onConfirm: () => void;
}> = ({ isOpen, isLoading, code, orderDate, creatorName, items, onClose, onConfirm }) => {
  if (!isOpen) return null;
  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const totalAmount = items.reduce((s, i) => s + i.quantity * i.cost_price, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden transform transition-all">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="text-base sm:text-lg font-bold text-slate-800">Kiểm tra và xác nhận lưu phiếu nhập</h3>
          <p className="text-xs text-slate-500 mt-0.5">Vui lòng kiểm tra thông tin và sản phẩm trước khi lưu phiếu.</p>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Info row */}
          <div className="grid grid-cols-3 gap-4 text-xs">
            <div>
              <p className="text-slate-500">Mã phiếu nhập</p>
              <p className="font-bold text-slate-800 text-sm mt-0.5 font-mono">{code}</p>
            </div>
            <div>
              <p className="text-slate-500">Ngày nhập</p>
              <p className="font-bold text-slate-800 text-sm mt-0.5">{formatDate(orderDate)}</p>
            </div>
            <div>
              <p className="text-slate-500">Người lập phiếu</p>
              <p className="font-bold text-slate-800 text-sm mt-0.5">{creatorName}</p>
            </div>
          </div>

          {/* Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--color-primary-soft)] text-[#64748B]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Sản phẩm</th>
                  <th className="py-2.5 px-3 font-medium text-center">Số lượng</th>
                  <th className="py-2.5 px-3 font-medium text-right">Giá nhập (₫)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.product_barcode} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-800">{item.product_name}</p>
                      <p className="text-slate-400 font-mono text-[11px]">{item.product_barcode}</p>
                    </td>
                    <td className="py-2.5 px-3 text-center text-slate-700">{item.quantity}</td>
                    <td className="py-2.5 px-3 text-right text-slate-700">{item.cost_price.toLocaleString('vi-VN')}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-800">
                      {formatVND(item.quantity * item.cost_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-4 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {items.length} sản phẩm · Tổng số lượng: {totalQty}
              </span>
              <span className="text-base font-bold text-[var(--color-primary)]">
                {formatVND(totalAmount)}
              </span>
            </div>
          </div>

          {/* Info banner */}
          <div className="flex items-start gap-2 p-3 bg-[#EBF3FA] rounded-xl text-xs text-[#0056B3]">
            <Info className="w-4 h-4 flex-shrink-0 text-[#0056B3] mt-0.5" />
            <span>Lưu phiếu chỉ chuyển sang trạng thái “Đã lưu”, không thay đổi tồn kho. Phiếu sẽ được chủ cửa hàng kiểm tra và duyệt nhập kho.</span>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-[#0056B3] font-medium rounded-xl text-sm transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className="px-6 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-medium rounded-xl text-sm shadow-sm transition-colors disabled:opacity-50"
            >
              {isLoading ? 'Đang lưu...' : 'Xác nhận'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Modal: Tạo sản phẩm mới (Mục 4, img58.png) ──────────────────────────────
const CreateProductModal: React.FC<{
  isOpen: boolean;
  initialBarcode?: string;
  initialName?: string;
  categories: Category[];
  onClose: () => void;
  onSuccess: (newProduct: Product) => void;
}> = ({ isOpen, initialBarcode = '', initialName = '', categories, onClose, onSuccess }) => {
  const [barcode, setBarcode] = useState(initialBarcode);
  const [name, setName] = useState(initialName);
  const [unit, setUnit] = useState('Chai');
  const [sellingPrice, setSellingPrice] = useState(18000);
  const [categoryId, setCategoryId] = useState('');
  const [showNewCatInput, setShowNewCatInput] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (isOpen) {
      setBarcode(initialBarcode || `893${Date.now().toString().slice(-10)}`);
      setName(initialName || '');
      setUnit('Chai');
      setSellingPrice(18000);
      setCategoryId(categories[0]?.id || '');
      setErrorMsg('');
      setShowNewCatInput(false);
    }
  }, [isOpen, initialBarcode, initialName, categories]);

  if (!isOpen) return null;

  const handleCreateCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      const cat = await api.categories.create({ name: newCatName.trim() });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setCategoryId(cat.id);
      setNewCatName('');
      setShowNewCatInput(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi tạo danh mục');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{13}$/.test(barcode.trim())) {
      setErrorMsg('Mã vạch sản phẩm phải gồm đúng 13 chữ số.');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Tên sản phẩm không được để trống.');
      return;
    }
    if (!unit.trim()) {
      setErrorMsg('Đơn vị tính không được để trống.');
      return;
    }
    if (sellingPrice <= 0) {
      setErrorMsg('Giá bán phải lớn hơn 0.');
      return;
    }
    if (!categoryId) {
      setErrorMsg('Vui lòng chọn danh mục sản phẩm.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const created = await api.products.create({
        barcode: barcode.trim(),
        name: name.trim(),
        unit: unit.trim(),
        selling_price: sellingPrice,
        category_id: categoryId,
        category_name: categories.find((c) => c.id === categoryId)?.name,
        cost_price: 0,
        stock_quantity: 0,
        min_stock: 0,
      });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      onSuccess(created);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi tạo sản phẩm');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden transform transition-all p-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-800">Tạo sản phẩm mới</h3>
            <p className="text-xs text-slate-500 mt-0.5">Sản phẩm mới sẽ được thêm vào phiếu nhập hiện tại.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 text-red-600 text-xs rounded-xl border border-red-200 mb-4 font-medium">
            {errorMsg}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mã vạch *</label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value.replace(/\D/g, '').slice(0, 13))}
                placeholder="Nhập mã vạch 13 số"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[var(--color-primary)] font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tên sản phẩm *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Nước yến Sanest 190 ml"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Đơn vị tính *</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="VD: Chai, Gói, Lon"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Giá bán (₫) *</label>
              <input
                type="text"
                inputMode="numeric"
                value={sellingPrice === 0 ? '' : sellingPrice.toLocaleString('vi-VN')}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  setSellingPrice(val === '' ? 0 : parseInt(val, 10));
                }}
                placeholder="18.000"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Danh mục sản phẩm *</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[var(--color-primary)] bg-white text-slate-700"
            >
              <option value="">-- Chọn danh mục --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="mt-1">
              {!showNewCatInput ? (
                <button
                  type="button"
                  onClick={() => setShowNewCatInput(true)}
                  className="text-xs text-[var(--color-primary)] hover:underline font-medium"
                >
                  + Tạo danh mục mới
                </button>
              ) : (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Tên danh mục mới..."
                    className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-[var(--color-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateCategory}
                    className="px-3 py-1.5 bg-[var(--color-primary)] text-white text-xs font-medium rounded-lg"
                  >
                    Tạo
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewCatInput(false)}
                    className="px-2 py-1.5 text-xs text-slate-400 hover:text-slate-600"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Info note */}
          <div className="p-3 bg-[#EBF3FA] rounded-xl text-xs text-[#0056B3]">
            Chỉ chủ cửa hàng được tạo sản phẩm và danh mục mới. Thao tác này chưa cập nhật tồn kho.
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-[#0056B3] font-medium rounded-xl text-sm transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-medium rounded-xl text-sm shadow-sm transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Đang tạo...' : 'Tạo và thêm vào phiếu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── PurchaseOrderForm (Dùng chung Lập & Sửa phiếu nhập) ──────────────────────
const PurchaseOrderForm: React.FC<{
  mode: 'create' | 'edit';
  po?: PurchaseOrder;
  products: Product[];
  categories: Category[];
  user: { full_name: string };
  isOwner: boolean;
  onCancel: () => void;
  onSuccess: (po: PurchaseOrder) => void;
}> = ({ mode, po, products, categories, user, isOwner, onCancel, onSuccess }) => {
  const isEdit = mode === 'edit';
  const today = new Date().toISOString().split('T')[0];
  const [orderDate, setOrderDate] = useState(() => (isEdit && po?.order_date ? po.order_date.split('T')[0] : today));
  const [autoCode] = useState(() => (isEdit && po?.code ? po.code : `PHN${String(Date.now()).slice(-6)}`));
  const orderDateInputRef = useRef<HTMLInputElement>(null);
  const nameSearchContainerRef = useRef<HTMLDivElement>(null);

  const formattedOrderDate = useMemo(() => {
    if (!orderDate) return '';
    return formatDate(new Date(`${orderDate}T00:00:00`));
  }, [orderDate]);

  const [items, setItems] = useState<
    { product_barcode: string; product_name: string; category: string; quantity: number; cost_price: number; note: string }[]
  >(() => {
    if (isEdit && po) {
      return po.items.map((i) => ({
        product_barcode: i.product_barcode,
        product_name: i.product_name,
        category: products.find((p) => p.barcode === i.product_barcode)?.category_name || '',
        quantity: i.quantity,
        cost_price: i.cost_price,
        note: '',
      }));
    }
    return [];
  });

  const [nameQuery, setNameQuery] = useState('');
  const [barcodeQuery, setBarcodeQuery] = useState('');
  const [showNameDropdown, setShowNameDropdown] = useState(false);
  const [showEmptyErrorModal, setShowEmptyErrorModal] = useState(false);
  const [showEmptyBanner, setShowEmptyBanner] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showCreateProductModal, setShowCreateProductModal] = useState(false);
  const [addedToast, setAddedToast] = useState<{ productName: string; quantity: number } | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (nameSearchContainerRef.current && !nameSearchContainerRef.current.contains(e.target as Node)) {
        setShowNameDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const { showError, showToast } = useToast();
  const queryClient = useQueryClient();

  const filteredByName = products.filter((p) =>
    p.name.toLowerCase().includes(nameQuery.toLowerCase().trim())
  );

  const exactBarcodeProduct = products.find((p) => p.barcode === barcodeQuery.trim());

  const canAddProduct =
    Boolean(exactBarcodeProduct) ||
    (filteredByName.length === 1 && nameQuery.trim().length > 0);

  const hasSearch = nameQuery.trim().length > 0 || barcodeQuery.trim().length > 0;
  const hasMatches =
    (nameQuery.trim().length > 0 && filteredByName.length > 0) ||
    (barcodeQuery.trim().length > 0 && Boolean(exactBarcodeProduct));
  const isNotFound = hasSearch && !hasMatches;

  const handleAddProduct = (prod: Product, qty = 1, costPrice?: number) => {
    let finalQty = qty;
    setItems((prev) => {
      const existing = prev.find((i) => i.product_barcode === prod.barcode);
      if (existing) {
        finalQty = existing.quantity + qty;
        return prev.map((i) =>
          i.product_barcode === prod.barcode ? { ...i, quantity: finalQty } : i
        );
      }
      return [
        ...prev,
        {
          product_barcode: prod.barcode,
          product_name: prod.name,
          category: prod.category_name || categories.find((c) => c.id === prod.category_id)?.name || '',
          quantity: qty,
          cost_price: costPrice !== undefined ? costPrice : (prod.cost_price || 0),
          note: '',
        },
      ];
    });
    setAddedToast({ productName: prod.name, quantity: finalQty });
    setShowEmptyBanner(false);
  };

  const handleManualAdd = () => {
    if (exactBarcodeProduct) {
      handleAddProduct(exactBarcodeProduct);
      setBarcodeQuery('');
    } else if (filteredByName.length === 1 && nameQuery.trim().length > 0) {
      handleAddProduct(filteredByName[0]);
      setNameQuery('');
      setShowNameDropdown(false);
    }
  };

  const handleBarcodeSubmit = () => {
    if (exactBarcodeProduct) {
      handleAddProduct(exactBarcodeProduct);
      setBarcodeQuery('');
    }
  };

  const updateItem = (barcode: string, field: string, value: number | string) => {
    setItems((prev) =>
      prev.map((i) => (i.product_barcode === barcode ? { ...i, [field]: value } : i))
    );
  };

  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const totalAmount = items.reduce((s, i) => s + i.quantity * i.cost_price, 0);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (items.length === 0) throw new Error('Phiếu cần ít nhất 1 sản phẩm.');
      const invalid = items.find((i) => i.quantity <= 0 || i.cost_price <= 0);
      if (invalid) throw new Error(`Số lượng và giá nhập phải lớn hơn 0 (${invalid.product_name}).`);

      if (isEdit && po) {
        return api.purchaseOrders.update(po.id, {
          items: items.map((i) => ({
            product_barcode: i.product_barcode,
            product_name: i.product_name,
            quantity: i.quantity,
            cost_price: i.cost_price,
          })),
        });
      }
      return api.purchaseOrders.create({
        code: autoCode,
        order_date: orderDate,
        items: items.map((i) => ({
          product_barcode: i.product_barcode,
          product_name: i.product_name,
          quantity: i.quantity,
          cost_price: i.cost_price,
        })),
      });
    },
    onSuccess: (savedPo) => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setShowReviewModal(false);
      onSuccess(savedPo);
    },
    onError: (err: any) => {
      const isTimeoutOrNetwork =
        err?.name === 'AbortError' ||
        err?.message?.toLowerCase().includes('abort') ||
        err?.message?.toLowerCase().includes('timeout') ||
        err?.message?.toLowerCase().includes('failed to fetch') ||
        err?.message?.toLowerCase().includes('networkerror') ||
        (typeof navigator !== 'undefined' && !navigator.onLine);

      if (isTimeoutOrNetwork) {
        showToast(
          'Hệ thống đang xử lý phiếu nhập, có thể mất vài giây. Vui lòng không bấm lưu lại, hãy kiểm tra danh sách phiếu nhập sau ít phút.',
          'info'
        );
        queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
        onCancel();
      } else {
        showError(err.message);
      }
    },
  });

  const handleSaveClick = () => {
    if (items.length === 0) {
      setShowEmptyErrorModal(true);
      setShowEmptyBanner(true);
      return;
    }
    const hasInvalid = items.some((i) => i.quantity <= 0 || i.cost_price <= 0);
    if (hasInvalid) {
      return;
    }
    setShowReviewModal(true);
  };

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
      {/* Toast thêm sản phẩm (Mục 5, img43.png) */}
      {addedToast && (
        <ProductAddedToast
          productName={addedToast.productName}
          quantity={addedToast.quantity}
          onClose={() => setAddedToast(null)}
        />
      )}

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">
          {isEdit ? 'Sửa phiếu nhập hàng' : 'Lập phiếu nhập hàng'}
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {isEdit
            ? 'Chỉnh sửa thông tin sản phẩm trong phiếu nhập trước khi hoàn thành.'
            : 'Thêm sản phẩm và lưu phiếu để chủ cửa hàng kiểm tra, duyệt nhập kho.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {/* Left: Search + Product Table */}
        <div className="order-2 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 overflow-visible">
            {/* 1. Thanh tìm kiếm 3 phần (Mục 1, img32.png) */}
            <div className="p-4 border-b border-slate-100">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Ô tìm theo tên sản phẩm */}
                <div ref={nameSearchContainerRef} className="relative flex-[1.6] min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Tìm theo tên sản phẩm..."
                    value={nameQuery}
                    onChange={(e) => {
                      setNameQuery(e.target.value);
                      setShowNameDropdown(e.target.value.trim().length > 0);
                    }}
                    onFocus={() => {
                      if (nameQuery.trim().length > 0) setShowNameDropdown(true);
                    }}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)] placeholder:text-[#94A3B8]"
                  />

                  {/* 2. Floating Dropdown (Mục 2, img34.png) */}
                  {showNameDropdown && filteredByName.length > 0 && (
                    <div className="absolute top-full left-0 z-30 w-full sm:w-[500px] lg:w-[540px] bg-white border border-slate-200 rounded-xl shadow-xl mt-1 overflow-hidden animate-in fade-in zoom-in-95">
                      <div className="bg-[#F8FAFC] px-4 py-2 text-xs text-[#64748B] font-medium border-b border-slate-100">
                        Kết quả tìm kiếm ({filteredByName.length})
                      </div>
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {filteredByName.slice(0, 10).map((p) => {
                          const catName = p.category_name || categories.find((c) => c.id === p.category_id)?.name || 'Khác';
                          const unitName = p.unit || 'Cái';
                          return (
                            <div
                              key={p.barcode}
                              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                            >
                              <div>
                                <p className="font-bold text-slate-800 text-sm">{p.name}</p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {p.barcode} · {catName} · {unitName}
                                </p>
                                <p className="text-xs text-slate-400 mt-0.5">Sản phẩm có sẵn trong hệ thống</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  handleAddProduct(p);
                                  setNameQuery('');
                                  setShowNameDropdown(false);
                                }}
                                className="px-5 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shadow-xs"
                              >
                                Chọn sản phẩm
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      <div className="px-4 py-2.5 text-xs text-slate-400 bg-white border-t border-slate-100">
                        Chọn sản phẩm có sẵn để thêm vào phiếu nhập.
                      </div>
                    </div>
                  )}
                </div>

                {/* Ô Quét hoặc nhập mã vạch */}
                <div className="relative flex-1 min-w-0">
                  <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Quét hoặc nhập mã vạch"
                    value={barcodeQuery}
                    onChange={(e) => setBarcodeQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleBarcodeSubmit();
                      }
                    }}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)] placeholder:text-[#94A3B8]"
                  />
                </div>

                {/* Nút + Thêm sản phẩm */}
                <button
                  type="button"
                  onClick={handleManualAdd}
                  disabled={!canAddProduct}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shadow-xs ${
                    canAddProduct
                      ? 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  Thêm sản phẩm
                </button>

                {/* Nút + Tạo sản phẩm mới (Mục 3, 4, img57.png) */}
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setShowCreateProductModal(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-[#0056B3] font-medium rounded-lg text-sm shadow-xs transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 text-[#0056B3]" />
                    Tạo sản phẩm mới
                  </button>
                )}
              </div>
            </div>

            {/* Table (Mục 6, 7, 12, img50.png, img52.png) */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--color-primary-soft)] text-[#64748B] text-xs">
                  <tr>
                    <th className="py-3 px-4 font-medium">Mã vạch</th>
                    <th className="py-3 px-4 font-medium">Tên sản phẩm</th>
                    <th className="py-3 px-4 font-medium">Danh mục</th>
                    <th className="py-3 px-4 font-medium text-center">Số lượng nhập</th>
                    <th className="py-3 px-4 font-medium text-right">Giá nhập (₫)</th>
                    <th className="py-3 px-4 font-medium text-right">Thành tiền</th>
                    <th className="py-3 px-4 font-medium">Ghi chú</th>
                    <th className="py-3 px-4 font-medium text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const isQtyInvalid = item.quantity <= 0;
                    const isPriceInvalid = item.cost_price <= 0;
                    return (
                      <tr key={item.product_barcode} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4 text-slate-500 text-xs font-mono">{item.product_barcode}</td>
                        <td className="py-3 px-4 font-bold text-slate-800">{item.product_name}</td>
                        <td className="py-3 px-4 text-slate-500 text-xs">{item.category || '—'}</td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex flex-col items-center">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={item.quantity === 0 ? '' : item.quantity}
                              onChange={(e) => {
                                const val = e.target.value.replace(/\D/g, '');
                                updateItem(item.product_barcode, 'quantity', val === '' ? 0 : parseInt(val, 10));
                              }}
                              className={`w-20 text-center rounded-lg px-2 py-1.5 text-sm font-semibold focus:outline-none transition-colors ${
                                isQtyInvalid
                                  ? 'border border-[#DC3545] bg-[#FDECEC] text-[#DC3545]'
                                  : 'border border-slate-200 bg-white text-slate-800 focus:border-[var(--color-primary)]'
                              }`}
                            />
                            {isQtyInvalid && (
                              <span className="text-[11px] text-[#DC3545] mt-1 text-center whitespace-nowrap">
                                Số lượng phải lớn hơn 0
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex flex-col items-end">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={item.cost_price === 0 ? '' : item.cost_price.toLocaleString('vi-VN')}
                              onChange={(e) => {
                                const val = e.target.value.replace(/\D/g, '');
                                updateItem(item.product_barcode, 'cost_price', val === '' ? 0 : parseInt(val, 10));
                              }}
                              className={`w-28 text-right rounded-lg px-2 py-1.5 text-sm focus:outline-none transition-colors ${
                                isPriceInvalid
                                  ? 'border border-[#DC3545] bg-[#FDECEC] text-[#DC3545]'
                                  : 'border border-slate-200 bg-white text-slate-800 focus:border-[var(--color-primary)]'
                              }`}
                            />
                            {isPriceInvalid && (
                              <span className="text-[11px] text-[#DC3545] mt-1 text-right whitespace-nowrap">
                                Đơn giá phải lớn hơn 0
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-slate-700">
                          {formatVND(item.quantity * item.cost_price)}
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={item.note}
                            onChange={(e) => updateItem(item.product_barcode, 'note', e.target.value)}
                            placeholder="Ghi chú..."
                            className="w-36 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-[var(--color-primary)] bg-white"
                          />
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((i) => i.product_barcode !== item.product_barcode))}
                            className="p-1.5 text-slate-400 hover:text-danger rounded-lg transition-colors"
                            title="Xóa"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 text-sm">
                        Chưa có sản phẩm nào. Tìm kiếm hoặc quét mã vạch để thêm.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Dòng tổng trên cùng một hàng (Mục 8, img36.png) */}
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-between bg-white">
              <span className="text-xs sm:text-sm text-slate-500">
                {items.length} sản phẩm · Tổng số lượng: {totalQty}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-600">Tổng tiền hàng</span>
                <span className="text-xl sm:text-2xl font-bold text-[var(--color-primary)]">
                  {formatVND(totalAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Dải cảnh báo sản phẩm chưa có trong hệ thống (Mục 3, img48.png) */}
          {isNotFound && (
            <div className="flex items-center gap-2 p-3.5 bg-[#FFF3CD] rounded-xl text-xs sm:text-sm text-[#92400E]">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-[#D97706]" />
              <span>Sản phẩm chưa có trong hệ thống, vui lòng báo chủ cửa hàng tạo sản phẩm mới</span>
            </div>
          )}

          {/* Dải đỏ nhạt khi bấm Lưu phiếu mà chưa có sản phẩm (Mục 11, img54.png) */}
          {showEmptyBanner && items.length === 0 ? (
            <div className="flex items-center gap-2 p-3.5 bg-[#FDECEC] rounded-xl text-xs sm:text-sm text-[#DC3545]">
              <Info className="w-4 h-4 flex-shrink-0 text-[#DC3545]" />
              <span>Phiếu nhập phải có ít nhất một sản phẩm.</span>
            </div>
          ) : (
            /* Dải thông tin nền xanh nhạt (Mục 8, img36.png) */
            <div className="flex items-center gap-2 p-3.5 bg-[#EBF3FA] rounded-xl text-xs sm:text-sm text-[#0056B3]">
              <Info className="w-4 h-4 flex-shrink-0 text-[#0056B3]" />
              <span>Lưu phiếu chỉ ghi nhận trạng thái “Đã lưu”, chưa cập nhật tồn kho. Chủ cửa hàng sẽ kiểm tra và hoàn thành phiếu.</span>
            </div>
          )}
        </div>

        {/* Thông tin phiếu card */}
        <div className="order-1 bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4">Thông tin phiếu nhập</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                {isEdit ? 'Mã phiếu nhập' : 'Mã phiếu nhập · Tự động'}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={autoCode}
                  readOnly
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600 pr-8 font-mono"
                />
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Ngày nhập</label>
              <div className="relative">
                <input
                  type="text"
                  readOnly
                  value={formattedOrderDate}
                  onClick={() => orderDateInputRef.current?.showPicker?.() || orderDateInputRef.current?.focus()}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)] pr-8 bg-white text-slate-700 cursor-pointer"
                />
                <input
                  ref={orderDateInputRef}
                  type="date"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer pointer-events-none"
                  tabIndex={-1}
                />
                <Calendar
                  onClick={() => orderDateInputRef.current?.showPicker?.() || orderDateInputRef.current?.focus()}
                  className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3 pointer-events-none cursor-pointer"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                {isEdit ? 'Người lập' : 'Người lập phiếu'}
              </label>
              <input
                type="text"
                value={isEdit && po ? po.creator_name : user.full_name}
                readOnly
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600"
              />
            </div>
          </div>
        </div>

        {/* Action buttons (Mục 9, img38.png) */}
        <div className="order-3 flex items-center justify-between pt-2 flex-wrap gap-4">
          <p className="text-xs text-slate-500">
            Phiếu cần ít nhất 1 sản phẩm. Số lượng và giá nhập phải lớn hơn 0.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-6 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-[#0056B3] font-medium rounded-lg text-sm transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSaveClick}
              disabled={saveMutation.isPending}
              className="flex items-center justify-center gap-2 px-6 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-medium rounded-lg text-sm shadow-sm transition-colors disabled:opacity-50"
            >
              <Check className="w-4 h-4 text-white stroke-[2.5]" />
              {saveMutation.isPending ? 'Đang lưu...' : 'Lưu phiếu'}
            </button>
          </div>
        </div>
      </div>

      {/* Modal xác nhận lưu phiếu (Mục 10, img44.png) */}
      <ReviewSaveOrderModal
        isOpen={showReviewModal}
        isLoading={saveMutation.isPending}
        code={autoCode}
        orderDate={orderDate}
        creatorName={isEdit && po ? po.creator_name : user.full_name}
        items={items}
        onClose={() => setShowReviewModal(false)}
        onConfirm={() => saveMutation.mutate()}
      />

      {/* Modal lỗi chưa có sản phẩm (Mục 11, img54.png) */}
      <EmptyErrorModal
        isOpen={showEmptyErrorModal}
        onClose={() => setShowEmptyErrorModal(false)}
      />

      {/* Modal tạo sản phẩm mới (Mục 4, img58.png) */}
      <CreateProductModal
        isOpen={showCreateProductModal}
        initialBarcode={barcodeQuery}
        initialName={nameQuery}
        categories={categories}
        onClose={() => setShowCreateProductModal(false)}
        onSuccess={(newProduct) => {
          handleAddProduct(newProduct);
          setShowCreateProductModal(false);
          setNameQuery('');
          setBarcodeQuery('');
        }}
      />
    </div>
  );
};

// ─── Complete & Success Modals ──────────────────────────────────────────────
const CompleteOrderModal: React.FC<{
  isOpen: boolean;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ isOpen, isLoading, onClose, onConfirm }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden transform transition-all">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="text-base sm:text-lg font-bold text-slate-800">Xác nhận hoàn thành phiếu nhập?</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {/* Body */}
        <div className="p-6 flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-full flex items-center justify-center text-[#0056B3] mb-4">
            <CheckCircle2 className="w-14 h-14 text-[#0056B3]" />
          </div>
          <p className="text-slate-600 text-sm leading-relaxed mb-6">
            Hệ thống sẽ tự động cộng số lượng hàng vào kho và cập nhật giá nhập mới nhất cho từng sản phẩm trong phiếu. Phiếu sau khi hoàn thành sẽ không thể chỉnh sửa.
          </p>
          <div className="flex items-center gap-3 w-full">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="flex-1 py-2.5 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-[#0056B3] font-bold rounded-xl text-sm transition-colors disabled:opacity-50"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className="flex-1 py-2.5 px-4 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-bold rounded-xl text-sm shadow-sm transition-colors disabled:opacity-50"
            >
              {isLoading ? 'Đang xử lý...' : 'Hoàn thành & Cộng kho'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SuccessOrderModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden transform transition-all p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-6">
          <h3 className="text-base font-bold text-slate-800">Thông báo thành công</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full border-2 border-[#28A745] flex items-center justify-center text-[#28A745] mb-5">
            <Check className="w-10 h-10 stroke-[2.5]" />
          </div>
          <p className="text-slate-800 text-sm font-medium mb-6">
            Hoàn thành phiếu nhập thành công
          </p>
          <div className="w-full flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── DetailView (Chi tiết phiếu nhập) ────────────────────────────────────────
const DetailView: React.FC<{
  po: PurchaseOrder;
  isOwner: boolean;
  isJustSaved?: boolean;
  onBack: () => void;
  onEdit: () => void;
  onComplete: () => void;
}> = ({ po, isOwner, isJustSaved = false, onBack, onEdit, onComplete }) => {
  const isCompleted = po.status === 'completed';
  const totalQty = po.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">
          {isJustSaved ? 'Phiếu nhập đã lưu' : 'Chi tiết phiếu nhập hàng'}
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {isJustSaved
            ? 'Phiếu đã được lưu; tồn kho chưa thay đổi.'
            : 'Kiểm tra hàng thực nhận trước khi hoàn thành phiếu nhập.'}
        </p>
      </div>

      {/* Info card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-800">Phiếu nhập {po.code}</h2>
          <span className="px-3 py-1 text-xs font-medium rounded-full bg-[#EBF3FA] text-[#0056B3]">
            {isCompleted ? 'Đã hoàn thành' : 'Đã lưu'}
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-[#94A3B8] text-xs">Ngày nhập</p>
            <p className="font-medium text-[13px] text-[#475569] mt-0.5">{formatDate(new Date(po.order_date))}</p>
          </div>
          <div>
            <p className="text-[#94A3B8] text-xs">Người lập</p>
            <p className="font-medium text-[13px] text-[#475569] mt-0.5">{po.creator_name}</p>
          </div>
          <div>
            <p className="text-[#94A3B8] text-xs">Thời gian lập</p>
            <p className="font-medium text-[13px] text-[#475569] mt-0.5">{formatDateTimeWithDot(po.created_at || po.order_date)}</p>
          </div>
          <div>
            <p className="text-[#94A3B8] text-xs">Trạng thái kho</p>
            <p className="font-medium text-[13px] text-[#475569] mt-0.5">
              {isCompleted ? 'Đã cập nhật tồn kho' : 'Chưa cập nhật tồn kho'}
            </p>
          </div>
        </div>
      </div>

      {/* Product table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-800">Danh sách sản phẩm</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="ui-table w-full text-sm text-left">
            <thead className="bg-[var(--color-primary-soft)] text-slate-500 text-xs">
              <tr>
                <th className="py-3 px-4 font-medium">Mã vạch</th>
                <th className="py-3 px-4 font-medium">Tên sản phẩm</th>
                <th className="py-3 px-4 font-medium">Danh mục</th>
                <th className="py-3 px-4 font-medium text-center">Số lượng nhập</th>
                <th className="py-3 px-4 font-medium text-right">Giá nhập (đ)</th>
                <th className="py-3 px-4 font-medium text-right">Thành tiền</th>
                <th className="py-3 px-4 font-medium">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {po.items.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50">
                  <td className="py-3 px-4 text-slate-500 text-xs font-mono">{item.product_barcode}</td>
                  <td className="py-3 px-4 font-semibold text-slate-800">{item.product_name}</td>
                  <td className="py-3 px-4 text-slate-500 text-xs">—</td>
                  <td className="py-3 px-4 text-center font-semibold">{item.quantity}</td>
                  <td className="py-3 px-4 text-right text-slate-600">{item.cost_price.toLocaleString('vi-VN')}</td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-700">
                    {formatVND(item.quantity * item.cost_price)}
                  </td>
                  <td className="py-3 px-4 text-slate-500 text-xs">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
          <span className="text-sm text-slate-500">
            {po.items.length} sản phẩm · Tổng số lượng: {totalQty}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-600">Tổng tiền hàng</span>
            <span className="text-xl font-bold text-[var(--color-primary)]">{formatVND(po.total_amount)}</span>
          </div>
        </div>
      </div>

      {/* Banner / Info note */}
      {isJustSaved ? (
        <div className="flex items-start gap-2.5 p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 text-sm text-emerald-800">
          <CheckCircle2 className="w-5 h-5 mt-0.5 flex-shrink-0 text-[#28A745]" />
          <span>Phiếu đã được lưu với trạng thái “Đã lưu”. Tồn kho chỉ thay đổi khi chủ cửa hàng hoàn thành phiếu.</span>
        </div>
      ) : (
        <div className="flex items-start gap-2 p-3 bg-primary-soft rounded-xl border border-primary-soft text-sm text-primary">
          <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>
            Chỉ chủ cửa hàng được sửa và hoàn thành phiếu. Phiếu sau khi hoàn thành sẽ không thể chỉnh sửa.
          </span>
        </div>
      )}

      {/* Action bar */}
      <div className="flex items-center gap-3 pt-2 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-[#0056B3] font-medium rounded-lg text-sm transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#0056B3]" /> Về danh sách
        </button>
        {isJustSaved ? (
          <p className="text-xs text-slate-500">Phiếu đã lưu. Tồn kho chưa thay đổi.</p>
        ) : (
          <>
            <p className="text-xs text-slate-500 flex-1 hidden md:block">Đối chiếu hàng thực nhận trước khi duyệt.</p>
            {isOwner && !isCompleted && (
              <>
                <button
                  type="button"
                  onClick={onEdit}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-[#0056B3] font-medium rounded-lg text-sm transition-colors"
                >
                  <Edit2 className="w-4 h-4 text-[#0056B3]" /> Sửa phiếu
                </button>
                <button
                  type="button"
                  onClick={onComplete}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-medium rounded-lg text-sm shadow-sm transition-colors"
                >
                  <Check className="w-4 h-4 text-white" /> Hoàn thành
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

// ─── Component chính ──────────────────────────────────────────────────────────
export const PurchaseOrdersPage: React.FC = () => {
  const [mode, setMode] = useState<PageMode>('list');
  const [selectedPo, setSelectedPo] = useState<PurchaseOrder | null>(null);
  const [completePoId, setCompletePoId] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isJustSaved, setIsJustSaved] = useState(false);
  const [showSavedSuccessModal, setShowSavedSuccessModal] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'saved' | 'completed'>('saved');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const PAGE_SIZE = 3;

  const { isOwner, user } = useAuth();
  const { showError } = useToast();
  const queryClient = useQueryClient();

  const { data: purchaseOrders = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: () => api.purchaseOrders.list(),
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: () => api.products.list(),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.categories.list(),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => api.purchaseOrders.complete(id),
    onSuccess: (po) => {
      setCompletePoId(null);
      setSelectedPo(po);
      setShowSuccessModal(true);
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-stats'] });
    },
    onError: (err: any) => showError(err.message),
  });

  const totalCount = purchaseOrders.length;
  const savedCount = purchaseOrders.filter((po) => po.status === 'saved').length;
  const completedCount = purchaseOrders.filter((po) => po.status === 'completed').length;

  const filtered = purchaseOrders.filter((po) => {
    const matchSearch =
      po.code.toLowerCase().includes(search.toLowerCase()) ||
      po.creator_name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || po.status === statusFilter;
    const matchDate = !dateFilter || po.order_date.startsWith(dateFilter);
    return matchSearch && matchStatus && matchDate;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Reset page when filters change
  const handleStatusFilter = (s: 'all' | 'saved' | 'completed') => {
    setStatusFilter(s);
    setCurrentPage(1);
  };

  // ── Mode: Create ────────────────────────────────────────────────────────────
  if (mode === 'create') {
    return (
      <PurchaseOrderForm
        mode="create"
        products={products}
        categories={categories}
        user={user || { full_name: 'Người dùng' }}
        isOwner={isOwner}
        onCancel={() => setMode('list')}
        onSuccess={(po) => {
          setSelectedPo(po);
          setIsJustSaved(true);
          setShowSavedSuccessModal(true);
          setMode('detail');
        }}
      />
    );
  }

  // ── Mode: Edit ──────────────────────────────────────────────────────────────
  if (mode === 'edit' && selectedPo) {
    return (
      <PurchaseOrderForm
        mode="edit"
        po={selectedPo}
        products={products}
        categories={categories}
        user={user || { full_name: 'Người dùng' }}
        isOwner={isOwner}
        onCancel={() => setMode('detail')}
        onSuccess={(po) => {
          setSelectedPo(po);
          setIsJustSaved(true);
          setShowSavedSuccessModal(true);
          setMode('detail');
        }}
      />
    );
  }

  // ── Mode: Detail ────────────────────────────────────────────────────────────
  if (mode === 'detail' && selectedPo) {
    const freshPo = purchaseOrders.find((p) => p.id === selectedPo.id) || selectedPo;
    return (
      <>
        <DetailView
          po={freshPo}
          isOwner={isOwner}
          isJustSaved={isJustSaved}
          onBack={() => {
            setIsJustSaved(false);
            setMode('list');
          }}
          onEdit={() => {
            setIsJustSaved(false);
            setMode('edit');
          }}
          onComplete={() => setCompletePoId(freshPo.id)}
        />
        <CompleteOrderModal
          isOpen={!!completePoId}
          isLoading={completeMutation.isPending}
          onClose={() => setCompletePoId(null)}
          onConfirm={() => completePoId && completeMutation.mutate(completePoId)}
        />
        <SuccessOrderModal
          isOpen={showSuccessModal}
          onClose={() => setShowSuccessModal(false)}
        />
        <SaveSuccessModal
          isOpen={showSavedSuccessModal}
          onClose={() => setShowSavedSuccessModal(false)}
        />
      </>
    );
  }

  // ── Mode: List ──────────────────────────────────────────────────────────────
  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Danh sách phiếu nhập hàng</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Theo dõi và quản lý toàn bộ phiếu nhập hàng của cửa hàng.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Tổng số phiếu nhập"
          value={totalCount}
          iconBg="bg-[#EBF3FA]"
          icon={<FileText className="w-6 h-6 text-[#0056B3]" />}
        />
        <StatCard
          label="Phiếu đã lưu"
          value={savedCount}
          iconBg="bg-[#FFF3CD]"
          icon={<Clock className="w-6 h-6 text-[#D97706]" />}
        />
        <StatCard
          label="Phiếu đã hoàn thành"
          value={completedCount}
          iconBg="bg-[#E6F4EA]"
          icon={<Check className="w-6 h-6 text-[#28A745]" />}
        />
      </div>

      {/* Loading / Error */}
      {isLoading && <LoadingSpinner message="Đang tải danh sách phiếu nhập..." />}
      {isError && (
        <ErrorState title="Không tải được phiếu nhập" message={(error as Error)?.message} onRetry={refetch} />
      )}

      {!isLoading && !isError && (
        purchaseOrders.length === 0 ? (
          <EmptyState
            title="Chưa có phiếu nhập hàng nào"
            description="Bấm Lập phiếu nhập hàng để ghi nhận hàng về kho."
            actionText="Lập phiếu ngay"
            onAction={() => setMode('create')}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {/* Filter row */}
            <div className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-[1.2fr_0.8fr_0.9fr_1fr] gap-3 items-center">
              {/* Search */}
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Tìm theo mã phiếu nhập..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)] placeholder:text-[#94A3B8]"
                />
              </div>

              {/* Status dropdown */}
              <div className="relative w-full">
                <select
                  value={statusFilter}
                  onChange={(e) => handleStatusFilter(e.target.value as 'all' | 'saved' | 'completed')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)] text-slate-700 bg-white"
                >
                  <option value="all">Tất cả</option>
                  <option value="saved">Đã lưu</option>
                  <option value="completed">Đã hoàn thành</option>
                </select>
              </div>

              {/* Date filter */}
              <div className="relative w-full">
                <input
                  type="text"
                  readOnly
                  placeholder="Ngày nhập"
                  value={dateFilter ? formatDate(new Date(`${dateFilter}T00:00:00`)) : ''}
                  onClick={() => dateInputRef.current?.showPicker?.() || dateInputRef.current?.focus()}
                  className="w-full pl-3 pr-9 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[var(--color-primary)] text-slate-700 bg-white cursor-pointer placeholder:text-[#94A3B8]"
                />
                <input
                  ref={dateInputRef}
                  type="date"
                  value={dateFilter}
                  onChange={(e) => { setDateFilter(e.target.value); setCurrentPage(1); }}
                  className="absolute inset-0 opacity-0 cursor-pointer pointer-events-none"
                  tabIndex={-1}
                />
                {dateFilter ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDateFilter('');
                      setCurrentPage(1);
                    }}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    title="Xóa lọc ngày"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                )}
              </div>

              {/* Create button */}
              <button
                type="button"
                onClick={() => setMode('create')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-medium rounded-lg text-sm shadow-sm whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Lập phiếu nhập
              </button>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--color-primary-soft)] text-slate-500 text-xs">
                  <tr>
                    <th className="py-3 px-4 font-medium">Mã phiếu nhập</th>
                    <th className="py-3 px-4 font-medium">Ngày nhập</th>
                    <th className="py-3 px-4 font-medium">Người lập phiếu</th>
                    <th className="py-3 px-4 font-medium text-center">Tổng số sản phẩm</th>
                    <th className="py-3 px-4 font-medium text-right">Tổng tiền hàng</th>
                    <th className="py-3 px-4 font-medium text-center">Trạng thái</th>
                    <th className="py-3 px-4 font-medium text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((po) => {
                    const isCompleted = po.status === 'completed';
                    return (
                      <tr key={po.id} className="hover:bg-slate-50/60">
                        {/* Mã phiếu - blue link */}
                        <td className="py-3.5 px-4">
                          <button
                            onClick={() => { setSelectedPo(po); setMode('detail'); }}
                            className="font-semibold text-[var(--color-primary)] hover:underline font-mono"
                          >
                            {po.code}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{formatDate(new Date(po.order_date))}</td>
                        <td className="py-3.5 px-4 text-slate-700">{po.creator_name}</td>
                        <td className="py-3.5 px-4 text-center font-normal text-[#475569]">{po.items.length}</td>
                        <td className="py-3.5 px-4 text-right font-normal text-[#475569]">
                          {formatVND(po.total_amount)}
                        </td>
                        {/* Status badge */}
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center text-xs font-medium px-3 py-1 rounded-full bg-[#EBF3FA] text-[#0056B3]">
                            {isCompleted ? 'Đã hoàn thành' : 'Đã lưu'}
                          </span>
                        </td>
                        {/* Thao tác */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => { setSelectedPo(po); setMode('detail'); }}
                              className="text-[#0056B3] hover:underline text-xs font-medium"
                            >
                              Xem chi tiết
                            </button>
                            {isOwner && !isCompleted && (
                              <>
                                <button
                                  onClick={() => { setSelectedPo(po); setMode('edit'); }}
                                  className="p-1 text-[#0056B3] hover:bg-[#EBF3FA] rounded transition-colors"
                                  title="Sửa phiếu"
                                >
                                  <Edit2 className="w-3.5 h-3.5 text-[#0056B3]" />
                                </button>
                                <button
                                  onClick={() => { setSelectedPo(po); setCompletePoId(po.id); }}
                                  className="p-1 text-[#0056B3] hover:bg-[#EBF3FA] rounded transition-colors"
                                  title="Hoàn thành"
                                >
                                  <Check className="w-3.5 h-3.5 text-[#0056B3]" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {paginated.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                        Không tìm thấy phiếu nhập nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {filtered.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
                <span className="text-sm text-slate-500" />
                <div className="flex items-center gap-4">
                  <span className="text-sm text-slate-500">
                    Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} trong {filtered.length} phiếu{' '}
                    {statusFilter === 'saved' ? 'đã lưu' : statusFilter === 'completed' ? 'đã hoàn thành' : ''}
                    &nbsp;&nbsp;Trang {currentPage}/{totalPages}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      ‹
                    </button>
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      ›
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* Complete & Success modals (from list view) */}
      <CompleteOrderModal
        isOpen={!!completePoId && mode === 'list'}
        isLoading={completeMutation.isPending}
        onClose={() => setCompletePoId(null)}
        onConfirm={() => completePoId && completeMutation.mutate(completePoId)}
      />
      <SuccessOrderModal
        isOpen={showSuccessModal && mode === 'list'}
        onClose={() => setShowSuccessModal(false)}
      />
    </div>
  );
};
