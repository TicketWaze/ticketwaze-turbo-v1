"use client";
import { useOpenMethods } from "@/lib/useOpenMethods";
import { motion } from "framer-motion";
import {
  ArrowRight2,
  Card,
  InfoCircle,
  MoneyRecive,
  Warning2,
} from "iconsax-reactjs";
import Image from "next/image";
import { useTranslations } from "next-intl";
import moncash from "../moncash.svg";
import natcash from "@/assets/images/natcash.png";
import { PaymentType } from "../checkout.types";
import { NATCASH_ENABLED } from "@/lib/paymentMethods";

interface Props {
  delta: number;
  isFree: boolean;
  isGuest: boolean;
  paymentType: PaymentType;
  onSelectPayment: (type: PaymentType) => void;
  /**
   * The ticket is not refundable. This used to be said on the recap step; with
   * that step gone, choosing a method starts the payment, so it is said here,
   * before the buyer chooses.
   */
  nonRefundable?: boolean;
  /**
   * The discount-code and token controls, passed in rather than built here.
   *
   * They belong on this step — the buyer should reach the summary already
   * looking at the number they will be charged — but they own network state
   * and a balance fetch, which has no business inside a presentational step.
   * Absent on a free claim, where there is nothing to reduce.
   */
  reductions?: React.ReactNode;
}

export default function PaymentStep({
  delta,
  isFree,
  isGuest,
  paymentType,
  onSelectPayment,
  nonRefundable,
  reductions,
}: Props) {
  const t = useTranslations("Checkout");
  const open = useOpenMethods();

  const optionClass = (type: PaymentType) =>
    `flex items-center justify-between cursor-pointer p-[15px] rounded-[15px] border transition-all ease-in-out duration-300 ${
      paymentType === type
        ? "border-2 border-primary-500 bg-primary-50"
        : "border-neutral-100 hover:border-primary-500"
    }`;

  return (
    <motion.div
      initial={{ x: delta >= 0 ? "50%" : "-50%", opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.3, ease: "easeInOut" }}
      className="flex flex-col gap-8 lg:h-full lg:min-h-0 lg:overflow-y-auto"
    >
      <div className="flex flex-col gap-4">
        {isFree ? (
          <div className="flex flex-col items-start gap-4 p-6 rounded-[15px] border border-neutral-100 text-[1.5rem] leading-12 text-neutral-700">
            <InfoCircle size="20" color="#E45B00" />
            {t("payment.nopayment")}
          </div>
        ) : (
          <>
            {nonRefundable && (
              <div className="flex items-start gap-3 text-[1.3rem] text-warning leading-7">
                <Warning2
                  size="16"
                  color="#ea961c"
                  variant="TwoTone"
                  className="mt-[0.2rem] shrink-0"
                />
                {t("ticket.ticketWarning")}
              </div>
            )}

            <button
              className={`${optionClass("moncash")} disabled:opacity-50 disabled:cursor-not-allowed`}
              disabled={!open.moncash}
              onClick={() => onSelectPayment("moncash")}
            >
              <div className="flex items-center gap-4">
                <Image src={moncash} alt="Logo of moncash" />
                <span className="font-semibold text-[1.6rem] leading-[2.2rem] text-deep-100">
                  {t("payment.moncash")}
                </span>
              </div>
              {open.moncash ? (
                <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
              ) : (
                <span className="text-[1.3rem] text-neutral-500">
                  {t("payment.paused")}
                </span>
              )}
            </button>

            {NATCASH_ENABLED && (
              <button
                className={`${optionClass("natcash")} disabled:opacity-50 disabled:cursor-not-allowed`}
                disabled={!open.natcash}
                onClick={() => onSelectPayment("natcash")}
              >
                <div className="flex items-center gap-4">
                  <Image
                    src={natcash}
                    alt="Logo of natcash"
                    width={20}
                    height={21}
                  />
                  <span className="font-semibold text-[1.6rem] leading-[2.2rem] text-deep-100">
                    {t("payment.natcash")}
                  </span>
                </div>
                {open.natcash ? (
                  <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
                ) : (
                  <span className="text-[1.3rem] text-neutral-500">
                    {t("payment.paused")}
                  </span>
                )}
              </button>
            )}

            <button
              className={optionClass("card")}
              onClick={() => onSelectPayment("card")}
            >
              <div className="flex items-center gap-4">
                <Card size="20" color="#0d0d0d" variant="Bulk" />
                <span className="font-semibold text-[1.6rem] leading-[2.2rem] text-deep-100">
                  {t("payment.card")}
                </span>
              </div>
              <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
            </button>

            {!isGuest && (
              <button
                className={optionClass("wallet")}
                onClick={() => onSelectPayment("wallet")}
              >
                <div className="flex items-center gap-4">
                  <MoneyRecive size="20" color="#0d0d0d" variant="Bulk" />
                  <span className="font-semibold text-[1.6rem] leading-[2.2rem] text-deep-100">
                    {t("payment.wallet")}
                  </span>
                </div>
                <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
              </button>
            )}

            {reductions}
          </>
        )}
      </div>
    </motion.div>
  );
}
