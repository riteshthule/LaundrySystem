/**
 * Clean Laundry Currency Utilities
 *
 * Money is stored and transferred in integer paise.
 * Example: ₹125.50 = 12550 paise.
 */


/* =========================
   1. Currency Formatter
========================= */

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});


/* =========================
   2. Validate Paise
========================= */

function validatePaise(paise) {

    if (!Number.isSafeInteger(paise)) {
        throw new Error(
            "Amount must be a valid integer in paise."
        );
    }

    return paise;
}


/* =========================
   3. Format Indian Currency
========================= */

export function formatCurrency(paise) {

    if (paise === null || paise === undefined) {
        return "—";
    }

    validatePaise(paise);

    const amount = BigInt(paise);

    const negative = amount < 0n;

    const absolute = negative ? -amount : amount;

    const rupees = absolute / 100n;

    const remainder = absolute % 100n;

    const fraction = remainder
        .toString()
        .padStart(2, "0");

    // Preserve the sign for amounts between -₹1 and ₹0.
    const signedRupees = negative
        ? (rupees === 0n ? -0 : -rupees)
        : rupees;

    return currencyFormatter
        .formatToParts(signedRupees)
        .map(part =>
            part.type === "fraction"
                ? fraction
                : part.value
        )
        .join("");
}


/* =========================
   4. Rupees to Paise
========================= */

export function rupeesToPaise(
    value,
    { allowNegative = false } = {}
) {

    const text = String(value ?? "").trim();

    if (!text) {
        throw new Error("Enter an amount.");
    }

    // Accept whole rupees or up to two decimal places.
    const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text);

    if (!match) {
        throw new Error(
            "Enter a valid amount with up to 2 decimal places."
        );
    }

    const [, sign, whole, decimal = ""] = match;

    if (sign === "-" && !allowNegative) {
        throw new Error("Amount cannot be negative.");
    }

    const fraction = decimal.padEnd(2, "0");

    let paise =
        BigInt(whole) * 100n +
        BigInt(fraction);

    if (sign === "-") {
        paise = -paise;
    }

    if (
        paise > BigInt(Number.MAX_SAFE_INTEGER) ||
        paise < BigInt(Number.MIN_SAFE_INTEGER)
    ) {
        throw new Error("Amount is too large.");
    }

    return Number(paise);
}


/* =========================
   5. Paise to Input Value
========================= */

export function paiseToRupees(paise) {

    validatePaise(paise);

    const amount = BigInt(paise);

    const negative = amount < 0n;

    const absolute = negative ? -amount : amount;

    const rupees = absolute / 100n;

    const fraction = (absolute % 100n)
        .toString()
        .padStart(2, "0");

    const sign = negative ? "-" : "";

    return `${sign}${rupees}.${fraction}`;
}


/* =========================
   6. Positive Amount Validation
========================= */

export function validatePositiveAmount(value) {

    try {

        const paise = rupeesToPaise(value);

        if (paise <= 0) {

            return {
                valid: false,
                message: "Amount must be greater than zero."
            };

        }

        return {
            valid: true,
            paise
        };

    } catch (error) {

        return {
            valid: false,
            message: error.message
        };

    }
}