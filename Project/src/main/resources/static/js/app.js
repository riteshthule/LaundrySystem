import { createRouter } from "./core/router.js";
import { mountNavigation } from "./components/navigation.js";
import { mountOverview } from "./pages/overview.js";
import { mountCustomers } from "./pages/customers.js";
import { mountCustomerDetail } from "./pages/customer-detail.js";
import { mountServices } from "./pages/services.js";
import { mountRateEditor } from "./pages/rate-editor.js";
import { mountWorkflowEditor } from "./pages/workflow-editor.js";
import { mountOrderForm } from "./pages/order-form.js";
import { mountOrderDetail } from "./pages/order-detail.js";
import { mountOrderList, mountWork } from "./pages/lists.js";
import { mountStorage, mountFulfillment, mountReports, mountSettings, mountBackups } from "./pages/operations.js";
import { DEMO_MODE } from "./core/mode.js";
import { read } from "./core/api.js";

const routes = [
    {path:"/", title:"Dashboard", mount:mountOverview},
    {path:"/orders/new", title:"New Order", mount:mountOrderForm},
    {path:"/orders", title:"All Orders", mount:mountOrderList},
    {path:"/orders/:id", title:"Order Details", mount:mountOrderDetail},
    {path:"/work", title:"Pending Work", mount:mountWork},
    {path:"/ready", title:"Ready for Handover", mount:(c,p) => mountOrderList(c,p,"ready")},
    {path:"/customers", title:"Customers", mount:mountCustomers},
    {path:"/customers/:id", title:"Customer Details", mount:mountCustomerDetail},
    {path:"/storage", title:"Storage", mount:mountStorage},
    {path:"/payments", title:"Payments", mount:(c,p) => mountOrderList(c,p,"payments")},
    {path:"/fulfillment", title:"Pickup / Delivery", mount:mountFulfillment},
    {path:"/reports", title:"Reports", mount:mountReports},
    {path:"/services", title:"Services and Rates", mount:mountServices},
    {path:"/services/:id/rates", title:"Service Rates", mount:mountRateEditor},
    {path:"/services/:id/workflow", title:"Service Workflow", mount:mountWorkflowEditor},
    {path:"/settings", title:"Settings", mount:mountSettings},
    {path:"/settings/backup", title:"Backup / Restore", mount:mountBackups}
];

const router = createRouter({container:document.getElementById("main-content"), routes});
const search = document.getElementById("order-search");
document.getElementById("order-search-form").addEventListener("submit", e => {
    e.preventDefault();
    const q = new URLSearchParams();
    if (search.value.trim()) q.set("q", search.value.trim());
    router.navigate("/orders" + (q.size ? "?" + q : ""));
});
function syncSearch() {
    search.value = location.pathname === "/orders" ? new URLSearchParams(location.search).get("q") || "" : "";
}
document.addEventListener("laundry:navigate", syncSearch);
mountNavigation();
if (DEMO_MODE) {
    const subtitle = document.querySelector(".brand-subtitle");
    if (subtitle) subtitle.textContent = "Demo workspace";
}
async function start() {
    if (DEMO_MODE) {
        try {
            await read("/dashboard");
        } catch (error) {
            document.getElementById("main-content").textContent = "Could not prepare the demo workspace. Refresh to retry.";
            return;
        }
    }
    router.start();
    syncSearch();
}
start();
