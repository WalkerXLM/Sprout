import { PRICE_DECIMALS } from "sprout-growth";

const decimalString = (value: bigint, decimals: number) => {
  const digits = (value < 0n ? -value : value).toString().padStart(decimals + 1, "0");
  const cut = digits.length - decimals;
  return `${value < 0n ? "-" : ""}${digits.slice(0, cut)}.${digits.slice(cut)}`;
};

// A string keeps every digit of the bigint, which a number would not.
const format = (value: string, options: Intl.NumberFormatOptions, locale: string) =>
  new Intl.NumberFormat(locale, options)
    .format(value as Intl.StringNumericLiteral)
    .replace("-", "−");

/** Token amount in its smallest unit, such as 612000000n → "61,20". Rounds down. */
export const formatAmount = (value: bigint, decimals = 7, locale = "es-CL") =>
  format(
    decimalString(value, decimals),
    { minimumFractionDigits: 2, maximumFractionDigits: 2, roundingMode: "trunc" },
    locale,
  );

/** Price with sprout-growth's decimals, such as "0,1148". */
export const formatPrice = (price: bigint, locale = "es-CL") =>
  format(
    decimalString(price, PRICE_DECIMALS),
    { minimumFractionDigits: 4, maximumFractionDigits: 4 },
    locale,
  );

/**
 * Percent with an explicit sign, such as "+4,9 %". It is cut, not rounded, so 4.99 %
 * never reads as the 5 % that would be the next state.
 */
export const formatChange = (percent: number, locale = "es-CL") =>
  `${format(
    String(percent),
    {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
      roundingMode: "trunc",
      signDisplay: "exceptZero",
    },
    locale,
  )} %`;
