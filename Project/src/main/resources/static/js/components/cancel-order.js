import { write } from "../core/api.js";
import { confirmAction } from "../core/ui.js";
import { showSuccess } from "./toast.js";

export function canCancelOrder(order) {
    return Boolean(order && ["PENDING", "IN_PROGRESS", "READY"].includes(order.progress) &&
        !(order.packages || []).some(p => p.handedOverAt));
}

// A single confirmation is shared by the order screen and counter dialog.
export async function cancelOrder(order) {
    if (!canCancelOrder(order)) throw new Error("This order cannot be cancelled after handover.");
    const paymentNote = order.paidPaise > 0
        ? " Payment already recorded will remain in the ledger. No refund is issued here." : "";
    const confirmed = await confirmAction("Cancel order",
        "Do you really want to cancel order " + order.orderNumber + " for " + order.customerName + "?" +
        " Stored packages remain assigned until released." + paymentNote, "Yes, cancel order");
    if (!confirmed) return false;
    await write("/orders/" + order.id + "/cancel", {expectedVersion: order.version});
    showSuccess("Order cancelled.");
    return true;
}
