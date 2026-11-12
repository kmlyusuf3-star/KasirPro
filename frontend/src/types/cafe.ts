export type OrderStatus = 'NEW' | 'WAITING_PAYMENT' | 'WAITING' | 'IN_PROGRESS' | 'READY' | 'SERVED' | 'PAID' | 'CANCELLED';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type ItemStatus = 'WAITING' | 'MAKING' | 'READY' | 'SERVED' | 'CANCELLED';
export type Station = 'BAR' | 'KITCHEN';

export interface Category {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface MenuItem {
  id: number;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  station: Station;
  categoryId: number;
  category?: Category;
  isBundle: boolean;
  stockQuantity: number | null;
  unitLabel: string;
  components?: { id: number; bundleMenuId: number; componentMenuId: number; quantity: number }[];
}

export interface OrderItem {
  id: number;
  menuItemId: number;
  menuName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  note: string | null;
  station: Station;
  status: ItemStatus;
}

export interface CafePayment {
  id: number;
  method: 'CASH' | 'QRIS' | 'DEBIT' | 'CREDIT' | 'E_WALLET';
  amount: number;
}

export interface CafeOrder {
  id: number;
  orderNumber: string;
  channel: 'DINE_IN' | 'TAKEAWAY';
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  customerName: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  priority: 'NORMAL' | 'URGENT';
  assignedBaristaId: number | null;
  assignedBaristaName: string | null;
  paymentProofUrl: string | null;
  paymentProofUploadedAt: string | null;
  note: string | null;
  subtotal: number;
  tax?: number;
  discount?: number;
  total: number;
  createdAt: string;
  items: OrderItem[];
  payments?: CafePayment[];
  statusHistory?: OrderStatusHistory[];
}

export interface OrderStatusHistory {
  id: number;
  orderId: number;
  status: string;
  actorName: string;
  note: string | null;
  createdAt: string;
}
