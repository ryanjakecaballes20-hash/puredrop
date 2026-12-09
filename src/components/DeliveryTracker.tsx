import React from 'react';
import { Check, Package, Truck, Droplets } from 'lucide-react';
import { ORDER_STEPS, type OrderStatus } from '../types';

export const DeliveryTracker: React.FC<{ status: OrderStatus }> = ({ status }) => {
  const pct = (status / 3) * 100;
  const icons = [Droplets, Package, Truck, Check];

  return (
    <div className="mt-4 pt-3 border-t border-[#E6EFF8] dark:border-[#183860]">
      <div className="relative h-2 w-full rounded-full bg-[#E6EFF8] dark:bg-[#133054]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#0066E6] to-[#38BDF8] transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {ORDER_STEPS.map((label, idx) => {
          const Icon = icons[idx];
          const active = idx <= status;
          const current = idx === status;
          return (
            <div key={label} className="flex flex-col items-center text-center">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs transition-colors ${
                  current
                    ? 'border-[#0066E6] bg-[#0066E6] text-white dark:border-[#38BDF8] dark:bg-[#0066E6]'
                    : active
                      ? 'border-[#0066E6]/40 bg-[#EBF4FF] text-[#0066E6] dark:border-[#38BDF8]/40 dark:bg-[#0F315C] dark:text-[#7DD3FC]'
                      : 'border-[#DCE8F5] bg-white text-[#89A2BF] dark:border-[#1D4068] dark:bg-[#0B2240] dark:text-[#5B7A9E]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
              <span
                className={`mt-1.5 text-xs leading-tight ${
                  active
                    ? 'font-semibold text-[#071A33] dark:text-white'
                    : 'text-[#6A84A3] dark:text-[#7D9CC0]'
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
