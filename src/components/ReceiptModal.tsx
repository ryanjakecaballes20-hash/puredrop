import React from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import type { Order } from '../types';

interface ReceiptModalProps {
  order: Order | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ order, onClose }) => {
  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041021]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#DCE8F5] bg-white shadow-2xl dark:border-[#1E4068] dark:bg-[#0B2240]">
        <div className="flex items-center justify-between bg-[#071A33] px-6 py-4 text-white">
          <div>
            <p className="text-xs text-[#7DD3FC]">Official E-Receipt</p>
            <h2 className="font-display text-base font-bold">Pure Drop × GCash</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="no-print inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E6F2FF] text-[#0066E6] dark:bg-[#0F315C] dark:text-[#38BDF8]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="mt-2.5 font-display text-lg font-bold text-[#071A33] dark:text-white">
              ₱{order.totalAmount.toFixed(2)} Paid Online
            </p>
            <p className="text-xs text-[#4A6484] dark:text-[#93B4D9]">
              Verified GCash transaction for Order {order.id}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE8F5] bg-[#F7FAFF] p-4 text-sm dark:border-[#1E4068] dark:bg-[#071A33]">
            <div className="flex justify-between py-1.5 border-b border-[#E6EFF8] dark:border-[#163459]">
              <span className="text-[#4A6484] dark:text-[#93B4D9]">GCash Ref No.</span>
              <span className="font-mono font-semibold text-[#0066E6] dark:text-[#38BDF8]">
                {order.gcashRef || 'Confirmed'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#E6EFF8] dark:border-[#163459]">
              <span className="text-[#4A6484] dark:text-[#93B4D9]">Item</span>
              <span className="font-medium text-[#071A33] dark:text-white">
                {order.q} × {order.productName}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#E6EFF8] dark:border-[#163459]">
              <span className="text-[#4A6484] dark:text-[#93B4D9]">Mobile</span>
              <span className="font-mono text-[#071A33] dark:text-white">
                {order.gcashMobile || 'Verified Account'}
              </span>
            </div>
            <div className="flex justify-between pt-1.5">
              <span className="text-[#4A6484] dark:text-[#93B4D9]">Timestamp</span>
              <span className="font-mono text-xs tabular-nums text-[#071A33] dark:text-white">
                {new Date(order.paidAt || order.t).toLocaleString()}
              </span>
            </div>
          </div>

          <div className="no-print flex gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#DCE8F5] px-4 py-2.5 text-sm font-semibold text-[#071A33] hover:bg-[#F0F6FF] dark:border-[#1E4068] dark:text-white dark:hover:bg-[#102A4A]"
            >
              <Printer className="h-4 w-4" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl bg-[#0066E6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0052BA]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
