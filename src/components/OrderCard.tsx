import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Receipt,
  XCircle,
} from 'lucide-react';
import { DeliveryTracker } from './DeliveryTracker';
import { ORDER_STEPS, type Order } from '../types';

interface OrderCardProps {
  order: Order;
  staffView?: boolean;
  onAdvance?: (orderId: string) => void;
  onPayWithGCash?: (order: Order) => void;
  onVerifyGCash?: (orderId: string, decision: 'approve' | 'reject') => void;
  onViewReceipt?: (order: Order) => void;
}

export const OrderCard: React.FC<OrderCardProps> = ({
  order,
  staffView = false,
  onAdvance,
  onPayWithGCash,
  onVerifyGCash,
  onViewReceipt,
}) => {
  const isPaid = order.paymentStatus === 'paid';
  const isAwaiting = order.paymentStatus === 'awaiting_verification';
  const isRejected = order.paymentStatus === 'rejected';
  const nextStepLabel = order.s < 3 ? ORDER_STEPS[order.s + 1] : null;

  return (
    <article className="rounded-2xl border border-[#DCE8F5] bg-white p-5 transition-shadow hover:shadow-sm dark:border-[#1E4068] dark:bg-[#0B2240]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-mono font-bold text-[#071A33] dark:text-white">
              {order.id}
            </span>
            <span aria-hidden="true" className="text-[#9AB4D0]">·</span>
            <span className="font-semibold text-[#0066E6] dark:text-[#38BDF8]">
              {ORDER_STEPS[order.s]}
            </span>
            <span aria-hidden="true" className="text-[#9AB4D0]">·</span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                isPaid
                  ? 'text-[#0066E6] dark:text-[#38BDF8]'
                  : isRejected
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[#B45309] dark:text-[#FBBF24]'
              }`}
            >
              {isPaid ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Paid via GCash{order.verifiedBy ? ` (${order.verifiedBy})` : ''}
                </>
              ) : isAwaiting ? (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  GCash Submitted · Awaiting Verification
                </>
              ) : isRejected ? (
                <>
                  <AlertCircle className="h-3.5 w-3.5" />
                  GCash Ref Rejected · Retry Payment
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  Cash on Delivery (Unpaid)
                </>
              )}
            </span>
          </div>

          <p className="text-sm font-medium text-[#071A33] dark:text-[#E2F1FF]">
            {order.q} × {order.productName} —{' '}
            <span className="font-mono font-bold tabular-nums">
              ₱{order.totalAmount.toFixed(2)}
            </span>
          </p>

          <p className="text-xs text-[#4A6484] dark:text-[#93B4D9]">
            {order.a}
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">
              {new Date(order.t).toLocaleString()}
            </span>
            {staffView && (
              <>
                <span aria-hidden="true"> · </span>
                <span>Customer: {order.u}</span>
              </>
            )}
          </p>

          {order.gcashRef && (
            <p className="font-mono text-xs text-[#4A6484] dark:text-[#93B4D9]">
              GCash Ref:{' '}
              <span className="font-semibold text-[#071A33] dark:text-white">
                {order.gcashRef}
              </span>
              {order.gcashMobile && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>Sender: {order.gcashMobile}</span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {staffView && isAwaiting && onVerifyGCash && (
            <>
              <button
                type="button"
                onClick={() => onVerifyGCash(order.id, 'approve')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#007DFE] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0066D6] whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirm GCash Paid
              </button>
              <button
                type="button"
                onClick={() => onVerifyGCash(order.id, 'reject')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 whitespace-nowrap"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject Ref
              </button>
            </>
          )}

          {(order.paymentStatus === 'pending' || isRejected) && onPayWithGCash && (
            <button
              type="button"
              onClick={() => onPayWithGCash(order)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#007DFE] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0066D6] whitespace-nowrap"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Pay with GCash
            </button>
          )}

          {isPaid && onViewReceipt && (
            <button
              type="button"
              onClick={() => onViewReceipt(order)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8F5] bg-[#F8FBFF] px-3.5 py-2 text-xs font-semibold text-[#071A33] transition-colors hover:bg-[#EBF4FF] dark:border-[#1E4068] dark:bg-[#071A33] dark:text-white dark:hover:bg-[#133258] whitespace-nowrap"
            >
              <Receipt className="h-3.5 w-3.5" />
              GCash Receipt
            </button>
          )}

          {staffView && nextStepLabel && onAdvance && (
            <button
              type="button"
              onClick={() => onAdvance(order.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#071A33] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F315C] dark:bg-[#0066E6] dark:hover:bg-[#0052BA] whitespace-nowrap"
            >
              Mark: {nextStepLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <DeliveryTracker status={order.s} />
    </article>
  );
};
